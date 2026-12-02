package com.chatsaathi.assistant.whatsapp.webhook;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface WebhookEventRepository extends JpaRepository<WebhookEvent, UUID> {
    boolean existsByEventKey(String eventKey);

    /** Failed events whose backoff elapsed, plus RECEIVED events left behind by a crash/restart. */
    @Query("select e.id from WebhookEvent e where " +
            "(e.status = 'FAILED' and e.nextAttemptAt <= :now) or " +
            "(e.status = 'RECEIVED' and e.createdAt <= :staleBefore) order by e.createdAt")
    List<UUID> findRetryable(@Param("now") Instant now, @Param("staleBefore") Instant staleBefore);
}
