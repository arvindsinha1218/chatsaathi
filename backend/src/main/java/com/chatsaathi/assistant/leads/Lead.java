package com.chatsaathi.assistant.leads;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "leads")
public class Lead {
    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID contactId;
    public String name;
    public String phoneNumber;
    public String enquiry;
    public String source;          // WHATSAPP_AI | MANUAL
    public String status = "NEW";  // NEW | CONTACTED | QUALIFIED | CONVERTED | LOST
    public String notes;
    public Instant createdAt = Instant.now();
    public Instant updatedAt = Instant.now();
}
