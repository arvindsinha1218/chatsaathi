package com.chatsaathi.assistant.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {
    Optional<Payment> findByProviderOrderId(String providerOrderId);

    List<Payment> findTop12ByTenantIdOrderByCreatedAtDesc(UUID tenantId);

    /** Marks the payment paid only if it is not already: the row lock makes this the one-time gate. */
    @Modifying
    @Query("UPDATE Payment p SET p.status = 'PAID', p.providerPaymentId = :paymentId, p.paidAt = :now, p.failureReason = null "
            + "WHERE p.id = :id AND p.status <> 'PAID'")
    int markPaid(@Param("id") UUID id, @Param("paymentId") String paymentId, @Param("now") Instant now);

    @Modifying
    @Query("UPDATE Payment p SET p.status = 'FAILED', p.providerPaymentId = :paymentId, p.failureReason = :reason "
            + "WHERE p.id = :id AND p.status = 'CREATED'")
    int markFailed(@Param("id") UUID id, @Param("paymentId") String paymentId, @Param("reason") String reason);
}
