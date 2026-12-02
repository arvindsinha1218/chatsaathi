package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Minimal OpenAI REST client: chat completions (JSON mode) and embeddings. */
@Component
public class OpenAiClient {
    private static final int EMBEDDING_BATCH = 64;

    public record ChatResult(String content, int totalTokens) {}

    public record EmbeddingResult(List<float[]> vectors, int totalTokens) {}

    private final AppProperties.OpenAi cfg;
    private final RestClient rest;

    public OpenAiClient(AppProperties properties) {
        this.cfg = properties.openai();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10_000);
        factory.setReadTimeout(60_000);
        this.rest = RestClient.builder()
                .baseUrl(cfg.baseUrl())
                .requestFactory(factory)
                .defaultHeader("Authorization", "Bearer " + (cfg.apiKey() == null ? "" : cfg.apiKey()))
                .build();
    }

    public boolean isConfigured() {
        return cfg.apiKey() != null && !cfg.apiKey().isBlank();
    }

    public int embeddingDimensions() {
        return cfg.embeddingDimensions();
    }

    public ChatResult chatJson(List<Map<String, String>> messages) {
        ensureConfigured();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", cfg.chatModel());
        body.put("messages", messages);
        body.put("temperature", 0.2);
        body.put("response_format", Map.of("type", "json_object"));
        body.put("max_completion_tokens", cfg.maxOutputTokens());
        JsonNode resp = rest.post().uri("/chat/completions")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(JsonNode.class);
        if (resp == null) throw new IllegalStateException("Empty response from OpenAI");
        return new ChatResult(resp.path("choices").path(0).path("message").path("content").asText(""),
                resp.path("usage").path("total_tokens").asInt(0));
    }

    public EmbeddingResult embed(List<String> inputs) {
        ensureConfigured();
        List<float[]> out = new ArrayList<>(inputs.size());
        int tokens = 0;
        for (int start = 0; start < inputs.size(); start += EMBEDDING_BATCH) {
            List<String> batch = inputs.subList(start, Math.min(inputs.size(), start + EMBEDDING_BATCH));
            Map<String, Object> body = Map.of(
                    "model", cfg.embeddingModel(),
                    "input", batch,
                    "dimensions", cfg.embeddingDimensions());
            JsonNode resp = rest.post().uri("/embeddings")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
            if (resp == null) throw new IllegalStateException("Empty response from OpenAI");
            float[][] ordered = new float[batch.size()][];
            for (JsonNode item : resp.path("data")) {
                JsonNode emb = item.path("embedding");
                float[] v = new float[emb.size()];
                for (int i = 0; i < v.length; i++) v[i] = (float) emb.get(i).asDouble();
                if (v.length != cfg.embeddingDimensions()) {
                    throw new IllegalStateException("Embedding has " + v.length + " dimensions, expected "
                            + cfg.embeddingDimensions() + ". Check EMBEDDING_DIMENSIONS.");
                }
                ordered[item.path("index").asInt()] = v;
            }
            for (float[] v : ordered) out.add(v);
            tokens += resp.path("usage").path("total_tokens").asInt(0);
        }
        return new EmbeddingResult(out, tokens);
    }

    private void ensureConfigured() {
        if (!isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI is not configured (OPENAI_API_KEY missing)");
        }
    }
}
