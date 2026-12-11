package com.chatsaathi.assistant.whatsapp;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AppProperties;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.CryptoService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Quick connect with OTP: a business connects its number with only the number and a code from WhatsApp,
 * no Facebook login. ChatSaathi adds the number to its own WhatsApp Business account (platform WABA), asks
 * WhatsApp to send a code by SMS or voice call, checks it, and registers the number for the Cloud API.
 * <p>
 * Trade-off (shown to users): the number then belongs to ChatSaathi's WhatsApp account, Meta reviews the
 * business name, and the number cannot stay on the WhatsApp app at the same time.
 */
@Service
public class QuickConnectService {
    static final Duration ATTEMPT_TTL = Duration.ofMinutes(30);
    static final Duration RESEND_AFTER = Duration.ofSeconds(60);
    static final int MAX_FAILED_CODES = 5;
    static final int MAX_CODE_SENDS = 5;
    static final int MAX_ATTEMPTS_PER_HOUR = 5;
    private static final SecureRandom RANDOM = new SecureRandom();

    public record Started(UUID requestId, String phone, String method, long resendAfterSeconds) {}

    public record Connected(WhatsAppAccount account, String registrationPin, List<String> warnings) {}

    private final QuickConnectRepository attempts;
    private final WhatsAppAccountRepository accounts;
    private final WhatsAppClient client;
    private final WhatsAppOnboardingService onboarding;
    private final CryptoService crypto;
    private final AuditService audit;
    private final AppProperties.Whatsapp cfg;

    public QuickConnectService(QuickConnectRepository attempts, WhatsAppAccountRepository accounts, WhatsAppClient client,
                               WhatsAppOnboardingService onboarding, CryptoService crypto, AuditService audit, AppProperties properties) {
        this.attempts = attempts;
        this.accounts = accounts;
        this.client = client;
        this.onboarding = onboarding;
        this.crypto = crypto;
        this.audit = audit;
        this.cfg = properties.whatsapp();
    }

    public boolean available() {
        return cfg.quickConnectConfigured();
    }

    /** Step 1: add the number (or reuse it if it is already in the platform account) and send a code. */
    public Started start(UUID tenantId, UUID userId, String businessName, String countryCode, String phoneNumber, String method) {
        requireAvailable();
        String cc = digits(countryCode);
        String number = digits(phoneNumber).replaceFirst("^0+", "");
        if (cc.isEmpty() || cc.length() > 3) throw ApiException.badRequest("Enter a country code such as 91");
        if (number.length() < 6 || number.length() > 14) throw ApiException.badRequest("Enter the phone number without the country code, for example 9876543210");
        String name = businessName == null ? "" : businessName.trim().replaceAll("\\s+", " ");
        if (name.length() < 3) throw ApiException.badRequest("Enter your business name as customers should see it on WhatsApp");
        String codeMethod = normaliseMethod(method);
        if (attempts.countByTenantIdAndCreatedAtAfter(tenantId, Instant.now().minus(Duration.ofHours(1))) >= MAX_ATTEMPTS_PER_HOUR) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many tries. Please wait an hour before trying another number.");
        }

        String phoneNumberId;
        try {
            phoneNumberId = findPlatformNumber(cc + number);
            if (phoneNumberId == null) phoneNumberId = client.addPlatformNumber(cc, number, name);
        } catch (WhatsAppSendException e) {
            throw ApiException.badRequest("WhatsApp could not add this number: " + WhatsAppClient.metaErrorMessage(e));
        }
        WhatsAppAccount existing = onboarding.claimNumber(tenantId, phoneNumberId); // plan limit + not another business's
        if (WhatsAppAccount.ACTIVE.equals(existing.status)) {
            throw ApiException.badRequest("This number is already connected to ChatSaathi.");
        }
        sendCode(phoneNumberId, codeMethod);

        QuickConnect qc = new QuickConnect();
        qc.tenantId = tenantId;
        qc.userId = userId;
        qc.phoneNumberId = phoneNumberId;
        qc.phoneDisplay = "+" + cc + " " + number;
        qc.verifiedName = name.length() > 100 ? name.substring(0, 100) : name;
        qc.expiresAt = Instant.now().plus(ATTEMPT_TTL);
        attempts.save(qc);
        audit.log(tenantId, userId, "WHATSAPP_QUICK_CONNECT_CODE_SENT", "phone_number_id=" + phoneNumberId + " method=" + codeMethod);
        return new Started(qc.id, qc.phoneDisplay, codeMethod, RESEND_AFTER.toSeconds());
    }

    /** Sends a new code, at most once a minute and five times per attempt. */
    public Started resend(UUID tenantId, UUID requestId, String method) {
        requireAvailable();
        QuickConnect qc = openAttempt(tenantId, requestId);
        Duration since = Duration.between(qc.lastCodeSentAt, Instant.now());
        if (since.compareTo(RESEND_AFTER) < 0) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Please wait " + (RESEND_AFTER.minus(since).toSeconds() + 1) + " seconds before asking for a new code.");
        }
        if (qc.codeSends >= MAX_CODE_SENDS) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many codes sent. Start again with Quick connect in a while.");
        }
        String codeMethod = normaliseMethod(method);
        sendCode(qc.phoneNumberId, codeMethod);
        qc.codeSends++;
        qc.lastCodeSentAt = Instant.now();
        attempts.save(qc);
        return new Started(qc.id, qc.phoneDisplay, codeMethod, RESEND_AFTER.toSeconds());
    }

    /** Step 2: check the code, register the number for the Cloud API and connect it to this business. */
    public Connected verify(UUID tenantId, UUID userId, UUID requestId, String code) {
        requireAvailable();
        QuickConnect qc = openAttempt(tenantId, requestId);
        String clean = digits(code);
        if (clean.length() != 6) throw ApiException.badRequest("Enter the 6-digit code WhatsApp sent you");
        if (qc.failedAttempts >= MAX_FAILED_CODES) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Too many wrong codes. Ask for a new code or start again.");
        }
        try {
            client.verifyCode(qc.phoneNumberId, clean);
        } catch (WhatsAppSendException e) {
            qc.failedAttempts++;
            attempts.save(qc);
            if (e.isRetryable()) throw new ApiException(HttpStatus.BAD_GATEWAY, "Could not reach WhatsApp. Please try again.");
            throw ApiException.badRequest("That code was not accepted: " + WhatsAppClient.metaErrorMessage(e));
        }

        WhatsAppAccount account = onboarding.claimNumber(tenantId, qc.phoneNumberId);
        List<String> warnings = new ArrayList<>();
        String pin = String.format("%06d", RANDOM.nextInt(1_000_000));
        try {
            client.registerPhoneNumber(qc.phoneNumberId, cfg.platformAccessToken(), pin);
        } catch (WhatsAppSendException e) {
            pin = null;
            warnings.add("Your number is verified, but WhatsApp has not finished registering it for messaging ("
                    + WhatsAppClient.metaErrorMessage(e) + "). Replies may not send until this is fixed; contact support.");
        }
        try {
            client.subscribeApp(cfg.platformWabaId(), cfg.platformAccessToken());
        } catch (WhatsAppSendException e) {
            warnings.add("Connected, but ChatSaathi could not subscribe to WhatsApp messages yet; contact support.");
        }
        String display = qc.phoneDisplay;
        try {
            String fromMeta = client.fetchDisplayPhoneNumber(qc.phoneNumberId, cfg.platformAccessToken());
            if (fromMeta != null && !fromMeta.isBlank()) display = fromMeta;
        } catch (WhatsAppSendException ignored) {
            // keep the number as typed
        }

        account.wabaId = cfg.platformWabaId();
        account.displayPhoneNumber = display;
        account.accessTokenEncrypted = crypto.encrypt(cfg.platformAccessToken());
        account.registrationPinEncrypted = pin == null ? null : crypto.encrypt(pin);
        account.onboardingMethod = WhatsAppAccount.QUICK_CONNECT;
        account.status = WhatsAppAccount.ACTIVE;
        accounts.save(account);
        qc.status = QuickConnect.VERIFIED;
        attempts.save(qc);
        audit.log(tenantId, userId, "WHATSAPP_CONNECTED", "method=QUICK_CONNECT phone_number_id=" + qc.phoneNumberId
                + (pin == null ? " registration=failed" : ""));
        onboarding.afterConnected(tenantId);
        return new Connected(account, pin, warnings);
    }

    private QuickConnect openAttempt(UUID tenantId, UUID requestId) {
        QuickConnect qc = attempts.findByIdAndTenantId(requestId, tenantId)
                .orElseThrow(() -> ApiException.notFound("Quick connect request"));
        if (!QuickConnect.CODE_SENT.equals(qc.status)) throw ApiException.badRequest("This number is already verified.");
        if (qc.expiresAt.isBefore(Instant.now())) throw ApiException.badRequest("This request expired. Start Quick connect again.");
        return qc;
    }

    private void sendCode(String phoneNumberId, String method) {
        try {
            client.requestVerificationCode(phoneNumberId, method, "en_US");
        } catch (WhatsAppSendException e) {
            throw ApiException.badRequest("WhatsApp could not send the code: " + WhatsAppClient.metaErrorMessage(e));
        }
    }

    private String findPlatformNumber(String fullDigits) throws WhatsAppSendException {
        for (WhatsAppClient.PlatformNumber n : client.listPlatformNumbers()) {
            if (digits(n.displayPhoneNumber()).equals(fullDigits)) return n.id();
        }
        return null;
    }

    private void requireAvailable() {
        if (!available()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Quick connect is not set up yet. Use Connect with Facebook, or ask our team.");
        }
    }

    private static String normaliseMethod(String method) {
        String m = method == null ? "SMS" : method.trim().toUpperCase(Locale.ROOT);
        if (!m.equals("SMS") && !m.equals("VOICE")) throw ApiException.badRequest("Choose SMS or a voice call");
        return m;
    }

    static String digits(String s) {
        return s == null ? "" : s.replaceAll("\\D", "");
    }
}
