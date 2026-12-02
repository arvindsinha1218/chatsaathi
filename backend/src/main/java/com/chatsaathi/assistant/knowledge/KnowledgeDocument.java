package com.chatsaathi.assistant.knowledge;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "knowledge_documents")
public class KnowledgeDocument {
    public static final String PROCESSING = "PROCESSING";
    public static final String READY = "READY";
    public static final String FAILED = "FAILED";

    @Id public UUID id = UUID.randomUUID();
    public UUID tenantId;
    public String fileName;
    public String sourceType; // PDF | TEXT | FAQ
    public String storageKey;
    public String processingStatus = PROCESSING;
    public String errorMessage;
    public int chunkCount;
    public Instant createdAt = Instant.now();
}
