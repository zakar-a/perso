#!/usr/bin/env node
/**
 * Livrable de mise à jour automatique de la base Supabase — Mazagan Barber Shop
 * Crée la table `public.loyalty_clients`, désactive RLS et active Supabase Realtime.
 *
 * Utilisation :
 *   1) Double-clic sur `update-database.bat` (Windows)
 *   2) Ou en ligne de commande :
 *      npm run db:migrate
 *      SUPABASE_PROJECT_REF=xxxx SUPABASE_ACCESS_TOKEN=sbp_xxxx node scripts/migrate-loyalty-db.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const sqlFilePath = path.join(rootDir, 'supabase_loyalty_schema.sql');
const DEFAULT_PROJECT_REF = 'fvydodepjtlvemrhanqg';

const loadDotEnv = () => {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return {};
  const vars = {};
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
      vars[key] = val;
    }
  }
  return vars;
};

const extractProjectRef = (urlOrRef) => {
  const raw = String(urlOrRef || '').trim();
  if (!raw) return '';
  const match = raw.match(/https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return match ? match[1] : raw;
};

const ask = (question) =>
  new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });

const main = async () => {
  console.log('===============================================================');
  console.log('  MAZAGAN BARBER SHOP — LIVRABLE MIGRATION BASE SUPABASE');
  console.log('  Table : public.loyalty_clients (5 Visites = 1 Cire Offerte)');
  console.log('===============================================================\n');

  if (!fs.existsSync(sqlFilePath)) {
    console.error(`❌ Fichier SQL introuvable : ${sqlFilePath}`);
    process.exit(1);
  }

  const sql = fs.readFileSync(sqlFilePath, 'utf8');
  const dotEnv = loadDotEnv();

  let projectRef = extractProjectRef(
    process.env.SUPABASE_PROJECT_REF ||
      process.env.VITE_SUPABASE_URL ||
      dotEnv.SUPABASE_PROJECT_REF ||
      dotEnv.VITE_SUPABASE_URL ||
      DEFAULT_PROJECT_REF
  );

  let accessToken = (
    process.env.SUPABASE_ACCESS_TOKEN ||
    dotEnv.SUPABASE_ACCESS_TOKEN ||
    ''
  ).trim();

  if (!projectRef) {
    const inputUrl = await ask(
      '1/2 Entrez l\'URL Supabase de Mazagan (ex: https://xxxxx.supabase.co) ou son Project Ref : '
    );
    projectRef = extractProjectRef(inputUrl);
  } else {
    console.log(`✔ Projet Supabase détecté : ${projectRef}`);
  }

  if (!projectRef) {
    console.error('❌ Project Ref Supabase manquant. Opération annulée.');
    process.exit(1);
  }

  if (!accessToken) {
    console.log('\nℹ️  Créez un token en 1 clic ici : https://supabase.com/dashboard/account/tokens');
    accessToken = await ask('2/2 Collez votre Supabase Access Token (sbp_...) : ');
  }

  if (!accessToken) {
    console.error('❌ Token Supabase manquant. Opération annulée.');
    process.exit(1);
  }

  console.log(`\n⏳ Exécution du script SQL sur le projet Supabase "${projectRef}"...`);

  const response = await fetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query: sql })
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error(`\n❌ Erreur Supabase API (${response.status}) :`);
    console.error(errText);
    process.exit(1);
  }

  console.log('\n✅ SUCCÈS ! La base de données Mazagan a été mise à jour :');
  console.log('   • Table `public.loyalty_clients` créée / vérifiée');
  console.log('   • Accès RLS configuré');
  console.log('   • Synchronisation temps réel (Supabase Realtime) activée');
  console.log('\n🎉 Vos cartes clients (1/5 -> 5/5) remontent maintenant en direct sur votre iPhone !\n');
};

main().catch((err) => {
  console.error('❌ Erreur inattendue :', err.message || err);
  process.exit(1);
});

