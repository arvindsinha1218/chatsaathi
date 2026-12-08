package com.chatsaathi.assistant.admin;

import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.tenant.Tenant;
import com.chatsaathi.assistant.tenant.TenantRepository;
import com.chatsaathi.assistant.user.AppUser;
import com.chatsaathi.assistant.user.AppUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

/** Creates the first platform admin from ADMIN_EMAIL / ADMIN_PASSWORD when that email is not registered yet. */
@Component
public class AdminBootstrap implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);
    static final String PLATFORM_SLUG = "chatsaathi-platform";

    private final AppProperties properties;
    private final TenantRepository tenants;
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuditService audit;

    public AdminBootstrap(AppProperties properties, TenantRepository tenants, AppUserRepository users,
                          PasswordEncoder passwordEncoder, AuditService audit) {
        this.properties = properties;
        this.tenants = tenants;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.audit = audit;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        AppProperties.Admin admin = properties.admin();
        if (admin == null || blank(admin.email()) || blank(admin.password())) return;
        String email = admin.email().trim().toLowerCase(Locale.ROOT);

        AppUser existing = users.findByEmail(email).orElse(null);
        if (existing != null) {
            if (!AdminRoles.SUPER_ADMIN.equals(existing.role)) {
                log.warn("ADMIN_EMAIL {} belongs to a business account; no platform admin was created", email);
            }
            return;
        }
        if (admin.password().length() < 12) {
            log.warn("ADMIN_PASSWORD must be at least 12 characters; no platform admin was created");
            return;
        }

        Tenant platform = tenants.findBySlug(PLATFORM_SLUG).orElseGet(() -> {
            Tenant t = new Tenant();
            t.name = "ChatSaathi Platform";
            t.slug = PLATFORM_SLUG;
            t.kind = AdminRoles.PLATFORM_KIND;
            t.businessType = "Platform";
            return tenants.save(t);
        });

        AppUser user = new AppUser();
        user.tenantId = platform.id;
        user.name = "Platform Admin";
        user.email = email;
        user.passwordHash = passwordEncoder.encode(admin.password());
        user.role = AdminRoles.SUPER_ADMIN;
        users.save(user);
        audit.log(platform.id, user.id, "ADMIN_CREATED", "Platform admin created from ADMIN_EMAIL");
        log.info("Created platform admin {}", email);
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
