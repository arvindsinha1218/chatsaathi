package com.chatsaathi.assistant.push;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The mobile app registers its Firebase (FCM) token after sign-in and removes it on sign-out or when muted. */
@RestController
@RequestMapping("/devices/push")
public class PushDeviceController {

    public record RegisterRequest(@NotBlank @Size(max = 1024) String token, @Pattern(regexp = "ios|android") String platform) {}

    public record RemoveRequest(@NotBlank @Size(max = 1024) String token) {}

    private final PushService push;

    public PushDeviceController(PushService push) {
        this.push = push;
    }

    @PostMapping
    public ApiResponse<Void> register(@Valid @RequestBody RegisterRequest req) {
        push.register(CurrentUser.tenantId(), CurrentUser.userId(), req.token(), req.platform());
        return ApiResponse.ok(null);
    }

    @PostMapping("/remove")
    public ApiResponse<Void> remove(@Valid @RequestBody RemoveRequest req) {
        push.unregister(CurrentUser.userId(), req.token());
        return ApiResponse.ok(null);
    }
}
