package com.chatsaathi.assistant.auth;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** A single-use link from the mobile app into the web app. Only the SHA-256 hash of the token is stored. */
@Entity
@Table(name = "login_handoffs")
public class LoginHandoff {
    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID userId;
    public String tokenHash;
    public Instant expiresAt;
    public Instant usedAt;
    public Instant createdAt = Instant.now();
}
