// Carnet en texte clair (.md), sans perte et relisible par l'appli.
// Une ligne par exo : « - Tirage vertical [poulie, pronation, prise large] : É 40×12 | 75×8 r2 | 75×7 r0 »
import { withoutPrivate } from './mobil.js';
import { uid } from './util.js';
import * as X from './exercises.js';
import * as L from './logic.js';
import * as N from './nutri.js';

const HEAD = '# Carnet ';
const RES = { 6: 'r4+', 7: 'r3', 8: 'r2', 9: 'r1', 10: 'r0' };
const RES_IN = Object.fromEntries(Object.entries(RES).map(([k, v]) => [v, Number(k)]));
const SEP = ' · ';
const n = (v) => String(v).replace('.', ',');
const num = (s) => { const v = Number(String(s).trim().replace(',', '.')); return String(s).trim() !== '' && Number.isFinite(v) ? v : null; };
// Le texte libre ne doit jamais se confondre avec la mise en forme
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/·/g, '\\p').replace(/\|/g, '\\b').replace(/\[/g, '\\(').replace(/\]/g, '\\)');
const une = (s) => String(s).replace(/\\(.)/g, (m, c) => ({ '\\': '\\', n: '\n', p: '·', b: '|', '(': '[', ')': ']' })[c] ?? m);
const fr = (iso) => iso.split('-').reverse().join('/');
const iso = (s) => { const m = String(s).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const two = (x) => String(x).padStart(2, '0');
const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)}h${two(min % 60)}` : `${min} min`);
const low = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.toLowerCase()]));
const EQ = low(X.EQUIP), GR = low(X.GRIPS), ST = low(X.STYLES), WI = Object.fromEntries(Object.entries(X.WIDTHS).map(([k, v]) => [k, 'prise ' + v.toLowerCase()]));
const back = (o, v) => Object.keys(o).find((k) => o[k] === v);
const form = (r) => (r?.level ? `forme : ${L.READINESS.find((x) => x[0] === r.level)[1].toLowerCase()}${r.tags?.length ? ` (${r.tags.map(esc).join(', ')})` : ''}` : null);
function unform(s) {
  const m = s.match(/^forme : ([^(]+?)(?: \((.*)\))?$/), l = m && L.READINESS.find((x) => x[1].toLowerCase() === m[1]);
  return l ? { level: l[0], tags: m[2] ? m[2].split(', ').map(une) : [] } : null;
}
const vText = (v) => [EQ[v.equip], GR[v.grip], WI[v.width], ST[v.style], v.uni ? 'par côté' : null, v.machine ? `« ${esc(v.machine)} »` : null].filter(Boolean).join(', ');
function unv(s) {
  const v = {};
  const m = s.match(/« (.*) »/);
  if (m) { v.machine = une(m[1]); s = s.replace(m[0], ''); }
  for (const p of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    let k;
    if (p === 'par côté') v.uni = true;
    else if ((k = back(WI, p))) v.width = k; else if ((k = back(EQ, p))) v.equip = k; else if ((k = back(GR, p))) v.grip = k; else if ((k = back(ST, p))) v.style = k;
  }
  return v;
}
const setText = (s, bw) => `${s.t === 'w' ? 'É ' : s.t === 'd' ? 'D ' : ''}${s.kg == null ? '?' : s.band ? `élastique ${esc(s.band)} ${n(s.kg)}` : bw ? (s.kg ? `${s.kg > 0 ? '+' : ''}${n(s.kg)}` : 'pdc') : n(s.kg)}×${s.reps ?? '?'}${s.rpe ? ' ' + (RES[s.rpe] || `effort ${n(s.rpe)}`) : ''}`;
function unset(t) {
  const m = t.trim().match(/^(É |D )?(.+)×(\d+|\?)(?: (r\d\+?|effort [\d,]+))?$/);
  if (!m) return null;
  const b = m[2].match(/^élastique (.*) (-?[\d,]+)$/);
  const kg = b ? num(b[2]) : m[2] === 'pdc' ? 0 : m[2] === '?' ? null : num(m[2].replace('+', ''));
  return { kg, reps: m[3] === '?' ? null : Number(m[3]), rpe: m[4] ? RES_IN[m[4]] ?? num(m[4].slice(7)) : null, done: true, ...(b ? { band: une(b[1]) } : {}), ...(m[1] ? { t: m[1] === 'É ' ? 'w' : 'd' } : {}) };
}
const rest = (s) => `récup ${Math.floor(s / 60)}:${two(s % 60)}`;

export function buildCarnet(db, pid, from = '0000-01-01', to = '9999-12-31', label = null) {
  const p = db.profiles.find((x) => x.id === pid);
  const mine = (a) => a.filter((x) => x.pid === pid && x.date >= from && x.date <= to).sort((a2, b) => a2.date.localeCompare(b.date) || (a2.start || 0) - (b.start || 0));
  const W = mine(db.workouts), R = mine(db.sprints), P = mine(db.weights), M = mine(db.measures), F = mine(db.meals || []);
  const o = [`${HEAD}${esc(p.name)}${SEP}${label || (from > '0001' ? `du ${fr(from)} au ${fr(to)}` : 'tout')}`,
    'Ressenti = reps en réserve : r4+ facile, r3 correct, r2 dur, r1 très dur, r0 à fond', 'É = échauffement, D = dégressive, SS = superset, pdc = poids du corps', ''];
  o.push('## Profil', [p.sex === 'F' ? 'Femme' : 'Homme', p.birth ? `né${p.sex === 'F' ? 'e' : ''} le ${fr(p.birth)}` : null, p.height ? `${n(p.height)} cm` : null].filter(Boolean).join(SEP), '');
  const used = new Set(W.flatMap((w) => w.items.map((i) => i.exId)));
  const cus = db.customEx.filter((e) => used.has(e.id));
  if (cus.length) o.push('## Exos perso', ...cus.map((e) => `- ${esc(e.name)} [${e.equips.map((q) => EQ[q]).join(', ')}] : ${e.muscle}${e.zone ? `, ${e.zone}` : ''}${e.iso ? ', isolation' : ''}, ${e.repMin}-${e.repMax} reps`), '');
  if (W.length) o.push('## Fonte');
  for (const w of W) {
    const t = new Date(w.start);
    o.push(`### ${fr(w.date)} ${two(t.getHours())}:${two(t.getMinutes())}${SEP}${esc(w.name || 'Séance')}${[w.end ? hm(Math.max(1, Math.round((w.end - w.start) / 6e4))) : null, form(w.readiness)].filter(Boolean).map((x) => SEP + x).join('')}`);
    const g = [...new Set(w.items.map((i) => i.group).filter(Boolean))];
    for (const it of w.items) {
      const ex = X.getEx(db, it.exId), v = X.normVariant(ex, it.variant || {});
      o.push(`- ${it.group ? `SS${g.indexOf(it.group) + 1} ` : ''}${esc(ex.name)} [${vText(v)}] : ${it.sets.filter((s) => s.done).map((s) => setText(s, X.isBW(v))).join(' | ')}`);
      if (it.note) o.push(`  > ${esc(it.note)}`);
    }
    if (w.notes) o.push(`> Séance : ${esc(w.notes)}`);
    o.push('');
  }
  if (R.length) o.push('## Foulée');
  for (const s of R) {
    const k = L.kindOf(s);
    o.push(`### ${fr(s.date)}${SEP}${L.RUN_KINDS[k].short}${[s.title ? `« ${esc(s.title)} »` : null, s.status === 'done' ? null : 'prévu', form(s.readiness), s.rpe ? `effort ${s.rpe}/10` : null].filter(Boolean).map((x) => SEP + x).join('')}`);
    if (s.km || s.dur || s.elev || s.hr) o.push('- ' + [s.km ? `${n(s.km)} km` : null, s.dur ? `en ${L.fmtDuration(s.dur)}` : null, s.elev ? `D+ ${s.elev} m` : null, s.hr ? `FC ${s.hr}` : null].filter(Boolean).join(SEP));
    for (const b of s.blocks || []) o.push(`- ${b.reps}×${b.dist} m [${[L.STARTS[b.start].toLowerCase(), `${n(b.int)} %`, b.rest != null ? rest(b.rest) : null].filter(Boolean).join(', ')}]${b.times?.some(Boolean) ? ` : ${b.times.map((t) => (t ? n(t) : '–')).join(' | ')}` : ''}`);
    if (s.warmup) o.push(`> Échauffement : ${esc(s.warmup)}`);
    if (s.notes) o.push(`> ${esc(s.notes)}`);
    o.push('');
  }
  if (P.length || M.length) o.push('## Corps');
  const yn = (v) => (v ? 'oui' : 'non');
  for (const w of P) o.push([fr(w.date), `${n(w.kg)} kg`, w.fasted == null ? null : `à jeun : ${yn(w.fasted)}`, w.toilet == null ? null : `toilettes : ${yn(w.toilet)}`].filter(Boolean).join(SEP));
  for (const m of M) o.push([fr(m.date), ...L.MEASURES.filter(([k]) => m[k] != null).map(([k, lab]) => `${lab.toLowerCase()} ${n(m[k])}`)].join(SEP));
  if (P.length || M.length) o.push('');
  const FT = [...N.DAILY, ...N.WEEKLY];
  if (F.length) o.push('## Alimentation', ...F.map((m) => [fr(m.date), ...m.ok.map((x) => FT.find((y) => y[0] === x)?.[1]).filter(Boolean)].join(SEP)), '');
  if (!W.length && !R.length && !P.length && !M.length) o.push('Rien sur cette période.', '');
  return o.join('\n');
}

export const isCarnet = (t) => String(t).trimStart().startsWith(HEAD) && /^## /m.test(t);
// Relit un carnet : rend des objets prêts à être nettoyés par store.sanitize. bad = lignes non comprises.
export function parseCarnet(db, text, pid) {
  const out = { workouts: [], sprints: [], weights: [], measures: [], meals: [], customEx: [], bad: [] };
  const byName = (nm) => [...out.customEx, ...X.allExercises(db)].find((e) => e.name === nm);
  let sec = '', w = null, r = null, grp = {};
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('# ')) continue;
    if (line.startsWith('## ')) { sec = line.slice(3).trim(); w = r = null; continue; }
    let m;
    if (sec === 'Exos perso') {
      m = line.match(/^- (.+) \[(.*)\] : ([^,]+)(?:, (.+?))?, (\d+)-(\d+) reps$/);
      if (!m) { out.bad.push(line); continue; }
      const nm = une(m[1]), more = (m[4] || '').split(', '), eq = m[2].split(', ').map((x) => back(EQ, x)).filter(Boolean);
      if (!byName(nm)) out.customEx.push({ id: uid(), name: nm, muscle: m[3], equip: eq[0], equips: eq, zone: more.find((x) => X.ALL_ZONES.some((z) => z[0] === x)) || null, iso: more.includes('isolation'), repMin: Number(m[5]), repMax: Number(m[6]), custom: true });
    } else if (sec === 'Fonte') {
      if ((m = line.match(/^### (\d{2}\/\d{2}\/\d{4}) (\d{2}):(\d{2})(?: · (.*))?$/))) {
        const f = (m[4] || '').split(SEP), d = iso(m[1]), start = new Date(`${d}T${m[2]}:${m[3]}`).getTime();
        w = { id: uid(), pid, date: d, start, end: null, name: une(f[0] || 'Séance'), notes: '', readiness: null, items: [] }; grp = {};
        for (const x of f.slice(1)) { const q = x.match(/^(?:(\d+)h(\d{2})|(\d+) min)$/); if (q) w.end = start + (q[1] ? Number(q[1]) * 60 + Number(q[2]) : Number(q[3])) * 6e4; else if (x.startsWith('forme')) w.readiness = unform(x); }
        out.workouts.push(w);
      } else if (w && (m = line.match(/^- (?:SS(\d+) )?(.+?) \[([^\]]*)\] : (.*)$/))) {
        const ex = byName(une(m[2])), sets = m[4].split(' | ').map(unset);
        if (!ex || sets.some((s) => !s)) { out.bad.push(line); if (!ex) continue; }
        if (m[1]) grp[m[1]] = grp[m[1]] || uid().replace(/[^a-z0-9]/g, '').slice(0, 8);
        w.items.push({ exId: ex.id, variant: unv(m[3]), sets: sets.filter(Boolean), ...(m[1] ? { group: grp[m[1]] } : {}) });
      } else if (w && line.startsWith('  > ') && w.items.length) w.items.at(-1).note = une(line.slice(4));
      else if (w && line.startsWith('> Séance : ')) w.notes = une(line.slice(11));
      else out.bad.push(line);
    } else if (sec === 'Foulée') {
      if ((m = line.match(/^### (\d{2}\/\d{2}\/\d{4}) · ([^·]+?)(?: · (.*))?$/))) {
        const kind = Object.keys(L.RUN_KINDS).find((k) => L.RUN_KINDS[k].short === m[2]) || 'run';
        r = { id: uid(), pid, date: iso(m[1]), kind, type: 'libre', title: '', status: 'done', warmup: '', notes: '', rpe: null, readiness: null, km: null, dur: null, elev: null, hr: null, blocks: [] };
        for (const x of (m[3] || '').split(SEP)) { let q; if ((q = x.match(/^« (.*) »$/))) r.title = une(q[1]); else if (x === 'prévu') r.status = 'planned'; else if (x.startsWith('forme')) r.readiness = unform(x); else if ((q = x.match(/^effort (\d+)\/10$/))) r.rpe = Number(q[1]); }
        out.sprints.push(r);
      } else if (r && (m = line.match(/^- (\d+)×(\d+) m \[(.*?)\](?: : (.*))?$/))) {
        const b = { reps: Number(m[1]), dist: Number(m[2]), int: 90, start: 'debout', rest: null, times: m[4] ? m[4].split(' | ').map((t) => num(t)) : [] };
        for (const x of m[3].split(', ')) { const q = x.match(/^récup (\d+):(\d{2})$/), st = Object.keys(L.STARTS).find((k) => L.STARTS[k].toLowerCase() === x); if (q) b.rest = Number(q[1]) * 60 + Number(q[2]); else if (st) b.start = st; else if (x.endsWith(' %')) b.int = num(x.slice(0, -2)); }
        r.blocks.push(b);
      } else if (r && line.startsWith('- ')) for (const x of line.slice(2).split(SEP)) { if (x.endsWith(' km')) r.km = num(x.slice(0, -3)); else if (x.startsWith('en ')) r.dur = L.parseDuration(x.slice(3)); else if (x.startsWith('D+ ')) r.elev = parseInt(x.slice(3), 10); else if (x.startsWith('FC ')) r.hr = Number(x.slice(3)); else out.bad.push(line); }
      else if (r && line.startsWith('> Échauffement : ')) r.warmup = une(line.slice(17));
      else if (r && line.startsWith('> ')) r.notes = une(line.slice(2));
      else out.bad.push(line);
    } else if (sec === 'Corps') {
      const f = line.split(SEP), d = iso(f[0]);
      if (!d) { out.bad.push(line); continue; }
      const kg = f[1]?.match(/^([\d,]+) kg$/), tri = (k) => { const x = f.find((y) => y.startsWith(k + ' : ')); return x ? x.endsWith('oui') : null; };
      if (kg) out.weights.push({ id: uid(), pid, date: d, kg: num(kg[1]), fasted: tri('à jeun'), toilet: tri('toilettes') });
      else { const o = { id: uid(), pid, date: d }; for (const x of f.slice(1)) { const q = L.MEASURES.find(([, lab]) => x.startsWith(lab.toLowerCase() + ' ')); if (q) o[q[0]] = num(x.slice(q[1].length + 1)); else out.bad.push(line); } out.measures.push(o); }
    } else if (sec === 'Alimentation') {
      const f = line.split(SEP), d = iso(f[0]);
      if (d) out.meals.push({ pid, date: d, ok: f.slice(1).map((x) => [...N.DAILY, ...N.WEEKLY].find((y) => y[1] === x)?.[0]).filter(Boolean) }); else out.bad.push(line);
    }
  }
  return out;
}
// Ajoute sans jamais doubler : même jour et même contenu = déjà là
export function mergeCarnet(db, c, pid) {
  const sigW = (w) => w.date + JSON.stringify(w.items.map((i) => [i.exId, i.sets.filter((s) => s.done).map((s) => [s.kg ?? null, s.reps ?? null])]));
  const sigR = (r) => r.date + JSON.stringify([L.kindOf(r), r.km ?? null, r.dur ?? null, (r.blocks || []).map((b) => [b.dist, b.reps, (b.times || []).filter(Boolean)])]);
  const add = (key, sig) => { const have = new Set(db[key].filter((x) => x.pid === pid).map(sig)), nw = c[key].filter((x) => !have.has(sig(x)) && have.add(sig(x))); db[key].push(...nw); return nw.length; };
  db.customEx.push(...c.customEx);
  const d = (x) => x.date, val = (x) => x.date + JSON.stringify([x.kg, ...L.MEASURES.map(([k]) => x[k] ?? null)]);
  return { workouts: add('workouts', sigW), sprints: add('sprints', sigR), weights: add('weights', val), measures: add('measures', val), meals: add('meals', d) };
}

// ---------- Dossier choisi sur l'ordinateur (Chrome / Edge) ----------
const idb = () => new Promise((ok, ko) => { const r = indexedDB.open('ff-dossier', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const tx = async (mode, fn) => { const d = await idb(); try { return await new Promise((ok, ko) => { const t = d.transaction('h', mode), q = fn(t.objectStore('h')); t.oncomplete = () => ok(q.result); t.onerror = () => ko(t.error); }); } finally { d.close(); } };
export const folderOk = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
export const getFolder = () => tx('readonly', (s) => s.get('dir')).catch(() => null);
export const dropFolder = () => tx('readwrite', (s) => s.delete('dir'));
export async function pickFolder() { const d = await window.showDirectoryPicker({ id: 'fonte-foulee', mode: 'readwrite' }); await tx('readwrite', (s) => s.put(d, 'dir')); return d; }
export async function folderReady(d, ask = false) {
  const o = { mode: 'readwrite' };
  if (!d.queryPermission || (await d.queryPermission(o)) === 'granted') return true;
  return ask ? (await d.requestPermission(o)) === 'granted' : false;
}
// Un carnet par mois et par profil, plus la sauvegarde complète. N'écrit que ce qui a changé.
export async function writeFolder(d, db, slug) {
  const files = {};
  for (const p of db.profiles) {
    const months = new Set([db.workouts, db.sprints, db.weights, db.measures, db.meals || []].flat().filter((x) => x.pid === p.id).map((x) => x.date.slice(0, 7)));
    for (const m of months) files[`carnet-${slug(p.name)}-${m}.md`] = buildCarnet(db, p.id, `${m}-01`, `${m}-31`, `mois ${m.slice(5)}/${m.slice(0, 4)}`);
  }
  const copy = JSON.parse(JSON.stringify(withoutPrivate(db))); // sans les programmes gardés privés
  copy.settings.aiKey = ''; copy.settings.accessCode = '';
  files['sauvegarde-fonte-foulee.json'] = JSON.stringify(copy, null, 1);
  let k = 0;
  for (const [name, txt] of Object.entries(files)) {
    const f = await d.getFileHandle(name, { create: true });
    if ((await (await f.getFile()).text()) === txt) continue;
    const s = await f.createWritable();
    await s.write(txt); await s.close(); k++;
  }
  return { written: k, total: Object.keys(files).length };
}
