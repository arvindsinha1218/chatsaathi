package com.chatsaathi.assistant.auth;

import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.user.UserController;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

/**
 * Access tokens are returned in the body (kept in memory by the SPA).
 * Refresh tokens are only ever sent as an HttpOnly cookie scoped to /api/v1/auth.
 */
@RestController
@RequestMapping("/auth")
public class AuthController {
    static final String REFRESH_COOKIE = "cs_refresh";
    static final String COOKIE_PATH = "/api/v1/auth";

    public record RegisterRequest(@NotBlank @Size(max = 150) String businessName, @Size(max = 80) String businessType,
                                  @NotBlank @Size(max = 150) String name, @NotBlank @Email String email,
                                  @NotBlank @Size(min = 8, max = 100) String password) {}

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}

    public record AuthResponse(String accessToken, long expiresIn, UserController.UserDto user) {}

    private final AuthService authService;
    private final boolean secureCookie;

    public AuthController(AuthService authService, AppProperties properties) {
        this.authService = authService;
        this.secureCookie = properties.cookie().secure();
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest req) {
        return respond(authService.register(req.businessName(), req.businessType(), req.name(), req.email(), req.password()));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest req) {
        return respond(authService.login(req.email(), req.password()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(@CookieValue(name = REFRESH_COOKIE, required = false) String token) {
        return respond(authService.refresh(token));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(@CookieValue(name = REFRESH_COOKIE, required = false) String token) {
        authService.logout(token);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString())
                .body(ApiResponse.ok(null));
    }

    private ResponseEntity<ApiResponse<AuthResponse>> respond(AuthService.TokenPair pair) {
        AuthResponse body = new AuthResponse(pair.accessToken(), pair.expiresIn(), UserController.toDto(pair.user(), pair.tenant()));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie(pair.refreshToken(), pair.refreshTtl()).toString())
                .body(ApiResponse.ok(body));
    }

    private ResponseCookie cookie(String value, Duration maxAge) {
        return ResponseCookie.from(REFRESH_COOKIE, value)
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite("Lax")
                .path(COOKIE_PATH)
                .maxAge(maxAge)
                .build();
    }
}
