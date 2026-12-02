package com.chatsaathi.assistant.whatsapp.webhook;

import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.Hashing;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Validates Meta's X-Hub-Signature-256 header: "sha256=" + hex(HMAC-SHA256(appSecret, rawBody)). */
@Component
public class WebhookSignatureVerifier {
    private final String appSecret;

    @Autowired
    public WebhookSignatureVerifier(AppProperties properties) {
        this(properties.whatsapp().appSecret());
    }

    public WebhookSignatureVerifier(String appSecret) {
        this.appSecret = appSecret;
    }

    public boolean isConfigured() {
        return appSecret != null && !appSecret.isBlank();
    }

    public boolean isValid(byte[] rawBody, String signatureHeader) {
        if (!isConfigured() || signatureHeader == null || !signatureHeader.startsWith("sha256=")) return false;
        byte[] expected = Hashing.hmacSha256(appSecret.getBytes(StandardCharsets.UTF_8), rawBody);
        byte[] provided;
        try {
            provided = HexFormat.of().parseHex(signatureHeader.substring(7).trim());
        } catch (IllegalArgumentException e) {
            return false;
        }
        return MessageDigest.isEqual(expected, provided);
    }
}
