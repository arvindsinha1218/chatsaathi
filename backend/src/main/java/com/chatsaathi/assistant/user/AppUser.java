package com.chatsaathi.assistant.user;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "users")
public class AppUser {
    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public String name;
    public String email;
    public String passwordHash;
    public String role = "OWNER";   // OWNER | AGENT
    public String status = "ACTIVE";
    public Instant createdAt = Instant.now();
}
