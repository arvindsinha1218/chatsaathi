package com.chatsaathi.assistant.conversation;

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

public interface MessageRepository extends JpaRepository<Message, UUID> {
    boolean existsByTenantIdAndExternalMessageId(UUID tenantId, String externalMessageId);

    Optional<Message> findByTenantIdAndExternalMessageId(UUID tenantId, String externalMessageId);

    /** Newest first; callers reverse for chronological order. */
    List<Message> findByTenantIdAndConversationIdOrderByCreatedAtDesc(UUID tenantId, UUID conversationId, Pageable pageable);

    Optional<Message> findFirstByTenantIdAndConversationIdOrderByCreatedAtDesc(UUID tenantId, UUID conversationId);

    List<Message> findTop100ByDeliveryStatusAndNextRetryAtBeforeOrderByNextRetryAt(String deliveryStatus, Instant before);

    long countByTenantIdAndCreatedAtAfter(UUID tenantId, Instant after);

    /** Rows of [day 'YYYY-MM-DD' in IST, sender_type, count]. */
    @Query(value = "SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, sender_type, count(*) " +
            "FROM messages WHERE tenant_id = :tenantId AND created_at >= :since GROUP BY 1, 2", nativeQuery = true)
    List<Object[]> dailyCounts(@Param("tenantId") UUID tenantId, @Param("since") Instant since);

    long countByTenantIdAndDirectionAndSenderTypeAndCreatedAtAfter(UUID tenantId, String direction, String senderType, Instant after);

    @Modifying
    @Transactional
    @Query("delete from Message m where m.tenantId = :tenantId and m.createdAt < :before")
    int deleteOlderThan(@Param("tenantId") UUID tenantId, @Param("before") Instant before);

    @Modifying
    @Transactional
    @Query("delete from Message m where m.tenantId = :tenantId and m.conversationId in " +
            "(select c.id from Conversation c where c.tenantId = :tenantId and c.contactId = :contactId)")
    void deleteByContact(@Param("tenantId") UUID tenantId, @Param("contactId") UUID contactId);
}
