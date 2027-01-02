// Stockage local (localStorage) avec chiffrement optionnel AES-GCM 256.
// Aucune donnée n'est envoyée à un serveur : tout reste sur le téléphone.
import { mobClean } from './mobil.js';
import { cleanPerso } from './perso.js';
import { MUSCLES, EQUIP, GRIPS, WIDTHS, STYLES, LEGACY, MEASURES, COLORS, OLD_COLORS, SPRINT_TYPES, STARTS, FORM_TAGS, ALL_ZONES, RUN_KINDS } from './logic.js';
import { IDS as FOOD_IDS, QUESTIONS as FOOD_Q } from './nutri.js';

const KP = 'ff:data', KE = 'ff:enc', KC = 'ff:corrupt';
const ITER = 600000; // PBKDF2-SHA256, recommandation OWASP
let db = null, key = null, salt = null, chain = Promise.resolve();

const st = () => { try { return window.localStorage; } catch { return null; } };
export const defaultDb = () => ({
  v: 1, profiles: [], active: null, weights: [], measures: [], customEx: [], exPrefs: {},
  workouts: [], activeWorkout: null, sprints: [], coachLog: [], bigPlans: [], debriefs: [], calib: [],
  meta: { updatedAt: 0, syncedAt: 0 },
  settings: { rest: 90, aiKey: '', accessCode: '', aiModel: 'claude-sonnet-5-5', askFeel: true, pace: 'standard', prefill: 'prog', tutoDone: false,
    achSeen: null, achLog: [], notifSeenAt: 0, bigTone: 'tacleur', theme: 'auto', bands: [], bigAnim: true, notifAsk: false, lastExport: 0, voice: false },
  trash: [], meals: [], mobProgs: [], mobLogs: [], water: [],
});

export function storageOK() {
  try { const s = st(); s.setItem('ff:t', '1'); s.removeItem('ff:t'); return true; } catch { return false; }
}
export function hasLock() { try { return !!st()?.getItem(KE); } catch { return false; } }
export const isEncrypted = () => !!key;

export function loadPlain() {
  let raw = null;
  try { raw = st()?.getItem(KP); } catch { /* stockage indisponible */ }
  if (!raw) return (db = defaultDb());
  try { db = sanitize(JSON.parse(raw)); } catch { try { st().setItem(KC, raw); } catch { /* */ } db = defaultDb(); }
  return db;
}

// ---------- Crypto ----------
const enc = new TextEncoder(), dec = new TextDecoder();
export function b64e(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
export function b64d(s) { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
async function derive(pin, s, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: s, iterations: iter, hash: 'SHA-256' }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function unlock(pin) {
  const e = JSON.parse(st().getItem(KE));
  const iter = Math.min(5e6, Math.max(100000, Number(e.iter) || ITER));
  const s = b64d(e.salt);
  const k = await derive(pin, s, iter);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(e.iv) }, k, b64d(e.ct)); // échoue si mauvais code
  db = sanitize(JSON.parse(dec.decode(pt)));
  key = k; salt = s;
  return db;
}
async function write() {
  const s = st();
  if (!s || !db) return;
  const json = JSON.stringify(db);
  if (key) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(json)));
    s.setItem(KE, JSON.stringify({ v: 1, iter: ITER, salt: b64e(salt), iv: b64e(iv), ct: b64e(ct) }));
    s.removeItem(KP);
  } else {
    s.setItem(KP, json);
  }
}
export function save() {
  chain = chain.then(write).catch((err) => {
    console.error(err);
    window.dispatchEvent(new CustomEvent('ff:saveerror'));
  });
  return chain;
}
export async function enableLock(pin) {
  salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(pin, salt);
  await save();
}
export async function disableLock() {
  key = null; salt = null;
  await save();
  st()?.removeItem(KE);
}
export function wipe() {
  const s = st();
  [KP, KE, KC].forEach((k) => s?.removeItem(k));
  key = null; salt = null;
  db = defaultDb();
  return db;
}
export function replace(newDb) { db = newDb; return save(); }

// ---------- Validation stricte (chargement & import) ----------
const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, min, max) => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const int = (v, min, max) => { const n = num(v, min, max); return n == null ? null : Math.round(n); };
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const id = (v) => (typeof v === 'string' && /^[a-zA-Z0-9-]{1,48}$/.test(v) ? v : null);
const arr = (v, fn, max = 20000) => (Array.isArray(v) ? v.slice(0, max).map(fn).filter((x) => x != null) : []);
const oneOf = (v, list, def) => (list.includes(v) ? v : def);

function cleanSet(s) {
  if (!s || typeof s !== 'object') return null;
  const band = str(s.band, 24).trim();
  return { kg: num(s.kg, -300, 1000), reps: int(s.reps, 0, 1000), rpe: num(s.rpe, 5, 10), done: s.done === true, ...(band ? { band } : {}), ...(s.t === 'w' || s.t === 'd' ? { t: s.t } : {}) };
}
function cleanReady(r) {
  const level = int(r?.level, 1, 5);
  return level ? { level, tags: Array.isArray(r.tags) ? [...new Set(r.tags.filter((t) => FORM_TAGS.includes(t)))] : [] } : null;
}
// Exos dont l'ancienne préférence « charge par bras » devient « unilatéral »
let uniLegacy = new Set();
// Alimentation : réponses du profil de départ (valeurs fermées uniquement)
const cleanFood = (f) => {
  if (!f || typeof f !== 'object') return null;
  const r = {};
  for (const [k, , opts] of FOOD_Q) if (opts.some(([v]) => v === f[k])) r[k] = f[k];
  return Object.keys(r).length ? r : null;
};
const bwEquip = (e) => (e === 'lest' || e === 'assiste' ? 'pdc' : e);
function cleanVariant(v) {
  if (!v || typeof v !== 'object') return {};
  const o = {};
  if (EQUIP[v.equip]) o.equip = v.equip;
  if (GRIPS[v.grip]) o.grip = v.grip;
  if (WIDTHS[v.width]) o.width = v.width;
  if (STYLES[v.style]) o.style = v.style;
  if (v.uni === true) o.uni = true;
  const m = str(v.machine, 40).trim();
  if (m) o.machine = m;
  return o;
}
const pressMove = (exId, equip, width) => (equip !== 'machine' ? null : exId === 'p-incline-db' ? 'inclinee' : exId === 'p-bench' ? (width === 'large' ? 'wide' : 'horizontale') : null);
function cleanWorkout(w) {
  if (!w || typeof w !== 'object') return null;
  const i = id(w.id), pid = id(w.pid), d = date(w.date);
  if (!i || !pid || !d) return null;
  return {
    id: i, pid, date: d, start: num(w.start, 0, 1e14) ?? Date.now(), end: num(w.end, 0, 1e14),
    name: str(w.name, 60), notes: str(w.notes, 1000),
    readiness: cleanReady(w.readiness),
    mode: w.mode === 'free' ? 'free' : 'prog',
    ...(w.past === true ? { past: true, dur: int(w.dur, 5, 600) ?? 60 } : {}),
    items: arr(w.items, (it) => {
      const ex = id(it?.exId);
      if (!ex) return null;
      const g = typeof it.group === 'string' && /^[a-z0-9]{1,12}$/.test(it.group) ? it.group : null;
      let exId = ex, variant = cleanVariant(it.variant);
      if (uniLegacy.has(exId) && !it.variant) variant.uni = true;
      if (LEGACY[exId]) { variant = { ...LEGACY[exId][1], ...variant }; exId = LEGACY[exId][0]; }
      // v2.0 : développé couché / incliné « machine » → Presse pectoraux
      const mv = pressMove(exId, variant.equip, variant.width);
      if (mv) { exId = 'p-chest-press'; variant.style = mv; delete variant.width; }
      // v2.2 : leg curl assis / couché (l'ancien nom de machine « couché » devient un vrai choix)
      if (exId === 'p-legcurl' && !variant.style && variant.machine && /couch|allong|assis/i.test(variant.machine)) { variant.style = /assis/i.test(variant.machine) ? 'assis' : 'couche'; delete variant.machine; }
      const note = str(it.note, 300).trim();
      let sets = arr(it.sets, cleanSet, 50);
      // v1.8 : « lesté » et « assisté » → poids du corps avec charge signée (+ lest, − aide)
      if (variant.equip === 'assiste') { sets = sets.map((x) => ({ ...x, kg: x.kg == null ? null : -Math.abs(x.kg) })); variant.equip = 'pdc'; }
      else if (variant.equip === 'lest') variant.equip = 'pdc';
      return { exId, variant, sets, ...(g ? { group: g } : {}), ...(note ? { note } : {}), ...(typeof it.ask === 'boolean' ? { ask: it.ask } : {}) };
    }, 40),
  };
}
const cleanPrefs = (p) => {
  const repMin = int(p?.repMin, 1, 50) ?? 8;
  const r = { repMin, repMax: Math.max(repMin, int(p?.repMax, 1, 100) ?? 12) };
  const inc = num(p?.inc, 0, 50);
  if (inc != null) r.inc = inc;
  return r;
};
// Réglages d'un exo de la bibliothèque : progression + nom affiché + matériels / prises ajoutés
const cleanPresetPrefs = (p) => {
  const r = {};
  if (p?.repMin != null || p?.repMax != null || p?.inc != null) Object.assign(r, cleanPrefs(p));
  const n = str(p?.name, 60).trim();
  if (n) r.name = n;
  if (Array.isArray(p?.equips)) { const e = [...new Set(p.equips.map(bwEquip).filter((x) => EQUIP[x]))]; if (e.length) r.equips = e; }
  if (Array.isArray(p?.grips)) { const g = [...new Set(p.grips.filter((x) => GRIPS[x]))]; if (g.length) r.grips = g; }
  return r;
};

const hhmm = (a, n) => { const t = Array.isArray(a) ? [...new Set(a.filter((x) => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)))].sort().slice(0, n) : []; return t.length ? t : null; };
export function sanitize(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('format');
  const d = defaultDb();
  uniLegacy = new Set();
  d.profiles = arr(o.profiles, (p) => {
    const i = id(p?.id), n = str(p?.name, 30).trim();
    if (!i || !n) return null;
    const days = Array.isArray(p.remind?.days)
      ? [...new Set(p.remind.days.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))] : [1, 3, 5];
    return {
      id: i, name: n, sex: p.sex === 'F' ? 'F' : 'M', birth: date(p.birth), height: num(p.height, 100, 250),
      activity: num(p.activity, 1.2, 2) ?? 1.55, color: oneOf(OLD_COLORS[p.color] || p.color, COLORS, COLORS[0]), ...(cleanPerso(p.av) ? { av: cleanPerso(p.av) } : {}),
      ...(Array.isArray(p.won) ? { won: [...new Set(p.won.filter((x) => ['rankB', 'rankA', 'rankS', 'poly', 'rocket', 'runner'].includes(x)))] } : {}),
      remind: { on: p.remind?.on !== false, days, time: /^\d{2}:\d{2}$/.test(p.remind?.time) ? p.remind.time : '08:00' },
      bigNotes: str(p.bigNotes, 1500),
      ...(cleanFood(p.food) ? { food: cleanFood(p.food) } : {}),
      ...(p.mobOff === true ? { mobOff: true } : {}),
      water: { on: p.water?.on === true, goal: int(p.water?.goal, 500, 6000), times: hhmm(p.water?.times, 4) || ['10:30', '14:30', '18:00'] },
      mobRemind: { on: p.mobRemind?.on === true, time: hhmm([p.mobRemind?.time], 1)?.[0] || '18:30' },
      weekly: { on: p.weekly?.on !== false, time: /^\d{2}:\d{2}$/.test(p.weekly?.time) ? p.weekly.time : '19:00' },
    };
  }, 20);
  d.active = id(o.active);
  const seen = new Set();
  const mc = mobClean({ id, date, str, arr });
  d.mobProgs = arr(o.mobProgs, mc.prog, 60);
  d.mobLogs = arr(o.mobLogs, mc.log);
  const wseen = new Set();
  d.water = arr(o.water, (w) => {
    const pid = id(w?.pid), dt = date(w?.date), ml = int(w?.ml, 1, 10000);
    if (!pid || !dt || !ml || wseen.has(pid + dt)) return null;
    wseen.add(pid + dt);
    return { pid, date: dt, ml };
  });
  d.meals = arr(o.meals, (m) => {
    const pid = id(m?.pid), dt = date(m?.date), ok = Array.isArray(m?.ok) ? [...new Set(m.ok.filter((x) => FOOD_IDS.includes(x)))] : [];
    if (!pid || !dt || !ok.length || seen.has(pid + dt)) return null;
    seen.add(pid + dt);
    return { pid, date: dt, ok };
  });
  const cleanWeight = (w) => {
    const i = id(w?.id), pid = id(w?.pid), dt = date(w?.date), kg = num(w?.kg, 20, 400);
    if (!i || !pid || !dt || !kg) return null;
    const tri = (v) => (v === true ? true : v === false ? false : null);
    return { id: i, pid, date: dt, kg, fasted: tri(w.fasted), toilet: tri(w.toilet) };
  };
  d.weights = arr(o.weights, cleanWeight);
  const cleanMeasure = (m) => {
    const i = id(m?.id), pid = id(m?.pid), dt = date(m?.date);
    if (!i || !pid || !dt) return null;
    const r = { id: i, pid, date: dt };
    let any = false;
    for (const [k] of MEASURES) { r[k] = num(m[k], 5, 300); if (r[k] != null) any = true; }
    return any ? r : null;
  };
  d.measures = arr(o.measures, cleanMeasure);
  d.customEx = arr(o.customEx, (e) => {
    const i = id(e?.id), n = str(e?.name, 60).trim();
    if (!i || !n) return null;
    const zone = ALL_ZONES.some((z) => z[0] === e.zone) ? e.zone : null;
    const equip = bwEquip(oneOf(e.equip, Object.keys(EQUIP), 'machine'));
    const equips = Array.isArray(e.equips) ? [...new Set(e.equips.map(bwEquip).filter((x) => EQUIP[x]))].slice(0, 9) : [];
    const grips = Array.isArray(e.grips) ? [...new Set(e.grips.filter((x) => GRIPS[x]))] : [];
    return { id: i, name: n, muscle: oneOf(e.muscle, MUSCLES, 'Autre'), equip, equips: equips.length ? equips : [equip], ...(grips.length ? { grips } : {}),
      custom: true, ...cleanPrefs(e), ...(zone ? { zone } : {}), ...(e.iso === true ? { iso: true } : {}) };
  }, 300);
  if (o.exPrefs && typeof o.exPrefs === 'object') {
    uniLegacy = new Set(Object.keys(o.exPrefs).filter((k) => o.exPrefs[k]?.load === 'bras'));
    for (const k of Object.keys(o.exPrefs).slice(0, 300)) if (id(k)) { const c = cleanPresetPrefs(o.exPrefs[k]); if ((k === 'p-bench' || k === 'p-incline-db') && c.equips) c.equips = c.equips.filter((x) => x !== 'machine'); if (Object.keys(c).length) d.exPrefs[k] = c; }
  }
  // l'ancienne préférence « par bras » des exos perso aussi
  for (const e of Array.isArray(o.customEx) ? o.customEx : []) if (e?.load === 'bras' && id(e.id)) uniLegacy.add(e.id);
  d.workouts = arr(o.workouts, cleanWorkout);
  d.activeWorkout = o.activeWorkout ? cleanWorkout(o.activeWorkout) : null;
  const cleanSprint = (s) => {
    const i = id(s?.id), pid = id(s?.pid), dt = date(s?.date);
    if (!i || !pid || !dt) return null;
    return {
      id: i, pid, date: dt, type: oneOf(s.type, Object.keys(SPRINT_TYPES), 'libre'), title: str(s.title, 60),
      kind: Object.keys(RUN_KINDS).includes(s.kind) ? s.kind : null,
      km: num(s.km, 0, 500), dur: int(s.dur, 1, 86400), elev: int(s.elev, 0, 20000), hr: int(s.hr, 30, 230),
      status: s.status === 'done' ? 'done' : 'planned', warmup: str(s.warmup, 1500), notes: str(s.notes, 1500),
      rpe: int(s.rpe, 1, 10),
      readiness: cleanReady(s.readiness),
      blocks: arr(s.blocks, (b) => {
        const dist = int(b?.dist, 5, 2000), reps = int(b?.reps, 1, 30);
        if (!dist || !reps) return null;
        return {
          dist, reps, int: num(b.int, 50, 100) ?? 90, start: oneOf(b.start, Object.keys(STARTS), 'debout'),
          rest: int(b.rest, 0, 1800), times: Array.isArray(b.times) ? b.times.slice(0, 30).map((t) => num(t, 0.5, 900)) : [],
        };
      }, 20),
    };
  };
  d.sprints = arr(o.sprints, cleanSprint);
  // Corbeille : éléments supprimés gardés 30 jours
  const CLEAN = { w: cleanWorkout, r: cleanSprint, p: cleanWeight, m: cleanMeasure, g: mc.prog, l: mc.log };
  const now = Date.now();
  d.trash = arr(o.trash, (t) => {
    const at = num(t?.at, 0, 1e14);
    if (!CLEAN[t?.t] || !at || now - at > 30 * 864e5) return null;
    const item = CLEAN[t.t](t.item);
    return item ? { t: t.t, at, item } : null;
  }, 500);
  d.bigPlans = arr(o.bigPlans, (b) => {
    const pid = id(b?.pid), wid = id(b?.wid), dt = date(b?.date);
    let exId = id(b?.exId);
    let vk = typeof b?.vk === 'string' && b.vk.length <= 120 ? b.vk : null;
    if (!pid || !exId || !wid || !dt || vk == null) return null;
    const neg = vk.startsWith('assiste|');
    if (neg || vk.startsWith('lest|')) vk = 'pdc|' + vk.split('|').slice(1).join('|');
    const f = vk.split('|'), mv = pressMove(exId, f[0], f[2]);
    if (mv) { exId = 'p-chest-press'; vk = [f[0], '', '', f[3] || '', f[4] || '', mv].join('|'); }
    if (exId === 'p-legcurl' && f.length === 5) vk = /couch|allong/.test(f[4]) ? [f[0], f[1], f[2], f[3], '', 'couche'].join('|') : /assis/.test(f[4]) ? [f[0], f[1], f[2], f[3], '', 'assis'].join('|') : vk + '|assis';
    const sets = arr(b.sets, (x) => { const kg = num(x?.kg, -300, 1000), reps = int(x?.reps, 1, 100); return kg == null || !reps ? null : { kg: neg ? -Math.abs(kg) : kg, reps }; }, 10);
    return sets.length ? { pid, exId, wid, vk, date: dt, sets, note: str(b.note, 300) } : null;
  }, 300);
  d.calib = arr(o.calib, (c) => {
    const pid = id(c?.pid), exId = id(c?.exId), dt = date(c?.date), ratio = num(c?.ratio, 0.05, 5);
    return pid && exId && dt && ratio && typeof c.vk === 'string' && c.vk.length <= 120 ? { pid, exId, vk: c.vk, ratio, date: dt } : null;
  }, 100);
  d.debriefs = arr(o.debriefs, (x) => {
    const pid = id(x?.pid), wid = id(x?.wid), dt = date(x?.date);
    return pid && wid && dt ? { pid, wid, date: dt, a: str(x.a, 20000), ...(x.old === true ? { old: true } : {}) } : null;
  }, 40);
  d.meta = { updatedAt: num(o.meta?.updatedAt, 0, 1e14) ?? 0, syncedAt: num(o.meta?.syncedAt, 0, 1e14) ?? 0 };
  d.coachLog = arr(o.coachLog, (c) => {
    const pid = id(c?.pid), dt = date(c?.date);
    return pid && dt ? { pid, date: dt, q: str(c.q, 1000), a: str(c.a, 30000) } : null;
  }, 30);
  const s = o.settings || {};
  d.settings = {
    rest: int(s.rest, 15, 600) ?? 90,
    aiKey: typeof s.aiKey === 'string' && /^[\x21-\x7e]{0,300}$/.test(s.aiKey) ? s.aiKey : '',
    accessCode: typeof s.accessCode === 'string' && /^[A-Za-z0-9_-]{8,100}$/.test(s.accessCode) ? s.accessCode : '',
    askFeel: s.askFeel !== false,
    push: s.push === true,
    bigTone: s.bigTone === 'cool' ? 'cool' : 'tacleur',
    theme: ['light', 'dark'].includes(s.theme) ? s.theme : 'auto',
    pace: ['debutant', 'prudent'].includes(s.pace) ? s.pace : 'standard',
    prefill: s.prefill === 'free' ? 'free' : 'prog',
    tutoDone: s.tutoDone === true, persoSeen: s.persoSeen === true,
    bands: arr(s.bands, (b) => { const n = str(b?.name, 24).trim(), kg = num(b?.kg, 0.5, 150); return n && kg ? { name: n, kg } : null; }, 10),
    bigAnim: s.bigAnim !== false,
    voice: s.voice === true,
    notifAsk: s.notifAsk === true,
    lastExport: num(s.lastExport, 0, 1e14) || 0, carnetSeen: date(s.carnetSeen),
    achLog: Array.isArray(s.achLog) ? s.achLog.filter((x) => x && typeof x.id === 'string' && /^[a-zA-Z0-9-]{1,24}$/.test(x.id) && Number.isFinite(x.t))
      .map((x) => ({ id: x.id, t: x.t, ...(typeof x.pid === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(x.pid) ? { pid: x.pid } : {}) })).slice(-200) : [],
    notifSeenAt: Number.isFinite(s.notifSeenAt) ? s.notifSeenAt : 0,
    achSeen: Array.isArray(s.achSeen) ? s.achSeen.filter((x) => typeof x === 'string' && /^[a-zA-Z0-9]{1,20}$/.test(x)).slice(0, 100) : null,
    bilanSeen: date(s.bilanSeen),
    aiModel: typeof s.aiModel === 'string' && /^[a-z0-9.-]{1,60}$/.test(s.aiModel) ? s.aiModel : 'claude-sonnet-5-5',
  };
  if (!d.profiles.some((p) => p.id === d.active)) d.active = d.profiles[0]?.id || null;
  return d;
}
