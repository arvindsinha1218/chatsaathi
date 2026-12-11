package com.chatsaathi.assistant.auth;

import com.chatsaathi.assistant.admin.AdminRoles;
import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.Subscription;
import com.chatsaathi.assistant.billing.SubscriptionRepository;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.Hashing;
import com.chatsaathi.assistant.referral.ReferralService;
import com.chatsaathi.assistant.tenant.AiSettings;
import com.chatsaathi.assistant.tenant.AiSettingsRepository;
import com.chatsaathi.assistant.tenant.Tenant;
import com.chatsaathi.assistant.tenant.TenantRepository;
import com.chatsaathi.assistant.user.AppUser;
import com.chatsaathi.assistant.user.AppUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

@Service
public class AuthService {
    public static final Duration TRIAL_LENGTH = Duration.ofDays(14);

    public record TokenPair(AppUser user, Tenant tenant, String accessToken, long expiresIn,
                            String refreshToken, Duration refreshTtl) {}

    private final TenantRepository tenants;
    private final AppUserRepository users;
    private final AiSettingsRepository aiSettings;
    private final SubscriptionRepository subscriptions;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditService audit;
    private final ReferralService referrals;
    private final Duration refreshTtl;

    public AuthService(TenantRepository tenants, AppUserRepository users, AiSettingsRepository aiSettings,
                       SubscriptionRepository subscriptions, RefreshTokenRepository refreshTokens,
                       PasswordEncoder passwordEncoder, JwtService jwtService, AuditService audit,
                       ReferralService referrals, AppProperties properties) {
        this.tenants = tenants;
        this.users = users;
        this.aiSettings = aiSettings;
        this.subscriptions = subscriptions;
        this.refreshTokens = refreshTokens;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.audit = audit;
        this.referrals = referrals;
        this.refreshTtl = Duration.ofDays(properties.jwt().refreshTtlDays());
    }

    @Transactional
    public TokenPair register(String businessName, String businessType, String name, String email, String password,
                              String referralCode) {
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(normalizedEmail)) {
            throw new ApiException(HttpStatus.CONFLICT, "An account with this email already exists");
        }
        Tenant tenant = new Tenant();
        tenant.name = businessName.trim();
        tenant.businessType = businessType;
        tenant.slug = uniqueSlug(businessName);
        tenants.saveAndFlush(tenant);

        AppUser user = new AppUser();
        user.tenantId = tenant.id;
        user.name = name.trim();
        user.email = normalizedEmail;
        user.passwordHash = passwordEncoder.encode(password);
        user.role = "OWNER";
        users.save(user);

        AiSettings settings = new AiSettings();
        settings.tenantId = tenant.id;
        aiSettings.save(settings);

        Subscription trial = new Subscription();
        trial.tenantId = tenant.id;
        trial.plan = Plan.STANDARD.name();
        trial.status = Subscription.TRIAL;
        trial.currentPeriodStart = Instant.now();
        trial.currentPeriodEnd = Instant.now().plus(TRIAL_LENGTH);
        subscriptions.save(trial);
        referrals.recordSignup(tenant.id, referralCode);

        audit.log(tenant.id, user.id, "TENANT_REGISTERED", "Business registered");
        return issueTokens(user, tenant);
    }

    @Transactional
    public TokenPair login(String email, String password, Audience audience) {
        AppUser user = users.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                .filter(u -> passwordEncoder.matches(password, u.passwordHash))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));
        requireAudience(user, audience);
        Tenant tenant = tenants.findById(user.tenantId).orElseThrow();
        if (!"ACTIVE".equals(user.status)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Your user account is suspended. Please contact your business owner or support.");
        }
        if (!"ACTIVE".equals(tenant.status)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "This business account is suspended. Please contact support.");
        }
        audit.log(tenant.id, user.id, "USER_LOGIN", null);
        return issueTokens(user, tenant);
    }

    /** Rotates the refresh token: the presented token is revoked and a new pair is issued. */
    @Transactional
    public TokenPair refresh(String rawRefreshToken, Audience audience) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Missing refresh token");
        }
        RefreshToken token = refreshTokens.findByTokenHash(Hashing.sha256Hex(rawRefreshToken))
                .filter(t -> !t.revoked && t.expiresAt.isAfter(Instant.now()))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Session expired, please log in again"));
        token.revoked = true;
        refreshTokens.save(token);
        AppUser user = users.findById(token.userId).filter(u -> "ACTIVE".equals(u.status))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Account is not active"));
        requireAudience(user, audience);
        Tenant tenant = tenants.findById(user.tenantId).filter(t -> "ACTIVE".equals(t.status))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "This business account is suspended. Please contact support."));
        return issueTokens(user, tenant);
    }

    /** Signs in the user a single-use mobile-to-web link was made for, with the same checks as a normal login. */
    @Transactional
    public TokenPair signInFromHandoff(java.util.UUID userId) {
        AppUser user = users.findById(userId).filter(u -> "ACTIVE".equals(u.status))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Account is not active"));
        requireAudience(user, Audience.CUSTOMER);
        Tenant tenant = tenants.findById(user.tenantId).filter(t -> "ACTIVE".equals(t.status))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "This business account is suspended. Please contact support."));
        audit.log(tenant.id, user.id, "USER_LOGIN_FROM_APP", null);
        return issueTokens(user, tenant);
    }

    /** Which app is signing in: the customer app (business users) or the admin panel (platform admins). */
    public enum Audience { CUSTOMER, ADMIN }

    /** Keeps the two apps apart: admins cannot use the customer app and business users cannot use the admin panel. */
    static void requireAudience(AppUser user, Audience audience) {
        boolean isAdmin = AdminRoles.SUPER_ADMIN.equals(user.role);
        if (audience == Audience.ADMIN && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "This account cannot sign in to the admin panel.");
        }
        if (audience == Audience.CUSTOMER && isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Platform admin accounts sign in at the admin panel, not the business app.");
        }
    }

    /** Changes the signed-in user's password and signs them out of every other session. */
    @Transactional
    public void changePassword(java.util.UUID userId, String currentPassword, String newPassword) {
        AppUser user = users.findById(userId).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated"));
        if (!passwordEncoder.matches(currentPassword, user.passwordHash)) {
            throw ApiException.badRequest("Your current password is incorrect");
        }
        if (passwordEncoder.matches(newPassword, user.passwordHash)) {
            throw ApiException.badRequest("Choose a password different from your current one");
        }
        user.passwordHash = passwordEncoder.encode(newPassword);
        users.save(user);
        refreshTokens.revokeAllForUser(user.id);
        audit.log(user.tenantId, user.id, "PASSWORD_CHANGED", null);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) return;
        refreshTokens.findByTokenHash(Hashing.sha256Hex(rawRefreshToken)).ifPresent(t -> {
            t.revoked = true;
            refreshTokens.save(t);
        });
    }

    private TokenPair issueTokens(AppUser user, Tenant tenant) {
        String raw = Hashing.randomToken(32);
        RefreshToken rt = new RefreshToken();
        rt.tenantId = user.tenantId;
        rt.userId = user.id;
        rt.tokenHash = Hashing.sha256Hex(raw);
        rt.expiresAt = Instant.now().plus(refreshTtl);
        refreshTokens.save(rt);
        return new TokenPair(user, tenant, jwtService.issueAccessToken(user), jwtService.accessTtlSeconds(), raw, refreshTtl);
    }

    private String uniqueSlug(String name) {
        String base = Normalizer.normalize(name, Normalizer.Form.NFD)
                .replaceAll("[^\\p{Alnum}]+", "-").toLowerCase(Locale.ROOT).replaceAll("(^-|-$)", "");
        if (base.isEmpty()) base = "business";
        if (base.length() > 80) base = base.substring(0, 80);
        String slug = base;
        while (tenants.existsBySlug(slug)) {
            slug = base + "-" + Hashing.randomToken(3).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "x");
        }
        return slug;
    }
}
