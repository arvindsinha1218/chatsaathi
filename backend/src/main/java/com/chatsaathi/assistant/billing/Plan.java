package com.chatsaathi.assistant.billing;

/** The single subscription plan. Price in paise, excluding GST, Meta messaging charges and overages. */
public enum Plan {
    STANDARD("Standard", 9_900, 3, 1, 1_000, true);

    public final String displayName;
    public final long monthlyPricePaise;
    public final int maxUsers;
    public final int maxWhatsappNumbers;
    public final long aiRepliesPerMonth;
    public final boolean pdfKnowledgeBase;

    Plan(String displayName, long monthlyPricePaise, int maxUsers, int maxWhatsappNumbers,
         long aiRepliesPerMonth, boolean pdfKnowledgeBase) {
        this.displayName = displayName;
        this.monthlyPricePaise = monthlyPricePaise;
        this.maxUsers = maxUsers;
        this.maxWhatsappNumbers = maxWhatsappNumbers;
        this.aiRepliesPerMonth = aiRepliesPerMonth;
        this.pdfKnowledgeBase = pdfKnowledgeBase;
    }
}
