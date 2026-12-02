package com.chatsaathi.assistant.ai;

import java.util.List;
import java.util.Map;

/** A large-language-model backend: JSON chat replies plus text embeddings for knowledge search. */
public interface AiProvider {

    record ChatResult(String content, int totalTokens) {}

    record EmbeddingResult(List<float[]> vectors, int totalTokens) {}

    /** Short id, e.g. "openai" or "gemini". */
    String name();

    String chatModel();

    boolean isConfigured();

    /** @param messages role ("system" | "user" | "assistant") + content, in order */
    ChatResult chatJson(List<Map<String, String>> messages);

    /** Embeddings for knowledge sections that will be stored and searched. */
    EmbeddingResult embedDocuments(List<String> texts);

    /** Embedding for a customer question used to search the stored sections. */
    EmbeddingResult embedQuery(String text);
}
