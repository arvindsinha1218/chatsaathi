package com.chatsaathi.assistant.conversation;

import com.chatsaathi.assistant.billing.UsageRecord;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.TenantContext;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccount;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccountRepository;
import com.chatsaathi.assistant.whatsapp.WhatsAppClient;
import com.chatsaathi.assistant.whatsapp.WhatsAppSendException;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Sends messages through the Cloud API and tracks delivery. Transient failures (network, 429, 5xx)
 * are retried with exponential backoff by a scheduled job; permanent failures are marked FAILED.
 */
@Service
public class OutboundMessageService {
    private static final Logger log = LoggerFactory.getLogger(OutboundMessageService.class);
    static final int MAX_RETRIES = 5;
    private static final List<String> STATUS_ORDER = List.of(Message.SENT, Message.DELIVERED, Message.READ);

    private final MessageRepository messages;
    private final ConversationRepository conversations;
    private final ContactRepository contacts;
    private final WhatsAppAccountRepository accounts;
    private final WhatsAppClient client;
    private final UsageService usage;

    public OutboundMessageService(MessageRepository messages, ConversationRepository conversations,
                                  ContactRepository contacts, WhatsAppAccountRepository accounts,
                                  WhatsAppClient client, UsageService usage) {
        this.messages = messages;
        this.conversations = conversations;
        this.contacts = contacts;
        this.accounts = accounts;
        this.client = client;
        this.usage = usage;
    }

    public Message sendText(Conversation conversation, Contact contact, WhatsAppAccount account, String text, String senderType) {
        Message m = new Message();
        m.tenantId = conversation.tenantId;
        m.conversationId = conversation.id;
        m.direction = Message.OUTBOUND;
        m.senderType = senderType;
        m.content = text;
        m.deliveryStatus = Message.PENDING;
        messages.save(m);
        attempt(m, account, contact.phoneNumber);
        conversations.touch(conversation.id, Instant.now());
        return m;
    }

    private void attempt(Message m, WhatsAppAccount account, String to) {
        try {
            m.externalMessageId = client.sendText(account, to, m.content);
            m.deliveryStatus = Message.SENT;
            m.errorMessage = null;
            m.nextRetryAt = null;
            usage.record(m.tenantId, UsageRecord.OUTBOUND_MESSAGE, 1);
        } catch (WhatsAppSendException e) {
            m.retryCount++;
            m.errorMessage = e.getMessage();
            if (e.isRetryable() && m.retryCount < MAX_RETRIES) {
                m.deliveryStatus = Message.RETRY_PENDING;
                m.nextRetryAt = Instant.now().plus(Duration.ofSeconds(30L << (m.retryCount - 1)));
            } else {
                m.deliveryStatus = Message.FAILED;
                m.nextRetryAt = null;
            }
            log.warn("Outbound message {} failed (attempt {}): {}", m.id, m.retryCount, e.getMessage());
        }
        messages.save(m);
    }

    @Scheduled(fixedDelay = 30_000, initialDelay = 20_000)
    public void retryPending() {
        for (Message m : messages.findTop100ByDeliveryStatusAndNextRetryAtBeforeOrderByNextRetryAt(Message.RETRY_PENDING, Instant.now())) {
            TenantContext.runAs(m.tenantId, () -> {
                Conversation conv = conversations.findById(m.conversationId).orElse(null);
                Contact contact = conv == null ? null : contacts.findById(conv.contactId).orElse(null);
                WhatsAppAccount account = accounts.findFirstByTenantIdAndStatusOrderByCreatedAt(m.tenantId, WhatsAppAccount.ACTIVE).orElse(null);
                if (conv == null || contact == null || account == null || !conv.serviceWindowOpen(Instant.now())) {
                    m.deliveryStatus = Message.FAILED;
                    m.errorMessage = "Not retried: conversation, contact or WhatsApp number unavailable, or 24h window closed";
                    m.nextRetryAt = null;
                    messages.save(m);
                    return;
                }
                attempt(m, account, contact.phoneNumber);
            });
        }
    }

    /** Applies a delivery status webhook (sent / delivered / read / failed). Never downgrades. */
    public void handleStatus(UUID tenantId, JsonNode status) {
        String externalId = status.path("id").asText("");
        String newStatus = status.path("status").asText("").toUpperCase(Locale.ROOT);
        if (externalId.isEmpty() || newStatus.isEmpty()) return;
        messages.findByTenantIdAndExternalMessageId(tenantId, externalId).ifPresent(m -> {
            if (Message.FAILED.equals(newStatus)) {
                JsonNode err = status.path("errors").path(0);
                m.deliveryStatus = Message.FAILED;
                m.errorMessage = (err.path("code").asText("") + " " + err.path("title").asText("") + " "
                        + err.path("error_data").path("details").asText("")).trim();
            } else if (STATUS_ORDER.indexOf(newStatus) > STATUS_ORDER.indexOf(m.deliveryStatus)) {
                m.deliveryStatus = newStatus;
            } else {
                return;
            }
            messages.save(m);
        });
    }
}
