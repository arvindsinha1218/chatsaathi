package com.chatsaathi.assistant.conversation;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.leads.LeadRepository;
import com.chatsaathi.assistant.user.AppUserRepository;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccount;
import com.chatsaathi.assistant.whatsapp.WhatsAppAccountRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/conversations")
public class ConversationController {

    public record ConversationDto(UUID id, UUID contactId, String contactName, String contactPhone, String optInStatus,
                                  String status, boolean aiEnabled, UUID assignedTo, Instant lastMessageAt,
                                  String lastMessagePreview, boolean serviceWindowOpen,
                                  String language, String lastIntent, String summary, String leadTemperature) {}

    public record MessageDto(UUID id, String direction, String senderType, String messageType, String content,
                             String deliveryStatus, String errorMessage, Instant createdAt) {}

    public record ReplyRequest(@NotBlank @Size(max = 4096) String text) {}

    public record AssignRequest(UUID userId) {}

    public record AiToggleRequest(@NotNull Boolean enabled) {}

    public record StatusRequest(@NotBlank @Pattern(regexp = "OPEN|CLOSED") String status) {}

    private final ConversationRepository conversations;
    private final ContactRepository contacts;
    private final MessageRepository messages;
    private final AppUserRepository users;
    private final WhatsAppAccountRepository accounts;
    private final OutboundMessageService outbound;
    private final LeadRepository leads;

    public ConversationController(ConversationRepository conversations, ContactRepository contacts,
                                  MessageRepository messages, AppUserRepository users,
                                  WhatsAppAccountRepository accounts, OutboundMessageService outbound,
                                  LeadRepository leads) {
        this.leads = leads;
        this.conversations = conversations;
        this.contacts = contacts;
        this.messages = messages;
        this.users = users;
        this.accounts = accounts;
        this.outbound = outbound;
    }

    @GetMapping
    public ApiResponse<List<ConversationDto>> list(@RequestParam(required = false) String status,
                                                   @RequestParam(defaultValue = "0") int page) {
        UUID t = CurrentUser.tenantId();
        PageRequest pr = PageRequest.of(Math.max(page, 0), 50);
        Page<Conversation> result = status == null || status.isBlank()
                ? conversations.findByTenantIdOrderByLastMessageAtDescCreatedAtDesc(t, pr)
                : conversations.findByTenantIdAndStatusOrderByLastMessageAtDescCreatedAtDesc(t, status, pr);
        return ApiResponse.ok(result.stream().map(this::toDto).toList());
    }

    @GetMapping("/{id}")
    public ApiResponse<ConversationDto> get(@PathVariable UUID id) {
        return ApiResponse.ok(toDto(find(id)));
    }

    @GetMapping("/{id}/messages")
    public ApiResponse<List<MessageDto>> messages(@PathVariable UUID id) {
        Conversation c = find(id);
        List<Message> list = new ArrayList<>(messages.findByTenantIdAndConversationIdOrderByCreatedAtDesc(c.tenantId, c.id, PageRequest.of(0, 200)));
        Collections.reverse(list);
        return ApiResponse.ok(list.stream().map(ConversationController::toDto).toList());
    }

    /** A manual reply means a human has taken control: AI is switched off for this conversation. */
    @PostMapping("/{id}/reply")
    public ApiResponse<MessageDto> reply(@PathVariable UUID id, @Valid @RequestBody ReplyRequest req) {
        Conversation c = find(id);
        if (!c.serviceWindowOpen(Instant.now())) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "The 24-hour customer service window has closed. Use an approved WhatsApp template to re-engage this customer.");
        }
        WhatsAppAccount account = accounts.findFirstByTenantIdAndStatusOrderByCreatedAt(c.tenantId, WhatsAppAccount.ACTIVE)
                .orElseThrow(() -> ApiException.badRequest("Connect a WhatsApp number first"));
        Contact contact = contacts.findByIdAndTenantId(c.contactId, c.tenantId).orElseThrow(() -> ApiException.notFound("Contact"));
        if (c.assignedTo == null) c.assignedTo = CurrentUser.userId();
        c.aiEnabled = false;
        c.status = Conversation.HUMAN_HANDOVER;
        conversations.save(c);
        return ApiResponse.ok(toDto(outbound.sendText(c, contact, account, req.text().trim(), Message.AGENT)));
    }

    @PutMapping("/{id}/assign")
    public ApiResponse<ConversationDto> assign(@PathVariable UUID id, @RequestBody AssignRequest req) {
        Conversation c = find(id);
        if (req.userId() != null) {
            users.findByIdAndTenantId(req.userId(), c.tenantId).orElseThrow(() -> ApiException.notFound("User"));
            c.assignedTo = req.userId();
            c.aiEnabled = false;
            c.status = Conversation.HUMAN_HANDOVER;
        } else {
            c.assignedTo = null;
        }
        return ApiResponse.ok(toDto(conversations.save(c)));
    }

    @PutMapping("/{id}/ai")
    public ApiResponse<ConversationDto> toggleAi(@PathVariable UUID id, @Valid @RequestBody AiToggleRequest req) {
        Conversation c = find(id);
        c.aiEnabled = req.enabled();
        if (req.enabled()) {
            c.assignedTo = null;
            c.status = Conversation.OPEN;
        }
        return ApiResponse.ok(toDto(conversations.save(c)));
    }

    @PutMapping("/{id}/status")
    public ApiResponse<ConversationDto> setStatus(@PathVariable UUID id, @Valid @RequestBody StatusRequest req) {
        Conversation c = find(id);
        c.status = req.status();
        return ApiResponse.ok(toDto(conversations.save(c)));
    }

    private Conversation find(UUID id) {
        return conversations.findByIdAndTenantId(id, CurrentUser.tenantId()).orElseThrow(() -> ApiException.notFound("Conversation"));
    }

    private ConversationDto toDto(Conversation c) {
        Contact contact = contacts.findByIdAndTenantId(c.contactId, c.tenantId).orElse(null);
        String preview = messages.findFirstByTenantIdAndConversationIdOrderByCreatedAtDesc(c.tenantId, c.id)
                .map(m -> m.content == null ? "" : (m.content.length() > 80 ? m.content.substring(0, 80) + "…" : m.content))
                .orElse("");
        return new ConversationDto(c.id, c.contactId,
                contact == null ? null : contact.name, contact == null ? null : contact.phoneNumber,
                contact == null ? null : contact.optInStatus,
                c.status, c.aiEnabled, c.assignedTo, c.lastMessageAt, preview, c.serviceWindowOpen(Instant.now()),
                c.language, c.lastIntent, c.summary,
                leads.findFirstByTenantIdAndContactIdOrderByCreatedAtDesc(c.tenantId, c.contactId)
                        .map(l -> l.temperature).orElse(null));
    }

    static MessageDto toDto(Message m) {
        return new MessageDto(m.id, m.direction, m.senderType, m.messageType, m.content, m.deliveryStatus,
                m.errorMessage, m.createdAt);
    }
}
