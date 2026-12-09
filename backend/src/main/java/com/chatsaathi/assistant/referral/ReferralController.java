package com.chatsaathi.assistant.referral;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
public class ReferralController {
    public record ReferralSummary(String code, int rewardDays, int maxRewards, int successful, int pending, int daysEarned,
                                  boolean limitReached, List<ReferralService.ReferredBusiness> referrals) {}

    public record ReferrerInfo(String businessName) {}

    private final ReferralService referrals;

    public ReferralController(ReferralService referrals) {
        this.referrals = referrals;
    }

    @GetMapping("/referrals")
    public ApiResponse<ReferralSummary> summary() {
        UUID tenantId = CurrentUser.tenantId();
        String code = referrals.codeFor(tenantId);
        List<ReferralService.ReferredBusiness> list = referrals.referredBy(tenantId);
        int successful = (int) list.stream().filter(r -> ReferralService.REWARDED.equals(r.status())).count();
        int pending = (int) list.stream().filter(r -> ReferralService.SIGNED_UP.equals(r.status())).count();
        int days = list.stream().mapToInt(ReferralService.ReferredBusiness::rewardDays).sum();
        return ApiResponse.ok(new ReferralSummary(code, ReferralService.REWARD_DAYS, ReferralService.MAX_REWARDS, successful,
                pending, days, successful >= ReferralService.MAX_REWARDS, list));
    }

    /** Public: lets the sign-up page show who invited the visitor, and catch a mistyped code early. */
    @GetMapping("/auth/referral/{code}")
    public ApiResponse<ReferrerInfo> check(@PathVariable String code) {
        return ApiResponse.ok(referrals.findReferrer(code).map(r -> new ReferrerInfo(r.businessName()))
                .orElseThrow(() -> ApiException.notFound("Referral code")));
    }
}
