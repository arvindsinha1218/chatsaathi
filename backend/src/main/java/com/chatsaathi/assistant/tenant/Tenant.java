package com.chatsaathi.assistant.tenant;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "tenants")
public class Tenant {
    @Id public UUID id = UUID.randomUUID();
    public String name;
    public String slug;
    public String businessType;
    public String description;
    public String address;
    public String contactPhone;
    public String website;
    public String businessHours;
    public String timezone = "Asia/Kolkata";
    public String status = "ACTIVE";
    public int messageRetentionDays = 365;
    /** CUSTOMER for businesses; PLATFORM for the ChatSaathi team's internal tenant. */
    public String kind = "CUSTOMER";
    public Instant createdAt = Instant.now();
}
