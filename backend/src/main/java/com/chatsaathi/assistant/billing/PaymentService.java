package com.chatsaathi.assistant.billing;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.tenant.TenantRepository;
import com.chatsaathi.assistant.user.AppUserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

/** Pay-per-month checkout through Razorpay: each paid order adds one month to the business's subscription. */
@Service
public class PaymentService {
    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    static final int PERIOD_DAYS = 30;

    public record Checkout(String keyId, String orderId, long amountPaise, String currency, String planName,
                           String businessName, String customerName, String customerEmail) {}

    private final RazorpayClient razorpay;
    private final PaymentRepository payments;
    private final SubscriptionRepository subscriptions;
    private final TenantRepository tenants;
    private final AppUserRepository users;
    private final AuditService audit;
    private final ObjectMapper json;

    public PaymentService(RazorpayClient razorpay, PaymentRepository payments, SubscriptionRepository subscriptions,
                          TenantRepository tenants, AppUserRepository users, AuditService audit, ObjectMapper json) {
        this.razorpay = razorpay;
        this.payments = payments;
        this.subscriptions = subscriptions;
        this.tenants = tenants;
        this.users = users;
        this.audit = audit;
        this.json = json;
    }

    public boolean enabled() {
        return razorpay.isConfigured();
    }

    /** Creates a Razorpay order for one month of the plan and returns what Razorpay Checkout needs. */
    public Checkout startCheckout(UUID tenantId, UUID userId, Plan plan) {
        if (!enabled()) {
            throw new ApiException(HttpStatus.NOT_IMPLEMENTED,
                    "Online payments are not enabled yet. Contact support to pay for the " + plan.displayName + " plan.");
        }
        Payment p = new Payment();
        p.tenantId = tenantId;
        p.userId = userId;
        p.plan = plan.name();
        p.amountPaise = plan.monthlyPricePaise;
        try {
            p.providerOrderId = razorpay.createOrder(p.amountPaise, p.currency, "cs_" + p.id.toString().replace("-", "").substring(0, 20),
                    Map.of("tenant_id", tenantId.toString(), "plan", plan.name()));
        } catch (RazorpayClient.PaymentProviderException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Couldn't start the payment. Please try again in a minute.");
        }
        payments.save(p);
        String business = tenants.findById(tenantId).map(t -> t.name).orElse("ChatSaathi");
        var user = users.findById(userId);
        return new Checkout(razorpay.keyId(), p.providerOrderId, p.amountPaise, p.currency, plan.displayName, business,
                user.map(u -> u.name).orElse(null), user.map(u -> u.email).orElse(null));
    }

    /** Called by the browser after Razorpay Checkout succeeds. The signature proves Razorpay sent the result. */
    @Transactional
    public Subscription confirm(UUID tenantId, String orderId, String paymentId, String signature) {
        Payment p = payments.findByProviderOrderId(orderId)
                .filter(x -> x.tenantId.equals(tenantId))
                .orElseThrow(() -> ApiException.notFound("Payment"));
        if (!razorpay.isValidPaymentSignature(orderId, paymentId, signature)) {
            throw ApiException.badRequest("We couldn't verify this payment. If money was taken, it will be applied automatically or refunded.");
        }
        if (!Payment.PAID.equals(p.status)) {
            ensureCaptured(p, paymentId);
            markPaid(p, paymentId);
        }
        return subscriptions.findFirstByTenantIdOrderByCreatedAtDesc(tenantId).orElseThrow();
    }

    /**
     * Checks Razorpay's own record of the payment: same order, full amount, and captured.
     * A payment that is only authorized is captured here; otherwise Razorpay would refund it after a few days.
     */
    private void ensureCaptured(Payment p, String paymentId) {
        RazorpayClient.PaymentInfo info;
        try {
            info = razorpay.fetchPayment(paymentId);
            if (!p.providerOrderId.equals(info.orderId()) || info.amountPaise() != p.amountPaise
                    || !p.currency.equalsIgnoreCase(info.currency())) {
                log.warn("Razorpay payment {} does not match order {}", paymentId, p.providerOrderId);
                throw ApiException.badRequest("This payment doesn't match your order. Please contact support.");
            }
            if ("authorized".equals(info.status())) info = razorpay.capture(paymentId, p.amountPaise, p.currency);
        } catch (RazorpayClient.PaymentProviderException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY,
                    "Your payment went through but we couldn't confirm it yet. It will be applied automatically in a few minutes.");
        }
        if (!"captured".equals(info.status())) {
            throw ApiException.badRequest("The payment hasn't completed (status: " + info.status() + "). No month was added.");
        }
    }

    /** Razorpay webhook: the backstop when the browser closes before confirm() is called. Body is already verified. */
    @Transactional
    public void handleWebhook(byte[] body) throws IOException {
        JsonNode root = json.readTree(body);
        String event = root.path("event").asText("");
        JsonNode payment = root.path("payload").path("payment").path("entity");
        String orderId = payment.path("order_id").asText("");
        if (orderId.isEmpty()) orderId = root.path("payload").path("order").path("entity").path("id").asText("");
        String paymentId = payment.path("id").asText(null);
        if (orderId.isEmpty()) return;
        var found = payments.findByProviderOrderId(orderId);
        if (found.isEmpty()) {
            log.info("Razorpay webhook {} for unknown order ignored", event);
            return;
        }
        Payment p = found.get();
        long amount = payment.path("amount").asLong(-1);
        if (amount < 0) amount = root.path("payload").path("order").path("entity").path("amount_paid").asLong(-1);
        String currency = payment.path("currency").asText(root.path("payload").path("order").path("entity").path("currency").asText(""));
        boolean amountOk = amount == p.amountPaise && p.currency.equalsIgnoreCase(currency);
        switch (event) {
            case "payment.captured", "order.paid" -> {
                if (amountOk) markPaid(p, paymentId);
                else log.warn("Razorpay webhook {} for order {} has amount {} (expected {}); not applied", event, orderId, amount, p.amountPaise);
            }
            case "payment.failed" -> payments.markFailed(p.id, paymentId,
                    payment.path("error_description").asText("Payment failed"));
            default -> log.debug("Razorpay webhook {} ignored", event);
        }
    }

    /** Applies a payment once, however many times confirm() and webhooks report it. */
    void markPaid(Payment p, String paymentId) {
        Instant now = Instant.now();
        if (payments.markPaid(p.id, paymentId, now) == 0) return; // already applied
        Instant base = subscriptions.findFirstByTenantIdOrderByCreatedAtDesc(p.tenantId)
                .filter(s -> s.isUsable(now))
                .map(s -> s.currentPeriodEnd)
                .orElse(now);
        Subscription s = new Subscription();
        s.tenantId = p.tenantId;
        s.plan = p.plan;
        s.status = Subscription.ACTIVE;
        s.currentPeriodStart = now;
        s.currentPeriodEnd = base.plus(PERIOD_DAYS, ChronoUnit.DAYS);
        subscriptions.save(s);
        audit.log(p.tenantId, p.userId, "PAYMENT_RECEIVED", "plan=" + p.plan + " amount_paise=" + p.amountPaise
                + " order=" + p.providerOrderId + " payment=" + paymentId + " until=" + s.currentPeriodEnd);
    }
}
