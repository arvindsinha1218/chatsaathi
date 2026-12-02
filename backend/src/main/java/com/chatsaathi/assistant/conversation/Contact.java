package com.chatsaathi.assistant.conversation;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "contacts")
public class Contact {
    public static final String OPTED_IN = "OPTED_IN";
    public static final String OPTED_OUT = "OPTED_OUT";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public String phoneNumber;
    public String name;
    public String optInStatus;
    public Instant createdAt = Instant.now();
}
