package com.chatsaathi.assistant.whatsapp;

import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.CryptoService;
import com.chatsaathi.assistant.referral.ReferralService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class QuickConnectServiceTest {
    private static final String PLATFORM_WABA = "100000000000001";
    private static final String PLATFORM_TOKEN = "EAA-platform-system-user-token";
    private static final String PNID = "109876543210987";

    private final UUID tenantId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private final CryptoService crypto = new CryptoService(Base64.getEncoder().encodeToString(new byte[32]));
    private QuickConnectRepository attempts;
    private WhatsAppAccountRepository accounts;
    private WhatsAppClient client;
    private UsageService usage;
    private QuickConnectService service;

    private QuickConnectService build(boolean configured) {
        AppProperties.Whatsapp wa = new AppProperties.Whatsapp("verify", "secret", "https://graph.facebook.com", "v21.0", "", "",
                configured ? PLATFORM_WABA : "", configured ? PLATFORM_TOKEN : "");
        AppProperties props = new AppProperties("https://api.example.com", null, null, wa, null, null, null, null, null, null, null, null, null);
        AuditService audit = mock(AuditService.class);
        WhatsAppOnboardingService onboarding = new WhatsAppOnboardingService(accounts, client, crypto, usage, audit, mock(ReferralService.class));
        return new QuickConnectService(attempts, accounts, client, onboarding, crypto, audit, props);
    }

    @BeforeEach
    void setUp() throws Exception {
        attempts = mock(QuickConnectRepository.class);
        accounts = mock(WhatsAppAccountRepository.class);
        client = mock(WhatsAppClient.class);
        usage = mock(UsageService.class);
        when(usage.activePlan(tenantId)).thenReturn(Optional.of(Plan.STANDARD));
        when(accounts.findByPhoneNumberId(PNID)).thenReturn(Optional.empty());
        when(accounts.countByTenantIdAndStatus(tenantId, WhatsAppAccount.ACTIVE)).thenReturn(0L);
        when(accounts.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(attempts.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(client.listPlatformNumbers()).thenReturn(List.of());
        when(client.addPlatformNumber("91", "9876543210", "Sharma Classes")).thenReturn(PNID);
        when(client.fetchDisplayPhoneNumber(PNID, PLATFORM_TOKEN)).thenReturn("+91 98765 43210");
        service = build(true);
    }

    private QuickConnect pending() {
        QuickConnect qc = new QuickConnect();
        qc.tenantId = tenantId;
        qc.userId = userId;
        qc.phoneNumberId = PNID;
        qc.phoneDisplay = "+91 9876543210";
        qc.verifiedName = "Sharma Classes";
        qc.expiresAt = Instant.now().plusSeconds(600);
        qc.lastCodeSentAt = Instant.now().minusSeconds(120);
        when(attempts.findByIdAndTenantId(qc.id, tenantId)).thenReturn(Optional.of(qc));
        return qc;
    }

    @Test
    void notConfiguredIsUnavailable() {
        QuickConnectService off = build(false);
        assertFalse(off.available());
        ApiException e = assertThrows(ApiException.class, () -> off.start(tenantId, userId, "Sharma Classes", "91", "9876543210", "SMS"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, e.status());
    }

    @Test
    void startAddsTheNumberAndSendsACode() throws Exception {
        QuickConnectService.Started s = service.start(tenantId, userId, "  Sharma   Classes ", "+91", "098765-43210", "sms");
        verify(client).addPlatformNumber("91", "9876543210", "Sharma Classes");
        verify(client).requestVerificationCode(PNID, "SMS", "en_US");
        assertEquals("+91 9876543210", s.phone());
        assertEquals("SMS", s.method());
        ArgumentCaptor<QuickConnect> saved = ArgumentCaptor.forClass(QuickConnect.class);
        verify(attempts).save(saved.capture());
        assertEquals(PNID, saved.getValue().phoneNumberId);
        assertEquals(QuickConnect.CODE_SENT, saved.getValue().status);
    }

    @Test
    void startReusesANumberAlreadyInThePlatformAccount() throws Exception {
        when(client.listPlatformNumbers()).thenReturn(List.of(new WhatsAppClient.PlatformNumber(PNID, "+91 98765 43210")));
        service.start(tenantId, userId, "Sharma Classes", "91", "9876543210", "VOICE");
        verify(client, never()).addPlatformNumber(anyString(), anyString(), anyString());
        verify(client).requestVerificationCode(PNID, "VOICE", "en_US");
    }

    @Test
    void startRefusesANumberOwnedByAnotherBusiness() throws Exception {
        WhatsAppAccount other = new WhatsAppAccount();
        other.tenantId = UUID.randomUUID();
        other.phoneNumberId = PNID;
        when(accounts.findByPhoneNumberId(PNID)).thenReturn(Optional.of(other));
        ApiException e = assertThrows(ApiException.class, () -> service.start(tenantId, userId, "Sharma Classes", "91", "9876543210", "SMS"));
        assertEquals(HttpStatus.CONFLICT, e.status());
        verify(client, never()).requestVerificationCode(anyString(), anyString(), anyString());
    }

    @Test
    void startRejectsBadInputAndTooManyTries() {
        assertThrows(ApiException.class, () -> service.start(tenantId, userId, "Sharma Classes", "91", "123", "SMS"));
        assertThrows(ApiException.class, () -> service.start(tenantId, userId, "AB", "91", "9876543210", "SMS"));
        assertThrows(ApiException.class, () -> service.start(tenantId, userId, "Sharma Classes", "", "9876543210", "SMS"));
        assertThrows(ApiException.class, () -> service.start(tenantId, userId, "Sharma Classes", "91", "9876543210", "EMAIL"));
        when(attempts.countByTenantIdAndCreatedAtAfter(eq(tenantId), any())).thenReturn(5L);
        ApiException e = assertThrows(ApiException.class, () -> service.start(tenantId, userId, "Sharma Classes", "91", "9876543210", "SMS"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, e.status());
    }

    @Test
    void verifyConnectsTheNumberWithThePlatformAccount() throws Exception {
        QuickConnect qc = pending();
        QuickConnectService.Connected c = service.verify(tenantId, userId, qc.id, "123 456");
        verify(client).verifyCode(PNID, "123456");
        verify(client).registerPhoneNumber(eq(PNID), eq(PLATFORM_TOKEN), anyString());
        verify(client).subscribeApp(PLATFORM_WABA, PLATFORM_TOKEN);
        WhatsAppAccount a = c.account();
        assertEquals(WhatsAppAccount.ACTIVE, a.status);
        assertEquals(WhatsAppAccount.QUICK_CONNECT, a.onboardingMethod);
        assertEquals(PLATFORM_WABA, a.wabaId);
        assertEquals("+91 98765 43210", a.displayPhoneNumber);
        assertEquals(PLATFORM_TOKEN, crypto.decrypt(a.accessTokenEncrypted));
        assertNotNull(c.registrationPin());
        assertEquals(c.registrationPin(), crypto.decrypt(a.registrationPinEncrypted));
        assertEquals(QuickConnect.VERIFIED, qc.status);
        assertTrue(c.warnings().isEmpty());
    }

    @Test
    void wrongCodesAreCountedAndLimited() throws Exception {
        QuickConnect qc = pending();
        doThrow(new WhatsAppSendException("Cloud API 400: {\"error\":{\"message\":\"Invalid code\"}}", false))
                .when(client).verifyCode(PNID, "111111");
        ApiException e = assertThrows(ApiException.class, () -> service.verify(tenantId, userId, qc.id, "111111"));
        assertTrue(e.getMessage().contains("Invalid code"));
        assertEquals(1, qc.failedAttempts);
        qc.failedAttempts = QuickConnectService.MAX_FAILED_CODES;
        ApiException locked = assertThrows(ApiException.class, () -> service.verify(tenantId, userId, qc.id, "222222"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, locked.status());
        verify(client, never()).verifyCode(PNID, "222222");
        verify(accounts, never()).save(any());
    }

    @Test
    void verifyRefusesExpiredFinishedOrOtherBusinessesRequests() {
        QuickConnect qc = pending();
        assertThrows(ApiException.class, () -> service.verify(tenantId, userId, qc.id, "12345"));
        qc.expiresAt = Instant.now().minusSeconds(1);
        assertThrows(ApiException.class, () -> service.verify(tenantId, userId, qc.id, "123456"));
        qc.expiresAt = Instant.now().plusSeconds(600);
        qc.status = QuickConnect.VERIFIED;
        assertThrows(ApiException.class, () -> service.verify(tenantId, userId, qc.id, "123456"));
        ApiException notMine = assertThrows(ApiException.class, () -> service.verify(UUID.randomUUID(), userId, qc.id, "123456"));
        assertEquals(HttpStatus.NOT_FOUND, notMine.status());
    }

    @Test
    void resendWaitsAMinuteAndStopsAfterFiveCodes() throws Exception {
        QuickConnect qc = pending();
        service.resend(tenantId, qc.id, "VOICE");
        verify(client).requestVerificationCode(PNID, "VOICE", "en_US");
        assertEquals(2, qc.codeSends);
        ApiException tooSoon = assertThrows(ApiException.class, () -> service.resend(tenantId, qc.id, "SMS"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, tooSoon.status());
        qc.lastCodeSentAt = Instant.now().minusSeconds(120);
        qc.codeSends = QuickConnectService.MAX_CODE_SENDS;
        assertThrows(ApiException.class, () -> service.resend(tenantId, qc.id, "SMS"));
    }

    @Test
    void metaErrorMessagePrefersTheUserMessage() {
        WhatsAppSendException e = new WhatsAppSendException(
                "Cloud API 400: {\"error\":{\"message\":\"(#136024) Param error\",\"error_user_msg\":\"The phone number is already on WhatsApp\"}}", false);
        assertEquals("The phone number is already on WhatsApp", WhatsAppClient.metaErrorMessage(e));
    }
}
