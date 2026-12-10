package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.common.AppProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AiProvidersTest {

    private static AppProperties props(String geminiKey, String openAiKey, Integer thinking) {
        return props(geminiKey, openAiKey, thinking, "gemini-3.5-flash-lite");
    }

    private static AppProperties props(String geminiKey, String openAiKey, Integer thinking, String geminiModel) {
        return new AppProperties(null, null, null, null, new AppProperties.Ai("auto"),
                new AppProperties.OpenAi(openAiKey, "https://api.openai.com/v1", "gpt-4o-mini", "text-embedding-3-small", 1536, 5, 500),
                new AppProperties.Gemini(geminiKey, "https://generativelanguage.googleapis.com/v1beta", geminiModel, "gemini-embedding-001", 1536, 1024, thinking),
                null, null, null, null, null, null);
    }

    @Test
    @SuppressWarnings("unchecked")
    void buildsGeminiRequestFromChatMessages() {
        GeminiClient gemini = new GeminiClient(props("k", null, 0));
        Map<String, Object> body = gemini.buildChatBody(List.of(
                Map.of("role", "system", "content", "You are the assistant."),
                Map.of("role", "user", "content", "Fees?"),
                Map.of("role", "assistant", "content", "₹500."),
                Map.of("role", "user", "content", "Timings?")));

        Map<String, Object> system = (Map<String, Object>) body.get("systemInstruction");
        assertEquals("You are the assistant.", ((List<Map<String, String>>) system.get("parts")).get(0).get("text"));

        List<Map<String, Object>> contents = (List<Map<String, Object>>) body.get("contents");
        assertEquals(3, contents.size());
        assertEquals(List.of("user", "model", "user"), contents.stream().map(c -> c.get("role")).toList());

        Map<String, Object> gen = (Map<String, Object>) body.get("generationConfig");
        assertEquals("application/json", gen.get("responseMimeType"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void sendsThinkingBudgetOnlyToGemini2Models() {
        List<Map<String, String>> msg = List.of(Map.of("role", "user", "content", "hi"));
        Map<String, Object> v25 = (Map<String, Object>) new GeminiClient(props("k", null, 0, "gemini-2.5-flash")).buildChatBody(msg).get("generationConfig");
        assertEquals(Map.of("thinkingBudget", 0), v25.get("thinkingConfig"));

        Map<String, Object> v35 = (Map<String, Object>) new GeminiClient(props("k", null, 0, "gemini-3.5-flash-lite")).buildChatBody(msg).get("generationConfig");
        assertFalse(v35.containsKey("thinkingConfig"), "Gemini 3 rejects thinkingBudget");

        Map<String, Object> unset = (Map<String, Object>) new GeminiClient(props("k", null, null, "gemini-2.5-flash")).buildChatBody(msg).get("generationConfig");
        assertFalse(unset.containsKey("thinkingConfig"));
    }

    @Test
    void extractsTextAndSkipsThoughtParts() throws Exception {
        var resp = new ObjectMapper().readTree("""
                {"candidates":[{"content":{"parts":[{"text":"thinking...","thought":true},{"text":"{\\"reply\\":"},{"text":"\\"Hi\\"}"}]}}]}
                """);
        assertEquals("{\"reply\":\"Hi\"}", GeminiClient.extractText(resp));
        assertEquals("", GeminiClient.extractText(new ObjectMapper().readTree("{}")));
    }

    @Test
    void autoSelectsGeminiOnlyWhenItIsTheOnlyKey() {
        OpenAiClient openAiOff = new OpenAiClient(props(null, null, 0));
        GeminiClient geminiOn = new GeminiClient(props("g-key", null, 0));
        assertSame(geminiOn, AiGateway.select("auto", openAiOff, geminiOn));
        assertSame(geminiOn, AiGateway.select(null, openAiOff, geminiOn));

        OpenAiClient openAiOn = new OpenAiClient(props(null, "o-key", 0));
        assertSame(openAiOn, AiGateway.select("auto", openAiOn, geminiOn));
        assertSame(geminiOn, AiGateway.select("GEMINI", openAiOn, geminiOn));
        assertSame(openAiOn, AiGateway.select("openai", openAiOn, geminiOn));
        assertTrue(geminiOn.isConfigured());
    }

    @Test
    void stripsMarkdownFencesAroundJson() {
        assertEquals("{\"a\":1}", AiReplyService.stripCodeFence("```json\n{\"a\":1}\n```"));
        assertEquals("{\"a\":1}", AiReplyService.stripCodeFence("  {\"a\":1} "));
    }
}
