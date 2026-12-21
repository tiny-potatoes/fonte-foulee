// Gamification : points (XP), niveaux de joueur, succès.
// Tout est recalculé à partir de l'historique (rien à stocker, rien à tricher).
import { addDays } from './util.js';
import * as X from './exercises.js';
import { kindOf, RUN_KINDS, runKm, sprintPBs, weekStart } from './logic.js';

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
  for (const e of events) {
    const parts = [];
    const add = (label, n) => { if (n > 0) parts.push([label, Math.round(n)]); };
    const wk = weekStart(e.date);
    const prevWk = addDays(wk, -7);
    let streak = 1;
    for (let k = prevWk, i = 0; weeks.has(k) && i < 52; i++) { streak++; k = addDays(k, -7); }
    if (e.t === 'w') {
      const w = e.x;
      add('Séance terminée', 50);
      const sets = w.items.reduce((a, it) => a + it.sets.filter((s) => s.done).length, 0);
      add('Séries validées', Math.min(sets, 25) * 4);
      let prs = 0, gains = 0;
      for (const it of w.items) {
        const ex = X.getEx(db, it.exId);
        const v = X.normVariant(ex, it.variant || {});
        const k = it.exId + '#' + X.vkey(v);
        const now = Math.max(0, ...it.sets.filter((s) => s.done && s.reps).map((s) => X.e1rm(X.totalLoad(v, s.kg, bw), s.reps)));
        if (!now) continue;
        if (best[k] != null) { if (now > best[k] * 1.005) prs++; else if (now >= best[k] * 0.98) gains++; }
        best[k] = Math.max(best[k] || 0, now);
      }
      add(`Record${prs > 1 ? 's' : ''} battu${prs > 1 ? 's' : ''} (${prs})`, prs * 25);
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
    }
    if (!weeks.has(wk) && streak > 1) add(`Régularité (${streak} semaines d’affilée)`, Math.min(streak, 8) * 10);
    weeks.add(wk);
    out.push({ id: e.x.id, kind: e.t, date: e.date, xp: parts.reduce((a, p) => a + p[1], 0), parts });
  }
  return out;
}
// Niveau : il faut 50·n·(n−1) XP pour atteindre le niveau n (100, 300, 600, 1000…)
export const xpForLevel = (n) => 50 * n * (n - 1);
const TITLES = [[1, 'Recrue'], [3, 'Habitué'], [5, 'Régulier'], [8, 'Costaud'], [12, 'Machine'], [16, 'Bête de salle'], [20, 'Légende']];
export function level(xp) {
  let n = 1;
  while (xpForLevel(n + 1) <= xp) n++;
  const from = xpForLevel(n), to = xpForLevel(n + 1);
  const title = [...TITLES].reverse().find((t) => n >= t[0])[1];
  return { n, title, xp, from, to, pct: (xp - from) / (to - from) };
}
export function playerStats(db, pid) {
  const led = xpLedger(db, pid);
  return { ledger: led, total: led.reduce((a, e) => a + e.xp, 0) };
}

// ---------- Succès ----------
export function achievements(db, pid) {
  const W = db.workouts.filter((w) => w.pid === pid);
  const R = db.sprints.filter((s) => s.pid === pid && s.status === 'done');
  const n = W.length + R.length;
  let tonnage = 0;
  for (const w of W) for (const it of w.items) for (const s of it.sets) if (s.done) tonnage += (s.kg || 0) * (s.reps || 0);
  const km = R.reduce((a, s) => a + runKm(s), 0);
  const led = xpLedger(db, pid);
  const prs = led.some((e) => e.parts.some((p) => p[0].startsWith('Record')));
  const maxStreak = (() => { let m = 0; for (const e of led) for (const p of e.parts) { const mm = p[0].match(/\((\d+) semaines/); if (mm) m = Math.max(m, +mm[1]); } return Math.max(m, n ? 1 : 0); })();
  const prof = X.strengthProfile(db, pid, X.bodyWeight(db, pid), db.profiles.find((p) => p.id === pid)?.sex);
  const best = Math.max(-1, ...prof.zones.filter((z) => z.rank).map((z) => X.RANKS.indexOf(z.rank)));
  const weighs = db.weights.filter((w) => w.pid === pid).length;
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
  ];
  return L.map(([id, name, desc, ok, ic]) => ({ id, name, desc, ok: !!ok, ic }));
}
