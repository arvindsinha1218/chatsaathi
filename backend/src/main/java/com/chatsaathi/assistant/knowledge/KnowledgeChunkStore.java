package com.chatsaathi.assistant.knowledge;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/** pgvector access via plain JDBC (Hibernate has no native vector type mapping here). */
@Repository
public class KnowledgeChunkStore {
    private final JdbcTemplate jdbc;

    public KnowledgeChunkStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(UUID tenantId, UUID documentId, String content, float[] embedding) {
        jdbc.update("INSERT INTO knowledge_chunks (id, tenant_id, document_id, content, embedding) VALUES (?, ?, ?, ?, CAST(? AS vector))",
                UUID.randomUUID(), tenantId, documentId, content, toLiteral(embedding));
    }

    public void deleteByDocument(UUID tenantId, UUID documentId) {
        jdbc.update("DELETE FROM knowledge_chunks WHERE tenant_id = ? AND document_id = ?", tenantId, documentId);
    }

    /** Cosine-distance nearest neighbours, always filtered by tenant. */
    public List<String> search(UUID tenantId, float[] query, int limit) {
        return jdbc.queryForList(
                "SELECT content FROM knowledge_chunks WHERE tenant_id = ? AND embedding IS NOT NULL " +
                        "ORDER BY embedding <=> CAST(? AS vector) LIMIT ?",
                String.class, tenantId, toLiteral(query), limit);
    }

    public record StoredChunk(UUID id, String content) {}

    public List<StoredChunk> listByDocument(UUID tenantId, UUID documentId) {
        return jdbc.query("SELECT id, content FROM knowledge_chunks WHERE tenant_id = ? AND document_id = ? ORDER BY created_at, id",
                (rs, i) -> new StoredChunk(rs.getObject("id", UUID.class), rs.getString("content")), tenantId, documentId);
    }

    public void updateEmbedding(UUID tenantId, UUID chunkId, float[] embedding) {
        jdbc.update("UPDATE knowledge_chunks SET embedding = CAST(? AS vector) WHERE tenant_id = ? AND id = ?",
                toLiteral(embedding), tenantId, chunkId);
    }

    public List<String> preview(UUID tenantId, UUID documentId, int limit) {
        return jdbc.queryForList("SELECT content FROM knowledge_chunks WHERE tenant_id = ? AND document_id = ? ORDER BY created_at LIMIT ?",
                String.class, tenantId, documentId, limit);
    }

    static String toLiteral(float[] v) {
        StringBuilder sb = new StringBuilder(v.length * 10).append('[');
        for (int i = 0; i < v.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(v[i]);
        }
        return sb.append(']').toString();
    }
}
