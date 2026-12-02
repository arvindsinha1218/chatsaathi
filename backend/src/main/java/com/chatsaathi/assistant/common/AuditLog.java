package com.chatsaathi.assistant.common;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "audit_logs")
public class AuditLog {
    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID userId;
    public String action;
    public String details;
    public Instant createdAt = Instant.now();
}
