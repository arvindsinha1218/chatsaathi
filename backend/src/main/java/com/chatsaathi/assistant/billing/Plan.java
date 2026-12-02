package com.chatsaathi.assistant.billing;

/** Launch prices in paise, excluding GST, Meta messaging charges and overages. */
public enum Plan {
    STARTER("Starter", 99_900, 1, 1, 500, false),
    GROWTH("Growth", 249_900, 3, 1, 2_000, true),
    BUSINESS_PRO("Business Pro", 499_900, 10, 2, 5_000, true);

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
