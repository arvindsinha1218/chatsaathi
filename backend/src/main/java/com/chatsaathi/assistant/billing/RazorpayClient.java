package com.chatsaathi.assistant.billing;

import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.Hashing;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;

/** Razorpay Orders API and signature checks (https://razorpay.com/docs/payments/server-integration/java/). */
@Component
public class RazorpayClient {
    private static final Logger log = LoggerFactory.getLogger(RazorpayClient.class);

    private final AppProperties.Razorpay cfg;
    private final RestClient rest;

    public RazorpayClient(AppProperties properties) {
        this.cfg = properties.razorpay() == null ? new AppProperties.Razorpay(null, null, null, null) : properties.razorpay();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(15_000);
        String base = cfg.baseUrl() == null || cfg.baseUrl().isBlank() ? "https://api.razorpay.com/v1" : cfg.baseUrl();
        this.rest = RestClient.builder().baseUrl(base).requestFactory(factory).build();
    }

    public boolean isConfigured() {
        return cfg.configured();
    }

    public boolean webhookConfigured() {
        return cfg.webhookSecret() != null && !cfg.webhookSecret().isBlank();
    }

    public String keyId() {
        return cfg.keyId();
    }

    /** Creates an order and returns its id (order_...). */
    public String createOrder(long amountPaise, String currency, String receipt, Map<String, String> notes) throws PaymentProviderException {
        try {
            JsonNode resp = rest.post()
                    .uri("/orders")
                    .header("Authorization", basicAuth())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("amount", amountPaise, "currency", currency, "receipt", receipt, "notes", notes))
                    .retrieve()
                    .body(JsonNode.class);
            String id = resp == null ? "" : resp.path("id").asText("");
            if (id.isEmpty()) throw new PaymentProviderException("Razorpay returned no order id");
            return id;
        } catch (RestClientException e) {
            log.warn("Razorpay order creation failed: {}", e.getMessage());
            throw new PaymentProviderException("Razorpay order creation failed");
        }
    }

    /** A payment as Razorpay reports it. status: created, authorized, captured, refunded or failed. */
    public record PaymentInfo(String id, String orderId, long amountPaise, String currency, String status) {}

    /** Fetches a payment, so the server relies on Razorpay's record and not only on what the browser sent. */
    public PaymentInfo fetchPayment(String paymentId) throws PaymentProviderException {
        try {
            JsonNode p = rest.get().uri("/payments/{id}", paymentId)
                    .header("Authorization", basicAuth())
                    .retrieve()
                    .body(JsonNode.class);
            if (p == null) throw new PaymentProviderException("Razorpay returned no payment");
            return toInfo(p);
        } catch (RestClientException e) {
            log.warn("Razorpay payment fetch failed: {}", e.getMessage());
            throw new PaymentProviderException("Razorpay payment fetch failed");
        }
    }

    /** Captures an authorized payment (only needed when auto-capture is off in the Razorpay dashboard). */
    public PaymentInfo capture(String paymentId, long amountPaise, String currency) throws PaymentProviderException {
        try {
            JsonNode p = rest.post().uri("/payments/{id}/capture", paymentId)
                    .header("Authorization", basicAuth())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("amount", amountPaise, "currency", currency))
                    .retrieve()
                    .body(JsonNode.class);
            if (p == null) throw new PaymentProviderException("Razorpay returned no payment");
            return toInfo(p);
        } catch (RestClientException e) {
            log.warn("Razorpay capture failed: {}", e.getMessage());
            throw new PaymentProviderException("Razorpay capture failed");
        }
    }

    static PaymentInfo toInfo(JsonNode p) {
        return new PaymentInfo(p.path("id").asText(""), p.path("order_id").asText(""), p.path("amount").asLong(-1),
                p.path("currency").asText(""), p.path("status").asText(""));
    }

    private String basicAuth() {
        return "Basic " + Base64.getEncoder().encodeToString((cfg.keyId() + ":" + cfg.keySecret()).getBytes(StandardCharsets.UTF_8));
    }

    /** Checkout handler signature: HMAC-SHA256(order_id + "|" + payment_id) with the key secret. */
    public boolean isValidPaymentSignature(String orderId, String paymentId, String signature) {
        if (!isConfigured() || orderId == null || paymentId == null) return false;
        return Hashing.constantTimeEquals(hmacHex(cfg.keySecret(), orderId + "|" + paymentId), signature);
    }

    /** Webhook signature (X-Razorpay-Signature): HMAC-SHA256 of the raw body with the webhook secret. */
    public boolean isValidWebhookSignature(byte[] body, String signature) {
        if (!webhookConfigured() || body == null) return false;
        String expected = HexFormat.of().formatHex(Hashing.hmacSha256(cfg.webhookSecret().getBytes(StandardCharsets.UTF_8), body));
        return Hashing.constantTimeEquals(expected, signature);
    }

    private static String hmacHex(String secret, String data) {
        return HexFormat.of().formatHex(Hashing.hmacSha256(secret.getBytes(StandardCharsets.UTF_8), data.getBytes(StandardCharsets.UTF_8)));
    }

    public static class PaymentProviderException extends Exception {
        public PaymentProviderException(String message) {
            super(message);
        }
    }
}
