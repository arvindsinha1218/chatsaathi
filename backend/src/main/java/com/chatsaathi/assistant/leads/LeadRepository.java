package com.chatsaathi.assistant.leads;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LeadRepository extends JpaRepository<Lead, UUID> {
    List<Lead> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    List<Lead> findByTenantIdAndStatusOrderByCreatedAtDesc(UUID tenantId, String status);

    List<Lead> findByTenantIdAndContactId(UUID tenantId, UUID contactId);

    Optional<Lead> findByIdAndTenantId(UUID id, UUID tenantId);

    Optional<Lead> findFirstByTenantIdAndContactIdOrderByCreatedAtDesc(UUID tenantId, UUID contactId);

    long countByTenantIdAndCreatedAtAfter(UUID tenantId, Instant after);

    long countByTenantId(UUID tenantId);

    @Modifying
    @Transactional
    @Query("delete from Lead l where l.tenantId = :tenantId and l.contactId = :contactId")
    void deleteByContact(@Param("tenantId") UUID tenantId, @Param("contactId") UUID contactId);
}
