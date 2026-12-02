package com.chatsaathi.assistant.analytics;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.billing.UsageRecord;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.conversation.Conversation;
import com.chatsaathi.assistant.conversation.ConversationRepository;
import com.chatsaathi.assistant.conversation.Message;
import com.chatsaathi.assistant.conversation.MessageRepository;
import com.chatsaathi.assistant.leads.LeadRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/analytics")
public class AnalyticsController {

    public record DashboardSummary(long messagesToday, long newLeadsThisWeek, long totalLeads,
                                   Integer aiHandledPercent, long pendingHumanReplies, long openConversations,
                                   long aiRepliesUsed, long aiRepliesLimit) {}

    private final MessageRepository messages;
    private final ConversationRepository conversations;
    private final LeadRepository leads;
    private final UsageService usage;

    public AnalyticsController(MessageRepository messages, ConversationRepository conversations,
                               LeadRepository leads, UsageService usage) {
        this.messages = messages;
        this.conversations = conversations;
        this.leads = leads;
        this.usage = usage;
    }

    public record DailyPoint(String date, long customer, long ai, long team) {}

    /** Messages per day (IST) for the dashboard chart: customer messages, AI replies, team/system replies. */
    @GetMapping("/daily")
    public ApiResponse<List<DailyPoint>> daily(@RequestParam(defaultValue = "14") int days) {
        UUID t = CurrentUser.tenantId();
        int n = Math.max(1, Math.min(days, 90));
        LocalDate today = LocalDate.now(UsageService.BILLING_ZONE);
        LocalDate start = today.minusDays(n - 1L);
        Map<String, long[]> byDay = new LinkedHashMap<>();
        for (LocalDate d = start; !d.isAfter(today); d = d.plusDays(1)) byDay.put(d.toString(), new long[3]);
        for (Object[] row : messages.dailyCounts(t, start.atStartOfDay(UsageService.BILLING_ZONE).toInstant())) {
            long[] counts = byDay.get((String) row[0]);
            if (counts == null) continue;
            long c = ((Number) row[2]).longValue();
            switch (String.valueOf(row[1])) {
                case Message.CUSTOMER -> counts[0] += c;
                case Message.AI -> counts[1] += c;
                default -> counts[2] += c;
            }
        }
        List<DailyPoint> out = new ArrayList<>();
        byDay.forEach((d, c) -> out.add(new DailyPoint(d, c[0], c[1], c[2])));
        return ApiResponse.ok(out);
    }

    @GetMapping("/summary")
    public ApiResponse<DashboardSummary> summary() {
        UUID t = CurrentUser.tenantId();
        Instant startOfDay = LocalDate.now(UsageService.BILLING_ZONE).atStartOfDay(UsageService.BILLING_ZONE).toInstant();
        Instant startOfMonth = LocalDate.now(UsageService.BILLING_ZONE).withDayOfMonth(1).atStartOfDay(UsageService.BILLING_ZONE).toInstant();

        long aiReplies = messages.countByTenantIdAndDirectionAndSenderTypeAndCreatedAtAfter(t, Message.OUTBOUND, Message.AI, startOfMonth);
        long humanReplies = messages.countByTenantIdAndDirectionAndSenderTypeAndCreatedAtAfter(t, Message.OUTBOUND, Message.AGENT, startOfMonth);
        long handovers = messages.countByTenantIdAndDirectionAndSenderTypeAndCreatedAtAfter(t, Message.OUTBOUND, Message.SYSTEM, startOfMonth);
        long denominator = aiReplies + humanReplies + handovers;
        Integer aiPercent = denominator == 0 ? null : (int) Math.round(100.0 * aiReplies / denominator);

        return ApiResponse.ok(new DashboardSummary(
                messages.countByTenantIdAndCreatedAtAfter(t, startOfDay),
                leads.countByTenantIdAndCreatedAtAfter(t, Instant.now().minus(Duration.ofDays(7))),
                leads.countByTenantId(t),
                aiPercent,
                conversations.countByTenantIdAndStatus(t, Conversation.HUMAN_HANDOVER),
                conversations.countByTenantIdAndStatus(t, Conversation.OPEN),
                usage.used(t, UsageRecord.AI_REPLY),
                usage.activePlan(t).map(p -> p.aiRepliesPerMonth).orElse(0L)));
    }
}
