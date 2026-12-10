-- Online payments (Razorpay). One row per checkout attempt; a PAID row extends the subscription by a month.
CREATE TABLE payments (
    id                  UUID PRIMARY KEY,
    tenant_id           UUID        NOT NULL REFERENCES tenants (id),
    user_id             UUID,
    plan                VARCHAR(30) NOT NULL,
    amount_paise        BIGINT      NOT NULL,
    currency            VARCHAR(3)  NOT NULL DEFAULT 'INR',
    provider            VARCHAR(20) NOT NULL DEFAULT 'RAZORPAY',
    provider_order_id   VARCHAR(64) NOT NULL UNIQUE,
    provider_payment_id VARCHAR(64),
    status              VARCHAR(20) NOT NULL DEFAULT 'CREATED', -- CREATED, PAID, FAILED
    failure_reason      TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at             TIMESTAMPTZ
);

CREATE INDEX idx_payments_tenant_created ON payments (tenant_id, created_at DESC);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON payments
    USING (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
