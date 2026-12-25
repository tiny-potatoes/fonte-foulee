// Mode vocal + import : comprendre des phrases de salle en français.
// « série 1, 8 reps, 40 kg, 2 en réserve », « ajoute développé couché barre prise large », « même chose », « note : siège cran 4 »…
// Tout est analysé ici, sur le téléphone. Le Big n'intervient que pour les phrases incomprises (et sous contrôle).
import { norm } from './util.js';
import * as X from './exercises.js';

// ---------- Nombres en lettres → chiffres ----------
const UNITS = { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13,
  quatorze: 14, quinze: 15, seize: 16, 'dix-sept': 17, 'dix-huit': 18, 'dix-neuf': 19, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
  'soixante-dix': 70, 'quatre-vingt': 80, 'quatre-vingts': 80, 'quatre-vingt-dix': 90, cent: 100 };
export function wordsToDigits(t) {
  let s = ` ${t} `;
  // « quarante-cinq », « vingt et un », « cent vingt »
  s = s.replace(/\b(cent\s+)?((?:vingt|trente|quarante|cinquante|soixante(?:-dix)?|quatre-vingts?(?:-dix)?)(?:[- ]et[- ]un|[- ](?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|dix-sept|dix-huit|dix-neuf))?)\b/g,
    (m, c, body) => {
      const parts = body.replace(/[- ]et[- ]/, '-').split(/[- ]/);
      let tens = parts[0];
      let i = 1;
      if (tens === 'soixante' && parts[1] === 'dix') { tens = 'soixante-dix'; i = 2; }
      if (tens.startsWith('quatre') && parts[1]?.startsWith('vingt')) { tens = 'quatre-vingt'; i = 2; if (parts[2] === 'dix') { tens = 'quatre-vingt-dix'; i = 3; } }
      let n = UNITS[tens] ?? 0;
      const u = parts.slice(i).join('-');
      if (u) n += UNITS[u] ?? 0;
      return ` ${(c ? 100 : 0) + n} `;
    });
  s = s.replace(/\bcent\b/g, ' 100 ');
  s = s.replace(/\b(zero|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix-sept|dix-huit|dix-neuf|dix|onze|douze|treize|quatorze|quinze|seize)\b/g, (m) => ` ${UNITS[m]} `);
  s = s.replace(/(\d+)\s+et\s+demie?\b/g, (m, a) => `${a}.5`).replace(/(\d+)\s+virgule\s+(\d)\b/g, '$1.$2').replace(/(\d+),(\d)\b/g, '$1.$2');
  return s.replace(/\s+/g, ' ').trim();
}

// ---------- Exercices : synonymes et abréviations de salle ----------
const SYN = [
  ['p-bench', ['developpe couche', 'dev couche', 'dc', 'bench', 'bench press', 'couche']],
  ['p-incline-db', ['developpe incline', 'dev incline', 'incline', 'di']],
  ['p-pecdeck', ['pec deck', 'peck deck', 'butterfly', 'ecarte', 'ecartes', 'ecarte couche', 'ecarte poulie', 'poulie vis a vis']],
  ['p-dips', ['dips', 'dip']],
  ['p-pushup-incl', ['pompes inclinees', 'pompe inclinee']],
  ['p-pushup-decl', ['pompes declinees', 'pompe declinee', 'pompes pieds sureleves']],
  ['p-pushup-close', ['pompes serrees', 'pompe serree', 'pompes diamant', 'pompes triceps']],
  ['p-pushup-pike', ['pompes piquees', 'pike push up', 'pike']],
  ['p-pushup', ['pompes', 'pompe', 'push up', 'push ups']],
  ['p-pullup', ['tractions', 'traction', 'pull up', 'pull ups', 'chin up', 'chin ups']],
  ['p-latpull', ['tirage vertical', 'tirage poitrine', 'tirage nuque', 'lat pull', 'lat pulldown', 'tirage haut', 'tirage poulie haute']],
  ['p-tbar', ['t bar', 'tbar', 'rowing t bar']],
  ['p-seatedrow', ['tirage horizontal', 'rowing assis', 'tirage assis', 'seated row', 'tirage poulie basse']],
  ['p-row', ['rowing', 'row', 'rowing barre', 'rowing haltere', 'rowing un bras']],
  ['p-pullover', ['pull over', 'pullover']],
  ['p-lumbar', ['extension lombaire', 'lombaires', 'lombaire', 'banc a lombaires']],
  ['p-deadlift', ['souleve de terre', 'sdt', 'deadlift', 'soulev de terre']],
  ['p-rdl', ['souleve de terre roumain', 'roumain', 'rdl', 'sdt roumain', 'jambes tendues']],
  ['p-shrug', ['shrug', 'shrugs', 'haussement d epaules', 'haussements d epaules']],
  ['p-ohp', ['developpe militaire', 'dev militaire', 'militaire', 'ohp', 'overhead press', 'developpe epaules', 'developpe arnold', 'arnold']],
  ['p-lateral', ['elevations laterales', 'elevation laterale', 'laterales', 'laterale']],
  ['p-reardelt', ['oiseau', 'pec deck inverse', 'reverse pec deck', 'arriere d epaule', 'deltoide arriere']],
  ['p-facepull', ['face pull', 'face pulls']],
  ['p-hack', ['hack squat', 'hack']],
  ['p-squat', ['squat', 'squats', 'goblet', 'goblet squat']],
  ['p-legpress', ['presse', 'presse a cuisses', 'leg press', 'presse jambes']],
  ['p-bulgarian', ['fentes bulgares', 'fente bulgare', 'bulgare', 'bulgares', 'split squat']],
  ['p-lunge', ['fentes', 'fente', 'lunges', 'fentes marchees']],
  ['p-legext', ['leg extension', 'extension jambes', 'extensions jambes', 'leg ext']],
  ['p-legcurl', ['leg curl', 'curl jambes', 'curl ischios', 'ischios machine']],
  ['p-hipthrust', ['hip thrust', 'hip trust', 'pont fessier', 'hipthrust']],
  ['p-calf', ['mollets', 'mollet', 'extensions mollets', 'calf', 'calf raise']],
  ['p-powerclean', ['power clean', 'epaule', 'epaule jete', 'clean']],
  ['p-kbswing', ['kettlebell swing', 'swing', 'swings', 'kb swing']],
  ['p-inclcurl', ['curl incline', 'curl inclines']],
  ['p-preacher', ['curl pupitre', 'pupitre', 'curl larry scott', 'larry scott', 'preacher']],
  ['p-curl', ['curl', 'curls', 'curl biceps', 'curl barre', 'curl haltere', 'curl marteau', 'marteau', 'hammer']],
  ['p-pushdown', ['extension poulie', 'extensions poulie', 'pushdown', 'push down', 'triceps poulie', 'extension triceps poulie']],
  ['p-skull', ['barre au front', 'skull crusher', 'skull']],
  ['p-overhead', ['extension nuque', 'extension au dessus de la tete', 'overhead extension', 'french press', 'triceps nuque']],
  ['p-cablecrunch', ['crunch poulie', 'crunch a la poulie', 'crunch', 'crunchs']],
  ['p-legraise', ['releves de jambes', 'releve de jambes', 'leg raise', 'leg raises']],
  ['p-russian', ['russian twist', 'russian']],
  ['p-abwheel', ['roue abdominale', 'roue', 'ab wheel', 'abwheel', 'roulette']],
];
const EQUIP_WORDS = [
  ['ez', ['barre ez', 'ez']], ['smith', ['smith', 'cadre guide', 'barre guidee']], ['barre', ['barre', 'a la barre']],
  ['haltere', ['halteres', 'haltere', 'dumbbell', 'dumbbells']], ['machine', ['machine', 'guidee']], ['poulie', ['poulie', 'cable', 'cables', 'vis a vis']],
  ['kb', ['kettlebell', 'kettle', 'kb']], ['disque', ['disque', 'disques']], ['pdc', ['poids du corps', 'pdc', 'au poids du corps']],
];
const GRIP_WORDS = [['neutre', ['prise neutre', 'neutre', 'marteau', 'hammer']], ['supination', ['supination', 'supi', 'prise supination', 'paumes vers moi']], ['pronation', ['pronation', 'prona', 'prise pronation']]];
const WIDTH_WORDS = [['serree', ['prise serree', 'serree', 'serre', 'close']], ['large', ['prise large', 'large', 'ecartee']]];
const UNI_WORDS = ['un bras', 'une jambe', 'unilateral', 'unilaterale', 'a un bras'];

const has = (t, w) => new RegExp(`(^|[\\s,.;:!?])${w.replace(/\s+/g, '\\s+')}(?=[\\s,.;:!?]|$)`).test(t);
function lev(a, b) {
  if (a === b) return 0;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
}
// Texte « propre » pour la recherche : minuscules, sans accents ni ponctuation, fautes de dictée courantes corrigées
export function clean(t) {
  return wordsToDigits(norm(t).replace(/[’'`]/g, ' ').replace(/[^a-z0-9.,+\-x×/ ]/g, ' ').replace(/\s+/g, ' ').trim())
    .replace(/\bdop\b/g, 'dev').replace(/\bdeveloppe?s?\b/g, 'developpe').replace(/\bdev\b/g, 'dev')
    .replace(/\bhalt[eè]res?\b/g, 'halteres').replace(/\btraction\b/g, 'tractions')
    .replace(/\bkilos?\b|\bkgs?\b|\bkilogrammes?\b/g, 'kg').replace(/\brepetitions?\b|\breps?\b|\brep\b/g, 'reps');
}
// Trouve l'exercice cité dans un texte. Retourne { exId, score, match } ou null.
export function matchExercise(db, text) {
  const t = clean(text);
  if (!t) return null;
  let best = null;
  for (const [id, words] of SYN) for (const w of words) if (has(t, w) && (!best || w.length > best.match.length)) best = { exId: id, score: 1, match: w };
  // Exos perso et noms renommés : par nom exact puis approchant
  for (const e of X.allExercises(db)) {
    const n = clean(e.name);
    if (n.length >= 3 && has(t, n) && (!best || n.length > best.match.length)) best = { exId: e.id, score: 1, match: n };
  }
  if (best) return best;
  // Approchant (fautes de dictée) : on compare chaque nom/synonyme aux groupes de mots du texte
  const words = t.split(' ');
  const cands = [...SYN.flatMap(([id, ws]) => ws.map((w) => [id, w])), ...X.allExercises(db).map((e) => [e.id, clean(e.name)])];
  for (const [id, w] of cands) {
    const n = w.split(' ').length;
    for (let i = 0; i + n <= words.length; i++) {
      const g = words.slice(i, i + n).join(' ');
      if (g.length < 4) continue;
      const sc = 1 - lev(g, w) / Math.max(g.length, w.length);
      if (sc >= 0.75 && (!best || sc > best.score)) best = { exId: id, score: sc, match: g };
    }
  }
  return best;
}
// Variante dite à voix haute (« barre », « prise neutre », « un bras », « Technogym »)
export function parseVariant(text, ex) {
  const t = clean(text);
  const v = {};
  for (const [k, ws] of EQUIP_WORDS) if (ws.some((w) => has(t, w))) { v.equip = k; break; }
  for (const [k, ws] of GRIP_WORDS) if (ws.some((w) => has(t, w))) { v.grip = k; break; }
  for (const [k, ws] of WIDTH_WORDS) if (ws.some((w) => has(t, w))) { v.width = k; break; }
  if (UNI_WORDS.some((w) => has(t, w))) v.uni = true;
  for (const b of X.MACHINE_BRANDS) if (has(t, clean(b))) { v.machine = b; break; }
  const notes = [];
  if (ex) {
    if (v.equip && !ex.equips.includes(v.equip)) { notes.push(`${X.EQUIP[v.equip]} n’existe pas pour cet exo : ${X.EQUIP[ex.equip]} à la place`); delete v.equip; }
    if (v.grip && !(ex.grips || []).includes(v.grip)) { notes.push(ex.grips ? `prise ${X.GRIPS[v.grip].toLowerCase()} indisponible : ${X.GRIPS[ex.grips[0]].toLowerCase()} à la place` : `pas de choix de prise pour cet exo`); delete v.grip; }
    if (v.width && !ex.widths) delete v.width;
    if (v.uni && !ex.uniOk) delete v.uni;
  }
  return { v, notes };
}

// ---------- Séries ----------
const FEEL_WORDS = [[10, ['a fond', 'echec', 'max', 'au max', 'plus rien']], [9, ['tres dur', 'tres difficile', 'super dur']], [8, ['dur', 'difficile']], [7, ['correct', 'ok', 'moyen', 'normal']], [6, ['facile', 'tranquille', 'easy']]];
export const rirToRpe = (r) => (r >= 4 ? 6 : r === 3 ? 7 : r === 2 ? 8 : r === 1 ? 9 : 10);
export function parseSet(text, bands = []) {
  const t = clean(text);
  const out = {};
  let m = t.match(/(\d+)\s*(?:reps|fois)\b/) || t.match(/\b(?:x|×)\s*(\d+)\b/);
  if (m) out.reps = Number(m[1]);
  // Charge : « 40 kg », « lest de 10 », « plus 10 », « aide de 15 », « assiste 15 », « élastique rouge », « poids du corps »
  if ((m = t.match(/(?:lest(?:e|ee)?|leste de|plus)\s*(?:de\s*)?(\d+(?:\.\d+)?)/))) { out.kg = Number(m[1]); out.sign = 1; }
  else if ((m = t.match(/(?:aide|assist(?:e|ee|ance)?|moins)\s*(?:de\s*)?(\d+(?:\.\d+)?)/))) { out.kg = -Number(m[1]); out.sign = -1; }
  else if ((m = t.match(/(\d+(?:\.\d+)?)\s*kg/))) out.kg = Number(m[1]);
  const band = bands.find((b) => has(t, clean(b.name)) && (has(t, 'elastique') || has(t, 'bande') || true));
  if (has(t, 'elastique') || has(t, 'bande')) {
    if (band) { out.kg = -band.kg; out.band = band.name; out.sign = -1; } else out.bandUnknown = true;
  }
  if (out.kg == null && (has(t, 'poids du corps') || has(t, 'pdc') || has(t, 'sans lest'))) out.kg = 0;
  if ((m = t.match(/(\d)\s*(?:reps\s*)?(?:en reserve|de reserve|rir|dans le reservoir)/))) out.rpe = rirToRpe(Number(m[1]));
  else if (/\b(?:aucune|zero|0)\s*(?:reps\s*)?(?:en reserve|rir)/.test(t)) out.rpe = 10;
  else for (const [v, ws] of FEEL_WORDS) if (ws.some((w) => has(t, w))) { out.rpe = v; break; }
  // « 3 séries de 8 à 40 kg » (import)
  if ((m = t.match(/(\d+)\s*(?:series|x|×)\s*(?:de\s*)?(\d+)\b/)) && !/reps/.test(t.slice(0, m.index))) { out.count = Number(m[1]); out.reps = Number(m[2]); }
  if ((m = t.match(/\bserie\s*(\d+)/))) out.index = Number(m[1]) - 1;
  return out;
}

// ---------- Commandes ----------
const CMD = /\b(ajouteserie|serie|ajoute|ajouter|rajoute|superset|note|valide|valider|meme chose|pareil|idem|termine|terminer|fin de seance|annule|annuler|passe|on passe)\b/g;
export function parseCommands(db, text, bands = []) {
  const raw = String(text || '').trim();
  if (!raw) return { actions: [], unknown: [] };
  // « note : … » garde le texte d'origine (accents, majuscules)
  const noteAt = raw.search(/\bnote\s*[:,-]?\s/i);
  const noteTxt = noteAt >= 0 ? raw.slice(noteAt).replace(/^note\s*[:,-]?\s*/i, '').trim() : null;
  const head = noteAt >= 0 ? raw.slice(0, noteAt) : raw;
  const t = clean(head).replace(/\b(ajoute|ajouter|rajoute)\s+(?:1\s+|une\s+|encore\s+1\s+)?series?\b/g, 'ajouteserie')
    .replace(/\b(puis|ensuite|et apres|apres ca|alors)\b/g, ' ').replace(/\s+/g, ' ');
  const cuts = [...t.matchAll(CMD)].map((m) => m.index);
  const segs = [];
  if (!cuts.length || cuts[0] > 0) segs.push(t.slice(0, cuts[0] ?? t.length));
  cuts.forEach((c, i) => segs.push(t.slice(c, cuts[i + 1] ?? t.length)));
  const actions = [], unknown = [];
  for (let seg of segs.map((x) => x.replace(/^[\s,.;]+|[\s,.;]+$/g, '')).filter(Boolean)) {
    if (/^(termine|terminer|fin de seance)/.test(seg)) { actions.push({ type: 'finish' }); continue; }
    if (/^(annule|annuler)/.test(seg)) { actions.push({ type: 'undo' }); continue; }
    if (/^(valide|valider)/.test(seg)) { actions.push({ type: 'validate' }); continue; }
    if (/^(meme chose|pareil|idem)/.test(seg)) { actions.push({ type: 'same', ...pickSet(parseSet(seg, bands)) }); continue; }
    if (/^ajouteserie/.test(seg)) { actions.push({ type: 'addSet' }); continue; }
    if (/^(ajoute|ajouter|rajoute|passe|on passe|superset)/.test(seg)) {
      const kind = /^superset/.test(seg) ? 'superset' : /^(passe|on passe)/.test(seg) ? 'goto' : 'addEx';
      const body = seg.replace(/^(ajoute|ajouter|rajoute|on passe|passe|superset)\s*(avec|aux|au|a la|a l|a|les|le|la|l|du|des|de)?\s*/, '');
      const m = matchExercise(db, body);
      if (!m) { unknown.push(seg); continue; }
      const ex = X.getEx(db, m.exId);
      const pv = parseVariant(body.replace(m.match, ' '), ex);
      // « curl marteau » = curl haltères prise neutre
      if (m.exId === 'p-curl' && /marteau|hammer/.test(body)) { pv.v.grip = 'neutre'; pv.v.equip = pv.v.equip || 'haltere'; }
      actions.push({ type: kind, exId: m.exId, variant: pv.v, notes: pv.notes, guess: m.score < 1 });
      continue;
    }
    const st = parseSet(seg, bands);
    if (st.reps != null || st.kg != null || st.rpe != null) { actions.push({ type: 'set', ...pickSet(st) }); continue; }
    if (/^serie\s*\d*$/.test(seg)) continue;
    unknown.push(seg);
  }
  if (noteTxt) actions.push({ type: 'note', text: noteTxt.slice(0, 300) });
  return { actions, unknown };
}
const pickSet = (s) => Object.fromEntries(Object.entries(s).filter(([k, v]) => v != null && ['reps', 'kg', 'rpe', 'band', 'index', 'bandUnknown', 'count'].includes(k)));

// ---------- Import d'un carnet (texte) sans le Big ----------
// Une ligne = un exo : « DC barre 3x8 60kg », « Tractions lest 10 : 8, 7, 6 », « 12/03 Push » = nouvelle séance.
export function parseLog(db, text, year = new Date().getFullYear()) {
  const sessions = [];
  let cur = null;
  const newSession = (date, name) => { cur = { date, name: name || '', items: [], src: [] }; sessions.push(cur); };
  for (const line of String(text).split(/\r?\n/)) {
    const L0 = line.trim();
    if (!L0) continue;
    const d = L0.match(/(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?/);
    const ex = matchExercise(db, L0);
    if (d && (!ex || L0.indexOf(d[0]) < 3)) {
      const yy = d[3] ? (d[3].length === 2 ? 2000 + Number(d[3]) : Number(d[3])) : year;
      const iso = `${yy}-${String(d[2]).padStart(2, '0')}-${String(d[1]).padStart(2, '0')}`;
      newSession(/^\d{4}-\d{2}-\d{2}$/.test(iso) && !isNaN(Date.parse(iso)) ? iso : null, L0.replace(d[0], '').replace(/^[\s:–-]+/, '').slice(0, 60));
      if (!ex) continue;
    }
    if (!ex) { if (cur) cur.src.push(L0); continue; }
    if (!cur) newSession(null, '');
    const exo = X.getEx(db, ex.exId);
    const rest = clean(L0).replace(ex.match, ' ');
    const st = parseSet(rest);
    const sets = [];
    const list = rest.match(/(?:^|[:\s])(\d+(?:\s*[,/]\s*\d+){1,9})(?:\s|$)/); // « 8, 7, 6 » ou « 8/8/7 »
    if (st.count && st.reps) for (let i = 0; i < Math.min(st.count, 10); i++) sets.push({ kg: st.kg ?? null, reps: st.reps });
    else if (list) for (const r of list[1].split(/[,/]/).map((x) => Number(x.trim())).filter((x) => x > 0 && x <= 100).slice(0, 10)) sets.push({ kg: st.kg ?? null, reps: r });
    else if (st.reps) sets.push({ kg: st.kg ?? null, reps: st.reps });
    cur.items.push({ exId: ex.exId, name: L0.slice(0, 80), variant: parseVariant(rest, exo).v, sets, guess: ex.score < 1 || !sets.length });
    cur.src.push(L0);
  }
  return sessions.filter((s) => s.items.length);
}
