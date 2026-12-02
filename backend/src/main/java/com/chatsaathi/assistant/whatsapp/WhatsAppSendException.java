package com.chatsaathi.assistant.whatsapp;

public class WhatsAppSendException extends Exception {
    private final boolean retryable;

    public WhatsAppSendException(String message, boolean retryable) {
        super(message);
        this.retryable = retryable;
    }

    public boolean isRetryable() {
        return retryable;
    }
}
