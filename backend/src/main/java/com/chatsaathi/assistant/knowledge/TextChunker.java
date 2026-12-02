package com.chatsaathi.assistant.knowledge;

import java.util.ArrayList;
import java.util.List;

/** Splits text into overlapping chunks on paragraph boundaries where possible. */
public final class TextChunker {
    private TextChunker() {}

    public static List<String> chunk(String text, int maxChars, int overlap) {
        List<String> chunks = new ArrayList<>();
        if (text == null) return chunks;
        String normalized = text.replace("\r\n", "\n").replaceAll("[ \\t\\x0B\\f]+", " ").trim();
        if (normalized.isEmpty()) return chunks;

        StringBuilder current = new StringBuilder();
        for (String para : normalized.split("\\n\\s*\\n")) {
            String p = para.trim();
            if (p.isEmpty()) continue;
            if (p.length() > maxChars) {
                flush(chunks, current);
                for (int start = 0; start < p.length(); start += maxChars - overlap) {
                    chunks.add(p.substring(start, Math.min(p.length(), start + maxChars)).trim());
                    if (start + maxChars >= p.length()) break;
                }
                continue;
            }
            if (current.length() + p.length() + 2 > maxChars) {
                String tail = current.length() > overlap ? current.substring(current.length() - overlap) : "";
                flush(chunks, current);
                if (!tail.isBlank()) current.append(tail.trim()).append("\n\n");
            }
            current.append(p).append("\n\n");
        }
        flush(chunks, current);
        return chunks;
    }

    private static void flush(List<String> chunks, StringBuilder current) {
        String s = current.toString().trim();
        if (!s.isEmpty()) chunks.add(s);
        current.setLength(0);
    }
}
