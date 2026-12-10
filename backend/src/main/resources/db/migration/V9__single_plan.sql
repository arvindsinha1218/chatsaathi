-- Starter / Growth / Business Pro are replaced by one ₹99 "Standard" plan.
-- Runs in system context (app.tenant_id unset), which the tenant_isolation policy allows.
UPDATE subscriptions SET plan = 'STANDARD' WHERE plan <> 'STANDARD';
