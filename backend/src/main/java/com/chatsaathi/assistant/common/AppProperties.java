package com.chatsaathi.assistant.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "app")
public record AppProperties(
        String publicBaseUrl,
        Jwt jwt,
        Crypto crypto,
        Whatsapp whatsapp,
        Ai ai,
        OpenAi openai,
        Gemini gemini,
        Storage storage,
        Cors cors,
        Cookie cookie,
        Admin admin,
        Push push,
        Razorpay razorpay) {

    /**
     * Mobile push via Firebase Cloud Messaging. fcmCredentials: a Firebase service-account key, given as a file
     * path, the JSON itself, or base64 of the JSON. Push is off when it is empty.
     */
    public record Push(boolean enabled, String fcmCredentials) {}

    /** First platform admin, created at startup if it does not exist yet. */
    public record Admin(String email, String password) {}

    public record Jwt(String secret, long accessTtlMinutes, long refreshTtlDays) {}

    public record Crypto(String key) {}

    /**
     * appSecret is the Meta app secret: it signs webhooks and is used for the Embedded Signup code exchange.
     * appId + embeddedSignupConfigId (a Facebook Login for Business configuration) turn on self-service signup.
     * platformWabaId + platformAccessToken (ChatSaathi's own WhatsApp Business account and a system-user token for
     * it) turn on Quick connect: businesses add their number with an OTP, no Facebook login; the number then lives
     * in ChatSaathi's WhatsApp account.
     */
    public record Whatsapp(String verifyToken, String appSecret, String graphBaseUrl, String graphApiVersion,
                           String appId, String embeddedSignupConfigId,
                           String platformWabaId, String platformAccessToken) {

        public boolean embeddedSignupConfigured() {
            return notBlank(appId) && notBlank(embeddedSignupConfigId) && notBlank(appSecret);
        }

        public boolean quickConnectConfigured() {
            return notBlank(platformWabaId) && notBlank(platformAccessToken);
        }

        private static boolean notBlank(String s) {
            return s != null && !s.isBlank();
        }
    }

    public record OpenAi(String apiKey, String baseUrl, String chatModel, String embeddingModel,
                         int embeddingDimensions, int retrievalTopK, int maxOutputTokens) {}

    /** provider: openai | gemini | auto */
    public record Ai(String provider) {}

    /** thinkingBudget: tokens the model may spend reasoning; 0 disables it on Flash models, null omits the setting. */
    public record Gemini(String apiKey, String baseUrl, String chatModel, String embeddingModel,
                         int embeddingDimensions, int maxOutputTokens, Integer thinkingBudget) {}

    public record Storage(String localDir) {}

    public record Cors(List<String> allowedOrigins) {}

    public record Cookie(boolean secure) {}

    /** Razorpay online payments. Off until keyId and keySecret are set; webhookSecret verifies webhooks. */
    public record Razorpay(String keyId, String keySecret, String webhookSecret, String baseUrl) {
        public boolean configured() {
            return keyId != null && !keyId.isBlank() && keySecret != null && !keySecret.isBlank();
        }
    }
}
