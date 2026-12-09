package com.chatsaathi.assistant.conversation;

import com.chatsaathi.assistant.ai.AiResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MessageRulesTest {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void extractsTextFromWebhookMessageTypes() throws Exception {
        assertEquals("Hello", InboundMessageService.extractText(mapper.readTree("{\"text\":{\"body\":\"Hello\"}}"), "text"));
        assertEquals("Yes", InboundMessageService.extractText(mapper.readTree("{\"interactive\":{\"button_reply\":{\"title\":\"Yes\"}}}"), "interactive"));
        assertEquals("[image] brochure", InboundMessageService.extractText(mapper.readTree("{\"image\":{\"caption\":\"brochure\"}}"), "image"));
        assertEquals("[audio]", InboundMessageService.extractText(mapper.readTree("{}"), "audio"));
    }

    @Test
    void lowConfidenceOrHandoverGoesToHuman() {
        AiResult confident = new AiResult("Fees start at Rs 500.", "PRICING_ENQUIRY", 0.9, false, "en", false, null, null, null, null, 100, 3);
        assertFalse(confident.needsHuman(0.6));
        assertTrue(new AiResult("Maybe Rs 400?", "PRICING_ENQUIRY", 0.4, false, "en", false, null, null, null, null, 100, 0).needsHuman(0.6));
        assertTrue(new AiResult("Sure", "HUMAN_REQUEST", 0.95, false, "en", false, null, null, null, null, 100, 0).needsHuman(0.6));
        assertTrue(new AiResult("", "GREETING", 0.95, false, "en", false, null, null, null, null, 100, 0).needsHuman(0.6));
        assertTrue(new AiResult("ok", "OTHER", 0.95, true, "en", false, null, null, null, null, 100, 0).needsHuman(0.6));
    }

    @Test
    void serviceWindowIs24Hours() {
        Conversation c = new Conversation();
        Instant now = Instant.now();
        assertFalse(c.serviceWindowOpen(now));
        c.lastInboundAt = now.minus(Duration.ofHours(23));
        assertTrue(c.serviceWindowOpen(now));
        c.lastInboundAt = now.minus(Duration.ofHours(25));
        assertFalse(c.serviceWindowOpen(now));
    }

    @Test
    void aiStaysQuietWhenHumanOwnsConversation() {
        Conversation c = new Conversation();
        assertTrue(c.aiShouldReply());
        c.status = Conversation.HUMAN_HANDOVER;
        assertFalse(c.aiShouldReply());
    }
}
