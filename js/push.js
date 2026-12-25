// Notifications (Web Push) via le relais du Big.
// Le relais envoie : le bilan du dimanche soir et les rappels de pesée, même appli fermée.
// iPhone : uniquement depuis l'appli AJOUTÉE À L'ÉCRAN D'ACCUEIL (iOS 16.4 ou plus récent).
import { BIG_PROXY_URL } from './config.js';

const base = () => BIG_PROXY_URL.replace(/\/$/, '') + '/push';
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function api(method, path, code, body) {
  const r = await fetch(base() + path, {
    method, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    headers: { 'x-access-code': code, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout?.(20000),
  });
  if (r.status === 501) throw new Error('Notifications pas encore activées sur le relais (mets à jour le worker et le KV).');
  if (r.status === 401) throw new Error('Code d’accès refusé.');
  if (!r.ok) throw new Error(`Erreur notifications (${r.status})`);
  return r.json();
}
function b64uToBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
const sameKey = (sub, key) => {
  const a = sub.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
  const b = b64uToBytes(key);
  return a && a.length === b.length && a.every((x, i) => x === b[i]);
};
async function currentSub() {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
export async function enable(code, schedule) {
  if (!pushSupported()) throw new Error(isIOS() ? 'Ajoute d’abord l’appli à l’écran d’accueil, puis ouvre-la depuis son icône.' : 'Ce navigateur ne gère pas les notifications.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications refusées : autorise-les dans les réglages du téléphone.');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api('GET', '/key', code);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
  await api('PUT', '/sub', code, { sub: sub.toJSON(), ...schedule });
}
export async function update(code, schedule) {
  const sub = await currentSub();
  if (!sub) return false;
  await api('PUT', '/sub', code, { sub: sub.toJSON(), ...schedule });
  return true;
}
export async function disable(code) {
  const sub = await currentSub();
  if (!sub) return;
  try { await api('DELETE', '/sub', code, { endpoint: sub.endpoint }); } catch { /* déjà supprimé */ }
  await sub.unsubscribe();
}
export async function test(code, delay = 0) {
  const sub = await currentSub();
  if (!sub) throw new Error('Notifications non activées sur ce téléphone.');
  return api('POST', '/test', code, { endpoint: sub.endpoint, ...(delay ? { delay } : {}) });
}
// Diagnostic : état local + ce que le relais connaît de ce téléphone
export async function diagnose(code) {
  const out = { supported: pushSupported(), ios: isIOS(), standalone: isStandalone(), perm: 'Notification' in window ? Notification.permission : 'indisponible', sub: false, relay: null, err: null };
  try { const s = await currentSub(); out.sub = !!s; if (s && code) out.relay = await api('POST', '/status', code, { endpoint: s.endpoint }); }
  catch (e) { out.err = e.message; }
  return out;
}
