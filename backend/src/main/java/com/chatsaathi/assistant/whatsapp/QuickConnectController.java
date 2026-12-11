package com.chatsaathi.assistant.whatsapp;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Quick connect with OTP: number + code from WhatsApp, no Facebook login. Owners only. */
@RestController
@RequestMapping("/whatsapp/quick-connect")
@PreAuthorize("hasRole('OWNER')")
public class QuickConnectController {
    private static final String METHOD = "(?i)SMS|VOICE";

    public record StartRequest(@NotBlank @Size(max = 100) String businessName,
                               @NotBlank @Size(max = 6) String countryCode,
                               @NotBlank @Size(max = 20) String phoneNumber,
                               @Pattern(regexp = METHOD, message = "must be SMS or VOICE") String method) {}

    public record ResendRequest(@NotNull UUID requestId, @Pattern(regexp = METHOD, message = "must be SMS or VOICE") String method) {}

    public record VerifyRequest(@NotNull UUID requestId, @NotBlank @Size(max = 10) String code) {}

    public record VerifyResponse(WhatsAppController.AccountDto account, String registrationPin, List<String> warnings) {}

    private final QuickConnectService service;

    public QuickConnectController(QuickConnectService service) {
        this.service = service;
    }

    @PostMapping("/start")
    public ApiResponse<QuickConnectService.Started> start(@Valid @RequestBody StartRequest req) {
        return ApiResponse.ok(service.start(CurrentUser.tenantId(), CurrentUser.userId(), req.businessName(),
                req.countryCode(), req.phoneNumber(), req.method()));
    }

    @PostMapping("/resend")
    public ApiResponse<QuickConnectService.Started> resend(@Valid @RequestBody ResendRequest req) {
        return ApiResponse.ok(service.resend(CurrentUser.tenantId(), req.requestId(), req.method()));
    }

    @PostMapping("/verify")
    public ApiResponse<VerifyResponse> verify(@Valid @RequestBody VerifyRequest req) {
        QuickConnectService.Connected c = service.verify(CurrentUser.tenantId(), CurrentUser.userId(), req.requestId(), req.code());
        return ApiResponse.ok(new VerifyResponse(WhatsAppController.toDto(c.account()), c.registrationPin(), c.warnings()));
    }
}
