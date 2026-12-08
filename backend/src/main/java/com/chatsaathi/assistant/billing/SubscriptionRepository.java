package com.chatsaathi.assistant.billing;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface SubscriptionRepository extends JpaRepository<Subscription, UUID> {
    Optional<Subscription> findFirstByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    java.util.List<Subscription> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
}
