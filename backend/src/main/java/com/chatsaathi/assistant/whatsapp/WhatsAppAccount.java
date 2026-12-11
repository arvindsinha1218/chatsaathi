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
    public static final String MANUAL = "MANUAL";
    public static final String EMBEDDED_SIGNUP = "EMBEDDED_SIGNUP";
    /** Added with a phone number + OTP to ChatSaathi's own WhatsApp Business account (no Facebook login). */
    public static final String QUICK_CONNECT = "QUICK_CONNECT";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public String wabaId;
    public String phoneNumberId;
    public String displayPhoneNumber;
    /** AES-GCM encrypted. Never serialise or log. */
    public String accessTokenEncrypted;
    public String status = "PENDING";
    public String onboardingMethod = MANUAL;
    /** Two-step verification PIN ChatSaathi set when registering the number. AES-GCM encrypted. */
    public String registrationPinEncrypted;
    public Instant createdAt = Instant.now();
}
