package com.chatsaathi.assistant.tenant;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface AiSettingsRepository extends JpaRepository<AiSettings, UUID> {
    Optional<AiSettings> findByTenantId(UUID tenantId);
}
