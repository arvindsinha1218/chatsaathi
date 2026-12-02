package com.chatsaathi.assistant.billing;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@RestController
public class BillingController {

    public record PlanDto(String code, String name, long monthlyPricePaise, int maxUsers, int maxWhatsappNumbers,
                          long aiRepliesPerMonth, boolean pdfKnowledgeBase) {}

    public record SubscriptionDto(String plan, String planName, String status, Instant currentPeriodEnd, boolean usable) {}

    public record UsageSummary(String period, long aiRepliesUsed, long aiRepliesLimit, long aiTokens,
                               long inboundMessages, long outboundMessages) {}

    public record CheckoutRequest(@NotNull Plan plan) {}

    private final UsageService usage;

    public BillingController(UsageService usage) {
        this.usage = usage;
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
                s.isUsable(Instant.now())));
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

    /**
     * Payment gateway integration (e.g. Razorpay Subscriptions) is intentionally not wired up yet.
     * For pilots, upgrades are applied manually by the platform operator.
     */
    @PostMapping("/billing/checkout")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<ApiResponse<Void>> checkout(@Valid @RequestBody CheckoutRequest req) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).body(ApiResponse.fail(
                "Online payments are not enabled yet. Contact support to move to the " + req.plan().displayName + " plan."));
    }

    /** Placeholder: must verify the payment provider's signature before trusting any payload. */
    @PostMapping("/billing/webhook")
    public ResponseEntity<ApiResponse<Void>> paymentWebhook() {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).body(ApiResponse.fail("Payment webhooks are not enabled"));
    }
}
