package com.chatsaathi.assistant.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        String publicBaseUrl,
        Jwt jwt,
        Crypto crypto,
        Whatsapp whatsapp,
        OpenAi openai,
        Storage storage,
        Cors cors,
        Cookie cookie) {

    public record Jwt(String secret, long accessTtlMinutes, long refreshTtlDays) {}

    public record Crypto(String key) {}

    public record Whatsapp(String verifyToken, String appSecret, String graphBaseUrl, String graphApiVersion) {}

    public record OpenAi(String apiKey, String baseUrl, String chatModel, String embeddingModel,
                         int embeddingDimensions, int retrievalTopK, int maxOutputTokens) {}

    public record Storage(String localDir) {}

    public record Cors(List<String> allowedOrigins) {}

    public record Cookie(boolean secure) {}
}
