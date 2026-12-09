package com.chatsaathi.assistant.ai;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.billing.UsageRecord;
import com.chatsaathi.assistant.billing.UsageService;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import com.chatsaathi.assistant.tenant.AiSettings;
import com.chatsaathi.assistant.tenant.AiSettingsRepository;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Lets a business try its assistant from the dashboard before going live. */
@RestController
@RequestMapping("/ai")
public class AiController {

    public record TestRequest(@NotBlank @Size(max = 2000) String message, String language) {}

    public record TestResponse(String reply, String intent, double confidence,
                               @JsonProperty("handover_required") boolean handoverRequired,
                               @JsonProperty("would_hand_over") boolean wouldHandOver,
                               @JsonProperty("knowledge_chunks_used") int knowledgeChunksUsed,
                               @JsonProperty("lead_detected") boolean leadDetected,
                               String language,
                               @JsonProperty("lead_temperature") String leadTemperature) {}

    public record StatusResponse(String provider, String model, boolean configured) {}

    private final AiReplyService ai;
    private final AiGateway gateway;
    private final AiSettingsRepository aiSettings;
    private final UsageService usage;

    public AiController(AiReplyService ai, AiGateway gateway, AiSettingsRepository aiSettings, UsageService usage) {
        this.ai = ai;
        this.gateway = gateway;
        this.aiSettings = aiSettings;
        this.usage = usage;
    }

    /** Which AI provider and model answer customers. Never exposes keys. */
    @GetMapping("/status")
    public ApiResponse<StatusResponse> status() {
        return ApiResponse.ok(new StatusResponse(gateway.name(), gateway.chatModel(), gateway.isConfigured()));
    }

    @PostMapping("/test")
    public ApiResponse<TestResponse> test(@Valid @RequestBody TestRequest req) {
        UUID t = CurrentUser.tenantId();
        if (!usage.canUseAi(t)) {
            throw new ApiException(HttpStatus.PAYMENT_REQUIRED, "AI reply allowance used up or subscription inactive");
        }
        AiSettings settings = aiSettings.findByTenantId(t).orElseGet(AiSettings::new);
        AiResult r = ai.generateReply(t, null, null, req.message(), settings);
        usage.record(t, UsageRecord.AI_REPLY, 1);
        usage.record(t, UsageRecord.AI_TOKENS, r.tokensUsed());
        return ApiResponse.ok(new TestResponse(r.reply(), r.intent(), r.confidence(), r.handoverRequired(),
                r.needsHuman(settings.confidenceThreshold), r.knowledgeChunksUsed(), r.isLead(), r.language(), r.leadTemperature()));
    }
}
