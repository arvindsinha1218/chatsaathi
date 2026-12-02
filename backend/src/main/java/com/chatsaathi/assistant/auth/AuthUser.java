package com.chatsaathi.assistant.auth;

import java.util.UUID;

/** Authenticated principal derived from the access token. */
public record AuthUser(UUID userId, UUID tenantId, String email, String role) {}
