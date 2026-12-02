package com.chatsaathi.assistant.whatsapp;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WhatsAppAccountRepository extends JpaRepository<WhatsAppAccount, UUID> {
    Optional<WhatsAppAccount> findByPhoneNumberId(String phoneNumberId);

    Optional<WhatsAppAccount> findByIdAndTenantId(UUID id, UUID tenantId);

    List<WhatsAppAccount> findByTenantIdOrderByCreatedAt(UUID tenantId);

    Optional<WhatsAppAccount> findFirstByTenantIdAndStatusOrderByCreatedAt(UUID tenantId, String status);

    long countByTenantIdAndStatus(UUID tenantId, String status);
}
