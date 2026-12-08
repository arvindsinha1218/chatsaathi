package com.chatsaathi.assistant.admin;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.auth.RefreshTokenRepository;
import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.Subscription;
import com.chatsaathi.assistant.billing.SubscriptionRepository;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.CryptoService;
import com.chatsaathi.assistant.tenant.Tenant;
import com.chatsaathi.assistant.tenant.TenantRepository;
import com.chatsaathi.assistant.user.AppUser;
import com.chatsaathi.assistant.user.AppUserRepository;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccount;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccountRepository;
import com.chatsaathi.assistant.whatsapp.WhatsAppController;
import com.chatsaathi.assistant.whatsapp.WhatsAppOnboardingService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Platform administration for the ChatSaathi team: businesses, their users, subscriptions and numbers.
 * Only SUPER_ADMIN users reach it, and its requests run without a tenant bound (system context).
 */
@RestController
@RequestMapping("/admin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminController {

    public record Profile(String description, String address, String contactPhone, String website, String businessHours, String timezone) {}

    public record UserRow(UUID id, String name, String email, String role, String status, Instant createdAt) {}

    public record NumberRow(UUID id, String displayPhoneNumber, String phoneNumberId, String wabaId, String status,
                            String onboardingMethod, Instant createdAt) {}

    public record SubscriptionRow(UUID id, String plan, String planName, String status, Instant currentPeriodStart,
                                  Instant currentPeriodEnd, Instant createdAt) {}

    public record TenantDetail(AdminQueries.TenantRow summary, Profile profile, List<UserRow> users, List<NumberRow> numbers,
                               List<SubscriptionRow> subscriptions, Map<String, Long> usageThisMonth, Map<String, Long> counts,
                               List<AdminQueries.AuditRow> recentActivity) {}

    public record StatusRequest(@NotBlank @Pattern(regexp = "ACTIVE|SUSPENDED") String status, @Size(max = 500) String reason) {}

    public record SubscriptionRequest(@NotNull Plan plan, @NotBlank @Pattern(regexp = "TRIAL|ACTIVE|CANCELLED") String status,
                                      LocalDate periodEnd, @Size(max = 500) String note) {}

    public record ResetPasswordResponse(String temporaryPassword) {}

    private final AdminQueries queries;
    private final TenantRepository tenants;
    private final AppUserRepository users;
    private final SubscriptionRepository subscriptions;
    private final WhatsAppAccountRepository numbers;
    private final RefreshTokenRepository refreshTokens;
    private final WhatsAppOnboardingService onboarding;
    private final PasswordEncoder passwordEncoder;
    private final CryptoService crypto;
    private final AuditService audit;

    public AdminController(AdminQueries queries, TenantRepository tenants, AppUserRepository users,
                           SubscriptionRepository subscriptions, WhatsAppAccountRepository numbers,
                           RefreshTokenRepository refreshTokens, WhatsAppOnboardingService onboarding,
                           PasswordEncoder passwordEncoder, CryptoService crypto, AuditService audit) {
        this.queries = queries;
        this.tenants = tenants;
        this.users = users;
        this.subscriptions = subscriptions;
        this.numbers = numbers;
        this.refreshTokens = refreshTokens;
        this.onboarding = onboarding;
        this.passwordEncoder = passwordEncoder;
        this.crypto = crypto;
        this.audit = audit;
    }

    // ---------- reads ----------

    @GetMapping("/stats")
    public ApiResponse<AdminQueries.Stats> stats() {
        return ApiResponse.ok(queries.stats());
    }

    @GetMapping("/tenants")
    public ApiResponse<List<AdminQueries.TenantRow>> tenants(@RequestParam(required = false) String q) {
        return ApiResponse.ok(queries.tenants(q, 200));
    }

    @GetMapping("/tenants/{id}")
    public ApiResponse<TenantDetail> tenant(@PathVariable UUID id) {
        Tenant t = customer(id);
        return ApiResponse.ok(new TenantDetail(
                queries.tenant(id),
                new Profile(t.description, t.address, t.contactPhone, t.website, t.businessHours, t.timezone),
                users.findByTenantIdOrderByCreatedAt(id).stream()
                        .map(u -> new UserRow(u.id, u.name, u.email, u.role, u.status, u.createdAt)).toList(),
                numbers.findByTenantIdOrderByCreatedAt(id).stream()
                        .map(n -> new NumberRow(n.id, n.displayPhoneNumber, n.phoneNumberId, n.wabaId, n.status, n.onboardingMethod, n.createdAt)).toList(),
                subscriptions.findByTenantIdOrderByCreatedAtDesc(id).stream()
                        .map(s -> new SubscriptionRow(s.id, s.plan, s.planEnum().displayName, s.status, s.currentPeriodStart, s.currentPeriodEnd, s.createdAt)).toList(),
                queries.usageThisMonth(id),
                queries.counts(id),
                queries.audit(id, 25)));
    }

    @GetMapping("/audit")
    public ApiResponse<List<AdminQueries.AuditRow>> audit(@RequestParam(required = false) UUID tenantId,
                                                          @RequestParam(defaultValue = "100") int limit) {
        return ApiResponse.ok(queries.audit(tenantId, Math.max(1, Math.min(limit, 500))));
    }

    // ---------- business actions ----------

    /** Suspending blocks sign-in, signs everyone out and stops AI replies. Data is kept. */
    @PutMapping("/tenants/{id}/status")
    @Transactional
    public ApiResponse<Void> setTenantStatus(@PathVariable UUID id, @Valid @RequestBody StatusRequest req) {
        Tenant t = customer(id);
        t.status = req.status();
        tenants.save(t);
        if ("SUSPENDED".equals(req.status())) refreshTokens.revokeAllForTenant(id);
        audit.log(id, CurrentUser.userId(), "ADMIN_TENANT_" + req.status(), reason(req.reason()));
        return ApiResponse.ok(null);
    }

    /** Manual plan changes (no payment gateway yet): adds a subscription record, keeping the history. */
    @PutMapping("/tenants/{id}/subscription")
    @Transactional
    public ApiResponse<SubscriptionRow> setSubscription(@PathVariable UUID id, @Valid @RequestBody SubscriptionRequest req) {
        customer(id);
        Instant now = Instant.now();
        Instant end;
        if ("CANCELLED".equals(req.status())) {
            end = now;
        } else {
            if (req.periodEnd() == null || !req.periodEnd().isAfter(LocalDate.now(UsageService.BILLING_ZONE))) {
                throw ApiException.badRequest("Choose an end date after today");
            }
            end = req.periodEnd().plusDays(1).atStartOfDay(UsageService.BILLING_ZONE).toInstant().minusSeconds(1);
        }
        Subscription s = new Subscription();
        s.tenantId = id;
        s.plan = req.plan().name();
        s.status = req.status();
        s.currentPeriodStart = now;
        s.currentPeriodEnd = end;
        subscriptions.save(s);
        audit.log(id, CurrentUser.userId(), "ADMIN_SUBSCRIPTION_CHANGED",
                "plan=" + s.plan + " status=" + s.status + " until=" + (req.periodEnd() == null ? "now" : req.periodEnd())
                        + (req.note() == null || req.note().isBlank() ? "" : " note=" + req.note().trim()));
        return ApiResponse.ok(new SubscriptionRow(s.id, s.plan, req.plan().displayName, s.status, s.currentPeriodStart, s.currentPeriodEnd, s.createdAt));
    }

    /** Connect a number for the business (operator onboarding), with credentials from its Meta Business Manager. */
    @PostMapping("/tenants/{id}/whatsapp")
    public ApiResponse<NumberRow> connectNumber(@PathVariable UUID id, @Valid @RequestBody WhatsAppController.ConnectRequest req) {
        customer(id);
        WhatsAppAccount n = onboarding.connectManual(id, CurrentUser.userId(), req.wabaId().trim(), req.phoneNumberId().trim(),
                req.accessToken().trim(), "admin");
        return ApiResponse.ok(new NumberRow(n.id, n.displayPhoneNumber, n.phoneNumberId, n.wabaId, n.status, n.onboardingMethod, n.createdAt));
    }

    @PostMapping("/tenants/{id}/whatsapp/{accountId}/disconnect")
    public ApiResponse<Void> disconnectNumber(@PathVariable UUID id, @PathVariable UUID accountId) {
        customer(id);
        WhatsAppAccount n = numbers.findByIdAndTenantId(accountId, id).orElseThrow(() -> ApiException.notFound("WhatsApp number"));
        n.status = WhatsAppAccount.DISCONNECTED;
        n.accessTokenEncrypted = crypto.encrypt("");
        numbers.save(n);
        audit.log(id, CurrentUser.userId(), "WHATSAPP_DISCONNECTED", "via=admin phone_number_id=" + n.phoneNumberId);
        return ApiResponse.ok(null);
    }

    // ---------- user actions ----------

    @PutMapping("/users/{id}/status")
    @Transactional
    public ApiResponse<Void> setUserStatus(@PathVariable UUID id, @Valid @RequestBody StatusRequest req) {
        AppUser u = manageableUser(id);
        u.status = req.status();
        users.save(u);
        if ("SUSPENDED".equals(req.status())) refreshTokens.revokeAllForUser(id);
        audit.log(u.tenantId, CurrentUser.userId(), "ADMIN_USER_" + req.status(), "user=" + u.email + reason(req.reason()));
        return ApiResponse.ok(null);
    }

    /** Sets a one-time password, returned once so the admin can pass it on; signs the user out everywhere. */
    @PostMapping("/users/{id}/reset-password")
    @Transactional
    public ApiResponse<ResetPasswordResponse> resetPassword(@PathVariable UUID id) {
        AppUser u = manageableUser(id);
        String temporary = TemporaryPasswords.generate();
        u.passwordHash = passwordEncoder.encode(temporary);
        users.save(u);
        refreshTokens.revokeAllForUser(id);
        audit.log(u.tenantId, CurrentUser.userId(), "ADMIN_PASSWORD_RESET", "user=" + u.email);
        return ApiResponse.ok(new ResetPasswordResponse(temporary));
    }

    // ---------- helpers ----------

    private Tenant customer(UUID id) {
        return tenants.findById(id).filter(t -> !AdminRoles.PLATFORM_KIND.equals(t.kind))
                .orElseThrow(() -> ApiException.notFound("Business"));
    }

    /** Business users only: platform admins are not managed from here, and nobody can lock themselves out. */
    private AppUser manageableUser(UUID id) {
        AppUser u = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        if (u.id.equals(CurrentUser.userId())) throw new ApiException(HttpStatus.CONFLICT, "You cannot change your own account here");
        if (AdminRoles.SUPER_ADMIN.equals(u.role)) throw new ApiException(HttpStatus.FORBIDDEN, "Platform admins are not managed from this panel");
        customer(u.tenantId);
        return u;
    }

    private static String reason(String r) {
        return r == null || r.isBlank() ? "" : " reason=" + r.trim();
    }
}
