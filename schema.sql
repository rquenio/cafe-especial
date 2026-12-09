-- Café Especial — schema do banco (Neon Postgres)
-- Como usar: no painel do Neon, abra o SQL Editor, cole este arquivo
-- inteiro e clique em Run. Depois faça o mesmo com seed.sql (ou abra
-- /api/seed no site, que cria tudo sozinho quando o banco está vazio).

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY,
  pix_key TEXT NOT NULL DEFAULT 'tubascafe@gmail.com',
  pack_price_cents INTEGER NOT NULL DEFAULT 4725,
  fee_cents INTEGER NOT NULL DEFAULT 400,
  list_price_cents INTEGER NOT NULL DEFAULT 5299
);

CREATE TABLE IF NOT EXISTS coffees (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT '',
  variety TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  sweetness TEXT NOT NULL DEFAULT '',
  acidity TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  active_catalog BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rounds (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL,
  deadline DATE,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS round_coffees (
  round_id INTEGER NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  coffee_id INTEGER NOT NULL REFERENCES coffees(id) ON DELETE CASCADE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (round_id, coffee_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  round_id INTEGER NOT NULL REFERENCES rounds(id),
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aguardando',
  total_cents INTEGER NOT NULL DEFAULT 0,
  paid_cents INTEGER NOT NULL DEFAULT 0,
  balance_due_cents INTEGER NOT NULL DEFAULT 0,
  credit_cents INTEGER NOT NULL DEFAULT 0,
  receipt_sent BOOLEAN NOT NULL DEFAULT FALSE,
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  coffee_id INTEGER NOT NULL REFERENCES coffees(id),
  variant TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (order_id, coffee_id, variant)
);

CREATE TABLE IF NOT EXISTS receipts (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'pagamento',
  filename TEXT NOT NULL DEFAULT '',
  mime TEXT NOT NULL DEFAULT '',
  blob_url TEXT,
  data_base64 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
