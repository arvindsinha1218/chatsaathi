package com.chatsaathi.assistant.auth;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** Only the SHA-256 hash of the refresh token is stored. */
@Entity
@Table(name = "refresh_tokens")
public class RefreshToken {
    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID userId;
    public String tokenHash;
    public Instant expiresAt;
    public boolean revoked;
    public Instant createdAt = Instant.now();
}
