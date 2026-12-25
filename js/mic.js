// Micro → texte, sans la reconnaissance vocale du navigateur (absente des applis d'écran d'accueil sur iPhone).
// 1. on enregistre les échantillons bruts ; 2. on fabrique un WAV 16 kHz ici ; 3. le relais le transcrit (Whisper).
import { BIG_PROXY_URL } from './config.js';

export const MAX_SEC = 30;
const RATE = 16000;
export const micSupported = () => !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));

const MSG = {
  NotAllowedError: 'Micro refusé. iPhone : Réglages → Apps → Safari → Micro → Autoriser. Android / PC : icône à gauche de l’adresse → Micro.',
  NotFoundError: 'Aucun micro trouvé sur cet appareil.',
  NotReadableError: 'Le micro est utilisé par une autre appli (appel, dictaphone…). Ferme-la et réessaie.',
};
// À appeler directement dans le « tap » (iPhone l'exige). Rend { stop, cancel }.
export async function startMic({ onLevel, onEnd } = {}) {
  if (!micSupported()) throw new Error('Ce navigateur ne donne pas accès au micro : dicte avec le micro du clavier.');
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  ctx.resume?.();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch (e) { ctx.close?.(); throw new Error(MSG[e.name] || 'Micro indisponible : dicte avec le micro du clavier.'); }
  const chunks = [];
  let n = 0, node = null, ended = false, timer = null;
  const max = MAX_SEC * ctx.sampleRate;
  const release = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    try { node?.disconnect(); } catch { /* */ }
    stream.getTracks().forEach((t) => t.stop());
    ctx.close?.().catch?.(() => {});
  };
  const push = (c) => {
    if (ended || n >= max) return;
    chunks.push(c); n += c.length;
    let p = 0;
    for (let i = 0; i < c.length; i += 8) p = Math.max(p, Math.abs(c[i]));
    onLevel?.(p, n / ctx.sampleRate);
    if (n >= max) onEnd?.();
  };
  try {
    if (ctx.state !== 'running') await ctx.resume();
    const src = ctx.createMediaStreamSource(stream);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    try {
      await ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
      node = new AudioWorkletNode(ctx, 'ff-tap');
      node.port.onmessage = (e) => push(e.data);
    } catch { // vieux navigateurs
      node = ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (e) => push(e.inputBuffer.getChannelData(0).slice(0));
    }
    src.connect(node); node.connect(mute); mute.connect(ctx.destination);
    // le micro doit livrer du son tout de suite ; sinon on le dit au lieu d'attendre pour rien
    await new Promise((res, rej) => {
      const t0 = Date.now();
      const look = () => { if (n > 0) res(); else if (Date.now() - t0 > 3000) rej(new Error('Le micro s’est ouvert mais n’envoie aucun son. Ferme complètement l’appli, rouvre-la et réessaie.')); else timer = setTimeout(look, 50); };
      look();
    });
  } catch (e) { release(); throw e; }
  return {
    cancel: release,
    stop() {
      const rate = ctx.sampleRate;
      release();
      const all = new Float32Array(n);
      let i = 0;
      for (const c of chunks) { all.set(c, i); i += c.length; }
      return toWav(all, rate);
    },
  };
}
// Rééchantillonnage 16 kHz (moyenne par fenêtre), volume remonté si la voix est faible, WAV mono 16 bits
export function toWav(x, rate) {
  const k = rate / RATE, len = Math.floor(x.length / k);
  const y = new Float32Array(len);
  let peak = 0;
  for (let i = 0; i < len; i++) {
    const a = Math.floor(i * k), b = Math.max(a + 1, Math.floor((i + 1) * k));
    let s = 0;
    for (let j = a; j < b; j++) s += x[j] || 0;
    y[i] = s / (b - a);
    peak = Math.max(peak, Math.abs(y[i]));
  }
  const g = peak > 0.001 ? Math.min(20, 0.9 / peak) : 1;
  const buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, y[i] * g)) * 32767, true);
  const u8 = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode(...u8.subarray(i, i + 8192));
  return { b64: btoa(bin), sec: len / RATE, peak };
}

const url = () => BIG_PROXY_URL.replace(/\/$/, '') + '/stt';
const OLD = 'Le relais n’est pas encore prêt pour le vocal : mets à jour worker.js et ajoute la liaison « AI » (README, étape 4.g).';
async function call(method, code, body) {
  if (!BIG_PROXY_URL || !code) throw new Error('Connecte d’abord le Big avec ton code : c’est ton relais qui transcrit.');
  let r;
  try {
    r = await fetch(url(), { method, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', body,
      headers: { 'x-access-code': code, ...(body ? { 'content-type': 'application/json' } : {}) }, signal: AbortSignal.timeout?.(25000) });
  } catch (e) { throw new Error(e?.name === 'TimeoutError' ? 'La transcription met trop de temps : réessaie.' : 'Pas de réseau : dicte avec le micro du clavier.'); }
  if (r.status === 401) throw new Error('Code d’accès refusé par le relais.');
  if (r.status === 404 || r.status === 405 || r.status === 501) throw new Error(OLD);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `Transcription impossible (${r.status}).`);
  return j;
}
export const sttReady = (code) => call('GET', code);
// Phrases que Whisper invente parfois sur du silence
const GHOST = /sous[- ]?titr|amara\.org|merci d.avoir regard|abonnez[- ]vous|radio[- ]canada/i;
export async function transcribe(rec, code) {
  if (rec.sec < 0.4) throw new Error('Trop court : touche le micro, parle, puis touche à nouveau.');
  if (rec.peak < 0.004) throw new Error('Je n’ai entendu que du silence. Vérifie que le micro n’est pas coupé ou couvert.');
  const text = String((await call('POST', code, JSON.stringify({ audio: rec.b64 }))).text || '').trim();
  if (!text || GHOST.test(text)) throw new Error('Je n’ai pas distingué de paroles : rapproche-toi du téléphone et réessaie.');
  return text.slice(0, 1000);
}
