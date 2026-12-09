package com.chatsaathi.assistant.account;

import com.chatsaathi.assistant.auth.CurrentUser;
import com.chatsaathi.assistant.common.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/account")
public class AccountController {
    public record DeleteRequest(@NotBlank String password) {}

    public record DeleteResponse(AccountDeletionService.Result result) {}

    private final AccountDeletionService deletion;

    public AccountController(AccountDeletionService deletion) {
        this.deletion = deletion;
    }

    /** Deletes the caller's account; for the owner, the whole business. Cannot be undone. */
    @PostMapping("/delete")
    public ApiResponse<DeleteResponse> delete(@Valid @RequestBody DeleteRequest req) {
        return ApiResponse.ok(new DeleteResponse(deletion.delete(CurrentUser.tenantId(), CurrentUser.userId(), req.password())));
    }
}
