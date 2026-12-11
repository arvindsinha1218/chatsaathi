package com.chatsaathi.assistant.auth;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.Hashing;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Lets a user signed in to the mobile app continue in the web app without typing their password again.
 * Meta's Connect with Facebook (Embedded Signup) only runs as a web page, so the app opens the web app in an
 * in-app browser with one of these links. Links are random, stored only as a hash, work once and expire fast.
 */
@Service
public class LoginHandoffService {
    static final Duration TTL = Duration.ofMinutes(2);

    public record Handoff(String token, long expiresIn) {}

    private final LoginHandoffRepository handoffs;
    private final AuthService authService;

    public LoginHandoffService(LoginHandoffRepository handoffs, AuthService authService) {
        this.handoffs = handoffs;
        this.authService = authService;
    }

    @Transactional
    public Handoff create(UUID tenantId, UUID userId) {
        String raw = Hashing.randomToken(32);
        LoginHandoff h = new LoginHandoff();
        h.tenantId = tenantId;
        h.userId = userId;
        h.tokenHash = Hashing.sha256Hex(raw);
        h.expiresAt = Instant.now().plus(TTL);
        handoffs.save(h);
        return new Handoff(raw, TTL.toSeconds());
    }

    @Transactional
    public AuthService.TokenPair redeem(String rawToken) {
        ApiException invalid = new ApiException(HttpStatus.UNAUTHORIZED,
                "This sign-in link has expired or was already used. Go back to the ChatSaathi app and try again.");
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 200) throw invalid;
        LoginHandoff h = handoffs.findByTokenHash(Hashing.sha256Hex(rawToken)).orElseThrow(() -> invalid);
        if (handoffs.markUsed(h.id, Instant.now()) != 1) throw invalid;
        return authService.signInFromHandoff(h.userId);
    }
}
