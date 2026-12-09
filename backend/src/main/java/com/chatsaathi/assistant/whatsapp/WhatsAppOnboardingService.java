package com.chatsaathi.assistant.whatsapp;

import com.chatsaathi.assistant.billing.Plan;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.AuditService;
import com.chatsaathi.assistant.common.CryptoService;
import com.chatsaathi.assistant.referral.ReferralService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.UUID;

/** Connecting numbers, shared by the business's own WhatsApp page and the platform admin panel. */
@Service
public class WhatsAppOnboardingService {
    private final WhatsAppAccountRepository accounts;
    private final WhatsAppClient client;
    private final CryptoService crypto;
    private final UsageService usage;
    private final AuditService audit;
    private final ReferralService referrals;

    public WhatsAppOnboardingService(WhatsAppAccountRepository accounts, WhatsAppClient client, CryptoService crypto,
                                     UsageService usage, AuditService audit, ReferralService referrals) {
        this.accounts = accounts;
        this.client = client;
        this.crypto = crypto;
        this.usage = usage;
        this.audit = audit;
        this.referrals = referrals;
    }

    /** Plan and ownership checks. Returns the existing or a new (unsaved) account for this number. */
    public WhatsAppAccount claimNumber(UUID tenantId, String phoneNumberId) {
        Plan plan = usage.activePlan(tenantId)
                .orElseThrow(() -> new ApiException(HttpStatus.PAYMENT_REQUIRED, "The subscription is not active"));
        WhatsAppAccount account = accounts.findByPhoneNumberId(phoneNumberId).orElse(null);
        if (account != null && !account.tenantId.equals(tenantId)) {
            throw new ApiException(HttpStatus.CONFLICT, "This phone number is already connected to another business");
        }
        boolean alreadyActive = account != null && WhatsAppAccount.ACTIVE.equals(account.status);
        if (!alreadyActive && accounts.countByTenantIdAndStatus(tenantId, WhatsAppAccount.ACTIVE) >= plan.maxWhatsappNumbers) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "The plan allows " + plan.maxWhatsappNumbers + " WhatsApp number(s)");
        }
        if (account == null) {
            account = new WhatsAppAccount();
            account.tenantId = tenantId;
            account.phoneNumberId = phoneNumberId;
        }
        return account;
    }

    /**
     * Manual connection with a system-user token: verifies it with Meta, subscribes the app to the WABA
     * (so messages reach the webhook), then stores the token encrypted.
     *
     * @param actorUserId who did it: the business owner, or a platform admin acting for the business
     */
    public WhatsAppAccount connectManual(UUID tenantId, UUID actorUserId, String wabaId, String phoneNumberId, String token, String via) {
        WhatsAppAccount account = claimNumber(tenantId, phoneNumberId);
        String display;
        try {
            display = client.fetchDisplayPhoneNumber(phoneNumberId, token);
        } catch (WhatsAppSendException e) {
            throw ApiException.badRequest("Could not verify these credentials with Meta: " + e.getMessage());
        }
        try {
            client.subscribeApp(wabaId, token);
        } catch (WhatsAppSendException e) {
            throw ApiException.badRequest("The token works, but ChatSaathi could not subscribe to this WhatsApp account, "
                    + "so messages would not arrive. Check the WABA ID and token permissions: " + e.getMessage());
        }
        account.wabaId = wabaId;
        account.displayPhoneNumber = display;
        account.accessTokenEncrypted = crypto.encrypt(token);
        account.onboardingMethod = WhatsAppAccount.MANUAL;
        account.status = WhatsAppAccount.ACTIVE;
        accounts.save(account);
        audit.log(tenantId, actorUserId, "WHATSAPP_CONNECTED", "method=MANUAL via=" + via + " phone_number_id=" + phoneNumberId);
        afterConnected(tenantId);
        return account;
    }

    /** A number was connected: rewards whoever referred this business, the first time. */
    public void afterConnected(UUID tenantId) {
        referrals.onWhatsAppConnected(tenantId);
    }
}
