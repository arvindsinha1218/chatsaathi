-- Phones registered for push notifications (Firebase Cloud Messaging tokens), one row per device token.
CREATE TABLE push_devices (
    id           UUID PRIMARY KEY,
    tenant_id    UUID          NOT NULL REFERENCES tenants (id),
    user_id      UUID          NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    device_token VARCHAR(1024) NOT NULL UNIQUE,
    platform     VARCHAR(20),
    enabled      BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_push_devices_tenant ON push_devices (tenant_id, enabled);

ALTER TABLE push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_devices FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON push_devices
    USING (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
