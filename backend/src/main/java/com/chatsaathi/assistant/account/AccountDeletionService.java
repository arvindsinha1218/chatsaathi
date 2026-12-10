package com.chatsaathi.assistant.account;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.TenantContext;
import com.chatsaathi.assistant.knowledge.FileStorage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Self-service account deletion (required by Google Play and the DPDP Act).
 * The owner deleting the account deletes the whole business and everything stored for it; any other
 * team member deleting their account removes only their own login.
 */
@Service
public class AccountDeletionService {
    private static final Logger log = LoggerFactory.getLogger(AccountDeletionService.class);

    /** Tenant tables in an order that respects foreign keys. */
    private static final List<String> TENANT_TABLES = List.of(
            "ai_reports", "messages", "leads", "conversations", "contacts", "knowledge_chunks", "knowledge_documents",
            "message_templates", "usage_records", "push_devices", "refresh_tokens", "whatsapp_accounts", "ai_settings",
            "payments", "subscriptions", "referrals", "users", "audit_logs");

    public enum Result { BUSINESS_DELETED, USER_DELETED }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate newSystemTx;
    private final PasswordEncoder passwordEncoder;
    private final FileStorage files;
    private final AuditService audit;

    public AccountDeletionService(JdbcTemplate jdbc, PlatformTransactionManager txManager, PasswordEncoder passwordEncoder,
                                  FileStorage files, AuditService audit) {
        this.jdbc = jdbc;
        this.newSystemTx = new TransactionTemplate(txManager);
        this.newSystemTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.passwordEncoder = passwordEncoder;
        this.files = files;
        this.audit = audit;
    }

    public Result delete(UUID tenantId, UUID userId, String password) {
        Map<String, Object> me = jdbc.queryForList("SELECT u.password_hash, u.role, t.kind FROM users u JOIN tenants t ON t.id = u.tenant_id "
                + "WHERE u.id = ? AND u.tenant_id = ?", userId, tenantId).stream().findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated"));
        if (!"CUSTOMER".equals(me.get("kind"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Platform accounts cannot be deleted here");
        }
        if (password == null || !passwordEncoder.matches(password, (String) me.get("password_hash"))) {
            throw ApiException.badRequest("Your password is incorrect");
        }

        if (!"OWNER".equals(me.get("role"))) {
            TenantContext.runAs(null, () -> newSystemTx.executeWithoutResult(tx -> {
                jdbc.update("UPDATE conversations SET assigned_to = NULL WHERE assigned_to = ?", userId);
                jdbc.update("UPDATE ai_reports SET user_id = NULL WHERE user_id = ?", userId);
                jdbc.update("DELETE FROM users WHERE id = ?", userId); // refresh tokens and push devices cascade
            }));
            audit.log(tenantId, null, "USER_DELETED_SELF", "user_id=" + userId);
            return Result.USER_DELETED;
        }

        TenantContext.runAs(null, () -> newSystemTx.executeWithoutResult(tx -> {
            // Rewards already given stay with the referrer; only the link to this business goes.
            jdbc.update("UPDATE referrals SET referred_tenant_id = NULL WHERE referred_tenant_id = ?", tenantId);
            for (String table : TENANT_TABLES) {
                jdbc.update("DELETE FROM " + table + " WHERE tenant_id = ?", tenantId);
            }
            jdbc.update("DELETE FROM tenants WHERE id = ?", tenantId);
        }));
        try {
            files.deleteTenant(tenantId);
        } catch (RuntimeException e) {
            log.error("Business {} deleted, but its uploaded files could not be removed", tenantId, e);
        }
        // Platform-level record with no personal data, so support can confirm a deletion happened.
        TenantContext.runAs(null, () -> audit.log(null, null, "BUSINESS_DELETED_SELF", "tenant_id=" + tenantId));
        return Result.BUSINESS_DELETED;
    }
}
