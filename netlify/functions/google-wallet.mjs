import crypto from 'node:crypto';

const GOOGLE_WALLET_API_BASE = 'https://walletobjects.googleapis.com/walletobjects/v1';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DEFAULT_MERCHANT_ID = 'BCR2DN6DWLK2HMDE';
const DEFAULT_ISSUER_ID = '3388000000023254660';

const base64url = (input) => {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
};

const signJwtRS256 = (payload, privateKeyPem) => {
  const header = { alg: 'RS256', typ: 'JWT' };
  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(payload));
  const unsignedToken = `${encodedHeader}.${encodedPayload}`;

  const normalizedKey = privateKeyPem.replace(/\\n/g, '\n');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedToken);
  signer.end();
  const signature = signer.sign(normalizedKey);

  return `${unsignedToken}.${base64url(signature)}`;
};

const getCredentials = () => {
  const merchantId = process.env.GOOGLE_PAY_MERCHANT_ID || DEFAULT_MERCHANT_ID;
  const issuerId = (process.env.GOOGLE_WALLET_ISSUER_ID || DEFAULT_ISSUER_ID).trim();

  let clientEmail = (process.env.GOOGLE_WALLET_CLIENT_EMAIL || '').trim();
  let privateKey = (process.env.GOOGLE_WALLET_PRIVATE_KEY || '').trim();

  if ((!clientEmail || !privateKey) && process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON) {
    try {
      const parsed = JSON.parse(process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON);
      clientEmail = clientEmail || parsed.client_email || '';
      privateKey = privateKey || parsed.private_key || '';
    } catch {
      // Invalid JSON in env var
    }
  }

  return {
    merchantId,
    issuerId,
    clientEmail,
    privateKey,
    isConfigured: Boolean(issuerId && clientEmail && privateKey)
  };
};

const getGoogleAccessToken = async (clientEmail, privateKey) => {
  const now = Math.floor(Date.now() / 1000);
  const assertion = signJwtRS256(
    {
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
      aud: GOOGLE_TOKEN_URL,
      iat: now,
      exp: now + 3600
    },
    privateKey
  );

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google OAuth2 error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.access_token;
};

const buildClassPayload = ({ issuerId, origin, rewardLabel = '1 Cire Offerte', locations = [] }) => {
  const classId = `${issuerId}.mazagan_barber_fidelite_v1`;
  const logoUri = `${origin}/barber-logo.png`;

  const payload = {
    id: classId,
    issuerName: 'Mazagan Barber Shop',
    programName: `Fidélité • 5 Visites = ${rewardLabel}`,
    reviewStatus: 'UNDER_REVIEW',
    hexBackgroundColor: '#08090d',
    programLogo: {
      sourceUri: { uri: logoUri },
      contentDescription: {
        defaultValue: { language: 'fr', value: 'Mazagan Barber Shop' }
      }
    },
    localizedIssuerName: {
      defaultValue: { language: 'fr', value: 'Mazagan Barber Shop' }
    },
    localizedProgramName: {
      defaultValue: { language: 'fr', value: `5 Visites = ${rewardLabel}` }
    }
  };

  if (Array.isArray(locations) && locations.length > 0) {
    payload.locations = locations
      .filter((loc) => loc && Number.isFinite(Number(loc.latitude)) && Number.isFinite(Number(loc.longitude)))
      .map((loc) => ({
        latitude: Number(loc.latitude),
        longitude: Number(loc.longitude)
      }));
  }

  return payload;
};

const sanitizeIdPart = (str) => String(str || 'client').replace(/[^a-zA-Z0-9._-]/g, '_');

const buildObjectPayload = ({
  issuerId,
  client,
  salonName = 'Mazagan Barber Shop',
  origin,
  stampsGoal = 5,
  rewardLabel = '1 Cire Offerte'
}) => {
  const classId = `${issuerId}.mazagan_barber_fidelite_v1`;
  const objectSuffix = sanitizeIdPart(`mazagan_${client.code || client.id}`);
  const objectId = `${issuerId}.${objectSuffix}`;
  const stamps = Number(client.stamps) || 0;
  const remaining = Math.max(0, stampsGoal - stamps);
  const isUnlocked = stamps >= stampsGoal || (Number(client.rewardsAvailable) || 0) > 0;

  return {
    id: objectId,
    classId,
    state: 'ACTIVE',
    accountId: client.code || client.id,
    accountName: client.name || 'Client Mazagan',
    loyaltyPoints: {
      label: 'Visites validées',
      balance: {
        string: `${stamps} / ${stampsGoal}`
      }
    },
    secondaryLoyaltyPoints: {
      label: 'Récompense (5 visites)',
      balance: {
        string: isUnlocked ? `🎁 ${rewardLabel} !` : `Encore ${remaining} visite(s)`
      }
    },
    barcode: {
      type: 'QR_CODE',
      value: `${origin}/?fidelity=1&code=${encodeURIComponent(client.code || client.id)}`,
      alternateText: client.code || client.id
    },
    textModulesData: [
      {
        id: 'salon_info',
        header: 'SALON HABITUEL',
        body: salonName
      },
      {
        id: 'reward_rule',
        header: 'PROGRAMME FIDÉLITÉ',
        body: `Après ${stampsGoal} visites validées par QR Code, ${rewardLabel} chez Mazagan Barber Shop !`
      }
    ]
  };
};

const ensureLoyaltyClass = async (accessToken, classPayload) => {
  const getRes = await fetch(`${GOOGLE_WALLET_API_BASE}/loyaltyClass/${encodeURIComponent(classPayload.id)}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (getRes.ok) return await getRes.json();

  if (getRes.status === 404) {
    const createRes = await fetch(`${GOOGLE_WALLET_API_BASE}/loyaltyClass`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(classPayload)
    });
    if (!createRes.ok) {
      const txt = await createRes.text();
      throw new Error(`Erreur création LoyaltyClass (${createRes.status}): ${txt}`);
    }
    return await createRes.json();
  }

  const txt = await getRes.text();
  throw new Error(`Erreur lecture LoyaltyClass (${getRes.status}): ${txt}`);
};

const upsertLoyaltyObject = async (accessToken, objectPayload) => {
  const encodedId = encodeURIComponent(objectPayload.id);
  const getRes = await fetch(`${GOOGLE_WALLET_API_BASE}/loyaltyObject/${encodedId}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (getRes.ok) {
    const patchRes = await fetch(`${GOOGLE_WALLET_API_BASE}/loyaltyObject/${encodedId}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        accountName: objectPayload.accountName,
        loyaltyPoints: objectPayload.loyaltyPoints,
        secondaryLoyaltyPoints: objectPayload.secondaryLoyaltyPoints,
        textModulesData: objectPayload.textModulesData,
        state: 'ACTIVE'
      })
    });
    if (!patchRes.ok) {
      const txt = await patchRes.text();
      throw new Error(`Erreur mise à jour LoyaltyObject (${patchRes.status}): ${txt}`);
    }
    return await patchRes.json();
  }

  if (getRes.status === 404) {
    const createRes = await fetch(`${GOOGLE_WALLET_API_BASE}/loyaltyObject`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(objectPayload)
    });
    if (!createRes.ok) {
      const txt = await createRes.text();
      throw new Error(`Erreur création LoyaltyObject (${createRes.status}): ${txt}`);
    }
    return await createRes.json();
  }

  const txt = await getRes.text();
  throw new Error(`Erreur lecture LoyaltyObject (${getRes.status}): ${txt}`);
};

const sendWalletPushMessage = async (accessToken, objectId, header, body) => {
  const encodedId = encodeURIComponent(objectId);
  const res = await fetch(`${GOOGLE_WALLET_API_BASE}/loyaltyObject/${encodedId}/addMessage`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      message: {
        id: `msg_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        header: String(header || 'Mazagan Barber Shop').slice(0, 60),
        body: String(body || '').slice(0, 400),
        messageType: 'TEXT_AND_NOTIFY'
      }
    })
  });
  return res.ok;
};

const jsonResponse = (statusCode, bodyObj) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  },
  body: JSON.stringify(bodyObj)
});

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { ok: true });
  }

  const creds = getCredentials();

  // Status check endpoint (GET)
  if (event.httpMethod === 'GET') {
    return jsonResponse(200, {
      configured: creds.isConfigured,
      merchantId: creds.merchantId,
      issuerId: creds.issuerId,
      hasIssuerId: Boolean(creds.issuerId),
      hasServiceAccount: Boolean(creds.clientEmail && creds.privateKey),
      missing: [
        !creds.issuerId ? 'GOOGLE_WALLET_ISSUER_ID' : null,
        !(creds.clientEmail && creds.privateKey) ? 'GOOGLE_WALLET_SERVICE_ACCOUNT_JSON' : null
      ].filter(Boolean)
    });
  }

  if (!creds.isConfigured) {
    return jsonResponse(200, {
      ok: false,
      configured: false,
      merchantId: creds.merchantId,
      issuerId: creds.issuerId,
      missing: [
        !creds.issuerId ? 'GOOGLE_WALLET_ISSUER_ID' : null,
        !(creds.clientEmail && creds.privateKey) ? 'GOOGLE_WALLET_SERVICE_ACCOUNT_JSON' : null
      ].filter(Boolean),
      message:
        'ID Émetteur enregistré (3388000000023254660). Ajoutez GOOGLE_WALLET_SERVICE_ACCOUNT_JSON dans Netlify pour activer le lien officiel Google Wallet.'
    });
  }

  try {
    const body = JSON.parse(event.body || '{}');
    const action = body.action || 'create_save_link';
    const origin = (body.origin || event.headers?.origin || 'https://mazagan.netlify.app').replace(/\/$/, '');
    const rewardLabel = body.rewardLabel || '1 Cire Offerte';
    const stampsGoal = Number(body.stampsGoal) || 5;

    const accessToken = await getGoogleAccessToken(creds.clientEmail, creds.privateKey);
    const classPayload = buildClassPayload({
      issuerId: creds.issuerId,
      origin,
      rewardLabel,
      locations: body.locations || []
    });

    await ensureLoyaltyClass(accessToken, classPayload);

    if (action === 'create_save_link') {
      const client = body.client;
      if (!client) return jsonResponse(400, { ok: false, message: 'Client manquant' });

      const objectPayload = buildObjectPayload({
        issuerId: creds.issuerId,
        client,
        salonName: body.salonName || 'Mazagan Barber Shop',
        origin,
        stampsGoal,
        rewardLabel
      });

      await upsertLoyaltyObject(accessToken, objectPayload);

      const now = Math.floor(Date.now() / 1000);
      const saveJwt = signJwtRS256(
        {
          iss: creds.clientEmail,
          aud: 'google',
          typ: 'savetowallet',
          iat: now,
          origins: [origin],
          payload: {
            loyaltyObjects: [{ id: objectPayload.id }]
          }
        },
        creds.privateKey
      );

      return jsonResponse(200, {
        ok: true,
        configured: true,
        objectId: objectPayload.id,
        saveUrl: `https://pay.google.com/gp/v/save/${saveJwt}`
      });
    }

    if (action === 'sync_pass') {
      const client = body.client;
      if (!client) return jsonResponse(400, { ok: false, message: 'Client manquant' });

      const objectPayload = buildObjectPayload({
        issuerId: creds.issuerId,
        client,
        salonName: body.salonName || 'Mazagan Barber Shop',
        origin,
        stampsGoal,
        rewardLabel
      });

      await upsertLoyaltyObject(accessToken, objectPayload);

      let notified = false;
      if (body.notifyHeader && body.notifyBody) {
        notified = await sendWalletPushMessage(accessToken, objectPayload.id, body.notifyHeader, body.notifyBody);
      }

      return jsonResponse(200, {
        ok: true,
        configured: true,
        objectId: objectPayload.id,
        notified
      });
    }

    if (action === 'broadcast_push') {
      const clients = Array.isArray(body.clients) ? body.clients : [];
      let delivered = 0;

      for (const client of clients) {
        const objectPayload = buildObjectPayload({
          issuerId: creds.issuerId,
          client,
          salonName: body.salonName || 'Mazagan Barber Shop',
          origin,
          stampsGoal,
          rewardLabel
        });
        try {
          await upsertLoyaltyObject(accessToken, objectPayload);
          const sent = await sendWalletPushMessage(accessToken, objectPayload.id, body.title, body.body);
          if (sent) delivered++;
        } catch {
          // Continue sending to remaining clients
        }
      }

      return jsonResponse(200, {
        ok: true,
        configured: true,
        delivered
      });
    }

    return jsonResponse(400, { ok: false, message: `Action inconnue: ${action}` });
  } catch (err) {
    console.error('Google Wallet function error:', err);
    return jsonResponse(500, {
      ok: false,
      configured: creds.isConfigured,
      message: err.message || 'Erreur API Google Wallet'
    });
  }
};
