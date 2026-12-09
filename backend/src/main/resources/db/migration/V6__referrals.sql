-- Referral programme: each business gets a code to share. When a business that signed up with the code
-- connects its first WhatsApp number, the referrer gets extra subscription days (up to a fixed number of rewards).
ALTER TABLE tenants ADD COLUMN referral_code VARCHAR(16) UNIQUE;

CREATE TABLE referrals (
    id                 UUID PRIMARY KEY,
    tenant_id          UUID        NOT NULL REFERENCES tenants (id),          -- the referrer
    referred_tenant_id UUID        NOT NULL UNIQUE REFERENCES tenants (id),   -- a business is referred at most once
    status             VARCHAR(20) NOT NULL DEFAULT 'SIGNED_UP',              -- SIGNED_UP, REWARDED, LIMIT_REACHED
    reward_days        INT         NOT NULL DEFAULT 0,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    qualified_at       TIMESTAMPTZ,
    CHECK (tenant_id <> referred_tenant_id)
);

CREATE INDEX idx_referrals_referrer ON referrals (tenant_id, status);

ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON referrals
    USING (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
