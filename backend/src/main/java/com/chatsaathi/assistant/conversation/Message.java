package com.chatsaathi.assistant.conversation;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "messages")
public class Message {
    public static final String INBOUND = "INBOUND";
    public static final String OUTBOUND = "OUTBOUND";

    // sender types
    public static final String CUSTOMER = "CUSTOMER";
    public static final String AI = "AI";
    public static final String AGENT = "AGENT";
    public static final String SYSTEM = "SYSTEM";

    // delivery statuses
    public static final String RECEIVED = "RECEIVED";
    public static final String PENDING = "PENDING";
    public static final String RETRY_PENDING = "RETRY_PENDING";
    public static final String SENT = "SENT";
    public static final String DELIVERED = "DELIVERED";
    public static final String READ = "READ";
    public static final String FAILED = "FAILED";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID conversationId;
    public String externalMessageId;
    public String direction;
    public String senderType;
    public String messageType = "text";
    public String content;
    public String deliveryStatus;
    public String errorMessage;
    public int retryCount;
    public Instant nextRetryAt;
    public Instant createdAt = Instant.now();
}
