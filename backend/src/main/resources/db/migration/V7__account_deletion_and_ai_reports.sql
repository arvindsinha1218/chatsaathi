-- Account deletion: when a referred business deletes its account, keep the referral row (so the
-- referrer's reward history and the 5-reward cap stay intact) but drop the link to the deleted business.
ALTER TABLE referrals ALTER COLUMN referred_tenant_id DROP NOT NULL;
ALTER TABLE referrals DROP CONSTRAINT referrals_referred_tenant_id_fkey;
ALTER TABLE referrals ADD CONSTRAINT referrals_referred_tenant_id_fkey
    FOREIGN KEY (referred_tenant_id) REFERENCES tenants (id) ON DELETE SET NULL;

-- Reports of AI replies a business found offensive, harmful or wrong (Google Play AI-generated content policy).
CREATE TABLE ai_reports (
    id          UUID PRIMARY KEY,
    tenant_id   UUID        NOT NULL REFERENCES tenants (id),
    user_id     UUID,
    message_id  UUID,                        -- set when the reply was a real WhatsApp message
    source      VARCHAR(20) NOT NULL,        -- CONVERSATION or TEST_CONSOLE
    question    TEXT,
    answer      TEXT        NOT NULL,
    reason      VARCHAR(30) NOT NULL,        -- OFFENSIVE, HARMFUL, INACCURATE, OTHER
    note        TEXT,
    status      VARCHAR(20) NOT NULL DEFAULT 'OPEN', -- OPEN, REVIEWED
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX idx_ai_reports_status ON ai_reports (status, created_at DESC);

ALTER TABLE ai_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON ai_reports
    USING (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
