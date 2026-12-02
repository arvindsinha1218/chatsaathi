package com.chatsaathi.assistant.tenant;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiException;
import com.chatsaathi.assistant.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/business")
public class BusinessController {

    public record BusinessProfile(@NotBlank @Size(max = 150) String name, @Size(max = 80) String businessType,
                                  @Size(max = 4000) String description, String address,
                                  @Size(max = 30) String contactPhone, @Size(max = 255) String website,
                                  @Size(max = 255) String businessHours, String timezone,
                                  @Min(30) @Max(3650) Integer messageRetentionDays) {}

    public record AiSettingsDto(boolean aiEnabled, @Size(max = 4000) String customInstructions,
                                @Size(max = 1000) String handoverMessage,
                                @DecimalMin("0.0") @DecimalMax("1.0") double confidenceThreshold,
                                @Min(0) @Max(20) int maxHistoryMessages) {}

    private final TenantRepository tenants;
    private final AiSettingsRepository aiSettings;

    public BusinessController(TenantRepository tenants, AiSettingsRepository aiSettings) {
        this.tenants = tenants;
        this.aiSettings = aiSettings;
    }

    @GetMapping("/profile")
    public ApiResponse<BusinessProfile> profile() {
        return ApiResponse.ok(toDto(tenant()));
    }

    @PutMapping("/profile")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<BusinessProfile> updateProfile(@Valid @RequestBody BusinessProfile req) {
        Tenant t = tenant();
        t.name = req.name();
        t.businessType = req.businessType();
        t.description = req.description();
        t.address = req.address();
        t.contactPhone = req.contactPhone();
        t.website = req.website();
        t.businessHours = req.businessHours();
        if (req.timezone() != null && !req.timezone().isBlank()) t.timezone = req.timezone();
        if (req.messageRetentionDays() != null) t.messageRetentionDays = req.messageRetentionDays();
        return ApiResponse.ok(toDto(tenants.save(t)));
    }

    @GetMapping("/settings")
    public ApiResponse<AiSettingsDto> settings() {
        return ApiResponse.ok(toDto(settingsFor(CurrentUser.tenantId())));
    }

    @PutMapping("/settings")
    @PreAuthorize("hasRole('OWNER')")
    public ApiResponse<AiSettingsDto> updateSettings(@Valid @RequestBody AiSettingsDto req) {
        AiSettings s = settingsFor(CurrentUser.tenantId());
        s.aiEnabled = req.aiEnabled();
        s.customInstructions = req.customInstructions();
        s.handoverMessage = req.handoverMessage();
        s.confidenceThreshold = req.confidenceThreshold();
        s.maxHistoryMessages = req.maxHistoryMessages();
        s.updatedAt = Instant.now();
        return ApiResponse.ok(toDto(aiSettings.save(s)));
    }

    private Tenant tenant() {
        return tenants.findById(CurrentUser.tenantId()).orElseThrow(() -> ApiException.notFound("Business"));
    }

    private AiSettings settingsFor(UUID tenantId) {
        return aiSettings.findByTenantId(tenantId).orElseGet(() -> {
            AiSettings s = new AiSettings();
            s.tenantId = tenantId;
            return aiSettings.save(s);
        });
    }

    private static BusinessProfile toDto(Tenant t) {
        return new BusinessProfile(t.name, t.businessType, t.description, t.address, t.contactPhone,
                t.website, t.businessHours, t.timezone, t.messageRetentionDays);
    }

    private static AiSettingsDto toDto(AiSettings s) {
        return new AiSettingsDto(s.aiEnabled, s.customInstructions, s.effectiveHandoverMessage(),
                s.confidenceThreshold, s.maxHistoryMessages);
    }
}
