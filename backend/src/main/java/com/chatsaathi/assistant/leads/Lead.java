package com.chatsaathi.assistant.leads;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Entity
@Table(name = "leads")
public class Lead {
    public static final String HOT = "HOT";
    public static final String WARM = "WARM";
    public static final String COLD = "COLD";
    public static final List<String> TEMPERATURES = List.of(HOT, WARM, COLD);

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public UUID contactId;
    public String name;
    public String phoneNumber;
    public String enquiry;
    public String source;          // WHATSAPP_AI | MANUAL
    public String status = "NEW";  // NEW | CONTACTED | QUALIFIED | CONVERTED | LOST
    public String notes;
    /** How ready the lead is to buy, judged by the AI or set by the team: HOT | WARM | COLD. */
    public String temperature = WARM;
    public Instant createdAt = Instant.now();
    public Instant updatedAt = Instant.now();

    /** Accepts HOT/WARM/COLD in any case; anything else is null. */
    public static String normalizeTemperature(String value) {
        if (value == null) return null;
        String v = value.trim().toUpperCase(Locale.ROOT);
        return TEMPERATURES.contains(v) ? v : null;
    }
}
