// Le Big — relais sécurisé (Cloudflare Worker, gratuit).
//  • POST /       → transmet les questions du Big à l'API Claude (la clé reste cachée ici)
//  • GET/PUT /sync → sauvegarde cloud chiffrée de chaque personne (Cloudflare KV)
//  • /push/*       → notifications (bilan du dimanche, rappels de pesée), envoyées par le Cron Trigger
//                    « * * * * * » (Settings → Triggers → Cron Triggers)
//  • GET/POST /stt → mode vocal : transcrit un court enregistrement (Workers AI, Whisper). Rien n'est gardé.
//
// Variables (Settings → Variables and Secrets) :
//   ANTHROPIC_API_KEY  (Secret)  ta clé sk-ant-...
//   ACCESS_CODES       (Secret)  codes autorisés séparés par des virgules
//   ALLOWED_ORIGIN     (Texte)   ex. "https://ton-pseudo.github.io" (sans / à la fin)
// Liaison (Bindings → KV namespace) pour la sauvegarde cloud :
//   SYNC               → un espace KV, par ex. « fonte-sync »
// Liaison (Bindings → Workers AI) pour le mode vocal :
//   AI                 → Workers AI (offre gratuite)
//
// Les sauvegardes sont chiffrées sur le téléphone : ce relais ne voit qu'un bloc illisible.

const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];
const MAX_BODY = 60000;          // question au Big (octets)
const MAX_BODY_IMG = 4_500_000;  // import d'une séance en photo (images compressées par l'appli)
const MAX_BACKUP = 4_000_000;    // sauvegarde (octets)
const MAX_AUDIO = 1_400_000;     // ~30 s de voix (WAV 16 kHz mono, en base64)
const STT_HINT = 'Séance de musculation. Série 1, 8 reps, 40 kg, 2 en réserve. Tractions pronation, développé couché haltères, élévations latérales, soulevé de terre, dips lesté, élastique, superset.';
const MAX_TOKENS = 1600;
const MAX_TOKENS_IMPORT = 4000;  // transcription d'un carnet (plusieurs séances)
// Messages acceptés : texte, et images JPEG / PNG / WebP (3 max). Tout le reste est refusé.
function cleanMessages(list) {
  let imgs = 0;
  const out = [];
  for (const m of list.slice(0, 4)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return null;
    if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content.slice(0, 60000) }); continue; }
    if (!Array.isArray(m.content)) return null;
    const parts = [];
    for (const c of m.content.slice(0, 6)) {
      if (c?.type === 'text' && typeof c.text === 'string') parts.push({ type: 'text', text: c.text.slice(0, 60000) });
      else if (c?.type === 'image' && c.source?.type === 'base64' && ['image/jpeg', 'image/png', 'image/webp'].includes(c.source.media_type)
        && typeof c.source.data === 'string' && /^[A-Za-z0-9+/=]+$/.test(c.source.data) && ++imgs <= 3 && m.role === 'user') {
        parts.push({ type: 'image', source: { type: 'base64', media_type: c.source.media_type, data: c.source.data } });
      } else return null;
    }
    out.push({ role: m.role, content: parts });
  }
  return out.length ? out : null;
}

function safeEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
// ---------------------------------------------------------------- Web Push
const te = new TextEncoder();
const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const concat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
// Clés VAPID générées automatiquement au premier usage et gardées dans le KV.
export async function vapidKeys(kv) {
  const got = await kv.get('vapid', 'json');
  if (got) return got;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const v = { publicKey: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))), privateJwk: await crypto.subtle.exportKey('jwk', kp.privateKey) };
  await kv.put('vapid', JSON.stringify(v));
  return v;
}
export async function vapidHeader(endpoint, v, contact) {
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })));
  const key = await crypto.subtle.importKey('jwk', v.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(`${head}.${claims}`)));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${v.publicKey}`;
}
// Chiffrement du message (RFC 8291, aes128gcm) : seul le téléphone destinataire peut le lire.
export async function encryptPayload(sub, text) {
  const uaPub = fromB64u(sub.keys.p256dh), auth = fromB64u(sub.keys.auth);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(te.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(te.encode(text), new Uint8Array([2]))));
  const header = concat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPub.length]), asPub); // rs = 4096
  return concat(header, ct);
}
async function sendPush(env, sub, msg) {
  const v = await vapidKeys(env.SYNC);
  const body = await encryptPayload(sub, JSON.stringify(msg));
  const r = await fetch(sub.endpoint, {
    method: 'POST', body,
    headers: { Authorization: await vapidHeader(sub.endpoint, v, (env.ALLOWED_ORIGIN || '').replace(/\/$/, '')), TTL: '43200', Urgency: 'normal',
      'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream' },
  });
  return r.status;
}
const MSG = {
  bilan: { title: '📊 Ton bilan de la semaine est prêt', body: 'Muscles travaillés, séries, rangs gagnés : touche pour voir.', go: 'bilan' },
  peser: { title: '⚖️ Jour de pesée', body: 'Poids + tour de taille, le matin à jeun.', go: 'peser' },
  test: { title: '🔔 Ça marche !', body: 'Les notifications de Fonte & Foulée sont actives.', go: '' },
  test1: { title: '⏱️ Test dans 1 minute : réussi', body: 'Le relais envoie bien les rappels programmés. Tes pesées arriveront à l’heure.', go: '' },
};
const validTime = (t) => (typeof t === 'string' && /^\d{2}:\d{2}$/.test(t) ? t : null);
function cleanSub(b, owner) {
  const s = b?.sub;
  if (!s || typeof s.endpoint !== 'string' || !/^https:\/\/[^\s]{10,1000}$/.test(s.endpoint)) return null;
  if (typeof s.keys?.p256dh !== 'string' || typeof s.keys?.auth !== 'string' || s.keys.p256dh.length > 200 || s.keys.auth.length > 50) return null;
  let tz = typeof b.tz === 'string' ? b.tz.slice(0, 60) : 'Europe/Paris';
  try { new Intl.DateTimeFormat('fr', { timeZone: tz }); } catch { tz = 'Europe/Paris'; }
  const days = Array.isArray(b.weigh?.days) ? [...new Set(b.weigh.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [];
  return {
    owner, endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, tz,
    weekly: { on: b.weekly?.on === true, time: validTime(b.weekly?.time) || '19:00' },
    weigh: { on: b.weigh?.on === true, days, time: validTime(b.weigh?.time) || '08:00' },
  };
}
// Heure locale de l'abonné : [jour de la semaine 0-6, minutes depuis minuit]
function localNow(tz, now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return [['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday), Number(parts.hour) * 60 + Number(parts.minute)];
}
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
// Fenêtre de 15 min : avec un cron toutes les minutes, le rappel part à la minute près ;
// si un passage saute (ou si le cron est encore réglé sur 15 min), il est rattrapé. Pas de doublon : voir « sent: ».
const inWindow = (cur, t) => cur >= toMin(t) && cur < toMin(t) + 15;
const localDate = (tz, now) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export function dueMessages(sub, now = new Date()) {
  const [wd, cur] = localNow(sub.tz, now);
  const out = [];
  if (sub.weekly.on && wd === 0 && inWindow(cur, sub.weekly.time)) out.push('bilan');
  if (sub.weigh.on && sub.weigh.days.includes(wd) && inWindow(cur, sub.weigh.time)) out.push('peser');
  return out;
}
async function sha256(s) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  // Cron Trigger (toutes les minutes, « * * * * * ») : envoie les notifications prévues à cette heure-ci.
  // Chaque rappel envoyé est noté (clé « sent: », effacée seule après 2 jours) : un seul envoi par rappel et par jour.
  async scheduled(event, env, ctx) {
    if (!env.SYNC) return;
    const subs = (await env.SYNC.get('push:subs', 'json')) || [];
    const now = new Date(event.scheduledTime || Date.now());
    const gone = new Set();
    for (const s of subs) {
      const due = dueMessages(s, now);
      if (!due.length) continue;
      const id = (await sha256(s.endpoint)).slice(0, 24);
      const day = localDate(s.tz, now);
      for (const k of due) {
        const key = `sent:${id}:${k}:${day}`;
        if (await env.SYNC.get(key)) continue;
        try {
          const st = await sendPush(env, s, MSG[k]);
          if (st === 404 || st === 410) gone.add(s.endpoint);
          else if (st >= 200 && st < 300) await env.SYNC.put(key, '1', { expirationTtl: 172800 });
        } catch { /* on réessaiera à la prochaine minute */ }
      }
    }
    if (gone.size) await env.SYNC.put('push:subs', JSON.stringify(subs.filter((x) => !gone.has(x.endpoint))));
    // Tests « dans 1 minute » demandés depuis l'appli (Outils développeur)
    const tests = (await env.SYNC.get('push:tests', 'json')) || [];
    if (tests.length) {
      const due = tests.filter((x) => x.at <= now.getTime() + 5000);
      for (const t of due) {
        const s = subs.find((x) => x.endpoint === t.endpoint && x.owner === t.owner);
        if (s) { try { await sendPush(env, s, MSG.test1); } catch { /* tant pis */ } }
      }
      if (due.length) await env.SYNC.put('push:tests', JSON.stringify(tests.filter((x) => !due.includes(x))));
    }
    // Heure du dernier passage (au plus une écriture par heure, pour rester dans le gratuit)
    if (now.getUTCMinutes() === 0 || !(await env.SYNC.get('cron:last'))) await env.SYNC.put('cron:last', String(now.getTime()), { expirationTtl: 30 * 86400 });
  },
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

    // ---------- Notifications ----------
    if (path.startsWith('/push/')) {
      if (!env.SYNC) return reply(501, { error: { message: 'KV « SYNC » non relié au worker' } });
      const owner = await sha256(code);
      if (path === '/push/key' && req.method === 'GET') return reply(200, { key: (await vapidKeys(env.SYNC)).publicKey });
      const raw = await req.text();
      if (raw.length > 5000) return reply(413, { error: { message: 'Trop long' } });
      let b = {};
      try { b = raw ? JSON.parse(raw) : {}; } catch { return reply(400, { error: { message: 'JSON invalide' } }); }
      const subs = (await env.SYNC.get('push:subs', 'json')) || [];
      if (path === '/push/sub' && req.method === 'PUT') {
        const s = cleanSub(b, owner);
        if (!s) return reply(400, { error: { message: 'Abonnement invalide' } });
        const others = subs.filter((x) => x.endpoint !== s.endpoint);
        if (others.filter((x) => x.owner === owner).length >= 5 || others.length >= 40) return reply(429, { error: { message: 'Trop d’appareils' } });
        await env.SYNC.put('push:subs', JSON.stringify([...others, s]));
        return reply(200, { ok: true });
      }
      if (path === '/push/sub' && req.method === 'DELETE') {
        await env.SYNC.put('push:subs', JSON.stringify(subs.filter((x) => !(x.endpoint === b.endpoint && x.owner === owner))));
        return reply(200, { ok: true });
      }
      if (path === '/push/status' && req.method === 'POST') {
        const s = subs.find((x) => x.endpoint === b.endpoint && x.owner === owner);
        const last = Number(await env.SYNC.get('cron:last')) || null;
        return reply(200, { known: !!s, devices: subs.filter((x) => x.owner === owner).length, lastCron: last,
          schedule: s ? { tz: s.tz, weigh: s.weigh, weekly: s.weekly } : null });
      }
      if (path === '/push/test' && req.method === 'POST') {
        const s = subs.find((x) => x.endpoint === b.endpoint && x.owner === owner);
        if (!s) return reply(404, { error: { message: 'Abonnement introuvable : réactive les notifications' } });
        if (b.delay === 60) { // test « dans 1 minute » : envoyé par le cron (vérifie toute la chaîne)
          const tests = ((await env.SYNC.get('push:tests', 'json')) || []).filter((x) => x.endpoint !== s.endpoint && x.at > Date.now() - 6e5).slice(-20);
          tests.push({ endpoint: s.endpoint, owner, at: Date.now() + 60000 });
          await env.SYNC.put('push:tests', JSON.stringify(tests));
          return reply(200, { ok: true, at: Date.now() + 60000 });
        }
        const st = await sendPush(env, s, MSG.test);
        return st < 300 ? reply(200, { ok: true }) : reply(502, { error: { message: `Service de notification : ${st}` } });
      }
      return reply(405, { error: { message: 'Méthode non autorisée' } });
    }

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

    // ---------- Mode vocal ----------
    if (path === '/stt') {
      if (!env.AI) return reply(501, { error: { message: 'Liaison Workers AI « AI » manquante sur le worker' } });
      if (req.method === 'GET') return reply(200, { ready: true });
      if (req.method !== 'POST') return reply(405, { error: { message: 'Méthode non autorisée' } });
      const raw = await req.text();
      if (raw.length > MAX_AUDIO) return reply(413, { error: { message: 'Enregistrement trop long (30 s max)' } });
      let audio;
      try { audio = JSON.parse(raw).audio; } catch { return reply(400, { error: { message: 'JSON invalide' } }); }
      if (typeof audio !== 'string' || !audio.startsWith('UklGR') || !/^[A-Za-z0-9+/=]+$/.test(audio)) return reply(400, { error: { message: 'Audio non accepté' } });
      try {
        const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio, language: 'fr', initial_prompt: STT_HINT });
        return reply(200, { text: String(r?.text || '').slice(0, 1000) });
      } catch (e) {
        const quota = /neuron|limit|quota|429/i.test(String(e?.message));
        return reply(502, { error: { message: quota ? 'Quota gratuit de transcription atteint pour aujourd’hui' : 'La transcription a échoué : réessaie' } });
      }
    }

    // ---------- Question au Big ----------
    if (req.method !== 'POST' || path !== '/') return reply(405, { error: { message: 'Méthode non autorisée' } });
    const raw = await req.text();
    if (raw.length > MAX_BODY_IMG) return reply(413, { error: { message: 'Requête trop longue' } });
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: { message: 'JSON invalide' } }); }
    if (!Array.isArray(body.messages) || !body.messages.length) return reply(400, { error: { message: 'Message manquant' } });
    const messages = cleanMessages(body.messages);
    if (!messages) return reply(400, { error: { message: 'Contenu non accepté' } });
    const hasImg = messages.some((m) => Array.isArray(m.content) && m.content.some((c) => c.type === 'image'));
    if (!hasImg && raw.length > MAX_BODY) return reply(413, { error: { message: 'Requête trop longue' } });
    const cap = body.task === 'import' ? MAX_TOKENS_IMPORT : MAX_TOKENS;

    const payload = {
      model: MODELS.includes(body.model) ? body.model : MODELS[0],
      max_tokens: Math.min(cap, Number(body.max_tokens) || MAX_TOKENS),
      system: typeof body.system === 'string' ? body.system.slice(0, 4000) : undefined,
      messages,
    };
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(payload),
    });
    return new Response(r.body, { status: r.status, headers: { ...cors, 'content-type': 'application/json' } });
  },
};
