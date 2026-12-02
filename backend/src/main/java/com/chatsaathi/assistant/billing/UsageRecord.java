package com.chatsaathi.assistant.billing;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "usage_records")
public class UsageRecord {
    public static final String AI_REPLY = "AI_REPLY";
    public static final String AI_TOKENS = "AI_TOKENS";
    public static final String EMBEDDING_TOKENS = "EMBEDDING_TOKENS";
    public static final String INBOUND_MESSAGE = "INBOUND_MESSAGE";
    public static final String OUTBOUND_MESSAGE = "OUTBOUND_MESSAGE";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public String metric;
    public long quantity;
    public String period; // YYYY-MM in Asia/Kolkata
    public Instant createdAt = Instant.now();
}
