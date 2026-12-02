package com.chatsaathi.assistant.common;

import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class AuditService {

    private final AuditLogRepository repository;

    public AuditService(AuditLogRepository repository) {
        this.repository = repository;
    }

    /** Never pass secrets (tokens, passwords) in details. */
    public void log(UUID tenantId, UUID userId, String action, String details) {
        AuditLog entry = new AuditLog();
        entry.tenantId = tenantId;
        entry.userId = userId;
        entry.action = action;
        entry.details = details;
        repository.save(entry);
    }
}
