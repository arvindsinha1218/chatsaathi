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
 * Refresh tokens are only ever sent as an HttpOnly cookie.
 * <p>
 * Two audiences, kept apart: the customer app uses /auth/login|refresh|logout (business users only, cookie
 * cs_refresh), the admin panel uses /auth/admin/login|refresh|logout (platform admins only, cookie
 * cs_admin_refresh). Separate cookie names mean signing in to one app never replaces the other's session,
 * even when both run on the same host.
 */
@RestController
@RequestMapping("/auth")
public class AuthController {
    static final String REFRESH_COOKIE = "cs_refresh";
    static final String COOKIE_PATH = "/api/v1/auth";
    static final String ADMIN_REFRESH_COOKIE = "cs_admin_refresh";
    static final String ADMIN_COOKIE_PATH = "/api/v1/auth/admin";

    public record RegisterRequest(@NotBlank @Size(max = 150) String businessName, @Size(max = 80) String businessType,
                                  @NotBlank @Size(max = 150) String name, @NotBlank @Email String email,
                                  @NotBlank @Size(min = 8, max = 100) String password,
                                  @Size(max = 16) String referralCode) {}

    public record LoginRequest(@NotBlank @Email String email, @NotBlank String password) {}

    public record AuthResponse(String accessToken, long expiresIn, UserController.UserDto user) {}

    private final AuthService authService;
    private final LoginHandoffService handoffs;
    private final boolean secureCookie;

    public AuthController(AuthService authService, LoginHandoffService handoffs, AppProperties properties) {
        this.authService = authService;
        this.handoffs = handoffs;
        this.secureCookie = properties.cookie().secure();
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest req) {
        return respond(authService.register(req.businessName(), req.businessType(), req.name(), req.email(), req.password(), req.referralCode()), false);
    }

    // ---------- customer app ----------

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(@Valid @RequestBody LoginRequest req) {
        return respond(authService.login(req.email(), req.password(), AuthService.Audience.CUSTOMER), false);
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(@CookieValue(name = REFRESH_COOKIE, required = false) String token) {
        return respond(authService.refresh(token, AuthService.Audience.CUSTOMER), false);
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(@CookieValue(name = REFRESH_COOKIE, required = false) String token) {
        authService.logout(token);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO, false).toString())
                .body(ApiResponse.ok(null));
    }

    // ---------- mobile app (business users) ----------
    // Native apps cannot rely on browser cookies, so the refresh token travels in the body and the app keeps it
    // in the device's secure storage (Keychain / Android Keystore). Same rotation and revocation as the web.

    public record MobileAuthResponse(String accessToken, long expiresIn, String refreshToken, UserController.UserDto user) {}

    public record RefreshRequest(@NotBlank @Size(max = 200) String refreshToken) {}

    @PostMapping("/mobile/register")
    public ApiResponse<MobileAuthResponse> mobileRegister(@Valid @RequestBody RegisterRequest req) {
        return ApiResponse.ok(mobile(authService.register(req.businessName(), req.businessType(), req.name(), req.email(), req.password(), req.referralCode())));
    }

    @PostMapping("/mobile/login")
    public ApiResponse<MobileAuthResponse> mobileLogin(@Valid @RequestBody LoginRequest req) {
        return ApiResponse.ok(mobile(authService.login(req.email(), req.password(), AuthService.Audience.CUSTOMER)));
    }

    @PostMapping("/mobile/refresh")
    public ApiResponse<MobileAuthResponse> mobileRefresh(@Valid @RequestBody RefreshRequest req) {
        return ApiResponse.ok(mobile(authService.refresh(req.refreshToken(), AuthService.Audience.CUSTOMER)));
    }

    @PostMapping("/mobile/logout")
    public ApiResponse<Void> mobileLogout(@RequestBody(required = false) RefreshRequest req) {
        authService.logout(req == null ? null : req.refreshToken());
        return ApiResponse.ok(null);
    }

    /**
     * Makes a single-use link (valid 2 minutes) that signs the app's user in to the web app, for steps that only
     * work in a browser such as Connect with Facebook. Requires a signed-in app user.
     */
    @PostMapping("/mobile/handoff")
    public ApiResponse<LoginHandoffService.Handoff> mobileHandoff() {
        return ApiResponse.ok(handoffs.create(CurrentUser.tenantId(), CurrentUser.userId()));
    }

    public record HandoffRedeemRequest(@NotBlank @Size(max = 200) String token) {}

    /** The web app trades a handoff link for a normal web session (access token + refresh cookie). */
    @PostMapping("/handoff/redeem")
    public ResponseEntity<ApiResponse<AuthResponse>> redeemHandoff(@Valid @RequestBody HandoffRedeemRequest req) {
        return respond(handoffs.redeem(req.token()), false);
    }

    private static MobileAuthResponse mobile(AuthService.TokenPair pair) {
        return new MobileAuthResponse(pair.accessToken(), pair.expiresIn(), pair.refreshToken(), UserController.toDto(pair.user(), pair.tenant()));
    }

    // ---------- admin panel ----------

    @PostMapping("/admin/login")
    public ResponseEntity<ApiResponse<AuthResponse>> adminLogin(@Valid @RequestBody LoginRequest req) {
        return respond(authService.login(req.email(), req.password(), AuthService.Audience.ADMIN), true);
    }

    @PostMapping("/admin/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> adminRefresh(@CookieValue(name = ADMIN_REFRESH_COOKIE, required = false) String token) {
        return respond(authService.refresh(token, AuthService.Audience.ADMIN), true);
    }

    @PostMapping("/admin/logout")
    public ResponseEntity<ApiResponse<Void>> adminLogout(@CookieValue(name = ADMIN_REFRESH_COOKIE, required = false) String token) {
        authService.logout(token);
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO, true).toString())
                .body(ApiResponse.ok(null));
    }

    private ResponseEntity<ApiResponse<AuthResponse>> respond(AuthService.TokenPair pair, boolean admin) {
        AuthResponse body = new AuthResponse(pair.accessToken(), pair.expiresIn(), UserController.toDto(pair.user(), pair.tenant()));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookie(pair.refreshToken(), pair.refreshTtl(), admin).toString())
                .body(ApiResponse.ok(body));
    }

    private ResponseCookie cookie(String value, Duration maxAge, boolean admin) {
        return ResponseCookie.from(admin ? ADMIN_REFRESH_COOKIE : REFRESH_COOKIE, value)
                .httpOnly(true)
                .secure(secureCookie)
                .sameSite(admin ? "Strict" : "Lax")
                .path(admin ? ADMIN_COOKIE_PATH : COOKIE_PATH)
                .maxAge(maxAge)
                .build();
    }
}
