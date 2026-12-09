package com.chatsaathi.assistant.conversation;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "conversations")
public class Conversation {
    public static final String OPEN = "OPEN";
    public static final String HUMAN_HANDOVER = "HUMAN_HANDOVER";
    public static final String CLOSED = "CLOSED";
    /** Meta allows free-form replies only within 24 hours of the customer's last message. */
    public static final Duration SERVICE_WINDOW = Duration.ofHours(24);

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID contactId;
    public String status = OPEN;
    public UUID assignedTo;
    public boolean aiEnabled = true;
    public Instant lastMessageAt;
    public Instant lastInboundAt;
    /** ISO 639-1 code of the customer's language, as the AI detected it. */
    public String language;
    public String lastIntent;
    /** The AI's rolling memory of this conversation, fed back into later prompts. */
    public String summary;
    public Instant createdAt = Instant.now();

    public boolean serviceWindowOpen(Instant now) {
        return lastInboundAt != null && lastInboundAt.plus(SERVICE_WINDOW).isAfter(now);
    }

    public boolean aiShouldReply() {
        return aiEnabled && assignedTo == null && OPEN.equals(status);
    }
}
