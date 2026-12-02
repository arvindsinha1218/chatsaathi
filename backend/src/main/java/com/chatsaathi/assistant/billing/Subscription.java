package com.chatsaathi.assistant.billing;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "subscriptions")
public class Subscription {
    public static final String TRIAL = "TRIAL";
    public static final String ACTIVE = "ACTIVE";
    public static final String PAST_DUE = "PAST_DUE";
    public static final String CANCELLED = "CANCELLED";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public String plan;
    public String status;
    public Instant currentPeriodStart;
    public Instant currentPeriodEnd;
    public Instant createdAt = Instant.now();

    public Plan planEnum() {
        return Plan.valueOf(plan);
    }

    public boolean isUsable(Instant now) {
        return (ACTIVE.equals(status) || TRIAL.equals(status)) && currentPeriodEnd.isAfter(now);
    }
}
