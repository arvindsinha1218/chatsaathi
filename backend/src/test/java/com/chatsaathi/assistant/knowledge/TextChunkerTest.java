package com.chatsaathi.assistant.knowledge;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TextChunkerTest {

    @Test
    void keepsShortTextInOneChunk() {
        assertEquals(List.of("Fees: Rs 500.\n\nTimings: 9 to 5."), TextChunker.chunk("Fees: Rs 500.\n\nTimings: 9 to 5.", 1200, 200));
    }

    @Test
    void emptyTextYieldsNoChunks() {
        assertTrue(TextChunker.chunk("  \n\n ", 1200, 200).isEmpty());
        assertTrue(TextChunker.chunk(null, 1200, 200).isEmpty());
    }

    @Test
    void splitsLongTextWithinLimit() {
        String para = "Java full stack course covers Spring Boot and React. ".repeat(10).trim();
        String text = String.join("\n\n", List.of(para, para, para, para, para));
        List<String> chunks = TextChunker.chunk(text, 1200, 200);
        assertTrue(chunks.size() > 1);
        chunks.forEach(c -> assertTrue(c.length() <= 1200 + 200, "chunk too long: " + c.length()));
    }

    @Test
    void hardSplitsOversizedParagraph() {
        String huge = "x".repeat(3000);
        List<String> chunks = TextChunker.chunk(huge, 1000, 100);
        assertTrue(chunks.size() >= 3);
        chunks.forEach(c -> assertTrue(c.length() <= 1000));
    }
}
