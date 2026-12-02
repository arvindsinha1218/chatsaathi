package com.chatsaathi.assistant.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        String publicBaseUrl,
        Jwt jwt,
        Crypto crypto,
        Whatsapp whatsapp,
        Ai ai,
        OpenAi openai,
        Gemini gemini,
        Storage storage,
        Cors cors,
        Cookie cookie) {

    public record Jwt(String secret, long accessTtlMinutes, long refreshTtlDays) {}

    public record Crypto(String key) {}

    public record Whatsapp(String verifyToken, String appSecret, String graphBaseUrl, String graphApiVersion) {}

    public record OpenAi(String apiKey, String baseUrl, String chatModel, String embeddingModel,
                         int embeddingDimensions, int retrievalTopK, int maxOutputTokens) {}

    /** provider: openai | gemini | auto */
    public record Ai(String provider) {}

    /** thinkingBudget: tokens the model may spend reasoning; 0 disables it on Flash models, null omits the setting. */
    public record Gemini(String apiKey, String baseUrl, String chatModel, String embeddingModel,
                         int embeddingDimensions, int maxOutputTokens, Integer thinkingBudget) {}

    public record Storage(String localDir) {}

    public record Cors(List<String> allowedOrigins) {}

    public record Cookie(boolean secure) {}
}
