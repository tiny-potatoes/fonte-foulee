import { h, icon, todayISO, fmt, fmtSigned, fmtDate, fmtDateLong, relDay, daysBetween, addDays, parseNum, fmtDur, fmtRest,
  uid, norm, toast, download, sleep } from './util.js';
import * as S from './store.js';
import * as L from './logic.js';
import * as C from './coach.js';
import { lineChart } from './charts.js';
import { BIG_PROXY_URL } from './config.js';
import * as Y from './sync.js';
import * as P from './push.js';

export const APP_NAME = 'Fonte & Foulée';
const VERSION = '1.4.0';
const root = document.getElementById('app');
let db = null;
const ui = { tab: 'home', muscuSub: 'hist', corpsSub: 'poids', wRange: 90, mKey: 'waist', pbKey: null, coachQ: '', coachBusy: false, coachAnswer: null };
const TABS = [['home', 'Accueil', 'home'], ['muscu', 'Muscu', 'dumbbell'], ['sprint', 'Sprint', 'bolt'], ['corps', 'Corps', 'scale'], ['coach', 'Le Big', 'sparkles']];
const DAYS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const me = () => db.profiles.find((p) => p.id === db.active) || db.profiles[0];
const mine = (list) => list.filter((x) => x.pid === me().id);
const byDate = (a, b) => a.date.localeCompare(b.date);
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (b.start || 0) - (a.start || 0);
let syncTimer = 0, syncBusy = false, syncErr = '', syncChecked = false, lastCheck = 0;
const save = () => { if (db) db.meta.updatedAt = Date.now(); S.save(); scheduleSync(); };

// =============================================================== Composants
const PageHead = (title, sub, action) => h('div', { class: 'page-head' },
  h('div', {}, h('h1', {}, title), sub ? h('p', { class: 'muted' }, sub) : null), action || null);
const Section = (title, action, ...kids) => h('section', { class: 'section' },
  h('div', { class: 'section-head' }, h('h2', {}, title), action || null), kids);
const Empty = (ic, text, action) => h('div', { class: 'empty' }, icon(ic, 28), h('p', {}, text), action || null);
const Field = (label, input, hint) => h(['INPUT', 'SELECT', 'TEXTAREA'].includes(input?.tagName) ? 'label' : 'div', { class: 'field' }, h('span', { class: 'label' }, label), input, hint ? h('span', { class: 'hint' }, hint) : null);
const Btn = (label, onclick, cls = 'ghost', ic = null, extra = {}) => h('button', { class: 'btn ' + cls, onclick, type: 'button', ...extra }, ic ? icon(ic, 18) : null, label);
function Seg(opts, value, onChange) {
  return h('div', { class: 'seg', role: 'tablist' }, opts.map(([v, lab]) =>
    h('button', { class: 'seg-btn' + (v === value ? ' on' : ''), role: 'tab', 'aria-selected': String(v === value), onclick: () => onChange(v) }, lab)));
}
function Chips(opts, value, onChange, cls = '') {
  return h('div', { class: 'chips ' + cls }, opts.map(([v, lab]) =>
    h('button', { class: 'chip-btn' + (v === value ? ' on' : ''), type: 'button', onclick: () => onChange(v) }, lab)));
}
const Stat = ({ label, value, unit, sub, tone, onclick, ic }) => h(onclick ? 'button' : 'div', { class: 'stat ' + (tone || ''), onclick },
  h('span', { class: 'stat-label' }, ic ? icon(ic, 15) : null, label),
  h('span', { class: 'stat-value' }, value, unit ? h('small', {}, unit) : null),
  sub ? h('span', { class: 'stat-sub' }, sub) : null);
const numInput = (value, oninput, extra = {}) => h('input', { class: 'input', inputMode: 'decimal', value: typeof value === 'number' ? String(value).replace('.', ',') : value ?? '', oninput, autocomplete: 'off', ...extra });
function Row({ ic, tone, title, sub, right, onclick }) {
  return h('button', { class: 'row', onclick, type: 'button' },
    h('span', { class: 'row-ic ' + (tone || '') }, icon(ic, 20)),
    h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, title), sub ? h('span', { class: 'row-sub' }, sub) : null),
    right ? h('span', { class: 'row-right' }, right) : null, icon('right', 18));
}

// =============================================================== Sheets (panneaux)
const sheets = [];
function openSheet(title, build, opts = {}) {
  const body = h('div', { class: 'sheet-body' });
  const s = { opts, body };
  const panel = h('div', { class: 'sheet' + (opts.full ? ' full' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-head' }, h('h2', {}, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fermer', onclick: () => closeSheet(s) }, icon('x'))), body);
  const ov = h('div', { class: 'overlay', onclick: (e) => { if (e.target === ov) closeSheet(s); } }, panel);
  s.el = ov;
  s.refresh = () => { const y = body.scrollTop; body.replaceChildren(...[].concat(build(s)).flat(Infinity).filter((x) => x != null && x !== false)); body.scrollTop = y; };
  s.refresh();
  document.body.append(ov);
  document.body.classList.add('noscroll');
  sheets.push(s);
  requestAnimationFrame(() => ov.classList.add('open'));
  return s;
}
function closeSheet(s) {
  s = s || sheets.at(-1);
  if (!s) return;
  const i = sheets.indexOf(s);
  if (i >= 0) sheets.splice(i, 1);
  s.el.classList.remove('open');
  setTimeout(() => s.el.remove(), 220);
  if (!sheets.length) document.body.classList.remove('noscroll');
  s.opts.onClose?.();
}
const closeAllSheets = () => { while (sheets.length) closeSheet(); };
function confirmSheet(msg, okLabel = 'Confirmer', danger = false) {
  return new Promise((res) => {
    let done = false;
    const s = openSheet('Confirmation', () => [h('p', { class: 'confirm-msg' }, msg),
      h('div', { class: 'row2' }, Btn('Annuler', () => { done = true; closeSheet(s); res(false); }),
        Btn(okLabel, () => { done = true; closeSheet(s); res(true); }, danger ? 'danger' : 'primary'))],
    { onClose: () => { if (!done) res(false); } });
  });
}

// =============================================================== Minuteur de repos
let rest = null, audio = null;
const restEl = h('div', { class: 'rest hidden', role: 'timer' });
const restTxt = h('strong', {}), restBar = h('span', { class: 'rest-bar' }), restLab = h('span', { class: 'rest-lab' }, 'Repos');
restEl.append(h('span', { class: 'rest-track' }, restBar), icon('timer', 18), restLab, restTxt,
  h('button', { class: 'rest-btn', type: 'button', onclick: () => adjustRest(-15) }, '−15'),
  h('button', { class: 'rest-btn', type: 'button', onclick: () => adjustRest(15) }, '+15'),
  h('button', { class: 'rest-btn', type: 'button', 'aria-label': 'Arrêter', onclick: () => { rest = null; updateRest(); } }, icon('x', 16)));
function startRest(sec) {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { audio = null; }
  rest = { end: Date.now() + sec * 1000, total: sec, fired: false };
  updateRest();
}
function adjustRest(d) { if (!rest) return; rest.end += d * 1000; rest.total = Math.max(5, rest.total + d); rest.fired = false; restEl.classList.remove('done'); updateRest(); }
function beep() {
  if (!audio) return;
  try {
    [0, 0.25].forEach((t) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.25, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + t + 0.2);
      o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.21);
    });
  } catch { /* */ }
}
function updateRest() {
  document.body.classList.toggle('resting', !!rest);
  if (!rest) { restEl.classList.add('hidden'); restEl.classList.remove('done'); return; }
  const left = Math.max(0, (rest.end - Date.now()) / 1000);
  restEl.classList.remove('hidden');
  restTxt.textContent = left > 0 ? fmtDur(Math.ceil(left)) : 'GO !';
  restLab.textContent = left > 0 ? 'Repos' : 'Série suivante';
  restBar.style.width = `${Math.min(100, (1 - left / rest.total) * 100)}%`;
  if (left <= 0 && !rest.fired) {
    rest.fired = true;
    restEl.classList.add('done');
    navigator.vibrate?.([250, 120, 250]);
    beep();
    notify('Repos terminé', 'Allez, série suivante 💪');
    const r = rest;
    setTimeout(() => { if (rest === r) { rest = null; updateRest(); } }, 5000);
  }
}
async function notify(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    const reg = await navigator.serviceWorker?.getRegistration();
    reg ? reg.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'ff' }) : new Notification(title, { body });
  } catch { /* */ }
}
setInterval(() => {
  document.querySelectorAll('[data-since]').forEach((el) => { el.textContent = fmtDur((Date.now() - Number(el.dataset.since)) / 1000); });
  updateRest();
}, 500);

// =============================================================== Rendu principal
function render() {
  if (!db) return;
  if (!db.profiles.length) return renderOnboarding();
  const p = me();
  db.active = p.id;
  const views = { home: Home, muscu: Muscu, sprint: Sprint, corps: Corps, coach: Coach };
  const V = views[ui.tab] || Home;
  root.replaceChildren(
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, Logo(26), h('span', {}, APP_NAME)),
      h('button', { class: 'avatar', type: 'button', style: { '--c': p.color }, 'aria-label': 'Profil et réglages', onclick: openSettings }, p.name.charAt(0).toUpperCase())),
    h('main', { class: 'view', dataset: { tab: ui.tab } }, V(p)),
    h('nav', { class: 'tabs' }, TABS.map(([id, lab, ic]) => h('button', { class: 'tab' + (ui.tab === id ? ' on' : ''), dataset: { t: id }, type: 'button',
      'aria-current': ui.tab === id ? 'page' : null, onclick: () => go(id) }, icon(ic, 23), h('span', {}, lab)))),
  );
  if (!restEl.isConnected) document.body.append(restEl);
}
function go(tab) {
  if (location.hash !== '#' + tab) location.hash = tab;
  else { ui.tab = tab; render(); }
}
function handleSpecialHash() {
  const hsh = location.hash.slice(1);
  if (hsh !== 'bilan' && hsh !== 'peser') return false;
  history.replaceState(null, '', location.pathname + location.search);
  ui.tab = 'home';
  setTimeout(() => (hsh === 'bilan' ? openWeeklyBilan() : openWeigh()), 400);
  return true;
}
window.addEventListener('hashchange', () => {
  if (db && db.profiles.length && handleSpecialHash()) { closeAllSheets(); render(); return; }
  ui.tab = location.hash.slice(1) || 'home';
  closeAllSheets();
  render();
  window.scrollTo(0, 0);
});
function Logo(size = 40) {
  return h('svg:svg', { viewBox: '0 0 64 64', width: size, height: size, class: 'logo', 'aria-hidden': 'true' },
    h('svg:rect', { width: 64, height: 64, rx: 16, fill: '#16181d' }),
    h('svg:path', { d: 'M14 22h6v20h-6zM44 22h6v20h-6zM8 27h6v10H8zM50 27h6v10h-6zM20 30h24v4H20z', fill: '#c8f031' }),
    h('svg:path', { d: 'M36 12 28 30h8l-3 22 11-26h-8l4-14z', fill: '#ff6a3d', stroke: '#16181d', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
}

// =============================================================== Accueil
function reminderDue(p) {
  if (!p.remind?.on) return false;
  const t = todayISO();
  if (!p.remind.days.includes(new Date().getDay())) return false;
  return !mine(db.weights).some((w) => w.date === t);
}
function bilanDue(p) {
  const d = new Date();
  if (!(d.getDay() === 0 && d.getHours() >= 17) && d.getDay() !== 1) return false;
  const ws = bilanWeek();
  if (db.settings.bilanSeen === ws) return false;
  return mine(db.workouts).some((w) => w.date >= ws) || mine(db.sprints).some((s) => s.status === 'done' && s.date >= ws);
}
function Home(p) {
  const today = todayISO();
  const ws = mine(db.weights).sort(byDate);
  const last = ws.at(-1);
  const ref = ws.filter((w) => daysBetween(w.date, today) <= 30)[0];
  const delta = last && ref && ref !== last ? last.kg - ref.kg : null;
  const b = last && p.height ? L.bmi(last.kg, p.height) : null;
  const wk = L.weekStart(today);
  const nM = mine(db.workouts).filter((w) => w.date >= wk).length;
  const nS = mine(db.sprints).filter((s) => s.status === 'done' && s.date >= wk).length;
  const next = mine(db.sprints).filter((s) => s.status === 'planned' && s.date >= today).sort(byDate)[0];
  const active = db.activeWorkout && db.activeWorkout.pid === p.id;
  return [
    h('section', { class: 'hello' }, h('p', { class: 'eyebrow' }, fmtDateLong(today)),
      h('h1', {}, 'Salut ', h('span', { class: 'hl', style: { '--c': p.color } }, p.name), ' 👋')),
    active ? h('button', { class: 'banner lime', onclick: () => go('muscu') }, icon('flame'),
      h('span', {}, h('strong', {}, 'Séance en cours'), h('small', {}, db.activeWorkout.name)), h('span', { class: 'banner-cta' }, 'Reprendre')) : null,
    bilanDue(p) ? h('button', { class: 'banner violet', onclick: () => openWeeklyBilan() }, icon('chart'),
      h('span', {}, h('strong', {}, 'Ton bilan de la semaine est prêt'), h('small', {}, 'Muscles travaillés, rangs gagnés')), h('span', { class: 'banner-cta' }, 'Voir')) : null,
    reminderDue(p) ? h('button', { class: 'banner blue', onclick: openWeigh }, icon('bell'),
      h('span', {}, h('strong', {}, 'Jour de pesée'), h('small', {}, 'Poids + tour de taille, le matin à jeun.')), h('span', { class: 'banner-cta' }, 'Go')) : null,
    h('div', { class: 'grid2' },
      Stat({ label: 'Poids', ic: 'scale', value: last ? fmt(last.kg) : '–', unit: 'kg', sub: delta != null ? `${fmtSigned(delta)} kg sur 30 j` : last ? (ws.length === 1 ? '1re pesée ✓ · tendance bientôt' : 'Pèse-toi pour voir la tendance') : 'Pas encore de pesée', tone: 'blue', onclick: () => { ui.corpsSub = 'poids'; go('corps'); } }),
      Stat({ label: 'IMC', ic: 'user', value: b ? fmt(b) : '–', sub: b ? L.bmiCat(b).label : 'Renseigne taille + poids', tone: 'blue', onclick: () => go('corps') }),
      Stat({ label: 'Cette semaine', ic: 'flame', value: String(nM + nS), unit: nM + nS > 1 ? 'séances' : 'séance', sub: `${nM} muscu · ${nS} sprint`, tone: 'lime', onclick: () => go('muscu') }),
      Stat({ label: 'Prochain sprint', ic: 'bolt', value: next ? relDay(next.date) : '–', sub: next ? L.SPRINT_TYPES[next.type].label : 'Rien de prévu', tone: 'orange', onclick: () => (next ? openSprintSession(next) : go('sprint')) })),
    h('div', { class: 'quick' },
      h('button', { class: 'quick-btn lime', onclick: startWorkoutFlow }, icon('dumbbell', 26), h('span', {}, active ? 'Reprendre la séance' : 'Séance muscu')),
      h('button', { class: 'quick-btn orange', onclick: () => openSprintEditor() }, icon('bolt', 26), h('span', {}, 'Planifier un sprint')),
      h('button', { class: 'quick-btn blue', onclick: openWeigh }, icon('scale', 26), h('span', {}, 'Me peser'))),
    LastDebrief(),
    Section('Activité récente', null, Recent()),
  ];
}
function Recent() {
  const items = [
    ...mine(db.workouts).map((w) => ({ date: w.date, start: w.start, el: () => Row({ ic: 'dumbbell', tone: 'lime', title: w.name || 'Séance muscu',
      sub: `${fmtDate(w.date)} · ${w.items.length} exo${w.items.length > 1 ? 's' : ''} · ${fmt(workoutVolume(w) / 1000, 1)} t`, onclick: () => openWorkoutDetail(w) }) })),
    ...mine(db.sprints).filter((s) => s.status === 'done').map((s) => ({ date: s.date, start: 0, el: () => Row({ ic: 'bolt', tone: 'orange',
      title: s.title || L.SPRINT_TYPES[s.type].label, sub: `${fmtDate(s.date)} · ${L.blocksSummary(s)}`, onclick: () => openSprintSession(s) }) })),
  ].sort(byDateDesc).slice(0, 6);
  return items.length ? h('div', { class: 'list' }, items.map((i) => i.el())) : Empty('flame', 'Ta première séance apparaîtra ici.');
}

// =============================================================== Muscu
const workoutVolume = (w) => w.items.reduce((a, it) => a + it.sets.filter((s) => s.done).reduce((b, s) => b + (s.kg || 0) * (s.reps || 0), 0), 0);
function Muscu(p) {
  if (db.activeWorkout && db.activeWorkout.pid === p.id) return WorkoutView(p);
  const sub = ui.muscuSub;
  return [
    PageHead('Musculation', 'Surcharge progressive automatique.'),
    Btn('Démarrer une séance', startWorkoutFlow, 'primary wide lime', 'play'),
    LastDebrief(),
    Seg([['hist', 'Historique'], ['week', 'Semaine'], ['lvl', 'Niveau'], ['ex', 'Exos']], sub, (v) => { ui.muscuSub = v; render(); }),
    sub === 'hist' ? WorkoutHistory() : sub === 'week' ? WeekPanel(p) : sub === 'lvl' ? LevelPanel(p) : ExerciseList(p),
  ];
}
// =============================================================== Semaine & bilan
const weekLabel = (ws) => { const we = addDays(ws, 6); return `${fmtDate(ws)} – ${fmtDate(we)}`; };
function VolumeBars(vol) {
  const max = Math.max(L.VOL_TARGET[1] + 4, ...Object.values(vol.sets));
  const pct = (n) => `${(n / max) * 100}%`;
  return h('div', { class: 'vol-bars' },
    L.ALL_ZONES.map(([z, lab]) => {
      const n = vol.sets[z] || 0;
      const main = L.ZONES.some((x) => x[0] === z);
      if (!n && !main) return null;
      const tone = !n ? 'none' : n < L.VOL_TARGET[0] ? 'low' : n > L.VOL_TARGET[1] ? 'high' : 'ok';
      return h('div', { class: 'vb-row ' + tone },
        h('span', { class: 'vb-lab' }, lab),
        h('span', { class: 'vb-track' }, h('span', { class: 'vb-band', style: { left: pct(L.VOL_TARGET[0]), width: pct(L.VOL_TARGET[1] - L.VOL_TARGET[0]) } }),
          h('span', { class: 'vb-fill', style: { width: pct(n) } })),
        h('span', { class: 'vb-n' }, n ? String(n) : '0'));
    }),
    h('p', { class: 'hint' }, `Séries de travail validées. Zone grisée = repère de ${L.VOL_TARGET[0]} à ${L.VOL_TARGET[1]} séries par muscle et par semaine.`));
}
function WeekPanel(p) {
  ui.weekOff = ui.weekOff || 0;
  const ws = addDays(L.weekStart(todayISO()), 7 * ui.weekOff);
  const vol = L.weeklyVolume(db, p.id, ws);
  const total = Object.values(vol.sets).reduce((a, b) => a + b, 0);
  return [
    h('div', { class: 'week-nav' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Semaine précédente', onclick: () => { ui.weekOff--; render(); } }, icon('left')),
      h('div', { class: 'center' }, h('strong', {}, ui.weekOff === 0 ? 'Cette semaine' : ui.weekOff === -1 ? 'Semaine dernière' : 'Semaine'), h('p', { class: 'muted small' }, weekLabel(ws))),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Semaine suivante', disabled: ui.weekOff >= 0, onclick: () => { ui.weekOff++; render(); } }, icon('right'))),
    h('div', { class: 'grid3' },
      Stat({ label: 'Muscu', value: String(vol.sessions.muscu), tone: 'lime' }),
      Stat({ label: 'Sprint', value: String(vol.sessions.sprint), tone: 'orange' }),
      Stat({ label: 'Séries', value: String(total), tone: 'lime' })),
    h('div', { class: 'card tight' }, h('p', { class: 'label' }, 'Muscles travaillés'), VolumeBars(vol)),
    Btn('Voir le bilan de la semaine', () => openWeeklyBilan(ws), 'ghost wide', 'chart'),
  ];
}
const bilanWeek = () => (new Date().getDay() === 0 ? L.weekStart(todayISO()) : L.weekStart(addDays(todayISO(), -7)));
function openWeeklyBilan(ws = bilanWeek()) {
  const p = me();
  const vol = L.weeklyVolume(db, p.id, ws);
  const bw = mine(db.weights).sort(byDate).at(-1)?.kg;
  const before = bw ? L.strengthProfile(db, p.id, bw, p.sex, addDays(ws, -1)) : null;
  const after = bw ? L.strengthProfile(db, p.id, bw, p.sex, vol.we) : null;
  const ups = after ? after.zones.filter((z, i) => z.rank && (!before.zones[i].rank || L.RANKS.indexOf(z.rank) > L.RANKS.indexOf(before.zones[i].rank))) : [];
  const missed = L.ZONES.filter(([z]) => (vol.sets[z] || 0) < L.VOL_TARGET[0]).map((x) => x[1]);
  const tonnage = db.workouts.filter((w) => w.pid === p.id && w.date >= ws && w.date <= vol.we).reduce((a, w) => a + workoutVolume(w), 0);
  if (db.settings.bilanSeen !== ws) { db.settings.bilanSeen = ws; S.save(); }
  let busy = false;
  const sh = openSheet('Bilan de la semaine', (sh) => [
    h('p', { class: 'muted' }, weekLabel(ws)),
    h('div', { class: 'grid3' },
      Stat({ label: 'Séances', value: String(vol.sessions.muscu + vol.sessions.sprint), sub: `${vol.sessions.muscu} muscu · ${vol.sessions.sprint} sprint`, tone: 'lime' }),
      Stat({ label: 'Séries', value: String(Object.values(vol.sets).reduce((a, b) => a + b, 0)), tone: 'lime' }),
      Stat({ label: 'Tonnage', value: fmt(tonnage / 1000, 1), unit: 't', tone: 'lime' })),
    h('div', { class: 'card tight' }, h('p', { class: 'label' }, 'Muscles travaillés'), VolumeBars(vol)),
    ups.length ? h('div', { class: 'card tight rank-ups' }, h('p', { class: 'label' }, icon('medal', 14), ' Rangs gagnés'),
      ups.map((z) => { const b = before.zones.find((x) => x.z === z.z); return h('div', { class: 'np-row' }, h('span', {}, z.label), h('strong', {}, `${b.rank || 'nouveau'} → `, h('span', { class: 'rk rk-' + z.rank }, z.rank))); })) : null,
    missed.length && vol.sessions.muscu ? h('p', { class: 'warn' }, icon('info', 16), ` Sous le repère cette semaine : ${missed.join(', ')}.`) : null,
    bigReady() ? Btn(busy ? 'Le Big réfléchit…' : 'L’avis du Big sur ma semaine', async () => {
      if (busy) return; busy = true; sh.refresh();
      try {
        const q = `Fais le bilan de ma semaine du ${ws} au ${vol.we} : régularité, équilibre entre les muscles (séries par muscle vs repère 10-20), progression, forme du jour, sprint. Termine par 3 priorités concrètes pour la semaine prochaine. 150 mots max.`;
        const a = await C.ask({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: db.settings.aiModel, ctx: C.buildContext(db, p.id), q, signal: AbortSignal.timeout?.(90000) });
        db.coachLog.unshift({ pid: p.id, date: todayISO(), q: `Bilan de la semaine (${weekLabel(ws)})`, a: a.slice(0, 30000) });
        db.coachLog = db.coachLog.slice(0, 30); save();
        busy = false; closeSheet(sh);
        openSheet('Le Big · ta semaine', () => [C.renderMarkdown(a)], { full: true });
      } catch (e) { busy = false; toast(e.message || 'Erreur'); sh.refresh(); }
    }, 'primary violet wide', 'sparkles', { disabled: busy }) : null,
  ], { full: true });
}
// =============================================================== Niveau (polygone D → S)
function Radar(prof) {
  const N = prof.zones.length, cx = 170, cy = 150, R = 100;
  const pt = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / N; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const ring = (k) => prof.zones.map((_, i) => pt(i, (R * k) / 5).map((v) => v.toFixed(1)).join(',')).join(' ');
  const poly = prof.zones.map((z, i) => pt(i, (R * Math.max(0.25, Math.min(5, z.score))) / 5).map((v) => v.toFixed(1)).join(',')).join(' ');
  const kids = [];
  for (let k = 5; k >= 1; k--) kids.push(h('svg:polygon', { points: ring(k), class: 'rd-ring' + (k === 5 ? ' outer' : '') }));
  prof.zones.forEach((_, i) => { const [x, y] = pt(i, R); kids.push(h('svg:line', { x1: cx, y1: cy, x2: x, y2: y, class: 'rd-axis' })); });
  L.RANKS.forEach((r, k) => { const [, y] = pt(0, (R * (k + 0.5)) / 5); kids.push(h('svg:text', { x: cx + 4, y: y + 3, class: 'rd-scale' }, r)); });
  kids.push(h('svg:polygon', { points: poly, class: 'rd-poly' }));
  prof.zones.forEach((z, i) => {
    const [x, y] = pt(i, (R * Math.max(0.25, Math.min(5, z.score))) / 5);
    kids.push(h('svg:circle', { cx: x, cy: y, r: 3.5, class: 'rd-dot' }));
    const [lx, ly] = pt(i, R + 26);
    const anchor = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
    kids.push(h('svg:text', { x: lx, y: ly - 2, 'text-anchor': anchor, class: 'rd-lab' }, z.label.split(' ')[0]));
    kids.push(h('svg:text', { x: lx, y: ly + 15, 'text-anchor': anchor, class: 'rd-rank rk-' + (z.rank || 'none') }, z.rank || '–'));
  });
  return h('svg:svg', { viewBox: '0 0 340 300', class: 'radar', role: 'img', 'aria-label': 'Polygone de force : ' + prof.zones.map((z) => `${z.label} ${z.rank || 'non évalué'}`).join(', ') }, kids);
}
function LevelPanel(p) {
  const bw = mine(db.weights).sort(byDate).at(-1)?.kg;
  if (!bw) return Empty('scale', 'Pèse-toi d’abord : les niveaux se calculent par rapport à ton poids de corps.', Btn('Me peser', openWeigh, 'ghost small', 'scale'));
  const prof = L.strengthProfile(db, p.id, bw, p.sex);
  if (!prof.rated) return Empty('medal', 'Fais une première séance avec des exos de la bibliothèque pour révéler ton polygone.');
  return [
    h('div', { class: 'card level-card' },
      h('div', { class: 'level-top' },
        h('div', {}, h('p', { class: 'label' }, 'Niveau global'), h('p', { class: 'muted small' }, `${prof.rated}/${prof.zones.length} muscles évalués`)),
        h('span', { class: 'rk-big rk-' + prof.overall }, prof.overall)),
      Radar(prof)),
    h('div', { class: 'list' }, prof.zones.map((z) => h('div', { class: 'lvl-row' },
      h('span', { class: 'rk rk-' + (z.rank || 'none') }, z.rank || '–'),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, z.label),
        h('span', { class: 'row-sub' }, !z.rank ? 'Pas encore évalué' : z.next
          ? `${z.next.rank} : 1RM ${fmt(L.roundKg(z.next.kg1rm), 1)} kg ≈ ${fmt(L.roundKg(z.next.kg1rm / (1 + 8 / 30)), 1)} kg × 8 — ${z.ex}`
          : `Rang max atteint — ${z.ex}`)),
      z.rank ? h('span', { class: 'lvl-bar' }, h('span', { style: { width: `${((z.score % 1) || (z.score >= 5 ? 1 : 0)) * 100}%` } })) : null))),
    h('p', { class: 'hint' }, 'Rangs calculés sur ton meilleur 1RM estimé des 120 derniers jours, rapporté à ton poids de corps, avec des barèmes de force indicatifs. Seuls les exos de la bibliothèque comptent (les machines varient selon les salles).'),
    Section('Meilleures perfs', null, Records(p)),
  ];
}
function WorkoutHistory() {
  const ws = mine(db.workouts).sort(byDateDesc);
  if (!ws.length) return Empty('dumbbell', 'Aucune séance pour l’instant. Lance-toi !');
  return h('div', { class: 'list' }, ws.map((w) => Row({ ic: 'dumbbell', tone: 'lime', title: w.name || 'Séance',
    sub: `${fmtDate(w.date)}${L.isTired(w.readiness?.level) ? ' · fatigué' : ''} · ${w.items.map((i) => L.getEx(db, i.exId).name).slice(0, 3).join(', ')}${w.items.length > 3 ? '…' : ''}`,
    right: w.end ? fmtDur((w.end - w.start) / 1000) : null, onclick: () => openWorkoutDetail(w) })));
}
function startWorkoutFlow() {
  if (db.activeWorkout && db.activeWorkout.pid === me().id) return go('muscu');
  const recent = [];
  const seen = new Set();
  for (const w of mine(db.workouts).sort(byDateDesc)) {
    const k = (w.name || '') + '|' + w.items.map((i) => i.exId).join(',');
    if (seen.has(k)) continue;
    seen.add(k); recent.push(w);
    if (recent.length >= 6) break;
  }
  openSheet('Nouvelle séance', () => [
    Btn('Séance vide', () => createWorkout(null), 'primary wide lime', 'plus'),
    recent.length ? h('p', { class: 'label mt' }, 'Refaire une séance (charges ajustées automatiquement)') : null,
    h('div', { class: 'list' }, recent.map((w) => Row({ ic: 'calendar', tone: 'lime', title: w.name || 'Séance',
      sub: `${fmtDate(w.date)} · ${w.items.map((i) => L.getEx(db, i.exId).name).join(', ')}`, onclick: () => createWorkout(w) }))),
  ]);
}
function bigPlanFor(pid, exId) {
  const H = L.exHistory(db, pid, exId);
  const bp = H.length && db.bigPlans.find((b) => b.pid === pid && b.exId === exId);
  return bp && bp.wid === H[0].wid ? bp : null; // seulement s'il a été fait après ta DERNIÈRE séance de cet exo
}
const planTarget = (sets) => {
  const kgs = [...new Set(sets.map((s) => s.kg))];
  return kgs.length === 1 ? `${sets.length} × ${sets.map((s) => s.reps).join('/')} @ ${fmt(kgs[0], 2)} kg` : sets.map((s) => `${fmt(s.kg, 2)}×${s.reps}`).join(' · ');
};
function planSets(pid, exId, n = 3) {
  const bp = bigPlanFor(pid, exId);
  if (bp) return bp.sets.map((s) => ({ kg: s.kg, reps: s.reps, rpe: null, done: false }));
  const sg = L.suggest(db, pid, exId);
  if (sg.plan) return sg.plan.map((s) => ({ kg: s.kg, reps: s.reps, rpe: null, done: false }));
  return Array.from({ length: n }, () => ({ kg: null, reps: null, rpe: null, done: false }));
}
function createWorkout(src) {
  const p = me();
  db.activeWorkout = { id: uid(), pid: p.id, date: todayISO(), start: Date.now(), end: null,
    name: src?.name || `Séance du ${fmtDate(todayISO())}`, notes: '',
    readiness: null,
    items: (src?.items || []).map((it) => ({ exId: it.exId, sets: planSets(p.id, it.exId, it.sets.length || 3), ...(it.group ? { group: it.group } : {}) })) };
  save(); closeAllSheets();
  ui.tab === 'muscu' ? render() : go('muscu');
  setTimeout(() => openReadiness(db.activeWorkout), 300);
}
// ---------- Forme du jour ----------
function openReadiness(target, after) {
  if (!target) return;
  const r = target.readiness ? { level: target.readiness.level, tags: [...target.readiness.tags] } : { level: null, tags: [] };
  openSheet('Comment tu te sens aujourd’hui ?', (sh) => [
    h('p', { class: 'muted small' }, 'Ta forme avant la séance. Un jour de fatigue, une baisse de perf ne sera pas comptée comme une régression (et le Big en tiendra compte).'),
    h('div', { class: 'form-levels' }, L.READINESS.map(([v, lab]) => h('button', { class: 'form-lvl r' + v + (r.level === v ? ' on' : ''), type: 'button', 'aria-pressed': String(r.level === v),
      onclick: () => { r.level = v; sh.refresh(); } }, h('span', { class: 'form-dot' }), lab))),
    h('p', { class: 'label' }, 'Pourquoi ? (facultatif)'),
    h('div', { class: 'chips wrap' }, L.FORM_TAGS.map((t) => h('button', { class: 'chip-btn' + (r.tags.includes(t) ? ' on' : ''), type: 'button',
      onclick: () => { r.tags = r.tags.includes(t) ? r.tags.filter((x) => x !== t) : [...r.tags, t]; sh.refresh(); } }, t))),
    h('div', { class: 'row2' }, Btn('Passer', () => closeSheet(sh), 'ghost'),
      Btn('Valider', () => {
        if (!r.level) return toast('Choisis ton niveau de forme');
        target.readiness = r; save(); closeSheet(sh); render(); after?.();
      }, 'primary lime', 'check')),
  ]);
}
const FormChip = (target, onEdit) => {
  const r = target.readiness;
  return h('button', { class: 'form-chip' + (r ? ' r' + r.level : ''), type: 'button', onclick: onEdit },
    h('span', { class: 'form-dot' }), r ? L.formLabel(r) : 'Forme du jour : à renseigner', icon('edit', 14));
};
function WorkoutView(p) {
  const w = db.activeWorkout;
  return [
    h('div', { class: 'wk-head' },
      h('p', { class: 'eyebrow lime-t' }, h('span', { class: 'live-dot' }), 'En cours · ', h('span', { dataset: { since: String(w.start) } }, fmtDur((Date.now() - w.start) / 1000))),
      h('input', { class: 'title-input', value: w.name, maxLength: 60, 'aria-label': 'Nom de la séance', oninput: (e) => { w.name = e.target.value; save(); } }),
      FormChip(w, () => openReadiness(w))),
    L.isTired(w.readiness?.level) ? h('p', { class: 'tired-note' }, icon('info', 16),
      'Jour de fatigue : vise de maintenir tes charges, sans forcer. Si tu fais moins bien, ce ne sera pas compté comme une régression.') : null,
    w.items.length ? groupedCards(w, (it, i) => ExerciseCard(p, w, it, i)) : Empty('dumbbell', 'Ajoute ton premier exercice.'),
    Btn('Ajouter un exercice', () => openExercisePicker((exId) => { w.items.push({ exId, sets: planSets(p.id, exId) }); save(); render(); }), 'ghost wide dashed', 'plus'),
    h('div', { class: 'wk-foot' }, Btn('Abandonner', cancelWorkout, 'danger-ghost'), Btn('Terminer la séance', finishWorkout, 'primary lime', 'check')),
  ];
}
function ExerciseCard(p, w, it, idx) {
  const ex = L.getEx(db, it.exId);
  const sg = L.suggest(db, p.id, it.exId);
  const H = L.exHistory(db, p.id, it.exId);
  const best = H.length ? Math.max(...H.map((x) => x.e1rm)) : 0;
  const doneN = it.sets.filter((s) => s.done).length;
  return h('article', { class: 'card ex-card' + (doneN && doneN === it.sets.length ? ' complete' : '') },
    h('div', { class: 'ex-head' },
      h('div', {}, h('h3', {}, ex.name), h('p', { class: 'muted small' }, `${ex.muscle} · ${L.LOADS[ex.load]} · ${ex.repMin}–${ex.repMax} reps`)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Options de l’exercice', onclick: () => exerciseMenu(w, idx) }, icon('dots'))),
    (() => {
      const bp = bigPlanFor(p.id, it.exId);
      return SuggestionCompact(bp ? { kind: 'big', title: 'Plan du Big', target: planTarget(bp.sets), why: bp.note || 'Préparé par le Big à la fin de ta dernière séance.', algo: sg } : sg, it.exId);
    })(),
    h('div', { class: 'sets' },
      h('div', { class: 'set-row head' }, h('span', {}, '#'),
        h('span', {}, H[0] ? `Préc. ${H[0].date.slice(8)}/${H[0].date.slice(5, 7)}` : 'Précédent'),
        h('span', {}, L.loadShort(ex.load)), h('span', {}, 'Reps'), h('span', {})),
      it.sets.map((s, si) => SetRow(ex, it, s, si, best, H[0]?.sets[si]))),
    H[0] && L.isTired(H[0].form) ? h('p', { class: 'prev-note' }, icon('info', 13), ' Séance précédente faite fatigué') : null,
    h('div', { class: 'ex-actions' },
      Btn('Série', () => { const pr = it.sets.at(-1); it.sets.push({ kg: pr?.kg ?? null, reps: pr?.reps ?? null, rpe: null, done: false }); save(); render(); }, 'small ghost', 'plus'),
      !w.items[idx + 1] || w.items[idx + 1].group !== it.group || !it.group ? Btn('Superset', () => addSuperset(p, w, idx), 'small ghost', 'link') : null,
      it.sets.length > 1 ? Btn('Retirer', () => { it.sets.pop(); save(); render(); }, 'small ghost muted-btn') : null));
}
// Objectif en une ligne ; « pourquoi » se déplie au toucher (écran épuré).
function SuggestionCompact(sg, key) {
  const ic = { up: 'up', deload: 'down', new: 'flag', hold: 'shield', reps: 'plus', big: 'sparkles' }[sg.kind];
  const open = ui.openSugg?.has(key);
  return h('button', { class: 'sugg compact sugg-' + sg.kind + (open ? ' open' : ''), type: 'button', 'aria-expanded': String(!!open),
    onclick: () => { ui.openSugg = ui.openSugg || new Set(); open ? ui.openSugg.delete(key) : ui.openSugg.add(key); render(); } },
    h('span', { class: 'sugg-top' }, h('span', { class: 'sugg-chip' }, icon(ic, 14), sg.title), h('strong', {}, sg.target), icon(open ? 'up' : 'down', 15)),
    open ? h('span', { class: 'sugg-why' }, sg.why) : null,
    open && sg.algo ? h('span', { class: 'sugg-last' }, `Algorithme seul : ${sg.algo.title} · ${sg.algo.target}`) : null);
}
function Suggestion(sg, last) {
  const ic = { up: 'up', deload: 'down', new: 'flag', hold: 'shield', reps: 'plus', big: 'sparkles' }[sg.kind];
  return h('div', { class: 'sugg sugg-' + sg.kind },
    h('div', { class: 'sugg-top' }, h('span', { class: 'sugg-chip' }, icon(ic, 14), sg.title), h('strong', {}, sg.target)),
    h('p', {}, sg.why),
    sg.algo ? h('p', { class: 'sugg-last' }, `Algorithme seul : ${sg.algo.title} · ${sg.algo.target}`) : null,
    last ? h('p', { class: 'sugg-last' }, `Dernière fois (${fmtDate(last.date)}) : `, last.sets.map((s) => `${fmt(s.kg || 0, 2)}×${s.reps}`).join(' · ')) : null);
}
function SetRow(ex, it, s, si, best, prev) {
  const kg = numInput(s.kg, (e) => { s.kg = parseNum(e.target.value); save(); }, { class: 'num', placeholder: '0', 'aria-label': `Charge série ${si + 1}`, enterKeyHint: 'next' });
  const reps = h('input', { class: 'num', inputMode: 'numeric', value: s.reps ?? '', placeholder: '0', autocomplete: 'off', 'aria-label': `Répétitions série ${si + 1}`,
    oninput: (e) => { const n = parseNum(e.target.value); s.reps = n == null ? null : Math.max(0, Math.round(n)); save(); } });
  const f = FEEL.find((x) => x[0] === s.rpe);
  // Numéro de série = pastille du ressenti (couleur) ; on la touche pour le changer.
  const idx = h('button', { class: 'idx-btn' + (f ? ' f' + f[0] : ''), type: 'button', 'aria-label': `Série ${si + 1}, ressenti : ${f ? f[1] : 'non renseigné'}`, onclick: () => openFeel(s) }, String(si + 1));
  // Ce que tu as fait la dernière fois sur cette série ; un toucher recopie les valeurs.
  const prevBtn = prev ? h('button', { class: 'prev', type: 'button', 'aria-label': `Séance précédente : ${fmt(prev.kg || 0, 2)} kg × ${prev.reps}. Toucher pour recopier`,
    onclick: () => { s.kg = prev.kg || 0; s.reps = prev.reps; save(); render(); } }, `${fmt(prev.kg || 0, 2)} × ${prev.reps}`) : h('span', { class: 'prev none' }, '–');
  return h('div', { class: 'set-row' + (s.done ? ' done' : '') }, idx, prevBtn, kg, reps,
    h('button', { class: 'check' + (s.done ? ' on' : ''), type: 'button', 'aria-label': s.done ? 'Annuler la validation' : 'Valider la série',
      onclick: () => {
        if (!s.done) {
          if (!s.reps) return toast('Indique le nombre de reps');
          s.done = true;
          const w = db.activeWorkout, i = w ? w.items.indexOf(it) : -1, nx = w?.items[i + 1];
          if (it.group && nx && nx.group === it.group) {
            // Superset : pas de repos, on enchaîne directement avec l'exo suivant
            toast(`Enchaîne : ${L.getEx(db, nx.exId).name}`);
            setTimeout(() => document.querySelectorAll('.ex-card')[i + 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
          } else startRest(db.settings.rest);
          if (s.rpe == null && db.settings.askFeel) setTimeout(() => openFeel(s, true), 250);
          const e = L.e1rm(s.kg || 0, s.reps);
          if (best > 0 && (s.kg || 0) > 0 && e > best + 0.01) toast(`Record ! 1RM estimé ${fmt(e)} kg`, 'pr');
        } else s.done = false;
        save(); render();
      } }, icon('check', 20)));
}
// Ressenti après la série (RPE) : [valeur, libellé, abréviation, explication]
const FEEL = [
  [6, 'Facile', 'Facile', 'Encore 4 reps ou plus en réserve'],
  [7, 'Correct', 'OK', 'Encore 3 reps dans le réservoir'],
  [8, 'Dur', 'Dur', 'Encore 2 reps possibles'],
  [9, 'Très dur', 'T. dur', 'Une seule rep de plus, max'],
  [10, 'À fond', 'Max', 'Impossible d’en faire une de plus (échec)'],
];
const feelLabel = (v) => FEEL.find((x) => x[0] === v)?.[1];
function openFeel(set, auto = false) {
  const sh = openSheet('Comment tu te sens ?', () => [
    h('p', { class: 'muted small' }, 'Ton ressenti juste après la série. Il aide l’appli (et le Big) à savoir s’il faut monter la charge ou consolider.'),
    h('div', { class: 'feel-list' }, FEEL.map(([v, lab, , why]) => h('button', { class: 'feel-opt f' + v + (set.rpe === v ? ' on' : ''), type: 'button',
      onclick: () => { set.rpe = v; save(); closeSheet(sh); render(); } }, h('span', { class: 'feel-dot' }), h('span', { class: 'feel-txt' }, h('strong', {}, lab), h('small', {}, why))))),
    h('div', { class: 'row2' },
      set.rpe != null ? Btn('Effacer', () => { set.rpe = null; save(); closeSheet(sh); render(); }, 'ghost') : Btn(auto ? 'Passer' : 'Annuler', () => closeSheet(sh), 'ghost'),
      auto ? Btn('Ne plus demander', () => { db.settings.askFeel = false; save(); closeSheet(sh); toast('Réactivable dans les réglages'); }, 'ghost muted-btn') : null),
  ]);
}
function exerciseMenu(w, idx) {
  const it = w.items[idx];
  const sh = openSheet(L.getEx(db, it.exId).name, () => [h('div', { class: 'list' },
    idx < w.items.length - 1 && !(it.group && w.items[idx + 1].group === it.group) ? Row({ ic: 'link', tone: 'lime', title: 'Enchaîner avec l’exo suivant (superset)',
      onclick: () => { const g = it.group || w.items[idx + 1].group || Math.random().toString(36).slice(2, 8); it.group = g; w.items[idx + 1].group = g; cleanGroups(w); save(); closeSheet(sh); render(); } }) : null,
    it.group ? Row({ ic: 'x', title: 'Sortir du superset', onclick: () => { delete it.group; cleanGroups(w); save(); closeSheet(sh); render(); } }) : null,
    idx > 0 ? Row({ ic: 'up', title: 'Monter', onclick: () => { delete it.group; [w.items[idx - 1], w.items[idx]] = [w.items[idx], w.items[idx - 1]]; cleanGroups(w); save(); closeSheet(sh); render(); } }) : null,
    idx < w.items.length - 1 ? Row({ ic: 'down', title: 'Descendre', onclick: () => { delete it.group; [w.items[idx + 1], w.items[idx]] = [w.items[idx], w.items[idx + 1]]; cleanGroups(w); save(); closeSheet(sh); render(); } }) : null,
    Row({ ic: 'calendar', title: 'Historique & réglages de l’exercice', onclick: () => { closeSheet(sh); openExerciseDetail(it.exId); } }),
    Row({ ic: 'trash', tone: 'red', title: 'Retirer de la séance', onclick: () => { w.items.splice(idx, 1); cleanGroups(w); save(); closeSheet(sh); render(); } }))]);
}
// ---------- Supersets ----------
// Un groupe = des exos CONSÉCUTIFS qui partagent le même « group ». Un groupe d'un seul exo est dissous.
function cleanGroups(w) {
  w.items.forEach((it, i) => {
    if (!it.group) return;
    const prev = w.items[i - 1], next = w.items[i + 1];
    if (prev?.group !== it.group && next?.group !== it.group) delete it.group;
  });
}
function addSuperset(p, w, idx) {
  openExercisePicker((exId) => {
    const it = w.items[idx];
    const g = it.group || Math.random().toString(36).slice(2, 8);
    it.group = g;
    // on insère après le dernier exo du groupe
    let at = idx + 1;
    while (w.items[at] && w.items[at].group === g) at++;
    w.items.splice(at, 0, { exId, group: g, sets: planSets(p.id, exId, it.sets.length) });
    save(); render();
  });
}
const groupName = (n) => (n === 2 ? 'Superset' : n === 3 ? 'Triset' : 'Circuit');
// Regroupe visuellement les cartes d'un même superset.
function groupedCards(w, card) {
  const out = [];
  for (let i = 0; i < w.items.length;) {
    const g = w.items[i].group;
    let j = i + 1;
    while (g && w.items[j]?.group === g) j++;
    if (j - i > 1) {
      out.push(h('div', { class: 'superset' },
        h('div', { class: 'superset-head' }, icon('link', 15), h('strong', {}, `${groupName(j - i)} · ${j - i} exos`),
          h('span', { class: 'muted small' }, 'enchaîne sans repos, repos après le dernier')),
        w.items.slice(i, j).map((it, k) => card(it, i + k))));
    } else out.push(card(w.items[i], i));
    i = j;
  }
  return out;
}
async function cancelWorkout() {
  if (!(await confirmSheet('Abandonner cette séance ? Les séries saisies seront perdues.', 'Abandonner', true))) return;
  db.activeWorkout = null; rest = null; save(); render();
}
async function finishWorkout() {
  const w = db.activeWorkout;
  const items = w.items.map((it) => ({ exId: it.exId, sets: it.sets.filter((s) => s.done && s.reps > 0), ...(it.group ? { group: it.group } : {}) })).filter((it) => it.sets.length);
  if (!items.length) {
    if (await confirmSheet('Aucune série validée (bouton ✓). Abandonner la séance ?', 'Abandonner', true)) { db.activeWorkout = null; save(); render(); }
    return;
  }
  const prs = [];
  for (const it of items) {
    const prev = L.bestE1rm(db, w.pid, it.exId);
    const now = Math.max(...it.sets.map((s) => L.e1rm(s.kg || 0, s.reps)));
    if (prev > 0 && now > prev + 0.01) prs.push({ name: L.getEx(db, it.exId).name, now, d: now - prev });
  }
  const done = { ...w, items, end: Date.now() };
  cleanGroups(done);
  db.workouts.push(done);
  db.activeWorkout = null; rest = null;
  save(); render();
  const sets = items.reduce((a, it) => a + it.sets.length, 0);
  scheduleSync(2000);
  if (bigReady()) runDebrief(done);
  summarySheet = openSheet('Séance terminée 🔥', () => [
    h('div', { class: 'grid3' },
      Stat({ label: 'Durée', value: fmtDur((done.end - done.start) / 1000), tone: 'lime' }),
      Stat({ label: 'Volume', value: fmt(workoutVolume(done) / 1000, 2), unit: 't', tone: 'lime' }),
      Stat({ label: 'Séries', value: String(sets), tone: 'lime' })),
    prs.length ? Section('Nouveaux records', null, h('div', { class: 'list' }, prs.map((r) =>
      h('div', { class: 'pr-row' }, icon('trophy', 18), h('span', {}, r.name), h('strong', {}, `${fmt(r.now)} kg`), h('small', {}, `${fmtSigned(r.d)} kg`))))) :
      h('p', { class: 'muted center' }, 'Régularité = progression. La prochaine séance tiendra compte de celle-ci.'),
    bigReady() ? DebriefCard(done, true) : null,
    Btn('Fermer', () => closeSheet(), 'primary wide lime'),
  ], { onClose: () => { summarySheet = null; } });
}
// ---------- Bilan du Big ----------
let summarySheet = null;
const debriefState = {}; // wid -> { status: 'loading' | 'error', err }
function refreshDebrief() { summarySheet?.refresh(); if (ui.tab === 'home' || (ui.tab === 'muscu' && !db.activeWorkout)) render(); }
function LastDebrief() {
  const lastW = mine(db.workouts).sort(byDateDesc)[0];
  return lastW && (bigReady() || db.debriefs.some((d) => d.wid === lastW.id)) ? DebriefCard(lastW) : null;
}
async function runDebrief(w) {
  if (!bigReady() || debriefState[w.id]?.status === 'loading') return;
  debriefState[w.id] = { status: 'loading' };
  refreshDebrief();
  try {
    const a = await C.ask({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: db.settings.aiModel,
      ctx: C.buildContext(db, w.pid), q: C.debriefQuestion(db, w), signal: AbortSignal.timeout?.(90000) });
    const { md, plans } = C.parseDebrief(a, db, w);
    db.debriefs = [{ pid: w.pid, wid: w.id, date: todayISO(), a: md.slice(0, 20000) }, ...db.debriefs.filter((d) => d.wid !== w.id)].slice(0, 30);
    for (const pl of plans) {
      db.bigPlans = db.bigPlans.filter((b) => !(b.pid === w.pid && b.exId === pl.exId));
      db.bigPlans.push({ pid: w.pid, exId: pl.exId, wid: w.id, date: todayISO(), sets: pl.sets, note: pl.note });
    }
    delete debriefState[w.id];
    save(); scheduleSync(2000);
  } catch (e) {
    debriefState[w.id] = { status: 'error', err: e.name === 'TimeoutError' ? 'Le Big met trop de temps.' : e.message || 'Erreur réseau' };
  }
  refreshDebrief();
}
function DebriefCard(w, full = false) {
  const d = db.debriefs.find((x) => x.wid === w.id);
  const st = debriefState[w.id];
  const plans = w.items.map((it) => ({ it, bp: db.bigPlans.find((b) => b.wid === w.id && b.exId === it.exId && b.pid === w.pid) })).filter((x) => x.bp);
  const md = d ? C.renderMarkdown(d.a) : null;
  if (md && !full) md.classList.add('clamp');
  return h('div', { class: 'card big-card' },
    h('div', { class: 'big-card-head' }, h('span', { class: 'big-badge sm' }, 'BIG'),
      h('div', {}, h('strong', {}, 'Bilan · ' + (w.name || 'Séance')), h('p', { class: 'muted small' }, relDay(w.date) + (plans.length ? ' · prochaine séance prête' : '')))),
    st?.status === 'loading' ? h('p', { class: 'big-loading' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')), 'Le Big analyse ta séance…') : null,
    st?.status === 'error' ? [h('p', { class: 'warn' }, icon('info', 16), ' ', st.err), Btn('Réessayer', () => runDebrief(w), 'ghost wide', 'sparkles')] : null,
    md,
    md && !full ? h('button', { class: 'link small', type: 'button', onclick: () => openSheet('Bilan du Big', () => [DebriefCard(w, true)], { full: true }) }, 'Lire tout le bilan') : null,
    !d && !st ? (bigReady() ? Btn('Demander le bilan au Big', () => runDebrief(w), 'ghost wide', 'sparkles') : h('p', { class: 'hint' }, 'Connecte le Big pour recevoir un bilan après chaque séance.')) : null,
    plans.length ? h('div', { class: 'next-plan' }, h('p', { class: 'label' }, icon('flag', 13), ' Prochaine séance'),
      plans.map(({ it, bp }) => h('div', { class: 'np-row' }, h('span', {}, L.getEx(db, it.exId).name), h('strong', {}, planTarget(bp.sets))))) : null,
    plans.length && !full && !db.activeWorkout ? Btn('Lancer la prochaine séance', () => createWorkout(w), 'primary violet wide', 'play') : null);
}
function openWorkoutDetail(w) {
  const sh = openSheet(w.name || 'Séance', () => [
    h('p', { class: 'muted' }, `${fmtDateLong(w.date)}${w.end ? ' · ' + fmtDur((w.end - w.start) / 1000) : ''} · ${fmt(workoutVolume(w) / 1000, 2)} t soulevées`),
    FormChip(w, () => openReadiness(w, () => sh.refresh())),
    w.items.map((it) => {
      const ex = L.getEx(db, it.exId);
      return h('div', { class: 'card tight' }, h('h3', {}, ex.name),
        h('p', { class: 'sets-inline' }, it.sets.filter((s) => s.done).map((s) => h('span', { class: 'pill' }, `${fmt(s.kg || 0, 2)} kg × ${s.reps}${s.rpe ? ` · ${feelLabel(s.rpe)}` : ''}`))));
    }),
    h('div', { class: 'row2 mt' },
      Btn('Supprimer', async () => { if (await confirmSheet('Supprimer définitivement cette séance ?', 'Supprimer', true)) { db.workouts = db.workouts.filter((x) => x.id !== w.id); save(); closeSheet(sh); render(); } }, 'danger-ghost', 'trash'),
      (db.activeWorkout ? null : Btn('Refaire', () => createWorkout(w), 'primary lime', 'play'))),
  ]);
}
function ExerciseList(p) {
  const used = new Set(mine(db.workouts).flatMap((w) => w.items.map((i) => i.exId)));
  const all = L.allExercises(db);
  return [
    Btn('Créer un exercice', () => openCustomExercise(), 'ghost wide dashed', 'plus'),
    L.MUSCLES.map((m) => {
      const list = all.filter((e) => e.muscle === m);
      if (!list.length) return null;
      return h('div', { class: 'group' }, h('p', { class: 'label' }, m), h('div', { class: 'list' }, list.map((e) => {
        const H = used.has(e.id) ? L.exHistory(db, p.id, e.id) : [];
        return Row({ ic: 'dumbbell', tone: H.length ? 'lime' : '', title: e.name, sub: H.length ? `Dernier top set : ${fmt(H[0].top, 2)} kg · 1RM ≈ ${fmt(H[0].e1rm)} kg` : `${L.EQUIP[e.equip]} · ${e.repMin}–${e.repMax} reps`,
          onclick: () => openExerciseDetail(e.id) });
      })));
    }),
  ];
}
function Records(p) {
  const ids = [...new Set(mine(db.workouts).flatMap((w) => w.items.map((i) => i.exId)))];
  const rows = ids.map((id) => {
    const H = L.exHistory(db, p.id, id);
    if (!H.length) return null;
    const b = H.reduce((a, x) => (x.e1rm > a.e1rm ? x : a));
    const heavy = H.reduce((a, x) => (x.top > a.top ? x : a));
    return { id, name: L.getEx(db, id).name, b, heavy };
  }).filter(Boolean).sort((a, b) => b.b.e1rm - a.b.e1rm);
  if (!rows.length) return Empty('trophy', 'Tes records s’afficheront après ta première séance.');
  return h('div', { class: 'list' }, rows.map((r) => Row({ ic: 'trophy', tone: 'yellow', title: r.name,
    sub: `Plus lourd : ${fmt(r.heavy.top, 2)} kg (${fmtDate(r.heavy.date)})`, right: h('span', { class: 'big-num' }, fmt(r.b.e1rm), h('small', {}, ' kg')), onclick: () => openExerciseDetail(r.id) })));
}
function openExercisePicker(onPick) {
  let q = '', m = 'Tous';
  const listEl = h('div', { class: 'list' });
  const fill = () => {
    const nq = norm(q);
    const all = L.allExercises(db).filter((e) => (m === 'Tous' || e.muscle === m) && norm(e.name).includes(nq));
    listEl.replaceChildren(...(all.length ? all.map((e) => Row({ ic: 'dumbbell', title: e.name, sub: `${e.muscle} · ${L.EQUIP[e.equip]}`, onclick: () => { closeSheet(sh); onPick(e.id); } }))
      : [Empty('dumbbell', 'Aucun exercice trouvé.', Btn('Créer « ' + q.slice(0, 30) + ' »', () => { closeSheet(sh); openCustomExercise(q, onPick); }, 'ghost small'))]));
  };
  let chips;
  const mkChips = () => Chips([['Tous', 'Tous'], ...L.MUSCLES.map((x) => [x, x])], m, (v) => { m = v; const n = mkChips(); chips.replaceWith(n); chips = n; fill(); }, 'scroll');
  chips = mkChips();
  const sh = openSheet('Ajouter un exercice', () => [
    h('input', { class: 'input search', type: 'search', placeholder: 'Rechercher…', value: q, oninput: (e) => { q = e.target.value; fill(); }, autocomplete: 'off' }),
    chips, listEl, Btn('Créer un exercice personnalisé', () => { closeSheet(sh); openCustomExercise('', onPick); }, 'ghost wide dashed', 'plus'),
  ], { full: true });
  fill();
}
function openCustomExercise(name = '', onCreated) {
  const e = { name, muscle: 'Pectoraux', equip: 'machine', repMin: 8, repMax: 12, inc: 2.5, load: null };
  const sh = openSheet('Nouvel exercice', () => [
    Field('Nom', h('input', { class: 'input', value: e.name, maxLength: 60, oninput: (ev) => { e.name = ev.target.value; } })),
    h('div', { class: 'row2' },
      Field('Muscle', h('select', { class: 'input', onchange: (ev) => { e.muscle = ev.target.value; } }, L.MUSCLES.map((m) => h('option', { value: m, selected: m === e.muscle }, m)))),
      Field('Matériel', h('select', { class: 'input', onchange: (ev) => { e.equip = ev.target.value; } }, Object.entries(L.EQUIP).map(([k, v]) => h('option', { value: k, selected: k === e.equip }, v))))),
    ProgFields(e),
    Btn('Créer', () => {
      const n = e.name.trim();
      if (!n) return toast('Donne un nom à l’exercice');
      const ex = { id: 'c-' + uid(), name: n.slice(0, 60), muscle: e.muscle, equip: e.equip, custom: true, ...cleanProg({ ...e, load: e.load || L.defaultLoad(e.equip) }) };
      db.customEx.push(ex); save(); closeSheet(sh);
      onCreated ? onCreated(ex.id) : render();
      toast('Exercice créé');
    }, 'primary wide lime'),
  ]);
}
const cleanProg = (e) => {
  const repMin = Math.min(50, Math.max(1, Math.round(e.repMin) || 8));
  const r = { repMin, repMax: Math.max(repMin, Math.min(100, Math.round(e.repMax) || 12)), inc: Math.min(50, Math.max(0, e.inc ?? 2.5)) };
  if (L.LOADS[e.load]) r.load = e.load;
  return r;
};
function ProgFields(e) {
  return [Field('Charge saisie', h('select', { class: 'input', onchange: (ev) => { e.load = ev.target.value; } },
    Object.entries(L.LOADS).map(([k, v]) => h('option', { value: k, selected: k === (e.load || L.defaultLoad(e.equip)) }, v))),
  'Ex. presse unilatérale : « Par bras ». Le Big et les calculs en tiennent compte.'),
  h('div', { class: 'row3' },
    Field('Reps min', numInput(e.repMin, (ev) => { e.repMin = parseNum(ev.target.value); })),
    Field('Reps max', numInput(e.repMax, (ev) => { e.repMax = parseNum(ev.target.value); })),
    Field('Incrément kg', numInput(e.inc, (ev) => { e.inc = parseNum(ev.target.value); }))),
  h('p', { class: 'hint' }, 'Double progression : tu ajoutes des reps jusqu’à « reps max » sur toutes les séries, puis la charge augmente de l’incrément.')];
}
function openExerciseDetail(exId) {
  const p = me();
  const ex = L.getEx(db, exId);
  const H = L.exHistory(db, p.id, exId);
  const e = { repMin: ex.repMin, repMax: ex.repMax, inc: ex.inc, load: ex.load, equip: ex.equip };
  const sg = L.suggest(db, p.id, exId);
  const sh = openSheet(ex.name, () => [
    Suggestion(sg, H[0]),
    H.length >= 2 ? h('div', { class: 'card tight' }, h('p', { class: 'label' }, ex.equip === 'pdc' ? 'Répétitions totales' : '1RM estimé (kg)'),
      lineChart({ series: [{ points: H.map((x) => ({ date: x.date, v: ex.equip === 'pdc' ? x.reps : x.e1rm })), color: '#c8f031', area: true, dots: true }] })) : null,
    H.length ? Section('Historique', null, h('div', { class: 'list compact' }, H.slice(0, 20).map((x) =>
      h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(x.date)), h('span', {}, x.sets.map((s) => `${fmt(s.kg || 0, 2)}×${s.reps}`).join(' · ')),
        L.isTired(x.form) ? h('span', { class: 'tag yellow' }, 'fatigué') : null)))) : null,
    Section('Réglages de progression', null, ProgFields(e),
      Btn('Enregistrer', () => {
        const pr = cleanProg(e);
        if (ex.custom) Object.assign(db.customEx.find((c) => c.id === exId), pr); else db.exPrefs[exId] = pr;
        save(); closeSheet(sh); render(); toast('Réglages enregistrés');
      }, 'primary wide lime')),
    ex.custom ? Btn('Supprimer cet exercice', async () => {
      if (!(await confirmSheet('Supprimer cet exercice ? L’historique des séances est conservé.', 'Supprimer', true))) return;
      db.customEx = db.customEx.filter((c) => c.id !== exId); save(); closeSheet(sh); render();
    }, 'danger-ghost wide', 'trash') : null,
  ], { full: true });
}

// =============================================================== Sprint
function Sprint(p) {
  const all = mine(db.sprints);
  const today = todayISO();
  const planned = all.filter((s) => s.status === 'planned').sort(byDate);
  const done = all.filter((s) => s.status === 'done').sort(byDateDesc);
  const pbs = L.sprintPBs(db, p.id);
  const keys = Object.keys(pbs).sort((a, b) => pbs[a].dist - pbs[b].dist || (pbs[a].lance ? 1 : -1));
  if (!ui.pbKey || !pbs[ui.pbKey]) ui.pbKey = keys[0] || null;
  return [
    PageHead('Sprint', 'Planifie tes séances, vise tes chronos.'),
    Btn('Planifier une séance', () => openSprintEditor(), 'primary wide orange', 'plus'),
    Section('À venir', null, planned.length ? h('div', { class: 'list' }, planned.map((s) => SprintRow(s, s.date < today))) :
      Empty('calendar', 'Aucune séance prévue. Planifie la prochaine pour avoir tes objectifs de chrono.')),
    Section('Records', null, keys.length ? [
      h('div', { class: 'pb-grid' }, keys.map((k) => h('button', { class: 'pb' + (k === ui.pbKey ? ' on' : ''), type: 'button', onclick: () => { ui.pbKey = k; render(); } },
        h('span', { class: 'pb-d' }, L.pbLabel(pbs[k])), h('strong', {}, fmt(pbs[k].t, 2), h('small', {}, ' s')), h('span', { class: 'pb-v' }, `${fmt((pbs[k].dist / pbs[k].t) * 3.6)} km/h`)))),
      ui.pbKey ? h('div', { class: 'card tight' }, h('p', { class: 'label' }, `Meilleur chrono par séance — ${L.pbLabel(pbs[ui.pbKey])}`),
        lineChart({ series: [{ points: pbSeries(p.id, ui.pbKey), color: '#ff6a3d', area: true, dots: true }], yFmt: (v) => fmt(v, 2), lowerIsBetter: true })) : null,
    ] : Empty('trophy', 'Fais une séance « Test chrono » pour établir tes références : tous tes objectifs en découleront.')),
    done.length ? Section('Historique', null, h('div', { class: 'list' }, done.map((s) => SprintRow(s)))) : null,
  ];
}
function pbSeries(pid, key) {
  return mine(db.sprints).filter((s) => s.status === 'done').map((s) => {
    const t = s.blocks.filter((b) => L.pbKey(b) === key).flatMap((b) => b.times || []).filter(Boolean);
    return t.length ? { date: s.date, v: Math.min(...t) } : null;
  }).filter(Boolean);
}
function SprintRow(s, late) {
  return Row({ ic: 'bolt', tone: s.status === 'done' ? 'orange' : 'orange-soft', title: s.title || L.SPRINT_TYPES[s.type].label,
    sub: `${relDay(s.date)}${late ? ' (passée)' : ''} · ${L.blocksSummary(s)}`, right: `${L.sprintVolume(s)} m`, onclick: () => openSprintSession(s) });
}
function openSprintEditor(src) {
  const p = me();
  const s = src ? structuredClone(src) : { id: uid(), pid: p.id, date: todayISO(), type: 'vmax', title: '', status: 'planned', warmup: L.WARMUP, notes: '', rpe: null, blocks: L.templateBlocks('vmax') };
  openSheet(src ? 'Modifier la séance' : 'Planifier une séance', (sh) => {
    const pbs = L.sprintPBs(db, p.id, s.id);
    return [
      h('div', { class: 'row2' },
        Field('Date', h('input', { class: 'input', type: 'date', value: s.date, onchange: (e) => { if (e.target.value) s.date = e.target.value; } })),
        Field('Titre (optionnel)', h('input', { class: 'input', value: s.title, maxLength: 60, placeholder: L.SPRINT_TYPES[s.type].label, oninput: (e) => { s.title = e.target.value; } }))),
      h('p', { class: 'label' }, 'Type de séance'),
      Chips(Object.entries(L.SPRINT_TYPES).map(([k, t]) => [k, t.label]), s.type, (v) => { s.type = v; s.blocks = L.templateBlocks(v); sh.refresh(); }, 'wrap orange'),
      h('p', { class: 'hint' }, L.SPRINT_TYPES[s.type].desc),
      s.blocks.map((b, i) => BlockEditor(s, b, i, pbs, sh)),
      Btn('Ajouter un bloc', () => { const l = s.blocks.at(-1); s.blocks.push({ dist: l?.dist || 60, reps: l?.reps || 3, int: l?.int || 90, start: l?.start || 'debout', rest: null, times: [] }); sh.refresh(); }, 'ghost wide dashed', 'plus'),
      h('div', { class: 'vol' }, h('span', {}, 'Volume total'), h('strong', {}, `${L.sprintVolume(s)} m`)),
      Field('Échauffement', h('textarea', { class: 'input', rows: 4, maxLength: 1500, value: s.warmup, oninput: (e) => { s.warmup = e.target.value; } })),
      Field('Notes', h('textarea', { class: 'input', rows: 2, maxLength: 1500, value: s.notes, placeholder: 'Piste, météo, pointes…', oninput: (e) => { s.notes = e.target.value; } })),
      Btn('Enregistrer', () => {
        if (!s.blocks.length) return toast('Ajoute au moins un bloc');
        s.blocks.forEach((b) => { b.times = (b.times || []).slice(0, b.reps); });
        const i = db.sprints.findIndex((x) => x.id === s.id);
        i >= 0 ? (db.sprints[i] = s) : db.sprints.push(s);
        save(); closeAllSheets(); render(); toast(src ? 'Séance modifiée' : 'Séance planifiée');
      }, 'primary wide orange', 'check'),
    ];
  }, { full: true });
}
function BlockEditor(s, b, i, pbs, sh) {
  const ref = L.refTime(pbs, b);
  const auto = L.restFor(b.dist, b.int);
  const upd = (fn) => (e) => { fn(e.target.value); sh.refresh(); };
  return h('div', { class: 'block' },
    h('div', { class: 'block-head' }, h('span', { class: 'block-n' }, `Bloc ${i + 1}`),
      s.blocks.length > 1 ? h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer le bloc', onclick: () => { s.blocks.splice(i, 1); sh.refresh(); } }, icon('trash', 17)) : null),
    h('div', { class: 'block-grid' },
      Field('Distance (m)', h('input', { class: 'input', inputMode: 'numeric', value: b.dist, onchange: upd((v) => { const n = Math.round(parseNum(v)); if (n >= 5 && n <= 2000) b.dist = n; }) })),
      Field('Répétitions', h('div', { class: 'stepper' },
        h('button', { type: 'button', 'aria-label': 'Moins', onclick: () => { b.reps = Math.max(1, b.reps - 1); sh.refresh(); } }, '−'),
        h('span', {}, String(b.reps)),
        h('button', { type: 'button', 'aria-label': 'Plus', onclick: () => { b.reps = Math.min(30, b.reps + 1); sh.refresh(); } }, '+'))),
      Field('Intensité', h('select', { class: 'input', onchange: upd((v) => { b.int = Number(v); }) },
        [70, 75, 80, 85, 90, 92, 95, 97, 100].map((v) => h('option', { value: String(v), selected: b.int === v }, v === 100 ? '100 % (max)' : `${v} %`)))),
      Field('Départ', h('select', { class: 'input', onchange: upd((v) => { b.start = v; }) },
        Object.entries(L.STARTS).map(([k, v]) => h('option', { value: k, selected: b.start === k }, v))))),
    h('div', { class: 'block-info' },
      h('div', { class: 'target' }, icon('flag', 16), ref
        ? h('span', {}, 'Objectif : ', h('strong', {}, `${fmt(L.targetTime(ref, b.int), 2)} s`), h('small', {}, ref.est ? ` (estimé depuis ton record sur ${ref.from} m)` : ` (record ${fmt(ref.t, 2)} s)`))
        : h('span', { class: 'muted' }, 'Pas encore de référence : fais un « Test chrono ».')),
      h('label', { class: 'rest-field' }, icon('timer', 16), 'Récup', h('input', { class: 'input xs', inputMode: 'decimal', value: b.rest != null ? fmt(b.rest / 60, 2) : '', placeholder: fmt(auto / 60, 2),
        onchange: upd((v) => { const n = parseNum(v); b.rest = n == null ? null : Math.round(Math.min(30, Math.max(0, n)) * 60); }) }), 'min',
      b.rest == null ? h('small', { class: 'muted' }, '(conseillé)') : null)));
}
function openSprintSession(s) {
  const p = me();
  const sh = openSheet(s.title || L.SPRINT_TYPES[s.type].label, () => {
    const pbs = L.sprintPBs(db, p.id, s.id);
    return [
      h('div', { class: 'sess-meta' }, h('span', { class: 'tag orange' }, L.SPRINT_TYPES[s.type].label), h('span', {}, fmtDateLong(s.date)),
        h('span', { class: 'tag ' + (s.status === 'done' ? 'green' : '') }, s.status === 'done' ? 'Faite' : 'Prévue')),
      FormChip(s, () => openReadiness(s, () => sh.refresh())),
      s.warmup ? h('details', { class: 'card tight' }, h('summary', {}, 'Échauffement'), h('p', { class: 'pre' }, s.warmup)) : null,
      s.blocks.map((b, bi) => {
        const ref = L.refTime(pbs, b);
        const tgt = ref ? L.targetTime(ref, b.int) : null;
        b.times = b.times || [];
        return h('div', { class: 'card tight block-log' },
          h('div', { class: 'block-log-head' }, h('h3', {}, `${b.reps} × ${b.dist} m`),
            h('span', { class: 'muted small' }, `${b.int} % · ${L.STARTS[b.start]} · récup ${fmtRest(L.blockRest(b))}`)),
          tgt ? h('p', { class: 'target' }, icon('flag', 15), 'Objectif ', h('strong', {}, `${fmt(tgt, 2)} s`), h('small', { class: 'muted' }, ` · ${fmt((b.dist / tgt) * 3.6)} km/h`)) : null,
          Array.from({ length: b.reps }, (_, r) => {
            const delta = h('span', { class: 'delta' });
            const spd = h('span', { class: 'spd muted' });
            const paint = () => {
              const t = b.times[r];
              delta.textContent = t && tgt ? `${fmtSigned(t - tgt, 2)} s` : '';
              delta.className = 'delta ' + (t && tgt ? (t <= tgt ? 'good' : t <= tgt * 1.03 ? 'ok' : 'bad') : '');
              spd.textContent = t ? `${fmt((b.dist / t) * 3.6)} km/h` : '';
            };
            paint();
            return h('div', { class: 'rep-row' }, h('span', { class: 'idx' }, String(r + 1)),
              h('input', { class: 'num', inputMode: 'decimal', placeholder: tgt ? fmt(tgt, 2) : 's', value: b.times[r] != null ? fmt(b.times[r], 2) : '', 'aria-label': `Chrono rep ${r + 1}`,
                oninput: (e) => { const n = parseNum(e.target.value); b.times[r] = n != null && n >= 0.5 && n <= 900 ? n : null; paint(); save(); } }),
              h('span', { class: 'unit' }, 's'), delta, spd);
          }),
          Btn(`Lancer la récup (${fmtRest(L.blockRest(b))})`, () => startRest(L.blockRest(b)), 'small ghost', 'timer'));
      }),
      h('div', { class: 'row2' },
        Field('Ressenti global (1 = facile, 10 = à fond)', h('select', { class: 'input', onchange: (e) => { s.rpe = e.target.value ? Number(e.target.value) : null; save(); } },
          h('option', { value: '' }, '–'), Array.from({ length: 10 }, (_, i) => h('option', { value: String(i + 1), selected: s.rpe === i + 1 }, String(i + 1))))),
        h('div', { class: 'vol' }, h('span', {}, 'Volume'), h('strong', {}, `${L.sprintVolume(s)} m`))),
      Field('Notes', h('textarea', { class: 'input', rows: 2, maxLength: 1500, value: s.notes, oninput: (e) => { s.notes = e.target.value; save(); } })),
      s.status === 'planned' ? Btn('Valider la séance', () => {
        if (!s.blocks.some((b) => (b.times || []).some(Boolean))) return toast('Saisis au moins un chrono');
        const before = L.sprintPBs(db, p.id, s.id);
        s.status = 'done';
        if (s.date > todayISO()) s.date = todayISO();
        const after = L.sprintPBs(db, p.id);
        const news = Object.keys(after).filter((k) => !before[k] || after[k].t < before[k].t);
        save(); closeSheet(sh); render();
        toast(news.length ? `Nouveau record : ${news.map((k) => `${L.pbLabel(after[k])} en ${fmt(after[k].t, 2)} s`).join(', ')}` : 'Séance validée 💥', news.length ? 'pr' : '');
      }, 'primary wide orange', 'check') : null,
      h('div', { class: 'row3 mt' },
        Btn('Modifier', () => { closeSheet(sh); openSprintEditor(s); }, 'ghost small', 'edit'),
        Btn('Dupliquer', () => { closeSheet(sh); openSprintEditor({ ...structuredClone(s), id: uid(), status: 'planned', date: addDays(todayISO(), 1), rpe: null, blocks: s.blocks.map((b) => ({ ...b, times: [] })) }); }, 'ghost small', 'copy'),
        Btn('Supprimer', async () => { if (await confirmSheet('Supprimer cette séance de sprint ?', 'Supprimer', true)) { db.sprints = db.sprints.filter((x) => x.id !== s.id); save(); closeSheet(sh); render(); } }, 'danger-ghost small', 'trash')),
    ];
  }, { full: true, onClose: () => render() });
}

// =============================================================== Corps
function Corps(p) {
  const ws = mine(db.weights).sort(byDate);
  const last = ws.at(-1);
  const ms = mine(db.measures).sort(byDate);
  const waist = [...ms].reverse().find((m) => m.waist != null);
  const a = L.age(p.birth);
  const b = last && p.height ? L.bmi(last.kg, p.height) : null;
  const cat = b ? L.bmiCat(b) : null;
  const rng = p.height ? L.healthyRange(p.height) : null;
  const bm = last && p.height && a ? L.bmr(p.sex, last.kg, p.height, a) : null;
  const whtr = waist && p.height ? waist.waist / p.height : null;
  const pos = b ? Math.min(100, Math.max(0, ((b - 15) / 20) * 100)) : 0;
  return [
    h('div', { class: 'profile-card', style: { '--c': p.color } },
      h('div', { class: 'pc-avatar' }, p.name.charAt(0).toUpperCase()),
      h('div', { class: 'pc-main' }, h('h1', {}, p.name), h('p', { class: 'muted' }, [a ? `${a} ans` : null, p.height ? `${p.height} cm` : null, last ? `${fmt(last.kg)} kg` : null].filter(Boolean).join(' · ') || 'Complète ton profil')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Modifier le profil', onclick: () => openProfileForm(p) }, icon('edit'))),
    h('div', { class: 'card bmi-card' },
      h('div', { class: 'bmi-top' }, h('div', {}, h('p', { class: 'label' }, 'IMC'), h('p', { class: 'bmi-val' }, b ? fmt(b) : '–')),
        cat ? h('span', { class: 'tag ' + cat.tone }, cat.label) : null),
      h('div', { class: 'bmi-scale' }, h('span', { class: 'z blue', style: { width: '17.5%' } }), h('span', { class: 'z green', style: { width: '32.5%' } }),
        h('span', { class: 'z yellow', style: { width: '25%' } }), h('span', { class: 'z red', style: { width: '25%' } }),
        b ? h('span', { class: 'bmi-marker', style: { left: pos + '%' } }) : null),
      h('div', { class: 'bmi-legend' }, ['15', '18,5', '25', '30', '35'].map((t) => h('span', {}, t))),
      h('p', { class: 'hint' }, 'L’IMC ne distingue pas muscle et graisse : en muscu, suis surtout ton tour de taille et le ratio taille/hauteur.')),
    h('div', { class: 'grid2' },
      Stat({ label: 'Poids de forme', value: rng ? `${fmt(rng[0], 0)}–${fmt(rng[1], 0)}` : '–', unit: 'kg', sub: 'IMC 18,5 – 25', tone: 'blue' }),
      Stat({ label: 'WHtR (taille/hauteur)', value: whtr ? fmt(whtr, 2) : '–', sub: whtr ? (whtr < 0.5 ? 'Bon (< 0,5)' : 'À surveiller (≥ 0,5)') : 'Mesure ton tour de taille', tone: whtr && whtr >= 0.5 ? 'yellow' : 'blue' }),
      Stat({ label: 'Métabolisme de base', value: bm ? fmt(bm, 0) : '–', unit: 'kcal', sub: 'Mifflin-St Jeor', tone: 'blue' }),
      Stat({ label: 'Dépense estimée', value: bm ? fmt(bm * p.activity, 0) : '–', unit: 'kcal/j', sub: 'Selon ton activité', tone: 'blue' })),
    Seg([['poids', 'Poids'], ['mens', 'Mensurations'], ['rappels', 'Rappels']], ui.corpsSub, (v) => { ui.corpsSub = v; render(); }),
    ui.corpsSub === 'poids' ? WeightPanel(ws) : ui.corpsSub === 'mens' ? MeasurePanel(ms, p) : ReminderPanel(p),
  ];
}
function WeightPanel(ws) {
  const f = { date: todayISO(), kg: null };
  const today = todayISO();
  const inRange = ws.filter((w) => !ui.wRange || daysBetween(w.date, today) <= ui.wRange);
  const pts = inRange.map((w) => ({ date: w.date, v: w.kg }));
  const sl = L.slopePerWeek(pts);
  return [
    h('div', { class: 'card add-row' },
      numInput('', (e) => { f.kg = parseNum(e.target.value); }, { placeholder: 'Poids (kg)', 'aria-label': 'Poids en kg' }),
      h('input', { class: 'input', type: 'date', value: f.date, 'aria-label': 'Date', onchange: (e) => { f.date = e.target.value || today; } }),
      h('button', { class: 'btn primary blue', type: 'button', onclick: () => { if (addWeight(f.date, f.kg)) render(); } }, icon('plus', 18), 'Ajouter')),
    h('div', { class: 'card tight' },
      h('div', { class: 'chart-head' }, h('p', { class: 'label' }, 'Évolution'),
        Chips([[30, '30 j'], [90, '90 j'], [365, '1 an'], [0, 'Tout']], ui.wRange, (v) => { ui.wRange = v; render(); }, 'mini')),
      lineChart({ series: [{ points: pts, color: '#4cc9f0', thin: true, dots: true }, { points: L.movingAvg(pts), color: '#4cc9f0', area: true }] }),
      sl != null ? h('p', { class: 'hint' }, `Tendance : ${fmtSigned(sl, 2)} kg/semaine (moyenne lissée sur 7 jours en trait plein).`) : null),
    ws.length ? Section('Pesées', null, h('div', { class: 'list compact' }, [...ws].reverse().slice(0, 30).map((w, i, arr) => {
      const prev = arr[i + 1];
      return h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(w.date)), h('strong', {}, `${fmt(w.kg)} kg`),
        h('span', { class: 'delta ' + (prev ? (w.kg > prev.kg ? 'up' : 'down') : '') }, prev ? fmtSigned(w.kg - prev.kg) : ''),
        h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer la pesée', onclick: () => { db.weights = db.weights.filter((x) => x.id !== w.id); save(); render(); } }, icon('trash', 16)));
    }))) : null,
  ];
}
function addWeight(date, kg) {
  if (kg == null || kg < 20 || kg > 400) { toast('Poids invalide'); return false; }
  const p = me();
  const ex = db.weights.find((w) => w.pid === p.id && w.date === date);
  if (ex) ex.kg = kg; else db.weights.push({ id: uid(), pid: p.id, date, kg });
  save(); toast('Pesée enregistrée');
  return true;
}
function openWeigh() {
  const f = { kg: null, waist: null, date: todayISO() };
  const last = mine(db.weights).sort(byDate).at(-1);
  const sh = openSheet('Pesée du jour', () => [
    h('div', { class: 'row2' },
      Field('Poids (kg)', numInput('', (e) => { f.kg = parseNum(e.target.value); }, { placeholder: last ? fmt(last.kg) : '70' })),
      Field('Tour de taille (cm)', numInput('', (e) => { f.waist = parseNum(e.target.value); }, { placeholder: 'optionnel' }))),
    Field('Date', h('input', { class: 'input', type: 'date', value: f.date, onchange: (e) => { f.date = e.target.value || todayISO(); } })),
    h('p', { class: 'hint' }, 'Astuce : pèse-toi le matin, à jeun, après être allé aux toilettes. Mesure le tour de taille au niveau du nombril, sans rentrer le ventre.'),
    Btn('Enregistrer', () => {
      if (f.kg == null && f.waist == null) return toast('Renseigne au moins une valeur');
      if (f.kg != null && !addWeight(f.date, f.kg)) return;
      if (f.waist != null) { if (f.waist < 40 || f.waist > 250) return toast('Tour de taille invalide'); addMeasure(f.date, { waist: f.waist }); }
      closeSheet(sh); render();
    }, 'primary wide blue', 'check'),
  ]);
}
function addMeasure(date, vals) {
  const p = me();
  let m = db.measures.find((x) => x.pid === p.id && x.date === date);
  if (!m) { m = { id: uid(), pid: p.id, date }; L.MEASURES.forEach(([k]) => { m[k] = null; }); db.measures.push(m); }
  for (const [k] of L.MEASURES) if (vals[k] != null) m[k] = vals[k];
  save();
}
function IndicesCard(p, ms) {
  const now = L.bodyIndices(L.latestMeasures(ms), p.height, p.sex);
  const then = L.bodyIndices(L.firstMeasures(ms), p.height, p.sex);
  return Section('Indices', null, h('div', { class: 'indices' }, now.map((x, i) => {
    const t = then[i];
    const d = x.v != null && t.v != null && Math.abs(x.v - t.v) >= 0.005 ? x.v - t.v : null;
    return h('div', { class: 'card tight index' },
      h('div', { class: 'idx-top' }, h('div', {}, h('h3', {}, x.name), h('p', { class: 'muted small' }, x.full)),
        x.status ? h('span', { class: 'tag ' + x.status[1] }, x.status[0]) : null),
      h('p', { class: 'idx-val' }, x.v != null ? fmt(x.v, 2) : '–', d != null ? h('small', { class: 'delta' }, ` ${fmtSigned(d, 2)} depuis le début`) : null),
      x.v == null ? h('p', { class: 'idx-need' }, icon('ruler', 14), ` Il manque : ${x.need}.`) : null,
      h('p', { class: 'hint' }, x.meaning));
  })));
}
function MeasurePanel(ms, p) {
  const k = ui.mKey;
  const lab = L.MEASURES.find((x) => x[0] === k)[1];
  const v = ms.filter((m) => m[k] != null);
  const lastAny = ms.at(-1);
  return [
    Btn('Ajouter des mensurations', openMeasureForm, 'primary wide blue', 'ruler'),
    IndicesCard(p, ms),
    Chips(L.MEASURES, k, (x) => { ui.mKey = x; render(); }, 'scroll'),
    h('div', { class: 'card tight' }, h('p', { class: 'label' }, `${lab} (cm)`),
      lineChart({ series: [{ points: v.map((m) => ({ date: m.date, v: m[k] })), color: '#4cc9f0', area: true, dots: true }] })),
    lastAny ? h('div', { class: 'measure-grid' }, L.MEASURES.map(([key, l]) => {
      const vals = ms.filter((m) => m[key] != null);
      if (!vals.length) return null;
      const cur = vals.at(-1)[key], first = vals[0][key];
      return h('button', { class: 'measure' + (key === k ? ' on' : ''), type: 'button', onclick: () => { ui.mKey = key; render(); } },
        h('span', { class: 'muted small' }, l), h('strong', {}, fmt(cur), h('small', {}, ' cm')),
        vals.length > 1 ? h('span', { class: 'small delta ' + (cur > first ? 'up' : cur < first ? 'down' : '') }, `${fmtSigned(cur - first)} depuis le ${fmtDate(vals[0].date)}`) : null);
    })) : Empty('ruler', 'Aucune mensuration. Mesure-toi le matin, toujours au même endroit.'),
    ms.length ? Section('Relevés', null, h('div', { class: 'list compact' }, [...ms].reverse().slice(0, 20).map((m) =>
      h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(m.date)),
        h('span', { class: 'small' }, L.MEASURES.filter(([kk]) => m[kk] != null).map(([kk, ll]) => `${ll.split(' ').at(-1)} ${fmt(m[kk])}`).join(' · ')),
        h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer', onclick: async () => { if (await confirmSheet('Supprimer ce relevé ?', 'Supprimer', true)) { db.measures = db.measures.filter((x) => x.id !== m.id); save(); render(); } } }, icon('trash', 16)))))) : null,
  ];
}
function openMeasureForm() {
  const f = { date: todayISO() };
  const sh = openSheet('Mensurations', () => [
    Field('Date', h('input', { class: 'input', type: 'date', value: f.date, onchange: (e) => { f.date = e.target.value || todayISO(); } })),
    h('div', { class: 'row2 wrap' }, L.MEASURES.map(([k, l]) => Field(`${l} (cm)`, numInput('', (e) => { f[k] = parseNum(e.target.value); }, { placeholder: '–' })))),
    h('p', { class: 'hint' }, 'Mètre ruban souple, le matin, toujours au même endroit. Taille : au nombril, ventre relâché. Hanches : au plus large des fesses. Épaules : tour complet au plus large, bras le long du corps. Bras : contracté ou relâché, mais toujours pareil.'),
    Btn('Enregistrer', () => {
      const vals = {};
      for (const [k] of L.MEASURES) if (f[k] != null) { if (f[k] < 5 || f[k] > 300) return toast('Valeur invalide'); vals[k] = f[k]; }
      if (!Object.keys(vals).length) return toast('Renseigne au moins une mesure');
      addMeasure(f.date, vals); closeSheet(sh); render(); toast('Mensurations enregistrées');
    }, 'primary wide blue', 'check'),
  ], { full: true });
}
function ReminderPanel(p) {
  const r = p.remind;
  const nextDay = (() => { for (let i = 0; i < 8; i++) { const d = addDays(todayISO(), i); if (r.days.includes(new Date(d + 'T12:00').getDay())) return d; } return null; })();
  return [
    h('div', { class: 'card' },
      h('div', { class: 'toggle-row' }, h('div', {}, h('h3', {}, 'Rappel pesée + tour de taille'), h('p', { class: 'muted small' }, r.on && nextDay ? `Prochain : ${relDay(nextDay)} à ${r.time}` : 'Désactivé')),
        h('button', { class: 'switch' + (r.on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(r.on), 'aria-label': 'Activer les rappels', onclick: () => { r.on = !r.on; save(); render(); pushResync(); } }, h('span', {}))),
      h('p', { class: 'label mt' }, 'Jours'),
      h('div', { class: 'days' }, DAY_ORDER.map((d) => h('button', { class: 'day' + (r.days.includes(d) ? ' on' : ''), type: 'button', 'aria-pressed': String(r.days.includes(d)),
        onclick: () => { r.days = r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d]; save(); render(); pushResync(); } }, DAYS[d]))),
      Field('Heure', h('input', { class: 'input', type: 'time', value: r.time, onchange: (e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) { r.time = e.target.value; save(); render(); pushResync(); } } }))),
    h('div', { class: 'card' },
      h('h3', {}, icon('calendar', 18), ' Recevoir les notifications'),
      h('p', { class: 'muted small' }, db.settings.push ? 'Notifications activées : tu seras prévenu aux jours et à l’heure ci-dessus, même appli fermée.' : 'Le plus simple : active les notifications dans Réglages → Notifications (via ton relais). Sinon, ajoute le rappel récurrent à l’agenda de ton téléphone.'),
      Btn('Ajouter à mon agenda (.ics)', () => exportICS(p), 'primary wide blue', 'download'),
      h('p', { class: 'hint' }, 'iPhone : ouvre le fichier puis « Ajouter tout ». Android : ouvre-le avec Google Agenda.')),
  ];
}
function exportICS(p) {
  const r = p.remind;
  if (!r.days.length) return toast('Choisis au moins un jour');
  const by = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const start = (() => { for (let i = 0; i < 8; i++) { const d = addDays(todayISO(), i); if (r.days.includes(new Date(d + 'T12:00').getDay())) return d; } return todayISO(); })();
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const dt = start.replace(/-/g, '') + 'T' + r.time.replace(':', '') + '00';
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fonte et Foulee//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${uid()}@fonte-foulee`, `DTSTAMP:${stamp}`, `DTSTART:${dt}`, 'DURATION:PT10M',
    `RRULE:FREQ=WEEKLY;BYDAY=${r.days.map((d) => by[d]).join(',')}`,
    'SUMMARY:Pesée + tour de taille', 'DESCRIPTION:Le matin à jeun. Ouvre Fonte & Foulée pour noter ton poids et ton tour de taille.',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Pesée + tour de taille', 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  download('rappel-pesee.ics', ics, 'text/calendar');
}

// =============================================================== Le Big (coach IA)
const bigReady = () => (BIG_PROXY_URL ? !!db.settings.accessCode : !!db.settings.aiKey);
function Coach(p) {
  const log = db.coachLog.filter((c) => c.pid === p.id);
  const q = h('textarea', { class: 'input', rows: 3, maxLength: 1000, placeholder: 'Pose ta question au Big…', value: ui.coachQ, oninput: (e) => { ui.coachQ = e.target.value; } });
  const ready = bigReady();
  return [
    h('div', { class: 'big-head' }, h('div', { class: 'big-badge' }, 'BIG'),
      h('div', {}, h('h1', {}, 'Le Big'), h('p', { class: 'muted' }, 'Ton coach. Il connaît toutes tes séances, tes chronos et tes mensurations.'))),
    ready ? null : SetupCard(),
    h('div', { class: 'card violet-card' },
      h('p', { class: 'label' }, 'Questions rapides'),
      h('div', { class: 'chips wrap' }, C.QUESTIONS.map((x) => h('button', { class: 'chip-btn', type: 'button', onclick: () => { ui.coachQ = x; q.value = x; } }, x))),
      q,
      Btn(ui.coachBusy ? 'Le Big réfléchit…' : 'Demander au Big', runCoach, 'primary violet wide', 'sparkles', { disabled: ui.coachBusy || !ready }),
      h('button', { class: 'link small', type: 'button', onclick: copyPrompt }, 'Ou copier la question avec tes données (pour Claude / ChatGPT)')),
    ui.coachAnswer ? h('div', { class: 'card answer' }, h('p', { class: 'label' }, h('span', { class: 'big-badge sm' }, 'BIG'), ' ', ui.coachAnswer.q), C.renderMarkdown(ui.coachAnswer.a)) : null,
    log.length > (ui.coachAnswer ? 1 : 0) ? Section('Réponses précédentes', null, h('div', { class: 'list' }, log.slice(ui.coachAnswer ? 1 : 0, 8).map((c) =>
      Row({ ic: 'sparkles', tone: 'violet', title: c.q, sub: fmtDate(c.date), onclick: () => openSheet(fmtDate(c.date), () => [h('p', { class: 'label' }, c.q), C.renderMarkdown(c.a)], { full: true }) })))) : null,
    h('details', { class: 'card tight' }, h('summary', {}, 'Ce que le Big reçoit (sans ton prénom)'), h('pre', { class: 'ctx' }, C.buildContext(db, p.id))),
    ready ? h('details', { class: 'card tight' }, h('summary', {}, 'Connexion du Big'), ConnectionInfo()) : null,
  ];
}
function SetupCard() {
  const f = { v: '' };
  if (BIG_PROXY_URL) {
    return h('div', { class: 'card key-card' },
      h('h3', {}, icon('lock', 18), ' Active le Big'),
      h('p', { class: 'muted small' }, 'Entre le code d’accès qu’on t’a donné (une seule fois, il reste enregistré sur ce téléphone). Ou ouvre directement le lien d’invitation.'),
      Field('Code d’accès', h('input', { class: 'input', type: 'password', autocomplete: 'off', oninput: (e) => { f.v = e.target.value.trim(); } })),
      Btn('Valider', () => {
        if (!/^[A-Za-z0-9_-]{8,100}$/.test(f.v)) return toast('Code invalide (8 caractères minimum)');
        db.settings.accessCode = f.v; S.save(); render(); toast('Le Big est connecté 💪'); syncChecked = false; checkSync();
      }, 'primary wide violet', 'check'));
  }
  return h('div', { class: 'card key-card' },
    h('h3', {}, icon('info', 18), ' Le Big n’est pas encore branché'),
    h('p', { class: 'muted small' }, 'Pour que ton pote et toi n’ayez rien à saisir et que ta clé reste secrète, installe le relais gratuit Cloudflare (README, partie « Le Big »), puis colle son adresse dans js/config.js.'),
    h('details', {}, h('summary', { class: 'small' }, 'Solution de dépannage : clé API sur ce téléphone'),
      h('div', { class: 'stack' },
        h('p', { class: 'hint' }, 'La clé reste sur ce téléphone et part uniquement vers api.anthropic.com. À ne jamais mettre dans le code GitHub.'),
        Field('Clé API', h('input', { class: 'input', type: 'password', autocomplete: 'off', placeholder: 'sk-ant-…', oninput: (e) => { f.v = e.target.value.trim(); } })),
        Btn('Enregistrer la clé', () => {
          if (!/^sk-ant-[\x21-\x7e]{10,290}$/.test(f.v)) return toast('Format de clé invalide (sk-ant-…)');
          db.settings.aiKey = f.v; save(); render(); toast('Clé enregistrée sur ce téléphone');
        }, 'primary wide violet', 'check'))));
}
function ConnectionInfo() {
  return h('div', { class: 'stack' },
    h('p', { class: 'muted small' }, BIG_PROXY_URL ? `Via ton relais sécurisé · code ••••${db.settings.accessCode.slice(-3)}` : `Clé directe ••••${db.settings.aiKey.slice(-4)}`),
    Field('Modèle', h('select', { class: 'input', onchange: (e) => { db.settings.aiModel = e.target.value; save(); } },
      [['claude-sonnet-5-5', 'Claude Sonnet 5.5 (recommandé)'], ['claude-haiku-5-5', 'Claude Haiku 5.5 (moins cher)'], ['claude-opus-5-5', 'Claude Opus 5.5 (le plus poussé)']]
        .map(([v, l]) => h('option', { value: v, selected: v === db.settings.aiModel }, l)))),
    Btn('Déconnecter ce téléphone', () => { db.settings.accessCode = ''; db.settings.aiKey = ''; syncChecked = false; S.save(); render(); toast('Le Big est déconnecté'); }, 'danger-ghost wide', 'x'));
}
async function runCoach() {
  const q = ui.coachQ.trim();
  if (!q) return toast('Pose une question ou choisis une question rapide');
  if (!bigReady()) return toast('Le Big n’est pas encore connecté');
  ui.coachBusy = true; render();
  const p = me();
  try {
    const a = await C.ask({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: db.settings.aiModel,
      ctx: C.buildContext(db, p.id), q, signal: AbortSignal.timeout?.(90000) });
    ui.coachAnswer = { q, a };
    db.coachLog.unshift({ pid: p.id, date: todayISO(), q, a: a.slice(0, 30000) });
    db.coachLog = db.coachLog.slice(0, 30);
    save();
  } catch (e) {
    toast(e.name === 'TimeoutError' ? 'Le Big met trop de temps, réessaie.' : e.message || 'Erreur réseau');
  } finally {
    ui.coachBusy = false;
    if (ui.tab === 'coach') render();
  }
}
async function copyPrompt() {
  const text = C.buildPrompt(C.buildContext(db, me().id), ui.coachQ.trim() || C.QUESTIONS[0]);
  try { await navigator.clipboard.writeText(text); toast('Copié : colle-le dans Claude ou ChatGPT'); } catch {
    openSheet('Copie le texte', () => [h('textarea', { class: 'input', rows: 14, readOnly: true, value: text, onfocus: (e) => e.target.select() })], { full: true });
  }
}

// =============================================================== Profil & réglages
function ProfileFields(f, withWeight) {
  return [
    Field('Prénom', h('input', { class: 'input', value: f.name, maxLength: 30, autocomplete: 'given-name', oninput: (e) => { f.name = e.target.value; } })),
    h('p', { class: 'label' }, 'Sexe (pour le métabolisme)'),
    Seg([['M', 'Homme'], ['F', 'Femme']], f.sex, (v) => { f.sex = v; f._r?.(); }),
    h('div', { class: 'row2' },
      Field('Date de naissance', h('input', { class: 'input', type: 'date', value: f.birth || '', onchange: (e) => { f.birth = e.target.value || null; } })),
      Field('Taille (cm)', numInput(f.height, (e) => { f.height = parseNum(e.target.value); }, { placeholder: '178' }))),
    withWeight ? Field('Poids actuel (kg)', numInput('', (e) => { f.kg = parseNum(e.target.value); }, { placeholder: '72,5' })) : null,
    Field('Niveau d’activité', h('select', { class: 'input', onchange: (e) => { f.activity = Number(e.target.value); } }, L.ACTIVITY.map(([v, l]) => h('option', { value: String(v), selected: v === f.activity }, l)))),
    h('p', { class: 'label' }, 'Couleur'),
    h('div', { class: 'colors' }, L.COLORS.map((c) => h('button', { class: 'color' + (f.color === c ? ' on' : ''), type: 'button', style: { '--c': c }, 'aria-label': 'Couleur ' + c, onclick: () => { f.color = c; f._r?.(); } }))),
  ];
}
function validProfile(f) {
  if (!f.name.trim()) { toast('Indique ton prénom'); return false; }
  if (f.height != null && (f.height < 100 || f.height > 250)) { toast('Taille entre 100 et 250 cm'); return false; }
  if (f.kg != null && (f.kg < 20 || f.kg > 400)) { toast('Poids invalide'); return false; }
  return true;
}
function newProfileDraft() { return { name: '', sex: 'M', birth: null, height: null, kg: null, activity: 1.55, color: L.COLORS[db.profiles.length % L.COLORS.length] }; }
function createProfile(f) {
  const p = { id: uid(), name: f.name.trim().slice(0, 30), sex: f.sex, birth: f.birth, height: f.height, activity: f.activity, color: f.color, remind: { on: true, days: [1, 3, 5], time: '08:00' } };
  db.profiles.push(p); db.active = p.id;
  if (f.kg != null) db.weights.push({ id: uid(), pid: p.id, date: todayISO(), kg: f.kg });
  save();
  scheduleSync(2000);
}
function openProfileForm(p) {
  const f = p ? { ...p } : newProfileDraft();
  const sh = openSheet(p ? 'Modifier le profil' : 'Nouveau profil', () => {
    f._r = () => sh.refresh();
    return [ProfileFields(f, !p), Btn(p ? 'Enregistrer' : 'Créer le profil', () => {
      if (!validProfile(f)) return;
      if (p) { Object.assign(p, { name: f.name.trim().slice(0, 30), sex: f.sex, birth: f.birth, height: f.height, activity: f.activity, color: f.color }); save(); }
      else createProfile(f);
      closeAllSheets(); render();
    }, 'primary wide lime', 'check')];
  }, { full: true });
}
function restoreWithCode() {
  const f = { v: '' };
  const sh = openSheet('Retrouver mes données', () => [
    h('p', { class: 'muted small' }, 'Entre ton code perso (la partie après « #acces= » de ton lien). Tes stats sauvegardées reviennent sur ce téléphone.'),
    Field('Code perso', h('input', { class: 'input', type: 'password', autocomplete: 'off', oninput: (e) => { f.v = e.target.value.trim().replace(/^.*#acces=/, ''); } })),
    Btn('Récupérer mes données', async (e) => {
      if (!/^[A-Za-z0-9_-]{8,100}$/.test(f.v)) return toast('Code invalide');
      const btn = e.currentTarget;
      btn.disabled = true;
      db.settings.accessCode = f.v; S.save(); syncChecked = false; syncErr = '';
      await checkSync();
      if (db.profiles.length) { closeAllSheets(); render(); return; }
      toast(syncErr || 'Aucune sauvegarde trouvée pour ce code');
      if (syncErr) { db.settings.accessCode = ''; S.save(); }
      btn.disabled = false;
    }, 'primary wide violet', 'download'),
  ]);
}
function renderOnboarding() {
  const f = newProfileDraft();
  const draw = () => root.replaceChildren(h('div', { class: 'onboard' },
    h('div', { class: 'ob-hero' }, Logo(72), h('h1', {}, APP_NAME), h('p', { class: 'muted' }, 'Muscu & sprint · surcharge progressive · le Big, ton coach IA')),
    h('div', { class: 'card' }, (f._r = draw, ProfileFields(f, true)),
      Btn('C’est parti', () => { if (!validProfile(f)) return; createProfile(f); render(); }, 'primary wide lime', 'right')),
    h('p', { class: 'hint center' }, icon('shield', 14), ' Tes données restent sur ce téléphone. Aucun compte, aucun serveur.'),
    BIG_PROXY_URL ? Btn('J’ai déjà mes données (code perso)', restoreWithCode, 'primary wide violet', 'download') : null,
    Btn('Restaurer depuis un fichier', importData, 'ghost wide', 'upload')));
  draw();
}
function openSettings() {
  openSheet('Réglages', (sh) => [
    Section('Profils', Btn('Ajouter', () => openProfileForm(null), 'ghost small', 'plus'), h('div', { class: 'list' }, db.profiles.map((p) =>
      h('div', { class: 'profile-row' + (p.id === db.active ? ' on' : '') },
        h('button', { class: 'pr-main', type: 'button', onclick: () => { db.active = p.id; save(); closeSheet(sh); render(); toast(`Profil : ${p.name}`); } },
          h('span', { class: 'avatar sm', style: { '--c': p.color } }, p.name.charAt(0).toUpperCase()), h('span', {}, p.name), p.id === db.active ? h('span', { class: 'tag green' }, 'Actif') : null),
        h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Modifier', onclick: () => openProfileForm(p) }, icon('edit', 17)),
        db.profiles.length > 1 ? h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer le profil', onclick: () => deleteProfile(p, sh) }, icon('trash', 17)) : null)))),
    Section('Notifications', null, NotifCard(sh)),
    Section('Séance', null,
      Field('Repos par défaut entre les séries', Chips([[60, '1 min'], [90, '1 min 30'], [120, '2 min'], [180, '3 min'], [240, '4 min']], db.settings.rest, (v) => { db.settings.rest = v; save(); sh.refresh(); }, 'wrap')),
      'Notification' in window ? Btn(Notification.permission === 'granted' ? 'Notifications activées ✓' : 'Activer les notifications (fin de repos)', async () => {
        try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Notifications activées' : 'Notifications refusées'); } catch { toast('Non supporté ici'); }
        sh.refresh();
      }, 'ghost wide', 'bell', { disabled: Notification.permission === 'granted' }) : null,
      h('div', { class: 'toggle-row card tight' }, h('div', {}, h('h3', {}, 'Demander le ressenti'), h('p', { class: 'muted small' }, 'Après chaque série validée')),
        h('button', { class: 'switch' + (db.settings.askFeel ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(db.settings.askFeel), 'aria-label': 'Demander le ressenti',
          onclick: () => { db.settings.askFeel = !db.settings.askFeel; save(); sh.refresh(); } }, h('span', {})))),
    Section('Sécurité', null,
      h('div', { class: 'toggle-row card tight' }, h('div', {}, h('h3', {}, 'Verrouillage par code'), h('p', { class: 'muted small' }, S.isEncrypted() ? 'Actif : données chiffrées (AES-256)' : 'Chiffre toutes tes données sur le téléphone')),
        h('button', { class: 'switch' + (S.isEncrypted() ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(S.isEncrypted()), 'aria-label': 'Verrouillage par code', onclick: () => toggleLock(sh) }, h('span', {}))),
      h('div', { class: 'sec-list' }, [
        'Aucun serveur ni base de données : rien à pirater à distance, tes données ne quittent pas ton téléphone.',
        'Politique de sécurité stricte (CSP) : aucun script externe, aucune connexion sauf vers l’API Claude si tu l’utilises.',
        'Aucune donnée n’est interprétée comme du code (protection XSS) et les imports sont validés champ par champ.',
      ].map((t) => h('p', {}, icon('shield', 15), t)))),
    Section('Sauvegarde', null, SyncCard(sh),
      h('p', { class: 'label mt' }, 'Fichier de sauvegarde'),
      h('div', { class: 'row2' }, Btn('Exporter', exportData, 'ghost', 'download'), Btn('Importer', importData, 'ghost', 'upload')),
      h('p', { class: 'hint' }, 'Exporter crée un fichier .json (iPhone : enregistre-le dans Fichiers / iCloud Drive). Importer le restaure sur n’importe quel téléphone. Les codes et clés ne sont jamais exportés.'),
      Btn('Tout effacer', async () => { if (await confirmSheet('Effacer TOUTES les données de ce téléphone ? Action irréversible.', 'Tout effacer', true)) { db = S.wipe(); syncChecked = false; closeAllSheets(); render(); } }, 'danger-ghost wide', 'trash')),
    h('p', { class: 'hint center' }, `${APP_NAME} · v${VERSION}`),
  ], { full: true });
}
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
const personalLink = () => `${location.origin}${location.pathname}#acces=${db.settings.accessCode}`;
function SyncCard(sh) {
  if (!Y.syncAvailable(db)) {
    return h('div', { class: 'card tight' }, h('h3', {}, icon('upload', 18), ' Sauvegarde cloud'),
      h('p', { class: 'muted small' }, BIG_PROXY_URL ? 'Connecte le Big (onglet Le Big) avec ton code : la sauvegarde cloud s’active toute seule.' : 'Disponible une fois le relais du Big installé (voir README).'));
  }
  const dirty = db.meta.updatedAt > db.meta.syncedAt;
  return h('div', { class: 'card tight' },
    h('div', { class: 'toggle-row' }, h('div', {}, h('h3', {}, icon('upload', 18), ' Sauvegarde cloud'),
      h('p', { class: 'muted small' }, syncErr ? syncErr : syncBusy ? 'Synchronisation…' : db.meta.syncedAt ? `Dernière sauvegarde ${ago(db.meta.syncedAt)}${dirty ? ' · modifs en attente' : ''}` : 'Pas encore sauvegardé')),
      h('span', { class: 'tag ' + (syncErr ? 'red' : dirty ? 'yellow' : 'green') }, syncErr ? 'Erreur' : dirty ? 'En attente' : 'À jour')),
    h('p', { class: 'hint' }, 'Automatique et chiffrée sur ton téléphone avant l’envoi. Ouvre ton lien perso sur n’importe quel téléphone ou navigateur : tes stats reviennent.'),
    h('div', { class: 'row2' },
      Btn('Sauvegarder', async () => { await syncNow(true); sh.refresh(); }, 'ghost small', 'upload'),
      Btn('Récupérer', async () => {
        if (!(await confirmSheet('Remplacer les données de ce téléphone par la sauvegarde cloud ?', 'Remplacer', true))) return;
        try { const r = await Y.pull(db.settings.accessCode); if (!r) return toast('Aucune sauvegarde dans le cloud'); applyRemote(r); toast('Données récupérées ☁️'); } catch (e) { toast(e.message); }
        sh.refresh();
      }, 'ghost small', 'download')),
    Btn('Copier mon lien perso', async () => {
      try { await navigator.clipboard.writeText(personalLink()); toast('Lien copié : garde-le pour toi'); } catch { openSheet('Ton lien perso', () => [h('textarea', { class: 'input', rows: 3, readOnly: true, value: personalLink() })]); }
    }, 'ghost wide', 'copy'),
    h('p', { class: 'hint' }, '⚠️ Ce lien = accès à tes données et au Big. Ne le partage pas.'));
}
// ---------- Notifications ----------
const pushSchedule = (p) => ({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris',
  weekly: { on: p.weekly.on, time: p.weekly.time }, weigh: { on: p.remind.on, days: p.remind.days, time: p.remind.time } });
let pushTimer = 0;
function pushResync() {
  if (!db.settings.push || !Y.syncAvailable(db)) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => P.update(db.settings.accessCode, pushSchedule(me())).catch((e) => toast(e.message)), 1500);
}
function NotifCard(sh) {
  const p = me();
  if (!Y.syncAvailable(db)) {
    return h('div', { class: 'card tight' }, h('h3', {}, icon('bell', 18), ' Notifications'),
      h('p', { class: 'muted small' }, 'Disponibles une fois le Big connecté avec ton code (elles passent par ton relais).'));
  }
  if (P.isIOS() && !P.isStandalone()) {
    return h('div', { class: 'card tight' }, h('h3', {}, icon('bell', 18), ' Notifications'),
      h('p', { class: 'muted small' }, 'Sur iPhone, les notifications ne marchent que depuis l’appli installée : Safari → Partager → « Sur l’écran d’accueil », puis ouvre Fonte depuis son icône et reviens ici.'));
  }
  const on = db.settings.push;
  const toggle = async () => {
    try {
      if (on) { await P.disable(db.settings.accessCode); db.settings.push = false; toast('Notifications désactivées'); }
      else { await P.enable(db.settings.accessCode, pushSchedule(p)); db.settings.push = true; toast('Notifications activées 🔔'); }
      S.save();
    } catch (e) { toast(e.message || 'Impossible d’activer les notifications'); }
    sh.refresh();
  };
  const dayTxt = DAY_ORDER.filter((d) => p.remind.days.includes(d)).map((d) => ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][d]).join(', ');
  return h('div', { class: 'card tight' },
    h('div', { class: 'toggle-row' }, h('div', {}, h('h3', {}, icon('bell', 18), ' Notifications'), h('p', { class: 'muted small' }, on ? 'Actives sur ce téléphone' : 'Même quand l’appli est fermée')),
      h('button', { class: 'switch' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': 'Notifications', onclick: toggle }, h('span', {}))),
    on ? [
      h('div', { class: 'toggle-row sub' }, h('div', {}, h('strong', {}, 'Bilan du dimanche'), h('p', { class: 'muted small' }, 'Muscles travaillés et rangs de la semaine')),
        h('input', { class: 'input xs time', type: 'time', value: p.weekly.time, 'aria-label': 'Heure du bilan', onchange: (e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) { p.weekly.time = e.target.value; save(); pushResync(); } } }),
        h('button', { class: 'switch' + (p.weekly.on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(p.weekly.on), 'aria-label': 'Bilan du dimanche',
          onclick: () => { p.weekly.on = !p.weekly.on; save(); pushResync(); sh.refresh(); } }, h('span', {}))),
      h('div', { class: 'toggle-row sub' }, h('div', {}, h('strong', {}, 'Pesée + tour de taille'), h('p', { class: 'muted small' }, p.remind.on ? `${dayTxt} à ${p.remind.time} · à régler dans Corps → Rappels` : 'Désactivé')),
        h('button', { class: 'switch' + (p.remind.on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(p.remind.on), 'aria-label': 'Rappels de pesée',
          onclick: () => { p.remind.on = !p.remind.on; save(); pushResync(); sh.refresh(); } }, h('span', {}))),
      Btn('Envoyer une notification de test', async () => { try { await P.test(db.settings.accessCode); toast('Envoyée : elle arrive dans quelques secondes'); } catch (e) { toast(e.message); } }, 'ghost wide small', 'bell'),
    ] : null);
}
// ---------- Synchronisation ----------
function scheduleSync(delay = 20000) {
  if (!syncChecked || !Y.syncAvailable(db)) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncNow(), delay);
}
async function syncNow(manual = false) {
  if (!Y.syncAvailable(db) || syncBusy) return;
  if (!syncChecked) { await checkSync(); if (!syncChecked) { if (manual) toast(syncErr || 'Synchro impossible'); return; } }
  if (!db.profiles.length || (!manual && db.meta.updatedAt <= db.meta.syncedAt)) return;
  syncBusy = true;
  try {
    db.meta.syncedAt = await Y.push(db);
    S.save(); syncErr = '';
    if (manual) toast('Sauvegardé dans le cloud ☁️');
  } catch (e) { syncErr = e.message; if (manual) toast(e.message); } finally { syncBusy = false; }
}
function applyRemote(r) {
  const data = S.sanitize(r.data);
  data.settings.accessCode = db.settings.accessCode;
  data.settings.aiKey = db.settings.aiKey;
  data.meta = { updatedAt: r.savedAt, syncedAt: r.savedAt };
  if (!data.profiles.some((p) => p.id === data.active)) data.active = data.profiles[0]?.id || null;
  db = data;
  S.replace(db);
  closeAllSheets(); render();
}
// Compare le téléphone et le cloud : récupère, envoie, ou demande en cas de conflit.
async function checkSync() {
  if (!Y.syncAvailable(db) || syncBusy) return;
  lastCheck = Date.now();
  let r;
  try { r = await Y.pull(db.settings.accessCode); } catch (e) { syncErr = e.message; return; }
  syncChecked = true; syncErr = '';
  const { updatedAt: lu, syncedAt: ls } = db.meta;
  if (!r || r.savedAt <= ls) { if (!r || lu > ls) scheduleSync(1500); return; }
  const localEmpty = !db.profiles.length || !(db.workouts.length || db.weights.length || db.sprints.length || db.measures.length);
  if (localEmpty || lu <= ls) { applyRemote(r); toast('Tes données ont été récupérées ☁️'); return; }
  const take = await confirmSheet(`Ta sauvegarde cloud (${ago(r.savedAt)}) est différente de ce téléphone. Récupérer la version du cloud ? (Sinon, ce téléphone remplacera le cloud.)`, 'Prendre le cloud');
  if (take) { applyRemote(r); toast('Données du cloud récupérées ☁️'); } else scheduleSync(500);
}
document.addEventListener('visibilitychange', () => {
  if (!db) return;
  if (document.hidden) { if (syncChecked && db.meta.updatedAt > db.meta.syncedAt) { clearTimeout(syncTimer); syncNow(); } }
  else if (Date.now() - lastCheck > 60000) checkSync();
});
async function deleteProfile(p, sh) {
  if (!(await confirmSheet(`Supprimer le profil de ${p.name} et toutes ses données ?`, 'Supprimer', true))) return;
  const keep = (x) => x.pid !== p.id;
  db.profiles = db.profiles.filter((x) => x.id !== p.id);
  ['weights', 'measures', 'workouts', 'sprints', 'coachLog'].forEach((k) => { db[k] = db[k].filter(keep); });
  if (db.activeWorkout?.pid === p.id) db.activeWorkout = null;
  db.active = db.profiles[0]?.id || null;
  save(); sh.refresh(); render();
}
function toggleLock(sh) {
  if (S.isEncrypted()) {
    confirmSheet('Désactiver le verrouillage ? Tes données seront stockées en clair sur ce téléphone.', 'Désactiver', true).then(async (ok) => {
      if (ok) { await S.disableLock(); toast('Verrouillage désactivé'); sh.refresh(); }
    });
    return;
  }
  const f = { a: '', b: '' };
  const s2 = openSheet('Créer un code', () => [
    h('p', { class: 'muted' }, 'Ce code chiffre tes données (AES-256, clé dérivée PBKDF2). Il sera demandé à chaque ouverture.'),
    h('p', { class: 'warn' }, icon('info', 16), ' Si tu l’oublies, tes données sont irrécupérables. Exporte une sauvegarde avant.'),
    Field('Code (6 caractères minimum)', h('input', { class: 'input', type: 'password', autocomplete: 'new-password', oninput: (e) => { f.a = e.target.value; } })),
    Field('Confirmer', h('input', { class: 'input', type: 'password', autocomplete: 'new-password', oninput: (e) => { f.b = e.target.value; } })),
    Btn('Activer', async (e) => {
      if (f.a.length < 6) return toast('6 caractères minimum');
      if (f.a !== f.b) return toast('Les codes ne correspondent pas');
      e.currentTarget.disabled = true;
      try { await S.enableLock(f.a); closeSheet(s2); sh.refresh(); toast('Données chiffrées 🔒'); } catch { toast('Chiffrement impossible sur ce navigateur'); }
    }, 'primary wide lime', 'lock'),
  ]);
}
function exportData() {
  const copy = JSON.parse(JSON.stringify(db));
  copy.settings.aiKey = '';
  copy.settings.accessCode = '';
  download(`fonte-foulee-sauvegarde-${todayISO()}.json`, JSON.stringify(copy, null, 1), 'application/json');
  toast('Sauvegarde exportée');
}
function importData() {
  const input = h('input', { type: 'file', accept: 'application/json,.json' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast('Fichier trop volumineux');
    let data;
    try { data = S.sanitize(JSON.parse(await file.text())); } catch { return toast('Fichier invalide'); }
    if (!data.profiles.length) return toast('Aucun profil dans ce fichier');
    if (db && db.profiles.length && !(await confirmSheet(`Remplacer les données actuelles par cette sauvegarde (${data.profiles.map((p) => p.name).join(', ')}) ?`, 'Remplacer', true))) return;
    data.settings.aiKey = db?.settings.aiKey || '';
    data.settings.accessCode = db?.settings.accessCode || '';
    db = data;
    db.meta.updatedAt = Date.now();
    await S.replace(db);
    closeAllSheets(); render(); toast('Sauvegarde restaurée');
    scheduleSync(2000);
  });
  input.click();
}

// =============================================================== Verrou & démarrage
function renderLock() {
  let fails = 0, busy = false;
  const input = h('input', { class: 'input pin', type: 'password', autocomplete: 'current-password', placeholder: 'Code', enterKeyHint: 'go',
    onkeydown: (e) => { if (e.key === 'Enter') go2(); } });
  const err = h('p', { class: 'err' });
  const btn = Btn('Déverrouiller', () => go2(), 'primary wide lime', 'lock');
  async function go2() {
    if (busy || !input.value) return;
    busy = true; btn.disabled = true; err.textContent = 'Déchiffrement…';
    try { db = await S.unlock(input.value); start(); } catch {
      fails++; err.textContent = 'Code incorrect';
      await sleep(Math.min(30000, 400 * 2 ** fails));
    }
    busy = false; btn.disabled = false;
  }
  root.replaceChildren(h('div', { class: 'lock-screen' }, Logo(72), h('h1', {}, APP_NAME), h('p', { class: 'muted' }, 'Données chiffrées sur cet appareil'), input, btn, err,
    h('button', { class: 'link', type: 'button', onclick: async () => {
      if (await confirmSheet('Code oublié : la seule option est de tout effacer. Continuer ?', 'Tout effacer', true)) { db = S.wipe(); start(); }
    } }, 'Code oublié ?')));
  setTimeout(() => input.focus(), 100);
}
let pendingCode = null;
function readInvite() {
  const m = location.hash.match(/^#acces=([A-Za-z0-9_-]{8,100})$/);
  if (!m) return;
  pendingCode = m[1];
  history.replaceState(null, '', location.pathname + location.search); // retire le code de l'adresse
}
function start() {
  if (pendingCode) { db.settings.accessCode = pendingCode; pendingCode = null; S.save(); setTimeout(() => toast('Connecté avec ton lien perso 💪'), 600); }
  ui.tab = location.hash.slice(1) || 'home';
  if (!TABS.some((t) => t[0] === ui.tab)) ui.tab = 'home';
  if (db.profiles.length) handleSpecialHash();
  render();
  checkSync();
}
window.addEventListener('ff:saveerror', () => toast('Échec de la sauvegarde (stockage plein ou bloqué)'));

function boot() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => { /* aperçu hors GitHub Pages */ });
  }
  readInvite();
  if (!S.storageOK()) {
    root.replaceChildren(h('div', { class: 'lock-screen' }, Logo(64), h('h1', {}, APP_NAME),
      h('p', { class: 'muted' }, 'Le stockage local est bloqué (navigation privée ?). Ouvre l’appli dans un onglet normal pour enregistrer tes données.')));
    return;
  }
  if (S.hasLock()) return renderLock();
  db = S.loadPlain();
  start();
}
boot();
