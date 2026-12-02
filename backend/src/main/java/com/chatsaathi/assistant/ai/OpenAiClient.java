package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Minimal OpenAI REST client: chat completions (JSON mode) and embeddings. */
@Component
public class OpenAiClient implements AiProvider {
    private static final int EMBEDDING_BATCH = 64;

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
                .defaultHeader("Authorization", "Bearer " + (cfg.apiKey() == null ? "" : cfg.apiKey().strip()))
                .build();
    }

    @Override
    public String name() {
        return "openai";
    }

    @Override
    public String chatModel() {
        return cfg.chatModel();
    }

    @Override
    public boolean isConfigured() {
        return cfg.apiKey() != null && !cfg.apiKey().isBlank();
    }

    @Override
    public ChatResult chatJson(List<Map<String, String>> messages) {
        ensureConfigured();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", cfg.chatModel());
        body.put("messages", messages);
        body.put("temperature", 0.2);
        body.put("response_format", Map.of("type", "json_object"));
        body.put("max_completion_tokens", cfg.maxOutputTokens());
        JsonNode resp = post("/chat/completions", body);
        return new ChatResult(resp.path("choices").path(0).path("message").path("content").asText(""),
                resp.path("usage").path("total_tokens").asInt(0));
    }

    @Override
    public EmbeddingResult embedDocuments(List<String> texts) {
        return embed(texts);
    }

    @Override
    public EmbeddingResult embedQuery(String text) {
        return embed(List.of(text));
    }

    private EmbeddingResult embed(List<String> inputs) {
        ensureConfigured();
        List<float[]> out = new ArrayList<>(inputs.size());
        int tokens = 0;
        for (int start = 0; start < inputs.size(); start += EMBEDDING_BATCH) {
            List<String> batch = inputs.subList(start, Math.min(inputs.size(), start + EMBEDDING_BATCH));
            JsonNode resp = post("/embeddings", Map.of(
                    "model", cfg.embeddingModel(),
                    "input", batch,
                    "dimensions", cfg.embeddingDimensions()));
            float[][] ordered = new float[batch.size()][];
            for (JsonNode item : resp.path("data")) {
                ordered[item.path("index").asInt()] = EmbeddingUtil.toVector(item.path("embedding"), cfg.embeddingDimensions());
            }
            for (float[] v : ordered) out.add(v);
            tokens += resp.path("usage").path("total_tokens").asInt(0);
        }
        return new EmbeddingResult(out, tokens);
    }

    private JsonNode post(String path, Object body) {
        try {
            JsonNode resp = rest.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
            if (resp == null) throw new IllegalStateException("Empty response from OpenAI");
            return resp;
        } catch (RestClientResponseException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "OpenAI error " + e.getStatusCode().value() + ": " + EmbeddingUtil.errorMessage(e));
        }
    }

    private void ensureConfigured() {
        if (!isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI is not configured (OPENAI_API_KEY missing)");
        }
    }
}
