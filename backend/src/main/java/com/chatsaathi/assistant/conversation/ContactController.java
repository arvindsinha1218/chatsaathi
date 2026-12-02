package com.chatsaathi.assistant.conversation;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.leads.LeadRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** Data-subject rights (DPDP Act): export and erase everything held about one customer. */
@RestController
@RequestMapping("/contacts")
public class ContactController {

    private final ContactRepository contacts;
    private final ConversationRepository conversations;
    private final MessageRepository messages;
    private final LeadRepository leads;
    private final AuditService audit;

    public ContactController(ContactRepository contacts, ConversationRepository conversations,
                             MessageRepository messages, LeadRepository leads, AuditService audit) {
        this.contacts = contacts;
        this.conversations = conversations;
        this.messages = messages;
        this.leads = leads;
        this.audit = audit;
    }

    @GetMapping("/{id}/export")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<Map<String, Object>> export(@PathVariable UUID id) {
        UUID t = CurrentUser.tenantId();
        Contact c = contacts.findByIdAndTenantId(id, t).orElseThrow(() -> ApiException.notFound("Contact"));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("contact", Map.of("phoneNumber", c.phoneNumber, "name", String.valueOf(c.name),
                "optInStatus", String.valueOf(c.optInStatus), "createdAt", c.createdAt));
        out.put("conversations", conversations.findByTenantIdAndContactId(t, id).stream().map(conv -> Map.of(
                "id", conv.id,
                "createdAt", conv.createdAt,
                "messages", messages.findByTenantIdAndConversationIdOrderByCreatedAtDesc(t, conv.id, PageRequest.of(0, 10_000))
                        .stream().map(ConversationController::toDto).toList())).toList());
        out.put("leads", leads.findByTenantIdAndContactId(t, id));
        audit.log(t, CurrentUser.userId(), "CONTACT_EXPORTED", "contact_id=" + id);
        return ApiResponse.ok(out);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('OWNER')")
    @Transactional
    public ApiResponse<Void> erase(@PathVariable UUID id) {
        UUID t = CurrentUser.tenantId();
        Contact c = contacts.findByIdAndTenantId(id, t).orElseThrow(() -> ApiException.notFound("Contact"));
        messages.deleteByContact(t, id);
        leads.deleteByContact(t, id);
        conversations.deleteByContact(t, id);
        contacts.delete(c);
        audit.log(t, CurrentUser.userId(), "CONTACT_ERASED", "contact_id=" + id);
        return ApiResponse.ok(null);
    }
}
