package com.chatsaathi.assistant.conversation;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ContactRepository extends JpaRepository<Contact, UUID> {
    Optional<Contact> findByTenantIdAndPhoneNumber(UUID tenantId, String phoneNumber);

    Optional<Contact> findByIdAndTenantId(UUID id, UUID tenantId);
}
