-- ChatSaathi core schema. Every tenant-owned table carries tenant_id.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE tenants (
    id                     UUID PRIMARY KEY,
    name                   VARCHAR(150) NOT NULL,
    slug                   VARCHAR(100) NOT NULL UNIQUE,
    business_type          VARCHAR(80),
    description            TEXT,
    address                TEXT,
    contact_phone          VARCHAR(30),
    website                VARCHAR(255),
    business_hours         VARCHAR(255),
    timezone               VARCHAR(60)  NOT NULL DEFAULT 'Asia/Kolkata',
    status                 VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    message_retention_days INT          NOT NULL DEFAULT 365,
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id            UUID PRIMARY KEY,
    tenant_id     UUID         NOT NULL REFERENCES tenants (id),
    name          VARCHAR(150) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE, -- globally unique so login can resolve the tenant
    password_hash TEXT         NOT NULL,
    role          VARCHAR(30)  NOT NULL DEFAULT 'OWNER',
    status        VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE refresh_tokens (
    id         UUID PRIMARY KEY,
    tenant_id  UUID         NOT NULL REFERENCES tenants (id),
    user_id    UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash VARCHAR(128) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ  NOT NULL,
    revoked    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_settings (
    id                   UUID PRIMARY KEY,
    tenant_id            UUID             NOT NULL UNIQUE REFERENCES tenants (id),
    ai_enabled           BOOLEAN          NOT NULL DEFAULT TRUE,
    custom_instructions  TEXT,
    handover_message     TEXT,
    confidence_threshold DOUBLE PRECISION NOT NULL DEFAULT 0.6,
    max_history_messages INT              NOT NULL DEFAULT 6,
    updated_at           TIMESTAMPTZ      NOT NULL DEFAULT NOW()
);

CREATE TABLE subscriptions (
    id                   UUID PRIMARY KEY,
    tenant_id            UUID        NOT NULL REFERENCES tenants (id),
    plan                 VARCHAR(30) NOT NULL,
    status               VARCHAR(30) NOT NULL,
    current_period_start TIMESTAMPTZ NOT NULL,
    current_period_end   TIMESTAMPTZ NOT NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE whatsapp_accounts (
    id                     UUID PRIMARY KEY,
    tenant_id              UUID         NOT NULL REFERENCES tenants (id),
    waba_id                VARCHAR(100) NOT NULL,
    phone_number_id        VARCHAR(100) NOT NULL UNIQUE,
    display_phone_number   VARCHAR(30),
    access_token_encrypted TEXT         NOT NULL,
    status                 VARCHAR(30)  NOT NULL DEFAULT 'PENDING',
    created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE contacts (
    id            UUID PRIMARY KEY,
    tenant_id     UUID        NOT NULL REFERENCES tenants (id),
    phone_number  VARCHAR(30) NOT NULL,
    name          VARCHAR(150),
    opt_in_status VARCHAR(30),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, phone_number)
);

CREATE TABLE conversations (
    id              UUID PRIMARY KEY,
    tenant_id       UUID        NOT NULL REFERENCES tenants (id),
    contact_id      UUID        NOT NULL REFERENCES contacts (id),
    status          VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    assigned_to     UUID REFERENCES users (id),
    ai_enabled      BOOLEAN     NOT NULL DEFAULT TRUE,
    last_message_at TIMESTAMPTZ,
    last_inbound_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE messages (
    id                  UUID PRIMARY KEY,
    tenant_id           UUID        NOT NULL REFERENCES tenants (id),
    conversation_id     UUID        NOT NULL REFERENCES conversations (id),
    external_message_id VARCHAR(150),
    direction           VARCHAR(10) NOT NULL,
    sender_type         VARCHAR(20) NOT NULL,
    message_type        VARCHAR(30),
    content             TEXT,
    delivery_status     VARCHAR(30),
    error_message       TEXT,
    retry_count         INT         NOT NULL DEFAULT 0,
    next_retry_at       TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, external_message_id)
);

CREATE TABLE knowledge_documents (
    id                UUID PRIMARY KEY,
    tenant_id         UUID        NOT NULL REFERENCES tenants (id),
    file_name         VARCHAR(255),
    source_type       VARCHAR(20) NOT NULL,
    storage_key       TEXT,
    processing_status VARCHAR(30) NOT NULL,
    error_message     TEXT,
    chunk_count       INT         NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE knowledge_chunks (
    id          UUID PRIMARY KEY,
    tenant_id   UUID        NOT NULL REFERENCES tenants (id),
    document_id UUID REFERENCES knowledge_documents (id) ON DELETE CASCADE,
    content     TEXT        NOT NULL,
    embedding   VECTOR(${embedding_dimensions}),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE leads (
    id           UUID PRIMARY KEY,
    tenant_id    UUID        NOT NULL REFERENCES tenants (id),
    contact_id   UUID REFERENCES contacts (id),
    name         VARCHAR(150),
    phone_number VARCHAR(30),
    enquiry      TEXT,
    source       VARCHAR(50),
    status       VARCHAR(30) NOT NULL DEFAULT 'NEW',
    notes        TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cache of approved WhatsApp templates (Release 2 template management).
CREATE TABLE message_templates (
    id         UUID PRIMARY KEY,
    tenant_id  UUID         NOT NULL REFERENCES tenants (id),
    name       VARCHAR(150) NOT NULL,
    language   VARCHAR(20),
    category   VARCHAR(40),
    status     VARCHAR(30),
    body       TEXT,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Raw webhook deliveries. The tenant is unknown at receipt time, so there is no tenant_id.
CREATE TABLE webhook_events (
    id              UUID PRIMARY KEY,
    event_key       VARCHAR(128) NOT NULL UNIQUE,
    payload         TEXT         NOT NULL,
    status          VARCHAR(20)  NOT NULL,
    attempts        INT          NOT NULL DEFAULT 0,
    last_error      TEXT,
    next_attempt_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    processed_at    TIMESTAMPTZ
);

CREATE TABLE usage_records (
    id         UUID PRIMARY KEY,
    tenant_id  UUID        NOT NULL REFERENCES tenants (id),
    metric     VARCHAR(40) NOT NULL,
    quantity   BIGINT      NOT NULL,
    period     VARCHAR(7)  NOT NULL, -- YYYY-MM
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id         UUID PRIMARY KEY,
    tenant_id  UUID,
    user_id    UUID,
    action     VARCHAR(80) NOT NULL,
    details    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_conversations_tenant ON conversations (tenant_id, last_message_at DESC);
CREATE INDEX idx_conversations_contact ON conversations (tenant_id, contact_id, status);
CREATE INDEX idx_messages_conversation ON messages (tenant_id, conversation_id, created_at);
CREATE INDEX idx_messages_retry ON messages (delivery_status, next_retry_at);
CREATE INDEX idx_leads_tenant ON leads (tenant_id, status, created_at);
CREATE INDEX idx_chunks_tenant ON knowledge_chunks (tenant_id, document_id);
CREATE INDEX idx_usage_tenant_period ON usage_records (tenant_id, period, metric);
CREATE INDEX idx_webhook_events_status ON webhook_events (status, next_attempt_at);

-- Add when knowledge volume justifies it (HNSW supports up to 2000 dimensions):
-- CREATE INDEX idx_chunks_embedding ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);
