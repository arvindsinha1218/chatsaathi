package com.chatsaathi.assistant.ai;

public record AiResult(
        String reply,
        String intent,
        double confidence,
        boolean handoverRequired,
        String language,
        boolean isLead,
        String leadName,
        String leadEnquiry,
        int tokensUsed,
        int knowledgeChunksUsed) {

    /** Rules applied on top of the model's own judgement before anything is sent to a customer. */
    public boolean needsHuman(double confidenceThreshold) {
        return handoverRequired
                || reply == null || reply.isBlank()
                || confidence < confidenceThreshold
                || "HUMAN_REQUEST".equals(intent)
                || "COMPLAINT".equals(intent);
    }

    public static AiResult handover(int tokens) {
        return new AiResult(null, "UNKNOWN", 0, true, null, false, null, null, tokens, 0);
    }
}
