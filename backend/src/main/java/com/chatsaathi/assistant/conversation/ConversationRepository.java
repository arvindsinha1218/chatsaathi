package com.chatsaathi.assistant.conversation;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ConversationRepository extends JpaRepository<Conversation, UUID> {
    Optional<Conversation> findByIdAndTenantId(UUID id, UUID tenantId);

    Optional<Conversation> findFirstByTenantIdAndContactIdAndStatusNotOrderByCreatedAtDesc(UUID tenantId, UUID contactId, String status);

    Page<Conversation> findByTenantIdOrderByLastMessageAtDescCreatedAtDesc(UUID tenantId, Pageable pageable);

    Page<Conversation> findByTenantIdAndStatusOrderByLastMessageAtDescCreatedAtDesc(UUID tenantId, String status, Pageable pageable);

    List<Conversation> findByTenantIdAndContactId(UUID tenantId, UUID contactId);

    long countByTenantIdAndStatus(UUID tenantId, String status);

    /** Targeted update so concurrent changes (e.g. an agent toggling AI) are not overwritten. */
    @Modifying
    @Transactional
    @Query("update Conversation c set c.lastMessageAt = :at where c.id = :id")
    void touch(@Param("id") UUID id, @Param("at") Instant at);

    @Modifying
    @Transactional
    @Query("delete from Conversation c where c.tenantId = :tenantId and c.contactId = :contactId")
    void deleteByContact(@Param("tenantId") UUID tenantId, @Param("contactId") UUID contactId);
}
