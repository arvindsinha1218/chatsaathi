package com.chatsaathi.assistant.billing;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "payments")
public class Payment {
    public static final String CREATED = "CREATED";
    public static final String PAID = "PAID";
    public static final String FAILED = "FAILED";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID userId;
    public String plan;
    public long amountPaise;
    public String currency = "INR";
    public String provider = "RAZORPAY";
    public String providerOrderId;
    public String providerPaymentId;
    public String status = CREATED;
    public String failureReason;
    public Instant createdAt = Instant.now();
    public Instant paidAt;
}
