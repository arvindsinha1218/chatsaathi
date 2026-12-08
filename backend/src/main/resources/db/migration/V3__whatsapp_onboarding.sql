-- How each WhatsApp number was connected, and the two-step verification PIN set when ChatSaathi registered it.
ALTER TABLE whatsapp_accounts
    ADD COLUMN onboarding_method VARCHAR(30) NOT NULL DEFAULT 'MANUAL', -- MANUAL | EMBEDDED_SIGNUP
    ADD COLUMN registration_pin_encrypted TEXT;                         -- AES-GCM, like the access token
