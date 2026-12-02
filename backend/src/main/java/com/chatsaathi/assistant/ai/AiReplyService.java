package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.billing.UsageRecord;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.conversation.Message;
import com.chatsaathi.assistant.conversation.MessageRepository;
import com.chatsaathi.assistant.knowledge.KnowledgeChunkStore;
import com.chatsaathi.assistant.tenant.AiSettings;
import com.chatsaathi.assistant.tenant.Tenant;
import com.chatsaathi.assistant.tenant.TenantRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Retrieval-augmented reply generation grounded in the tenant's own knowledge base. */
@Service
public class AiReplyService {
    private static final Logger log = LoggerFactory.getLogger(AiReplyService.class);

    private final AiGateway ai;
    private final KnowledgeChunkStore chunks;
    private final TenantRepository tenants;
    private final MessageRepository messages;
    private final UsageService usage;
    private final ObjectMapper mapper;
    private final int topK;

    public AiReplyService(AiGateway ai, KnowledgeChunkStore chunks, TenantRepository tenants,
                          MessageRepository messages, UsageService usage, ObjectMapper mapper, AppProperties properties) {
        this.ai = ai;
        this.chunks = chunks;
        this.tenants = tenants;
        this.messages = messages;
        this.usage = usage;
        this.mapper = mapper;
        this.topK = properties.openai().retrievalTopK();
    }

    /**
     * @param conversationId    null for the dashboard test console (no history)
     * @param currentMessageId  the inbound message being answered, excluded from history
     */
    public AiResult generateReply(UUID tenantId, UUID conversationId, UUID currentMessageId, String customerMessage,
                                  AiSettings settings) {
        Tenant tenant = tenants.findById(tenantId).orElseThrow();

        AiProvider.EmbeddingResult queryEmbedding = ai.embedQuery(customerMessage);
        usage.record(tenantId, UsageRecord.EMBEDDING_TOKENS, queryEmbedding.totalTokens());
        List<String> knowledge = chunks.search(tenantId, queryEmbedding.vectors().get(0), topK);

        List<Map<String, String>> prompt = new ArrayList<>();
        prompt.add(Map.of("role", "system", "content", PromptBuilder.systemPrompt(tenant, settings, knowledge)));
        if (conversationId != null && settings.maxHistoryMessages > 0) {
            List<Message> history = new ArrayList<>(messages.findByTenantIdAndConversationIdOrderByCreatedAtDesc(
                    tenantId, conversationId, PageRequest.of(0, settings.maxHistoryMessages + 1)));
            history.removeIf(m -> m.id.equals(currentMessageId) || m.content == null);
            if (history.size() > settings.maxHistoryMessages) history = history.subList(0, settings.maxHistoryMessages);
            Collections.reverse(history);
            for (Message m : history) {
                prompt.add(Map.of("role", Message.INBOUND.equals(m.direction) ? "user" : "assistant", "content", m.content));
            }
        }
        prompt.add(Map.of("role", "user", "content", customerMessage));

        AiProvider.ChatResult chat = ai.chatJson(prompt);
        return parse(chat, knowledge.size());
    }

    AiResult parse(AiProvider.ChatResult chat, int chunksUsed) {
        try {
            JsonNode j = mapper.readTree(stripCodeFence(chat.content()));
            JsonNode lead = j.path("lead");
            return new AiResult(
                    text(j, "reply"),
                    j.path("intent").asText("OTHER"),
                    Math.max(0, Math.min(1, j.path("confidence").asDouble(0))),
                    j.path("handover_required").asBoolean(true),
                    text(j, "language"),
                    lead.path("is_lead").asBoolean(false),
                    text(lead, "name"),
                    text(lead, "enquiry"),
                    chat.totalTokens(),
                    chunksUsed);
        } catch (Exception e) {
            log.warn("Could not parse AI response as JSON; handing over");
            return AiResult.handover(chat.totalTokens());
        }
    }

    /** Some models wrap JSON in ```json fences even in JSON mode. */
    static String stripCodeFence(String s) {
        if (s == null) return "";
        String t = s.trim();
        if (t.startsWith("```")) {
            int firstNewline = t.indexOf('\n');
            int lastFence = t.lastIndexOf("```");
            if (firstNewline > 0 && lastFence > firstNewline) t = t.substring(firstNewline + 1, lastFence).trim();
        }
        return t;
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.path(field);
        if (v.isMissingNode() || v.isNull()) return null;
        String s = v.asText("").trim();
        return s.isEmpty() || "null".equalsIgnoreCase(s) ? null : s;
    }
}
