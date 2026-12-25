// Alimentation : des principes, pas un compteur. Repères : Santé publique France / Manger Bouger (PNNS) et Anses.
// Volontairement : aucune calorie, aucune note sur 20, aucun XP, aucune série de jours à ne pas casser.
import { addDays } from './util.js';

// [id, titre, détail, fréquence visée sur 7 jours, icône]
export const DAILY = [
  ['veg', 'Fruits et légumes', '5 portions dans la journée (frais, surgelés ou en conserve)', 'leaf'],
  ['prot', 'Protéines à chaque repas', 'Œufs, poisson, volaille, viande, laitages, légumes secs, tofu', 'dumbbell'],
  ['whole', 'Un féculent complet', 'Pain, pâtes ou riz complets, flocons d’avoine', 'flame'],
  ['nuts', 'Une poignée de fruits à coque', 'Noix, amandes, noisettes, non salées', 'dots'],
  ['home', 'Surtout du brut ou du fait maison', 'Peu de plats industriels, snacks et biscuits', 'home'],
  ['drink', 'De l’eau plutôt que du sucré', 'Peu ou pas de sodas, jus et boissons énergisantes', 'pulse'],
];
export const WEEKLY = [
  ['oily', 'Poisson gras', 1, 'Sardine, maquereau, hareng, anchois : les petits, moins chargés en mercure'],
  ['fish', 'Autre poisson', 1, 'En variant les espèces'],
  ['pulses', 'Légumes secs', 2, 'Lentilles, pois chiches, haricots'],
];
export const IDS = [...DAILY, ...WEEKLY].map((x) => x[0]);

export const day = (db, pid, date) => db.meals.find((m) => m.pid === pid && m.date === date);
export function toggle(db, pid, date, id) {
  let m = day(db, pid, date);
  if (!m) { m = { pid, date, ok: [] }; db.meals.push(m); }
  m.ok = m.ok.includes(id) ? m.ok.filter((x) => x !== id) : [...m.ok, id];
  if (!m.ok.length) db.meals = db.meals.filter((x) => x !== m);
}
// 7 derniers jours. Un jour non rempli n'est pas un mauvais jour : il est ignoré.
export function week(db, pid, today) {
  const from = addDays(today, -6);
  const D = db.meals.filter((m) => m.pid === pid && m.date >= from && m.date <= today);
  const n = (id) => D.filter((m) => m.ok.includes(id)).length;
  const daily = DAILY.map(([id, title]) => ({ id, title, n: n(id), days: D.length }));
  const weekly = WEEKLY.map(([id, title, goal]) => ({ id, title, n: n(id), goal }));
  // à renforcer : seulement avec assez de jours remplis pour que ça veuille dire quelque chose
  const weak = D.length >= 4 ? daily.filter((x) => x.n / x.days < 0.5).sort((a, b) => a.n - b.n)[0] || null : null;
  return { days: D.length, daily, weekly, weak };
}

export const QUESTIONS = [
  ['diet', 'Ton alimentation', [['omni', 'De tout'], ['vege', 'Végétarien'], ['vegan', 'Végétalien']]],
  ['fish', 'Du poisson chaque semaine ?', [['yes', 'Oui'], ['no', 'Rarement']]],
  ['dairy', 'Des laitages chaque jour ?', [['yes', 'Oui'], ['no', 'Peu ou pas']]],
  ['sun', 'Dehors en journée, peau découverte ?', [['yes', 'Souvent'], ['no', 'Peu']]],
  ['skin', 'Ta peau', [['light', 'Claire'], ['dark', 'Mate à foncée']]],
  ['place', 'Où tu vis', [['metro', 'Métropole'], ['om', 'Outre-mer / tropiques']]],
  ['salt', 'Ton sel de cuisine est iodé ?', [['yes', 'Oui'], ['no', 'Non / je ne sais pas']]],
];
// Points à surveiller selon le profil. Ce sont des probabilités, jamais un diagnostic.
export function watch(a, sex, month) {
  const out = [];
  const winter = month >= 10 || month <= 4;
  const vegan = a.diet === 'vegan', vege = a.diet === 'vege' || vegan;
  const dReasons = [a.place !== 'om' && winter ? 'on est en saison sombre' : null, a.sun === 'no' ? 'tu es peu dehors' : null, a.skin === 'dark' ? 'une peau mate ou foncée en fabrique moins' : null, vegan ? 'peu d’aliments végétaux en contiennent' : null].filter(Boolean);
  if (dReasons.length) out.push({ id: 'vitd', name: 'Vitamine D', why: `${dReasons.join(', ').replace(/^./, (c) => c.toUpperCase())}.`, food: vegan ? '15 à 20 min dehors en fin de matinée ou l’après-midi, boissons végétales enrichies' : '15 à 20 min dehors en fin de matinée ou l’après-midi, sardines, maquereau, hareng, œufs' });
  if (vegan) out.push({ id: 'b12', name: 'Vitamine B12', strong: true, why: 'Elle n’existe de façon fiable que dans les produits animaux.', food: 'Un complément est nécessaire : vois la dose avec un médecin ou un pharmacien' });
  else if (vege) out.push({ id: 'b12', name: 'Vitamine B12', why: 'Sans viande ni poisson, les apports reposent sur les œufs et les laitages.', food: 'Œufs, laitages, fromage' });
  if (sex === 'F' || vege) out.push({ id: 'iron', name: 'Fer', why: [sex === 'F' ? 'les règles augmentent les pertes' : null, vege ? 'le fer végétal s’absorbe moins bien' : null].filter(Boolean).join(' et ').replace(/^./, (c) => c.toUpperCase()) + '.', food: vege ? 'Lentilles, pois chiches, tofu, avec un fruit ou un légume riche en vitamine C' : 'Viande rouge (500 g max par semaine), boudin noir, moules, lentilles', care: 'Pas de complément de fer sans prise de sang : l’excès est nocif.' });
  if (vege || a.fish === 'no') out.push({ id: 'o3', name: 'Oméga-3', why: vege ? 'Sans poisson, il manque les formes EPA et DHA.' : 'Tu manges rarement du poisson.', food: vege ? 'Huile de colza et de noix, noix, graines de lin ou de chia moulues' : 'Sardine, maquereau ou hareng une fois par semaine, huile de colza, noix' });
  if (vegan || a.dairy === 'no') out.push({ id: 'ca', name: 'Calcium', why: 'Les laitages en sont la source la plus courante.', food: vegan ? 'Boissons végétales enrichies, tofu au calcium, chou kale, amandes, eaux riches en calcium' : 'Sardines avec arêtes, eaux riches en calcium, amandes, chou, boissons enrichies' });
  if (a.salt === 'no' && (vege || a.fish === 'no' || a.dairy === 'no')) out.push({ id: 'iode', name: 'Iode', why: 'Peu de poisson ou de laitages, et pas de sel iodé.', food: 'Un sel iodé (sans saler plus), poisson, œufs, laitages. Évite les algues en grande quantité' });
  return out;
}
export const answered = (a) => !!a && QUESTIONS.every(([k]) => a[k]);
