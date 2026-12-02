package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.common.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Routes AI calls to the provider chosen by AI_PROVIDER: "openai", "gemini", or "auto"
 * (Gemini when only a Gemini key is set, otherwise OpenAI).
 * Embeddings from different providers are not comparable: reindex the knowledge base after switching.
 */
@Service
public class AiGateway implements AiProvider {
    private static final Logger log = LoggerFactory.getLogger(AiGateway.class);

    private final AiProvider active;

    public AiGateway(AppProperties properties, OpenAiClient openAi, GeminiClient gemini) {
        this.active = select(properties.ai() == null ? null : properties.ai().provider(), openAi, gemini);
        log.info("AI provider: {} (model {}, configured: {})", active.name(), active.chatModel(), active.isConfigured());
    }

    static AiProvider select(String setting, AiProvider openAi, AiProvider gemini) {
        String p = setting == null ? "auto" : setting.trim().toLowerCase(Locale.ROOT);
        return switch (p) {
            case "gemini" -> gemini;
            case "openai" -> openAi;
            default -> gemini.isConfigured() && !openAi.isConfigured() ? gemini : openAi;
        };
    }

    @Override
    public String name() {
        return active.name();
    }

    @Override
    public String chatModel() {
        return active.chatModel();
    }

    @Override
    public boolean isConfigured() {
        return active.isConfigured();
    }

    @Override
    public ChatResult chatJson(List<Map<String, String>> messages) {
        return active.chatJson(messages);
    }

    @Override
    public EmbeddingResult embedDocuments(List<String> texts) {
        return active.embedDocuments(texts);
    }

    @Override
    public EmbeddingResult embedQuery(String text) {
        return active.embedQuery(text);
    }
}
