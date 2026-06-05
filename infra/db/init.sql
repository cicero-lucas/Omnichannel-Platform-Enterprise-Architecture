-- ─── Schemas ──────────────────────────────────────────────────────────────────
CREATE SCHEMA IF NOT EXISTS commerce;
CREATE SCHEMA IF NOT EXISTS analytics;

-- ─── Customers ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS commerce.customers (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email        VARCHAR(255) NOT NULL UNIQUE,
    name         VARCHAR(255) NOT NULL,
    cpf_hash     VARCHAR(64)  NOT NULL,
    phone        VARCHAR(20),
    tier         VARCHAR(10)  NOT NULL DEFAULT 'BRONZE' CHECK (tier IN ('BRONZE','SILVER','GOLD','DIAMOND')),
    loyalty_points INTEGER     NOT NULL DEFAULT 0,
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    deleted_at   TIMESTAMPTZ
);

CREATE INDEX idx_customers_email ON commerce.customers(email) WHERE deleted_at IS NULL;
CREATE INDEX idx_customers_tier   ON commerce.customers(tier)  WHERE is_active = TRUE;

-- ─── Orders ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS commerce.orders (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id  UUID         NOT NULL REFERENCES commerce.customers(id),
    channel      VARCHAR(20)  NOT NULL CHECK (channel IN ('ecommerce','store','app','marketplace')),
    status       VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    total_amount NUMERIC(12,2) NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
) PARTITION BY RANGE (created_at);

-- Partições mensais (criar via job mensal em produção)
CREATE TABLE commerce.orders_2024_01 PARTITION OF commerce.orders
    FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
CREATE TABLE commerce.orders_2024_02 PARTITION OF commerce.orders
    FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');

CREATE INDEX idx_orders_customer_id ON commerce.orders(customer_id);
CREATE INDEX idx_orders_status      ON commerce.orders(status);
CREATE INDEX idx_orders_created_at  ON commerce.orders(created_at DESC);

-- ─── Order Items ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS commerce.order_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id    UUID         NOT NULL REFERENCES commerce.orders(id),
    product_id  VARCHAR(50)  NOT NULL,
    sku         VARCHAR(50)  NOT NULL,
    name        VARCHAR(255) NOT NULL,
    quantity    INTEGER      NOT NULL CHECK (quantity > 0),
    unit_price  NUMERIC(10,2) NOT NULL,
    brand       VARCHAR(100),
    category    VARCHAR(100)
);

CREATE INDEX idx_order_items_order_id   ON commerce.order_items(order_id);
CREATE INDEX idx_order_items_product_id ON commerce.order_items(product_id);

-- ─── Event Store (Event Sourcing) ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS commerce.order_events (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_id UUID         NOT NULL,
    event_type   VARCHAR(100) NOT NULL,
    event_version VARCHAR(10) NOT NULL DEFAULT '1.0',
    payload      JSONB        NOT NULL,
    occurred_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_events_aggregate_id ON commerce.order_events(aggregate_id);
CREATE INDEX idx_order_events_occurred_at  ON commerce.order_events(occurred_at DESC);

-- ─── Analytics Fact Table ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS analytics.orders_fact (
    event_id    VARCHAR(36) PRIMARY KEY,
    order_id    VARCHAR(36) NOT NULL,
    customer_id VARCHAR(36) NOT NULL,
    channel     VARCHAR(20),
    total_amount NUMERIC(12,2),
    item_count  INTEGER,
    status      VARCHAR(20),
    created_at  TIMESTAMPTZ
);

CREATE INDEX idx_orders_fact_customer_id ON analytics.orders_fact(customer_id);
CREATE INDEX idx_orders_fact_created_at  ON analytics.orders_fact(created_at DESC);
