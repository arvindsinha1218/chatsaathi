package com.chatsaathi.assistant.whatsapp;

import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.CryptoService;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Thin client for the Meta WhatsApp Cloud API (Graph API). */
@Component
public class WhatsAppClient {
    private final RestClient rest;
    private final CryptoService crypto;

    public WhatsAppClient(AppProperties properties, CryptoService crypto) {
        this.crypto = crypto;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(15_000);
        AppProperties.Whatsapp cfg = properties.whatsapp();
        this.rest = RestClient.builder()
                .baseUrl(cfg.graphBaseUrl() + "/" + cfg.graphApiVersion())
                .requestFactory(factory)
                .build();
    }

    /** Sends a free-form text message (only allowed inside the 24-hour customer service window). */
    public String sendText(WhatsAppAccount account, String to, String body) throws WhatsAppSendException {
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "recipient_type", "individual",
                "to", to,
                "type", "text",
                "text", Map.of("preview_url", false, "body", body));
        JsonNode resp = call(() -> rest.post()
                .uri("/{phoneNumberId}/messages", account.phoneNumberId)
                .header("Authorization", "Bearer " + crypto.decrypt(account.accessTokenEncrypted))
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .body(JsonNode.class));
        String id = resp == null ? "" : resp.path("messages").path(0).path("id").asText("");
        if (id.isEmpty()) throw new WhatsAppSendException("Cloud API returned no message id", false);
        return id;
    }

    /** Verifies the token can read the phone number and returns its display number. */
    public String fetchDisplayPhoneNumber(String phoneNumberId, String plainAccessToken) throws WhatsAppSendException {
        JsonNode resp = call(() -> rest.get()
                .uri("/{id}?fields=display_phone_number,verified_name", phoneNumberId)
                .header("Authorization", "Bearer " + plainAccessToken)
                .retrieve()
                .body(JsonNode.class));
        return resp == null ? null : resp.path("display_phone_number").asText(null);
    }

    public List<Map<String, Object>> listTemplates(WhatsAppAccount account) throws WhatsAppSendException {
        JsonNode resp = call(() -> rest.get()
                .uri("/{wabaId}/message_templates?fields=name,language,status,category&limit=100", account.wabaId)
                .header("Authorization", "Bearer " + crypto.decrypt(account.accessTokenEncrypted))
                .retrieve()
                .body(JsonNode.class));
        List<Map<String, Object>> out = new ArrayList<>();
        if (resp != null) {
            for (JsonNode t : resp.path("data")) {
                out.add(Map.of(
                        "name", t.path("name").asText(""),
                        "language", t.path("language").asText(""),
                        "status", t.path("status").asText(""),
                        "category", t.path("category").asText("")));
            }
        }
        return out;
    }

    private interface Call {
        JsonNode run();
    }

    private JsonNode call(Call call) throws WhatsAppSendException {
        try {
            return call.run();
        } catch (RestClientResponseException e) {
            int code = e.getStatusCode().value();
            boolean retryable = code == 429 || e.getStatusCode().is5xxServerError();
            throw new WhatsAppSendException("Cloud API " + code + ": " + truncate(e.getResponseBodyAsString()), retryable);
        } catch (ResourceAccessException e) {
            throw new WhatsAppSendException("Network error contacting Cloud API: " + e.getMessage(), true);
        }
    }

    private static String truncate(String s) {
        if (s == null) return "";
        return s.length() > 500 ? s.substring(0, 500) : s;
    }
}
