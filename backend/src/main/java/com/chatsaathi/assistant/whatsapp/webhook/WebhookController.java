package com.chatsaathi.assistant.whatsapp.webhook;

import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.Hashing;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;

/**
 * Meta WhatsApp Cloud API webhook. Verifies the signature, stores the raw event idempotently,
 * acknowledges immediately, and processes asynchronously.
 */
@RestController
@RequestMapping("/webhooks/whatsapp")
public class WebhookController {
    private static final Logger log = LoggerFactory.getLogger(WebhookController.class);

    private final WebhookSignatureVerifier verifier;
    private final WebhookEventRepository events;
    private final WebhookProcessor processor;
    private final String verifyToken;

    public WebhookController(WebhookSignatureVerifier verifier, WebhookEventRepository events,
                             WebhookProcessor processor, AppProperties properties) {
        this.verifier = verifier;
        this.events = events;
        this.processor = processor;
        this.verifyToken = properties.whatsapp().verifyToken();
    }

    /** Subscription handshake performed by Meta when the webhook URL is configured. */
    @GetMapping(produces = MediaType.TEXT_PLAIN_VALUE)
    public ResponseEntity<String> verify(@RequestParam(name = "hub.mode", required = false) String mode,
                                         @RequestParam(name = "hub.verify_token", required = false) String token,
                                         @RequestParam(name = "hub.challenge", required = false) String challenge) {
        if ("subscribe".equals(mode) && verifyToken != null && !verifyToken.isBlank()
                && Hashing.constantTimeEquals(verifyToken, token) && challenge != null) {
            return ResponseEntity.ok(challenge);
        }
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Forbidden");
    }

    @PostMapping
    public ResponseEntity<String> receive(@RequestHeader(name = "X-Hub-Signature-256", required = false) String signature,
                                          @RequestBody byte[] body) {
        if (!verifier.isConfigured()) {
            log.warn("Rejected webhook: WHATSAPP_APP_SECRET is not configured");
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body("Not configured");
        }
        if (!verifier.isValid(body, signature)) {
            log.warn("Rejected webhook with invalid signature");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid signature");
        }

        String key = Hashing.sha256Hex(body);
        if (!events.existsByEventKey(key)) {
            WebhookEvent event = new WebhookEvent();
            event.eventKey = key;
            event.payload = new String(body, StandardCharsets.UTF_8);
            try {
                events.save(event);
                processor.processAsync(event.id);
            } catch (DataIntegrityViolationException duplicate) {
                log.debug("Duplicate webhook delivery ignored");
            }
        }
        return ResponseEntity.ok("EVENT_RECEIVED");
    }
}
