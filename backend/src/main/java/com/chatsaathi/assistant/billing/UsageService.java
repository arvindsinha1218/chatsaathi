package com.chatsaathi.assistant.billing;

import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

@Service
public class UsageService {
    public static final ZoneId BILLING_ZONE = ZoneId.of("Asia/Kolkata");

    private final UsageRecordRepository usage;
    private final SubscriptionRepository subscriptions;

    public UsageService(UsageRecordRepository usage, SubscriptionRepository subscriptions) {
        this.usage = usage;
        this.subscriptions = subscriptions;
    }

    public static String currentPeriod() {
        return YearMonth.now(BILLING_ZONE).toString();
    }

    public void record(UUID tenantId, String metric, long quantity) {
        if (quantity <= 0) return;
        UsageRecord r = new UsageRecord();
        r.tenantId = tenantId;
        r.metric = metric;
        r.quantity = quantity;
        r.period = currentPeriod();
        usage.save(r);
    }

    public long used(UUID tenantId, String metric) {
        return usage.total(tenantId, metric, currentPeriod());
    }

    public Optional<Subscription> subscription(UUID tenantId) {
        return subscriptions.findFirstByTenantIdOrderByCreatedAtDesc(tenantId);
    }

    /** Plan of a usable subscription, or empty when expired / cancelled. */
    public Optional<Plan> activePlan(UUID tenantId) {
        return subscription(tenantId).filter(s -> s.isUsable(Instant.now())).map(Subscription::planEnum);
    }

    /** True when the tenant has a usable subscription with AI replies left this month. */
    public boolean canUseAi(UUID tenantId) {
        return activePlan(tenantId).map(p -> used(tenantId, UsageRecord.AI_REPLY) < p.aiRepliesPerMonth).orElse(false);
    }
}
