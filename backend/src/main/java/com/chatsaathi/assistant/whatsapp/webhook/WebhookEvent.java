package com.chatsaathi.assistant.whatsapp.webhook;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "webhook_events")
public class WebhookEvent {
    public static final String RECEIVED = "RECEIVED";
    public static final String PROCESSED = "PROCESSED";
    public static final String FAILED = "FAILED";
    public static final String DEAD = "DEAD";

    @Id public UUID id = UUID.randomUUID();
    /** SHA-256 of the raw body: identical redeliveries are stored once. */
    public String eventKey;
    public String payload;
    public String status = RECEIVED;
    public int attempts;
    public String lastError;
    public Instant nextAttemptAt;
    public Instant createdAt = Instant.now();
    public Instant processedAt;
}
