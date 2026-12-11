package com.chatsaathi.assistant.auth;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.Hashing;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class LoginHandoffServiceTest {
    private final UUID tenantId = UUID.randomUUID();
    private final UUID userId = UUID.randomUUID();
    private LoginHandoffRepository repo;
    private AuthService auth;
    private LoginHandoffService service;

    @BeforeEach
    void setUp() {
        repo = mock(LoginHandoffRepository.class);
        auth = mock(AuthService.class);
        service = new LoginHandoffService(repo, auth);
    }

    @Test
    void createStoresOnlyTheHashAndExpiresInTwoMinutes() {
        LoginHandoffService.Handoff h = service.create(tenantId, userId);
        ArgumentCaptor<LoginHandoff> saved = ArgumentCaptor.forClass(LoginHandoff.class);
        verify(repo).save(saved.capture());
        LoginHandoff row = saved.getValue();
        assertEquals(Hashing.sha256Hex(h.token()), row.tokenHash);
        assertNotEquals(h.token(), row.tokenHash);
        assertEquals(userId, row.userId);
        assertEquals(tenantId, row.tenantId);
        assertEquals(120, h.expiresIn());
        assertTrue(Duration.between(Instant.now(), row.expiresAt).toSeconds() <= 120);
        assertNull(row.usedAt);
    }

    @Test
    void redeemSignsInTheLinkOwnerOnce() {
        LoginHandoffService.Handoff h = service.create(tenantId, userId);
        LoginHandoff row = new LoginHandoff();
        row.userId = userId;
        row.tenantId = tenantId;
        when(repo.findByTokenHash(Hashing.sha256Hex(h.token()))).thenReturn(Optional.of(row));
        when(repo.markUsed(eq(row.id), any())).thenReturn(1, 0);
        AuthService.TokenPair pair = new AuthService.TokenPair(null, null, "access", 900, "refresh", Duration.ofDays(30));
        when(auth.signInFromHandoff(userId)).thenReturn(pair);

        assertSame(pair, service.redeem(h.token()));
        ApiException second = assertThrows(ApiException.class, () -> service.redeem(h.token()));
        assertEquals(HttpStatus.UNAUTHORIZED, second.status());
        verify(auth, times(1)).signInFromHandoff(userId);
    }

    @Test
    void expiredOrUnknownOrBlankLinksAreRefused() {
        LoginHandoff expired = new LoginHandoff();
        expired.userId = userId;
        when(repo.findByTokenHash(Hashing.sha256Hex("expired"))).thenReturn(Optional.of(expired));
        when(repo.markUsed(eq(expired.id), any())).thenReturn(0);
        when(repo.findByTokenHash(Hashing.sha256Hex("unknown"))).thenReturn(Optional.empty());

        for (String t : new String[] {"expired", "unknown", "", " ", null, "x".repeat(201)}) {
            assertThrows(ApiException.class, () -> service.redeem(t));
        }
        verify(auth, never()).signInFromHandoff(any());
        verify(repo, never()).findByTokenHash(eq(Hashing.sha256Hex("")));
    }
}
