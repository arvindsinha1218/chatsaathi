package com.chatsaathi.assistant;

import com.chatsaathi.assistant.common.CryptoService;
import com.chatsaathi.assistant.common.Hashing;
import com.chatsaathi.assistant.whatsapp.webhook.WebhookSignatureVerifier;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SecurityPrimitivesTest {

    @Test
    void encryptsAndDecryptsTokens() {
        CryptoService crypto = new CryptoService(Base64.getEncoder().encodeToString(new byte[32]));
        String secret = "EAAG-example-access-token";
        String a = crypto.encrypt(secret);
        String b = crypto.encrypt(secret);
        assertNotEquals(a, b, "random IV must make ciphertexts differ");
        assertFalse(a.contains(secret));
        assertEquals(secret, crypto.decrypt(a));
    }

    @Test
    void rejectsTamperedCiphertext() {
        CryptoService crypto = new CryptoService(Base64.getEncoder().encodeToString(new byte[32]));
        byte[] raw = Base64.getDecoder().decode(crypto.encrypt("token"));
        raw[raw.length - 1] ^= 1;
        assertThrows(IllegalStateException.class, () -> crypto.decrypt(Base64.getEncoder().encodeToString(raw)));
    }

    @Test
    void verifiesMetaWebhookSignature() {
        WebhookSignatureVerifier verifier = new WebhookSignatureVerifier("app-secret");
        byte[] body = "{\"object\":\"whatsapp_business_account\"}".getBytes(StandardCharsets.UTF_8);
        String good = "sha256=" + HexFormat.of().formatHex(Hashing.hmacSha256("app-secret".getBytes(StandardCharsets.UTF_8), body));

        assertTrue(verifier.isValid(body, good));
        assertFalse(verifier.isValid(body, "sha256=" + "0".repeat(64)));
        assertFalse(verifier.isValid(body, null));
        assertFalse(verifier.isValid(body, "sha256=not-hex"));
        assertFalse(verifier.isValid("{\"tampered\":true}".getBytes(StandardCharsets.UTF_8), good));
    }

    @Test
    void unconfiguredVerifierRejectsEverything() {
        WebhookSignatureVerifier verifier = new WebhookSignatureVerifier("");
        assertFalse(verifier.isConfigured());
        assertFalse(verifier.isValid(new byte[0], "sha256=abc"));
    }
}
