package com.chatsaathi.assistant.auth;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface LoginHandoffRepository extends JpaRepository<LoginHandoff, UUID> {
    Optional<LoginHandoff> findByTokenHash(String tokenHash);

    /** Marks the link used only if it is still unused and unexpired, so two requests can never both redeem it. */
    @Modifying
    @Query("update LoginHandoff h set h.usedAt = :now where h.id = :id and h.usedAt is null and h.expiresAt > :now")
    int markUsed(@Param("id") UUID id, @Param("now") Instant now);
}
