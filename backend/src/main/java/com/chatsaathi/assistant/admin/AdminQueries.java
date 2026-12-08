package com.chatsaathi.assistant.admin;

import com.chatsaathi.assistant.billing.UsageService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Cross-business reads for the admin panel. Runs only in system context (see AdminRoles.bindsTenant),
 * so row-level security does not hide other tenants.
 */
@Repository
public class AdminQueries {

    public record Stats(long businesses, long newBusinesses7d, long usableSubscriptions, long trials, long paid,
                        long suspended, long users, long connectedNumbers, long messagesToday, long aiRepliesThisMonth) {}

    public record TenantRow(UUID id, String name, String slug, String businessType, String status, Instant createdAt,
                            String ownerName, String ownerEmail, long userCount, String plan, String subscriptionStatus,
                            Instant periodEnd, boolean subscriptionUsable, long connectedNumbers, long aiRepliesThisMonth,
                            Instant lastActivityAt) {}

    public record AuditRow(UUID id, Instant createdAt, String action, String details, UUID tenantId, String tenantName,
                           String userEmail) {}

    private static final String TENANT_SELECT = """
            SELECT t.id, t.name, t.slug, t.business_type, t.status, t.created_at,
                   o.name AS owner_name, o.email AS owner_email,
                   (SELECT count(*) FROM users u WHERE u.tenant_id = t.id) AS user_count,
                   s.plan, s.status AS sub_status, s.current_period_end,
                   (SELECT count(*) FROM whatsapp_accounts w WHERE w.tenant_id = t.id AND w.status = 'ACTIVE') AS numbers,
                   (SELECT coalesce(sum(r.quantity), 0) FROM usage_records r
                     WHERE r.tenant_id = t.id AND r.metric = 'AI_REPLY' AND r.period = ?) AS ai_replies,
                   (SELECT max(c.last_message_at) FROM conversations c WHERE c.tenant_id = t.id) AS last_activity
            FROM tenants t
            LEFT JOIN LATERAL (SELECT u.name, u.email FROM users u WHERE u.tenant_id = t.id AND u.role = 'OWNER'
                               ORDER BY u.created_at LIMIT 1) o ON true
            LEFT JOIN LATERAL (SELECT s.plan, s.status, s.current_period_end FROM subscriptions s
                               WHERE s.tenant_id = t.id ORDER BY s.created_at DESC LIMIT 1) s ON true
            WHERE t.kind = 'CUSTOMER'
            """;

    private final JdbcTemplate jdbc;

    public AdminQueries(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Stats stats() {
        Instant startOfDay = LocalDate.now(UsageService.BILLING_ZONE).atStartOfDay(UsageService.BILLING_ZONE).toInstant();
        return jdbc.queryForObject("""
                WITH latest AS (
                    SELECT DISTINCT ON (s.tenant_id) s.tenant_id, s.status, s.current_period_end
                    FROM subscriptions s ORDER BY s.tenant_id, s.created_at DESC)
                SELECT
                  (SELECT count(*) FROM tenants WHERE kind = 'CUSTOMER'),
                  (SELECT count(*) FROM tenants WHERE kind = 'CUSTOMER' AND created_at >= now() - interval '7 days'),
                  (SELECT count(*) FROM latest l JOIN tenants t ON t.id = l.tenant_id AND t.kind = 'CUSTOMER'
                    WHERE l.status IN ('TRIAL', 'ACTIVE') AND l.current_period_end > now()),
                  (SELECT count(*) FROM latest l JOIN tenants t ON t.id = l.tenant_id AND t.kind = 'CUSTOMER'
                    WHERE l.status = 'TRIAL' AND l.current_period_end > now()),
                  (SELECT count(*) FROM latest l JOIN tenants t ON t.id = l.tenant_id AND t.kind = 'CUSTOMER'
                    WHERE l.status = 'ACTIVE' AND l.current_period_end > now()),
                  (SELECT count(*) FROM tenants WHERE kind = 'CUSTOMER' AND status <> 'ACTIVE'),
                  (SELECT count(*) FROM users u JOIN tenants t ON t.id = u.tenant_id AND t.kind = 'CUSTOMER'),
                  (SELECT count(*) FROM whatsapp_accounts WHERE status = 'ACTIVE'),
                  (SELECT count(*) FROM messages WHERE created_at >= ?),
                  (SELECT coalesce(sum(quantity), 0) FROM usage_records WHERE metric = 'AI_REPLY' AND period = ?)
                """, (rs, i) -> new Stats(rs.getLong(1), rs.getLong(2), rs.getLong(3), rs.getLong(4), rs.getLong(5),
                rs.getLong(6), rs.getLong(7), rs.getLong(8), rs.getLong(9), rs.getLong(10)),
                Timestamp.from(startOfDay), UsageService.currentPeriod());
    }

    /** Businesses, newest first. query matches business name, slug or any user's email or name. */
    public List<TenantRow> tenants(String query, int limit) {
        String q = query == null ? "" : query.trim();
        if (q.isEmpty()) {
            return jdbc.query(TENANT_SELECT + " ORDER BY t.created_at DESC LIMIT ?", this::tenantRow, UsageService.currentPeriod(), limit);
        }
        String like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query(TENANT_SELECT + """
                 AND (t.name ILIKE ? OR t.slug ILIKE ?
                      OR EXISTS (SELECT 1 FROM users u WHERE u.tenant_id = t.id AND (u.email ILIKE ? OR u.name ILIKE ?)))
                 ORDER BY t.created_at DESC LIMIT ?""", this::tenantRow, UsageService.currentPeriod(), like, like, like, like, limit);
    }

    public TenantRow tenant(UUID id) {
        List<TenantRow> rows = jdbc.query(TENANT_SELECT + " AND t.id = ?", this::tenantRow, UsageService.currentPeriod(), id);
        return rows.isEmpty() ? null : rows.get(0);
    }

    public Map<String, Long> usageThisMonth(UUID tenantId) {
        Map<String, Long> out = new LinkedHashMap<>();
        for (String m : List.of("AI_REPLY", "AI_TOKENS", "INBOUND_MESSAGE", "OUTBOUND_MESSAGE")) out.put(m, 0L);
        jdbc.query("SELECT metric, sum(quantity) FROM usage_records WHERE tenant_id = ? AND period = ? GROUP BY metric",
                rs -> { out.put(rs.getString(1), rs.getLong(2)); }, tenantId, UsageService.currentPeriod());
        return out;
    }

    public Map<String, Long> counts(UUID tenantId) {
        return jdbc.queryForObject("""
                SELECT (SELECT count(*) FROM contacts WHERE tenant_id = ?),
                       (SELECT count(*) FROM conversations WHERE tenant_id = ?),
                       (SELECT count(*) FROM messages WHERE tenant_id = ?),
                       (SELECT count(*) FROM leads WHERE tenant_id = ?),
                       (SELECT count(*) FROM knowledge_documents WHERE tenant_id = ?)
                """, (rs, i) -> {
            Map<String, Long> m = new LinkedHashMap<>();
            m.put("contacts", rs.getLong(1));
            m.put("conversations", rs.getLong(2));
            m.put("messages", rs.getLong(3));
            m.put("leads", rs.getLong(4));
            m.put("knowledgeSources", rs.getLong(5));
            return m;
        }, tenantId, tenantId, tenantId, tenantId, tenantId);
    }

    public List<AuditRow> audit(UUID tenantId, int limit) {
        String sql = """
                SELECT a.id, a.created_at, a.action, a.details, a.tenant_id, t.name, u.email
                FROM audit_logs a
                LEFT JOIN tenants t ON t.id = a.tenant_id
                LEFT JOIN users u ON u.id = a.user_id
                """;
        return tenantId == null
                ? jdbc.query(sql + " ORDER BY a.created_at DESC LIMIT ?", this::auditRow, limit)
                : jdbc.query(sql + " WHERE a.tenant_id = ? ORDER BY a.created_at DESC LIMIT ?", this::auditRow, tenantId, limit);
    }

    private TenantRow tenantRow(ResultSet rs, int i) throws SQLException {
        String subStatus = rs.getString("sub_status");
        Instant periodEnd = instant(rs, "current_period_end");
        boolean usable = subStatus != null && periodEnd != null
                && ("ACTIVE".equals(subStatus) || "TRIAL".equals(subStatus)) && periodEnd.isAfter(Instant.now());
        return new TenantRow(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("slug"),
                rs.getString("business_type"), rs.getString("status"), instant(rs, "created_at"),
                rs.getString("owner_name"), rs.getString("owner_email"), rs.getLong("user_count"),
                rs.getString("plan"), subStatus, periodEnd, usable, rs.getLong("numbers"), rs.getLong("ai_replies"),
                instant(rs, "last_activity"));
    }

    private AuditRow auditRow(ResultSet rs, int i) throws SQLException {
        return new AuditRow(rs.getObject(1, UUID.class), instant(rs, "created_at"), rs.getString(3), rs.getString(4),
                rs.getObject(5, UUID.class), rs.getString(6), rs.getString(7));
    }

    private static Instant instant(ResultSet rs, String col) throws SQLException {
        Timestamp ts = rs.getTimestamp(col);
        return ts == null ? null : ts.toInstant();
    }
}
