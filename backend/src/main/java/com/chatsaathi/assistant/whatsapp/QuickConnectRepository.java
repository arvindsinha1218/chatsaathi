package com.chatsaathi.assistant.whatsapp;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface QuickConnectRepository extends JpaRepository<QuickConnect, UUID> {
    Optional<QuickConnect> findByIdAndTenantId(UUID id, UUID tenantId);

    /** Attempts started by this business recently (limits how many numbers it can try per hour). */
    long countByTenantIdAndCreatedAtAfter(UUID tenantId, Instant since);
}
