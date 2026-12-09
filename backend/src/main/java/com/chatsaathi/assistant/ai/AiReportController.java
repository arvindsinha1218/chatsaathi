package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

/** Lets a business report an AI reply it finds offensive, harmful or wrong. The ChatSaathi team reviews reports. */
@RestController
public class AiReportController {
    public record ReportRequest(
            UUID messageId,
            @Size(max = 4000) String question,
            @Size(max = 8000) String answer,
            @NotBlank @Pattern(regexp = "OFFENSIVE|HARMFUL|INACCURATE|OTHER") String reason,
            @Size(max = 1000) String note) {}

    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public AiReportController(JdbcTemplate jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @PostMapping("/ai/reports")
    public ApiResponse<Void> report(@Valid @RequestBody ReportRequest req) {
        UUID tenantId = CurrentUser.tenantId();
        String question = req.question();
        String answer = req.answer();
        String source = "TEST_CONSOLE";
        if (req.messageId() != null) {
            // A real WhatsApp reply: take the text from the database, not from the request.
            Map<String, Object> m = jdbc.queryForList("SELECT conversation_id, content, sender_type, created_at FROM messages "
                    + "WHERE id = ? AND tenant_id = ?", req.messageId(), tenantId).stream().findFirst()
                    .orElseThrow(() -> ApiException.notFound("Message"));
            if (!"AI".equals(m.get("sender_type"))) throw ApiException.badRequest("Only AI replies can be reported");
            answer = (String) m.get("content");
            question = jdbc.queryForList("SELECT content FROM messages WHERE conversation_id = ? AND tenant_id = ? "
                            + "AND direction = 'INBOUND' AND created_at <= ? ORDER BY created_at DESC LIMIT 1",
                    String.class, m.get("conversation_id"), tenantId, m.get("created_at")).stream().findFirst().orElse(null);
            source = "CONVERSATION";
        }
        if (answer == null || answer.isBlank()) throw ApiException.badRequest("Nothing to report");
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO ai_reports (id, tenant_id, user_id, message_id, source, question, answer, reason, note) "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", id, tenantId, CurrentUser.userId(), req.messageId(), source,
                question, answer, req.reason(), req.note() == null || req.note().isBlank() ? null : req.note().trim());
        audit.log(tenantId, CurrentUser.userId(), "AI_REPLY_REPORTED", "report_id=" + id + " reason=" + req.reason());
        return ApiResponse.ok(null);
    }
}
