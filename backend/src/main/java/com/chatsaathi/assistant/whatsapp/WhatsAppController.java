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

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Pilot onboarding (Option A): the operator or business owner pastes the WABA id, phone number id
 * and a system-user access token created in Meta Business Manager. Embedded Signup (Option B)
 * replaces this once Meta Tech Provider approval is in place.
 */
@RestController
@RequestMapping("/whatsapp")
public class WhatsAppController {

    /** Shape checks stop autofilled emails, phone numbers or passwords from being sent to Meta as credentials. */
    public record ConnectRequest(
            @NotBlank @Pattern(regexp = "\\s*\\d{12,20}\\s*", message = "must be the numeric WhatsApp Business Account ID (12-20 digits)") String wabaId,
            @NotBlank @Pattern(regexp = "\\s*\\d{12,20}\\s*", message = "must be Meta's numeric phone number ID (12-20 digits), not the phone number") String phoneNumberId,
            @NotBlank @Size(min = 50, max = 1000, message = "does not look like a Meta system user access token") String accessToken) {}

    public record DisconnectRequest(@NotNull UUID accountId) {}

    public record AccountDto(UUID id, String wabaId, String phoneNumberId, String displayPhoneNumber,
                             String status, Instant createdAt) {}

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

    @GetMapping("/connect")
    public ApiResponse<Map<String, Object>> connectInfo() {
        return ApiResponse.ok(Map.of(
                "mode", "PILOT_MANUAL",
                "embeddedSignupAvailable", false,
                "webhookUrl", properties.publicBaseUrl() + "/api/v1/webhooks/whatsapp",
                "steps", List.of(
                        "Create a System User in Meta Business Manager with whatsapp_business_messaging and whatsapp_business_management permissions.",
                        "Generate a permanent access token for that system user.",
                        "Copy the WhatsApp Business Account ID and Phone Number ID from WhatsApp Manager.",
                        "Paste them below. ChatSaathi verifies the token before saving it (encrypted).")));
    }

    @PostMapping("/accounts")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<AccountDto> connect(@Valid @RequestBody ConnectRequest req) {
        UUID tenantId = CurrentUser.tenantId();
        Plan plan = usage.activePlan(tenantId)
                .orElseThrow(() -> new ApiException(HttpStatus.PAYMENT_REQUIRED, "Your subscription is not active"));

        WhatsAppAccount account = accounts.findByPhoneNumberId(req.phoneNumberId().trim()).orElse(null);
        if (account != null && !account.tenantId.equals(tenantId)) {
            throw new ApiException(HttpStatus.CONFLICT, "This phone number is already connected to another business");
        }
        boolean alreadyActive = account != null && WhatsAppAccount.ACTIVE.equals(account.status);
        if (!alreadyActive && accounts.countByTenantIdAndStatus(tenantId, WhatsAppAccount.ACTIVE) >= plan.maxWhatsappNumbers) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED,
                    "Your plan allows " + plan.maxWhatsappNumbers + " WhatsApp number(s)");
        }

        String display;
        try {
            display = client.fetchDisplayPhoneNumber(req.phoneNumberId().trim(), req.accessToken().trim());
        } catch (WhatsAppSendException e) {
            throw ApiException.badRequest("Could not verify these credentials with Meta: " + e.getMessage());
        }

        if (account == null) {
            account = new WhatsAppAccount();
            account.tenantId = tenantId;
            account.phoneNumberId = req.phoneNumberId().trim();
        }
        account.wabaId = req.wabaId().trim();
        account.displayPhoneNumber = display;
        account.accessTokenEncrypted = crypto.encrypt(req.accessToken().trim());
        account.status = WhatsAppAccount.ACTIVE;
        accounts.save(account);
        audit.log(tenantId, CurrentUser.userId(), "WHATSAPP_CONNECTED", "phone_number_id=" + account.phoneNumberId);
        return ApiResponse.ok(toDto(account));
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
        return new AccountDto(a.id, a.wabaId, a.phoneNumberId, a.displayPhoneNumber, a.status, a.createdAt);
    }
}
