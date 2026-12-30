// Gamification : points (XP), niveaux de joueur, succès.
// Tout est recalculé à partir de l'historique (rien à stocker, rien à tricher).
import { addDays } from './util.js';
import * as X from './exercises.js';
import { kindOf, RUN_KINDS, runKm, sprintPBs, weekStart, runProfile, paceOf } from './logic.js';
const LEG_ZONES = ['quadris', 'ischios', 'mollets'];

const tired = (r) => r?.level != null && r.level <= 2;

// XP de chaque séance / sortie, dans l'ordre chronologique.
export function xpLedger(db, pid) {
  const events = [
    ...db.workouts.filter((w) => w.pid === pid).map((w) => ({ t: 'w', date: w.date, ts: w.start || 0, x: w })),
    ...db.sprints.filter((s) => s.pid === pid && s.status === 'done').map((s) => ({ t: 'r', date: s.date, ts: 1, x: s })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
  const best = {}; // meilleur 1RM estimé par exo+variante
  const pb = {}; // meilleurs chronos par distance
  const weeks = new Set();
  const out = [];
  const bw = X.bodyWeight(db, pid);
  const lastZone = {}; // dernière date travaillée par muscle
  let firstDate = null;
  for (const e of events) {
    const meta = {};
    const parts = [];
    const add = (label, n) => { if (n > 0) parts.push([label, Math.round(n)]); };
    const wk = weekStart(e.date);
    const prevWk = addDays(wk, -7);
    let streak = 1;
    for (let k = prevWk, i = 0; weeks.has(k) && i < 52; i++) { streak++; k = addDays(k, -7); }
    if (e.t === 'w') {
      const w = e.x;
      add('Séance terminée', 50);
      const sets = w.items.reduce((a, it) => a + X.effSets(it.sets), 0);
      add('Séries validées', Math.min(sets, 25) * 4);
      let prs = 0, gains = 0;
      for (const it of w.items) {
        const ex = X.getEx(db, it.exId);
        const v = X.normVariant(ex, it.variant || {});
        const k = it.exId + '#' + X.vkey(v);
        const now = Math.max(0, ...it.sets.filter((s) => s.done && s.reps && X.isWork(s)).map((s) => X.e1rm(X.totalLoad(v, s.kg, bw), s.reps)));
        if (!now) continue;
        if (best[k] != null) { if (now > best[k] * 1.005) prs++; else if (now >= best[k] * 0.98) gains++; }
        best[k] = Math.max(best[k] || 0, now);
      }
      add(`Record${prs > 1 ? 's' : ''} battu${prs > 1 ? 's' : ''} (${prs})`, prs * 25);
      // Jambes : bonus (séance la plus dure, la plus souvent zappée)
      const zs = {};
      for (const it of w.items) { const z = X.zoneOf(X.getEx(db, it.exId)); if (z) zs[z] = (zs[z] || 0) + X.effSets(it.sets); }
      const legSets = LEG_ZONES.reduce((a, z) => a + (zs[z] || 0), 0);
      if (legSets >= 6) add('Bonus jambes', 25 + Math.min(legSets, 15) * 3);
      else if (legSets) add('Bonus jambes', legSets * 3);
      // Muscle négligé : retravaillé après 10 jours ou plus
      let neg = 0;
      for (const z of Object.keys(zs)) if (lastZone[z] && (Date.parse(e.date) - Date.parse(lastZone[z])) / 864e5 >= 10) neg++;
      if (neg) add(`Muscle${neg > 1 ? 's' : ''} négligé${neg > 1 ? 's' : ''} retravaillé${neg > 1 ? 's' : ''}`, Math.min(neg, 3) * 10);
      for (const z of Object.keys(zs)) lastZone[z] = e.date;
      Object.assign(meta, { prs, legSets, zones: Object.keys(zs), sets, tired: tired(w.readiness), hour: w.start ? new Date(w.start).getHours() : null, dur: w.end && w.start ? (w.end - w.start) / 6e4 : 0 });
      add('Perfs maintenues', gains * 5);
      if (w.items.some((it) => it.group)) add('Superset', 10);
      if (tired(w.readiness)) add('Mérite : venu malgré la fatigue', 20);
    } else {
      const s = e.x;
      add('Sortie terminée', 40);
      const km = runKm(s);
      add(`Distance (${Math.round(km * 10) / 10} km)`, Math.min(km, 20) * 4);
      let n = 0;
      for (const b of s.blocks || []) for (const t of b.times || []) {
        if (!t) continue;
        const kk = String(b.dist);
        if (pb[kk] != null && t < pb[kk]) n++;
        pb[kk] = pb[kk] == null ? t : Math.min(pb[kk], t);
      }
      add(`Record${n > 1 ? 's' : ''} de chrono`, Math.min(n, 3) * 25);
      if (tired(s.readiness)) add('Mérite : venu malgré la fatigue', 20);
      Object.assign(meta, { prs: n, tired: tired(s.readiness), km, run: true });
    }
    if (!weeks.has(wk) && streak > 1) add(`Régularité (${streak} semaines d’affilée)`, Math.min(streak, 8) * 10);
    if (firstDate && (Date.parse(e.date) - Date.parse(out.at(-1).date)) / 864e5 >= 21) { add('Le retour', 30); meta.comeback = true; }
    firstDate = firstDate || e.date;
    weeks.add(wk);
    out.push({ id: e.x.id, kind: e.t, date: e.date, wk, xp: parts.reduce((a, p) => a + p[1], 0), parts, meta });
  }
  return out;
}
// Niveau : il faut 50·n·(n−1) XP pour atteindre le niveau n (100, 300, 600, 1000…)
export const xpForLevel = (n) => 50 * n * (n - 1);
const TITLES = [[1, 'Recrue'], [3, 'Habitué'], [5, 'Régulier'], [8, 'Costaud'], [12, 'Machine'], [16, 'Bête de salle'], [20, 'Légende']];
export const levelTitle = (n) => [...TITLES].reverse().find((t) => n >= t[0])[1];
export function level(xp) {
  let n = 1;
  while (xpForLevel(n + 1) <= xp) n++;
  const from = xpForLevel(n), to = xpForLevel(n + 1);
  const title = [...TITLES].reverse().find((t) => n >= t[0])[1];
  return { n, title, xp, from, to, pct: (xp - from) / (to - from) };
}
// XP d'un succès, selon la difficulté. Les succès liés à un rang restent acquis même si le rang redescend (p.won).
export const ACH_XP = { first: 25, s10: 100, s25: 250, s50: 500, s100: 1000, pr: 25, t1: 25, t10: 75, t50: 200, t100: 400, km10: 50, km100: 300, km500: 1000, ss: 25,
  streak4: 100, streak8: 250, tired: 50, rankB: 75, rankA: 250, rankS: 750, weigh10: 50, meas5: 75, early: 25, night: 25, legday: 150, legs10: 150, hat: 75, pain: 75,
  hybrid: 50, comeback: 25, monster: 75, marathon: 50, complete: 150, weekend: 50, poly: 300, notes: 50, semi: 400, sub25: 200, rocket: 300, runner: 200 };
export const KEEP_ACH = ['rankB', 'rankA', 'rankS', 'poly', 'rocket', 'runner'];
export function playerStats(db, pid) {
  const led = xpLedger(db, pid), ach = achievements(db, pid);
  const achXp = ach.reduce((a, x) => a + (x.ok ? x.xp : 0), 0);
  return { ledger: led, ach, achXp, total: led.reduce((a, e) => a + e.xp, 0) + achXp };
}

// ---------- Succès ----------
export function achievements(db, pid) {
  const W = db.workouts.filter((w) => w.pid === pid);
  const R = db.sprints.filter((s) => s.pid === pid && s.status === 'done');
  const n = W.length + R.length;
  let tonnage = 0;
  for (const w of W) for (const it of w.items) for (const s of it.sets) if (s.done && s.t !== 'w') tonnage += Math.max(0, s.kg || 0) * (s.reps || 0);
  const km = R.reduce((a, s) => a + runKm(s), 0);
  const led = xpLedger(db, pid);
  const prs = led.some((e) => e.parts.some((p) => p[0].startsWith('Record')));
  const maxStreak = (() => { let m = 0; for (const e of led) for (const p of e.parts) { const mm = p[0].match(/\((\d+) semaines/); if (mm) m = Math.max(m, +mm[1]); } return Math.max(m, n ? 1 : 0); })();
  const prof = X.strengthProfile(db, pid, X.bodyWeight(db, pid), db.profiles.find((p) => p.id === pid)?.sex);
  const best = Math.max(-1, ...prof.zones.filter((z) => z.rank).map((z) => X.RANKS.indexOf(z.rank)));
  const weighs = db.weights.filter((w) => w.pid === pid).length;
  const ledW = led.filter((e) => e.kind === 'w');
  const legWeeks = new Set(ledW.filter((e) => e.meta.legSets >= 6).map((e) => e.wk));
  let legStreak = 0;
  for (const w of legWeeks) { let n = 1, k = addDays(w, -7); while (legWeeks.has(k)) { n++; k = addDays(k, -7); } legStreak = Math.max(legStreak, n); }
  const zonesByWeek = {};
  for (const e of ledW) for (const z of e.meta.zones) (zonesByWeek[e.wk] = zonesByWeek[e.wk] || new Set()).add(z);
  const fullWeek = Object.values(zonesByWeek).some((set) => X.ZONES.every(([z]) => set.has(z)));
  const days = new Set([...W.map((w) => w.date), ...R.map((s) => s.date)]);
  const weekend = [...days].some((d) => new Date(d + 'T12:00').getDay() === 6 && days.has(addDays(d, 1)));
  const runProf = runProfile(db, pid, db.profiles.find((p) => p.id === pid)?.sex);
  const meas = db.measures.filter((m) => m.pid === pid).length;
  const L = [
    ['first', 'Premier pas', 'Termine ta première séance', n >= 1, 'flag'],
    ['s10', 'Habitué', '10 séances terminées', n >= 10, 'flame'],
    ['s25', 'Assidu', '25 séances terminées', n >= 25, 'flame'],
    ['s50', 'Acharné', '50 séances terminées', n >= 50, 'flame'],
    ['s100', 'Centurion', '100 séances terminées', n >= 100, 'flame'],
    ['pr', 'Premier record', 'Bats un de tes records', prs, 'trophy'],
    ['t1', 'Une tonne', '1 t soulevée au total', tonnage >= 1000, 'dumbbell'],
    ['t10', 'Dix tonnes', '10 t soulevées au total', tonnage >= 10000, 'dumbbell'],
    ['t50', 'Déménageur', '50 t soulevées au total', tonnage >= 50000, 'dumbbell'],
    ['t100', 'Grue humaine', '100 t soulevées au total', tonnage >= 100000, 'dumbbell'],
    ['km10', 'Premiers kilomètres', '10 km courus', km >= 10, 'shoe'],
    ['km100', 'Cent bornes', '100 km courus', km >= 100, 'shoe'],
    ['km500', 'Globe-trotteur', '500 km courus', km >= 500, 'shoe'],
    ['ss', 'Enchaîneur', 'Fais ton premier superset', W.some((w) => w.items.some((it) => it.group)), 'link'],
    ['streak4', 'Régulier', '4 semaines actives d’affilée', maxStreak >= 4, 'calendar'],
    ['streak8', 'Inarrêtable', '8 semaines actives d’affilée', maxStreak >= 8, 'calendar'],
    ['tired', 'Mental d’acier', 'Termine une séance malgré la fatigue', [...W, ...R].some((x) => tired(x.readiness)), 'shield'],
    ['rankB', 'Rang B', 'Atteins le rang B sur un muscle', best >= 2, 'medal'],
    ['rankA', 'Rang A', 'Atteins le rang A sur un muscle', best >= 3, 'medal'],
    ['rankS', 'Élite', 'Atteins le rang S sur un muscle', best >= 4, 'medal'],
    ['weigh10', 'Sur la balance', '10 pesées enregistrées', weighs >= 10, 'scale'],
    ['meas5', 'Mètre ruban', '5 relevés de mensurations', meas >= 5, 'ruler'],
    ['early', 'Lève-tôt', 'Commence une séance avant 7 h', ledW.some((e) => e.meta.hour != null && e.meta.hour < 7), 'flame'],
    ['night', 'Oiseau de nuit', 'Commence une séance après 22 h', ledW.some((e) => e.meta.hour != null && e.meta.hour >= 22), 'flame'],
    ['legday', 'Jamais sauté le leg day', 'Séance jambes 4 semaines d’affilée', legStreak >= 4, 'up'],
    ['legs10', 'Pilier', '10 séances jambes', ledW.filter((e) => e.meta.legSets >= 6).length >= 10, 'up'],
    ['hat', 'Coup du chapeau', '3 records dans la même séance', led.some((e) => e.meta.prs >= 3), 'trophy'],
    ['pain', 'Dans la douleur', 'Bats un record un jour de fatigue', led.some((e) => e.meta.tired && e.meta.prs > 0), 'shield'],
    ['hybrid', 'Hybride', 'Fonte et Foulée dans la même semaine', [...new Set(ledW.map((e) => e.wk))].some((w) => led.some((e) => e.meta.run && e.wk === w)), 'bolt'],
    ['comeback', 'Le retour', 'Reviens après 3 semaines sans séance', led.some((e) => e.meta.comeback), 'repeat'],
    ['monster', 'Volume monstre', '30 séries validées en une séance', ledW.some((e) => e.meta.sets >= 30), 'dumbbell'],
    ['marathon', 'Marathon de fonte', 'Séance de plus de 2 heures', ledW.some((e) => e.meta.dur >= 120), 'timer'],
    ['complete', 'Corps complet', 'Les 7 muscles travaillés dans la même semaine', fullWeek, 'pulse'],
    ['weekend', 'Pas de week-end', 'Entraîne-toi samedi ET dimanche', weekend, 'calendar'],
    ['poly', 'Polyvalent', 'Rang B ou plus sur 5 muscles', prof.zones.filter((z) => z.rank && X.RANKS.indexOf(z.rank) >= 2).length >= 5, 'medal'],
    ['notes', 'Carnet de bord', '10 notes d’exercice écrites', W.reduce((a, w) => a + w.items.filter((it) => it.note).length, 0) >= 10, 'edit'],
    ['semi', 'Semi-marathonien', 'Cours 21,1 km d’une traite', R.some((s) => (s.km || 0) >= 21.1), 'shoe'],
    ['sub25', 'Sous les 25', '5 km ou plus à moins de 5’00/km', R.some((s) => s.km >= 5 && s.dur && paceOf(s.km, s.dur) < 300), 'bolt'],
    ['rocket', 'Fusée', 'Rang A en vitesse (polygone Foulée)', ['A', 'S'].includes(runProf.zones.find((z) => z.z === 'vitesse')?.rank), 'bolt'],
    ['runner', 'Coureur complet', 'Les 6 axes Foulée évalués', runProf.rated >= 6, 'shoe'],
  ];
  const won = db.profiles.find((p) => p.id === pid)?.won || [];
  return L.map(([id, name, desc, ok, ic]) => ({ id, name, desc, ok: !!ok || won.includes(id), ic, xp: ACH_XP[id] || 25 }));
}
