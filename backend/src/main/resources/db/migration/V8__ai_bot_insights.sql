-- AI Bot insights: what the assistant understood about each conversation and lead.

-- Customer's language (ISO 639-1), last detected intent, and a rolling summary the
-- assistant keeps so it remembers context beyond the recent-message window.
ALTER TABLE conversations
    ADD COLUMN language    VARCHAR(10),
    ADD COLUMN last_intent VARCHAR(40),
    ADD COLUMN summary     TEXT;

-- How ready the lead is to buy: HOT (ready now), WARM (interested), COLD (just browsing).
ALTER TABLE leads
    ADD COLUMN temperature VARCHAR(10) NOT NULL DEFAULT 'WARM';

CREATE INDEX idx_leads_tenant_temperature ON leads (tenant_id, temperature, created_at);
