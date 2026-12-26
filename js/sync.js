// Sauvegarde cloud chiffrée via le relais du Big (Cloudflare KV).
// Les données sont chiffrées SUR LE TÉLÉPHONE (AES-256-GCM) avec une clé dérivée de ton code perso :
// le stockage Cloudflare ne contient qu'un bloc illisible sans ce code. Ton lien perso (#acces=CODE) suffit pour tout récupérer ailleurs.
import { BIG_PROXY_URL } from './config.js';
import { b64e, b64d } from './store.js';

const enc = new TextEncoder(), dec = new TextDecoder();
let cache = { code: null, key: null };

export const syncAvailable = (db) => !!(BIG_PROXY_URL && db?.settings.accessCode);
const endpoint = () => BIG_PROXY_URL.replace(/\/$/, '') + '/sync';

async function keyFor(code) {
  if (cache.code === code) return cache.key;
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('fonte-foulee-sync-v1'), iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  cache = { code, key };
  return key;
}
// Copie sans secrets (clé API, code d'accès, séance en cours).
function cloudCopy(db) {
  const c = JSON.parse(JSON.stringify(db));
  c.settings.aiKey = '';
  c.settings.accessCode = '';
  return c;
}
async function call(method, code, body) {
  const r = await fetch(endpoint(), {
    method, body, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    headers: { 'x-access-code': code, ...(body ? { 'content-type': 'application/json' } : {}) },
    signal: AbortSignal.timeout?.(20000),
  });
  if (r.status === 404) return null;
  if (r.status === 501) throw new Error('Sauvegarde cloud pas encore activée sur le relais (KV « SYNC »).');
  if (r.status === 401) throw new Error('Code d’accès refusé.');
  if (r.status === 429) throw new Error('Trop d’envois : la sauvegarde reprendra plus tard.');
  if (!r.ok) throw new Error(`Erreur de synchro (${r.status})`);
  return r.json();
}
export async function push(db) {
  const code = db.settings.accessCode;
  const savedAt = db.meta.updatedAt || Date.now();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(code), enc.encode(JSON.stringify(cloudCopy(db)))));
  await call('PUT', code, JSON.stringify({ v: 1, savedAt, iv: b64e(iv), ct: b64e(ct) }));
  return savedAt;
}
// Renvoie { savedAt, data } ou null s'il n'y a pas encore de sauvegarde.
export async function pull(code) {
  const j = await call('GET', code);
  if (!j) return null;
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(j.iv) }, await keyFor(code), b64d(j.ct));
  return { savedAt: Number(j.savedAt) || 0, data: JSON.parse(dec.decode(pt)) };
}
