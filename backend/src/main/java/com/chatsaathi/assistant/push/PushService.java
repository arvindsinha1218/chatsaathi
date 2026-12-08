package com.chatsaathi.assistant.push;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.TenantContext;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.auth.oauth2.ServiceAccountCredentials;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Push notifications to the mobile app through Firebase Cloud Messaging (HTTP v1 API).
 * Devices are stored per user; every active user of a business receives that business's notifications.
 */
@Service
public class PushService {
    private static final Logger log = LoggerFactory.getLogger(PushService.class);
    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9_:\\-]{20,1024}$");
    private static final String SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
    static final String CHANNEL = "default";     // created by the app (MainApplication.kt)
    static final String ICON = "ic_notification"; // drawable in the app
    static final String COLOR = "#0e7c5d";

    public record Notification(String title, String body, Map<String, String> data, String collapseKey) {}

    private final JdbcTemplate jdbc;
    private final AppProperties.Push cfg;
    private final RestClient rest;
    private final GoogleCredentials credentials; // null when push is not configured
    private final String projectId;

    public PushService(JdbcTemplate jdbc, AppProperties properties, ObjectMapper json) {
        this.jdbc = jdbc;
        this.cfg = properties.push();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5_000);
        factory.setReadTimeout(15_000);
        this.rest = RestClient.builder().baseUrl("https://fcm.googleapis.com/v1").requestFactory(factory).build();

        GoogleCredentials creds = null;
        String project = null;
        if (cfg != null && cfg.enabled() && cfg.fcmCredentials() != null && !cfg.fcmCredentials().isBlank()) {
            try (InputStream in = credentialStream(cfg.fcmCredentials().strip())) {
                byte[] raw = in.readAllBytes();
                project = json.readTree(raw).path("project_id").asText(null);
                creds = ServiceAccountCredentials.fromStream(new ByteArrayInputStream(raw)).createScoped(List.of(SCOPE));
            } catch (Exception e) {
                log.error("FCM_CREDENTIALS could not be read; push notifications are off: {}", e.getMessage());
                creds = null;
            }
        }
        this.credentials = project == null ? null : creds;
        this.projectId = project;
        log.info("Push notifications: {}", this.credentials != null ? "Firebase project " + project : "not configured");
    }

    /** Accepts a file path, the service-account JSON itself, or base64 of the JSON. */
    static InputStream credentialStream(String value) throws IOException {
        if (value.startsWith("{")) return new ByteArrayInputStream(value.getBytes(StandardCharsets.UTF_8));
        Path p = Path.of(value);
        if (Files.isRegularFile(p)) return Files.newInputStream(p);
        return new ByteArrayInputStream(Base64.getDecoder().decode(value));
    }

    public boolean configured() {
        return credentials != null;
    }

    public static boolean isValidToken(String token) {
        return token != null && TOKEN.matcher(token.trim()).matches();
    }

    /**
     * Registers (or moves) a device token to this user. Runs in system context because the same phone may
     * previously have been registered by a user of another business, whose row this business cannot see.
     */
    public void register(UUID tenantId, UUID userId, String token, String platform) {
        if (!isValidToken(token)) throw ApiException.badRequest("Invalid push token");
        String p = platform == null ? null : platform.trim().toLowerCase();
        TenantContext.runAs(null, () -> jdbc.update("""
                INSERT INTO push_devices (id, tenant_id, user_id, device_token, platform, enabled, created_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, TRUE, now(), now())
                ON CONFLICT (device_token) DO UPDATE
                   SET tenant_id = EXCLUDED.tenant_id, user_id = EXCLUDED.user_id, platform = EXCLUDED.platform,
                       enabled = TRUE, last_seen_at = now()
                """, UUID.randomUUID(), tenantId, userId, token.trim(), p));
    }

    public void unregister(UUID userId, String token) {
        if (token == null) return;
        jdbc.update("DELETE FROM push_devices WHERE user_id = ? AND device_token = ?", userId, token.trim());
    }

    /** Sends to every enabled device of the business's active users. Never throws; failures are logged. */
    @Async
    public void notifyTenant(UUID tenantId, Notification n) {
        if (credentials == null) return;
        try {
            List<String> tokens = TenantContext.callAs(null, () -> jdbc.queryForList("""
                    SELECT d.device_token FROM push_devices d
                    JOIN users u ON u.id = d.user_id AND u.status = 'ACTIVE'
                    JOIN tenants t ON t.id = d.tenant_id AND t.status = 'ACTIVE'
                    WHERE d.tenant_id = ? AND d.enabled
                    """, String.class, tenantId));
            if (tokens.isEmpty()) return;
            String bearer = accessToken();
            List<String> dead = new ArrayList<>();
            for (String token : tokens) {
                Result r = rest.post().uri("/projects/{p}/messages:send", projectId)
                        .header("Authorization", "Bearer " + bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of("message", message(token, n)))
                        .exchange((req, res) -> new Result(res.getStatusCode().value(), res.bodyTo(JsonNode.class)));
                if (r.status() >= 300) {
                    if (isDeadToken(r.status(), r.body())) dead.add(token);
                    else log.warn("FCM send failed with HTTP {}: {}", r.status(), r.body() == null ? "" : r.body().path("error").path("message").asText());
                }
            }
            if (!dead.isEmpty()) {
                TenantContext.runAs(null, () -> dead.forEach(t -> jdbc.update("UPDATE push_devices SET enabled = FALSE WHERE device_token = ?", t)));
                log.info("Disabled {} push token(s) that are no longer registered", dead.size());
            }
        } catch (Exception e) {
            log.warn("Push notification to tenant {} failed: {}", tenantId, e.getMessage());
        }
    }

    private record Result(int status, JsonNode body) {}

    private synchronized String accessToken() throws IOException {
        credentials.refreshIfExpired();
        return credentials.getAccessToken().getTokenValue();
    }

    /** One FCM v1 message. collapseKey groups updates for the same conversation on the phone. */
    static Map<String, Object> message(String token, Notification n) {
        Map<String, Object> androidNotification = new LinkedHashMap<>();
        androidNotification.put("channel_id", CHANNEL);
        androidNotification.put("icon", ICON);
        androidNotification.put("color", COLOR);
        androidNotification.put("sound", "default");
        Map<String, Object> android = new LinkedHashMap<>();
        android.put("priority", "HIGH");
        Map<String, Object> apnsHeaders = new LinkedHashMap<>();
        if (n.collapseKey() != null) {
            androidNotification.put("tag", n.collapseKey());
            android.put("collapse_key", n.collapseKey());
            apnsHeaders.put("apns-collapse-id", n.collapseKey());
        }
        android.put("notification", androidNotification);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("token", token);
        m.put("notification", Map.of("title", truncate(n.title(), 80), "body", truncate(n.body(), 180)));
        m.put("data", n.data() == null ? Map.of() : n.data()); // FCM data values must be strings
        m.put("android", android);
        m.put("apns", Map.of("headers", apnsHeaders, "payload", Map.of("aps", Map.of("sound", "default"))));
        return m;
    }

    /** FCM says the token is gone (app uninstalled, token expired) or was never valid: stop sending to it. */
    static boolean isDeadToken(int status, JsonNode body) {
        if (status == 404) return true;
        if (body == null) return false;
        for (JsonNode d : body.path("error").path("details")) {
            String code = d.path("errorCode").asText("");
            if ("UNREGISTERED".equals(code)) return true;
            if ("INVALID_ARGUMENT".equals(code) && status == 400 && body.path("error").path("message").asText("").toLowerCase().contains("token")) return true;
        }
        return false;
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        String t = s.strip().replaceAll("\\s+", " ");
        return t.length() > max ? t.substring(0, max - 1) + "…" : t;
    }
}
