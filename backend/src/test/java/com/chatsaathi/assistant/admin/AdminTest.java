package com.chatsaathi.assistant.admin;

import com.chatsaathi.assistant.auth.AuthUser;
import com.chatsaathi.assistant.auth.RefreshTokenRepository;
import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.Subscription;
import com.chatsaathi.assistant.billing.SubscriptionRepository;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.CryptoService;
import com.chatsaathi.assistant.tenant.Tenant;
import com.chatsaathi.assistant.tenant.TenantRepository;
import com.chatsaathi.assistant.user.AppUser;
import com.chatsaathi.assistant.user.AppUserRepository;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccountRepository;
import com.chatsaathi.assistant.whatsapp.WhatsAppOnboardingService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminTest {
    private final UUID adminId = UUID.randomUUID();
    private final UUID tenantId = UUID.randomUUID();
    private TenantRepository tenants;
    private AppUserRepository users;
    private SubscriptionRepository subscriptions;
    private RefreshTokenRepository refreshTokens;
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private AdminController controller;
    private Tenant tenant;

    @BeforeEach
    void setUp() {
        tenants = mock(TenantRepository.class);
        users = mock(AppUserRepository.class);
        subscriptions = mock(SubscriptionRepository.class);
        refreshTokens = mock(RefreshTokenRepository.class);
        tenant = new Tenant();
        tenant.id = tenantId;
        tenant.name = "Alpha Coaching";
        when(tenants.findById(tenantId)).thenReturn(Optional.of(tenant));
        when(subscriptions.save(any())).thenAnswer(i -> i.getArgument(0));
        controller = new AdminController(mock(AdminQueries.class), tenants, users, subscriptions, mock(WhatsAppAccountRepository.class),
                refreshTokens, mock(WhatsAppOnboardingService.class), encoder,
                new CryptoService(Base64.getEncoder().encodeToString(new byte[32])), mock(AuditService.class));
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthUser(adminId, UUID.randomUUID(), "admin@chatsaathi.test", AdminRoles.SUPER_ADMIN), null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private AppUser user(String role) {
        AppUser u = new AppUser();
        u.tenantId = tenantId;
        u.email = "owner@alpha.test";
        u.role = role;
        u.passwordHash = encoder.encode("old-password");
        when(users.findById(u.id)).thenReturn(Optional.of(u));
        return u;
    }

    @Test
    void adminRequestsRunWithoutTenantOnlyOnAdminPaths() {
        assertFalse(AdminRoles.bindsTenant("SUPER_ADMIN", "/admin/tenants"));
        assertFalse(AdminRoles.bindsTenant("SUPER_ADMIN", "/admin"));
        assertTrue(AdminRoles.bindsTenant("SUPER_ADMIN", "/users/me"));
        assertTrue(AdminRoles.bindsTenant("OWNER", "/admin/tenants"), "business owners never get system context");
        assertTrue(AdminRoles.bindsTenant("SUPER_ADMIN", "/administrator"));
    }

    @Test
    void temporaryPasswordsAreReadableAndRandom() {
        String a = TemporaryPasswords.generate();
        assertTrue(a.matches("[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}"), a);
        assertFalse(a.matches(".*[0O1lI].*"), "no look-alike characters: " + a);
        assertTrue(a.chars().anyMatch(Character::isDigit));
        assertFalse(a.equals(TemporaryPasswords.generate()));
    }

    @Test
    void suspendingBusinessSignsEveryoneOut() {
        controller.setTenantStatus(tenantId, new AdminController.StatusRequest("SUSPENDED", "payment overdue"));
        assertEquals("SUSPENDED", tenant.status);
        verify(refreshTokens).revokeAllForTenant(tenantId);
    }

    @Test
    void platformTenantIsNotManageable() {
        tenant.kind = AdminRoles.PLATFORM_KIND;
        ApiException e = assertThrows(ApiException.class,
                () -> controller.setTenantStatus(tenantId, new AdminController.StatusRequest("SUSPENDED", null)));
        assertEquals(HttpStatus.NOT_FOUND, e.status());
    }

    @Test
    void manualPlanChangeAddsSubscriptionEndingThatDay() {
        LocalDate until = LocalDate.now().plusDays(30);
        controller.setSubscription(tenantId, new AdminController.SubscriptionRequest(Plan.BUSINESS_PRO, "ACTIVE", until, "Paid by UPI"));
        ArgumentCaptor<Subscription> saved = ArgumentCaptor.forClass(Subscription.class);
        verify(subscriptions).save(saved.capture());
        Subscription s = saved.getValue();
        assertEquals("BUSINESS_PRO", s.plan);
        assertEquals("ACTIVE", s.status);
        assertTrue(s.isUsable(Instant.now()));
        assertEquals(until, LocalDate.ofInstant(s.currentPeriodEnd, java.time.ZoneId.of("Asia/Kolkata")));
    }

    @Test
    void planChangeNeedsFutureEndDateUnlessCancelled() {
        assertThrows(ApiException.class, () -> controller.setSubscription(tenantId,
                new AdminController.SubscriptionRequest(Plan.GROWTH, "ACTIVE", LocalDate.now().minusDays(1), null)));
        controller.setSubscription(tenantId, new AdminController.SubscriptionRequest(Plan.GROWTH, "CANCELLED", null, null));
        ArgumentCaptor<Subscription> saved = ArgumentCaptor.forClass(Subscription.class);
        verify(subscriptions).save(saved.capture());
        assertFalse(saved.getValue().isUsable(Instant.now().plusSeconds(1)));
    }

    @Test
    void resetPasswordReplacesHashAndSignsUserOut() {
        AppUser u = user("OWNER");
        String temp = controller.resetPassword(u.id).data().temporaryPassword();
        assertTrue(encoder.matches(temp, u.passwordHash));
        assertFalse(encoder.matches("old-password", u.passwordHash));
        verify(refreshTokens).revokeAllForUser(u.id);
    }

    @Test
    void platformAdminsAndSelfCannotBeChanged() {
        AppUser otherAdmin = user(AdminRoles.SUPER_ADMIN);
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(ApiException.class, () -> controller.resetPassword(otherAdmin.id)).status());

        AppUser self = user("OWNER");
        self.id = adminId;
        when(users.findById(adminId)).thenReturn(Optional.of(self));
        assertEquals(HttpStatus.CONFLICT, assertThrows(ApiException.class,
                () -> controller.setUserStatus(adminId, new AdminController.StatusRequest("SUSPENDED", null))).status());
        verify(refreshTokens, never()).revokeAllForUser(adminId);
    }
}
