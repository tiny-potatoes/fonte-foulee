// Mobilité : exos sans charge, programmes par étapes, suivi de la gêne. Logique seule, sans écran.
// Un programme est une DONNÉE du profil : rien de personnel n'est écrit dans le code.
import { addDays, daysBetween, norm } from './util.js';

// [id, nom, image, unité par défaut, valeur, par côté, consigne, autres noms]
const E = (id, name, img, u, v, side, cue, alias = []) => ({ id, name, img, u, v, side, cue, alias });
export const EXOS = [
  E('wallsit', 'Chaise contre un mur', 'mob-wallsit', 's', 30, false, 'Dos plaqué au mur, genoux au-dessus des chevilles. Remonte un peu si ça tire.', ['chaise', 'chaise romaine', 'wall sit']),
  E('glutebridge', 'Pont fessier', 'mob-glutebridge', 's', 45, false, 'Serre les fesses, bassin haut, sans creuser le bas du dos.', ['pont fessier tenu', 'glute bridge']),
  E('bridge1', 'Pont une jambe, talon surélevé', 'mob-bridge1', 'r', 10, true, 'Un talon sur un support, l’autre jambe en l’air. Pousse dans le talon.', ['pont une jambe', 'pont fessier une jambe', 'leves de fesses une jambe']),
  E('sideplank', 'Gainage latéral', 'mob-sideplank', 's', 40, true, 'Corps droit de la tête aux pieds, coude sous l’épaule.', ['planche laterale', 'gainage sur le cote']),
  E('declinesquat', 'Squat talons surélevés', 'mob-declinesquat', 'r', 15, false, 'Talons sur une cale. Descends lentement, remonte en contrôlant.', ['squat decline', 'squat sur plan incline']),
  E('calf', 'Mollets debout', 'calf-pdc', 'r', 15, false, 'Monte haut sur la pointe, redescends lentement.', ['mollets', 'extension mollets']),
  E('boxpistol', 'Squat une jambe sur chaise', 'mob-boxpistol', 'r', 8, true, 'Assieds-toi doucement sur une jambe, relève-toi sans élan. Le genou suit la pointe du pied.', ['chaise a une jambe', 'chaise une jambe', 'squat une jambe']),
  E('crab', 'Marche en crabe avec élastique', 'mob-crab', 'r', 12, true, 'Élastique sous les genoux, genoux fléchis, pas de côté. Les genoux ne rentrent pas.', ['crabe', 'crabe elastique', 'marche en crabe']),
  E('jumps', 'Petits sauts sur place', null, 'r', 15, false, 'Sauts bas, réception souple et silencieuse.', ['sauts', 'petits sauts']),
  E('boxjump', 'Saut sur une boîte basse', null, 'r', 6, false, 'Atterris doucement, redescends en marchant.', ['box jump', 'saut sur boite']),
  E('kneewall', 'Genou au mur (cheville)', 'mob-kneewall', 'r', 10, true, 'Avance le genou vers le mur sans décoller le talon.', ['genou au mur', 'mobilite de cheville', 'cheville au mur']),
  E('calfstretch', 'Étirement du mollet au mur', 'mob-calfstretch', 's', 60, true, 'Jambe arrière tendue, talon au sol, pieds droits.', ['etirement mollet']),
  E('deepsquat', 'Squat profond tenu', 'mob-deepsquat', 's', 45, false, 'Talons au sol si possible. Tiens un poteau pour t’aider.', ['squat profond', 'deep squat']),
  E('hipflexor', 'Fente basse (avant de la hanche)', 'mob-hipflexor', 's', 60, true, 'Un genou au sol, serre la fesse de la jambe arrière, avance le bassin.', ['fente basse', 'etirement hanche', 'psoas']),
  E('butterfly', 'Papillon', 'mob-butterfly', 's', 60, false, 'Dos droit, plantes de pieds jointes, laisse descendre les genoux.', ['etirement papillon', 'adducteurs']),
  E('hamstring', 'Étirement arrière de cuisse', 'mob-hamstring', 's', 60, true, 'Talon sur un support, dos plat, penche-toi depuis les hanches.', ['etirement ischios', 'ischios']),
  E('pistolassist', 'Pistol squat assisté', 'mob-pistolassist', 'r', 6, true, 'Tiens un poteau ou une sangle, juste ce qu’il faut.', ['pistol assiste']),
  E('pistol', 'Pistol squat', 'mob-pistol', 'r', 3, true, 'Talon au sol, bras devant, descente contrôlée.', ['pistol']),
  E('pike', 'Pompes piquées', 'pushup-pike-pdc', 'r', 8, false, 'Fesses hautes, la tête descend entre les mains, un peu devant.', ['pike push up']),
  E('pikeelev', 'Pompes piquées, pieds surélevés', 'mob-pikeelev', 'r', 8, false, 'Pieds sur un support stable, buste presque vertical.', ['pompes piquees surelevees']),
  E('hswall', 'Équilibre au mur', 'mob-hswall', 's', 30, false, 'Bras tendus, épaules hautes. Garde de la place pour redescendre.', ['handstand au mur', 'poirier', 'atr']),
  E('hspu', 'Handstand push-up au mur', 'mob-hspu', 'r', 3, false, 'Coussin sous la tête, descends lentement. Arrête avant de ne plus pouvoir pousser.', ['handstand push up', 'hspu', 'pompes en equilibre']),
];
export const exo = (id) => EXOS.find((x) => x.id === id) || null;
const nk = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
export function findExo(name) {
  const n = nk(name);
  if (!n) return null;
  return EXOS.find((e) => nk(e.name) === n) || EXOS.find((e) => e.alias.some((a) => nk(a) === n)) || null;
}
export const CATS = { soin: 'Soigner', skill: 'Débloquer', souple: 'S’assouplir' };

// ---------- Texte ↔ programme ----------
const num = (s) => Number(String(s).replace(',', '.'));
function readItem(line) {
  const i = line.indexOf(':');
  const name = (i < 0 ? line : line.slice(0, i)).trim().slice(0, 80);
  if (!name) return null;
  const e = findExo(name), it = { ex: e?.id || null, name: e?.name || name, sets: 3, u: e?.u || 'r', v: e?.v || 10, side: e?.side ? 'both' : null, freq: null, note: '' };
  const parts = (i < 0 ? '' : line.slice(i + 1)).split(',').map((x) => x.trim()).filter(Boolean), rest = [];
  if (i >= 0) it.side = null;
  for (const p of parts) {
    const n = norm(p); let m;
    if ((m = n.match(/^(\d{1,2}) *[x×] *(\d{1,3})(?: *(s|sec|secondes?|min|minutes?|reps?|repetitions?|pas))?$/))) {
      it.sets = Math.min(20, Math.max(1, +m[1])); const u = m[3] || '';
      it.u = /^(s|sec|min|seconde|minute)/.test(u) ? 's' : 'r'; it.v = Math.min(it.u === 's' ? 900 : 200, Math.max(1, +m[2] * (/^min/.test(u) ? 60 : 1)));
    } else if (/^par (jambe|cote|bras)$/.test(n)) it.side = 'both';
    else if (/^(jambe |cote |bras )?gauche( seulement)?$/.test(n)) it.side = 'L';
    else if (/^(jambe |cote |bras )?droite?( seulement)?$/.test(n)) it.side = 'R';
    else if (/^(tous les jours|chaque jour)$/.test(n)) it.freq = 7;
    else if ((m = n.match(/^([1-7]) (?:fois|jours) par semaine$/))) it.freq = +m[1];
    else rest.push(p);
  }
  it.note = rest.join(', ').slice(0, 200);
  return it;
}
export function parseProgram(text) {
  const p = { name: '', cat: 'soin', zone: null, maxPain: null, week: 3, min: null, phase: 0, phases: [] };
  let ph = null;
  const phase = (name = '', lock = false) => { ph = { name, crit: '', lock, val: [], items: [] }; p.phases.push(ph); return ph; };
  for (const raw of String(text || '').slice(0, 20000).split(/\r?\n/)) {
    const line = raw.replace(/^[\s>#*]+/, (x) => (x.includes('*') ? '- ' : '')).trim();
    if (!line || line.startsWith('```')) continue;
    let m;
    if (/^[-•–]/.test(line)) { const it = readItem(line.replace(/^[-•–\s]+/, '')); if (it) (ph || phase()).items.push(it); continue; }
    const k = line.match(/^([^:]{1,40}?)\s*:\s*(.*)$/); if (!k) continue;
    const key = norm(k[1]).trim(), val = k[2].trim(), nv = norm(val);
    if (key === 'programme') p.name = val.slice(0, 60);
    else if (key === 'type') p.cat = /debloq/.test(nv) ? 'skill' : /assoupl|souple|etir/.test(nv) ? 'souple' : 'soin';
    else if (key === 'zone') p.zone = /jambe|genou|cheville|hanche/.test(nv) ? 'jambes' : null;
    else if (key === 'douleur max') { m = nv.match(/^(\d{1,2})/); p.maxPain = m ? Math.min(10, +m[1]) : null; }
    else if (key === 'seances par semaine') { m = nv.match(/\d/); if (m) p.week = Math.min(7, Math.max(1, +m[0])); }
    else if (key === 'minutes par semaine') { m = nv.match(/\d+/); if (m) p.min = Math.min(300, +m[0]) || null; }
    else if (/^(phase|etape) *\d+$/.test(key)) { const l = /\(([^)]*(?:accord|debloqu|verrou)[^)]*)\)\s*$/i; const lk = l.test(norm(val)); phase(val.replace(/\s*\([^)]*\)\s*$/, (x) => (lk ? '' : x)).slice(0, 80), lk); }
    else if (key === 'critere' && ph) ph.crit = val.slice(0, 160);
  }
  p.phases = p.phases.filter((x) => x.items.length).slice(0, 12);
  p.phases.forEach((x) => { x.items = x.items.slice(0, 20); });
  return p.name && p.phases.length ? p : null;
}
export const target = (it) => `${it.sets} × ${it.u === 's' ? fmtSec(it.v) : it.v}`;
export const fmtSec = (s) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
export const sideTxt = (it) => ({ both: 'par côté', L: 'gauche', R: 'droite' }[it.side] || '');
export const itemTxt = (it) => [target(it), sideTxt(it), it.freq === 7 ? 'tous les jours' : it.freq ? `${it.freq} fois par semaine` : '', it.note].filter(Boolean).join(', ');
export function programText(p) {
  const L = [`Programme : ${p.name}`, `Type : ${CATS[p.cat]}`];
  if (p.zone) L.push('Zone : jambes');
  if (p.maxPain != null) L.push(`Douleur max : ${p.maxPain}/10`);
  L.push(`Séances par semaine : ${p.week}`);
  if (p.min) L.push(`Minutes par semaine : ${p.min}`);
  p.phases.forEach((ph, i) => {
    L.push(`Étape ${i + 1} : ${ph.name}${ph.lock ? ' (avec accord)' : ''}`);
    if (ph.crit) L.push(`Critère : ${ph.crit}`);
    for (const it of ph.items) L.push(`- ${it.name.replace(/:/g, ',')} : ${[`${it.sets} x ${it.v}${it.u === 's' ? ' s' : ''}`, it.side === 'both' ? 'par côté' : it.side === 'L' ? 'gauche' : it.side === 'R' ? 'droite' : '', it.freq === 7 ? 'tous les jours' : it.freq ? `${it.freq} fois par semaine` : '', it.note].filter(Boolean).join(', ')}`);
  });
  return L.join('\n');
}

// Modèles généraux, pour tout le monde
export const MODELS = [
  { id: 'chevilles', desc: 'Utile pour squatter plus bas', text: `Programme : Souplesse des chevilles
Type : S’assouplir
Séances par semaine : 3
Minutes par semaine : 10
Étape 1 : Chevilles
- Genou au mur (cheville) : 3 x 10, par côté
- Étirement du mollet au mur : 2 x 60 s, par côté
- Squat profond tenu : 2 x 45 s` },
  { id: 'hanches', desc: 'Avant, intérieur et arrière des hanches', text: `Programme : Souplesse des hanches
Type : S’assouplir
Séances par semaine : 3
Minutes par semaine : 10
Étape 1 : Hanches
- Fente basse (avant de la hanche) : 2 x 60 s, par côté
- Papillon : 2 x 60 s
- Étirement arrière de cuisse : 2 x 60 s, par côté` },
  { id: 'pistol', desc: 'Six étapes, de la cheville au squat une jambe complet', text: `Programme : Pistol squat
Type : Débloquer
Zone : jambes
Douleur max : 3/10
Séances par semaine : 3
Étape 1 : Cheville et bas du squat
Critère : genou au mur avec le pied à 10 cm, talon au sol
- Genou au mur (cheville) : 3 x 10, par côté
- Squat profond tenu : 3 x 30 s
Étape 2 : Sur chaise
Critère : 3 x 8 par jambe, sans élan
- Squat une jambe sur chaise : 3 x 8, par côté
- Genou au mur (cheville) : 2 x 10, par côté
Étape 3 : Chaise plus basse
Critère : 3 x 8 par jambe, support de 30 cm environ
- Squat une jambe sur chaise : 3 x 8, par côté, support plus bas
Étape 4 : Assisté
Critère : 3 x 6 par jambe en tenant à peine
- Pistol squat assisté : 3 x 6, par côté
Étape 5 : Descente lente
Critère : 3 x 5 par jambe, 5 s de descente
- Pistol squat : 3 x 5, par côté, 5 s de descente puis remonte à deux jambes
Étape 6 : Pistol complet
Critère : 3 propres par jambe
- Pistol squat : 4 x 3, par côté` },
  { id: 'hspu', desc: 'Six étapes, des pompes piquées aux pompes en équilibre', text: `Programme : Handstand push-up
Type : Débloquer
Douleur max : 3/10
Séances par semaine : 3
Étape 1 : Pompes piquées
Critère : 3 x 12 propres
- Pompes piquées : 3 x 8
Étape 2 : Pieds surélevés
Critère : 3 x 10
- Pompes piquées, pieds surélevés : 3 x 8
Étape 3 : Équilibre au mur
Critère : 45 s bras tendus
- Équilibre au mur : 5 x 30 s
- Pompes piquées, pieds surélevés : 3 x 8
Étape 4 : Descente lente
Critère : 3 x 5, 5 s de descente
- Handstand push-up au mur : 3 x 3, descente en 5 s, coussin sous la tête
- Équilibre au mur : 3 x 30 s
Étape 5 : Amplitude réduite
Critère : 3 x 6
- Handstand push-up au mur : 3 x 4, sur une pile de coussins ou de livres stables
Étape 6 : Complet
Critère : 3 d’affilée
- Handstand push-up au mur : 4 x 3` },
];

// ---------- Suivi ----------
export const logsOf = (db, prog) => db.mobLogs.filter((l) => l.prog === prog.id).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
export function weekCount(db, prog, today) { const from = addDays(today, -6); return new Set(logsOf(db, prog).filter((l) => l.date >= from && l.date <= today).map((l) => l.date)).size; }
export function weekMinutes(db, prog, today) { const from = addDays(today, -6); return Math.round(logsOf(db, prog).filter((l) => l.date >= from && l.date <= today).reduce((a, l) => a + l.done.reduce((b, d) => b + d.sec, 0), 0) / 60); }
// Exos à faire aujourd'hui : ceux dont la fréquence sur 7 jours glissants n'est pas encore atteinte
export function dueItems(db, prog, today) {
  const ph = prog.phases[prog.phase]; if (!ph) return [];
  const from = addDays(today, -6), Ls = logsOf(db, prog).filter((l) => l.date >= from && l.date <= today);
  return ph.items.filter((it) => {
    const days = new Set(Ls.filter((l) => l.done.some((d) => d.n === it.name)).map((l) => l.date));
    return !days.has(today) && days.size < (it.freq || prog.week);
  });
}
export const itemSec = (it, rest = 30) => { const n = it.sets * (it.side === 'both' ? 2 : 1); return n * (it.u === 's' ? it.v : it.v * 3) + (n - 1) * rest * (it.side === 'both' ? 0.6 : 1); };
export const estMin = (items) => Math.max(1, Math.round(items.reduce((a, it) => a + itemSec(it) + 20, 0) / 60));
// Gêne du lendemain à demander : dernière séance d'hier ou d'avant-hier, pas encore renseignée
export function morningDue(db, pid, today) {
  return db.mobProgs.filter((p) => p.pid === pid && p.maxPain != null).map((p) => {
    const l = logsOf(db, p).at(-1), d = l ? daysBetween(l.date, today) : 0;
    return l && l.next == null && (d === 1 || d === 2) ? { p, l } : null;
  }).filter(Boolean);
}
// Conseil d'après la gêne : 'down' (alléger), 'stay', 'up' (3 séances de suite sous la limite, lendemains compris)
export function advice(db, prog) {
  if (prog.maxPain == null) return null;
  const Ls = logsOf(db, prog).filter((l) => l.phase === prog.phase); if (!Ls.length) return null;
  const x = Ls.at(-1), M = prog.maxPain, high = (l) => Math.max(l.pain ?? 0, l.next ?? 0) > M;
  if (high(x)) return 'down';
  const T = Ls.slice(-3);
  return T.length === 3 && T.every((l) => l.pain != null && !high(l)) && T.slice(0, 2).every((l) => l.next != null) ? 'up' : 'stay';
}
// Autres efforts de jambes sur 7 jours (sprints, sorties, séances avec un exo de jambes)
export function legLoad(db, pid, today, isLeg, isSprint) {
  const from = addDays(today, -6), ok = (x) => x.pid === pid && x.date >= from && x.date <= today;
  const R = db.sprints.filter((s) => ok(s) && s.status === 'done');
  return { sprint: R.filter(isSprint).length, run: R.filter((s) => !isSprint(s)).length, legs: db.workouts.filter((w) => ok(w) && w.items.some((it) => isLeg(it.exId))).length };
}

// ---------- Nettoyage au chargement ----------
const int = (x, a, b) => { const n = Math.round(Number(x)); return x != null && x !== '' && Number.isFinite(n) && n >= a && n <= b ? n : null; };
export const mobClean = ({ id, date, str, arr }) => ({
  prog(p) {
    const i = id(p?.id), pid = id(p?.pid), name = str(p?.name, 60).trim();
    if (!i || !pid || !name) return null;
    const phases = arr(p.phases, (ph) => {
      const items = arr(ph?.items, (it) => {
        const n = str(it?.name, 80).trim(); if (!n) return null;
        const u = it.u === 's' ? 's' : 'r';
        return { ex: exo(it.ex) ? it.ex : null, name: n, sets: int(it.sets, 1, 20) ?? 3, u, v: int(it.v, 1, u === 's' ? 900 : 200) ?? (u === 's' ? 30 : 10), side: ['both', 'L', 'R'].includes(it.side) ? it.side : null, freq: int(it.freq, 1, 7), note: str(it.note, 200) };
      }, 20);
      return items.length ? { name: str(ph.name, 80), crit: str(ph.crit, 160), lock: ph.lock === true, val: arr(ph.val, (d) => date(d), 10), items } : null;
    }, 12);
    if (!phases.length) return null;
    return { id: i, pid, name, cat: CATS[p.cat] ? p.cat : 'soin', zone: p.zone === 'jambes' ? 'jambes' : null, maxPain: int(p.maxPain, 0, 10), week: int(p.week, 1, 7) ?? 3, min: int(p.min, 1, 300),
      phase: Math.min(phases.length - 1, int(p.phase, 0, 11) ?? 0), phases, big: p.big === true, pc: p.pc === true, ...(date(p.end) ? { end: date(p.end) } : {}) };
  },
  log(l) {
    const i = id(l?.id), pid = id(l?.pid), prog = id(l?.prog), dt = date(l?.date);
    if (!i || !pid || !prog || !dt) return null;
    const done = arr(l.done, (d) => { const n = str(d?.n, 80).trim(), s = int(d?.s, 1, 40); return n && s ? { n, s, v: int(d.v, 1, 900) ?? 1, u: d.u === 's' ? 's' : 'r', sec: int(d.sec, 0, 36000) ?? 0 } : null; }, 20);
    return done.length ? { id: i, pid, prog, date: dt, start: int(l.start, 0, 1e14) ?? 0, phase: int(l.phase, 0, 11) ?? 0, pain: int(l.pain, 0, 10), next: int(l.next, 0, 10), done, note: str(l.note, 500) } : null;
  },
});
// Copie sans ce que l'utilisateur garde privé (dossier de l'ordinateur)
export function withoutPrivate(db) {
  const keep = new Set(db.mobProgs.filter((p) => p.pc).map((p) => p.id));
  return { ...db, mobProgs: db.mobProgs.filter((p) => keep.has(p.id)), mobLogs: db.mobLogs.filter((l) => keep.has(l.prog)), trash: (db.trash || []).filter((t) => t.t !== 'g' || t.item.pc) };
}

// ---------- Eau ----------
// EFSA 2010 : 2,5 L/j (homme) et 2,0 L/j (femme) d'eau totale, dont environ 80 % par les boissons
export const waterGoal = (p) => p.water?.goal || (p.sex === 'F' ? 1600 : 2000);
export const waterDay = (db, pid, date) => db.water.find((w) => w.pid === pid && w.date === date)?.ml || 0;
export function addWater(db, pid, date, ml) {
  let w = db.water.find((x) => x.pid === pid && x.date === date);
  if (!w) { w = { pid, date, ml: 0 }; db.water.push(w); }
  w.ml = Math.max(0, Math.min(10000, w.ml + ml));
  if (!w.ml) db.water = db.water.filter((x) => x !== w);
}
