package com.chatsaathi.assistant.conversation;

import com.chatsaathi.assistant.common.TenantContext;
import com.chatsaathi.assistant.tenant.Tenant;
import com.chatsaathi.assistant.tenant.TenantRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;

/** Deletes messages older than each tenant's configured retention period (default 365 days). */
@Component
public class RetentionJob {
    private static final Logger log = LoggerFactory.getLogger(RetentionJob.class);

    private final TenantRepository tenants;
    private final MessageRepository messages;

    public RetentionJob(TenantRepository tenants, MessageRepository messages) {
        this.tenants = tenants;
        this.messages = messages;
    }

    @Scheduled(cron = "0 30 2 * * *", zone = "Asia/Kolkata")
    public void purgeOldMessages() {
        for (Tenant t : tenants.findAll()) {
            Instant cutoff = Instant.now().minus(Duration.ofDays(t.messageRetentionDays));
            int deleted = TenantContext.callAs(t.id, () -> messages.deleteOlderThan(t.id, cutoff));
            if (deleted > 0) log.info("Retention: deleted {} messages for tenant {}", deleted, t.id);
        }
    }
}
