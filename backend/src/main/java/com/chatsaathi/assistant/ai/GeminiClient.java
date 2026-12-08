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

/**
 * Google Gemini via the Generative Language REST API (v1beta):
 * models/{model}:generateContent for JSON replies and models/{model}:batchEmbedContents for embeddings.
 * The API key travels in the x-goog-api-key header, never in the URL.
 */
@Component
public class GeminiClient implements AiProvider {
    private static final int EMBEDDING_BATCH = 100; // API limit per batchEmbedContents call

    private final AppProperties.Gemini cfg;
    private final String apiKey;
    private final RestClient rest;

    public GeminiClient(AppProperties properties) {
        this.cfg = properties.gemini();
        // Trim: keys pasted into env files on Windows often carry a trailing \r or spaces.
        this.apiKey = cfg.apiKey() == null ? "" : cfg.apiKey().strip();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10_000);
        factory.setReadTimeout(60_000);
        this.rest = RestClient.builder()
                .baseUrl(cfg.baseUrl())
                .requestFactory(factory)
                .defaultHeader("x-goog-api-key", apiKey)
                .build();
    }

    @Override
    public String name() {
        return "gemini";
    }

    @Override
    public String chatModel() {
        return cfg.chatModel();
    }

    @Override
    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    @Override
    public ChatResult chatJson(List<Map<String, String>> messages) {
        ensureConfigured();
        JsonNode resp = post("/models/{model}:generateContent", cfg.chatModel(), buildChatBody(messages));
        return new ChatResult(extractText(resp), resp.path("usageMetadata").path("totalTokenCount").asInt(0));
    }

    /** OpenAI-style messages → Gemini request: system prompts become systemInstruction, assistant → "model". */
    Map<String, Object> buildChatBody(List<Map<String, String>> messages) {
        StringBuilder system = new StringBuilder();
        List<Map<String, Object>> contents = new ArrayList<>();
        for (Map<String, String> m : messages) {
            String role = m.get("role");
            String text = m.getOrDefault("content", "");
            if ("system".equals(role)) {
                if (!system.isEmpty()) system.append("\n\n");
                system.append(text);
            } else {
                contents.add(Map.of(
                        "role", "assistant".equals(role) ? "model" : "user",
                        "parts", List.of(Map.of("text", text))));
            }
        }
        Map<String, Object> generation = new LinkedHashMap<>();
        generation.put("temperature", 0.2);
        generation.put("maxOutputTokens", cfg.maxOutputTokens());
        generation.put("responseMimeType", "application/json");
        if (cfg.thinkingBudget() != null && supportsThinkingBudget(cfg.chatModel())) {
            // 0 turns off "thinking" on 2.5 Flash models so the whole token budget goes to the reply.
            generation.put("thinkingConfig", Map.of("thinkingBudget", cfg.thinkingBudget()));
        }
        Map<String, Object> body = new LinkedHashMap<>();
        if (!system.isEmpty()) body.put("systemInstruction", Map.of("parts", List.of(Map.of("text", system.toString()))));
        body.put("contents", contents);
        body.put("generationConfig", generation);
        return body;
    }

    /** thinkingBudget exists only on the Gemini 2.x family; newer models reject it with "invalid argument". */
    static boolean supportsThinkingBudget(String model) {
        return model != null && model.startsWith("gemini-2.");
    }

    /** Joins the non-thought text parts of the first candidate; empty when blocked or truncated to nothing. */
    static String extractText(JsonNode resp) {
        StringBuilder sb = new StringBuilder();
        for (JsonNode part : resp.path("candidates").path(0).path("content").path("parts")) {
            if (part.path("thought").asBoolean(false)) continue;
            sb.append(part.path("text").asText(""));
        }
        return sb.toString();
    }

    @Override
    public EmbeddingResult embedDocuments(List<String> texts) {
        return embed(texts, "RETRIEVAL_DOCUMENT");
    }

    @Override
    public EmbeddingResult embedQuery(String text) {
        return embed(List.of(text), "RETRIEVAL_QUERY");
    }

    private EmbeddingResult embed(List<String> texts, String taskType) {
        ensureConfigured();
        String model = "models/" + cfg.embeddingModel();
        List<float[]> out = new ArrayList<>(texts.size());
        for (int start = 0; start < texts.size(); start += EMBEDDING_BATCH) {
            List<Map<String, Object>> requests = new ArrayList<>();
            for (String t : texts.subList(start, Math.min(texts.size(), start + EMBEDDING_BATCH))) {
                requests.add(Map.of(
                        "model", model,
                        "content", Map.of("parts", List.of(Map.of("text", t))),
                        "taskType", taskType,
                        "outputDimensionality", cfg.embeddingDimensions()));
            }
            JsonNode resp = post("/models/{model}:batchEmbedContents", cfg.embeddingModel(), Map.of("requests", requests));
            for (JsonNode e : resp.path("embeddings")) {
                out.add(EmbeddingUtil.toVector(e.path("values"), cfg.embeddingDimensions()));
            }
        }
        if (out.size() != texts.size()) throw new IllegalStateException("Gemini returned " + out.size() + " embeddings for " + texts.size() + " texts");
        return new EmbeddingResult(out, 0); // batchEmbedContents does not report token usage
    }

    /** Retries once on temporary overload (429 / 503), which Gemini returns during demand spikes. */
    private JsonNode post(String path, String model, Object body) {
        for (int attempt = 1; ; attempt++) {
            try {
                JsonNode resp = rest.post().uri(path, model).contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
                if (resp == null) throw new IllegalStateException("Empty response from Gemini");
                return resp;
            } catch (RestClientResponseException e) {
                int code = e.getStatusCode().value();
                if ((code == 429 || code == 503) && attempt < MAX_ATTEMPTS) {
                    sleep(RETRY_DELAY_MS * attempt);
                    continue;
                }
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Gemini error " + code + ": " + EmbeddingUtil.errorMessage(e));
            }
        }
    }

    static final int MAX_ATTEMPTS = 2;
    static final long RETRY_DELAY_MS = 1500;

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
        }
    }

    private void ensureConfigured() {
        if (!isConfigured()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI is not configured (GEMINI_API_KEY missing)");
        }
    }
}
