package com.chatsaathi.assistant.push;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class PushServiceTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    void acceptsOnlyFcmShapedTokens() {
        assertThat(PushService.isValidToken("fMEP0vJqS0aVd1x:APA91bH" + "x".repeat(140))).isTrue();
        assertThat(PushService.isValidToken("short")).isFalse();
        assertThat(PushService.isValidToken("has spaces in it which are not allowed")).isFalse();
        assertThat(PushService.isValidToken("ExponentPushToken[abcdefghijklmnop]")).isFalse();
        assertThat(PushService.isValidToken(null)).isFalse();
    }

    @Test
    @SuppressWarnings("unchecked")
    void buildsFcmMessageWithChannelIconCollapseKeyAndTruncation() {
        var n = new PushService.Notification("New message from  Priya", "word ".repeat(100),
                Map.of("type", "conversation", "conversationId", "c-1"), "c-1");
        Map<String, Object> m = PushService.message("tok", n);

        assertThat(m.get("token")).isEqualTo("tok");
        Map<String, Object> notification = (Map<String, Object>) m.get("notification");
        assertThat(notification.get("title")).isEqualTo("New message from Priya");
        assertThat((String) notification.get("body")).hasSize(180).endsWith("…");
        assertThat(m.get("data")).isEqualTo(Map.of("type", "conversation", "conversationId", "c-1"));

        Map<String, Object> android = (Map<String, Object>) m.get("android");
        assertThat(android.get("priority")).isEqualTo("HIGH");
        assertThat(android.get("collapse_key")).isEqualTo("c-1");
        Map<String, Object> an = (Map<String, Object>) android.get("notification");
        assertThat(an).containsEntry("channel_id", "default").containsEntry("icon", "ic_notification").containsEntry("tag", "c-1");

        Map<String, Object> apns = (Map<String, Object>) m.get("apns");
        assertThat((Map<String, Object>) apns.get("headers")).containsEntry("apns-collapse-id", "c-1");
    }

    @Test
    @SuppressWarnings("unchecked")
    void omitsCollapseKeyWhenAbsentAndHandlesNullBody() {
        Map<String, Object> m = PushService.message("tok", new PushService.Notification("Hi", null, null, null));
        assertThat(((Map<String, Object>) m.get("notification")).get("body")).isEqualTo("");
        assertThat(m.get("data")).isEqualTo(Map.of());
        assertThat((Map<String, Object>) m.get("android")).doesNotContainKey("collapse_key");
        assertThat((Map<String, Object>) ((Map<String, Object>) m.get("android")).get("notification")).doesNotContainKey("tag");
    }

    @Test
    void recognisesTokensFcmNoLongerAccepts() throws Exception {
        JsonNode unregistered = JSON.readTree("""
                {"error":{"code":404,"message":"Requested entity was not found.","status":"NOT_FOUND",
                  "details":[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError","errorCode":"UNREGISTERED"}]}}""");
        JsonNode badToken = JSON.readTree("""
                {"error":{"code":400,"message":"The registration token is not a valid FCM registration token","status":"INVALID_ARGUMENT",
                  "details":[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError","errorCode":"INVALID_ARGUMENT"}]}}""");
        JsonNode quota = JSON.readTree("""
                {"error":{"code":429,"message":"Quota exceeded","status":"RESOURCE_EXHAUSTED",
                  "details":[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError","errorCode":"QUOTA_EXCEEDED"}]}}""");
        assertThat(PushService.isDeadToken(404, unregistered)).isTrue();
        assertThat(PushService.isDeadToken(400, badToken)).isTrue();
        assertThat(PushService.isDeadToken(429, quota)).isFalse();
        assertThat(PushService.isDeadToken(500, null)).isFalse();
    }

    @Test
    void readsCredentialsAsJsonOrBase64() throws Exception {
        String json = "{\"type\":\"service_account\",\"project_id\":\"demo\"}";
        try (InputStream a = PushService.credentialStream(json);
             InputStream b = PushService.credentialStream(Base64.getEncoder().encodeToString(json.getBytes(StandardCharsets.UTF_8)))) {
            assertThat(new String(a.readAllBytes(), StandardCharsets.UTF_8)).isEqualTo(json);
            assertThat(new String(b.readAllBytes(), StandardCharsets.UTF_8)).isEqualTo(json);
        }
    }
}
