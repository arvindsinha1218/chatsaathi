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
    private final AppProperties.Whatsapp cfg;

    public WhatsAppClient(AppProperties properties, CryptoService crypto) {
        this.crypto = crypto;
        this.cfg = properties.whatsapp();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(15_000);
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

    // ---------- Embedded Signup ----------

    /**
     * Exchanges the one-time code from the Embedded Signup popup for the business's access token
     * (a business integration system user token). Uses the app secret, so it only ever runs server-side.
     */
    public String exchangeCodeForToken(String code) throws WhatsAppSendException {
        JsonNode resp = call(() -> rest.get()
                .uri(b -> b.path("/oauth/access_token")
                        .queryParam("client_id", cfg.appId())
                        .queryParam("client_secret", cfg.appSecret())
                        .queryParam("code", code)
                        .build())
                .retrieve()
                .body(JsonNode.class));
        String token = resp == null ? "" : resp.path("access_token").asText("");
        if (token.isEmpty()) throw new WhatsAppSendException("Meta returned no access token", false);
        return token;
    }

    /** Subscribes this app to the business's WhatsApp account so its messages reach our webhook. */
    public void subscribeApp(String wabaId, String plainAccessToken) throws WhatsAppSendException {
        call(() -> rest.post()
                .uri("/{wabaId}/subscribed_apps", wabaId)
                .header("Authorization", "Bearer " + plainAccessToken)
                .retrieve()
                .body(JsonNode.class));
    }

    /** Registers the phone number for the Cloud API, setting its two-step verification PIN. */
    public void registerPhoneNumber(String phoneNumberId, String plainAccessToken, String pin) throws WhatsAppSendException {
        call(() -> rest.post()
                .uri("/{phoneNumberId}/register", phoneNumberId)
                .header("Authorization", "Bearer " + plainAccessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("messaging_product", "whatsapp", "pin", pin))
                .retrieve()
                .body(JsonNode.class));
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
