package com.chatsaathi.assistant.billing;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.Hashing;
import com.chatsaathi.assistant.tenant.TenantRepository;
import com.chatsaathi.assistant.user.AppUserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class PaymentServiceTest {
    private static final String KEY_SECRET = "test-key-secret";
    private static final String WEBHOOK_SECRET = "test-webhook-secret";

    private final UUID tenantId = UUID.randomUUID();
    private PaymentRepository payments;
    private SubscriptionRepository subscriptions;
    private RazorpayClient razorpay;
    private PaymentService service;
    private Payment payment;

    private static RazorpayClient client(String keyId, String keySecret, String webhookSecret) {
        AppProperties props = new AppProperties(null, null, null, null, null, null, null, null, null, null, null, null,
                new AppProperties.Razorpay(keyId, keySecret, webhookSecret, null));
        return new RazorpayClient(props);
    }

    private static String hmac(String secret, byte[] data) {
        return HexFormat.of().formatHex(Hashing.hmacSha256(secret.getBytes(StandardCharsets.UTF_8), data));
    }

    @BeforeEach
    void setUp() {
        payments = mock(PaymentRepository.class);
        subscriptions = mock(SubscriptionRepository.class);
        razorpay = spy(client("rzp_test_x", KEY_SECRET, WEBHOOK_SECRET));
        service = new PaymentService(razorpay, payments, subscriptions, mock(TenantRepository.class),
                mock(AppUserRepository.class), mock(AuditService.class), new ObjectMapper());
        payment = new Payment();
        payment.tenantId = tenantId;
        payment.plan = Plan.STANDARD.name();
        payment.amountPaise = Plan.STANDARD.monthlyPricePaise;
        payment.providerOrderId = "order_abc";
        when(payments.findByProviderOrderId("order_abc")).thenReturn(Optional.of(payment));
    }

    @Test
    void checksCheckoutAndWebhookSignatures() {
        String sig = hmac(KEY_SECRET, "order_abc|pay_123".getBytes(StandardCharsets.UTF_8));
        assertTrue(razorpay.isValidPaymentSignature("order_abc", "pay_123", sig));
        assertFalse(razorpay.isValidPaymentSignature("order_abc", "pay_999", sig));
        assertFalse(razorpay.isValidPaymentSignature("order_abc", "pay_123", null));

        byte[] body = "{\"event\":\"payment.captured\"}".getBytes(StandardCharsets.UTF_8);
        assertTrue(razorpay.isValidWebhookSignature(body, hmac(WEBHOOK_SECRET, body)));
        assertFalse(razorpay.isValidWebhookSignature(body, hmac(KEY_SECRET, body)));
        assertFalse(client("k", "s", "").isValidWebhookSignature(body, "anything"));
    }

    @Test
    void checkoutIsRefusedWhenRazorpayIsNotConfigured() {
        PaymentService off = new PaymentService(client("", "", ""), payments, subscriptions, null, null, null, new ObjectMapper());
        assertFalse(off.enabled());
        ApiException e = assertThrows(ApiException.class, () -> off.startCheckout(tenantId, UUID.randomUUID(), Plan.STANDARD));
        assertEquals(HttpStatus.NOT_IMPLEMENTED, e.status());
    }

    private String sig(String paymentId) {
        return hmac(KEY_SECRET, ("order_abc|" + paymentId).getBytes(StandardCharsets.UTF_8));
    }

    private void razorpayReports(String paymentId, long amount, String status) throws Exception {
        doReturn(new RazorpayClient.PaymentInfo(paymentId, "order_abc", amount, "INR", status)).when(razorpay).fetchPayment(paymentId);
    }

    @Test
    void verifiedPaymentAddsAMonthAfterTheCurrentPeriod() throws Exception {
        razorpayReports("pay_123", 9_900, "captured");
        Subscription trial = new Subscription();
        trial.tenantId = tenantId;
        trial.plan = Plan.STANDARD.name();
        trial.status = Subscription.TRIAL;
        trial.currentPeriodEnd = Instant.now().plus(10, ChronoUnit.DAYS);
        when(subscriptions.findFirstByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(Optional.of(trial));
        when(payments.markPaid(eq(payment.id), eq("pay_123"), any())).thenReturn(1);

        service.confirm(tenantId, "order_abc", "pay_123", hmac(KEY_SECRET, "order_abc|pay_123".getBytes(StandardCharsets.UTF_8)));

        ArgumentCaptor<Subscription> saved = ArgumentCaptor.forClass(Subscription.class);
        verify(subscriptions).save(saved.capture());
        assertEquals(Subscription.ACTIVE, saved.getValue().status);
        assertEquals(trial.currentPeriodEnd.plus(30, ChronoUnit.DAYS), saved.getValue().currentPeriodEnd);
    }

    @Test
    void authorizedPaymentIsCapturedBeforeTheMonthIsAdded() throws Exception {
        razorpayReports("pay_123", 9_900, "authorized");
        doReturn(new RazorpayClient.PaymentInfo("pay_123", "order_abc", 9_900, "INR", "captured"))
                .when(razorpay).capture("pay_123", 9_900, "INR");
        Subscription after = new Subscription();
        after.plan = Plan.STANDARD.name();
        after.status = Subscription.ACTIVE;
        after.currentPeriodEnd = Instant.now().plus(30, ChronoUnit.DAYS);
        when(subscriptions.findFirstByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(Optional.empty(), Optional.of(after));
        when(payments.markPaid(eq(payment.id), eq("pay_123"), any())).thenReturn(1);

        service.confirm(tenantId, "order_abc", "pay_123", sig("pay_123"));

        verify(razorpay).capture("pay_123", 9_900, "INR");
        verify(subscriptions).save(any());
    }

    @Test
    void wrongAmountOrUnfinishedPaymentAddsNothing() throws Exception {
        razorpayReports("pay_cheap", 100, "captured");
        assertThrows(ApiException.class, () -> service.confirm(tenantId, "order_abc", "pay_cheap", sig("pay_cheap")));
        razorpayReports("pay_failed", 9_900, "failed");
        assertThrows(ApiException.class, () -> service.confirm(tenantId, "order_abc", "pay_failed", sig("pay_failed")));
        verify(payments, never()).markPaid(any(), anyString(), any());
    }

    @Test
    void razorpayOutageDuringConfirmLeavesItToTheWebhook() throws Exception {
        doThrow(new RazorpayClient.PaymentProviderException("down")).when(razorpay).fetchPayment("pay_123");
        ApiException e = assertThrows(ApiException.class, () -> service.confirm(tenantId, "order_abc", "pay_123", sig("pay_123")));
        assertEquals(HttpStatus.BAD_GATEWAY, e.status());
        verify(payments, never()).markPaid(any(), anyString(), any());
    }

    @Test
    void badSignatureOrOtherBusinessIsRejected() {
        assertThrows(ApiException.class, () -> service.confirm(tenantId, "order_abc", "pay_123", "forged"));
        assertThrows(ApiException.class, () -> service.confirm(UUID.randomUUID(), "order_abc", "pay_123",
                hmac(KEY_SECRET, "order_abc|pay_123".getBytes(StandardCharsets.UTF_8))));
        verify(payments, never()).markPaid(any(), anyString(), any());
    }

    @Test
    void webhookAppliesAPaymentOnlyOnce() throws Exception {
        when(subscriptions.findFirstByTenantIdOrderByCreatedAtDesc(tenantId)).thenReturn(Optional.empty());
        when(payments.markPaid(eq(payment.id), eq("pay_123"), any())).thenReturn(1, 0);
        byte[] body = """
                {"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_123","order_id":"order_abc","amount":9900,"currency":"INR"}}}}
                """.getBytes(StandardCharsets.UTF_8);

        service.handleWebhook(body);
        service.handleWebhook(body); // Razorpay retries, or confirm() already ran

        verify(subscriptions, times(1)).save(any());
    }

    @Test
    void webhookWithTheWrongAmountIsNotApplied() throws Exception {
        byte[] body = """
                {"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1","order_id":"order_abc","amount":100,"currency":"INR"}}}}
                """.getBytes(StandardCharsets.UTF_8);
        service.handleWebhook(body);
        verify(payments, never()).markPaid(any(), anyString(), any());
    }

    @Test
    void failedPaymentWebhookMarksTheOrderFailed() throws Exception {
        byte[] body = """
                {"event":"payment.failed","payload":{"payment":{"entity":{"id":"pay_9","order_id":"order_abc","error_description":"Bank declined"}}}}
                """.getBytes(StandardCharsets.UTF_8);
        service.handleWebhook(body);
        verify(payments).markFailed(payment.id, "pay_9", "Bank declined");
        verify(subscriptions, never()).save(any());
    }
}
