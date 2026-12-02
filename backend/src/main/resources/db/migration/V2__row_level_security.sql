-- Defence-in-depth tenant isolation on top of application-level tenant filtering.
-- The application sets app.tenant_id on every borrowed connection (TenantAwareDataSource).
-- An empty value is "system context", used only before the tenant is known
-- (login, webhook routing, scheduled jobs).
-- NOTE: superusers bypass RLS, so the app must connect as a NOSUPERUSER NOBYPASSRLS role
-- (see deploy/postgres/init-app-role.sh).
DO $$
DECLARE
    t    TEXT;
    cond TEXT := 'coalesce(current_setting(''app.tenant_id'', true), '''') = '''' '
              || 'OR tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid';
BEGIN
    FOREACH t IN ARRAY ARRAY['users', 'refresh_tokens', 'ai_settings', 'subscriptions',
                             'whatsapp_accounts', 'contacts', 'conversations', 'messages',
                             'knowledge_documents', 'knowledge_chunks', 'leads',
                             'message_templates', 'usage_records', 'audit_logs']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (%s) WITH CHECK (%s)', t, cond, cond);
    END LOOP;
END $$;

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenants
    USING (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    WITH CHECK (coalesce(current_setting('app.tenant_id', true), '') = ''
           OR id = nullif(current_setting('app.tenant_id', true), '')::uuid);
