package com.chatsaathi.assistant.tenant;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ai_settings")
public class AiSettings {
    public static final String DEFAULT_HANDOVER_MESSAGE =
            "Thank you for your message. I'm connecting you with our team, and someone will reply to you shortly.";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public boolean aiEnabled = true;
    public String customInstructions;
    public String handoverMessage = DEFAULT_HANDOVER_MESSAGE;
    public double confidenceThreshold = 0.6;
    public int maxHistoryMessages = 6;
    public Instant updatedAt = Instant.now();

    public String effectiveHandoverMessage() {
        return handoverMessage == null || handoverMessage.isBlank() ? DEFAULT_HANDOVER_MESSAGE : handoverMessage;
    }
}
