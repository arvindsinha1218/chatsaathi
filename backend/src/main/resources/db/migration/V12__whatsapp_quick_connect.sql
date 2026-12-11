-- Quick connect: a business adds its number with an OTP (no Facebook login) to ChatSaathi's own WhatsApp
-- Business account. One row per attempt, from "send code" until the code is verified or the attempt expires.
CREATE TABLE whatsapp_quick_connects (
    id                UUID PRIMARY KEY,
    tenant_id         UUID         NOT NULL REFERENCES tenants (id),
    user_id           UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    phone_number_id   VARCHAR(100) NOT NULL,
    phone_display     VARCHAR(30)  NOT NULL,
    verified_name     VARCHAR(100) NOT NULL,
    status            VARCHAR(20)  NOT NULL DEFAULT 'CODE_SENT', -- CODE_SENT | VERIFIED
    failed_attempts   INT          NOT NULL DEFAULT 0,
    code_sends        INT          NOT NULL DEFAULT 1,
    last_code_sent_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    expires_at        TIMESTAMPTZ  NOT NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX whatsapp_quick_connects_tenant ON whatsapp_quick_connects (tenant_id, created_at);

ALTER TABLE whatsapp_quick_connects ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_quick_connects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON whatsapp_quick_connects
    USING (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
