// Le Big — relais sécurisé vers l'API Claude (Cloudflare Worker, gratuit).
// La clé API est stockée dans les secrets du Worker : elle n'apparaît JAMAIS dans le code ni sur GitHub.
// Variables à créer dans Cloudflare (Settings → Variables and Secrets) :
//   ANTHROPIC_API_KEY  (Secret)  ta clé sk-ant-...
//   ACCESS_CODES       (Secret)  codes autorisés séparés par des virgules, ex. "lucas-7Gk2pQ9x,pote-Vb4mT8zr"
//   ALLOWED_ORIGIN     (Texte)   l'adresse de ton site, ex. "https://ton-pseudo.github.io" (sans / à la fin)

const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];
const MAX_BODY = 60000;   // octets
const MAX_TOKENS = 1600;  // plafond de longueur des réponses (= plafond de coût par question)

function safeEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export default {
  async fetch(req, env) {
    const allowed = (env.ALLOWED_ORIGIN || '').replace(/\/$/, '');
    const cors = {
      'Access-Control-Allow-Origin': allowed,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, x-access-code',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const reply = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'content-type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply(405, { error: { message: 'Méthode non autorisée' } });
    if (!allowed || req.headers.get('Origin') !== allowed) return reply(403, { error: { message: 'Origine non autorisée' } });

    const code = req.headers.get('x-access-code') || '';
    const codes = (env.ACCESS_CODES || '').split(',').map((s) => s.trim()).filter((s) => s.length >= 8);
    if (!code || !codes.some((c) => safeEqual(c, code))) return reply(401, { error: { message: 'Code d’accès invalide' } });

    const raw = await req.text();
    if (raw.length > MAX_BODY) return reply(413, { error: { message: 'Requête trop longue' } });
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: { message: 'JSON invalide' } }); }
    if (!Array.isArray(body.messages) || !body.messages.length) return reply(400, { error: { message: 'Message manquant' } });

    // On ne relaie que ce qui est nécessaire, avec des limites fixées ici (pas par le téléphone).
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
