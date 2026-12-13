// Le Big — relais sécurisé (Cloudflare Worker, gratuit).
//  • POST /       → transmet les questions du Big à l'API Claude (la clé reste cachée ici)
//  • GET/PUT /sync → sauvegarde cloud chiffrée de chaque personne (Cloudflare KV)
//
// Variables (Settings → Variables and Secrets) :
//   ANTHROPIC_API_KEY  (Secret)  ta clé sk-ant-...
//   ACCESS_CODES       (Secret)  codes autorisés séparés par des virgules
//   ALLOWED_ORIGIN     (Texte)   ex. "https://ton-pseudo.github.io" (sans / à la fin)
// Liaison (Bindings → KV namespace) pour la sauvegarde cloud :
//   SYNC               → un espace KV, par ex. « fonte-sync »
//
// Les sauvegardes sont chiffrées sur le téléphone : ce relais ne voit qu'un bloc illisible.

const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];
const MAX_BODY = 60000;          // question au Big (octets)
const MAX_BACKUP = 4_000_000;    // sauvegarde (octets)
const MAX_TOKENS = 1600;

function safeEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
async function sha256(s) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    const allowed = (env.ALLOWED_ORIGIN || '').replace(/\/$/, '');
    const cors = {
      'Access-Control-Allow-Origin': allowed,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, x-access-code',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const reply = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
    const path = new URL(req.url).pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!allowed || req.headers.get('Origin') !== allowed) return reply(403, { error: { message: 'Origine non autorisée' } });

    const code = req.headers.get('x-access-code') || '';
    const codes = (env.ACCESS_CODES || '').split(',').map((s) => s.trim()).filter((s) => s.length >= 8);
    if (!code || !codes.some((c) => safeEqual(c, code))) return reply(401, { error: { message: 'Code d’accès invalide' } });

    // ---------- Sauvegarde cloud ----------
    if (path === '/sync') {
      if (!env.SYNC) return reply(501, { error: { message: 'KV « SYNC » non relié au worker' } });
      const key = 'backup:' + (await sha256(code)); // une sauvegarde par code
      if (req.method === 'GET') {
        const v = await env.SYNC.get(key);
        return v ? new Response(v, { status: 200, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } })
          : reply(404, { error: { message: 'Aucune sauvegarde' } });
      }
      if (req.method === 'PUT') {
        const raw = await req.text();
        if (raw.length > MAX_BACKUP) return reply(413, { error: { message: 'Sauvegarde trop volumineuse' } });
        let j;
        try { j = JSON.parse(raw); } catch { return reply(400, { error: { message: 'JSON invalide' } }); }
        if (typeof j.iv !== 'string' || typeof j.ct !== 'string' || !Number.isFinite(j.savedAt)) return reply(400, { error: { message: 'Format invalide' } });
        await env.SYNC.put(key, JSON.stringify({ v: 1, savedAt: j.savedAt, iv: j.iv, ct: j.ct }));
        return reply(200, { ok: true, savedAt: j.savedAt });
      }
      return reply(405, { error: { message: 'Méthode non autorisée' } });
    }

    // ---------- Question au Big ----------
    if (req.method !== 'POST' || path !== '/') return reply(405, { error: { message: 'Méthode non autorisée' } });
    const raw = await req.text();
    if (raw.length > MAX_BODY) return reply(413, { error: { message: 'Requête trop longue' } });
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: { message: 'JSON invalide' } }); }
    if (!Array.isArray(body.messages) || !body.messages.length) return reply(400, { error: { message: 'Message manquant' } });

    const payload = {
      model: MODELS.includes(body.model) ? body.model : MODELS[0],
      max_tokens: Math.min(MAX_TOKENS, Number(body.max_tokens) || MAX_TOKENS),
      system: typeof body.system === 'string' ? body.system.slice(0, 4000) : undefined,
      messages: body.messages.slice(0, 4),
    };
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(payload),
    });
    return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } });
  },
};
