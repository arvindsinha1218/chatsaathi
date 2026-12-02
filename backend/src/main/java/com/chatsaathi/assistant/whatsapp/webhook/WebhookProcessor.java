package com.chatsaathi.assistant.whatsapp.webhook;

import com.chatsaathi.assistant.common.TenantContext;
import com.chatsaathi.assistant.conversation.InboundMessageService;
import com.chatsaathi.assistant.conversation.OutboundMessageService;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccount;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccountRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class WebhookProcessor {
    private static final Logger log = LoggerFactory.getLogger(WebhookProcessor.class);
    static final int MAX_ATTEMPTS = 5;

    private final WebhookEventRepository events;
    private final WhatsAppAccountRepository accounts;
    private final InboundMessageService inbound;
    private final OutboundMessageService outbound;
    private final ObjectMapper mapper;

    public WebhookProcessor(WebhookEventRepository events, WhatsAppAccountRepository accounts,
                            InboundMessageService inbound, OutboundMessageService outbound, ObjectMapper mapper) {
        this.events = events;
        this.accounts = accounts;
        this.inbound = inbound;
        this.outbound = outbound;
        this.mapper = mapper;
    }

    @Async
    public void processAsync(UUID eventId) {
        process(eventId);
    }

    /** Retries failed events with exponential backoff; moves them to DEAD after MAX_ATTEMPTS. */
    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    public void retryFailed() {
        Instant now = Instant.now();
        for (UUID id : events.findRetryable(now, now.minus(Duration.ofMinutes(5)))) {
            process(id);
        }
    }

    void process(UUID eventId) {
        WebhookEvent event = events.findById(eventId).orElse(null);
        if (event == null || WebhookEvent.PROCESSED.equals(event.status) || WebhookEvent.DEAD.equals(event.status)) return;
        event.attempts++;
        try {
            handle(mapper.readTree(event.payload));
            event.status = WebhookEvent.PROCESSED;
            event.processedAt = Instant.now();
            event.lastError = null;
        } catch (Exception e) {
            log.error("Webhook event {} failed (attempt {})", eventId, event.attempts, e);
            event.lastError = String.valueOf(e.getMessage());
            if (event.attempts >= MAX_ATTEMPTS) {
                event.status = WebhookEvent.DEAD;
            } else {
                event.status = WebhookEvent.FAILED;
                event.nextAttemptAt = Instant.now().plus(Duration.ofMinutes(1L << event.attempts));
            }
        }
        events.save(event);
    }

    private void handle(JsonNode root) {
        for (JsonNode entry : root.path("entry")) {
            for (JsonNode change : entry.path("changes")) {
                JsonNode value = change.path("value");
                String phoneNumberId = value.path("metadata").path("phone_number_id").asText("");
                if (phoneNumberId.isEmpty()) continue;

                // System context lookup: the tenant is not known until we resolve the number.
                WhatsAppAccount account = accounts.findByPhoneNumberId(phoneNumberId)
                        .filter(a -> WhatsAppAccount.ACTIVE.equals(a.status)).orElse(null);
                if (account == null) {
                    log.warn("Webhook for unknown or inactive phone_number_id {}", phoneNumberId);
                    continue;
                }

                Map<String, String> names = new HashMap<>();
                for (JsonNode c : value.path("contacts")) {
                    names.put(c.path("wa_id").asText(), c.path("profile").path("name").asText(null));
                }

                TenantContext.runAs(account.tenantId, () -> {
                    for (JsonNode msg : value.path("messages")) {
                        inbound.handle(account, msg, names.get(msg.path("from").asText()));
                    }
                    for (JsonNode status : value.path("statuses")) {
                        outbound.handleStatus(account.tenantId, status);
                    }
                });
            }
        }
    }
}
