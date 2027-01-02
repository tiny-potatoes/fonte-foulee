// Mode vocal + import : comprendre des phrases de salle en français.
// « série 1, 8 reps, 40 kg, 2 en réserve », « ajoute développé couché barre prise large », « même chose », « note : siège cran 4 »…
// Tout est analysé ici, sur le téléphone. Le Big n'intervient que pour les phrases incomprises (et sous contrôle).
import { norm, todayISO } from './util.js';
import * as X from './exercises.js';

// ---------- Nombres en lettres → chiffres ----------
const UNITS = { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13,
  quatorze: 14, quinze: 15, seize: 16, 'dix-sept': 17, 'dix-huit': 18, 'dix-neuf': 19, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
  'soixante-dix': 70, 'quatre-vingt': 80, 'quatre-vingts': 80, 'quatre-vingt-dix': 90, cent: 100 };
export function wordsToDigits(t) {
  let s = ` ${t} `.replace(/\b(?:(deux|trois|quatre)\s+)?cents?\b/g, (m, a) => ` c${a ? UNITS[a] * 100 : 100} `);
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
  s = s.replace(/\b(zero|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix-sept|dix-huit|dix-neuf|dix|onze|douze|treize|quatorze|quinze|seize)\b/g, (m) => ` ${UNITS[m]} `);
  s = s.replace(/\bc(\d00)\s+(\d{1,2})(?=\s)(?!\s+(?:reps?|repetitions?|fois|series?)\b)/g, (m, a, b) => ` ${Number(a) + Number(b)} `).replace(/\bc(\d00)\b/g, ' $1 ');
  s = s.replace(/(\d+)\s+et\s+demie?\b/g, (m, a) => `${a}.5`).replace(/(\d+)\s+virgule\s+(\d)\b/g, '$1.$2').replace(/(\d+),(\d)\b/g, '$1.$2');
  return s.replace(/\s+/g, ' ').trim();
}

// ---------- Exercices : synonymes et abréviations de salle ----------
const SYN = [
  ['p-bench', ['developpe couche', 'dev couche', 'dc', 'bench', 'bench press', 'couche']],
  ['p-incline-db', ['developpe incline', 'dev incline', 'incline', 'developpe couche incline', 'dev couche incline']],
  ['p-chest-press', ['presse pectoraux', 'presse pecs', 'chest press', 'wide chest press', 'wide press', 'developpe machine', 'developpe couche machine', 'dev couche machine']],
  ['p-pecdeck', ['pec deck', 'peck deck', 'butterfly', 'ecarte', 'ecartes', 'ecarte couche', 'ecarte poulie', 'poulie vis a vis']],
  ['p-dips', ['dips', 'dip']],
  ['p-pistol', ['pistol squat', 'pistol squats', 'pistols']],
  ['p-hspu', ['handstand push up', 'handstand push ups', 'handstand push-up', 'hspu']],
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
  ['p-powerclean', ['power clean', 'epaule jete']],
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
const UNI_WORDS = ['1 bras', '1 jambe', 'unilateral', 'unilaterale', 'a 1 bras'];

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
    .replace(/\bkilos?\b|\bkgs?\b|\bkilogrammes?\b/g, 'kg').replace(/(\d+)\s*kg et demie?\b/g, '$1.5 kg').replace(/\brepetitions?\b|\breps?\b|\brep\b/g, 'reps');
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
  if (ex?.styles) { const st = ex.styles.find((s) => has(t, clean(X.STYLES[s]))) || (ex.styles.includes('couche') && ['allonge', 'couchee', 'ventre'].some((w) => has(t, w)) ? 'couche' : null) || (ex.styles.includes('assis') && has(t, 'assise') ? 'assis' : null); if (st) v.style = st; }
  for (const b of X.MACHINE_BRANDS) if (has(t, clean(b))) { v.machine = b; break; }
  const notes = [];
  if (ex) {
    if (v.equip && !ex.equips.includes(v.equip)) { notes.push(`${X.EQUIP[v.equip]} n’existe pas pour cet exo : ${X.EQUIP[ex.equip]} à la place`); delete v.equip; }
    if (v.grip && !(ex.grips || []).includes(v.grip)) { notes.push(ex.grips ? `prise ${X.GRIPS[v.grip].toLowerCase()} indisponible : ${X.GRIPS[ex.grips[0]].toLowerCase()} à la place` : `pas de choix de prise pour cet exo`); delete v.grip; }
    if (v.width && !ex.widths) delete v.width;
    if (v.uni && !X.uniOkFor(ex, v.equip || ex.equip)) delete v.uni;
  }
  return { v, notes };
}

// ---------- Séries ----------
const FEEL_WORDS = [[10, 'a fond|echec|au max|plus rien'], [9, 'tres durs?|tres dures?|tres difficile|super dur'], [8, 'durs?|dures?|difficile'], [6, 'tres facile|faciles?|tranquille|easy'], [7, 'correcte?s?|ressenti ok|ressenti moyen|ressenti normal|ressenti bon']];
export const rirToRpe = (r) => (r >= 4 ? 6 : r === 3 ? 7 : r === 2 ? 8 : r === 1 ? 9 : 10);
const NUM = '(\\d+(?:\\.\\d+)?)';
// « 2 reps en réserve », « RIR 2 », « il m'en restait 2 » → jeton « rir2 » (pour ne pas confondre avec les reps faites)
const maskRir = (t) => t
  .replace(/\b(?:aucune?|pas de|sans|0)\s*(?:reps\s*)?(?:en |de )?(?:reserves?|rir)\b/g, ' rir0 ')
  .replace(/\b(\d{1,2})\s*(?:reps\s*)?(?:en|de|dans la|dans le)?\s*(?:reserves?|reservoir|rir)\b/g, ' rir$1 ')
  .replace(/\b(?:rir|reserve)\s*(?:de\s*|a\s*)?(\d{1,2})\b/g, ' rir$1 ')
  .replace(/\brest(?:e|ait|aient|ent|er)\s+(\d{1,2})\s*(?:reps)?\b/g, ' rir$1 ');
// Lit une série et « mange » ce qu'elle comprend : ce qui reste (rest) n'a pas été compris.
function readSet(seg, bands = []) {
  let t = ` ${maskRir(seg)} `;
  const out = {};
  const eat = (re) => { const m = t.match(re); if (m) t = t.replace(m[0], ' '); return m; };
  let m;
  if ((m = eat(/\brir(\d{1,2})\b/))) out.rpe = rirToRpe(Number(m[1]));
  for (const [v, w] of FEEL_WORDS) if ((m = eat(new RegExp(`\\b(?:${w})\\b`)))) { out.rpe = out.rpe ?? v; break; }
  if ((m = eat(/\bserie\s*(?:numero\s*)?(\d{1,2})\b(?!\s*(?:reps|fois|kg))/))) out.index = Number(m[1]) - 1;
  // « 3 séries de 8 », « 3 x 8 », « 3 fois 8 »
  if ((m = eat(/\b(\d{1,2})\s*(?:series?|x|×)\s*(?:de\s*)?(\d{1,3})\b(?!\s*kg|\.\d)(?:\s*reps)?/) || eat(/\b(\d{1,2})\s*fois\s*(\d{1,3})\b(?!\s*kg|\.\d)(?:\s*reps)?/))) {
    if (Number(m[1]) > 1) out.count = Number(m[1]);
    out.reps = Number(m[2]);
  }
  // Charges
  if (/\b(?:elastique|bande)\b/.test(t)) {
    const b = bands.find((x) => has(t, clean(x.name)));
    eat(/\b(?:elastique|bande)\b/);
    if (b) { t = t.replace(new RegExp(`\\b${clean(b.name)}\\b`), ' '); out.kg = -b.kg; out.band = b.name; } else out.bandUnknown = true;
  } else if ((m = eat(new RegExp(`${NUM}\\s*(?:kg)?\\s*(?:de |d )\\s*(?:aide|assistance)\\b`)) || eat(new RegExp(`\\b(?:aidee?|assist(?:e|ee|ance)|moins)\\s*(?:de |a |avec )?\\s*${NUM}(?:\\s*kg)?`)))) out.kg = -Number(m[1]);
  else if ((m = eat(new RegExp(`${NUM}\\s*(?:kg)?\\s*(?:de |d )\\s*lest\\b`)) || eat(new RegExp(`\\b(?:lestee?|lest|plus)\\s*(?:de |a |avec )?\\s*${NUM}(?:\\s*kg)?`)))) out.kg = Number(m[1]);
  else if ((m = eat(new RegExp(`${NUM}\\s*kg\\b`)))) out.kg = Number(m[1]);
  else if (eat(/\b(?:(?:au )?poids du corps|pdc|sans lest)\b/)) out.kg = 0;
  if (out.reps == null && (m = eat(/\b(\d{1,3})\s*(?:reps|fois)\b/) || eat(/\b(?:x|×|fois)\s*(\d{1,3})\b/))) out.reps = Number(m[1]);
  // « 8 reps à 40 » (sans dire kilos)
  if (out.kg == null && !out.bandUnknown && out.reps != null && (m = eat(new RegExp(`\\ba\\s+${NUM}\\b`)))) out.kg = Number(m[1]);
  out.rest = t;
  return out;
}
// Version simple (import de carnets)
export function parseSet(text, bands = []) { const r = readSet(clean(text), bands); delete r.rest; return r; }
const hasSet = (x) => x.reps != null || x.kg != null || x.rpe != null || x.bandUnknown;
// Plusieurs séries dites à la suite (« 8 reps 40 kg, 7 reps 40 kg ») → une par morceau
function splitSets(seg) {
  const t = maskRir(seg);
  if (/\d\s*(?:series?|x|×)\s*(?:de\s*)?\d/.test(t)) return [t];
  const at = (re) => [...t.matchAll(re)].map((m) => m.index);
  const reps = at(/\b\d{1,3}\s*reps\b/g), kgs = at(/\b\d+(?:\.\d+)?\s*kg\b/g);
  if (reps.length < 2) return [t];
  const cuts = kgs.length > 1 && kgs[0] < reps[0] ? kgs : reps;
  return cuts.map((c, i) => t.slice(i ? c : 0, cuts[i + 1] ?? t.length));
}

// ---------- Où sont les exercices dans la phrase ? ----------
const SOFT = new Set(['incline', 'couche', 'marteau', 'hammer', 'militaire', 'laterale', 'laterales', 'presse', 'roue', 'arnold']);
function findExercises(db, t) {
  const c = [];
  const scan = (w, exId) => {
    if (w.length < 2) return;
    for (const m of t.matchAll(new RegExp(`(^|[\\s,.;:!?|/])(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}s?)(?=[\\s,.;:!?|/]|$)`, 'g'))) c.push({ exId, start: m.index + m[1].length, end: m.index + m[0].length, w });
  };
  for (const e of X.allExercises(db)) scan(clean(e.name), e.id);
  for (const [id, ws] of SYN) for (const w of ws) scan(clean(w), id);
  c.sort((a, b) => (b.end - b.start) - (a.end - a.start));
  const keep = [];
  for (const x of c) if (!keep.some((k) => x.start < k.end && k.start < x.end)) keep.push(x);
  // un mot « faible » collé à un vrai nom d'exo le précise (« rowing incliné »), ce n'est pas un 2e exo
  return keep.filter((x) => !(SOFT.has(x.w) && keep.some((k) => k !== x && !SOFT.has(k.w) && Math.min(Math.abs(k.start - x.end), Math.abs(x.start - k.end)) < 14))).sort((a, b) => a.start - b.start);
}
const VARIANT_WORDS = [...EQUIP_WORDS, ...GRIP_WORDS, ...WIDTH_WORDS].flatMap(([, ws]) => ws).concat(UNI_WORDS, ['prise', 'machine', 'debout', 'assis', 'assise', 'allonge']);
const FILLER = /\b(?:ok|okay|euh|heu|bah|ben|alors|voila|donc|du coup|et|ou|en|de|des|du|la|le|les|l|d|a|au|aux|avec|pour|sur|je|j|ai|on|a fait|fait|faire|fais|fini|finie|terminee?|c|est|etait|ca|mon|ma|mes|m|il|y|reste|restait|encore|serie|series|reps|kg|ressenti|charge|poids|exercice|exo|muscu|bon|bonne|puis|ensuite|1|s il te plait|merci|premiere|deuxieme)\b/g;
function leftover(t) {
  let r = ` ${t} `;
  for (const w of [...VARIANT_WORDS, ...X.MACHINE_BRANDS.map(clean)].sort((a, b) => b.length - a.length)) r = r.replace(new RegExp(`(^|[\\s,.;:!?|])${w}(?=[\\s,.;:!?|]|$)`, 'g'), '$1 ');
  r = r.replace(FILLER, ' ').replace(/[,.;:!?|/+\-]/g, ' ').replace(/\s+/g, ' ').trim();
  return r.length >= 3 || /\d/.test(r) ? r : '';
}

// ---------- Commandes ----------
const FINISH = /\b(?:termine[rsz]?|finis?|fini|arrete[rz]?)\s+(?:la |ma |cette )?seance\b|\bfin de (?:la |ma )?seance\b|\bseance (?:terminee?|finie?)\b/g;
const CUT = /\b(?:zfin|zaddset|serie\s*\d|ajoute[rz]?|rajoute[rz]?|superset|valide[rz]?|meme chose|pareil|idem|annule[rz]?|on passe|passe[rz]?)\b/g;
const ORD = { premiere: 1, deuxieme: 2, seconde: 2, troisieme: 3, quatrieme: 4, cinquieme: 5, sixieme: 6 };
/*
 * L'ordre des mots est libre : « tractions pronation, série 1, 8 reps » = « série 1, 8 reps, tractions pronation ».
 * opts.empty : la séance n'a encore aucun exercice.
 * Retourne { actions, unknown } ; unknown = TOUT ce qui n'a pas été utilisé (rien n'est ignoré en silence).
 */
export function parseCommands(db, text, bands = [], opts = {}) {
  const raw = String(text || '').trim();
  if (!raw) return { actions: [], unknown: [] };
  // « note : … » garde le texte d'origine (accents, majuscules)
  const nm = raw.match(/(^|[\s,.;:!?])note\s*(?::|,|-|que\b)?\s+(?=\S)/i);
  const noteTxt = nm ? raw.slice(nm.index + nm[0].length).trim() : null;
  const head = nm ? raw.slice(0, nm.index) : raw;
  const t = clean(head.replace(/\n/g, ' , '))
    .replace(/\b(\d{1,2})(?:ere|er|eme|e)\s+serie\b/g, 'serie $1')
    .replace(/\b(premiere|deuxieme|seconde|troisieme|quatrieme|cinquieme|sixieme)\s+serie\b/g, (m, a) => `serie ${ORD[a]}`)
    .replace(/\bserie\s+(\d{1,2})[.,]\s*(?=\d)/g, 'serie $1 , ')
    .replace(FINISH, ' zfin ')
    .replace(/\b(?:r?ajoute[rz]?)\s+(?:(?:1|encore 1|1 autre)\s+)?serie\b(?!\s*(?:de\s*)?\d)/g, ' zaddset ')
    .replace(/\b(?:puis|ensuite|et apres|apres ca)\b/g, ' | ').replace(/\s+/g, ' ');
  const found = findExercises(db, t);
  const inEx = (i) => found.some((x) => i > x.start && i < x.end);
  const cuts = [...new Set([0, ...[...t.matchAll(CUT)].map((m) => m.index).filter((i) => !inEx(i)), ...[...t.matchAll(/\|/g)].map((m) => m.index), ...found.map((x) => x.start)])].sort((a, b) => a - b);
  const ev = [], unknown = [];
  let verb = null; // « ajoute », « passe à », « superset » en attente de son exercice
  let verbTxt = '';
  const addSets = (txt) => {
    let kg = null, band = null, rest = '';
    for (const part of splitSets(txt)) {
      const r = readSet(part, bands);
      rest += ' ' + r.rest;
      if (!hasSet(r)) continue;
      if (r.kg != null) { kg = r.kg; band = r.band; } else if (kg != null && r.reps != null) { r.kg = kg; if (band) r.band = band; }
      ev.push({ type: 'set', ...pickSet(r) });
    }
    return rest;
  };
  cuts.forEach((c, i) => {
    let seg = t.slice(c, cuts[i + 1] ?? t.length).replace(/^[\s,.;:!?|]+|[\s,.;:!?|]+$/g, '');
    if (!seg) return;
    const x = found.find((f) => f.start === c);
    if (x) {
      const ex = X.getEx(db, x.exId);
      const vt = `${verbTxt} ${seg}`;
      const pv = parseVariant(vt.replace(/hammer strength/g, 'hammerstrength'), ex);
      if (/hammer strength/.test(vt) && X.MACHINE_EQUIPS.includes(pv.v.equip || ex.equip)) pv.v.machine = 'Hammer Strength';
      if (x.exId === 'p-curl' && /marteau|hammer/.test(seg)) { pv.v.grip = 'neutre'; pv.v.equip = pv.v.equip || 'haltere'; }
      ev.push({ type: verb || 'use', exId: x.exId, variant: pv.v, notes: ex.equips.length === 1 ? pv.notes.filter((n) => !/n’existe pas/.test(n)) : pv.notes, verb: !!verb });
      verb = null; verbTxt = '';
      const lo = leftover(addSets(t.slice(x.end, cuts[i + 1] ?? t.length)));
      if (lo) unknown.push(lo);
      return;
    }
    if (/^zfin/.test(seg)) { ev.push({ type: 'finish' }); seg = seg.replace(/^zfin/, ''); }
    else if (/^annule/.test(seg)) { ev.push({ type: 'undo' }); seg = seg.replace(/^annule[rz]?/, ''); }
    else if (/^zaddset/.test(seg)) { ev.push({ type: 'addSet' }); seg = seg.replace(/^zaddset/, ''); }
    else if (/^valide/.test(seg)) { ev.push({ type: 'validate' }); seg = seg.replace(/^valide[rz]?/, ''); }
    else if (/^(?:meme chose|pareil|idem)/.test(seg)) {
      const r = readSet(seg.replace(/^(?:meme chose|pareil|idem)/, ''), bands);
      ev.push({ type: 'same', ...pickSet(r) }); seg = r.rest;
    } else {
      const vm = seg.match(/^(r?ajoute[rz]?|on passe|passe[rz]?|superset)\b/);
      if (vm) { verb = /^superset/.test(vm[1]) ? 'superset' : /passe/.test(vm[1]) ? 'goto' : 'addEx'; seg = seg.slice(vm[0].length); }
      // nom d'exo mal dicté ? on compare ce qui reste une fois la série lue
      const r = readSet(splitSets(seg)[0], bands);
      const lo = leftover(r.rest);
      const g = lo.length >= 5 ? fuzzyExercise(db, lo) : null;
      if (g) {
        const pv = parseVariant(seg, X.getEx(db, g.exId));
        ev.push({ type: verb || 'use', exId: g.exId, variant: pv.v, notes: pv.notes, guess: true, verb: !!verb });
        verb = null; verbTxt = '';
        const lo2 = leftover(addSets(seg).replace(g.match, ' '));
        if (lo2 && lo2 !== lo) unknown.push(lo2);
        return;
      }
      const next = found.find((f) => f.start > c);
      // « ajoute 5 kg » sans exercice : trop ambigu, on ne devine pas
      if (verb && !next && r.reps == null) { unknown.push(`${vm ? vm[0] : ''} ${seg}`.trim()); verb = null; return; }
      if (verb) verbTxt = seg;
      seg = addSets(seg);
    }
    const lo = leftover(seg);
    if (lo) unknown.push(lo);
  });
  // Séries dites AVANT le nom de l'exercice : elles lui appartiennent
  const xi = ev.findIndex((e) => e.exId);
  if (xi > 0) {
    const before = ev.slice(0, xi).findIndex((e) => e.type === 'set');
    const after = ev.slice(xi + 1);
    const nx = after.findIndex((e) => e.exId);
    const ownSets = (nx < 0 ? after : after.slice(0, nx)).some((e) => e.type === 'set' || e.type === 'same');
    const e = ev[xi];
    if (before >= 0 && (opts.empty || (!ownSets && !e.verb))) { ev.splice(xi, 1); ev.splice(before, 0, e); }
  }
  for (const e of ev) delete e.verb;
  if (noteTxt) ev.push({ type: 'note', text: noteTxt.slice(0, 300) });
  return { actions: ev, unknown };
}
function fuzzyExercise(db, t) {
  const words = t.split(' ');
  let best = null;
  const cands = [...SYN.flatMap(([id, ws]) => ws.map((w) => [id, clean(w)])), ...X.allExercises(db).map((e) => [e.id, clean(e.name)])];
  for (const [id, w] of cands) {
    if (w.length < 5) continue;
    const n = w.split(' ').length;
    for (let i = 0; i + n <= words.length; i++) {
      const g = words.slice(i, i + n).join(' ');
      if (g.length < 5) continue;
      const sc = 1 - lev(g, w) / Math.max(g.length, w.length);
      if (sc >= 0.78 && (!best || sc > best.score)) best = { exId: id, score: sc, match: g };
    }
  }
  return best;
}
const pickSet = (s) => Object.fromEntries(Object.entries(s).filter(([k, v]) => v != null && ['reps', 'kg', 'rpe', 'band', 'index', 'bandUnknown', 'count'].includes(k)));

// ---------- Import d'un carnet (texte) sans le Big ----------
// Une ligne = un exo : « DC barre 3x8 60kg », « Tractions lest 10 : 8, 7, 6 », « 12/03 Push » = nouvelle séance.
// Variante écrite dans le nom ; « marteau » veut dire prise neutre
export function nameVariant(name, m, ex) {
  const v = parseVariant(clean(name).replace(m.match, ' '), ex).v;
  if (!v.grip && ex.grips?.includes('neutre') && /\b(marteau|hammer|brachial)\b/.test(clean(name))) v.grip = 'neutre';
  return v;
}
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
    // « 22,5kg » : virgule décimale, à ne pas confondre avec « 8, 7, 6 »
    const rest = clean(L0.replace(/(\d),(\d{1,2})(?=\s*kgs?\b)/gi, '$1.$2')).replace(ex.match, ' ');
    const sets = [];
    for (const part of rest.split(/\b(?:puis|ensuite)\b/)) {
    const st = parseSet(part);
    const list = part.match(/(?:^|[:\s])(\d+(?:\s*[,/]\s*\d+){1,9})(?:\s|$)/); // « 8, 7, 6 » ou « 8/8/7 »
    if (st.count && st.reps) for (let i = 0; i < Math.min(st.count, 10); i++) sets.push({ kg: st.kg ?? null, reps: st.reps });
    else if (list) for (const r of list[1].split(/[,/]/).map((x) => Number(x.trim())).filter((x) => x > 0 && x <= 100).slice(0, 10)) sets.push({ kg: st.kg ?? null, reps: r });
    else if (st.reps) sets.push({ kg: st.kg ?? null, reps: st.reps });
    }
    cur.items.push({ exId: ex.exId, name: L0.slice(0, 80), variant: nameVariant(L0, ex, exo), sets, guess: ex.score < 1 || !sets.length });
    cur.src.push(L0);
  }
  return sessions.filter((s) => s.items.length);
}

// ---------- Carnet de course sans le Big : « 12/11 : 4x60 m 7,8 7,7 », « 2x30 et 3x100m 17s »… ----------
// Tout ce qui n'est pas sûr est signalé (doubts), jamais deviné en silence.
export function parseRuns(text, year = new Date().getFullYear(), today = todayISO()) {
  const out = [];
  let cur = null;
  const push = (date, bad) => { cur = { date, kind: 'sprint', title: '', km: null, dur: null, blocks: [], notes: '', doubts: bad ? [bad] : [] }; out.push(cur); };
  for (const raw of String(text).split(/\r?\n/)) {
    let t = raw.trim();
    if (!t) continue;
    const d = t.match(/^\D{0,14}?(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{4}|\d{2}))?(?![\d,])/);
    if (d && Number(d[1]) >= 1 && Number(d[1]) <= 31 && Number(d[2]) >= 1 && Number(d[2]) <= 12) {
      const yy = d[3] ? (d[3].length === 2 ? 2000 + Number(d[3]) : Number(d[3])) : year;
      const iso = `${yy}-${String(d[2]).padStart(2, '0')}-${String(d[1]).padStart(2, '0')}`;
      const ok = !isNaN(Date.parse(iso)) && new Date(iso).getUTCDate() === Number(d[1]) && iso <= today;
      push(ok ? iso : null, !ok ? `Date à vérifier : « ${d[0].trim()} »` : yy < year - 1 ? `Année à vérifier : ${yy}` : /[\/.]/.test(d[0]) && /-\d/.test(d[0]) ? `Date à vérifier : « ${d[0].trim()} »` : null);
      t = (t.slice(0, d.index) + ' ' + t.slice(d.index + d[0].length)).replace(/^[\s:–\-]*(sprint|course|footing|fractionne|fractionné|endurance)?[\s:–\-]*/i, (m, k) => { if (k && !/sprint/i.test(k)) cur.kind = /frac/i.test(k) ? 'interval' : /endu/i.test(k) ? 'endurance' : 'run'; return ''; }).trim();
      if (!t) continue;
    } else if (!cur) push(null, null);
    if (/footing|course|endurance|sortie/i.test(t) && !cur.blocks.length && !/sprint/i.test(t)) cur.kind = /endurance|longue/i.test(t) ? 'endurance' : 'run';
    if (/fractionn/i.test(t)) cur.kind = 'interval';
    cur.notes = [cur.notes, t].filter(Boolean).join('\n').slice(0, 1500);
    let s = ` ${t.toLowerCase().replace(/,(?=\d)/g, '.')} `, rest = null;
    s = s.replace(/(?:repos|r[ée]cup(?:[ée]ration)?|rest)\s*:?\s*(\d+(?:\.\d+)?)\s*(min|mn|m|'|s|sec)?/, (m, n, u) => { rest = Math.round(Number(n) * (/^s/.test(u || '') ? 1 : 60)); return ' '; }).replace(/\d+\s*%/g, ' ');
    const km = s.match(/(\d+(?:\.\d+)?)\s*km\b/);
    if (km) {
      if (cur.kind === 'sprint') cur.kind = 'run';
      cur.km = Number(km[1]);
      const du = s.match(/\b(\d{1,2})\s*h\s*(\d{1,2})?|\b(\d{1,3}):(\d{2})(?::(\d{2}))?|\b(\d{1,3})\s*(?:min|mn)\b/);
      if (du) cur.dur = du[1] ? Number(du[1]) * 3600 + Number(du[2] || 0) * 60 : du[3] ? (du[5] ? Number(du[3]) * 3600 + Number(du[4]) * 60 + Number(du[5]) : Number(du[3]) * 60 + Number(du[4])) : Number(du[6]) * 60;
      continue;
    }
    // blocs « 4x60 » / « 100m », puis les chronos qui les suivent (ou qui les précèdent s'il n'y a qu'un bloc)
    const re = /(\d{1,2})\s*[x×*]\s*(\d{2,4})(?:\s*m\b)?(?!\.\d)|\b(\d{2,4})\s*m\b/g, B = [];
    let m;
    while ((m = re.exec(s))) B.push({ i: m.index, e: re.lastIndex, reps: m[1] ? Number(m[1]) : null, dist: Number(m[2] || m[3]) });
    const nums = (a) => [...a.matchAll(/(?<![\d.])(\d{1,3}(?:\.\d{1,2})?)(?:\s*(?:s|sec|secondes?)\b)?(?![\d.])/g)].map((x) => ({ v: Number(x[1]), sure: /\.|s/.test(x[0]) }));
    B.forEach((b, i) => {
      let T = nums(s.slice(b.e, B[i + 1]?.i ?? s.length));
      if (!T.length && B.length === 1) T = nums(s.slice(0, b.i));
      const plaus = (x) => x.v >= b.dist / 12 && x.v <= b.dist / 2, times = T.filter((x) => plaus(x) && (x.sure || T.length > 1)).map((x) => x.v);
      if (T.some((x) => !plaus(x))) cur.doubts.push(`Nombre pas compris après ${b.dist} m`);
      const reps = Math.min(30, b.reps || times.length || 1);
      if (times.length > 1 && times.length !== reps) cur.doubts.push(`${reps} × ${b.dist} m mais ${times.length} chronos`);
      if (times.length === 1 && reps > 1) cur.doubts.push(`Un seul chrono pour ${reps} × ${b.dist} m : le même à chaque fois ?`);
      cur.blocks.push({ dist: b.dist, reps: Math.max(reps, Math.min(30, times.length)), rest, times });
    });
    if (!B.length) {
      const T = nums(s).filter((x) => x.sure).map((x) => x.v);
      if (T.length > 1 || (T.length && /sprint|max|chrono/.test(s))) { cur.blocks.push({ dist: null, reps: T.length, rest, times: T }); cur.doubts.push('Distance absente : à compléter'); }
    }
    if (cur.blocks.length && cur.blocks.every((b) => b.dist >= 200) && cur.kind === 'sprint') cur.kind = 'interval';
  }
  return out.filter((x) => x.blocks.length || x.km);
}
