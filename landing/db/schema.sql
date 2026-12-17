-- Clipdesk Sponsors database schema for Neon Postgres
-- Run once against your Neon database before enabling the Sponsor API routes.

CREATE TABLE IF NOT EXISTS sponsors (
  id UUID PRIMARY KEY,
  brand_name TEXT NOT NULL CHECK (char_length(brand_name) BETWEEN 1 AND 60),
  product_url TEXT NOT NULL,
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 200),
  email TEXT NOT NULL,
  logo_url TEXT NOT NULL,
  logo_key TEXT NOT NULL,
  bg_color TEXT NOT NULL DEFAULT '#ffffff',
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'paid', 'approved', 'rejected')),
  dodo_session_id TEXT,
  dodo_payment_id TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 120000,
  currency TEXT NOT NULL DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sponsors_status_paid_at
  ON sponsors (status, paid_at ASC NULLS LAST, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_sponsors_dodo_session_id
  ON sponsors (dodo_session_id);

-- Prevents duplicate fulfillment when Dodo Payments retries webhook deliveries.
CREATE TABLE IF NOT EXISTS sponsor_webhook_events (
  webhook_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  sponsor_id UUID REFERENCES sponsors(id) ON DELETE SET NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
