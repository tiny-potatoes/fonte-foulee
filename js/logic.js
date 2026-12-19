// Logique métier : calculs corporels, surcharge progressive, sprint.
import { isoToDate, todayISO, daysBetween, fmt } from './util.js';

export const MUSCLES = ['Pectoraux', 'Dos', 'Épaules', 'Jambes', 'Bras', 'Abdos', 'Autre'];
export const EQUIP = { barre: 'Barre', haltere: 'Haltères', machine: 'Machine', poulie: 'Poulie', pdc: 'Poids du corps' };
// Comment lire la charge saisie
export const LOADS = { total: 'Charge totale', bras: 'Par bras', haltere: 'Par haltère', lest: 'Lest ajouté' };
export const defaultLoad = (equip) => (equip === 'haltere' ? 'haltere' : equip === 'pdc' ? 'lest' : 'total');
export const loadShort = (load) => ({ bras: 'kg / bras', haltere: 'kg / haltère', lest: 'Lest kg' }[load] || 'kg');
// Forme du jour (avant la séance)
export const READINESS = [[1, 'Épuisé'], [2, 'Fatigué'], [3, 'Normal'], [4, 'En forme'], [5, 'Au top']];
export const FORM_TAGS = ['Peu dormi', 'Fatigue nerveuse', 'Courbatures', 'Stressé', 'Malade / blessé', 'Mal mangé'];
export const isTired = (lvl) => lvl != null && lvl <= 2;
export const formLabel = (r) => (r?.level ? READINESS.find((x) => x[0] === r.level)[1] + (r.tags?.length ? ' · ' + r.tags.join(', ').toLowerCase() : '') : null);
export const COLORS = ['#007aff', '#34c759', '#ff9500', '#5856d6', '#ff2d55', '#af52de'];
// anciennes couleurs (v1.0–1.4) → nouvelles
export const OLD_COLORS = { '#c8f031': '#34c759', '#ff6a3d': '#ff9500', '#4cc9f0': '#007aff', '#a78bfa': '#5856d6', '#ffd166': '#ff2d55', '#3ddc97': '#af52de' };
export const MEASURES = [
  ['waist', 'Tour de taille'], ['chest', 'Poitrine'], ['shoulders', 'Épaules'], ['arm', 'Bras'],
  ['thigh', 'Cuisse'], ['calf', 'Mollet'], ['hips', 'Hanches'], ['neck', 'Cou'],
];
export const ACTIVITY = [[1.375, 'Légère (1–2 séances/sem.)'], [1.55, 'Modérée (3–4 séances/sem.)'], [1.725, 'Intense (5+ séances/sem.)']];

// repMin–repMax : fourchette de la double progression. inc : incrément de charge (kg).
const P = (id, name, muscle, equip, repMin, repMax, inc) => ({ id: 'p-' + id, name, muscle, equip, repMin, repMax, inc });
export const PRESETS = [
  P('bench', 'Développé couché', 'Pectoraux', 'barre', 6, 10, 2.5),
  P('incline-db', 'Développé incliné haltères', 'Pectoraux', 'haltere', 8, 12, 2),
  P('chest-press', 'Presse pectoraux', 'Pectoraux', 'machine', 8, 12, 5),
  P('pecdeck', 'Pec deck / Butterfly', 'Pectoraux', 'machine', 10, 15, 5),
  P('dips', 'Dips', 'Pectoraux', 'pdc', 6, 12, 2.5),
  P('pullup', 'Tractions', 'Dos', 'pdc', 5, 10, 2.5),
  P('latpull', 'Tirage vertical', 'Dos', 'machine', 8, 12, 5),
  P('row', 'Rowing barre', 'Dos', 'barre', 6, 10, 2.5),
  P('seatedrow', 'Tirage horizontal', 'Dos', 'poulie', 8, 12, 5),
  P('deadlift', 'Soulevé de terre', 'Dos', 'barre', 3, 6, 5),
  P('ohp', 'Développé militaire', 'Épaules', 'barre', 6, 10, 2.5),
  P('db-press', 'Développé épaules haltères', 'Épaules', 'haltere', 8, 12, 2),
  P('lateral', 'Élévations latérales', 'Épaules', 'haltere', 12, 20, 1),
  P('facepull', 'Face pull', 'Épaules', 'poulie', 12, 20, 2.5),
  P('squat', 'Squat', 'Jambes', 'barre', 5, 8, 2.5),
  P('legpress', 'Presse à cuisses', 'Jambes', 'machine', 8, 12, 10),
  P('rdl', 'Soulevé de terre roumain', 'Jambes', 'barre', 6, 10, 5),
  P('hipthrust', 'Hip thrust', 'Jambes', 'barre', 8, 12, 5),
  P('bulgarian', 'Fentes bulgares', 'Jambes', 'haltere', 8, 12, 2),
  P('legext', 'Leg extension', 'Jambes', 'machine', 10, 15, 5),
  P('legcurl', 'Leg curl', 'Jambes', 'machine', 10, 15, 5),
  P('calf', 'Mollets debout', 'Jambes', 'machine', 10, 15, 5),
  P('powerclean', 'Power clean', 'Jambes', 'barre', 2, 5, 2.5),
  P('curl', 'Curl barre', 'Bras', 'barre', 8, 12, 2.5),
  P('curl-db', 'Curl haltères', 'Bras', 'haltere', 8, 12, 1),
  P('hammer', 'Curl marteau', 'Bras', 'haltere', 8, 12, 1),
  P('pushdown', 'Extension triceps poulie', 'Bras', 'poulie', 10, 15, 2.5),
  P('skull', 'Barre au front', 'Bras', 'barre', 8, 12, 2.5),
  P('cablecrunch', 'Crunch à la poulie', 'Abdos', 'poulie', 10, 15, 5),
  P('legraise', 'Relevés de jambes', 'Abdos', 'pdc', 10, 20, 2.5),
];

export const roundKg = (x) => Math.round(x * 4) / 4; // 0,25 kg près
export const roundTo = (x, step) => (step > 0 ? roundKg(Math.round(x / step) * step) : roundKg(x));
export const e1rm = (kg, reps) => (!kg || !reps ? 0 : reps === 1 ? kg : kg * (1 + reps / 30)); // Epley

export function allExercises(db) {
  return [...PRESETS.map((e) => ({ ...e, ...(db.exPrefs[e.id] || {}) })), ...db.customEx]
    .map((e) => ({ ...e, load: e.load || defaultLoad(e.equip) }));
}
export function getEx(db, id) {
  return allExercises(db).find((e) => e.id === id) ||
    { id, name: 'Exercice supprimé', muscle: 'Autre', equip: 'machine', repMin: 8, repMax: 12, inc: 2.5, load: 'total' };
}

// Historique d'un exercice, du plus récent au plus ancien (séances terminées uniquement).
export function exHistory(db, pid, exId) {
  const out = [];
  const ws = db.workouts.filter((w) => w.pid === pid).sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start);
  for (const w of ws) {
    for (const it of w.items) {
      if (it.exId !== exId) continue;
      const sets = it.sets.filter((s) => s.done && s.reps > 0);
      if (!sets.length) continue;
      const top = Math.max(...sets.map((s) => s.kg || 0));
      out.push({
        date: w.date, wid: w.id, sets, top, form: w.readiness?.level ?? null,
        e1rm: Math.max(...sets.map((s) => e1rm(s.kg || 0, s.reps))),
        reps: sets.reduce((a, s) => a + s.reps, 0),
        vol: sets.reduce((a, s) => a + (s.kg || 0) * s.reps, 0),
      });
    }
  }
  return out;
}

/*
 * SURCHARGE PROGRESSIVE — double progression
 * 1. On garde la charge et on ajoute des répétitions jusqu'au haut de la fourchette (repMax) sur TOUTES les séries.
 * 2. Palier validé (et pas à l'échec, RPE < 10) => +incrément de charge, retour à repMin.
 * 3. Même charge sur 3 séances sans gagner de reps => stagnation => décharge −10 %.
 */
export function suggest(db, pid, exId) {
  const ex = getEx(db, exId);
  const H = exHistory(db, pid, exId);
  const inc = ex.inc > 0 ? ex.inc : 2.5;
  const kgTxt = (k) => (ex.equip === 'pdc' ? (k ? `+${fmt(k, 2)} kg` : 'PDC') : `${fmt(k, 2)} kg`);
  if (!H.length) {
    return { kind: 'new', title: 'Première fois', target: `3 × ${ex.repMin}–${ex.repMax}`, plan: null,
      why: `Choisis une charge qui te permet ${ex.repMin} à ${ex.repMax} reps propres en gardant 1–2 reps en réserve. Ce sera ta référence.` };
  }
  // Une séance faite fatigué (forme 1-2) ne sert pas de base et ne compte pas comme une stagnation.
  const Hn = H.filter((x) => !isTired(x.form));
  const last = Hn[0] || H[0];
  const tiredNote = H[0] !== last ? ` (Ta séance du ${H[0].date.slice(8)}/${H[0].date.slice(5, 7)} faite fatigué n'est pas comptée comme une régression : base = séance du ${last.date.slice(8)}/${last.date.slice(5, 7)}.)` : '';
  const top = last.top;
  const atTop = last.sets.filter((s) => (s.kg || 0) === top);
  const n = last.sets.length;
  const rpes = atTop.map((s) => s.rpe).filter(Boolean);
  const maxRpe = rpes.length ? Math.max(...rpes) : null;
  const allMax = atTop.every((s) => s.reps >= ex.repMax);
  const repsAtTop = (x) => x.sets.filter((s) => (s.kg || 0) === x.top).reduce((a, s) => a + s.reps, 0);

  if (allMax && (maxRpe == null || maxRpe < 10)) {
    const kg = roundKg(top + inc);
    return { kind: 'up', title: `+${fmt(inc, 2)} kg`, target: `${n} × ${ex.repMin} @ ${kgTxt(kg)}`,
      plan: Array.from({ length: n }, () => ({ kg, reps: ex.repMin })),
      why: `Toutes tes séries à ${kgTxt(top)} ont atteint ${ex.repMax} reps : palier validé. On monte la charge et on repart à ${ex.repMin} reps.` + tiredNote };
  }
  if (allMax) {
    return { kind: 'hold', title: 'Consolide', target: `${n} × ${ex.repMax} @ ${kgTxt(top)}`,
      plan: last.sets.map((s) => ({ kg: s.kg || 0, reps: s.reps })),
      why: `Haut de fourchette atteint mais à l'échec (RPE 10). Refais la même séance avec 1 rep en réserve avant de monter.` + tiredNote };
  }
  if (Hn.length >= 3) {
    const h3 = Hn.slice(0, 3);
    if (h3.every((x) => x.top === top) && repsAtTop(h3[0]) <= repsAtTop(h3[2])) {
      const kg = Math.max(0, roundTo(top * 0.9, inc));
      return { kind: 'deload', title: 'Décharge −10 %', target: `${n} × ${ex.repMax} @ ${kgTxt(kg)}`,
        plan: Array.from({ length: n }, () => ({ kg, reps: ex.repMax })),
        why: `3 séances à ${kgTxt(top)} sans gagner de reps : tu stagnes. Allège d'environ 10 %, travaille propre, puis reprends la progression. Vérifie sommeil, protéines et récupération.` };
    }
  }
  const plan = last.sets.map((s) => ({ kg: s.kg || 0, reps: (s.kg || 0) === top ? Math.min(s.reps + 1, ex.repMax) : s.reps }));
  return { kind: 'reps', title: '+1 rep', target: `${kgTxt(top)} × ${plan.map((s) => s.reps).join('/')}`, plan,
    why: `Garde ${kgTxt(top)} et gagne une rep par série. Quand toutes tes séries atteignent ${ex.repMax} reps, la charge montera.` + tiredNote };
}

export function bestE1rm(db, pid, exId) {
  const H = exHistory(db, pid, exId);
  return H.length ? Math.max(...H.map((x) => x.e1rm)) : 0;
}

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
// Zones musculaires, volume hebdo et niveaux (polygone D → S)
// =====================================================================
export const ZONES = [
  ['pecs', 'Pecs'], ['dos', 'Dos'], ['epaules', 'Épaules'], ['biceps', 'Biceps'],
  ['triceps', 'Triceps'], ['quadris', 'Quadris'], ['ischios', 'Ischios / fessiers'],
];
export const EXTRA_ZONES = [['mollets', 'Mollets'], ['abdos', 'Abdos']];
export const ALL_ZONES = [...ZONES, ...EXTRA_ZONES];
export const zoneLabel = (z) => ALL_ZONES.find((x) => x[0] === z)?.[1] || 'Autre';
const MUSCLE_ZONE = { Pectoraux: 'pecs', Dos: 'dos', Épaules: 'epaules', Jambes: 'quadris', Bras: 'biceps', Abdos: 'abdos' };

// Zone + standards de force (1RM estimé ÷ poids de corps, charge TOTALE) pour les rangs C, B, A, S.
// En dessous de C = rang D. Valeurs indicatives inspirées des barèmes de force usuels (homme ; ×0,65 pour une femme).
// Pour les exos au poids du corps, la charge = poids de corps + lest.
const STD = {
  'p-bench': ['pecs', [0.75, 1.0, 1.35, 1.7]],
  'p-incline-db': ['pecs', [0.5, 0.7, 0.9, 1.1]],
  'p-chest-press': ['pecs', [0.7, 1.0, 1.3, 1.6]],
  'p-pecdeck': ['pecs', [0.5, 0.75, 1.0, 1.25]],
  'p-dips': ['pecs', [1.1, 1.35, 1.6, 1.9]],
  'p-pullup': ['dos', [1.0, 1.25, 1.5, 1.75]],
  'p-latpull': ['dos', [0.6, 0.85, 1.1, 1.35]],
  'p-row': ['dos', [0.6, 0.85, 1.15, 1.45]],
  'p-seatedrow': ['dos', [0.6, 0.85, 1.1, 1.35]],
  'p-deadlift': ['dos', [1.25, 1.75, 2.25, 2.75]],
  'p-ohp': ['epaules', [0.5, 0.7, 0.9, 1.1]],
  'p-db-press': ['epaules', [0.4, 0.6, 0.8, 1.0]],
  'p-lateral': ['epaules', [0.2, 0.3, 0.4, 0.5]],
  'p-facepull': ['epaules', [0.3, 0.45, 0.6, 0.75]],
  'p-squat': ['quadris', [1.0, 1.5, 2.0, 2.5]],
  'p-legpress': ['quadris', [1.75, 2.5, 3.5, 4.5]],
  'p-bulgarian': ['quadris', [0.4, 0.7, 1.0, 1.3]],
  'p-legext': ['quadris', [0.6, 0.9, 1.2, 1.5]],
  'p-rdl': ['ischios', [1.0, 1.4, 1.8, 2.2]],
  'p-hipthrust': ['ischios', [1.25, 1.75, 2.4, 3.0]],
  'p-legcurl': ['ischios', [0.5, 0.7, 0.95, 1.2]],
  'p-curl': ['biceps', [0.35, 0.5, 0.65, 0.8]],
  'p-curl-db': ['biceps', [0.3, 0.44, 0.6, 0.76]],
  'p-hammer': ['biceps', [0.34, 0.5, 0.66, 0.84]],
  'p-pushdown': ['triceps', [0.35, 0.5, 0.7, 0.9]],
  'p-skull': ['triceps', [0.3, 0.45, 0.6, 0.75]],
  'p-calf': ['mollets', null],
  'p-powerclean': ['quadris', null],
  'p-cablecrunch': ['abdos', null],
  'p-legraise': ['abdos', null],
};
// Charge par défaut prévue par chaque barème (les haltères sont comptés pour la paire)
const STD_LOAD = (ex) => (ex.equip === 'haltere' ? 'haltere' : ex.equip === 'pdc' ? 'lest' : 'total');
export const zoneOf = (ex) => ex.zone || STD[ex.id]?.[0] || MUSCLE_ZONE[ex.muscle] || null;
export const RANKS = ['D', 'C', 'B', 'A', 'S'];

// Charge totale équivalente au barème (par bras / par haltère => ×2 ; poids du corps => + poids).
function totalLoad(ex, kg, bw) {
  if (ex.load === 'lest' || ex.equip === 'pdc') return bw + (kg || 0);
  if (ex.load === 'bras' || ex.load === 'haltere') return (kg || 0) * 2;
  return kg || 0;
}
// Score continu : 0–1 = D, 1–2 = C, 2–3 = B, 3–4 = A, 4–5 = S
function scoreFromRatio(r, t) {
  if (r < t[0]) return Math.max(0, r / t[0]);
  for (let i = 0; i < 3; i++) if (r < t[i + 1]) return 1 + i + (r - t[i]) / (t[i + 1] - t[i]);
  return Math.min(5, 4 + (r - t[3]) / (t[3] * 0.25));
}
export const rankOf = (score) => RANKS[Math.min(4, Math.floor(score))];

// Profil de force à une date donnée (séances jusqu'à asOf, fenêtre de 120 jours).
export function strengthProfile(db, pid, bw, sex, asOf = todayISO()) {
  const sexF = sex === 'F' ? 0.65 : 1;
  const best = {};
  for (const w of db.workouts) {
    if (w.pid !== pid || w.date > asOf || daysBetween(w.date, asOf) > 120) continue;
    for (const it of w.items) {
      const ex = getEx(db, it.exId);
      const std = STD[ex.id];
      if (!std || !std[1]) continue;
      const t = std[1].map((x) => x * sexF);
      for (const s of it.sets) {
        if (!s.done || !s.reps || s.reps > 15) continue; // au-delà de 15 reps, l'estimation du 1RM n'est plus fiable
        const e = e1rm(totalLoad(ex, s.kg, bw), s.reps);
        const sc = scoreFromRatio(e / bw, t);
        const z = std[0];
        if (!best[z] || sc > best[z].score) best[z] = { score: sc, ex, e1rm: e, t, date: w.date };
      }
    }
  }
  const zones = ZONES.map(([z, label]) => {
    const b = best[z];
    if (!b) return { z, label, score: 0, rank: null };
    const rank = rankOf(b.score);
    let next = null;
    const ri = RANKS.indexOf(rank);
    if (ri < 4) {
      const needTotal = b.t[ri] * bw; // seuil du rang suivant (1RM total)
      let kg = needTotal;
      if (b.ex.equip === 'pdc' || b.ex.load === 'lest') kg = needTotal - bw;
      else if (b.ex.load === 'bras' || b.ex.load === 'haltere') kg = needTotal / 2;
      next = { rank: RANKS[ri + 1], ex: b.ex.name, kg1rm: Math.max(0, kg) };
    }
    return { z, label, score: b.score, rank, ex: b.ex.name, date: b.date, next };
  });
  const rated = zones.filter((x) => x.rank);
  const avg = rated.length ? zones.reduce((a, x) => a + x.score, 0) / zones.length : 0;
  return { zones, overall: rated.length ? rankOf(avg) : null, avg, rated: rated.length };
}

// Séries de travail par zone pour la semaine qui commence le lundi `ws`.
export function weeklyVolume(db, pid, ws) {
  const we = todayISO(new Date(isoToDate(ws).getTime() + 6 * 864e5));
  const sets = {}, sessions = { muscu: 0, sprint: 0 };
  for (const w of db.workouts) {
    if (w.pid !== pid || w.date < ws || w.date > we) continue;
    sessions.muscu++;
    for (const it of w.items) {
      const z = zoneOf(getEx(db, it.exId));
      if (!z) continue;
      sets[z] = (sets[z] || 0) + it.sets.filter((s) => s.done).length;
    }
  }
  for (const s of db.sprints) if (s.pid === pid && s.status === 'done' && s.date >= ws && s.date <= we) sessions.sprint++;
  return { ws, we, sets, sessions };
}
// Repère « séries efficaces / semaine » par muscle (fourchette courante en hypertrophie).
export const VOL_TARGET = [10, 20];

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
    for (const it of w.items) for (const s of it.sets) if (s.done) { sets++; reps += s.reps || 0; tonnage += (s.kg || 0) * (s.reps || 0); }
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
