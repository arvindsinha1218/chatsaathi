package com.chatsaathi.assistant.whatsapp;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "whatsapp_accounts")
public class WhatsAppAccount {
    public static final String ACTIVE = "ACTIVE";
    public static final String DISCONNECTED = "DISCONNECTED";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public String wabaId;
    public String phoneNumberId;
    public String displayPhoneNumber;
    /** AES-GCM encrypted. Never serialise or log. */
    public String accessTokenEncrypted;
    public String status = "PENDING";
    public Instant createdAt = Instant.now();
}
