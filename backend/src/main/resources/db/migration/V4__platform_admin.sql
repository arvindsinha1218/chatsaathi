-- Platform administration. The ChatSaathi team's own accounts live in an internal tenant of kind PLATFORM,
-- which is hidden from the business list. Platform admins have users.role = 'SUPER_ADMIN'.
ALTER TABLE tenants ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER'; -- CUSTOMER | PLATFORM

CREATE INDEX idx_tenants_kind_created ON tenants (kind, created_at DESC);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX idx_audit_logs_tenant ON audit_logs (tenant_id, created_at DESC);
