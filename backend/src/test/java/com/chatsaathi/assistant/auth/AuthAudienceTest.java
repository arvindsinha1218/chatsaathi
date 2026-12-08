package com.chatsaathi.assistant.auth;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.user.AppUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class AuthAudienceTest {

    private static AppUser user(String role) {
        AppUser u = new AppUser();
        u.role = role;
        return u;
    }

    @Test
    void businessUsersSignInOnlyToCustomerApp() {
        assertDoesNotThrow(() -> AuthService.requireAudience(user("OWNER"), AuthService.Audience.CUSTOMER));
        assertDoesNotThrow(() -> AuthService.requireAudience(user("AGENT"), AuthService.Audience.CUSTOMER));
        ApiException e = assertThrows(ApiException.class, () -> AuthService.requireAudience(user("OWNER"), AuthService.Audience.ADMIN));
        assertEquals(HttpStatus.FORBIDDEN, e.status());
    }

    @Test
    void platformAdminsSignInOnlyToAdminPanel() {
        assertDoesNotThrow(() -> AuthService.requireAudience(user("SUPER_ADMIN"), AuthService.Audience.ADMIN));
        ApiException e = assertThrows(ApiException.class, () -> AuthService.requireAudience(user("SUPER_ADMIN"), AuthService.Audience.CUSTOMER));
        assertEquals(HttpStatus.FORBIDDEN, e.status());
    }
}
