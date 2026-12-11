package com.chatsaathi.assistant.whatsapp;

import com.chatsaathi.assistant.auth.AuthUser;
import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.CryptoService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EmbeddedSignupTest {
    private static final String WABA = "102345678901234";
    private static final String PNID = "109876543210987";
    private static final String TOKEN = "EAA-business-integration-token";

    private final UUID tenantId = UUID.randomUUID();
    private WhatsAppAccountRepository accounts;
    private WhatsAppClient client;
    private UsageService usage;
    private final CryptoService crypto = new CryptoService(Base64.getEncoder().encodeToString(new byte[32]));

    @BeforeEach
    void setUp() throws Exception {
        accounts = mock(WhatsAppAccountRepository.class);
        client = mock(WhatsAppClient.class);
        usage = mock(UsageService.class);
        when(usage.activePlan(tenantId)).thenReturn(Optional.of(Plan.STANDARD));
        when(accounts.findByPhoneNumberId(PNID)).thenReturn(Optional.empty());
        when(accounts.countByTenantIdAndStatus(tenantId, WhatsAppAccount.ACTIVE)).thenReturn(0L);
        when(accounts.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(client.exchangeCodeForToken("one-time-code")).thenReturn(TOKEN);
        when(client.fetchDisplayPhoneNumber(PNID, TOKEN)).thenReturn("+91 90000 00001");
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthUser(UUID.randomUUID(), tenantId, "owner@example.com", "OWNER"), null, List.of()));
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private WhatsAppController controller(boolean configured) {
        AppProperties.Whatsapp wa = new AppProperties.Whatsapp("verify", "app-secret", "https://graph.facebook.com", "v21.0",
                configured ? "1234567890" : "", configured ? "987654321" : "", "", "");
        AppProperties props = new AppProperties("https://api.example.com", null, null, wa, null, null, null, null, null, null, null, null, null);
        AuditService audit = mock(AuditService.class);
        return new WhatsAppController(accounts, client, crypto, audit, props,
                new WhatsAppOnboardingService(accounts, client, crypto, usage, audit, mock(com.chatsaathi.assistant.referral.ReferralService.class)));
    }

    private static WhatsAppController.EmbeddedSignupRequest request(boolean coexistence) {
        return new WhatsAppController.EmbeddedSignupRequest("one-time-code", WABA, PNID, coexistence);
    }

    @Test
    void completesSignupSubscribesRegistersAndStoresEncryptedToken() throws Exception {
        var res = controller(true).embeddedSignup(request(false)).data();

        verify(client).subscribeApp(WABA, TOKEN);
        String pin = res.registrationPin();
        assertTrue(pin != null && pin.matches("\\d{6}"), "6-digit PIN expected");
        verify(client).registerPhoneNumber(PNID, TOKEN, pin);
        assertTrue(res.warnings().isEmpty());

        ArgumentCaptor<WhatsAppAccount> saved = ArgumentCaptor.forClass(WhatsAppAccount.class);
        verify(accounts).save(saved.capture());
        WhatsAppAccount a = saved.getValue();
        assertEquals(tenantId, a.tenantId);
        assertEquals(WABA, a.wabaId);
        assertEquals(WhatsAppAccount.ACTIVE, a.status);
        assertEquals(WhatsAppAccount.EMBEDDED_SIGNUP, a.onboardingMethod);
        assertEquals(TOKEN, crypto.decrypt(a.accessTokenEncrypted));
        assertEquals(pin, crypto.decrypt(a.registrationPinEncrypted));
        assertEquals("EMBEDDED_SIGNUP", res.account().onboardingMethod());
    }

    @Test
    void coexistenceNumbersAreNotRegistered() throws Exception {
        var res = controller(true).embeddedSignup(request(true)).data();
        verify(client).subscribeApp(WABA, TOKEN);
        verify(client, never()).registerPhoneNumber(anyString(), anyString(), anyString());
        assertNull(res.registrationPin());
    }

    @Test
    void registrationFailureStillConnectsWithWarning() throws Exception {
        doThrow(new WhatsAppSendException("Cloud API 400: already registered", false))
                .when(client).registerPhoneNumber(eq(PNID), eq(TOKEN), anyString());
        var res = controller(true).embeddedSignup(request(false)).data();
        assertNull(res.registrationPin());
        assertEquals(1, res.warnings().size());
        assertEquals(WhatsAppAccount.ACTIVE, res.account().status());
    }

    @Test
    void subscribeFailureStopsWithoutSaving() throws Exception {
        doThrow(new WhatsAppSendException("Cloud API 403: no permission", false)).when(client).subscribeApp(WABA, TOKEN);
        ApiException e = assertThrows(ApiException.class, () -> controller(true).embeddedSignup(request(false)));
        assertEquals(HttpStatus.BAD_GATEWAY, e.status());
        verify(accounts, never()).save(any());
    }

    @Test
    void refusesWhenEmbeddedSignupIsNotConfigured() throws Exception {
        ApiException e = assertThrows(ApiException.class, () -> controller(false).embeddedSignup(request(false)));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, e.status());
        verify(client, never()).exchangeCodeForToken(anyString());
    }

    @Test
    void refusesNumberOwnedByAnotherBusinessBeforeCallingMeta() throws Exception {
        WhatsAppAccount other = new WhatsAppAccount();
        other.tenantId = UUID.randomUUID();
        other.phoneNumberId = PNID;
        when(accounts.findByPhoneNumberId(PNID)).thenReturn(Optional.of(other));
        ApiException e = assertThrows(ApiException.class, () -> controller(true).embeddedSignup(request(false)));
        assertEquals(HttpStatus.CONFLICT, e.status());
        verify(client, never()).exchangeCodeForToken(anyString());
    }
}
