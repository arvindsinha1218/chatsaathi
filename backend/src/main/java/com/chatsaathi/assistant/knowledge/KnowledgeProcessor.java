package com.chatsaathi.assistant.knowledge;

import com.chatsaathi.assistant.ai.AiGateway;
import com.chatsaathi.assistant.ai.AiProvider;
import com.chatsaathi.assistant.billing.UsageRecord;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.TenantContext;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

/** Background extraction → chunking → embedding pipeline for knowledge documents. */
@Service
public class KnowledgeProcessor {
    private static final Logger log = LoggerFactory.getLogger(KnowledgeProcessor.class);
    static final int CHUNK_CHARS = 1200;
    static final int CHUNK_OVERLAP = 200;
    static final int MAX_CHUNKS_PER_DOCUMENT = 500;

    private final KnowledgeDocumentRepository documents;
    private final KnowledgeChunkStore chunks;
    private final FileStorage storage;
    private final AiGateway ai;
    private final UsageService usage;

    public KnowledgeProcessor(KnowledgeDocumentRepository documents, KnowledgeChunkStore chunks, FileStorage storage,
                              AiGateway ai, UsageService usage) {
        this.documents = documents;
        this.chunks = chunks;
        this.storage = storage;
        this.ai = ai;
        this.usage = usage;
    }

    @Async
    public void processAsync(UUID tenantId, UUID documentId) {
        TenantContext.runAs(tenantId, () -> process(tenantId, documentId));
    }

    /**
     * Rebuilds embeddings for every document, e.g. after switching AI provider or embedding model.
     * Uses the sections already extracted; only documents with no sections are re-read from their file.
     */
    @Async
    public void reindexAsync(UUID tenantId) {
        TenantContext.runAs(tenantId, () -> {
            for (KnowledgeDocument d : documents.findByTenantIdOrderByCreatedAtDesc(tenantId)) {
                if (chunks.listByDocument(tenantId, d.id).isEmpty()) process(tenantId, d.id);
                else reembed(tenantId, d.id);
            }
        });
    }

    void reembed(UUID tenantId, UUID documentId) {
        KnowledgeDocument doc = documents.findByIdAndTenantId(documentId, tenantId).orElse(null);
        if (doc == null) return;
        doc.processingStatus = KnowledgeDocument.PROCESSING;
        doc.errorMessage = null;
        documents.save(doc);
        try {
            List<KnowledgeChunkStore.StoredChunk> stored = chunks.listByDocument(tenantId, documentId);
            AiProvider.EmbeddingResult emb = ai.embedDocuments(stored.stream().map(KnowledgeChunkStore.StoredChunk::content).toList());
            usage.record(tenantId, UsageRecord.EMBEDDING_TOKENS, emb.totalTokens());
            for (int i = 0; i < stored.size(); i++) {
                chunks.updateEmbedding(tenantId, stored.get(i).id(), emb.vectors().get(i));
            }
            doc.chunkCount = stored.size();
            doc.processingStatus = KnowledgeDocument.READY;
        } catch (Exception e) {
            log.warn("Reindex of knowledge document {} failed: {}", documentId, e.getMessage());
            doc.processingStatus = KnowledgeDocument.FAILED;
            doc.errorMessage = e.getMessage();
        }
        documents.save(doc);
    }

    void process(UUID tenantId, UUID documentId) {
        KnowledgeDocument doc = documents.findByIdAndTenantId(documentId, tenantId).orElse(null);
        if (doc == null) return;
        doc.processingStatus = KnowledgeDocument.PROCESSING;
        doc.errorMessage = null;
        documents.save(doc);
        try {
            byte[] data = storage.read(doc.storageKey);
            String text = "PDF".equals(doc.sourceType) ? extractPdf(data) : new String(data, StandardCharsets.UTF_8);
            List<String> parts = TextChunker.chunk(text, CHUNK_CHARS, CHUNK_OVERLAP);
            if (parts.isEmpty()) {
                throw new IllegalStateException("No text could be extracted. Scanned/image-only PDFs are not supported yet.");
            }
            if (parts.size() > MAX_CHUNKS_PER_DOCUMENT) {
                throw new IllegalStateException("Document is too large (" + parts.size() + " chunks). Split it into smaller files.");
            }
            AiProvider.EmbeddingResult emb = ai.embedDocuments(parts);
            usage.record(tenantId, UsageRecord.EMBEDDING_TOKENS, emb.totalTokens());
            chunks.deleteByDocument(tenantId, documentId);
            for (int i = 0; i < parts.size(); i++) {
                chunks.insert(tenantId, documentId, parts.get(i), emb.vectors().get(i));
            }
            doc.chunkCount = parts.size();
            doc.processingStatus = KnowledgeDocument.READY;
        } catch (Exception e) {
            log.warn("Knowledge document {} failed: {}", documentId, e.getMessage());
            doc.processingStatus = KnowledgeDocument.FAILED;
            doc.errorMessage = e.getMessage();
        }
        documents.save(doc);
    }

    static String extractPdf(byte[] data) throws java.io.IOException {
        try (PDDocument pdf = Loader.loadPDF(data)) {
            return new PDFTextStripper().getText(pdf);
        }
    }
}
