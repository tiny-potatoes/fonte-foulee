// Logique métier : calculs corporels, surcharge progressive, sprint.
import { isoToDate, todayISO, daysBetween, fmt } from './util.js';
export * from './exercises.js';

// Forme du jour (avant la séance)
export const READINESS = [[1, 'Épuisé'], [2, 'Fatigué'], [3, 'Normal'], [4, 'En forme'], [5, 'Au top']];
export const FORM_TAGS = ['Peu dormi', 'Fatigue nerveuse', 'Courbatures', 'Stressé', 'Malade / blessé', 'Mal mangé'];
export const isTired = (lvl) => lvl != null && lvl <= 2;
export const formLabel = (r) => (r?.level ? READINESS.find((x) => x[0] === r.level)[1] + (r.tags?.length ? ' · ' + r.tags.join(', ').toLowerCase() : '') : null);
export const COLORS = ['#8466cc', '#d9473f', '#3a74e0', '#3e9a68', '#c2841f', '#5b6170'];
// anciennes couleurs (v1.0–1.4) → nouvelles
export const OLD_COLORS = { '#c8f031': '#8466cc', '#ff6a3d': '#d9473f', '#4cc9f0': '#3a74e0', '#a78bfa': '#8466cc', '#ffd166': '#c2841f', '#3ddc97': '#3e9a68',
  '#007aff': '#3a74e0', '#34c759': '#3e9a68', '#ff9500': '#c2841f', '#5856d6': '#8466cc', '#ff2d55': '#d9473f', '#af52de': '#5b6170' };
export const MEASURES = [
  ['waist', 'Tour de taille'], ['chest', 'Poitrine'], ['shoulders', 'Épaules'], ['arm', 'Bras'],
  ['thigh', 'Cuisse'], ['calf', 'Mollet'], ['hips', 'Hanches'], ['neck', 'Cou'],
];
export const ACTIVITY = [[1.375, 'Légère (1–2 séances/sem.)'], [1.55, 'Modérée (3–4 séances/sem.)'], [1.725, 'Intense (5+ séances/sem.)']];

// ---------- Corps ----------
export const bmi = (kg, cm) => kg / (cm / 100) ** 2;
export function bmiCat(b) {
  if (b < 18.5) return { label: 'Insuffisance pondérale', tone: 'blue' };
  if (b < 25) return { label: 'Corpulence normale', tone: 'green' };
  if (b < 30) return { label: 'Surpoids', tone: 'yellow' };
  return { label: 'Obésité', tone: 'red' };
}
export const healthyRange = (cm) => [18.5 * (cm / 100) ** 2, 24.9 * (cm / 100) ** 2];
export function age(birth) {
  if (!birth) return null;
  const b = isoToDate(birth), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a >= 5 && a < 120 ? a : null;
}
export const bmr = (sex, kg, cm, a) => 10 * kg + 6.25 * cm - 5 * a + (sex === 'F' ? -161 : 5); // Mifflin-St Jeor
export function weekStart(iso) {
  const d = isoToDate(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayISO(d);
}
// Pente (régression linéaire) en unités / semaine. points: [{date, v}]
export function slopePerWeek(points) {
  if (points.length < 2) return null;
  const xs = points.map((p) => isoToDate(p.date) / 864e5), ys = points.map((p) => p.v);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return den ? (num / den) * 7 : null;
}
export function movingAvg(points, days = 7) {
  return points.map((p) => {
    const win = points.filter((q) => { const d = daysBetween(q.date, p.date); return d >= 0 && d < days; });
    return { date: p.date, v: win.reduce((a, q) => a + q.v, 0) / win.length };
  });
}

// ---------- Sprint ----------
export const STARTS = { debout: 'Debout', accroupi: '3 appuis', blocs: 'Blocs', lance: 'Lancé' };
export const SPRINT_TYPES = {
  accel: { label: 'Accélérations', desc: 'Départs et 10–30 m à intensité max. Développe la puissance de départ. Récup complète.',
    blocks: [{ dist: 10, reps: 4, int: 100, start: 'accroupi' }, { dist: 20, reps: 4, int: 100, start: 'accroupi' }] },
  vmax: { label: 'Vitesse max', desc: '30–60 m à 95–100 %. La qualité prime : arrête-toi si les chronos chutent de plus de 3 %.',
    blocks: [{ dist: 30, reps: 3, int: 95, start: 'debout' }, { dist: 50, reps: 3, int: 100, start: 'debout' }] },
  endu: { label: 'Endurance de vitesse', desc: '80–150 m à 90–95 %. Apprendre à maintenir sa vitesse en fin de course.',
    blocks: [{ dist: 80, reps: 3, int: 90, start: 'debout' }, { dist: 120, reps: 2, int: 92, start: 'debout' }] },
  lact: { label: 'Lactique', desc: '150–300 m à 85–90 %. Dur : bien s’échauffer, longues récupérations.',
    blocks: [{ dist: 200, reps: 3, int: 85, start: 'debout' }] },
  tempo: { label: 'Tempo', desc: 'Courses relâchées à 70–75 %, récup courte. Volume, technique, récupération active.',
    blocks: [{ dist: 100, reps: 8, int: 70, start: 'debout' }] },
  test: { label: 'Test chrono', desc: 'Établis tes records de référence : ils servent à calculer tous tes objectifs de chrono.',
    blocks: [{ dist: 30, reps: 2, int: 100, start: 'accroupi' }, { dist: 60, reps: 1, int: 100, start: 'accroupi' }, { dist: 100, reps: 1, int: 100, start: 'accroupi' }] },
  libre: { label: 'Libre', desc: 'Compose ta séance bloc par bloc.', blocks: [{ dist: 60, reps: 4, int: 90, start: 'debout' }] },
};
export const WARMUP = '10 min footing léger\nMobilité hanches / chevilles\nGammes : montées de genoux, talons-fesses, skippings\n3–4 accélérations progressives (60 → 90 %)';
export function templateBlocks(type) {
  return (SPRINT_TYPES[type] || SPRINT_TYPES.libre).blocks.map((b) => ({ ...b, rest: null, times: [] }));
}
// Récupération conseillée (s) : ~1 min / 10 m à intensité max, moins à intensité sous-max.
export function restFor(dist, int) {
  const per10 = int >= 95 ? 60 : int >= 85 ? 40 : int >= 75 ? 25 : 6;
  const min = int >= 95 ? 120 : int >= 85 ? 90 : 45;
  const s = Math.min(600, Math.max(min, (dist / 10) * per10));
  return Math.round(s / 15) * 15;
}
export const blockRest = (b) => b.rest ?? restFor(b.dist, b.int);
export const pbKey = (b) => (b.start === 'lance' ? `${b.dist}L` : String(b.dist));
export const pbLabel = (p) => `${p.dist} m${p.lance ? ' lancé' : ''}`;

export function sprintPBs(db, pid, excludeId) {
  const pbs = {};
  for (const s of db.sprints) {
    if (s.pid !== pid || s.status !== 'done' || s.id === excludeId) continue;
    for (const b of s.blocks) for (const t of b.times || []) {
      if (!t) continue;
      const k = pbKey(b);
      if (!pbs[k] || t < pbs[k].t) pbs[k] = { t, date: s.date, dist: b.dist, lance: b.start === 'lance' };
    }
  }
  return pbs;
}
// Chrono de référence pour un bloc : record exact, sinon estimation depuis la distance la plus proche.
export function refTime(pbs, b) {
  const k = pbKey(b);
  if (pbs[k]) return { t: pbs[k].t, est: false };
  const lance = b.start === 'lance';
  const c = Object.values(pbs).filter((p) => p.lance === lance);
  if (!c.length) return null;
  c.sort((x, y) => Math.abs(Math.log(x.dist / b.dist)) - Math.abs(Math.log(y.dist / b.dist)));
  const r = c[0], big = Math.max(r.dist, b.dist);
  const k2 = big <= 60 ? 0.8 : big <= 150 ? 0.92 : 1.05; // la phase d'accélération pèse plus sur les courtes distances
  return { t: r.t * Math.pow(b.dist / r.dist, k2), est: true, from: r.dist };
}
export const targetTime = (ref, int) => ref.t / (int / 100);
export const sprintVolume = (s) => s.blocks.reduce((a, b) => a + b.dist * b.reps, 0);
export const blocksSummary = (s) => s.blocks.map((b) => `${b.reps}×${b.dist} m`).join(' · ');

// ---------- Indices de mensuration ----------
// Dernière valeur connue de chaque mesure (les relevés peuvent être partiels).
export function latestMeasures(ms) {
  const out = {};
  for (const m of [...ms].sort((a, b) => a.date.localeCompare(b.date))) for (const [k] of MEASURES) if (m[k] != null) out[k] = { v: m[k], date: m.date };
  return out;
}
export function firstMeasures(ms) {
  const out = {};
  for (const m of [...ms].sort((a, b) => b.date.localeCompare(a.date))) for (const [k] of MEASURES) if (m[k] != null) out[k] = { v: m[k], date: m.date };
  return out;
}
// Renvoie les 3 indices. tone : green / yellow / red / blue (neutre).
export function bodyIndices(M, height, sex) {
  const waist = M.waist?.v, hips = M.hips?.v, sh = M.shoulders?.v;
  const whtr = waist && height ? waist / height : null;
  const whrCut = sex === 'F' ? 0.85 : 0.9;
  const whr = waist && hips ? waist / hips : null;
  const adonis = sh && waist ? sh / waist : null;
  return [
    { key: 'whtr', name: 'WHtR', full: 'Tour de taille ÷ taille', v: whtr, need: 'tour de taille + taille du profil',
      status: whtr == null ? null : whtr < 0.4 ? ['Très bas', 'blue'] : whtr < 0.5 ? ['Bon', 'green'] : whtr < 0.6 ? ['À surveiller', 'yellow'] : ['Risque élevé', 'red'],
      meaning: 'Estime la graisse abdominale, la plus liée aux risques cardio-métaboliques. Règle simple : ton tour de taille doit rester sous la moitié de ta taille (< 0,5). Plus fiable que l’IMC pour un sportif musclé.' },
    { key: 'whr', name: 'RTH', full: 'Tour de taille ÷ tour de hanches', v: whr, need: 'tour de taille + hanches',
      status: whr == null ? null : whr <= whrCut ? ['Bon', 'green'] : ['Au-dessus du seuil', 'yellow'],
      meaning: `Rapport taille/hanches (WHR en anglais) : indique où se stocke la graisse. Selon l’OMS, le risque cardio augmente au-delà de ${whrCut === 0.9 ? '0,90 chez l’homme' : '0,85 chez la femme'}.` },
    { key: 'adonis', name: 'Indice d’Adonis', full: 'Tour d’épaules ÷ tour de taille', v: adonis, need: 'épaules + tour de taille',
      status: adonis == null ? null : adonis >= 1.55 && adonis <= 1.7 ? ['Proche de l’idéal', 'green'] : adonis > 1.7 ? ['Au-dessus de 1,618', 'blue'] : ['Sous 1,618', 'yellow'],
      meaning: 'Mesure esthétique de la silhouette en V : l’idéal visé est ≈ 1,618 (nombre d’or). Il monte quand les épaules s’élargissent ou que la taille s’affine. Ce n’est pas un indicateur de santé.' },
  ];
}


// =====================================================================
// Foulée : carnet de sorties (course, endurance, fractionné, sprint)
// =====================================================================
export const RUN_KINDS = {
  run: { label: 'Course à pied', short: 'Course', desc: 'Footing, sortie classique', mode: 'distance' },
  endurance: { label: 'Endurance', short: 'Endurance', desc: 'Sortie longue, allure tranquille', mode: 'distance' },
  interval: { label: 'Fractionné', short: 'Fractionné', desc: 'Répétitions de 200 m à 1 km', mode: 'blocks' },
  sprint: { label: 'Sprint', short: 'Sprint', desc: 'Départs, 30–150 m à fond', mode: 'blocks' },
};
// Anciennes séances (v1.0–1.4) : on déduit le type.
export const kindOf = (s) => (RUN_KINDS[s.kind] ? s.kind : ['tempo', 'lact'].includes(s.type) ? 'interval' : 'sprint');
export function parseDuration(txt) {
  // « 45 », « 45:30 », « 1:05:30 » → secondes
  if (txt == null) return null;
  const p = String(txt).trim().replace(/[hH]/g, ':').replace(/['’]/g, ':').replace(/"/g, '').split(':').filter((x) => x !== '').map(Number);
  if (!p.length || p.some((n) => !Number.isFinite(n) || n < 0)) return null;
  const sec = p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
  return sec > 0 && sec < 86400 ? Math.round(sec) : null;
}
export function fmtDuration(sec) {
  if (!sec) return '';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export const paceOf = (km, sec) => (km > 0 && sec > 0 ? sec / km : null); // s / km
export const fmtPace = (p) => (p ? `${Math.floor(p / 60)}'${String(Math.round(p % 60)).padStart(2, '0')}/km` : '–');
export const runKm = (s) => (RUN_KINDS[kindOf(s)].mode === 'distance' ? s.km || 0 : s.blocks.reduce((a, b) => a + b.dist * ((b.times || []).filter(Boolean).length || b.reps), 0) / 1000);
export function runSummary(s) {
  const k = kindOf(s);
  if (RUN_KINDS[k].mode === 'distance') {
    const parts = [];
    if (s.km) parts.push(`${fmt(s.km, 2)} km`);
    if (s.dur) parts.push(fmtDuration(s.dur));
    if (s.km && s.dur) parts.push(fmtPace(paceOf(s.km, s.dur)));
    return parts.join(' · ') || 'Sortie';
  }
  const best = s.blocks.flatMap((b) => (b.times || []).filter(Boolean).map((t) => ({ t, d: b.dist })));
  const txt = s.blocks.map((b) => `${b.reps}×${b.dist} m`).join(' + ');
  if (!best.length) return txt;
  const top = best.reduce((a, x) => (x.d > a.d || (x.d === a.d && x.t < a.t) ? x : a));
  return `${txt} · best ${fmt(top.t, 2)} s`;
}

// =====================================================================
// Stats « depuis le début » (estimations)
// =====================================================================
// Muscu ≈ 5 MET ; course ≈ 1 kcal / kg / km ; séance de blocs sans durée ≈ 45 min à 8 MET.
export function funStats(db, pid, bw = 75) {
  let tonnage = 0, sets = 0, reps = 0, muscuMin = 0, runMin = 0, km = 0, kcal = 0, sessions = 0;
  for (const w of db.workouts) {
    if (w.pid !== pid) continue;
    sessions++;
    for (const it of w.items) for (const s of it.sets) if (s.done && s.t !== 'w') { if (!s.t) sets++; reps += s.reps || 0; tonnage += Math.max(0, s.kg || 0) * (s.reps || 0); }
    const min = w.end && w.end > w.start ? Math.min(240, (w.end - w.start) / 60000) : 60;
    muscuMin += min;
    kcal += 5 * bw * (min / 60);
  }
  for (const s of db.sprints) {
    if (s.pid !== pid || s.status !== 'done') continue;
    sessions++;
    const d = runKm(s);
    km += d;
    const mode = RUN_KINDS[kindOf(s)].mode;
    const min = s.dur ? s.dur / 60 : mode === 'distance' ? d * 6 : 45;
    runMin += min;
    kcal += mode === 'distance' ? bw * d : 8 * bw * (min / 60);
  }
  return { tonnage, sets, reps, minutes: muscuMin + runMin, km, kcal, sessions };
}

// =====================================================================
// Comment se mesurer (tuto illustré)
// =====================================================================
export const MEASURE_GUIDE = {
  neck: 'Sous la pomme d’Adam, ruban bien horizontal. Regarde droit devant, épaules relâchées.',
  shoulders: 'Debout, bras le long du corps : fais le tour complet des épaules au point le plus large (sur les deltoïdes).',
  chest: 'Sous les aisselles, au niveau des tétons. Inspire normalement, mesure en fin d’expiration, sans gonfler.',
  arm: 'Au milieu du bras, sur le pic du biceps. Contracté ou relâché : choisis une fois pour toutes.',
  waist: 'Au niveau du nombril, debout, ventre relâché (ne le rentre pas). Mesure en fin d’expiration.',
  hips: 'Au point le plus large des fesses, pieds joints, ruban horizontal tout autour.',
  thigh: 'Au point le plus large de la cuisse, juste sous le pli des fesses, jambe relâchée.',
  calf: 'Au point le plus large du mollet, debout, poids réparti sur les deux jambes.',
};

/*
 * POLYGONE FOULÉE — 6 axes notés D → S (barèmes indicatifs, homme ; temps ×1,12 pour une femme).
 * Temps : départs arrêtés, estimés depuis ta distance la plus proche (même formule que les objectifs).
 * Seuils = limites des rangs C, B, A, S. Pour les temps, plus bas = mieux.
 */
const RUN_STD = {
  depart: { label: 'Départ', desc: '30 m départ arrêté', dist: 30, t: [5.0, 4.6, 4.25, 3.95] },
  vitesse: { label: 'Vitesse', desc: '100 m', dist: 100, t: [15.0, 13.6, 12.5, 11.5] },
  allonge: { label: 'Allonge', desc: '400 m', dist: 400, t: [80, 68, 60, 54] },
  endurance: { label: 'Endurance', desc: 'allure sur 5 km +', pace: [390, 320, 270, 230] },
  volume: { label: 'Volume', desc: 'km / semaine', up: [4, 10, 20, 35] },
  regularite: { label: 'Régularité', desc: 'sorties / semaine', up: [0.5, 1, 2, 3] },
};
function scoreDown(v, t) { // plus bas = mieux
  if (v > t[0]) return Math.max(0, 1 - (v - t[0]) / (t[0] * 0.3));
  for (let i = 0; i < 3; i++) if (v > t[i + 1]) return 1 + i + (t[i] - v) / (t[i] - t[i + 1]);
  return Math.min(5, 4 + (t[3] - v) / (t[3] * 0.06));
}
function scoreUp(v, t) {
  if (v < t[0]) return Math.max(0, v / t[0]);
  for (let i = 0; i < 3; i++) if (v < t[i + 1]) return 1 + i + (v - t[i]) / (t[i + 1] - t[i]);
  return Math.min(5, 4 + (v - t[3]) / t[3]);
}
const RANKS_RUN = ['D', 'C', 'B', 'A', 'S'];
const rankRun = (sc) => RANKS_RUN[Math.min(4, Math.floor(sc))];
export function runProfile(db, pid, sex, asOf = new Date().toISOString().slice(0, 10)) {
  const f = sex === 'F' ? 1.12 : 1;
  const R = db.sprints.filter((s) => s.pid === pid && s.status === 'done' && s.date <= asOf);
  const recent = R.filter((s) => daysBetweenISO(s.date, asOf) <= 180);
  const pbs = {};
  for (const s of recent) for (const b of s.blocks || []) for (const t of b.times || []) {
    if (!t || b.start === 'lance') continue;
    const k = String(b.dist);
    if (!pbs[k] || t < pbs[k].t) pbs[k] = { t, date: s.date, dist: b.dist, lance: false };
  }
  const zones = [];
  for (const [k, c] of Object.entries(RUN_STD)) {
    let score = null, detail = '';
    if (c.dist) {
      const near = Object.values(pbs).filter((p) => p.dist / c.dist <= 2.5 && c.dist / p.dist <= 2.5);
      if (near.length) {
        const r = refTime(pbs, { dist: c.dist, start: 'arrete' });
        if (r) { score = scoreDown(r.t / f, c.t); detail = `${r.t.toFixed(2).replace('.', ',')} s${r.est ? ` (estimé depuis ton ${r.from} m)` : ''}`; }
      }
    } else if (c.pace) {
      const paces = recent.filter((s) => RUN_KINDS[kindOf(s)].mode === 'distance' && s.km >= 5 && s.dur).map((s) => paceOf(s.km, s.dur));
      if (paces.length) { const p = Math.min(...paces); score = scoreDown(p / f, c.pace); detail = fmtPace(p); }
    } else if (k === 'volume') {
      const km = R.filter((s) => daysBetweenISO(s.date, asOf) < 28).reduce((a, s) => a + runKm(s), 0) / 4;
      if (R.length) { score = scoreUp(km, c.up); detail = `${(Math.round(km * 10) / 10).toString().replace('.', ',')} km/sem.`; }
    } else {
      const n = R.filter((s) => daysBetweenISO(s.date, asOf) < 56).length / 8;
      if (R.length) { score = scoreUp(n, c.up); detail = `${(Math.round(n * 10) / 10).toString().replace('.', ',')} sortie/sem.`; }
    }
    zones.push({ z: k, label: c.label, desc: c.desc, score: score ?? 0, rank: score == null ? null : rankRun(score), detail, thresholds: c });
  }
  const rated = zones.filter((z) => z.rank);
  const avg = rated.length ? zones.reduce((a, z) => a + z.score, 0) / zones.length : 0;
  return { zones, rated: rated.length, overall: rated.length ? rankRun(avg) : null, avg };
}
function daysBetweenISO(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
