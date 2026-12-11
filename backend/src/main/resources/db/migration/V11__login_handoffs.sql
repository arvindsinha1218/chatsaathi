-- Single-use links that move a signed-in mobile-app user into the web app (used for Connect with Facebook,
-- which Meta only offers as a web flow). Only the SHA-256 hash of the link token is stored; a link works once
-- and expires two minutes after it is made.
CREATE TABLE login_handoffs (
    id         UUID PRIMARY KEY,
    tenant_id  UUID         NOT NULL REFERENCES tenants (id),
    user_id    UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ  NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE login_handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_handoffs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON login_handoffs
    USING (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
