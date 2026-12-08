const MIGRATION_SQL = `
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

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.loyalty_clients;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
`;

const DEFAULT_PROJECT_REF = 'fvydodepjtlvemrhanqg';

const extractProjectRef = (urlOrRef) => {
  const raw = String(urlOrRef || '').trim();
  if (!raw) return '';
  const match = raw.match(/https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return match ? match[1] : raw;
};

const jsonResponse = (statusCode, payload) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  },
  body: JSON.stringify(payload)
});

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { ok: true });
  }

  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { ok: false, message: 'Méthode POST requise' });
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const projectRef = extractProjectRef(
      body.projectRef ||
        body.supabaseUrl ||
        process.env.SUPABASE_PROJECT_REF ||
        process.env.VITE_SUPABASE_URL ||
        DEFAULT_PROJECT_REF
    );
    const accessToken = String(body.accessToken || process.env.SUPABASE_ACCESS_TOKEN || '').trim();

    if (!projectRef) {
      return jsonResponse(400, {
        ok: false,
        message: 'Projet Supabase introuvable (VITE_SUPABASE_URL manquant).'
      });
    }

    if (!accessToken) {
      return jsonResponse(400, {
        ok: false,
        needsToken: true,
        projectRef,
        message:
          'Collez votre token Supabase (sbp_...) ou ajoutez SUPABASE_ACCESS_TOKEN dans Netlify pour exécuter la mise à jour automatiquement.'
      });
    }

    const res = await fetch(
      `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ query: MIGRATION_SQL })
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return jsonResponse(res.status, {
        ok: false,
        message: `Erreur Supabase API (${res.status}) : ${errText}`
      });
    }

    return jsonResponse(200, {
      ok: true,
      projectRef,
      message: '✅ Table loyalty_clients créée et synchronisée en temps réel !'
    });
  } catch (err) {
    return jsonResponse(500, {
      ok: false,
      message: err.message || 'Erreur lors de la mise à jour de la base'
    });
  }
};

