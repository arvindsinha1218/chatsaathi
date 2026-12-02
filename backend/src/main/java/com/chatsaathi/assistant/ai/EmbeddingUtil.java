package com.chatsaathi.assistant.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.web.client.RestClientResponseException;

final class EmbeddingUtil {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private EmbeddingUtil() {}

    static float[] toVector(JsonNode values, int expectedDimensions) {
        float[] v = new float[values.size()];
        for (int i = 0; i < v.length; i++) v[i] = (float) values.get(i).asDouble();
        if (v.length != expectedDimensions) {
            throw new IllegalStateException("Embedding has " + v.length + " dimensions, expected " + expectedDimensions
                    + ". Check EMBEDDING_DIMENSIONS.");
        }
        return v;
    }

    /** Pulls error.message out of a provider's JSON error body; never includes request headers (API keys). */
    static String errorMessage(RestClientResponseException e) {
        String body = e.getResponseBodyAsString();
        try {
            String msg = MAPPER.readTree(body).path("error").path("message").asText("");
            if (!msg.isBlank()) return msg.length() > 300 ? msg.substring(0, 300) : msg;
        } catch (Exception ignored) {
            // fall through
        }
        return body == null || body.isBlank() ? e.getStatusText() : (body.length() > 300 ? body.substring(0, 300) : body);
    }
}
