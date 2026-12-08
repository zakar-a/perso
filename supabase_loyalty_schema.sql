-- ============================================================================
-- TABLE SUPABASE POUR LA CARTE DE FIDÉLITÉ (5 VISITES = 1 CIRE OFFERTE)
-- Permet la synchronisation permanente entre iPhone, Android et Dashboard Pro
-- À coller dans Supabase -> SQL Editor -> New Query -> Run
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.loyalty_clients (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT DEFAULT 'Non renseigné',
  favorite_salon_id BIGINT DEFAULT 1,
  stamps INTEGER NOT NULL DEFAULT 1,
  total_scans INTEGER NOT NULL DEFAULT 1,
  rewards_available INTEGER NOT NULL DEFAULT 0,
  rewards_redeemed INTEGER NOT NULL DEFAULT 0,
  wallet_added BOOLEAN DEFAULT true,
  wallet_type TEXT DEFAULT 'Apple Wallet',
  proximity_enabled BOOLEAN DEFAULT true,
  last_visit_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_auto_remind_at TIMESTAMPTZ
);

ALTER TABLE public.loyalty_clients DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.loyalty_clients TO anon, authenticated, service_role;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.loyalty_clients;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
