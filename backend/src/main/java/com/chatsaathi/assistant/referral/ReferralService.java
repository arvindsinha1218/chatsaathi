package com.chatsaathi.assistant.referral;

import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.TenantContext;
import com.chatsaathi.assistant.push.PushService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Refer-a-business programme. A business shares its code (as a sign-up link). When a business that signed up
 * with the code connects its first WhatsApp number, the referrer gets {@link #REWARD_DAYS} more days on its
 * current trial or plan, for at most {@link #MAX_REWARDS} successful referrals.
 */
@Service
public class ReferralService {
    public static final int REWARD_DAYS = 15;
    public static final int MAX_REWARDS = 5;

    public static final String SIGNED_UP = "SIGNED_UP";
    public static final String REWARDED = "REWARDED";
    public static final String LIMIT_REACHED = "LIMIT_REACHED";

    private static final Logger log = LoggerFactory.getLogger(ReferralService.class);
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I
    private static final SecureRandom RANDOM = new SecureRandom();

    public record Referrer(UUID tenantId, String businessName) {}

    public record ReferredBusiness(String businessName, String status, Instant joinedAt, Instant qualifiedAt, int rewardDays) {}

    private final JdbcTemplate jdbc;
    private final TransactionTemplate newSystemTx;
    private final AuditService audit;
    private final PushService push;

    public ReferralService(JdbcTemplate jdbc, PlatformTransactionManager txManager, AuditService audit, PushService push) {
        this.jdbc = jdbc;
        this.newSystemTx = new TransactionTemplate(txManager);
        this.newSystemTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.audit = audit;
        this.push = push;
    }

    public static String normalize(String code) {
        return code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    }

    static String generateCode() {
        StringBuilder sb = new StringBuilder(8);
        for (int i = 0; i < 8; i++) sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        return sb.toString();
    }

    /** The customer business that owns this code. Call in system context (sign-up, or the public check). */
    public Optional<Referrer> findReferrer(String code) {
        String c = normalize(code);
        if (c.isEmpty() || c.length() > 16) return Optional.empty();
        return jdbc.query("SELECT id, name FROM tenants WHERE referral_code = ? AND kind = 'CUSTOMER' AND status = 'ACTIVE'",
                (rs, i) -> new Referrer(rs.getObject("id", UUID.class), rs.getString("name")), c).stream().findFirst();
    }

    /**
     * Records that a new business signed up with a referral code. Part of the sign-up transaction, so the
     * new tenant row must already be flushed. Throws 400 for an unknown code so the person can fix a typo.
     */
    public void recordSignup(UUID newTenantId, String code) {
        if (normalize(code).isEmpty()) return;
        Referrer referrer = findReferrer(code)
                .orElseThrow(() -> ApiException.badRequest("This referral code is not valid. Check it, or leave it empty."));
        jdbc.update("INSERT INTO referrals (id, tenant_id, referred_tenant_id, status) VALUES (?, ?, ?, ?)",
                UUID.randomUUID(), referrer.tenantId(), newTenantId, SIGNED_UP);
        audit.log(referrer.tenantId(), null, "REFERRAL_SIGNED_UP", "referred_tenant_id=" + newTenantId);
    }

    /** The business's code, created the first time it is asked for. Call in the business's own context. */
    public String codeFor(UUID tenantId) {
        for (int attempt = 0; attempt < 5; attempt++) {
            String existing = jdbc.queryForObject("SELECT referral_code FROM tenants WHERE id = ?", String.class, tenantId);
            if (existing != null) return existing;
            try {
                jdbc.update("UPDATE tenants SET referral_code = ? WHERE id = ? AND referral_code IS NULL", generateCode(), tenantId);
            } catch (DuplicateKeyException e) {
                log.debug("Referral code collision, retrying");
            }
        }
        throw new IllegalStateException("Could not create a referral code");
    }

    /** Businesses this tenant referred. Reads the referred businesses' names, so runs in system context. */
    public List<ReferredBusiness> referredBy(UUID tenantId) {
        return TenantContext.callAs(null, () -> jdbc.query("""
                SELECT coalesce(t.name, 'A business that closed its account'), r.status, r.created_at, r.qualified_at, r.reward_days
                FROM referrals r LEFT JOIN tenants t ON t.id = r.referred_tenant_id
                WHERE r.tenant_id = ? ORDER BY r.created_at DESC
                """, (rs, i) -> new ReferredBusiness(rs.getString(1), rs.getString(2), instant(rs.getTimestamp(3)),
                instant(rs.getTimestamp(4)), rs.getInt(5)), tenantId));
    }

    /**
     * Called after a business connects a WhatsApp number. If it was referred and this is its first success,
     * rewards the referrer. Never fails the caller: problems are logged.
     */
    public void onWhatsAppConnected(UUID referredTenantId) {
        try {
            Map<String, Object> reward = TenantContext.callAs(null, () -> newSystemTx.execute(tx -> qualify(referredTenantId)));
            if (reward != null && REWARDED.equals(reward.get("status"))) {
                push.notifyTenant((UUID) reward.get("referrer"), new PushService.Notification(
                        "You earned " + REWARD_DAYS + " extra days",
                        reward.get("referredName") + " joined ChatSaathi with your referral. Your subscription now runs "
                                + REWARD_DAYS + " days longer.",
                        Map.of("type", "referral"), "referral"));
            }
        } catch (RuntimeException e) {
            log.error("Could not process referral reward for tenant {}", referredTenantId, e);
        }
    }

    private Map<String, Object> qualify(UUID referredTenantId) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT r.id, r.tenant_id, t.name FROM referrals r JOIN tenants t ON t.id = r.referred_tenant_id "
                        + "WHERE r.referred_tenant_id = ? AND r.status = ?", referredTenantId, SIGNED_UP);
        if (rows.isEmpty()) return null;
        UUID referralId = (UUID) rows.get(0).get("id");
        UUID referrer = (UUID) rows.get(0).get("tenant_id");
        String referredName = (String) rows.get(0).get("name");

        // One reward at a time per referrer, so two businesses connecting together cannot pass the cap.
        jdbc.queryForObject("SELECT id FROM tenants WHERE id = ? FOR UPDATE", UUID.class, referrer);
        Integer rewarded = jdbc.queryForObject("SELECT count(*) FROM referrals WHERE tenant_id = ? AND status = ?",
                Integer.class, referrer, REWARDED);
        boolean capped = rewarded != null && rewarded >= MAX_REWARDS;
        String status = capped ? LIMIT_REACHED : REWARDED;
        int updated = jdbc.update("UPDATE referrals SET status = ?, reward_days = ?, qualified_at = now() WHERE id = ? AND status = ?",
                status, capped ? 0 : REWARD_DAYS, referralId, SIGNED_UP);
        if (updated == 0) return null;
        if (!capped) {
            jdbc.update("""
                    UPDATE subscriptions SET current_period_end = GREATEST(current_period_end, now()) + make_interval(days => ?)
                    WHERE id = (SELECT id FROM subscriptions WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 1)
                    """, REWARD_DAYS, referrer);
        }
        audit.log(referrer, null, capped ? "REFERRAL_LIMIT_REACHED" : "REFERRAL_REWARDED",
                "referred_tenant_id=" + referredTenantId + (capped ? "" : " days=" + REWARD_DAYS));
        return Map.of("status", status, "referrer", referrer, "referredName", referredName);
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
