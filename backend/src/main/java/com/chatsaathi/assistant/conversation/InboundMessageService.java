package com.chatsaathi.assistant.conversation;

import com.chatsaathi.assistant.ai.AiReplyService;
import com.chatsaathi.assistant.ai.AiResult;
import com.chatsaathi.assistant.billing.UsageRecord;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.leads.Lead;
import com.chatsaathi.assistant.leads.LeadRepository;
import com.chatsaathi.assistant.push.PushService;
import com.chatsaathi.assistant.tenant.AiSettings;
import com.chatsaathi.assistant.tenant.AiSettingsRepository;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccount;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Handles one inbound WhatsApp message: store it (idempotently), respect opt-outs and human
 * handover, ask the AI for a grounded reply, capture leads, and reply or hand over.
 * Runs inside TenantContext for the owning tenant.
 */
@Service
public class InboundMessageService {
    private static final Logger log = LoggerFactory.getLogger(InboundMessageService.class);
    private static final Set<String> OPT_OUT_WORDS = Set.of("STOP", "UNSUBSCRIBE", "STOP ALL", "OPT OUT", "OPTOUT");
    private static final Set<String> OPT_IN_WORDS = Set.of("START", "SUBSCRIBE", "OPT IN");

    private final ContactRepository contacts;
    private final ConversationRepository conversations;
    private final MessageRepository messages;
    private final LeadRepository leads;
    private final AiSettingsRepository aiSettings;
    private final AiReplyService ai;
    private final OutboundMessageService outbound;
    private final UsageService usage;
    private final PushService push;

    public InboundMessageService(ContactRepository contacts, ConversationRepository conversations,
                                 MessageRepository messages, LeadRepository leads, AiSettingsRepository aiSettings,
                                 AiReplyService ai, OutboundMessageService outbound, UsageService usage,
                                 PushService push) {
        this.contacts = contacts;
        this.conversations = conversations;
        this.messages = messages;
        this.leads = leads;
        this.aiSettings = aiSettings;
        this.ai = ai;
        this.outbound = outbound;
        this.usage = usage;
        this.push = push;
    }

    public void handle(WhatsAppAccount account, JsonNode msg, String profileName) {
        UUID tenantId = account.tenantId;
        String wamid = msg.path("id").asText("");
        if (wamid.isEmpty() || messages.existsByTenantIdAndExternalMessageId(tenantId, wamid)) return;

        String from = msg.path("from").asText();
        String type = msg.path("type").asText("unknown");
        String text = extractText(msg, type);
        Instant now = Instant.now();

        Contact contact = contacts.findByTenantIdAndPhoneNumber(tenantId, from).orElseGet(() -> {
            Contact c = new Contact();
            c.tenantId = tenantId;
            c.phoneNumber = from;
            return c;
        });
        if (contact.name == null && profileName != null && !profileName.isBlank()) contact.name = profileName;
        contacts.save(contact);

        Conversation conv = conversations
                .findFirstByTenantIdAndContactIdAndStatusNotOrderByCreatedAtDesc(tenantId, contact.id, Conversation.CLOSED)
                .orElseGet(() -> {
                    Conversation c = new Conversation();
                    c.tenantId = tenantId;
                    c.contactId = contact.id;
                    return c;
                });
        conv.lastMessageAt = now;
        conv.lastInboundAt = now;
        conversations.save(conv);

        Message in = new Message();
        in.tenantId = tenantId;
        in.conversationId = conv.id;
        in.externalMessageId = wamid;
        in.direction = Message.INBOUND;
        in.senderType = Message.CUSTOMER;
        in.messageType = type;
        in.content = text;
        in.deliveryStatus = Message.RECEIVED;
        try {
            messages.save(in);
        } catch (DataIntegrityViolationException duplicate) {
            return; // concurrent duplicate delivery
        }
        usage.record(tenantId, UsageRecord.INBOUND_MESSAGE, 1);

        String keyword = text == null ? "" : text.trim().toUpperCase(Locale.ROOT);
        if (OPT_OUT_WORDS.contains(keyword)) {
            contact.optInStatus = Contact.OPTED_OUT;
            contacts.save(contact);
            outbound.sendText(conv, contact, account,
                    "You have been unsubscribed and will not receive promotional messages. Reply START to subscribe again.",
                    Message.SYSTEM);
            return;
        }
        if (OPT_IN_WORDS.contains(keyword)) {
            contact.optInStatus = Contact.OPTED_IN;
            contacts.save(contact);
        }

        if (!conv.aiShouldReply()) {                    // a human owns this conversation
            notifyMessage(conv, contact, text);
            return;
        }
        if (!isTextual(type)) {                         // media is left for a human in the inbox
            notifyMessage(conv, contact, text);
            return;
        }

        AiSettings settings = aiSettings.findByTenantId(tenantId).orElseGet(AiSettings::new);
        if (!settings.aiEnabled) {
            notifyMessage(conv, contact, text);
            return;
        }

        if (!usage.canUseAi(tenantId)) {
            log.info("Tenant {} has no AI allowance left or no active subscription; handing over", tenantId);
            handover(conv, contact, account, settings, text);
            return;
        }

        AiResult result;
        try {
            result = ai.generateReply(tenantId, conv.id, in.id, text, settings);
        } catch (Exception e) {
            log.error("AI reply failed for conversation {}", conv.id, e);
            handover(conv, contact, account, settings, text);
            return;
        }
        usage.record(tenantId, UsageRecord.AI_REPLY, 1);
        usage.record(tenantId, UsageRecord.AI_TOKENS, result.tokensUsed());
        captureLead(tenantId, contact, text, result);

        if (result.needsHuman(settings.confidenceThreshold)) {
            handover(conv, contact, account, settings, text);
        } else {
            outbound.sendText(conv, contact, account, result.reply(), Message.AI);
        }
    }

    private void handover(Conversation conv, Contact contact, WhatsAppAccount account, AiSettings settings, String text) {
        conv.status = Conversation.HUMAN_HANDOVER;
        conv.aiEnabled = false;
        conversations.save(conv);
        outbound.sendText(conv, contact, account, settings.effectiveHandoverMessage(), Message.SYSTEM);
        push.notifyTenant(conv.tenantId, new PushService.Notification(
                "Needs your team: " + displayName(contact), text,
                Map.of("type", "conversation", "conversationId", conv.id.toString()), conv.id.toString()));
    }

    /** A customer wrote and nobody automated will answer: tell the team's phones. */
    private void notifyMessage(Conversation conv, Contact contact, String text) {
        push.notifyTenant(conv.tenantId, new PushService.Notification(
                "New message from " + displayName(contact), text,
                Map.of("type", "conversation", "conversationId", conv.id.toString()), conv.id.toString()));
    }

    static String displayName(Contact c) {
        if (c.name != null && !c.name.isBlank()) return c.name.strip();
        return "+" + c.phoneNumber;
    }

    private void captureLead(UUID tenantId, Contact contact, String text, AiResult r) {
        if (!r.isLead()) return;
        Lead lead = leads.findFirstByTenantIdAndContactIdOrderByCreatedAtDesc(tenantId, contact.id).orElse(null);
        boolean isNew = lead == null;
        if (isNew) {
            lead = new Lead();
            lead.tenantId = tenantId;
            lead.contactId = contact.id;
            lead.phoneNumber = contact.phoneNumber;
            lead.source = "WHATSAPP_AI";
            lead.enquiry = r.leadEnquiry() != null ? r.leadEnquiry() : text;
        } else if (r.leadEnquiry() != null && (lead.enquiry == null || lead.enquiry.isBlank())) {
            lead.enquiry = r.leadEnquiry();
        }
        if (lead.name == null) lead.name = r.leadName() != null ? r.leadName() : contact.name;
        lead.updatedAt = Instant.now();
        leads.save(lead);
        if (isNew) {
            String who = lead.name != null && !lead.name.isBlank() ? lead.name.strip() : displayName(contact);
            push.notifyTenant(tenantId, new PushService.Notification("New lead: " + who, lead.enquiry,
                    Map.of("type", "lead", "leadId", String.valueOf(lead.id)), "lead-" + lead.id));
        }
    }

    private static boolean isTextual(String type) {
        return "text".equals(type) || "button".equals(type) || "interactive".equals(type);
    }

    static String extractText(JsonNode msg, String type) {
        return switch (type) {
            case "text" -> msg.path("text").path("body").asText("");
            case "button" -> msg.path("button").path("text").asText("");
            case "interactive" -> {
                JsonNode i = msg.path("interactive");
                String t = i.path("button_reply").path("title").asText("");
                yield t.isEmpty() ? i.path("list_reply").path("title").asText("") : t;
            }
            case "image", "document", "video" -> {
                String caption = msg.path(type).path("caption").asText("");
                yield "[" + type + "]" + (caption.isEmpty() ? "" : " " + caption);
            }
            default -> "[" + type + "]";
        };
    }
}
