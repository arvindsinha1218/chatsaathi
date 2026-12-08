package com.chatsaathi.assistant.whatsapp;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.CryptoService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Connecting WhatsApp numbers.
 * <ul>
 *   <li>Self-service (Meta Embedded Signup): the business completes a Meta popup; the dashboard sends us the
 *       one-time code plus the WABA and phone number ids, and we exchange, subscribe and register server-side.</li>
 *   <li>Manual (operator): WABA id, phone number id and a system-user token pasted from Meta Business Manager.</li>
 * </ul>
 */
@RestController
@RequestMapping("/whatsapp")
public class WhatsAppController {
    private static final String IDS = "\\s*\\d{12,20}\\s*";
    private static final SecureRandom RANDOM = new SecureRandom();

    /** Shape checks stop autofilled emails, phone numbers or passwords from being sent to Meta as credentials. */
    public record ConnectRequest(
            @NotBlank @Pattern(regexp = IDS, message = "must be the numeric WhatsApp Business Account ID (12-20 digits)") String wabaId,
            @NotBlank @Pattern(regexp = IDS, message = "must be Meta's numeric phone number ID (12-20 digits), not the phone number") String phoneNumberId,
            @NotBlank @Size(min = 50, max = 1000, message = "does not look like a Meta system user access token") String accessToken) {}

    /**
     * @param code         one-time code from FB.login (response_type=code)
     * @param coexistence  the business keeps using the WhatsApp Business app on this number, so we must not register it
     */
    public record EmbeddedSignupRequest(
            @NotBlank @Size(max = 2000) String code,
            @NotBlank @Pattern(regexp = IDS, message = "is missing or invalid") String wabaId,
            @NotBlank @Pattern(regexp = IDS, message = "is missing or invalid") String phoneNumberId,
            boolean coexistence) {}

    public record EmbeddedSignupResponse(AccountDto account, String registrationPin, List<String> warnings) {}

    public record DisconnectRequest(@NotNull UUID accountId) {}

    public record AccountDto(UUID id, String wabaId, String phoneNumberId, String displayPhoneNumber,
                             String status, String onboardingMethod, Instant createdAt) {}

    private final WhatsAppAccountRepository accounts;
    private final WhatsAppClient client;
    private final CryptoService crypto;
    private final UsageService usage;
    private final AuditService audit;
    private final AppProperties properties;

    public WhatsAppController(WhatsAppAccountRepository accounts, WhatsAppClient client, CryptoService crypto,
                              UsageService usage, AuditService audit, AppProperties properties) {
        this.accounts = accounts;
        this.client = client;
        this.crypto = crypto;
        this.usage = usage;
        this.audit = audit;
        this.properties = properties;
    }

    /** What the dashboard needs to start onboarding. App id and configuration id are public by design; the secret never leaves the server. */
    @GetMapping("/connect")
    public ApiResponse<Map<String, Object>> connectInfo() {
        AppProperties.Whatsapp wa = properties.whatsapp();
        boolean embedded = wa.embeddedSignupConfigured();
        Map<String, Object> info = new LinkedHashMap<>();
        info.put("mode", embedded ? "EMBEDDED_SIGNUP" : "PILOT_MANUAL");
        info.put("embeddedSignupAvailable", embedded);
        info.put("appId", embedded ? wa.appId() : "");
        info.put("configId", embedded ? wa.embeddedSignupConfigId() : "");
        info.put("graphApiVersion", wa.graphApiVersion());
        info.put("webhookUrl", properties.publicBaseUrl() + "/api/v1/webhooks/whatsapp");
        info.put("steps", List.of(
                "Create a System User in Meta Business Manager with whatsapp_business_messaging and whatsapp_business_management permissions.",
                "Generate a permanent access token for that system user.",
                "Copy the WhatsApp Business Account ID and Phone Number ID from WhatsApp Manager.",
                "Paste them below. ChatSaathi verifies the token before saving it (encrypted)."));
        return ApiResponse.ok(info);
    }

    /** Manual (operator) connection with credentials from Meta Business Manager. */
    @PostMapping("/accounts")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<AccountDto> connect(@Valid @RequestBody ConnectRequest req) {
        UUID tenantId = CurrentUser.tenantId();
        String phoneNumberId = req.phoneNumberId().trim();
        String token = req.accessToken().trim();
        WhatsAppAccount account = claimNumber(tenantId, phoneNumberId);

        String display;
        try {
            display = client.fetchDisplayPhoneNumber(phoneNumberId, token);
        } catch (WhatsAppSendException e) {
            throw ApiException.badRequest("Could not verify these credentials with Meta: " + e.getMessage());
        }

        account.wabaId = req.wabaId().trim();
        account.displayPhoneNumber = display;
        account.accessTokenEncrypted = crypto.encrypt(token);
        account.onboardingMethod = WhatsAppAccount.MANUAL;
        account.status = WhatsAppAccount.ACTIVE;
        accounts.save(account);
        audit.log(tenantId, CurrentUser.userId(), "WHATSAPP_CONNECTED", "method=MANUAL phone_number_id=" + account.phoneNumberId);
        return ApiResponse.ok(toDto(account));
    }

    /**
     * Finishes Meta Embedded Signup: code → access token, verify the number, subscribe our app to the WABA so
     * messages reach the webhook, and register the number for the Cloud API (skipped for coexistence numbers).
     */
    @PostMapping("/embedded-signup")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<EmbeddedSignupResponse> embeddedSignup(@Valid @RequestBody EmbeddedSignupRequest req) {
        if (!properties.whatsapp().embeddedSignupConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Self-service WhatsApp signup is not set up yet. Please contact support to connect your number.");
        }
        UUID tenantId = CurrentUser.tenantId();
        String wabaId = req.wabaId().trim();
        String phoneNumberId = req.phoneNumberId().trim();
        WhatsAppAccount account = claimNumber(tenantId, phoneNumberId);

        String token;
        try {
            token = client.exchangeCodeForToken(req.code().trim());
        } catch (WhatsAppSendException e) {
            throw ApiException.badRequest("Meta did not accept the signup. Please click Connect with Facebook and try again. (" + e.getMessage() + ")");
        }

        String display;
        try {
            display = client.fetchDisplayPhoneNumber(phoneNumberId, token);
        } catch (WhatsAppSendException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Signup finished, but ChatSaathi could not read the phone number from Meta: " + e.getMessage());
        }

        try {
            client.subscribeApp(wabaId, token);
        } catch (WhatsAppSendException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Signup finished, but ChatSaathi could not subscribe to your WhatsApp account, so messages would not arrive: " + e.getMessage());
        }

        List<String> warnings = new ArrayList<>();
        String pin = null;
        if (!req.coexistence()) {
            String candidate = String.format("%06d", RANDOM.nextInt(1_000_000));
            try {
                client.registerPhoneNumber(phoneNumberId, token, candidate);
                pin = candidate;
            } catch (WhatsAppSendException e) {
                warnings.add("Your number is connected, but Meta has not finished registering it for messaging (" + e.getMessage()
                        + "). Replies may not send until our team completes this.");
            }
        }

        account.wabaId = wabaId;
        account.displayPhoneNumber = display;
        account.accessTokenEncrypted = crypto.encrypt(token);
        account.registrationPinEncrypted = pin == null ? null : crypto.encrypt(pin);
        account.onboardingMethod = WhatsAppAccount.EMBEDDED_SIGNUP;
        account.status = WhatsAppAccount.ACTIVE;
        accounts.save(account);
        audit.log(tenantId, CurrentUser.userId(), "WHATSAPP_CONNECTED",
                "method=EMBEDDED_SIGNUP phone_number_id=" + phoneNumberId + (req.coexistence() ? " coexistence=true" : "")
                        + (warnings.isEmpty() ? "" : " registration=failed"));
        return ApiResponse.ok(new EmbeddedSignupResponse(toDto(account), pin, warnings));
    }

    /** Plan and ownership checks shared by both onboarding paths. Returns the existing or a new (unsaved) account. */
    private WhatsAppAccount claimNumber(UUID tenantId, String phoneNumberId) {
        Plan plan = usage.activePlan(tenantId)
                .orElseThrow(() -> new ApiException(HttpStatus.PAYMENT_REQUIRED, "Your subscription is not active"));
        WhatsAppAccount account = accounts.findByPhoneNumberId(phoneNumberId).orElse(null);
        if (account != null && !account.tenantId.equals(tenantId)) {
            throw new ApiException(HttpStatus.CONFLICT, "This phone number is already connected to another business");
        }
        boolean alreadyActive = account != null && WhatsAppAccount.ACTIVE.equals(account.status);
        if (!alreadyActive && accounts.countByTenantIdAndStatus(tenantId, WhatsAppAccount.ACTIVE) >= plan.maxWhatsappNumbers) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "Your plan allows " + plan.maxWhatsappNumbers + " WhatsApp number(s)");
        }
        if (account == null) {
            account = new WhatsAppAccount();
            account.tenantId = tenantId;
            account.phoneNumberId = phoneNumberId;
        }
        return account;
    }

    @GetMapping("/accounts")
    public ApiResponse<List<AccountDto>> listAccounts() {
        return ApiResponse.ok(accounts.findByTenantIdOrderByCreatedAt(CurrentUser.tenantId()).stream().map(WhatsAppController::toDto).toList());
    }

    @GetMapping("/numbers")
    public ApiResponse<List<AccountDto>> listNumbers() {
        return ApiResponse.ok(accounts.findByTenantIdOrderByCreatedAt(CurrentUser.tenantId()).stream()
                .filter(a -> WhatsAppAccount.ACTIVE.equals(a.status)).map(WhatsAppController::toDto).toList());
    }

    @PostMapping("/disconnect")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<AccountDto> disconnect(@Valid @RequestBody DisconnectRequest req) {
        UUID tenantId = CurrentUser.tenantId();
        WhatsAppAccount account = accounts.findByIdAndTenantId(req.accountId(), tenantId)
                .orElseThrow(() -> ApiException.notFound("WhatsApp account"));
        account.status = WhatsAppAccount.DISCONNECTED;
        account.accessTokenEncrypted = crypto.encrypt(""); // discard the token
        accounts.save(account);
        audit.log(tenantId, CurrentUser.userId(), "WHATSAPP_DISCONNECTED", "phone_number_id=" + account.phoneNumberId);
        return ApiResponse.ok(toDto(account));
    }

    @GetMapping("/templates")
    public ApiResponse<List<Map<String, Object>>> templates() {
        WhatsAppAccount account = accounts.findFirstByTenantIdAndStatusOrderByCreatedAt(CurrentUser.tenantId(), WhatsAppAccount.ACTIVE)
                .orElseThrow(() -> ApiException.badRequest("Connect a WhatsApp number first"));
        try {
            return ApiResponse.ok(client.listTemplates(account));
        } catch (WhatsAppSendException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Could not load templates from Meta: " + e.getMessage());
        }
    }

    private static AccountDto toDto(WhatsAppAccount a) {
        return new AccountDto(a.id, a.wabaId, a.phoneNumberId, a.displayPhoneNumber, a.status, a.onboardingMethod, a.createdAt);
    }
}
