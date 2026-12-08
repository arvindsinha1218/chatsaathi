package com.chatsaathi.assistant.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {
    Optional<RefreshToken> findByTokenHash(String tokenHash);

    /** Signs a user out everywhere (their access tokens expire within 15 minutes). */
    @Modifying
    @Transactional
    @Query("update RefreshToken r set r.revoked = true where r.userId = :userId and r.revoked = false")
    int revokeAllForUser(@Param("userId") UUID userId);

    @Modifying
    @Transactional
    @Query("update RefreshToken r set r.revoked = true where r.tenantId = :tenantId and r.revoked = false")
    int revokeAllForTenant(@Param("tenantId") UUID tenantId);
}
