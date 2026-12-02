package com.chatsaathi.assistant.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface UsageRecordRepository extends JpaRepository<UsageRecord, UUID> {

    @Query("select coalesce(sum(u.quantity), 0) from UsageRecord u " +
            "where u.tenantId = :tenantId and u.metric = :metric and u.period = :period")
    long total(@Param("tenantId") UUID tenantId, @Param("metric") String metric, @Param("period") String period);
}
