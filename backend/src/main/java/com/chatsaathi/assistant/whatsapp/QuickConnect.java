package com.chatsaathi.assistant.whatsapp;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** One Quick connect attempt: the number was added and a code was sent; waiting for the business to type it. */
@Entity
@Table(name = "whatsapp_quick_connects")
public class QuickConnect {
    public static final String CODE_SENT = "CODE_SENT";
    public static final String VERIFIED = "VERIFIED";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID userId;
    public String phoneNumberId;
    public String phoneDisplay;
    public String verifiedName;
    public String status = CODE_SENT;
    public int failedAttempts;
    public int codeSends = 1;
    public Instant lastCodeSentAt = Instant.now();
    public Instant expiresAt;
    public Instant createdAt = Instant.now();
}
