// Exercices : familles + variantes (matériel, prise, écartement, unilatéral, machine),
// surcharge progressive adaptée au ressenti, niveaux de force (polygone D → S).
import { todayISO, daysBetween, isoToDate, fmt } from './util.js';

const isTired = (lvl) => lvl != null && lvl <= 2;
export const MUSCLES = ['Pectoraux', 'Dos', 'Épaules', 'Jambes', 'Bras', 'Abdos', 'Autre'];
// lest / assiste : anciens matériels (avant v1.8), convertis en « pdc » avec une charge signée (+ lest, − aide)
export const EQUIP = { barre: 'Barre', ez: 'Barre EZ', haltere: 'Haltères', machine: 'Machine', poulie: 'Poulie', smith: 'Smith', pdc: 'Poids du corps', lest: 'Lesté', assiste: 'Assisté', kb: 'Kettlebell', disque: 'Disque' };
export const GRIPS = { pronation: 'Pronation', supination: 'Supination', neutre: 'Neutre' };
export const WIDTHS = { serree: 'Serrée', normale: 'Normale', large: 'Large' };
const INC = { barre: 2.5, ez: 2.5, smith: 2.5, haltere: 2, machine: 5, poulie: 2.5, pdc: 2.5, lest: 2.5, assiste: 5, kb: 4, disque: 5 };
export const EQUIP_PICK = ['barre', 'ez', 'haltere', 'machine', 'poulie', 'smith', 'pdc', 'kb', 'disque'];
export const isBW = (v) => v.equip === 'pdc' || v.equip === 'lest' || v.equip === 'assiste';
export const MACHINE_EQUIPS = ['machine', 'poulie', 'smith'];
// Marques courantes dans les salles en France (Basic-Fit, Fitness Park, On Air, Keep Cool, salles indépendantes…)
export const MACHINE_BRANDS = ['Technogym', 'Matrix', 'Life Fitness', 'Hammer Strength', 'Panatta', 'gym80', 'Cybex', 'Precor', 'Nautilus', 'Star Trac', 'Eleiko', 'Body-Solid'];
// Fourchette de reps par défaut d'un exo perso, selon son matériel principal
export const defaultReps = (equip) => (['barre', 'smith'].includes(equip) ? [6, 10] : ['pdc'].includes(equip) ? [6, 12] : [8, 12]);
// Choix unique « muscle » → groupe + zone du polygone
export const MUSCLE_PICK = [['pecs', 'Pectoraux'], ['dos', 'Dos'], ['epaules', 'Épaules'], ['biceps', 'Biceps'], ['triceps', 'Triceps'],
  ['quadris', 'Quadriceps'], ['ischios', 'Ischios / fessiers'], ['mollets', 'Mollets'], ['abdos', 'Abdos'], ['', 'Autre']];
export const ZONE_MUSCLE = { pecs: 'Pectoraux', dos: 'Dos', epaules: 'Épaules', biceps: 'Bras', triceps: 'Bras', quadris: 'Jambes', ischios: 'Jambes', mollets: 'Jambes', abdos: 'Abdos' };
export const GRIP_ORDER = ['pronation', 'supination', 'neutre'];

export const ZONES = [
  ['pecs', 'Pecs'], ['dos', 'Dos'], ['epaules', 'Épaules'], ['biceps', 'Biceps'],
  ['triceps', 'Triceps'], ['quadris', 'Quadris'], ['ischios', 'Ischios / fessiers'],
];
export const EXTRA_ZONES = [['mollets', 'Mollets'], ['abdos', 'Abdos']];
export const ALL_ZONES = [...ZONES, ...EXTRA_ZONES];
export const zoneLabel = (z) => ALL_ZONES.find((x) => x[0] === z)?.[1] || 'Autre';
const MUSCLE_ZONE = { Pectoraux: 'pecs', Dos: 'dos', Épaules: 'epaules', Jambes: 'quadris', Bras: 'biceps', Abdos: 'abdos' };

/*
 * Familles d'exercices. std = barèmes de force par matériel (1RM estimé ÷ poids de corps, charge TOTALE
 * équivalente) pour les rangs C, B, A, S (indicatifs, homme ; ×0,65 pour une femme).
 */
// Isolation = un seul muscle visé (une articulation). Le reste = polyarticulaire.
const ISO = new Set(['pecdeck', 'pullover', 'lumbar', 'shrug', 'lateral', 'reardelt', 'facepull', 'legext', 'legcurl', 'calf', 'curl', 'inclcurl', 'preacher',
  'pushdown', 'skull', 'overhead', 'cablecrunch', 'legraise', 'russian', 'abwheel', 'curl-db', 'hammer']);
const F = (id, name, muscle, zone, equips, repMin, repMax, o = {}) => ({
  id: 'p-' + id, name, muscle, zone, equips, equip: equips[0], repMin, repMax, iso: ISO.has(id),
  grips: o.grips || null, widths: !!o.widths, uniOk: o.uni !== false, incBy: o.inc || {}, std: o.std || {}, hidden: !!o.hidden, sec: o.sec || [],
});
const ALLG = ['pronation', 'supination', 'neutre'];
export const PRESETS = [
  F('bench', 'Développé couché', 'Pectoraux', 'pecs', ['barre', 'haltere', 'smith', 'machine'], 6, 10, { widths: true, uni: false, sec: ['triceps', 'epaules'],
    std: { barre: [0.75, 1.0, 1.35, 1.7], haltere: [0.5, 0.7, 0.9, 1.1], smith: [0.8, 1.05, 1.4, 1.75], machine: [0.7, 1.0, 1.3, 1.6] } }),
  F('incline-db', 'Développé incliné', 'Pectoraux', 'pecs', ['haltere', 'barre', 'smith', 'machine'], 8, 12, { uni: false, sec: ['epaules', 'triceps'],
    std: { haltere: [0.5, 0.7, 0.9, 1.1], barre: [0.6, 0.85, 1.15, 1.45], smith: [0.65, 0.9, 1.2, 1.5], machine: [0.6, 0.85, 1.15, 1.45] } }),
  F('pecdeck', 'Écarté pectoraux', 'Pectoraux', 'pecs', ['machine', 'poulie', 'haltere'], 10, 15, { std: { machine: [0.5, 0.75, 1.0, 1.25] } }),
  F('dips', 'Dips', 'Pectoraux', 'pecs', ['pdc', 'machine'], 6, 12, { uni: false, sec: ['triceps'],
    std: { pdc: [1.1, 1.35, 1.6, 1.9], machine: [0.8, 1.1, 1.4, 1.7] } }),
  F('pushup', 'Pompes', 'Pectoraux', 'pecs', ['pdc'], 10, 25, { uni: false, widths: true, sec: ['triceps'] }),
  F('pushup-incl', 'Pompes inclinées (mains surélevées)', 'Pectoraux', 'pecs', ['pdc'], 10, 25, { uni: false, sec: ['triceps'] }),
  F('pushup-decl', 'Pompes déclinées (pieds surélevés)', 'Pectoraux', 'pecs', ['pdc'], 8, 20, { uni: false, sec: ['epaules', 'triceps'] }),
  F('pushup-close', 'Pompes serrées (triceps)', 'Bras', 'triceps', ['pdc'], 8, 20, { uni: false, sec: ['pecs'] }),
  F('pushup-pike', 'Pompes piquées (épaules)', 'Épaules', 'epaules', ['pdc'], 6, 15, { uni: false, sec: ['triceps'] }),
  F('pullup', 'Tractions', 'Dos', 'dos', ['pdc'], 5, 10, { grips: ALLG, widths: true, uni: false, sec: ['biceps'],
    std: { pdc: [1.0, 1.25, 1.5, 1.75] } }),
  F('latpull', 'Tirage vertical', 'Dos', 'dos', ['poulie', 'machine'], 8, 12, { grips: ALLG, widths: true, sec: ['biceps'],
    std: { poulie: [0.6, 0.85, 1.1, 1.35], machine: [0.6, 0.85, 1.1, 1.35] } }),
  F('row', 'Rowing', 'Dos', 'dos', ['barre', 'haltere', 'machine', 'poulie', 'smith', 'kb'], 6, 10, { grips: ALLG, sec: ['biceps'],
    std: { barre: [0.6, 0.85, 1.15, 1.45], haltere: [0.6, 0.85, 1.15, 1.45], machine: [0.6, 0.85, 1.15, 1.45], poulie: [0.6, 0.85, 1.1, 1.35], smith: [0.6, 0.85, 1.15, 1.45] } }),
  F('tbar', 'Rowing T-Bar', 'Dos', 'dos', ['machine', 'barre'], 8, 12, { grips: ['neutre', 'pronation'], widths: true, uni: false, sec: ['biceps'], inc: { barre: 5 },
    std: { machine: [0.6, 0.85, 1.15, 1.45], barre: [0.6, 0.85, 1.15, 1.45] } }),
  F('pullover', 'Pull-over', 'Dos', 'dos', ['haltere', 'poulie', 'machine'], 10, 15, { uni: false, sec: ['pecs'], inc: { haltere: 2 } }),
  F('lumbar', 'Extension lombaire', 'Dos', 'dos', ['pdc', 'disque', 'haltere', 'kb', 'machine'], 10, 15, { uni: false, sec: ['ischios'] }),
  F('seatedrow', 'Tirage horizontal', 'Dos', 'dos', ['poulie', 'machine'], 8, 12, { grips: ALLG, widths: true, sec: ['biceps'],
    std: { poulie: [0.6, 0.85, 1.1, 1.35], machine: [0.6, 0.85, 1.1, 1.35] } }),
  F('deadlift', 'Soulevé de terre', 'Dos', 'dos', ['barre'], 3, 6, { uni: false, sec: ['ischios', 'quadris'], inc: { barre: 5 }, std: { barre: [1.25, 1.75, 2.25, 2.75] } }),
  F('shrug', 'Shrugs (trapèzes)', 'Dos', 'dos', ['barre', 'haltere', 'machine', 'smith'], 10, 15),
  F('ohp', 'Développé militaire', 'Épaules', 'epaules', ['barre', 'haltere', 'machine', 'smith', 'kb'], 6, 10,
    { sec: ['triceps'], std: { barre: [0.5, 0.7, 0.9, 1.1], haltere: [0.4, 0.6, 0.8, 1.0], machine: [0.5, 0.7, 0.9, 1.1], smith: [0.55, 0.75, 0.95, 1.15] } }),
  F('lateral', 'Élévations latérales', 'Épaules', 'epaules', ['haltere', 'poulie', 'machine'], 12, 20, { inc: { haltere: 1, poulie: 1.25 },
    std: { haltere: [0.2, 0.3, 0.4, 0.5], poulie: [0.1, 0.15, 0.2, 0.25], machine: [0.3, 0.45, 0.6, 0.75] } }),
  F('reardelt', 'Oiseau / pec deck inversé (arrière d’épaule)', 'Épaules', 'epaules', ['machine', 'haltere', 'poulie'], 12, 20, { inc: { haltere: 1 } }),
  F('facepull', 'Face pull', 'Épaules', 'epaules', ['poulie'], 12, 20, { uni: false, std: { poulie: [0.3, 0.45, 0.6, 0.75] } }),
  F('squat', 'Squat', 'Jambes', 'quadris', ['barre', 'smith', 'haltere', 'kb'], 5, 8, { uni: false, sec: ['ischios'], std: { barre: [1.0, 1.5, 2.0, 2.5], smith: [1.1, 1.6, 2.1, 2.6] } }),
  F('hack', 'Hack squat', 'Jambes', 'quadris', ['machine'], 8, 12, { inc: { machine: 10 } }),
  F('legpress', 'Presse à cuisses', 'Jambes', 'quadris', ['machine'], 8, 12, { inc: { machine: 10 }, std: { machine: [1.75, 2.5, 3.5, 4.5] } }),
  F('bulgarian', 'Fentes bulgares', 'Jambes', 'quadris', ['haltere', 'barre', 'smith', 'kb'], 8, 12, { sec: ['ischios'], std: { haltere: [0.4, 0.7, 1.0, 1.3] } }),
  F('lunge', 'Fentes', 'Jambes', 'quadris', ['haltere', 'barre', 'smith', 'kb'], 8, 12, { sec: ['ischios'] }),
  F('legext', 'Leg extension', 'Jambes', 'quadris', ['machine'], 10, 15, { std: { machine: [0.6, 0.9, 1.2, 1.5] } }),
  F('rdl', 'Soulevé de terre roumain', 'Jambes', 'ischios', ['barre', 'haltere', 'smith', 'kb'], 6, 10, { sec: ['dos'], inc: { barre: 5 }, std: { barre: [1.0, 1.4, 1.8, 2.2], haltere: [0.8, 1.1, 1.45, 1.8] } }),
  F('hipthrust', 'Hip thrust', 'Jambes', 'ischios', ['barre', 'machine', 'smith'], 8, 12, { uni: false, inc: { barre: 5 },
    std: { barre: [1.25, 1.75, 2.4, 3.0], machine: [1.25, 1.75, 2.4, 3.0], smith: [1.25, 1.75, 2.4, 3.0] } }),
  F('legcurl', 'Leg curl', 'Jambes', 'ischios', ['machine'], 10, 15, { std: { machine: [0.5, 0.7, 0.95, 1.2] } }),
  F('calf', 'Mollets', 'Jambes', 'mollets', ['machine', 'smith', 'haltere', 'pdc'], 10, 15),
  F('powerclean', 'Power clean', 'Jambes', 'quadris', ['barre'], 2, 5, { uni: false, sec: ['ischios', 'dos'] }),
  F('kbswing', 'Kettlebell swing', 'Jambes', 'ischios', ['kb', 'haltere'], 12, 20, { uni: false, inc: { kb: 4 } }),
  F('curl', 'Curl biceps', 'Bras', 'biceps', ['barre', 'ez', 'haltere', 'poulie', 'machine'], 8, 12, { grips: ['supination', 'neutre', 'pronation'], inc: { haltere: 1 },
    std: { barre: [0.35, 0.5, 0.65, 0.8], ez: [0.35, 0.5, 0.65, 0.8], haltere: [0.3, 0.44, 0.6, 0.76], poulie: [0.3, 0.45, 0.6, 0.75], machine: [0.3, 0.45, 0.6, 0.75] } }),
  F('inclcurl', 'Curl incliné', 'Bras', 'biceps', ['haltere', 'poulie'], 8, 12, { grips: ['supination', 'neutre'], inc: { haltere: 1 } }),
  F('preacher', 'Curl pupitre', 'Bras', 'biceps', ['ez', 'haltere', 'machine', 'barre'], 8, 12, { grips: ['supination', 'neutre'], inc: { haltere: 1 },
    std: { ez: [0.3, 0.42, 0.55, 0.7], barre: [0.3, 0.42, 0.55, 0.7], haltere: [0.25, 0.36, 0.48, 0.62], machine: [0.3, 0.42, 0.55, 0.7] } }),
  F('pushdown', 'Extension triceps poulie', 'Bras', 'triceps', ['poulie'], 10, 15, { grips: ALLG, std: { poulie: [0.35, 0.5, 0.7, 0.9] } }),
  F('skull', 'Barre au front', 'Bras', 'triceps', ['ez', 'barre', 'haltere'], 8, 12, { uni: false, std: { ez: [0.3, 0.45, 0.6, 0.75], barre: [0.3, 0.45, 0.6, 0.75] } }),
  F('overhead', 'Extension triceps nuque', 'Bras', 'triceps', ['haltere', 'poulie', 'ez'], 10, 15),
  F('cablecrunch', 'Crunch à la poulie', 'Abdos', 'abdos', ['poulie', 'machine'], 10, 15, { uni: false }),
  F('legraise', 'Relevés de jambes', 'Abdos', 'abdos', ['pdc'], 10, 20, { uni: false }),
  F('russian', 'Russian twist', 'Abdos', 'abdos', ['pdc', 'disque', 'haltere', 'kb'], 16, 30, { uni: false }),
  F('abwheel', 'Roue abdominale', 'Abdos', 'abdos', ['pdc'], 6, 15, { uni: false }),
  // Anciens exos (v1.0–1.5) fusionnés dans une famille : gardés pour lire les vieilles données, cachés de la liste.
  F('chest-press', 'Presse pectoraux', 'Pectoraux', 'pecs', ['machine'], 8, 12, { hidden: true }),
  F('db-press', 'Développé épaules haltères', 'Épaules', 'epaules', ['haltere'], 8, 12, { hidden: true }),
  F('curl-db', 'Curl haltères', 'Bras', 'biceps', ['haltere'], 8, 12, { hidden: true }),
  F('hammer', 'Curl marteau', 'Bras', 'biceps', ['haltere'], 8, 12, { hidden: true }),
];
// Ancien exo → [famille, variante]
export const LEGACY = {
  'p-chest-press': ['p-bench', { equip: 'machine' }],
  'p-db-press': ['p-ohp', { equip: 'haltere' }],
  'p-curl-db': ['p-curl', { equip: 'haltere', grip: 'supination' }],
  'p-hammer': ['p-curl', { equip: 'haltere', grip: 'neutre' }],
};

export const roundKg = (x) => Math.round(x * 4) / 4;
export const roundTo = (x, step) => (step > 0 ? roundKg(Math.round(x / step) * step) : roundKg(x));
export const e1rm = (kg, reps) => (!kg || !reps ? 0 : reps === 1 ? kg : kg * (1 + reps / 30)); // Epley

export function allExercises(db, withHidden = false) {
  return [...PRESETS.filter((e) => withHidden || !e.hidden).map((e) => { const p = db.exPrefs[e.id] || {}; const equips = p.equips ? [...new Set([...e.equips, ...p.equips])] : e.equips;
    const grips = p.grips ? GRIP_ORDER.filter((g) => (e.grips || []).includes(g) || p.grips.includes(g)) : e.grips;
    return { ...e, ...p, name: p.name || e.name, baseName: e.name, equips, equip: e.equip, grips: grips?.length ? grips : null, incOverride: p.inc ?? null }; }), ...db.customEx.map(customFamily)];
}
function customFamily(c) {
  const equips = c.equips?.length ? c.equips : [c.equip || 'machine'];
  return { ...c, incOverride: c.inc ?? null, equips, equip: equips[0], zone: c.zone || MUSCLE_ZONE[c.muscle] || null, grips: c.grips?.length ? c.grips : null, widths: false, uniOk: true, incBy: {}, std: {}, sec: [], custom: true };
}
export function getEx(db, id) {
  return allExercises(db, true).find((e) => e.id === id) ||
    { id, name: 'Exercice supprimé', muscle: 'Autre', zone: null, equips: ['machine'], equip: 'machine', repMin: 8, repMax: 12, grips: null, widths: false, uniOk: true, incBy: {}, std: {}, sec: [] };
}
export const musclesOf = (ex) => [...new Set([ex.muscle, ...(ex.sec || []).map((z) => ZONE_MUSCLE[z])].filter(Boolean))];
export const zoneOf = (ex) => ex.zone || MUSCLE_ZONE[ex.muscle] || null;

// ---------- Variantes ----------
export function normVariant(ex, v = {}) {
  let e0 = v.equip;
  if ((e0 === 'lest' || e0 === 'assiste') && ex.equips.includes('pdc')) e0 = 'pdc';
  const equip = ex.equips.includes(e0) ? e0 : ex.equip;
  const out = { equip };
  if (ex.grips) out.grip = ex.grips.includes(v.grip) ? v.grip : ex.grips[0];
  if (ex.widths) out.width = WIDTHS[v.width] ? v.width : 'normale';
  if (ex.uniOk && v.uni) out.uni = true;
  const m = typeof v.machine === 'string' ? v.machine.trim().slice(0, 40) : '';
  if (m && MACHINE_EQUIPS.includes(equip)) out.machine = m;
  return out;
}
export const vkey = (v) => [v.equip, v.grip || '', v.width || '', v.uni ? 'u' : '', (v.machine || '').toLowerCase()].join('|');
export const itemVariant = (db, it) => normVariant(getEx(db, it.exId), it.variant || {});
export const itemVkey = (db, it) => vkey(itemVariant(db, it));
export function variantLabel(ex, v, short = false) {
  const p = [];
  if (ex.equips.length > 1 || !short) p.push(EQUIP[v.equip]);
  if (v.grip && ex.grips && (ex.grips.length > 1)) p.push(GRIPS[v.grip].toLowerCase());
  if (v.width && v.width !== 'normale') p.push('prise ' + WIDTHS[v.width].toLowerCase());
  if (v.uni) p.push(ex.muscle === 'Jambes' ? 'une jambe' : 'un bras');
  if (v.machine) p.push(v.machine);
  return p.join(' · ');
}
export const hasOptions = (ex) => ex.equips.length > 1 || !!ex.grips || ex.widths || ex.uniOk || ex.equips.some((e) => MACHINE_EQUIPS.includes(e));
export const incFor = (ex, equip) => (ex.incOverride != null ? ex.incOverride : ex.incBy?.[equip] ?? INC[equip] ?? 2.5);
export function loadShort(v) {
  const base = v.equip === 'haltere' ? 'kg / haltère' : isBW(v) ? 'Lest ±' : 'kg';
  return v.uni && v.equip !== 'haltere' ? base + ' / côté' : base;
}
// Charge totale équivalente (poids du corps inclus pour lesté / assisté, haltères et unilatéral ×2)
export function totalLoad(v, kg, bw) {
  kg = kg || 0;
  if (v.equip === 'assiste') return Math.max(0, bw - Math.abs(kg)); // ancien format
  if (isBW(v)) return Math.max(0, bw + kg); // + lest, − aide (élastique, machine)
  return v.equip === 'haltere' || v.uni ? kg * 2 : kg;
}
export const bodyWeight = (db, pid) => db.weights.filter((w) => w.pid === pid).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kg || 75;
// « meilleure » charge d'une série selon le matériel (moins d'aide = mieux)
const better = (equip) => (equip === 'assiste' ? (a, b) => a < b : (a, b) => a > b);
// Texte d'une charge : « +10 kg », « aide 15 kg », « PDC »
export const kgLabel = (v, k) => (isBW(v) ? (k > 0 ? `+${fmt(k, 2)} kg` : k < 0 ? `aide ${fmt(-k, 2)} kg` : 'PDC') : `${fmt(k || 0, 2)} kg`);

// Historique (plus récent d'abord). Avec vk : une seule variante ; sinon toutes.
export function exHistory(db, pid, exId, vk = null) {
  const out = [];
  const ex = getEx(db, exId);
  const bw = bodyWeight(db, pid);
  const ws = db.workouts.filter((w) => w.pid === pid).sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start);
  for (const w of ws) {
    for (const it of w.items) {
      if (it.exId !== exId) continue;
      const v = normVariant(ex, it.variant || {});
      const k = vkey(v);
      if (vk != null && k !== vk) continue;
      const sets = it.sets.filter((s) => s.done && s.reps > 0);
      if (!sets.length) continue;
      const cmp = better(v.equip);
      const top = sets.reduce((a, s) => (cmp(s.kg || 0, a) ? s.kg || 0 : a), sets[0].kg || 0);
      out.push({
        date: w.date, wid: w.id, sets, top, v, vk: k, form: w.readiness?.level ?? null,
        e1rm: Math.max(...sets.map((s) => e1rm(totalLoad({ ...v, uni: false, equip: v.equip === 'haltere' ? 'machine' : v.equip }, s.kg, bw), s.reps))),
        reps: sets.reduce((a, s) => a + s.reps, 0),
        vol: sets.reduce((a, s) => a + Math.max(0, s.kg || 0) * s.reps, 0),
      });
    }
  }
  return out;
}
export function bestE1rm(db, pid, exId, vk) {
  const H = exHistory(db, pid, exId, vk);
  return H.length ? Math.max(...H.map((x) => x.e1rm)) : 0;
}
// Variante utilisée la dernière fois (pour présélectionner)
export function lastVariant(db, pid, exId) {
  const H = exHistory(db, pid, exId);
  return H.length ? H[0].v : normVariant(getEx(db, exId));
}
export function usedMachines(db, pid) {
  const s = new Set();
  for (const w of db.workouts) if (w.pid === pid) for (const it of w.items) if (it.variant?.machine) s.add(it.variant.machine);
  return [...s].slice(0, 30);
}

/*
 * SURCHARGE PROGRESSIVE — double progression adaptée au ressenti
 * - Haut de fourchette atteint sur toutes les séries (pas à l'échec) → +incrément, retour en bas de fourchette.
 * - Toutes les séries « Facile » / « Correct » (3-4 reps en réserve) → +2 reps par série
 *   (rythme Débutant : charge directe si on frôle le haut de fourchette).
 * - Sinon +1 rep par série. « À fond » en haut de fourchette → consolider.
 * - 3 séances sans progrès (hors jours de fatigue) → décharge.
 * pace : 'debutant' | 'standard' | 'prudent'
 */
export function suggest(db, pid, exId, vk = null, pace = db.settings?.pace || 'standard') {
  const ex = getEx(db, exId);
  const v = vk ? normVariant(ex, Object.fromEntries(['equip', 'grip', 'width', 'uni', 'machine'].map((k, i) => [k, vk.split('|')[i] === 'u' ? true : vk.split('|')[i] || undefined]))) : normVariant(ex);
  const H = exHistory(db, pid, exId, vk ?? vkey(v));
  const inc = incFor(ex, v.equip);
  const bwEx = isBW(v);
  const kgTxt = (k) => kgLabel(v, k);
  if (!H.length) {
    return { kind: 'new', title: 'Première fois', target: `3 × ${ex.repMin}–${ex.repMax}`, plan: null,
      why: `Choisis une charge qui te permet ${ex.repMin} à ${ex.repMax} reps propres en gardant 1–2 reps en réserve. Ce sera ta référence pour cette variante.` };
  }
  const Hn = H.filter((x) => !isTired(x.form));
  const last = Hn[0] || H[0];
  const dd = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
  const tiredNote = H[0] !== last ? ` (Ta séance du ${dd(H[0].date)} faite fatigué n'est pas comptée : base = séance du ${dd(last.date)}.)` : '';
  const top = last.top;
  const atTop = last.sets.filter((s) => (s.kg || 0) === top);
  const n = last.sets.length;
  const rpes = atTop.map((s) => s.rpe).filter(Boolean);
  const maxRpe = rpes.length ? Math.max(...rpes) : null;
  const easy = rpes.length === atTop.length && rpes.length > 0 && maxRpe <= 7;
  const allMax = atTop.every((s) => s.reps >= ex.repMax);
  const assist = bwEx && top < 0; // aide (élastique / machine) : « monter » = moins d'aide
  const nextKg = roundKg(top + inc);
  const upTitle = assist ? `−${fmt(Math.min(inc, -top), 2)} kg d’aide` : bwEx && top === 0 ? `+${fmt(inc, 2)} kg de lest` : `+${fmt(inc, 2)} kg`;
  const up = (why) => ({ kind: 'up', title: upTitle, target: `${n} × ${ex.repMin} @ ${kgTxt(nextKg)}`,
    plan: Array.from({ length: n }, () => ({ kg: nextKg, reps: ex.repMin })), why: why + tiredNote });
  const failCap = pace === 'prudent' ? 9 : 10;
  if (allMax && (maxRpe == null || maxRpe < failCap)) {
    return up(`Toutes tes séries à ${kgTxt(top)} ont atteint ${ex.repMax} reps${easy ? ' en restant faciles' : ''} : palier validé. On ${assist ? 'réduit l’aide' : 'monte la charge'} et on repart à ${ex.repMin} reps.`);
  }
  if (allMax) {
    return { kind: 'hold', title: 'Consolide', target: `${n} × ${ex.repMax} @ ${kgTxt(top)}`, plan: last.sets.map((s) => ({ kg: s.kg || 0, reps: s.reps })),
      why: `Haut de fourchette atteint mais ${maxRpe >= 10 ? 'à l’échec' : 'très dur'}. Refais la même chose avec 1 à 2 reps en réserve avant de monter.` + tiredNote };
  }
  const step = easy && pace !== 'prudent' ? 2 : 1;
  if (easy && pace === 'debutant' && atTop.every((s) => s.reps + step >= ex.repMax)) {
    return up(`Tout était facile la dernière fois et tu frôles le haut de ta fourchette : on ${assist ? 'réduit l’aide' : 'monte la charge'} directement.`);
  }
  if (Hn.length >= 3) {
    const h3 = Hn.slice(0, 3);
    const reps = (x) => x.sets.filter((s) => (s.kg || 0) === x.top).reduce((a, s) => a + s.reps, 0);
    if (h3.every((x) => x.top === top) && reps(h3[0]) <= reps(h3[2])) {
      const kg = bwEx ? roundKg(top - 2 * inc) : Math.max(0, roundTo(top * 0.9, inc));
      return { kind: 'deload', title: 'Décharge', target: `${n} × ${ex.repMax} @ ${kgTxt(kg)}`, plan: Array.from({ length: n }, () => ({ kg, reps: ex.repMax })),
        why: `3 séances à ${kgTxt(top)} sans gagner de reps : tu stagnes. Allège un peu, travaille propre, puis reprends la progression. Vérifie sommeil, protéines et récupération.` };
    }
  }
  const plan = last.sets.map((s) => ({ kg: s.kg || 0, reps: (s.kg || 0) === top ? Math.min(s.reps + step, ex.repMax) : s.reps }));
  return { kind: 'reps', title: `+${step} rep${step > 1 ? 's' : ''}`, target: `${kgTxt(top)} × ${plan.map((s) => s.reps).join('/')}`, plan,
    why: (easy ? `Toutes tes séries étaient faciles la dernière fois (3-4 reps en réserve) : vise +${step} reps par série.`
      : `Garde ${kgTxt(top)} et gagne une rep par série.`) + ` Quand toutes tes séries atteignent ${ex.repMax} reps, ${assist ? 'l’aide baissera' : 'la charge montera'}.` + tiredNote };
}

// ---------- Niveaux (polygone D → S) ----------
export const RANKS = ['D', 'C', 'B', 'A', 'S'];
function scoreFromRatio(r, t) {
  if (r < t[0]) return Math.max(0, r / t[0]);
  for (let i = 0; i < 3; i++) if (r < t[i + 1]) return 1 + i + (r - t[i]) / (t[i + 1] - t[i]);
  return Math.min(5, 4 + (r - t[3]) / (t[3] * 0.25));
}
export const rankOf = (score) => RANKS[Math.min(4, Math.floor(score))];
export function strengthProfile(db, pid, bw, sex, asOf = todayISO()) {
  const sexF = sex === 'F' ? 0.65 : 1;
  const best = {};
  for (const w of db.workouts) {
    if (w.pid !== pid || w.date > asOf || daysBetween(w.date, asOf) > 120) continue;
    for (const it of w.items) {
      const ex = getEx(db, it.exId);
      const v = normVariant(ex, it.variant || {});
      const std = ex.std?.[v.equip];
      if (!std) continue;
      const t = std.map((x) => x * sexF);
      for (const s of it.sets) {
        if (!s.done || !s.reps || s.reps > 15) continue;
        const sc = scoreFromRatio(e1rm(totalLoad(v, s.kg, bw), s.reps) / bw, t);
        if (!best[ex.zone] || sc > best[ex.zone].score) best[ex.zone] = { score: sc, ex, v, t, date: w.date };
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
      const need = b.t[ri] * bw; // 1RM total nécessaire pour le rang suivant
      let kg = need;
      if (isBW(b.v)) kg = need - bw; // négatif = aide encore autorisée
      else if (b.v.equip === 'haltere' || b.v.uni) kg = need / 2;
      next = { rank: RANKS[ri + 1], ex: `${b.ex.name} (${variantLabel(b.ex, b.v, true) || EQUIP[b.v.equip]})`, kg1rm: kg, assist: isBW(b.v) && kg < 0 };
    }
    return { z, label, score: b.score, rank, ex: `${b.ex.name}`, date: b.date, next };
  });
  const rated = zones.filter((x) => x.rank);
  const avg = rated.length ? zones.reduce((a, x) => a + x.score, 0) / zones.length : 0;
  return { zones, overall: rated.length ? rankOf(avg) : null, avg, rated: rated.length };
}

// ---------- Volume hebdo par muscle ----------
export function weeklyVolume(db, pid, ws) {
  const we = todayISO(new Date(isoToDate(ws).getTime() + 6 * 864e5));
  const sets = {}, sessions = { muscu: 0, sprint: 0 };
  for (const w of db.workouts) {
    if (w.pid !== pid || w.date < ws || w.date > we) continue;
    sessions.muscu++;
    for (const it of w.items) {
      const ex = getEx(db, it.exId);
      const z = zoneOf(ex);
      const n = it.sets.filter((s) => s.done).length;
      if (z) sets[z] = (sets[z] || 0) + n;
      for (const z2 of ex.sec || []) if (z2 !== z) sets[z2] = (sets[z2] || 0) + n / 2; // muscle secondaire = ½ série
    }
  }
  for (const s of db.sprints) if (s.pid === pid && s.status === 'done' && s.date >= ws && s.date <= we) sessions.sprint++;
  return { ws, we, sets, sessions };
}
export const VOL_TARGET = [10, 20];
