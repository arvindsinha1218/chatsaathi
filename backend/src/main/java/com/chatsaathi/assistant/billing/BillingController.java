package com.chatsaathi.assistant.billing;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@RestController
public class BillingController {

    public record PlanDto(String code, String name, long monthlyPricePaise, int maxUsers, int maxWhatsappNumbers,
                          long aiRepliesPerMonth, boolean pdfKnowledgeBase) {}

    /** onlinePayments: whether Razorpay checkout is available. */
    public record SubscriptionDto(String plan, String planName, String status, Instant currentPeriodEnd, boolean usable,
                                  boolean onlinePayments) {}

    public record PaymentDto(UUID id, String plan, long amountPaise, String currency, String status, String paymentId,
                             Instant createdAt, Instant paidAt) {}

    public record VerifyRequest(@NotBlank String orderId, @NotBlank String paymentId, @NotBlank String signature) {}

    public record UsageSummary(String period, long aiRepliesUsed, long aiRepliesLimit, long aiTokens,
                               long inboundMessages, long outboundMessages) {}

    public record CheckoutRequest(@NotNull Plan plan) {}

    private final UsageService usage;
    private final PaymentService paymentService;
    private final PaymentRepository payments;
    private final RazorpayClient razorpay;

    public BillingController(UsageService usage, PaymentService paymentService, PaymentRepository payments, RazorpayClient razorpay) {
        this.usage = usage;
        this.paymentService = paymentService;
        this.payments = payments;
        this.razorpay = razorpay;
    }

    @GetMapping("/billing/plans")
    public ApiResponse<List<PlanDto>> plans() {
        return ApiResponse.ok(Arrays.stream(Plan.values())
                .map(p -> new PlanDto(p.name(), p.displayName, p.monthlyPricePaise, p.maxUsers, p.maxWhatsappNumbers,
                        p.aiRepliesPerMonth, p.pdfKnowledgeBase))
                .toList());
    }

    @GetMapping("/billing/subscription")
    public ApiResponse<SubscriptionDto> subscription() {
        Subscription s = usage.subscription(CurrentUser.tenantId()).orElseThrow(() -> ApiException.notFound("Subscription"));
        return ApiResponse.ok(new SubscriptionDto(s.plan, s.planEnum().displayName, s.status, s.currentPeriodEnd,
                s.isUsable(Instant.now()), paymentService.enabled()));
    }

    @GetMapping("/usage/summary")
    public ApiResponse<UsageSummary> usageSummary() {
        UUID t = CurrentUser.tenantId();
        long limit = usage.activePlan(t).map(p -> p.aiRepliesPerMonth).orElse(0L);
        return ApiResponse.ok(new UsageSummary(UsageService.currentPeriod(),
                usage.used(t, UsageRecord.AI_REPLY), limit,
                usage.used(t, UsageRecord.AI_TOKENS),
                usage.used(t, UsageRecord.INBOUND_MESSAGE),
                usage.used(t, UsageRecord.OUTBOUND_MESSAGE)));
    }

    @GetMapping("/billing/payments")
    public ApiResponse<List<PaymentDto>> paymentHistory() {
        return ApiResponse.ok(payments.findTop12ByTenantIdOrderByCreatedAtDesc(CurrentUser.tenantId()).stream()
                .filter(p -> !Payment.CREATED.equals(p.status))
                .map(p -> new PaymentDto(p.id, p.plan, p.amountPaise, p.currency, p.status, p.providerPaymentId, p.createdAt, p.paidAt))
                .toList());
    }

    /** Starts a Razorpay order for one month of the plan. 501 when Razorpay keys are not configured. */
    @PostMapping("/billing/checkout")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<PaymentService.Checkout> checkout(@Valid @RequestBody CheckoutRequest req) {
        return ApiResponse.ok(paymentService.startCheckout(CurrentUser.tenantId(), CurrentUser.userId(), req.plan()));
    }

    /** Confirms a Razorpay Checkout result (signature-checked) and extends the subscription. */
    @PostMapping("/billing/verify")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<SubscriptionDto> verify(@Valid @RequestBody VerifyRequest req) {
        Subscription s = paymentService.confirm(CurrentUser.tenantId(), req.orderId(), req.paymentId(), req.signature());
        return ApiResponse.ok(new SubscriptionDto(s.plan, s.planEnum().displayName, s.status, s.currentPeriodEnd,
                s.isUsable(Instant.now()), true));
    }

    /** Razorpay webhook (payment.captured, order.paid, payment.failed). Rejected unless signed with the webhook secret. */
    @PostMapping("/billing/webhook")
    public ResponseEntity<String> paymentWebhook(@RequestHeader(name = "X-Razorpay-Signature", required = false) String signature,
                                                 @RequestBody byte[] body) throws IOException {
        if (!razorpay.webhookConfigured()) return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body("Not configured");
        if (!razorpay.isValidWebhookSignature(body, signature)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid signature");
        }
        paymentService.handleWebhook(body);
        return ResponseEntity.ok("OK");
    }
}
