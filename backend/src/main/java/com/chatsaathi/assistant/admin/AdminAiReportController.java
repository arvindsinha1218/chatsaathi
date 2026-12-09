package com.chatsaathi.assistant.admin;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AuditService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Reported AI replies, for the ChatSaathi team to review. Runs in system context (see AdminRoles). */
@RestController
@RequestMapping("/admin/ai-reports")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminAiReportController {
    public record ReportRow(UUID id, UUID tenantId, String businessName, String source, String question, String answer,
                            String reason, String note, String status, Instant createdAt, Instant reviewedAt) {}

    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public AdminAiReportController(JdbcTemplate jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @GetMapping
    public ApiResponse<List<ReportRow>> list(@RequestParam(defaultValue = "OPEN") String status) {
        String filter = "ALL".equals(status) ? "" : "WHERE r.status = ?";
        Object[] args = "ALL".equals(status) ? new Object[0] : new Object[] {status};
        return ApiResponse.ok(jdbc.query("""
                SELECT r.id, r.tenant_id, t.name, r.source, r.question, r.answer, r.reason, r.note, r.status, r.created_at, r.reviewed_at
                FROM ai_reports r JOIN tenants t ON t.id = r.tenant_id
                """ + filter + " ORDER BY r.created_at DESC LIMIT 200",
                (rs, i) -> new ReportRow(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4),
                        rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9),
                        instant(rs.getTimestamp(10)), instant(rs.getTimestamp(11))), args));
    }

    @PostMapping("/{id}/review")
    public ApiResponse<Void> markReviewed(@PathVariable UUID id) {
        int n = jdbc.update("UPDATE ai_reports SET status = 'REVIEWED', reviewed_at = now() WHERE id = ?", id);
        if (n == 0) throw ApiException.notFound("Report");
        audit.log(null, CurrentUser.userId(), "ADMIN_AI_REPORT_REVIEWED", "report_id=" + id);
        return ApiResponse.ok(null);
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
