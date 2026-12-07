CREATE TABLE IF NOT EXISTS telegram_integrations (
  business_id TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL UNIQUE,
  bot_name TEXT NOT NULL,
  bot_username TEXT NOT NULL,
  token_ciphertext TEXT NOT NULL,
  token_iv TEXT NOT NULL,
  token_auth_tag TEXT NOT NULL,
  connection_status TEXT NOT NULL DEFAULT 'inactive',
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  last_verified_at TIMESTAMPTZ,
  last_received_at TIMESTAMPTZ,
  last_sent_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS telegram_update_receipts (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  update_id BIGINT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (business_id, update_id)
);
