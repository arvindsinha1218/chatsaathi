package com.chatsaathi.assistant.user;

import com.chatsaathi.assistant.auth.AuthUser;
import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.tenant.Tenant;
import com.chatsaathi.assistant.tenant.TenantRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/users")
public class UserController {

    public record UserDto(UUID id, String name, String email, String role, UUID tenantId, String tenantName) {}

    public record TeamMemberDto(UUID id, String name, String email, String role, String status) {}

    private final AppUserRepository users;
    private final TenantRepository tenants;

    public UserController(AppUserRepository users, TenantRepository tenants) {
        this.users = users;
        this.tenants = tenants;
    }

    @GetMapping("/me")
    public ApiResponse<UserDto> me() {
        AuthUser auth = CurrentUser.get();
        AppUser u = users.findByIdAndTenantId(auth.userId(), auth.tenantId()).orElseThrow(() -> ApiException.notFound("User"));
        Tenant t = tenants.findById(u.tenantId).orElseThrow(() -> ApiException.notFound("Business"));
        return ApiResponse.ok(toDto(u, t));
    }

    @GetMapping
    public ApiResponse<List<TeamMemberDto>> team() {
        return ApiResponse.ok(users.findByTenantIdOrderByCreatedAt(CurrentUser.tenantId()).stream()
                .map(u -> new TeamMemberDto(u.id, u.name, u.email, u.role, u.status)).toList());
    }

    public static UserDto toDto(AppUser u, Tenant t) {
        return new UserDto(u.id, u.name, u.email, u.role, t.id, t.name);
    }
}
