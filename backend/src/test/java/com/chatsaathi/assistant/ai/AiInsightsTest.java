package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.tenant.AiSettings;
import com.chatsaathi.assistant.tenant.Tenant;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Language, hot-lead and memory fields the AI Bot returns alongside each reply. */
class AiInsightsTest {

    private static AiReplyService service() {
        AppProperties props = new AppProperties(null, null, null, null, new AppProperties.Ai("auto"),
                new AppProperties.OpenAi("k", "https://api.openai.com/v1", "gpt-4o-mini", "text-embedding-3-small", 1536, 5, 500),
                null, null, null, null, null, null, null);
        return new AiReplyService(null, null, null, null, null, new ObjectMapper(), props);
    }

    private static AiResult parse(String json) {
        return service().parse(new AiProvider.ChatResult(json, 42), 2);
    }

    @Test
    void readsLanguageTemperatureAndSummary() {
        AiResult r = parse("""
                {"reply":"Haan ji, kal 11 baje slot khali hai.","intent":"APPOINTMENT_REQUEST","confidence":0.9,
                 "handover_required":false,"language":"hi",
                 "lead":{"is_lead":true,"name":"Ravi","enquiry":"Wants a demo class tomorrow","temperature":"hot"},
                 "summary":"Ravi wants a demo class tomorrow morning for his son in class 8."}
                """);
        assertEquals("hi", r.language());
        assertTrue(r.isLead());
        assertEquals("HOT", r.leadTemperature());
        assertEquals("Ravi wants a demo class tomorrow morning for his son in class 8.", r.summary());
    }

    @Test
    void leadWithoutUsableTemperatureIsWarmAndNonLeadHasNone() {
        assertEquals("WARM", parse("{\"reply\":\"x\",\"lead\":{\"is_lead\":true,\"temperature\":\"boiling\"}}").leadTemperature());
        assertEquals("WARM", parse("{\"reply\":\"x\",\"lead\":{\"is_lead\":true}}").leadTemperature());
        AiResult notLead = parse("{\"reply\":\"x\",\"lead\":{\"is_lead\":false,\"temperature\":\"HOT\"},\"summary\":null}");
        assertFalse(notLead.isLead());
        assertNull(notLead.leadTemperature());
        assertNull(notLead.summary());
    }

    @Test
    void capsVeryLongSummaries() {
        String longText = "a".repeat(5000);
        assertEquals(1000, parse("{\"reply\":\"x\",\"summary\":\"" + longText + "\"}").summary().length());
    }

    @Test
    void promptCarriesMemoryOnlyWhenThereIsSome() {
        Tenant t = new Tenant();
        t.name = "Sharma Tutors";
        String withMemory = PromptBuilder.systemPrompt(t, new AiSettings(), List.of(), "Customer wants weekend batches.");
        assertTrue(withMemory.contains("What you remember about this customer"));
        assertTrue(withMemory.contains("Customer wants weekend batches."));
        assertTrue(withMemory.contains("\"temperature\""));
        assertTrue(withMemory.contains("\"summary\""));
        assertFalse(PromptBuilder.systemPrompt(t, new AiSettings(), List.of(), null).contains("What you remember"));
    }
}
