import * as P3 from './perso.js';
import * as K from './carnet.js';
import { IMGS } from './imgs.js';
import { isoToDate, h, icon, todayISO, fmt, fmtSigned, fmtDate, fmtDateLong, relDay, daysBetween, addDays, parseNum, fmtDur, fmtRest,
  uid, norm, toast, download, sleep } from './util.js';
import * as S from './store.js';
import * as L from './logic.js';
import * as C from './coach.js';
import { lineChart } from './charts.js';
import { BIG_PROXY_URL } from './config.js';
import * as Y from './sync.js';
import * as G from './game.js';
import * as V from './voice.js';
import * as M from './mic.js';
import * as N from './nutri.js';
import * as MB from './mobil.js';
import { mobUI } from './mobui.js';
import * as P from './push.js';

export const APP_NAME = 'Fonte & Foulée';
const VERSION = '2.5.0';
const root = document.getElementById('app');
let db = null;
const ui = { tab: 'home', muscuSub: 'lvl', corpsSub: null, wRange: 90, mKey: 'waist', pbKey: null, coachQ: '', coachBusy: false, coachAnswer: null };
const TABS = [['home', 'Accueil', 'home'], ['muscu', 'Fonte', 'dumbbell'], ['sprint', 'Foulée', 'shoe'], ['corps', 'Corps', 'scale'], ['coach', 'Le Big', 'big']];
const DAYS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

// Couleur d'une variable CSS (pour les graphiques SVG, qui suivent le thème clair / sombre)
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
function applyTheme() {
  const t = db?.settings.theme || 'auto';
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7');
}
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (db) { applyTheme(); render(); } });
const me = () => db.profiles.find((p) => p.id === db.active) || db.profiles[0];
// ---------- Corbeille (30 jours) ----------
const TRASH = { w: ['workouts', 'Séance', 'dumbbell', 'lime'], r: ['sprints', 'Sortie Foulée', 'shoe', 'orange'], p: ['weights', 'Pesée', 'scale', 'blue'], m: ['measures', 'Mensurations', 'ruler', 'blue'], g: ['mobProgs', 'Programme', 'pulse', 'orange'], l: ['mobLogs', 'Séance de mobilité', 'pulse', 'orange'] };
function toTrash(t, item) {
  const key = TRASH[t][0];
  db[key] = db[key].filter((x) => x.id !== item.id);
  db.trash = [{ t, at: Date.now(), item }, ...(db.trash || [])].slice(0, 500);
  save();
  toast(`${TRASH[t][1]} mise à la corbeille`, '', { label: 'Annuler', fn: () => restoreTrash(db.trash.findIndex((x) => x.item.id === item.id)) });
}
function restoreTrash(i) {
  const e = db.trash[i];
  if (!e) return;
  const key = TRASH[e.t][0];
  if (!db[key].some((x) => x.id === e.item.id)) db[key].push(e.item);
  db.trash.splice(i, 1);
  save(); render(); toast('Restauré');
}
function trashTitle(e) {
  const it = e.item;
  if (e.t === 'w') return `${it.name || 'Séance'} · ${fmtDate(it.date)}`;
  if (e.t === 'r') return `${it.title || L.RUN_KINDS[L.kindOf(it)]?.label || 'Sortie'} · ${fmtDate(it.date)}`;
  if (e.t === 'p') return `${fmt(it.kg, 1)} kg · ${fmtDate(it.date)}`;
  if (e.t === 'g') return it.name;
  if (e.t === 'l') return `Mobilité · ${fmtDate(it.date)}`;
  return `Mensurations · ${fmtDate(it.date)}`;
}
function openTrash() {
  openSheet('Corbeille', (sh) => {
    const list = (db.trash || []).filter((e) => e.item.pid === me().id);
    return [
      h('p', { class: 'hint' }, 'Ce que tu supprimes reste ici 30 jours, puis disparaît tout seul.'),
      list.length ? h('div', { class: 'list' }, list.map((e) => {
        const left = Math.max(0, 30 - Math.floor((Date.now() - e.at) / 864e5));
        return h('div', { class: 'row-wrap' }, Row({ ic: TRASH[e.t][2], tone: TRASH[e.t][3], title: trashTitle(e), sub: `${TRASH[e.t][1]} · supprimé ${relDay(new Date(e.at).toISOString().slice(0, 10)).toLowerCase()} · encore ${left} j`,
          onclick: () => { restoreTrash(db.trash.indexOf(e)); sh.refresh(); } }),
          h('button', { class: 'row-edit', type: 'button', 'aria-label': 'Supprimer définitivement', onclick: async () => {
            if (!(await confirmSheet('Supprimer définitivement ? Impossible à annuler.', 'Supprimer', true))) return;
            db.trash = db.trash.filter((x) => x !== e); save(); sh.refresh(); } }, icon('trash', 16)));
      })) : Empty('trash', 'La corbeille est vide.'),
      list.length ? h('p', { class: 'hint' }, 'Touche un élément pour le restaurer.') : null,
      list.length ? Btn('Vider la corbeille', async () => {
        if (!(await confirmSheet(`Supprimer définitivement ${list.length} élément${list.length > 1 ? 's' : ''} ?`, 'Vider', true))) return;
        db.trash = db.trash.filter((x) => x.item.pid !== me().id); save(); sh.refresh(); }, 'danger-ghost wide', 'trash') : null,
    ];
  });
}
const mine = (list) => list.filter((x) => x.pid === me().id);
const byDate = (a, b) => a.date.localeCompare(b.date);
const byDateDesc = (a, b) => b.date.localeCompare(a.date) || (b.start || 0) - (a.start || 0);
let syncTimer = 0, syncBusy = false, syncErr = '', syncChecked = false, lastCheck = 0;
const save = () => { if (db) db.meta.updatedAt = Date.now(); S.save(); scheduleSync(); folderSoon(); };

// =============================================================== Composants
// Icônes en 3D (barre du bas, raccourcis de l'accueil)
const Ic3 = (n, cls = '') => h('img', { src: `icons/i3-${n}.webp`, alt: '', class: 'ic3 ' + cls, width: 72, height: 72, decoding: 'async' });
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
// ---------- Images des exercices (planches js/imgs.js, produites pour l'appli) ----------
const IMG_ALT = { 'pistol-pdc': 'mob-pistol', 'hspu-pdc': 'mob-hspu',  'row-machine': 'seatedrow-machine', 'row-poulie': 'seatedrow-poulie', 'row-kb': 'row-haltere', 'tbar-barre': 'tbar-machine', 'latpull-machine': 'latpull-poulie', 'calf-smith': 'calf-machine', 'shrug-smith': 'shrug-barre',
  'shrug-machine': 'shrug-haltere', 'rdl-smith': 'rdl-barre', 'rdl-kb': 'rdl-haltere', 'skull-barre': 'skull-ez', 'preacher-barre': 'preacher-ez', 'curl-machine': 'preacher-machine', 'inclcurl-poulie': 'inclcurl-haltere', 'pullover-machine': 'pullover-poulie',
  'bulgarian-smith': 'bulgarian-barre', 'lunge-smith': 'lunge-barre', 'bulgarian-kb': 'bulgarian-haltere', 'lunge-kb': 'lunge-haltere', 'hipthrust-smith': 'hipthrust-barre', 'hipthrust-machine': 'hipthrust-barre' };
// Images propres à une prise (main ou accessoire différent)
function gripImg(k, v) {
  const g = v?.grip, w = v?.width;
  const n = k === 'latpull-poulie' ? (g === 'neutre' ? 'latpull-neutre' : g === 'supination' ? 'latpull-supi' : w === 'serree' ? 'latpull-serree' : null)
    : k === 'pullup-pdc' ? (g === 'neutre' ? 'pullup-neutre' : g === 'supination' ? 'pullup-supi' : null)
    : k === 'seatedrow-poulie' ? (g === 'supination' ? 'seatedrow-supi' : g === 'pronation' || w === 'large' ? 'seatedrow-large' : null)
    : k === 'tbar-machine' ? (g === 'pronation' ? 'tbar-prona' : null)
    : k === 'pushdown-poulie' ? (g === 'neutre' ? 'pushdown-corde' : g === 'supination' ? 'pushdown-supi' : null)
    : k === 'curl-poulie' ? (g === 'neutre' ? 'curl-corde' : null) : null;
  return n && IMGS[n] != null ? n : null;
}
// Nom courant d'une variante : un curl prise neutre s'appelle un curl marteau
const exName = (ex, v) => (ex.id === 'p-curl' && v?.grip === 'neutre' && ['haltere', 'poulie'].includes(v.equip) ? 'Curl marteau' : ex.name);
function imgKey(ex, v) {
  if (!ex || ex.custom || !ex.id.startsWith('p-')) return null;
  const id = ex.id.slice(2), e = v?.equip || ex.equip;
  let k = id === 'chest-press' ? `chest-press-${v?.style || 'horizontale'}` : id === 'legcurl' && v?.style !== 'couche' ? 'legcurl-machine-assis' : id === 'curl' && e === 'haltere' && v?.grip === 'neutre' ? 'curl-marteau' : `${id}-${e}`;
  k = IMG_ALT[k] || k;
  k = gripImg(k, v) || k;
  return IMGS[k] != null ? k : Object.keys(IMGS).find((x) => x.startsWith(id + '-') && ex.equips.some((q) => x === `${id}-${q}`)) || null;
}
// Peint l'image du bon personnage : tout de suite si la planche suffit, sinon dès que l'assemblage est prêt
function paintExo(el, i, big, per) {
  const cell = (url, cols, rows, n) => { const c = n % cols, r = Math.floor(n / cols); el.style.backgroundImage = `url("${url}")`; el.style.backgroundSize = `${cols * 100}% ${rows * 100}%`; el.style.backgroundPosition = `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`; };
  const sheet = (a) => (big ? cell(P3.hdUrl(a, i), 2, 2, i % 4) : cell(P3.miniUrl(a), P3.THUMB_GRID.cols, P3.THUMB_GRID.rows, i));
  if (big ? P3.plainBig(per) : P3.plainMini(per)) return sheet(per);
  (big ? P3.bigImage(per, i) : P3.miniImage(per)).then((u) => (big ? cell(u, 1, 1, 0) : cell(u, P3.THUMB_GRID.cols, P3.THUMB_GRID.rows, i)), () => sheet({ ...per, skin: 'neutre', cut: P3.CUTS[per.sx][0][0] }));
}
function ExoImg(ex, v, big = false, per = P3.persoOf(me())) {
  const k = imgKey(ex, v);
  if (!k) return big ? null : h('span', { class: 'exo-img none' }, icon('dumbbell', 24));
  const el = h(big ? 'button' : 'span', { class: 'exo-img' + (big ? ' big' : ''), type: big ? 'button' : null, 'aria-hidden': big ? null : 'true', 'aria-label': big ? `${ex.name}, muscle travaillé en rouge. Toucher pour agrandir` : null, onclick: big ? () => openZoom(ex, v, per) : null });
  paintExo(el, IMGS[k], big, per);
  return el;
}
// Image en grand : pincer pour zoomer, glisser, double-toucher
function openZoom(ex, v, per = P3.persoOf(me())) {
  const k = imgKey(ex, v);
  if (!k) return;
  const im = h('div', { class: 'zoom-img', role: 'img', 'aria-label': ex.name });
  paintExo(im, IMGS[k], true, per);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const box = h('div', { class: 'zoom-box' }, im);
  const ov = h('div', { class: 'zoom', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${ex.name} en grand` }, h('button', { class: 'icon-btn zoom-x', type: 'button', 'aria-label': 'Fermer', onclick: () => close() }, icon('x', 22)), box, h('p', { class: 'zoom-cap' }, ex.name));
  function close() { ov.remove(); document.removeEventListener('keydown', onKey); }
  document.addEventListener('keydown', onKey);
  document.body.append(ov);
  const base = Math.min(box.clientWidth, box.clientHeight);
  let z = 1, x = 0, y = 0, last = 0, moved = false;
  const P = new Map();
  const draw = () => {
    const w = base * z, mx = Math.max(0, (w - box.clientWidth) / 2), my = Math.max(0, (w - box.clientHeight) / 2);
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    im.style.width = im.style.height = `${w}px`;
    im.style.transform = `translate(${x}px, ${y}px)`;
  };
  // zoom autour d'un point de l'écran (relatif au centre)
  const zoomAt = (nz, cx, cy) => { nz = Math.max(1, Math.min(5, nz)); const k = nz / z; x = cx - (cx - x) * k; y = cy - (cy - y) * k; z = nz; draw(); };
  const rel = (e) => { const r = box.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  box.addEventListener('pointerdown', (e) => { P.set(e.pointerId, rel(e)); moved = P.size > 1; try { box.setPointerCapture(e.pointerId); } catch { /* */ } });
  box.addEventListener('pointermove', (e) => {
    if (!P.has(e.pointerId)) return;
    const a = P.get(e.pointerId), b = rel(e), o = [...P.entries()].find(([k]) => k !== e.pointerId)?.[1];
    if (o) {
      const d0 = Math.hypot(a[0] - o[0], a[1] - o[1]) || 1, d1 = Math.hypot(b[0] - o[0], b[1] - o[1]);
      x += (b[0] - a[0]) / 2; y += (b[1] - a[1]) / 2;
      zoomAt(z * (d1 / d0), (b[0] + o[0]) / 2, (b[1] + o[1]) / 2);
    } else { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 2) moved = true; x += b[0] - a[0]; y += b[1] - a[1]; draw(); }
    P.set(e.pointerId, b);
  });
  const up = (e) => {
    P.delete(e.pointerId);
    if (P.size || e.type === 'pointercancel') return;
    if (!moved) { const t = Date.now(), [cx, cy] = rel(e); if (t - last < 320) { zoomAt(z > 1.2 ? 1 : 2.6, cx, cy); last = 0; } else last = t; }
  };
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', up);
  box.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(z * (e.deltaY < 0 ? 1.15 : 0.87), ...rel(e)); }, { passive: false });
  draw();
}
function Row({ ic, tone, title, sub, right, onclick, img }) {
  return h('button', { class: 'row' + (img ? ' with-img' : ''), onclick, type: 'button' },
    img || h('span', { class: 'row-ic ' + (tone || '') }, icon(ic, 20)),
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
      h('div', { class: 'brand' }, Logo(26), ui.tab === 'home' ? h('span', {}, APP_NAME) : h('span', { class: 'brand-page' }, TABS.find((t) => t[0] === ui.tab)?.[1] || APP_NAME)),
      h('div', { class: 'top-right' }, BellBtn(p),
        h('button', { class: 'avatar', type: 'button', style: { '--c': p.color }, 'aria-label': 'Profil et réglages', onclick: openSettings }, p.name.charAt(0).toUpperCase()))),
    h('main', { class: 'view', dataset: { tab: ui.tab } }, V(p)),
    h('nav', { class: 'tabs' }, TABS.map(([id, lab, ic]) => h('button', { class: 'tab' + (ui.tab === id ? ' on' : ''), dataset: { t: id }, type: 'button',
      'aria-current': ui.tab === id ? 'page' : null, onclick: () => go(id) }, ic === 'big' ? BigAv('tab-av') : Ic3(ic, 'tab-3d'), h('span', {}, lab)))),
  );
  if (!restEl.isConnected) document.body.append(restEl);
}
function go(tab) {
  if (location.hash !== '#' + tab) location.hash = tab;
  else { ui.tab = tab; render(); }
}
function handleSpecialHash() {
  const hsh = location.hash.slice(1);
  if (!['bilan', 'peser', 'mob', 'eau'].includes(hsh)) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (hsh === 'mob' || hsh === 'eau') { ui.tab = 'corps'; ui.corpsSub = hsh === 'mob' ? 'mob' : 'food'; return true; }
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
    h('svg:rect', { width: 64, height: 64, rx: 15, class: 'logo-bg' }),
    h('svg:path', { d: 'M14 22h6v20h-6zM44 22h6v20h-6zM8 27h6v10H8zM50 27h6v10h-6zM20 30h24v4H20z', class: 'logo-bar' }),
    h('svg:path', { d: 'M36 12 28 30h8l-3 22 11-26h-8l4-14z', class: 'logo-bolt', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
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
  const last = mine(db.weights).sort(byDate).at(-1);
  const lastM = mine(db.measures).sort(byDate).at(-1);
  const active = db.activeWorkout && db.activeWorkout.pid === p.id;
  const Tile = (ic, title, sub, tone, onclick) => h('button', { class: 'qa ' + tone, type: 'button', onclick, 'aria-label': `${title} : ${sub}` },
    h('span', { class: 'qa-ic' }, Ic3(ic)), h('span', { class: 'qa-lab' }, title));
  const cw = carnetDue(p);
  return [
    h('section', { class: 'hello' }, h('p', { class: 'eyebrow' }, fmtDateLong(today)), h('h1', {}, `Salut ${p.name}`)),
    active ? h('button', { class: 'banner fonte', onclick: () => go('muscu') }, icon('flame'),
      h('span', {}, h('strong', {}, 'Séance en cours'), h('small', {}, db.activeWorkout.name)), h('span', { class: 'banner-cta' }, 'Reprendre')) : null,
    reminderDue(p) ? h('button', { class: 'banner corps', onclick: openWeigh }, icon('bell'),
      h('span', {}, h('strong', {}, 'Jour de pesée'), h('small', {}, 'Poids + tour de taille, le matin à jeun.')), h('span', { class: 'banner-cta' }, 'Go')) : null,
    MU().morning().map((m) => MU().MorningCard(m)),
    folderWait ? h('button', { class: 'banner carnet', onclick: () => folderSync(true) }, icon('file'), h('span', {}, h('strong', {}, 'Dossier de l’ordinateur'), h('small', {}, 'Ton navigateur demande ton accord pour écrire dedans.')), h('span', { class: 'banner-cta' }, 'Autoriser')) : null,
    cw ? h('button', { class: 'banner carnet', onclick: () => openCarnet('week') }, icon('file'), h('span', {}, h('strong', {}, 'Ton carnet de la semaine'), h('small', {}, 'Enregistre-le dans Fichiers, iCloud ou ton ordinateur.')), h('span', { class: 'banner-cta' }, 'Voir')) : null,
    h('div', { class: 'quick' },
      Tile('dumbbell', 'Fonte', active ? 'Reprendre la séance' : 'Nouvelle séance', 'fonte', startWorkoutFlow),
      Tile('shoe', 'Foulée', 'Noter une sortie', 'foulee', openRunPicker),
      Tile('scale', 'Me peser', last ? `${fmt(last.kg)} kg · ${relDay(last.date).toLowerCase()}` : 'Première pesée', 'corps', openWeigh),
      Tile('ruler', 'Mensurations', lastM ? `Dernières : ${relDay(lastM.date).toLowerCase()}` : 'Premier relevé', 'corps', openMeasureForm)),
    LevelHome(p),
    Section('Activité récente', null, Recent()),
  ];
}
// Petites stats marrantes depuis le début (estimations pour les calories).
function StatsCard(p, bw) {
  const st = L.funStats(db, p.id, bw || 75);
  if (!st.sessions) return null;
  const t = st.tonnage / 1000;
  const lift = t >= 6 ? `≈ ${fmt(t / 6, 1)} éléphant${t / 6 >= 2 ? 's' : ''}` : t >= 1.2 ? `≈ ${fmt(t / 1.2, 1)} voiture${t / 1.2 >= 2 ? 's' : ''}` : `≈ ${fmt(st.tonnage / 70, 0)} fois ton pote`;
  const hrs = Math.floor(st.minutes / 60), mins = Math.round(st.minutes % 60);
  const croissants = Math.round(st.kcal / 240);
  const Mini = (label, value, fun) => h('div', { class: 'fs-mini' }, h('span', { class: 'mini-l' }, label), h('strong', {}, value), h('small', {}, fun));
  return Section('Depuis le début', null, h('div', { class: 'card stats-card' },
    h('div', { class: 'mini-grid' },
      Mini('Poids soulevé', t >= 10 ? `${fmt(t, 0)} t` : `${fmt(t, 1)} t`, lift),
      Mini('Entraînement', hrs ? `${hrs} h ${String(mins).padStart(2, '0')}` : `${mins} min`, `${st.sessions} séance${st.sessions > 1 ? 's' : ''}`),
      Mini('Calories brûlées', `${fmt(st.kcal, 0)} kcal`, `≈ ${croissants} croissant${croissants > 1 ? 's' : ''}`),
      Mini('Distance courue', `${fmt(st.km, 1)} km`, st.km >= 42.195 ? `≈ ${fmt(st.km / 42.195, 1)} marathon${st.km / 42.195 >= 2 ? 's' : ''}` : `≈ ${fmt(st.km / 0.4, 0)} tours de piste`))));
}
// Niveau de joueur + polygone de force + succès
function LevelHome(p) {
  const st = G.playerStats(db, p.id);
  const lvl = G.level(st.total);
  const ach = G.achievements(db, p.id);
  const mode = ui.homePoly || 'fonte';
  return Section('Ton niveau', null, h('div', { class: 'card level-card' },
    LevelBar(lvl),
    Seg([['fonte', 'Fonte'], ['foulee', 'Foulée']], mode, (v) => { ui.homePoly = v; render(); }),
    mode === 'fonte' ? StrengthPolygon(p) : RunPolygonCard(p, false),
    h('div', { class: 'row2' },
      Btn(`Succès & stats`, () => openAchievements(), 'ghost', 'medal'),
      Btn('Détail des rangs', () => { if (mode === 'fonte') { ui.muscuSub = 'lvl'; go('muscu'); } else go('sprint'); }, 'ghost', 'chart'))));
}
function StrengthPolygon(p) {
  const bw = mine(db.weights).sort(byDate).at(-1)?.kg;
  const prof = bw ? L.strengthProfile(db, p.id, bw, p.sex) : null;
  return prof?.rated ? [
    h('div', { class: 'level-top' }, h('div', {}, h('p', { class: 'label' }, 'Polygone de force'), h('p', { class: 'muted small' }, `${prof.rated}/${prof.zones.length} muscles évalués · rang ${prof.prov ? 'provisoire' : 'global'}`)),
      h('span', { class: 'rk-big rk-' + prof.overall }, prof.overall)),
    Radar(prof, openRankHelp),
    prof.rated < prof.zones.length ? h('p', { class: 'hint center' }, 'Touche un muscle pour voir comment le noter.') : null,
  ] : h('p', { class: 'hint' }, bw ? 'Fais une séance avec des exos de la bibliothèque pour révéler ton polygone de force.' : 'Pèse-toi pour révéler ton polygone de force (calculé par rapport à ton poids).');
}
// Polygone coureur : départ, vitesse, allonge, endurance, volume, régularité
function RunPolygonCard(p, full) {
  const prof = L.runProfile(db, p.id, p.sex);
  if (!prof.rated) return h('p', { class: 'hint' }, 'Note une sortie dans Foulée pour révéler ton polygone de coureur.');
  const kids = [
    h('div', { class: 'level-top' }, h('div', {}, h('p', { class: 'label' }, 'Polygone de coureur'), h('p', { class: 'muted small' }, `${prof.rated}/${prof.zones.length} axes évalués · rang global`)),
      h('span', { class: 'rk-big rk-' + prof.overall }, prof.overall)),
    h('div', { class: 'run-poly' }, Radar(prof)),
  ];
  if (full) kids.push(h('div', { class: 'list' }, prof.zones.map((z) => h('div', { class: 'lvl-row' },
      h('span', { class: 'rk rk-' + (z.rank || 'none') }, z.rank || '–'),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, `${z.label} · ${z.desc}`),
        h('span', { class: 'row-sub' }, z.rank ? `${z.detail}${runNext(z)}` : runHow(z.z)))))),
    h('p', { class: 'hint' }, 'Barèmes indicatifs (départs arrêtés, chronométrage manuel ; ×1,12 pour une femme), sur les 6 derniers mois. Volume : moyenne des 4 dernières semaines ; régularité : des 8 dernières. Sans chrono proche de la distance, l’axe reste vide.'));
  return full ? h('div', { class: 'card level-card' }, kids) : kids;
}
function runNext(z) {
  const i = L.RANKS.indexOf(z.rank);
  if (i >= 4) return ' — rang max';
  const c = z.thresholds, nx = L.RANKS[i + 1];
  if (c.t) return ` — ${nx} : ${fmt(c.t[i], 2)} s`;
  if (c.pace) return ` — ${nx} : ${L.fmtPace(c.pace[i])}`;
  if (c.up) return ` — ${nx} : ${fmt(c.up[i], 1)}${z.z === 'volume' ? ' km/sem.' : ' sortie/sem.'}`;
  return '';
}
const runHow = (k) => ({ depart: 'Chronomètre un 20–60 m départ arrêté (Sprint)', vitesse: 'Chronomètre un 60–200 m (Sprint)', allonge: 'Chronomètre un 200–800 m (Fractionné)', endurance: 'Note une course de 5 km ou plus avec sa durée' }[k] || 'Note des sorties');
function openAchievements() {
  const ach = G.achievements(db, me().id);
  const st = G.playerStats(db, me().id);
  const bw = mine(db.weights).sort(byDate).at(-1)?.kg;
  openSheet('Succès & stats', () => [
    LevelBar(G.level(st.total)),
    h('p', { class: 'hint' }, `${ach.filter((a) => a.ok).length} succès sur ${ach.length}, soit ${st.achXp} XP. Plus un succès est difficile, plus il rapporte.`),
    StatsCard(me(), bw),
    h('div', { class: 'ach-grid' }, ach.map((a) => h('div', { class: 'ach' + (a.ok ? ' on' : '') },
      h('span', { class: 'ach-ic' + (a.ok ? ' on' : '') }, icon(a.ok ? a.ic : 'lock', 20)), h('strong', {}, a.name), h('small', {}, a.desc), h('span', { class: 'ach-xp' }, `+${a.xp} XP`)))),
    st.ledger.length ? Section('Derniers points', null, h('div', { class: 'list compact' }, [...st.ledger].reverse().slice(0, 12).map((e) =>
      h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(e.date)), h('span', { class: 'small' }, e.parts.map((x) => x[0]).join(' · ')), h('strong', {}, `+${e.xp}`))))) : null,
    h('p', { class: 'hint' }, 'Points : séance terminée, séries, records, perfs maintenues, supersets, régularité, et un bonus « mérite » les jours de fatigue. Les sorties Foulée rapportent aussi (km, records).'),
  ], { full: true });
}
function Recent() {
  const items = [
    ...mine(db.workouts).map((w) => ({ date: w.date, start: w.start, el: () => editable(w, Row({ ic: 'dumbbell', tone: 'lime', title: w.name || 'Séance',
      sub: `${fmtDate(w.date)} · ${w.items.length} exo${w.items.length > 1 ? 's' : ''} · ${fmt(workoutVolume(w) / 1000, 1)} t`, onclick: () => openWorkoutDetail(w) })) })),
    ...mine(db.sprints).filter((s) => s.status === 'done').map((s) => ({ date: s.date, start: 0, el: () => RunRow(s) })),
  ].sort(byDateDesc).slice(0, 6);
  return items.length ? h('div', { class: 'list' }, items.map((i) => i.el())) : Empty('flame', 'Ta première séance apparaîtra ici.');
}

// =============================================================== Muscu
const workoutVolume = (w) => w.items.reduce((a, it) => a + it.sets.filter((s) => s.done && s.t !== 'w').reduce((b, s) => b + Math.max(0, s.kg || 0) * (s.reps || 0), 0), 0);
function Muscu(p) {
  if (db.activeWorkout && db.activeWorkout.pid === p.id) return WorkoutView(p);
  const sub = ui.muscuSub;
  return [
    h('h1', { class: 'sr-only' }, 'Fonte'),
    h('div', { class: 'start-row' }, Btn('Démarrer une séance', startWorkoutFlow, 'primary wide lime', 'play'),
      h('button', { class: 'btn ghost past-btn', type: 'button', 'aria-label': 'Ajouter une séance passée', onclick: openPastSession }, icon('calendar', 21))),
    Seg([['lvl', 'Niveau'], ['week', 'Semaine'], ['hist', 'Historique'], ['ex', 'Exos']], sub, (v) => { ui.muscuSub = v; render(); }),
    sub === 'hist' || sub === 'lvl' ? DebriefLine(sub === 'lvl') : null,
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
        const a = await C.ask({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: db.settings.aiModel, tone: db.settings.bigTone, ctx: C.buildContext(db, p.id, bigExtra(p.id)), q, signal: AbortSignal.timeout?.(90000) });
        db.coachLog.unshift({ pid: p.id, date: todayISO(), q: `Bilan de la semaine (${weekLabel(ws)})`, a: a.slice(0, 30000) });
        db.coachLog = db.coachLog.slice(0, 30); save();
        busy = false; closeSheet(sh);
        openSheet('Le Big · ta semaine', () => [C.renderMarkdown(a)], { full: true });
      } catch (e) { busy = false; toast(e.message || 'Erreur'); sh.refresh(); }
    }, 'primary violet wide', 'sparkles', { disabled: busy }) : null,
  ], { full: true });
}
// =============================================================== Niveau (polygone D → S)
// Quels exos donnent un rang à ce muscle ?
function openRankHelp(z) {
  const free = new Set(['barre', 'ez', 'haltere', 'pdc', 'kb', 'disque']);
  openSheet(z.label, () => [
    h('div', { class: 'level-top' }, h('p', { class: 'muted' }, !z.rank ? 'Pas encore évalué.' : `Rang ${z.rank}${z.est ? ' estimé' : ''}${z.prov ? ', provisoire (une seule séance)' : ''}, surtout grâce à : ${z.ex}.`), h('span', { class: 'rk rk-' + (z.rank || 'none') }, z.rank || '–')),
    h('p', { class: 'label' }, 'Les exos qui comptent'),
    h('div', { class: 'list' }, L.rankingExos(db, z.z).map(({ ex, equips }) => {
      const a = equips.filter((q) => free.has(q)), b = equips.filter((q) => !free.has(q));
      return h('div', { class: 'row with-img static' }, ExoImg(ex, L.normVariant(ex, { equip: equips[0] })), h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, ex.name),
        h('span', { class: 'row-sub' }, [a.length ? a.map((q) => L.EQUIP[q]).join(', ') : null, b.length ? `${b.map((q) => L.EQUIP[q]).join(', ')} : estimé, B au maximum` : null].filter(Boolean).join(' · '))));
    })),
    h('p', { class: 'hint' }, 'Il suffit d’une série validée de 15 reps ou moins, hors échauffement, dans les 120 derniers jours. À partir de deux séances, le rang n’est plus provisoire. Tes exos perso n’ont pas de barème.'),
  ]);
}
function Radar(prof, onZone, mini = false) {
  const N = prof.zones.length, cx = 170, cy = 150, R = 100;
  const pt = (i, r) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / N; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const ring = (k) => prof.zones.map((_, i) => pt(i, (R * k) / 5).map((v) => v.toFixed(1)).join(',')).join(' ');
  const poly = prof.zones.map((z, i) => pt(i, (R * Math.max(0.25, Math.min(5, z.score))) / 5).map((v) => v.toFixed(1)).join(',')).join(' ');
  const kids = [];
  for (let k = 5; k >= 1; k--) kids.push(h('svg:polygon', { points: ring(k), class: 'rd-ring' + (k === 5 ? ' outer' : '') }));
  prof.zones.forEach((_, i) => { const [x, y] = pt(i, R); kids.push(h('svg:line', { x1: cx, y1: cy, x2: x, y2: y, class: 'rd-axis' })); });
  if (!mini) L.RANKS.forEach((r, k) => { const [, y] = pt(0, (R * (k + 0.5)) / 5); kids.push(h('svg:text', { x: cx + 4, y: y + 3, class: 'rd-scale' }, r)); });
  kids.push(h('svg:polygon', { points: poly, class: 'rd-poly' }));
  prof.zones.forEach((z, i) => {
    const [x, y] = pt(i, (R * Math.max(0.25, Math.min(5, z.score))) / 5);
    kids.push(h('svg:circle', { cx: x, cy: y, r: 3.5, class: 'rd-dot' }));
    if (mini) return;
    const [lx, ly] = pt(i, R + 26);
    const anchor = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
    kids.push(h('svg:text', { x: lx, y: ly - 2, 'text-anchor': anchor, class: 'rd-lab' }, z.label.split(' ')[0]));
    kids.push(h('svg:text', { x: lx, y: ly + 15, 'text-anchor': anchor, class: 'rd-rank rk-' + (z.rank || 'none') }, z.rank || '–'));
    if (onZone) kids.push(h('svg:rect', { x: anchor === 'middle' ? lx - 34 : anchor === 'start' ? lx - 6 : lx - 62, y: ly - 17, width: 68, height: 40, class: 'rd-hit', role: 'button', tabindex: '0', 'aria-label': `${z.label} : ${z.rank || 'non évalué'}. Voir les exos`, onclick: () => onZone(z), onkeydown: (e) => { if (e.key === 'Enter') onZone(z); } }));
  });
  return h('svg:svg', { viewBox: mini ? '62 42 216 206' : '0 0 340 300', class: 'radar' + (mini ? ' mini' : ''), role: 'img', 'aria-label': 'Polygone de force : ' + prof.zones.map((z) => `${z.label} ${z.rank || 'non évalué'}`).join(', ') }, kids);
}
// Calibrer une machine : 1 série dessus + 1 série aux haltères → ce que vaut vraiment le poids affiché
function CalibCard(p, bw) {
  const list = L.calibratable(db, p.id);
  if (!list.length) return null;
  return Section('Calibrer mes machines', null, [
    h('p', { class: 'hint' }, '40 kg affichés ne valent pas 40 kg partout : ça dépend des poulies et des leviers. Compare une série sur ta machine avec une série en charge libre.'),
    h('div', { class: 'list' }, list.slice(0, 12).map((m) => Row({ img: ExoImg(m.ex, m.v), title: m.ex.name, sub: `${L.variantLabel(m.ex, m.v)}${m.calib ? ` · calibrée le ${fmtDate(m.calib.date)}` : ' · pas calibrée'}`, onclick: () => openCalib(p, m, bw) })))]);
}
const REF_TXT = { haltere: ['aux haltères', 'kg par haltère'], barre: ['à la barre', 'kg, barre comprise'], ez: ['à la barre EZ', 'kg, barre comprise'], pdc: ['au poids du corps', 'kg de lest (− si aide)'] };
function openCalib(p, m, bw) {
  const [refId, eq] = L.CALIB_REF[m.exId], ref = L.getEx(db, refId), rv = { equip: eq };
  const f = { km: m.best?.kg ?? null, rm: m.best?.reps ?? null, kf: eq === 'pdc' ? 0 : null, rf: null };
  const out = h('p', { class: 'calib-out' });
  const ratio = () => (f.km > 0 && f.rm > 0 && f.rf > 0 && f.kf != null ? L.calibRatio(db, m.exId, m.v, f.km, f.rm, f.kf, f.rf, bw) : null);
  const show = () => { const r = ratio(); const eqv = r && (L.totalLoad(m.v, f.km, bw) * r) / (eq === 'haltere' ? 2 : 1);
    out.textContent = r ? `Sur cette machine, ${fmt(f.km, 1)} kg${m.v.uni ? ' par côté' : ''} valent environ ${eq === 'pdc' ? `${fmt(eqv, 1)} kg soulevés, ton corps compris` : `${fmt(eqv, 1)} kg${eq === 'haltere' ? ' par haltère' : ' à la barre'}`}.` : 'Remplis les deux séries, faites avec un effort comparable (proche de l’échec) et 15 reps au plus.'; };
  const num2 = (k, ph) => numInput(f[k] ?? '', (e) => { f[k] = parseNum(e.target.value); show(); }, { placeholder: ph });
  const sh = openSheet('Calibrer', () => [
    h('div', { class: 'calib-pair' }, ExoImg(m.ex, m.v, true), ExoImg(ref, rv, true)),
    h('p', { class: 'label' }, `${m.ex.name} (${L.variantLabel(m.ex, m.v)})`),
    h('div', { class: 'row2' }, Field(m.v.uni ? 'kg par côté' : 'kg affichés', num2('km', '32,5')), Field('Reps', num2('rm', '10'))),
    h('p', { class: 'label' }, `${ref.name} ${REF_TXT[eq][0]}`),
    h('div', { class: 'row2' }, Field(REF_TXT[eq][1], num2('kf', eq === 'pdc' ? '0' : '12')), Field('Reps', num2('rf', '10'))),
    out,
    Btn('Enregistrer', () => {
      const r = ratio();
      if (!r || f.rm > 15 || f.rf > 15) return toast('Vérifie les deux séries (15 reps au plus)');
      db.calib = [...db.calib.filter((c) => !(c.pid === p.id && c.exId === m.exId && c.vk === m.vk)), { pid: p.id, exId: m.exId, vk: m.vk, ratio: r, date: todayISO() }];
      save(); closeSheet(sh); render(); toast('Machine calibrée');
    }, 'primary wide', 'check'),
    m.calib ? Btn('Effacer la calibration', () => { db.calib = db.calib.filter((c) => !(c.pid === p.id && c.exId === m.exId && c.vk === m.vk)); save(); closeSheet(sh); render(); }, 'danger-ghost wide', 'trash') : null,
  ]);
  show();
}
// ---------- Courbes de progression ----------
const PROG_M = { force: ['Force', (x) => x.e1rm, 'kg'], top: ['Charge', (x) => x.top, 'kg'], vol: ['Volume', (x) => x.vol, 'kg'], reps: ['Reps', (x) => x.reps, 'reps'] };
const progDelta = (P) => { const a = P[0].v, b = P.at(-1).v; return a > 0 ? Math.round(((b - a) / a) * 100) : null; };
const DeltaTag = (d) => (d == null ? null : h('span', { class: 'delta ' + (d > 1 ? 'up' : d < -1 ? 'down' : 'flat') }, `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)} %`));
const CMP_COL = ['--lime', '--orange', '--blue', '--violet', '--green'];
function ProgCard(H, ex, v, st, re, edit, all = H) {
  if (!H.length) return null;
  const bw = L.isBW(v), keys = bw ? ['top', 'force', 'reps'] : ['top', 'force', 'vol'];
  const from = st.per === 'all' ? '' : addDays(todayISO(), st.per === '3m' ? -91 : -365);
  const by = new Map();
  for (const x of all) if (x.date >= from) by.set(x.vk, [x, ...(by.get(x.vk) || [])]);
  const cmp = [...by.values()].filter((l) => l.length >= 2 && l[0].e1rm > 0).sort((a, b) => b.length - a.length).slice(0, 5);
  const nv = new Set(all.map((x) => x.vk)).size;
  const head = h('div', { class: 'prog-head' }, h('p', { class: 'label' }, 'Ta progression'),
    nv > 1 ? h('button', { class: 'chip-btn' + (st.cmp ? ' on' : ''), type: 'button', 'aria-pressed': String(!!st.cmp), onclick: () => { st.cmp = !st.cmp; re(); } }, 'Toutes') : null);
  const per = all.length > 3 ? Chips([['3m', '3 mois'], ['1y', '1 an'], ['all', 'Tout']], st.per, (k) => { st.per = k; st.pick = null; re(); }) : null;
  if (st.cmp && nv > 1) {
    const S = cmp.map((l, i) => ({ v: l[0].v, n: l.length, color: cssVar(CMP_COL[i]), dots: true, points: l.map((x) => ({ date: x.date, v: (x.e1rm / l[0].e1rm - 1) * 100 })) }));
    return h('div', { class: 'card tight prog' }, head, per,
      S.length ? [lineChart({ series: S, yFmt: (x) => `${fmt(x, 0)} %` }),
        h('div', { class: 'cmp-leg' }, S.map((s) => h('p', {}, h('i', { style: { background: s.color } }), h('span', {}, `${L.variantLabel(ex, s.v) || L.EQUIP[s.v.equip]} · ${s.n} séances`), DeltaTag(Math.round(s.points.at(-1).v))))),
        h('p', { class: 'hint' }, 'Force estimée, en % depuis la première séance de chaque variante. Il faut deux séances pour qu’une variante apparaisse.')]
        : h('p', { class: 'hint' }, 'Il faut au moins deux séances de la même variante sur cette période.'));
  }
  // La charge d'abord ; au poids du corps sans lest ni aide, les reps
  const m = keys.includes(st.m) ? st.m : bw && H.every((x) => !x.top) ? 'reps' : 'top';
  const S1 = H.filter((x) => x.date >= from).reverse(), [, get, unit] = PROG_M[m];
  const P = S1.map((x) => ({ date: x.date, v: get(x), x }));
  const pick = P[st.pick] || null, best = P.length ? P.reduce((a, x) => (x.v > a.v ? x : a)) : null;
  const flat = m === 'top' && P.length > 1 && P.every((x) => x.v === P[0].v) && P.at(-1).x.e1rm > P[0].x.e1rm * 1.01;
  const lab = { force: bw ? '1RM estimé, poids de corps inclus' : '1RM estimé : charge max sur une rep', top: bw ? 'Lest (+) ou aide (−) la plus favorable' : 'Charge la plus lourde de la séance', vol: 'Charge × reps, toutes séries', reps: 'Total des reps' }[m];
  return h('div', { class: 'card tight prog' }, head,
    Seg(keys.map((k) => [k, PROG_M[k][0]]), m, (k) => { st.m = k; re(); }), per,
    P.length >= 2 ? [
      lineChart({ series: [{ points: P, color: cssVar('--lime'), area: true, dots: true }], yFmt: (x) => fmt(x, m === 'force' || m === 'top' ? 1 : 0), pick: st.pick, onPick: (i) => { st.pick = st.pick === i ? null : i; re(); } }),
      pick ? h('div', { class: 'pick-row' }, h('p', { class: 'prog-pick' }, h('strong', {}, `${fmtDate(pick.date)} : ${fmt(pick.v, 1)} ${unit}`), ` · ${pick.x.sets.map((s) => `${s.band || kgShort(v, s.kg)}×${s.reps}`).join(' · ')}${L.isTired(pick.x.form) ? ' · fatigué' : ''}`),
        edit ? pencil(`Modifier la séance du ${fmtDate(pick.date)}`, () => edit(pick.x), 'icon-btn sm') : null)
        : h('p', { class: 'prog-pick' }, `${fmt(P[0].v, 1)} → ${fmt(P.at(-1).v, 1)} ${unit} en ${P.length} séances `, DeltaTag(progDelta(P)), ` · meilleur : ${fmt(best.v, 1)} (${fmtDate(best.date)})`),
      flat ? h('p', { class: 'hint' }, 'Même charge, mais tes reps montent : regarde Force.') : null,
      h('p', { class: 'hint' }, `${lab}. Touche un point pour voir la séance.`),
    ] : h('p', { class: 'hint' }, st.per === 'all' ? 'La courbe apparaît à la deuxième séance de cette variante.' : 'Pas assez de séances sur cette période.'));
}
const spark = (P) => {
  const a = Math.min(...P.map((x) => x.v)), b = Math.max(...P.map((x) => x.v)), t0 = Date.parse(P[0].date), t1 = Date.parse(P.at(-1).date) || 1;
  const xy = P.map((x, i) => [2 + 60 * (t1 > t0 ? (Date.parse(x.date) - t0) / (t1 - t0) : i / (P.length - 1)), 24 - 20 * (b > a ? (x.v - a) / (b - a) : 0.5)]);
  return h('svg:svg', { viewBox: '0 0 66 28', class: 'spark', 'aria-hidden': 'true' }, [h('svg:path', { d: xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(''), fill: 'none', stroke: cssVar('--lime'), 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), h('svg:circle', { cx: xy.at(-1)[0], cy: xy.at(-1)[1], r: 2.8, fill: cssVar('--lime') })]);
};
function ProgList(p) {
  const keys = new Map();
  for (const w of mine(db.workouts)) for (const it of w.items) keys.set(it.exId + '#' + vkOf(it), it);
  const rows = [...keys.values()].map((it) => { const H = L.exHistory(db, p.id, it.exId, vkOf(it)); return H.length >= 2 ? { it, H, P: [...H].reverse().map((x) => ({ date: x.date, v: x.e1rm })) } : null; }).filter(Boolean)
    .sort((a, b) => b.H[0].date.localeCompare(a.H[0].date) || b.H.length - a.H.length);
  if (!rows.length) return null;
  const list = ui.progAll ? rows : rows.slice(0, 8);
  return Section('Ta progression par exo', null, h('div', { class: 'list' }, list.map(({ it, H, P }) => {
    const ex = L.getEx(db, it.exId);
    return h('button', { class: 'row with-img prog-row', type: 'button', onclick: () => openExerciseDetail(it.exId, vkOf(it)) }, ExoImg(ex, vOf(it)),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, exName(ex, vOf(it))), h('span', { class: 'row-sub' }, [L.variantLabel(ex, vOf(it), true) || L.EQUIP[vOf(it).equip], `${H.length} séances`].join(' · '))), spark(P), DeltaTag(progDelta(P)));
  })), rows.length > 8 && !ui.progAll ? Btn(`Voir les ${rows.length} exos`, () => { ui.progAll = true; render(); }, 'ghost wide small') : null,
    h('p', { class: 'hint' }, 'Force estimée (1RM), de ta première à ta dernière séance de chaque variante.'));
}
function LevelPanel(p) {
  const bw = mine(db.weights).sort(byDate).at(-1)?.kg;
  if (!bw) return [Empty('scale', 'Pèse-toi d’abord : les niveaux se calculent par rapport à ton poids de corps.', Btn('Me peser', openWeigh, 'ghost small', 'scale')), ProgList(p)];
  const prof = L.strengthProfile(db, p.id, bw, p.sex);
  if (!prof.rated) return [Empty('medal', 'Fais une première séance avec des exos de la bibliothèque pour révéler ton polygone.'), ProgList(p)];
  return [
    h('button', { class: 'card lvl-mini', type: 'button', 'aria-label': 'Agrandir le polygone', onclick: () => openSheet('Polygone de force', () => [Radar(prof, openRankHelp)]) },
      h('span', { class: 'rk-big rk-' + prof.overall }, prof.overall),
      h('span', { class: 'lvl-mini-txt' }, h('strong', {}, 'Niveau global'), h('span', { class: 'muted small' }, `${prof.rated}/${prof.zones.length} muscles${prof.prov ? ' · provisoire' : ''}`)),
      Radar(prof, null, true)),
    ProgList(p),
    h('div', { class: 'list' }, prof.zones.map((z) => h('div', { class: 'lvl-row' },
      h('span', { class: 'rk rk-' + (z.rank || 'none') }, z.rank || '–'),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, z.label, z.est ? [' ', h('span', { class: 'tag' }, 'estimé')] : null, z.prov ? [' ', h('span', { class: 'tag' }, 'provisoire')] : null),
        h('span', { class: 'row-sub' }, !z.rank ? 'Pas encore évalué' : z.est ? `Vu seulement sur machine (${z.ex}) : plafonné à B. ${z.canCal ? 'Calibre-la plus bas, ou fais' : 'Fais aussi'} un exo à la barre, aux haltères ou au poids du corps.` : z.next
          ? (z.next.assist ? `${z.next.rank} : 1RM avec au plus ${fmt(L.roundKg(-z.next.kg1rm), 1)} kg d’aide — ${z.ex}` : `${z.next.rank} : 1RM ${fmt(L.roundKg(z.next.kg1rm), 1)} kg ≈ ${fmt(L.roundKg(z.next.kg1rm / (1 + 8 / 30)), 1)} kg × 8 — ${z.ex}`)
          : z.score >= 4 ? `Rang max atteint — ${z.ex}` : `Pour le rang S, il faut aussi un exo polyarticulaire (développé, tirage, squat…)`)),
      z.rank ? h('span', { class: 'lvl-bar' }, h('span', { style: { width: `${((z.score % 1) || (z.score >= 5 ? 1 : 0)) * 100}%` } })) : null))),
    CalibCard(p, bw),
    h('p', { class: 'hint' }, 'Rangs calculés sur les 120 derniers jours, par rapport à ton poids de corps, avec des barèmes indicatifs. Pour chaque muscle, on combine tes meilleurs exos : les polyarticulaires et les charges libres pèsent plus. Une machine non calibrée plafonne à B, un exo d’isolation à A.'),
    Section('Meilleures perfs', null, Records(p)),
  ];
}
// Variante la plus faite ces 3 derniers mois (à égalité ou sans séance récente : la dernière). H : du plus récent au plus ancien
function mainVk(H) {
  const from = addDays(todayISO(), -91), n = new Map();
  for (const x of H) if (x.date >= from) n.set(x.vk, (n.get(x.vk) || 0) + 1);
  let best = H[0]?.vk ?? null;
  for (const [k, c] of n) if (c > (n.get(best) || 0)) best = k;
  return best;
}
const vOf = (it) => L.itemVariant(db, it);
const vkOf = (it) => L.itemVkey(db, it);
function exTitle(it) {
  const ex = L.getEx(db, it.exId);
  const lab = L.variantLabel(ex, vOf(it), true);
  return lab ? `${exName(ex, vOf(it))} (${lab})` : ex.name;
}
// Ligne d'une séance passée + crayon pour la modifier sur place
const pencil = (label, onclick, cls = 'row-edit') => h('button', { class: cls, type: 'button', 'aria-label': label, onclick }, icon('edit', 16));
const editable = (w, row) => h('div', { class: 'row-wrap' }, row, pencil(`Modifier ${w.name || 'la séance'} du ${fmtDate(w.date)}`, () => openEditWorkout(w)));
function WorkoutHistory() {
  const ws = mine(db.workouts).sort(byDateDesc);
  if (!ws.length) return Empty('dumbbell', 'Aucune séance pour l’instant. Lance-toi !');
  return h('div', { class: 'list' }, ws.map((w) => editable(w, Row({ ic: 'dumbbell', tone: 'lime', title: w.name || 'Séance',
    sub: `${fmtDate(w.date)}${L.isTired(w.readiness?.level) ? ' · fatigué' : ''} · ${w.items.map((i) => L.getEx(db, i.exId).name).slice(0, 3).join(', ')}${w.items.length > 3 ? '…' : ''}`,
    right: w.end ? fmtDur((w.end - w.start) / 1000) : null, onclick: () => openWorkoutDetail(w) }))));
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
  const kinds = L.kindTemplates(db, me().id);
  openSheet('Nouvelle séance', () => [
    kinds.length ? [h('p', { class: 'label' }, 'Mes séances types'), h('div', { class: 'list' }, kinds.map((k) => Row({ img: ExoImg(L.getEx(db, k.items[0].exId), vOf(k.items[0])), title: L.KINDS[k.kind],
      sub: `${k.items.length} exos · la dernière : ${fmtDate(k.last)}`, onclick: () => openKind(k) })))] : h('p', { class: 'hint' }, 'Dès ta première séance, l’appli reconnaît si c’est du Push, du Pull ou des Jambes et te la prépare pour la fois suivante.'),
    Btn('Séance vide', () => createWorkout(null), kinds.length ? 'ghost wide' : 'primary wide', 'plus'),
    recent.length ? h('p', { class: 'label mt' }, 'Refaire une séance') : null,
    h('div', { class: 'list' }, recent.map((w) => Row({ ic: 'calendar', tone: 'lime', title: w.name || 'Séance',
      sub: `${fmtDate(w.date)} · ${w.items.map((i) => L.getEx(db, i.exId).name).join(', ')}`, onclick: () => createWorkout(w) }))),
  ]);
}
function openKind(k) {
  const off = new Set();
  openSheet(L.KINDS[k.kind], (sh) => [
    h('p', { class: 'muted small' }, `${L.KIND_SUB[k.kind]}. ${k.count > 1 ? `Tes exos habituels sur les ${k.count} dernières séances` : 'Repris de ta dernière séance'}, avec leurs objectifs du jour. Touche un exo pour le retirer aujourd’hui.`),
    h('div', { class: 'list' }, k.items.map((it, i) => { const ex = L.getEx(db, it.exId), on = !off.has(i);
      return h('button', { class: 'row with-img kind-row' + (on ? '' : ' off'), type: 'button', 'aria-pressed': String(on), onclick: () => { on ? off.add(i) : off.delete(i); sh.refresh(); } },
        ExoImg(ex, vOf(it)), h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, ex.name), h('span', { class: 'row-sub' }, L.variantLabel(ex, vOf(it), true) || ex.muscle)), icon(on ? 'check' : 'plus', 18)); })),
    Btn('Démarrer', () => { const items = k.items.filter((_, i) => !off.has(i)); if (!items.length) return toast('Garde au moins un exercice'); createWorkout({ name: L.KINDS[k.kind], items }); }, 'primary wide', 'play'),
  ], { full: true });
}
// Pendant la saisie d'une séance passée, on ne voit que les séances faites AVANT elle : sinon l'objectif et la
// « dernière fois » viendraient de séances plus récentes.
function histDb() {
  const w = db.activeWorkout;
  return w?.past ? { ...db, workouts: db.workouts.filter((x) => x.date < w.date || (x.date === w.date && x.start < w.start)) } : db;
}
function bigPlanFor(pid, exId, vk, d = db) {
  const H = L.exHistory(d, pid, exId, vk);
  const bp = H.length && db.bigPlans.find((b) => b.pid === pid && b.exId === exId && b.vk === vk);
  return bp && bp.wid === H[0].wid ? bp : null; // seulement s'il a été fait après ta DERNIÈRE séance de cette variante
}
const planTarget = (sets, v = { equip: 'machine' }) => {
  const kgs = [...new Set(sets.map((s) => s.kg))];
  return kgs.length === 1 ? `${sets.length} × ${sets.map((s) => s.reps).join('/')} @ ${L.kgLabel(v, kgs[0])}` : sets.map((s) => `${kgShort(v, s.kg)}×${s.reps}`).join(' · ');
};
// Séries pré-remplies : mode « Surcharge » = objectif du jour (plan du Big, sinon algorithme) ; « Libre » = vides.
// Remplit les séries normales pas encore validées (échauffement et dégressives : on n'y touche pas)
function fillPlan(it, plan) {
  let k = 0;
  for (const s of it.sets) { if (!L.isWork(s)) continue; const q = plan[k++]; if (!s.done) { s.kg = q?.kg ?? null; s.reps = q?.reps ?? null; } }
}
function planSets(pid, exId, n, vk, mode = db.activeWorkout?.mode || db.settings.prefill, ss = false) {
  const d = histDb(), Ha = L.exHistory(d, pid, exId, vk), Hc = Ha.filter((x) => x.ss === ss), H = Hc.length ? Hc : Ha;
  const count = n || H[0]?.sets.length || 3;
  const empty = () => Array.from({ length: count }, () => ({ kg: null, reps: null, rpe: null, done: false }));
  if (mode === 'free') return empty();
  const bp = Hc.length || !Ha.length ? bigPlanFor(pid, exId, vk, d) : null;
  if (bp) return bp.sets.map((s) => ({ kg: s.kg, reps: s.reps, rpe: null, done: false }));
  const sg = L.suggest(d, pid, exId, vk, undefined, ss);
  if (sg.plan) return sg.plan.map((s) => ({ kg: s.kg, reps: s.reps, rpe: null, done: false }));
  return empty();
}
function createWorkout(src) {
  const p = me();
  const mode = db.settings.prefill;
  db.activeWorkout = { id: uid(), pid: p.id, date: todayISO(), start: Date.now(), end: null,
    name: src?.name || `Séance du ${fmtDate(todayISO())}`, notes: '', readiness: null, mode, items: [] };
  db.activeWorkout.items = (src?.items || []).map((it, idx) => {
    const v = vOf(it), n = it.sets.filter(L.isWork).length || 3;
    const typed = (t) => it.sets.filter((s) => s.t === t).map((s) => ({ kg: mode === 'free' ? null : s.kg ?? null, reps: mode === 'free' ? null : s.reps ?? null, rpe: null, done: false, t }));
    return { exId: it.exId, variant: v, sets: [...typed('w'), ...planSets(p.id, it.exId, n, L.vkey(v), mode, L.sharedSuperset(db, src.items, idx)), ...typed('d')], ...(it.group ? { group: it.group } : {}) };
  });
  cleanGroups(db.activeWorkout);
  save(); closeAllSheets();
  ui.tab === 'muscu' ? render() : go('muscu');
  setTimeout(() => openReadiness(db.activeWorkout), 300);
}
// Bascule Surcharge / Libre : ne touche qu'aux séries pas encore validées.
function applyMode(w, mode) {
  w.mode = mode;
  w.items.forEach((it, idx) => fillPlan(it, planSets(w.pid, it.exId, it.sets.filter(L.isWork).length, vkOf(it), mode, L.sharedSuperset(db, w.items, idx))));
  save(); render();
  toast(mode === 'prog' ? 'Objectifs du jour pré-remplis' : 'Mode libre : à toi de saisir');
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
      w.past ? h('p', { class: 'eyebrow lime-t' }, icon('calendar', 13), ` Séance passée · ${fmtDateLong(w.date)} · ${w.dur} min`)
        : h('p', { class: 'eyebrow lime-t' }, h('span', { class: 'live-dot' }), 'En cours · ', h('span', { dataset: { since: String(w.start) } }, fmtDur((Date.now() - w.start) / 1000))),
      h('input', { class: 'title-input', value: w.name, maxLength: 60, 'aria-label': 'Nom de la séance', oninput: (e) => { w.name = e.target.value; save(); } }),
      h('div', { class: 'wk-tools' }, FormChip(w, () => openReadiness(w)),
        db.settings.voice ? h('button', { class: 'voice-fab', type: 'button', 'aria-label': 'Mode vocal', onclick: openVoice }, icon('mic', 18), h('span', {}, 'Vocal')) : null)),
    h('div', { class: 'mode-row' }, Seg([['prog', 'Surcharge'], ['free', 'Libre']], w.mode || 'prog', (m) => { if (m !== w.mode) applyMode(w, m); }),
      h('p', { class: 'hint' }, (w.mode || 'prog') === 'prog' ? 'Séries pré-remplies avec ton objectif du jour : valide ✓ ou corrige.' : 'Champs vides : la colonne « Préc. » te rappelle la dernière fois.')),
    L.isTired(w.readiness?.level) ? h('p', { class: 'tired-note' }, icon('info', 16),
      'Jour de fatigue : vise de maintenir tes charges, sans forcer. Si tu fais moins bien, ce ne sera pas compté comme une régression.') : null,
    w.items.length ? groupedCards(w, (it, i) => ExerciseCard(p, w, it, i)) : Empty('dumbbell', 'Ajoute ton premier exercice.'),
    Btn('Ajouter un exercice', () => openExercisePicker((exId, v) => { w.items.push({ exId, variant: v, sets: planSets(p.id, exId, 0, L.vkey(v)) }); save(); render(); }), 'ghost wide dashed', 'plus'),
    h('textarea', { class: 'input wk-note', rows: 2, maxLength: 1000, value: w.notes || '', placeholder: 'Note de séance (facultatif) : salle, sensations, programme…', 'aria-label': 'Note de séance',
      oninput: (e) => { w.notes = e.target.value; save(); } }),
    h('div', { class: 'wk-foot' }, Btn('Abandonner', cancelWorkout, 'danger-ghost'), Btn(w.past ? 'Enregistrer' : 'Terminer la séance', finishWorkout, 'primary', 'check')),
  ];
}
function ExerciseCard(p, w, it, idx) {
  const ex = L.getEx(db, it.exId);
  const v = vOf(it), vk = L.vkey(v);
  const ss = L.sharedSuperset(db, w.items, idx);
  const d = histDb(), sg = L.suggest(d, p.id, it.exId, vk, undefined, ss);
  const Hall = L.exHistory(d, p.id, it.exId, vk);
  const Hs = Hall.filter((x) => x.ss === ss), H = Hs.length ? Hs : Hall; // même contexte (superset ou non) d'abord
  const best = L.bestE1rm(db, p.id, it.exId, vk); // record : sur tout l'historique
  const doneN = it.sets.filter((s) => s.done).length;
  const changeVariant = () => openVariantSheet(ex, v, (nv) => {
    it.variant = nv;
    fillPlan(it, planSets(p.id, it.exId, it.sets.filter(L.isWork).length, L.vkey(nv), undefined, L.sharedSuperset(db, w.items, idx)));
    save(); render();
  }, { cta: 'Valider' });
  return h('article', { class: 'card ex-card' + (doneN && doneN === it.sets.length ? ' complete' : '') },
    h('div', { class: 'ex-head' },
      h('button', { class: 'img-btn', type: 'button', 'aria-label': `Voir ${ex.name}`, onclick: () => openSheet(ex.name, () => [ExoImg(ex, v, true), h('p', { class: 'muted small' }, `${ex.muscle} · ${L.variantLabel(ex, v)}`), Btn('Historique de l’exercice', () => { closeAllSheets(); openExerciseDetail(it.exId, vk); }, 'ghost wide', 'calendar')]) }, ExoImg(ex, v)),
      h('div', { class: 'ex-title' }, h('h3', {}, exName(ex, v)),
        h('button', { class: 'variant-btn', type: 'button', onclick: changeVariant }, L.variantLabel(ex, v) || L.EQUIP[v.equip], icon('edit', 13)),
        h('p', { class: 'muted small' }, `${ex.repMin}–${ex.repMax} reps${ss ? ' · progression « superset »' : ''}`)),
      w.items.length > 1 ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Déplacer l’exercice', onclick: () => openReorder(w, idx) }, icon('grip')) : null,
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Options de l’exercice', onclick: () => exerciseMenu(w, idx) }, icon('dots'))),
    (() => {
      const bp = bigPlanFor(p.id, it.exId, vk, d);
      return SuggestionCompact(bp ? { kind: 'big', title: 'Plan du Big', target: planTarget(bp.sets, vOf(it)), why: bp.note || 'Préparé par le Big à la fin de ta dernière séance.', algo: sg } : sg, it.exId + vk);
    })(),
    h('div', { class: 'sets' },
      h('div', { class: 'set-row head' }, h('span', {}, '#'),
        h('span', {}, H[0] ? `Préc. ${H[0].date.slice(8)}/${H[0].date.slice(5, 7)}` : 'Précédent'),
        h('span', {}, L.loadShort(v)), h('span', {}, 'Reps'), h('span', {})),
      it.sets.map((s, si) => { const same = (x) => (x.t || '') === (s.t || ''); return SetRow(ex, it, s, si, best, H[0]?.all.filter(same)[it.sets.slice(0, si).filter(same).length], v); })),
    H[0] && L.isTired(H[0].form) ? h('p', { class: 'prev-note' }, icon('info', 13), ' Séance précédente faite fatigué') : null,
    it.note ? h('button', { class: 'ex-note', type: 'button', onclick: () => editNote(it) }, icon('edit', 13), it.note)
      : (() => { const ln = lastNote(p.id, it.exId); return ln ? h('p', { class: 'ex-note old' }, icon('info', 13), `Dernière note : ${ln}`) : null; })(),
    h('div', { class: 'ex-actions' },
      it.note ? null : Btn('Note', () => editNote(it), 'small ghost', 'edit'),
      Btn('Série', () => { const pr = it.sets.at(-1), drop = pr?.t === 'd'; it.sets.push({ kg: drop && pr.kg > 0 ? L.roundTo(pr.kg * 0.8, L.incFor(ex, v.equip)) : pr?.kg ?? null, reps: pr?.reps ?? null, rpe: null, done: false, ...(drop ? { t: 'd' } : {}) }); save(); render(); }, 'small ghost', 'plus'),
      !w.items[idx + 1] || w.items[idx + 1].group !== it.group || !it.group ? Btn('Superset', () => addSuperset(p, w, idx), 'small ghost', 'link') : null,
      Btn('Ressenti', () => { it.ask = !asksFeel(w, it); save(); render(); toast(it.ask ? 'Ressenti demandé après chaque série' : 'Ressenti non demandé pour cet exo'); }, 'small ghost feel-tg' + (asksFeel(w, it) ? ' on' : ''), asksFeel(w, it) ? 'check' : null, { 'aria-pressed': String(!!asksFeel(w, it)) }),
      it.sets.length > 1 ? Btn('Retirer', () => { it.sets.pop(); save(); render(); }, 'small ghost muted-btn') : null));
}
// Choix de la variante : matériel, prise, écartement, unilatéral, machine.
function openVariantSheet(ex, v0, onDone, opts = {}) {
  const v = { ...v0 };
  const machines = L.usedMachines(db, me().id), H0 = L.exHistory(db, me().id, ex.id), usual = H0.find((x) => x.vk === mainVk(H0));
  // Variante jamais faite : on le dit avant de créer une progression à part
  const unusual = () => {
    if (!usual || H0.some((x) => x.vk === L.vkey(L.normVariant(ex, v)))) return null;
    return h('div', { class: 'card tight unusual' }, h('p', {}, icon('info', 16), h('span', {}, h('strong', {}, 'Tu n’as jamais fait cette variante.'), ' Elle aura sa propre progression.')),
      h('button', { class: 'chip-btn', type: 'button', onclick: () => { for (const k of Object.keys(v)) delete v[k]; Object.assign(v, usual.v); sheets.at(-1).refresh(); } }, `Comme d’habitude : ${L.variantLabel(ex, usual.v)}`));
  };
  openSheet(ex.name, (sh) => [
    ExoImg(ex, v, true),
    ex.styles ? [h('p', { class: 'label' }, ex.stylesLabel || 'Position'), Chips(ex.styles.map((s) => [s, L.STYLES[s]]), v.style || ex.styles[0], (x) => { v.style = x; sh.refresh(); }, 'wrap')] : null,
    ex.equips.length > 1 ? [h('p', { class: 'label' }, 'Matériel'), Chips(ex.equips.map((e) => [e, L.EQUIP[e]]), v.equip, (x) => { v.equip = x; sh.refresh(); }, 'wrap')] : null,
    ex.grips ? [h('p', { class: 'label' }, 'Prise'), Seg(ex.grips.map((g) => [g, L.GRIPS[g]]), v.grip || ex.grips[0], (x) => { v.grip = x; sh.refresh(); })] : null,
    ex.widths ? [h('p', { class: 'label' }, 'Écartement'), Seg(Object.entries(L.WIDTHS), v.width || 'normale', (x) => { v.width = x; sh.refresh(); })] : null,
    L.uniOkFor(ex, v.equip) ? h('div', { class: 'card tight toggle-row' },
      h('div', {}, h('strong', {}, 'Charge par côté'), h('p', { class: 'muted small' }, ex.solo && v.equip === 'haltere' ? 'Désactivé : un seul haltère tenu à deux mains. Activé : un bras à la fois, ou un haltère par main' : ex.uniFor ? 'Machine à disques : note les disques d’un seul côté' : ex.muscle === 'Jambes' ? 'Une jambe à la fois, ou disques de chaque côté : note la charge d’un seul côté' : 'Un bras à la fois, ou machine à bras indépendants : note la charge d’un seul côté')),
      h('button', { class: 'switch' + (v.uni ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(!!v.uni), 'aria-label': 'Charge par côté', onclick: () => { v.uni = !v.uni; sh.refresh(); } }, h('span', {}))) : null,
    L.MACHINE_EQUIPS.includes(v.equip) ? (() => {
      const brands = [...new Set([...machines, ...L.MACHINE_BRANDS])];
      const cur = v.machine || '';
      const other = cur && !brands.some((b) => b.toLowerCase() === cur.toLowerCase());
      return [
        h('p', { class: 'label' }, 'Marque (facultatif)'),
        h('div', { class: 'chips wrap' },
          h('button', { class: 'chip-btn' + (!cur && !v.otherOpen ? ' on' : ''), type: 'button', onclick: () => { v.machine = ''; v.otherOpen = false; sh.refresh(); } }, 'Peu importe'),
          brands.map((b) => h('button', { class: 'chip-btn' + (cur.toLowerCase() === b.toLowerCase() ? ' on' : ''), type: 'button', onclick: () => { v.machine = b; v.otherOpen = false; sh.refresh(); } }, b)),
          h('button', { class: 'chip-btn' + (other || v.otherOpen ? ' on' : ''), type: 'button', onclick: () => { v.otherOpen = true; if (!other) v.machine = ''; sh.refresh(); } }, 'Autre…')),
        other || v.otherOpen ? h('input', { class: 'input', value: other ? cur : '', maxLength: 40, placeholder: 'Nom de la marque', autocomplete: 'off', oninput: (e) => { v.machine = e.target.value; } }) : null,
        h('p', { class: 'hint' }, 'Deux machines de marques différentes n’ont pas la même résistance : chacune garde sa propre progression.'),
      ];
    })() : null,
    unusual() || h('p', { class: 'hint' }, 'Chaque variante a sa propre progression, regroupée sous le même exercice.'),
    Btn(opts.cta || 'Ajouter', () => { closeSheet(sh); onDone(L.normVariant(ex, v)); }, 'primary wide', 'check'),
  ]);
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
    last ? h('p', { class: 'sugg-last' }, `Dernière fois (${fmtDate(last.date)}) : `, last.sets.map((s) => `${s.band || kgShort(last.v, s.kg)}×${s.reps}`).join(' · ')) : null);
}
// Glisser le numéro de série pour réordonner (toucher simple = ressenti).
let dragJustEnded = false;
function attachSetDrag(handle, it, si, done = render) {
  let y0 = 0, dragging = false, row = null, rowH = 50, pid = null;
  handle.addEventListener('pointerdown', (e) => { y0 = e.clientY; dragging = false; pid = e.pointerId; row = handle.closest('.set-row'); rowH = (row?.offsetHeight || 44) + 6; });
  handle.addEventListener('pointermove', (e) => {
    if (pid !== e.pointerId || !row) return;
    const dy = e.clientY - y0;
    if (!dragging && Math.abs(dy) > 8) { dragging = true; try { handle.setPointerCapture(pid); } catch { /* */ } row.classList.add('dragging'); }
    if (dragging) { e.preventDefault(); const lim = rowH * it.sets.length; row.style.transform = `translateY(${Math.max(-lim, Math.min(lim, dy))}px)`; }
  });
  const end = (e) => {
    if (pid !== e.pointerId) return;
    pid = null;
    if (!dragging) return;
    const to = Math.max(0, Math.min(it.sets.length - 1, si + Math.round((e.clientY - y0) / rowH)));
    dragging = false; dragJustEnded = true; setTimeout(() => { dragJustEnded = false; }, 60);
    if (to !== si) { const [m] = it.sets.splice(si, 1); it.sets.splice(to, 0, m); save(); navigator.vibrate?.(15); }
    done();
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
// Charge courte : « 40 », « +10 », « −15 », « PDC »
const kgShort = (v, k) => (L.isBW(v) ? (k > 0 ? `+${fmt(k, 2)}` : k < 0 ? `−${fmt(-k, 2)}` : 'PDC') : fmt(k || 0, 2));
// Poids du corps : bouton + (lest) / − (aide : élastique, machine) et valeur sans signe
function BWLoad(s, si, done = render) {
  const neg = s.kg < 0 || (s.kg == null && s.neg) || (s.kg === 0 && s.neg);
  const inp = numInput(s.kg == null ? '' : Math.abs(s.kg), (e) => {
    const n = parseNum(e.target.value);
    s.kg = n == null ? null : (neg ? -Math.abs(n) : Math.abs(n));
    if (n != null) delete s.band;
    save();
  }, { class: 'num', placeholder: '0', 'aria-label': `${neg ? 'Aide' : 'Lest'} en kg, série ${si + 1}` });
  const sign = h('button', { class: 'bw-sign' + (neg ? ' neg' : ''), type: 'button', 'aria-label': neg ? 'Assisté (aide). Toucher pour passer en lesté' : 'Lesté. Toucher pour passer en assisté',
    onclick: () => {
      if (!neg && db.settings.bands.length) return openBandPicker(s, done);
      s.neg = !neg;
      if (s.kg != null) s.kg = s.neg ? -Math.abs(s.kg) : Math.abs(s.kg);
      delete s.band;
      save(); done();
    } }, neg ? '−' : '+');
  return h('div', { class: 'bw-load' + (neg ? ' neg' : '') }, sign, inp, s.band ? h('span', { class: 'bw-band' }, s.band) : null);
}
function openBandPicker(s, done = render) {
  const sh = openSheet('Aide pour cette série', () => [
    h('p', { class: 'hint' }, 'Choisis ton élastique, ou entre l’aide en kg (machine de tractions assistées…).'),
    h('div', { class: 'list' }, db.settings.bands.map((b) => Row({ ic: 'link', tone: 'blue', title: b.name, sub: `aide ≈ ${fmt(b.kg, 1)} kg`,
      onclick: () => { s.kg = -b.kg; s.band = b.name; s.neg = true; save(); closeSheet(sh); done(); } }))),
    Btn('Aide en kg', () => { s.neg = true; if (s.kg != null) s.kg = -Math.abs(s.kg); delete s.band; save(); closeSheet(sh); done(); }, 'ghost wide', 'edit'),
  ]);
}
function SetRow(ex, it, s, si, best, prev, v) {
  const kg = L.isBW(v) ? BWLoad(s, si) : numInput(s.kg, (e) => { s.kg = parseNum(e.target.value); save(); }, { class: 'num', placeholder: '0', 'aria-label': `Charge série ${si + 1}`, enterKeyHint: 'next' });
  const reps = h('input', { class: 'num', inputMode: 'numeric', value: s.reps ?? '', placeholder: '0', autocomplete: 'off', 'aria-label': `Répétitions série ${si + 1}`,
    oninput: (e) => { const n = parseNum(e.target.value); s.reps = n == null ? null : Math.max(0, Math.round(n)); save(); } });
  const f = FEEL.find((x) => x[0] === s.rpe);
  // Numéro = pastille du ressenti (toucher) et poignée pour réordonner (glisser).
  const nb = it.sets.slice(0, si + 1).filter(L.isWork).length;
  const idx = h('button', { class: 'idx-btn' + (s.t ? ' t-' + s.t : '') + (f && s.t !== 'w' ? ' f' + f[0] : ''), type: 'button', 'aria-label': `${s.t ? SET_TYPES[s.t] : 'Série ' + nb}, ressenti : ${f ? f[1] : 'non renseigné'}. Glisser pour déplacer`,
    onclick: (e) => { if (dragJustEnded) { e.preventDefault(); return; } openFeel(s, false, render, { n: si + 1 }); } }, s.t === 'w' ? 'É' : s.t === 'd' ? 'D' : String(nb));
  if (it.sets.length > 1) attachSetDrag(idx, it, si);
  const prevBtn = prev ? h('button', { class: 'prev', type: 'button', 'aria-label': `Séance précédente : ${L.kgLabel(v, prev.kg || 0)} × ${prev.reps}. Toucher pour recopier`,
    onclick: () => { s.kg = prev.kg || 0; s.reps = prev.reps; if (prev.band) s.band = prev.band; else delete s.band; save(); render(); } }, `${prev.band || kgShort(v, prev.kg || 0)} × ${prev.reps}`) : h('span', { class: 'prev none' }, '–');
  return h('div', { class: 'set-row' + (s.done ? ' done' : '') }, idx, prevBtn, kg, reps,
    h('button', { class: 'check' + (s.done ? ' on' : ''), type: 'button', 'aria-label': s.done ? 'Annuler la validation' : 'Valider la série',
      onclick: () => {
        if (!s.done) {
          if (!s.reps) return toast('Indique le nombre de reps');
          s.done = true;
          navigator.vibrate?.(12);
          const w = db.activeWorkout, i = w ? w.items.indexOf(it) : -1, nx = w?.items[i + 1];
          if (it.group && nx && nx.group === it.group) {
            toast(`Enchaîne : ${L.getEx(db, nx.exId).name}`);
            setTimeout(() => document.querySelectorAll('.ex-card')[i + 1]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
          }
          if (asksFeel(w, it) && s.t !== 'w') setTimeout(() => openFeel(s, true, render, { it }), 250);
          const bw = L.bodyWeight(db, me().id);
          const e = L.e1rm(L.totalLoad({ ...v, uni: false, equip: v.equip === 'haltere' ? 'machine' : v.equip }, s.kg, bw), s.reps);
          if (!s.t && best > 0 && e > best + 0.01) toast(`Record ! 1RM estimé ${fmt(e)} kg`, 'pr');
        } else s.done = false;
        save(); render();
      } }, icon('check', 20)));
}
// Ressenti après la série (RPE) : [valeur, libellé, abréviation, explication]
// [valeur, libellé, abréviation, explication, reps en réserve]
const FEEL = [
  [6, 'Facile', 'Facile', 'Encore 4 reps ou plus en réserve', '4+'],
  [7, 'Correct', 'OK', 'Encore 3 reps dans le réservoir', '3'],
  [8, 'Dur', 'Dur', 'Encore 2 reps possibles', '2'],
  [9, 'Très dur', 'T. dur', 'Une seule rep de plus, max', '1'],
  [10, 'À fond', 'Max', 'Impossible d’en faire une de plus (échec)', '0'],
];
const feelLabel = (v) => { const f = FEEL.find((x) => x[0] === v); return f ? `${f[1]} (${f[4]} en réserve)` : undefined; };
const rirToRpe = (r) => (r >= 4 ? 6 : r === 3 ? 7 : r === 2 ? 8 : r === 1 ? 9 : 10);
const SET_TYPES = { w: 'Échauffement', d: 'Dégressive' };
// Demander le ressenti après ✓ ? Réglage propre à l'exo ; au départ : réglage général, et jamais pour une séance passée
const asksFeel = (w, it) => it.ask ?? (w?.past ? false : db.settings.askFeel);
function openFeel(set, auto = false, done = render, { n, it } = {}) {
  const sh = openSheet(auto ? 'Comment tu te sens ?' : `Série ${n || ''} : type et ressenti`.replace('  ', ' '), () => [
    auto ? null : h('p', { class: 'label' }, 'Type de série'),
    Seg([['', 'Normale'], ['w', 'Échauffement'], ['d', 'Dégressive']], set.t || '', (t) => { if (t) set.t = t; else delete set.t; save(); done(); sh.refresh(); }),
    h('p', { class: 'hint' }, set.t === 'w' ? 'Échauffement : noté, mais ne compte ni dans le volume, ni dans les records, ni dans ta progression.' : set.t === 'd' ? 'Dégressive : la descente compte avec la série juste avant, pour une seule série effective. Ton prochain objectif ne change pas.'
      : 'Ton ressenti juste après la série aide l’appli (et le Big) à savoir s’il faut monter la charge ou consolider.'),
    auto || set.t === 'w' ? null : h('p', { class: 'label' }, 'Ressenti (facultatif)'),
    set.t === 'w' ? Btn('OK', () => closeSheet(sh), 'primary wide', 'check') : h('div', { class: 'feel-list' }, FEEL.map(([v, lab, , why, rir]) => h('button', { class: 'feel-opt f' + v + (set.rpe === v ? ' on' : ''), type: 'button',
      onclick: () => { set.rpe = v; save(); closeSheet(sh); done(); } }, h('span', { class: 'feel-dot' }), h('span', { class: 'feel-txt' }, h('strong', {}, lab), h('small', {}, why)),
      h('span', { class: 'feel-rir', 'aria-label': `${rir} reps en réserve` }, rir, h('small', {}, 'RIR'))))),
    set.t === 'w' ? null : h('p', { class: 'hint' }, 'RIR = reps en réserve : combien tu aurais encore pu en faire.'),
    h('div', { class: 'row2' },
      set.rpe != null ? Btn('Effacer', () => { set.rpe = null; save(); closeSheet(sh); done(); }, 'ghost') : Btn(auto ? 'Passer' : 'Annuler', () => closeSheet(sh), 'ghost'),
      auto && it ? Btn('Pas pour cet exo', () => { it.ask = false; save(); closeSheet(sh); done(); toast('Touche « Ressenti » sous l’exo pour le réactiver'); }, 'ghost muted-btn') : null),
  ]);
}
function lastNote(pid, exId) {
  for (const w of mine(db.workouts).sort(byDateDesc)) for (const it of w.items) if (it.exId === exId && it.note) return it.note;
  return null;
}
function editNote(it, done = render) {
  const f = { v: it.note || '' };
  openSheet('Note sur l’exercice', (sh) => {
    const ta = h('textarea', { class: 'input', rows: 4, maxLength: 300, value: f.v, placeholder: 'ex. siège cran 4, prise pouce sous la barre, gêne au coude gauche…', oninput: (e) => { f.v = e.target.value; } });
    setTimeout(() => ta.focus(), 80);
    return [ta, h('p', { class: 'hint' }, 'Visible dans l’historique, rappelée à la prochaine séance, et lue par le Big.'),
      Btn('Enregistrer', () => { const v = f.v.trim().slice(0, 300); if (v) it.note = v; else delete it.note; save(); closeSheet(sh); done(); }, 'primary wide', 'check')];
  });
}
// =============================================================== Mode vocal
// Parle (ou dicte au clavier) : l'appli montre ce qu'elle a compris, tu appliques, tu peux annuler.
let voiceUndo = null;
function voiceTargetIdx(w) {
  if (ui.voiceIdx != null && w.items[ui.voiceIdx]) return ui.voiceIdx;
  const i = w.items.findIndex((it) => it.sets.some((s) => !s.done));
  return i >= 0 ? i : w.items.length - 1;
}
// Applique une liste d'actions à la séance. Ne prétend jamais avoir fait ce qui n'a pas été fait :
// lines = ce qui change vraiment ; warns = ce qui manque ; changed = la séance a-t-elle bougé ?
function applyVoice(w, actions, dry = false) {
  const W2 = dry ? JSON.parse(JSON.stringify(w)) : w;
  const before = JSON.stringify(W2.items);
  const ctx = { idx: voiceTargetIdx(W2), nextSet: 0 };
  const lines = [], warns = [];
  let finish = false, needEx = false;
  const nextSetIdx = (it) => { const i = it.sets.findIndex((s) => !s.done); return i >= 0 ? i : it.sets.length; };
  const ensure = (it, i) => { while (it.sets.length <= i) { const pr = it.sets.at(-1); it.sets.push({ kg: pr?.kg ?? null, reps: pr?.reps ?? null, rpe: null, done: false }); } return it.sets[i]; };
  const nm = (it) => L.getEx(db, it.exId).name;
  const setTxt = (it, s, i) => `${nm(it)} · série ${it.sets.slice(0, i + 1).filter(L.isWork).length} : ${s.reps ?? '?'} reps${s.band ? ` · élastique ${s.band}` : s.kg != null ? ` · ${L.kgLabel(vOf(it), s.kg)}` : ''}${s.rpe ? ` · ${feelLabel(s.rpe)}` : ''}`;
  // valide la série seulement si elle est complète
  const close = (it, s, i) => {
    if (s.kg == null && L.isBW(vOf(it))) s.kg = 0;
    if (!s.reps) { warns.push(`${nm(it)}, série ${i + 1} : il manque les répétitions`); return; }
    if (s.kg == null) { warns.push(`${nm(it)}, série ${i + 1} : il manque la charge (dis « 40 kilos »)`); return; }
    s.done = true;
  };
  const need = () => { needEx = true; warns.push('De quel exercice s’agit-il ? Dis-le, ou choisis-le ci-dessous.'); };
  for (const a of actions) {
    const it = W2.items[ctx.idx];
    if (['p-bench', 'p-incline-db'].includes(a.exId) && a.variant?.equip === 'machine') { a.variant = { ...a.variant, style: a.exId === 'p-bench' ? 'horizontale' : 'inclinee' }; a.exId = 'p-chest-press'; }
    if (a.type === 'undo') continue;
    if (a.type === 'finish') { finish = true; lines.push('Terminer la séance'); continue; }
    if (['addEx', 'goto', 'use', 'superset'].includes(a.type)) {
      const ex = L.getEx(db, a.exId);
      warns.push(...(a.notes || []));
      if (a.guess) warns.push(`« ${ex.name} » : vérifie que c’est bien cet exercice`);
      const same = (x) => x.exId === a.exId && Object.entries(a.variant || {}).every(([k, v]) => L.normVariant(ex, vOf(x))[k] === v);
      const at = a.type === 'goto' || a.type === 'use' ? W2.items.findIndex(same) : -1;
      if (at >= 0) { if (at !== ctx.idx) lines.push(`Passer à ${ex.name}`); ctx.idx = at; continue; }
      const v = L.normVariant(ex, { ...L.lastVariant(db, W2.pid, a.exId), ...(a.variant || {}) });
      const sup = a.type === 'superset' && it;
      const item = { exId: a.exId, variant: v, sets: planSets(W2.pid, a.exId, sup ? it.sets.length : 0, L.vkey(v), W2.mode) };
      const lab = L.variantLabel(ex, v, true);
      lines.push(`${sup ? 'Superset avec' : 'Ajouter'} ${ex.name}${lab ? ` (${lab})` : ''}`);
      if (sup) {
        const g = it.group || Math.random().toString(36).slice(2, 8);
        it.group = g; item.group = g;
        let pos = ctx.idx + 1;
        while (W2.items[pos] && W2.items[pos].group === g) pos++;
        W2.items.splice(pos, 0, item); ctx.idx = pos;
      } else { W2.items.push(item); ctx.idx = W2.items.length - 1; }
      continue;
    }
    if (!it) { if (!needEx) need(); continue; }
    if (a.type === 'note') { it.note = a.text.slice(0, 300); lines.push(`Note sur ${nm(it)} : « ${it.note} »`); continue; }
    if (a.type === 'addSet') { ensure(it, it.sets.length); lines.push(`${nm(it)} · une série de plus`); continue; }
    if (a.type === 'validate') {
      const i = it.sets.findIndex((x) => !x.done);
      if (i < 0) { warns.push(`${nm(it)} : toutes les séries sont déjà validées`); continue; }
      close(it, it.sets[i], i);
      if (it.sets[i].done) lines.push(`${setTxt(it, it.sets[i], i)} ✓`);
      continue;
    }
    if (a.type === 'same') {
      const prev = [...it.sets].reverse().find((x) => x.done);
      if (!prev) { warns.push('« Même chose » : aucune série validée à recopier'); continue; }
      const i = nextSetIdx(it), s = ensure(it, i);
      Object.assign(s, { kg: a.kg ?? prev.kg, reps: a.reps ?? prev.reps, rpe: a.rpe ?? prev.rpe ?? null });
      if (prev.band && a.kg == null) s.band = prev.band; else delete s.band;
      close(it, s, i);
      lines.push(`${setTxt(it, s, i)}${s.done ? ' ✓' : ''}`);
      continue;
    }
    if (a.type === 'set') {
      const v = vOf(it), bw = L.isBW(v), n = Math.min(a.count > 1 ? a.count : 1, 10);
      const from = a.index != null && a.index >= 0 && a.index < 20 ? a.index + it.sets.findIndex((x) => x.t !== 'w' || !it.sets.some(L.isWork)) * (it.sets.length ? 1 : 0) : nextSetIdx(it);
      if (a.bandUnknown) warns.push('Élastique inconnu : enregistre-le dans Réglages → Mes élastiques, ou dis l’aide en kilos');
      for (let k = 0; k < n; k++) {
        const i = from + k, s = ensure(it, i);
        if (a.reps != null) s.reps = Math.max(0, Math.min(100, Math.round(a.reps)));
        if (a.kg != null) { s.kg = bw ? a.kg : Math.abs(a.kg); if (a.band && bw) s.band = a.band; else delete s.band; }
        if (a.rpe) s.rpe = a.rpe;
        close(it, s, i);
        lines.push(`${setTxt(it, s, i)}${s.done ? ' ✓' : ''}`);
      }
    }
  }
  if (!dry) ui.voiceIdx = ctx.idx;
  return { lines, warns: [...new Set(warns)], finish, needEx, changed: JSON.stringify(W2.items) !== before };
}
const VALID_TYPES = ['set', 'same', 'validate', 'addSet', 'addEx', 'goto', 'superset', 'note', 'finish'];
function cleanBigActions(list) {
  const ids = new Set(L.allExercises(db).map((e) => e.id));
  return (Array.isArray(list) ? list : []).slice(0, 12).map((a) => {
    if (!a || !VALID_TYPES.includes(a.type)) return null;
    const o = { type: a.type };
    if (['addEx', 'goto', 'superset'].includes(a.type)) { if (!ids.has(a.exId)) return null; o.exId = a.exId; o.variant = typeof a.variant === 'object' && a.variant ? a.variant : {}; o.guess = true; }
    if (a.type === 'set') {
      const reps = Number(a.reps), kg = Number(a.kg), rpe = Number(a.rpe), idx = Number(a.index);
      if (Number.isFinite(reps) && reps >= 0 && reps <= 100) o.reps = Math.round(reps);
      if (Number.isFinite(kg) && kg >= -150 && kg <= 500) o.kg = L.roundKg(kg);
      if ([6, 7, 8, 9, 10].includes(rpe)) o.rpe = rpe;
      if (Number.isInteger(idx) && idx >= 0 && idx < 20) o.index = idx;
      if (o.reps == null && o.kg == null && o.rpe == null) return null;
    }
    if (a.type === 'note') { if (typeof a.text !== 'string' || !a.text.trim()) return null; o.text = a.text.trim().slice(0, 300); }
    return o;
  }).filter(Boolean);
}
// Bouton micro partagé : enregistre, transcrit, rend le texte. phase : idle → rec → busy
function micControl(st, sh, onText) {
  const finish = async () => {
    if (st.phase !== 'rec' || !st.mic) return;
    const mic = st.mic;
    st.mic = null; st.phase = 'busy'; sh.refresh();
    try { const text = await M.transcribe(mic.stop(), db.settings.accessCode); st.err = ''; onText(text); }
    catch (e) { st.err = e.message || 'Transcription impossible'; }
    if (st.closed) return;
    st.phase = 'idle'; sh.refresh();
  };
  const press = async () => {
    if (st.phase === 'rec') { finish(); return; }
    if (st.phase !== 'idle') return;
    st.phase = 'open'; st.err = '';
    const p = M.startMic({ onEnd: finish, onLevel: (lv, sec) => {
      const el = sh.el?.querySelector('.mic-level span'); if (el) el.style.transform = `scaleX(${Math.min(1, lv * 3).toFixed(2)})`;
      const t = sh.el?.querySelector('.mic-time'); if (t) t.textContent = `${Math.floor(sec)} s`; } });
    sh.refresh();
    try { const mic = await p; if (st.closed) { mic.cancel(); return; } st.mic = mic; st.phase = 'rec'; navigator.vibrate?.(10); }
    catch (e) { st.err = e.message; st.phase = 'idle'; }
    if (!st.closed) sh.refresh();
  };
  const lab = { idle: 'Touche et parle', open: 'Ouverture du micro…', rec: 'Je t’écoute · touche quand tu as fini', busy: 'Je transcris…' }[st.phase];
  return [
    h('button', { class: 'mic-btn' + (st.phase === 'rec' ? ' on' : ''), type: 'button', 'aria-pressed': String(st.phase === 'rec'), 'aria-busy': String(st.phase === 'busy' || st.phase === 'open'), onclick: press },
      icon('mic', 30), h('span', { 'aria-live': 'polite' }, lab),
      st.phase === 'rec' ? h('span', { class: 'mic-level', 'aria-hidden': 'true' }, h('span', {})) : null,
      st.phase === 'rec' ? h('small', { class: 'mic-time muted' }, '0 s') : null),
    st.err ? h('p', { class: 'warn', role: 'alert' }, icon('info', 16), ' ', st.err) : null,
  ];
}
function openVoice() {
  if (!db.activeWorkout) return;
  const st = { text: '', phase: 'idle', mic: null, big: null, bigBusy: false, err: '', closed: false };
  const parse = () => (st.big ? { actions: st.big, unknown: [] } : V.parseCommands(db, st.text, db.settings.bands, { empty: !db.activeWorkout?.items.length }));
  const canMic = M.micSupported() && Y.syncAvailable(db);
  openSheet('Mode vocal', (sh) => {
    const r = parse();
    const undo = r.actions.some((a) => a.type === 'undo');
    const acts = r.actions.filter((a) => a.type !== 'undo');
    const prev = applyVoice(db.activeWorkout, acts, true);
    const ta = h('textarea', { class: 'input voice-ta', rows: 3, value: st.text, placeholder: 'ex. « tractions pronation, série 1, 8 reps, 2 en réserve »',
      'aria-label': 'Ce que tu as dit', oninput: (e) => { st.text = e.target.value; st.big = null; clearTimeout(st.t); st.t = setTimeout(() => {
        if (st.closed) return;
        const el = sh.el.querySelector('.voice-ta'), pos = el?.selectionStart; sh.refresh();
        const e2 = sh.el.querySelector('.voice-ta'); if (e2) { e2.focus({ preventScroll: true }); try { e2.setSelectionRange(pos, pos); } catch { /* */ } }
      }, 600); } });
    return [
      canMic ? micControl(st, sh, (t) => { st.text = st.text.trim() ? `${st.text.trim()}, ${t}` : t; st.big = null; }) : null,
      ta,
      h('p', { class: 'hint' }, canMic ? 'Tu peux corriger le texte, ou dicter avec le micro du clavier.' : 'Dicte avec le micro du clavier de ton téléphone, puis vérifie ci-dessous.'),
      prev.lines.length || undo ? h('div', { class: 'card tight voice-prev' }, h('p', { class: 'label' }, 'Ce que je vais faire'),
        [...(undo ? ['Annuler la dernière commande vocale'] : []), ...prev.lines].map((l) => h('p', { class: 'voice-line' }, icon('check', 14), l))) : null,
      prev.warns.length ? h('div', { class: 'card tight voice-warn' }, prev.warns.map((n) => h('p', { class: 'voice-line warn-t' }, icon('info', 14), n)),
        prev.needEx ? Btn('Choisir l’exercice', () => openExercisePicker((exId, v) => {
          db.activeWorkout.items.push({ exId, variant: v, sets: planSets(db.activeWorkout.pid, exId, 0, L.vkey(v)) });
          ui.voiceIdx = db.activeWorkout.items.length - 1; save(); render(); sh.refresh();
        }), 'ghost wide small', 'dumbbell') : null) : null,
      r.unknown.length ? h('div', { class: 'card tight' }, h('p', { class: 'label' }, 'Je n’ai pas compris'), r.unknown.map((u) => h('p', { class: 'voice-line muted' }, `« ${u} »`)),
        bigReady() ? Btn(st.bigBusy ? 'Le Big réfléchit…' : 'Demander au Big', async () => {
          if (st.bigBusy) return;
          st.bigBusy = true; sh.refresh();
          const w = db.activeWorkout;
          try {
            const list = L.allExercises(db).map((e) => `${e.id} = ${e.name} [${e.equips.join(', ')}]`).join('\n');
            const cur = w.items.map((it, i) => `${i}${i === voiceTargetIdx(w) ? ' (en cours)' : ''} : ${exTitle(it)} — ${it.sets.map((s) => `${s.done ? '✓' : '·'}${s.kg ?? '?'}×${s.reps ?? '?'}`).join(' ')}`).join('\n') || 'aucun exercice';
            const a = await C.raw({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: 'claude-haiku-5-5', system: C.VOICE_SYSTEM, task: 'voice', max_tokens: 2000,
              content: `Exercices disponibles :\n${list}\n\nSéance en cours :\n${cur}\n\nPhrase : « ${st.text} »`, signal: AbortSignal.timeout?.(30000) });
            const j = JSON.parse(a.slice(a.indexOf('{'), a.lastIndexOf('}') + 1));
            st.big = cleanBigActions(j.actions);
            if (!st.big.length) { st.big = null; toast('Le Big n’a pas compris non plus : reformule'); }
          } catch (e) { toast(/JSON|Unexpected/.test(e.message || '') ? 'Le Big a mal répondu : réessaie' : e.message || 'Le Big est injoignable'); }
          st.bigBusy = false; if (!st.closed) sh.refresh();
        }, 'ghost wide small', 'sparkles') : null) : null,
      h('div', { class: 'row2' },
        Btn('Effacer', () => { st.mic?.cancel(); st.mic = null; st.phase = 'idle'; st.text = ''; st.big = null; st.err = ''; sh.refresh(); }, 'ghost'),
        Btn(prev.finish ? 'Appliquer et terminer' : 'Appliquer', () => {
          if (st.phase !== 'idle') return toast('Termine d’abord l’enregistrement');
          if (!st.text.trim()) return toast('Parle ou écris d’abord');
          // on relit le texte au moment du toucher (il a pu changer depuis le dernier affichage)
          const now = parse(), undo = now.actions.some((a) => a.type === 'undo'), acts = now.actions.filter((a) => a.type !== 'undo');
          const chk = applyVoice(db.activeWorkout, acts, true);
          if (!undo && !chk.changed && !chk.finish) { sh.refresh(); return toast(chk.needEx ? 'Dis aussi le nom de l’exercice' : 'Rien à appliquer : regarde ce qui manque au-dessus'); }
          if (undo) {
            if (!voiceUndo || JSON.parse(voiceUndo).id !== db.activeWorkout.id) { if (!acts.length) return toast('Rien à annuler'); }
            else { db.activeWorkout = JSON.parse(voiceUndo); voiceUndo = null; }
          }
          let res = { lines: [], finish: false };
          if (acts.length) { const snap = JSON.stringify(db.activeWorkout); res = applyVoice(db.activeWorkout, acts); voiceUndo = snap; }
          const back = voiceUndo;
          save(); closeSheet(sh); render();
          navigator.vibrate?.([12, 40, 12]);
          if (res.finish) { setTimeout(finishWorkout, 300); return; }
          toast(!acts.length ? 'Dernière commande annulée' : res.lines.length > 1 ? `${res.lines.length} changements faits` : res.lines[0], '',
            acts.length ? { label: 'Annuler', fn: () => { if (!db.activeWorkout) return; db.activeWorkout = JSON.parse(back); voiceUndo = null; save(); render(); } } : null);
        }, 'primary', 'check')),
      h('details', { class: 'card tight' }, h('summary', {}, 'Exemples de phrases'),
        h('div', { class: 'stack small' }, [
          '« Tractions pronation, série 1, 8 reps, 2 en réserve » (l’ordre n’a pas d’importance)',
          '« 8 reps 40 kilos, 7 reps 40 kilos » · « Squat, 3 séries de 8 à 100 kilos »',
          '« Même chose » · « Valide » · « Ajoute une série » · « Annule »',
          '« Superset avec élévations latérales » · « Passe aux dips »',
          '« 8 reps lesté de 10 » · « 15 kilos d’aide » · « Élastique rouge »',
          '« Note : siège cran 4 » · « Termine la séance »',
        ].map((t) => h('p', { class: 'muted' }, t)))),
    ];
  }, { onClose: () => { st.closed = true; clearTimeout(st.t); st.mic?.cancel(); } });
}
// Réglages : le vocal reste éteint tant qu'un essai n'a pas réussi SUR CE TÉLÉPHONE
function VoiceCard(sh) {
  const on = db.settings.voice;
  return h('div', { class: 'toggle-row card tight' }, h('div', {}, h('h3', {}, 'Mode vocal ', h('span', { class: 'tag' }, 'bêta')),
    h('p', { class: 'muted small' }, on ? 'Bouton « Vocal » affiché pendant la séance' : 'Éteint. Un essai du micro est demandé avant de l’activer.')),
    h('button', { class: 'switch' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': 'Mode vocal',
      onclick: () => { if (on) { db.settings.voice = false; S.save(); render(); sh.refresh(); } else openVoiceTest(() => sh.refresh()); } }, h('span', {})));
}
function openVoiceTest(done) {
  const st = { phase: 'idle', mic: null, err: '', closed: false, heard: '', relay: null };
  const enable = (sh) => { db.settings.voice = true; S.save(); closeSheet(sh); render(); done(); toast('Mode vocal activé'); };
  const s = openSheet('Essai du mode vocal', (sh) => {
    const r = st.heard ? V.parseCommands(db, st.heard, db.settings.bands, { empty: true }) : null;
    const good = r && r.actions.some((a) => a.exId === 'p-pullup') && r.actions.some((a) => a.type === 'set' && a.reps === 8);
    return [
      h('p', {}, 'Dis cette phrase, normalement, téléphone à 30 cm :'),
      h('p', { class: 'voice-say' }, '« Tractions pronation, série 1, 8 reps, 2 en réserve »'),
      !M.micSupported() ? h('p', { class: 'warn' }, icon('info', 16), ' Ce navigateur ne donne pas accès au micro.')
        : st.relay === null ? h('p', { class: 'big-loading' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')), 'Vérification du relais…')
          : st.relay !== true ? h('p', { class: 'warn' }, icon('info', 16), ' ', st.relay)
            : micControl(st, sh, (t) => { st.heard = t; }),
      st.heard ? h('div', { class: 'card tight' }, h('p', { class: 'label' }, 'J’ai entendu'), h('p', {}, `« ${st.heard} »`),
        h('p', { class: 'voice-line' + (good ? '' : ' warn-t') }, icon(good ? 'check' : 'info', 14), good ? 'Tout est compris. Tu peux l’activer.' : 'Pas exactement ça : réessaie, plus près du téléphone.')) : null,
      good ? Btn('Activer le mode vocal', () => enable(sh), 'primary wide', 'check') : null,
      h('details', { class: 'card tight' }, h('summary', {}, 'Sans ce micro : la dictée du clavier'),
        h('div', { class: 'stack' }, h('p', { class: 'muted small' }, 'Tu dictes avec le micro du clavier de ton téléphone, l’appli comprend la phrase de la même façon.'),
          Btn('Activer avec la dictée du clavier', () => enable(sh), 'ghost wide small'))),
      h('p', { class: 'hint' }, 'Ta voix est envoyée à ton relais Cloudflare pour être transcrite, puis oubliée : ni l’appli ni le relais ne la gardent.'),
    ];
  }, { onClose: () => { st.closed = true; st.mic?.cancel(); } });
  if (M.micSupported()) M.sttReady(db.settings.accessCode).then(() => { st.relay = true; }, (e) => { st.relay = e.message; }).then(() => { if (!st.closed) s.refresh(); });
}

// =============================================================== Séances passées
function openPastSession() {
  if (db.activeWorkout && db.activeWorkout.pid === me().id) return toast('Termine d’abord la séance en cours');
  openSheet('Ajouter une séance passée', () => [
    h('p', { class: 'hint' }, 'Pour une séance oubliée, ou pour reprendre tes anciens carnets.'),
    h('div', { class: 'list' },
      Row({ ic: 'edit', tone: 'lime', title: 'À la main', sub: 'Choisis la date, puis saisis comme une séance normale', onclick: () => openPastManual() }),
      Row({ ic: 'file', tone: 'violet', title: 'Importer un texte ou un fichier', sub: 'Note iPhone, Samsung Notes, fichier .txt / .md', onclick: () => openImport('text') }),
      Row({ ic: 'camera', tone: 'violet', title: 'Importer une photo', sub: 'Carnet manuscrit ou capture d’écran (le Big transcrit)', onclick: () => openImport('photo') })),
  ]);
}
function openPastManual() {
  const f = { date: addDays(todayISO(), -1), time: '18:00', dur: 60 };
  openSheet('Séance passée', (sh) => [
    h('div', { class: 'row2' },
      Field('Date', h('input', { class: 'input', type: 'date', value: f.date, max: todayISO(), onchange: (e) => { f.date = e.target.value; } })),
      Field('Heure de début', h('input', { class: 'input', type: 'time', value: f.time, onchange: (e) => { f.time = e.target.value; } }))),
    Field('Durée (min)', numInput(f.dur, (e) => { f.dur = parseNum(e.target.value); })),
    Btn('Commencer la saisie', () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date > todayISO()) return toast('Choisis une date passée');
      const start = new Date(`${f.date}T${/^\d{2}:\d{2}$/.test(f.time) ? f.time : '18:00'}`).getTime();
      const p = me();
      db.activeWorkout = { id: uid(), pid: p.id, date: f.date, start, end: null, name: `Séance du ${fmtDate(f.date)}`, notes: '', readiness: null, mode: 'free', items: [],
        past: true, dur: Math.max(5, Math.min(600, Math.round(f.dur || 60))) };
      save(); closeAllSheets();
      ui.tab === 'muscu' ? render() : go('muscu');
      toast('Ajoute tes exercices, valide les séries puis « Enregistrer »');
    }, 'primary wide', 'right'),
  ]);
}
// ---------- Import (texte, fichier, photo) ----------
async function fileToJpegB64(file, max = 1600) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.82);
  return { b64: url.split(',')[1], url };
}
function openImport(mode, kind = 'fonte') {
  const run = kind === 'run';
  const st = { text: '', imgs: [], busy: false };
  const go2 = async (sh) => {
    if (mode === 'text' && K.isCarnet(st.text)) return importCarnet(st.text);
    if (st.busy) return;
    if (mode === 'text' && !st.text.trim()) return toast('Colle du texte ou choisis un fichier');
    if (mode === 'photo' && !st.imgs.length) return toast('Ajoute une photo');
    if (!bigReady()) {
      if (mode === 'photo') return toast('Le Big doit être connecté pour lire une photo');
      if (run) {
        const R = V.parseRuns(st.text);
        if (!R.length) return toast('Rien reconnu : connecte le Big, ou écris « 12/11 : 4x60 m 7,8 7,7 7,9 7,8 »');
        closeSheet(sh); openRunReview(R, 'local'); return;
      }
      const sessions = V.parseLog(db, st.text);
      if (!sessions.length) return toast('Rien reconnu : connecte le Big, ou une ligne par exo (ex. « DC 3x8 60kg »)');
      closeSheet(sh); openImportReview(sessions.map((x) => ({ ...x, source: x.src.join('\n') })), 'local');
      return;
    }
    st.busy = true; sh.refresh();
    try {
      const content = mode === 'photo'
        ? [...st.imgs.map((i) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: i.b64 } })), { type: 'text', text: 'Transcris toutes les séances visibles sur ces images.' }]
        : `Transcris ce carnet :\n\n${st.text.slice(0, 40000)}`;
      const a = await C.raw({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: db.settings.aiModel, system: (run ? C.IMPORT_RUN_SYSTEM : C.IMPORT_SYSTEM)(new Date().getFullYear()),
        content, max_tokens: 12000, task: run ? 'importrun' : 'import', signal: AbortSignal.timeout?.(120000) });
      if (run && !a.includes('"sessions"')) throw new Error('Ton relais ne sait pas encore lire les courses : mets à jour worker.js (v1.10)');
      const j = JSON.parse(a.slice(a.indexOf('{'), a.lastIndexOf('}') + 1));
      if (run) {
        const R = cleanRunImport(j.sessions);
        if (!R.length) throw new Error('Aucune sortie trouvée' + (typeof j.remarques === 'string' && j.remarques ? ` : ${j.remarques.slice(0, 160)}` : ''));
        closeSheet(sh); openRunReview(R, mode, st.imgs.map((i) => i.url), typeof j.remarques === 'string' ? j.remarques.slice(0, 400) : '');
        return;
      }
      const sessions = (Array.isArray(j.sessions) ? j.sessions : []).slice(0, 60).map((s) => ({
        date: typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && !isNaN(Date.parse(s.date)) ? s.date : null,
        name: typeof s.name === 'string' ? s.name.slice(0, 60) : '',
        items: (Array.isArray(s.items) ? s.items : []).slice(0, 30).map((it) => {
          const nm = typeof it?.name === 'string' ? it.name.slice(0, 80) : '';
          const m = nm ? V.matchExercise(db, nm) : null;
          const ex = m ? L.getEx(db, m.exId) : null;
          const sets = (Array.isArray(it?.sets) ? it.sets : []).slice(0, 15).map((x) => {
            const num = (v) => (v == null || v === '' ? NaN : Number(v));
            const kg = num(x?.kg), reps = num(x?.reps), rir = num(x?.rir);
            return { kg: Number.isFinite(kg) && kg >= -150 && kg <= 600 ? L.roundKg(kg) : null, reps: Number.isInteger(reps) && reps > 0 && reps <= 100 ? reps : null,
              rpe: Number.isInteger(rir) && rir >= 0 && rir <= 10 ? V.rirToRpe(rir) : null, doubt: x?.doute === true || !Number.isFinite(kg) || !Number.isInteger(reps) };
          });
          return { exId: m?.exId || null, name: nm, variant: ex ? V.nameVariant(nm, m, ex) : {}, sets, guess: !m || m.score < 1, note: typeof it?.note === 'string' ? it.note.slice(0, 300) : '' };
        }).filter((it) => it.name || it.sets.length),
      })).filter((s) => s.items.length);
      if (!sessions.length) throw new Error('Aucune séance trouvée' + (j.remarques ? ` : ${String(j.remarques).slice(0, 160)}` : ''));
      closeSheet(sh);
      openImportReview(sessions.map((s) => ({ ...s, source: mode === 'text' ? st.text : '' })), mode, st.imgs.map((i) => i.url), typeof j.remarques === 'string' ? j.remarques.slice(0, 400) : '');
    } catch (e) { toast(e.message && !/JSON|Unexpected/.test(e.message) ? e.message : 'Le Big n’a pas pu lire ce carnet : réessaie'); }
    st.busy = false; sh.refresh?.();
  };
  openSheet(mode === 'photo' ? 'Importer une photo' : 'Importer un texte', (sh) => [
    mode === 'text' ? [
      h('textarea', { class: 'input', rows: 9, value: st.text, placeholder: run ? '12/11 sprint\n4x60 m 7,8 7,7 7,9 7,8 repos 3 min\n\n15/11 footing 8,5 km en 45:30\n…' : '12/03 Push\nDC barre 3x8 60kg\nDips lest 10 : 8, 7, 6\n…', 'aria-label': 'Texte du carnet', oninput: (e) => { st.text = e.target.value; } }),
      h('label', { class: 'btn ghost wide small file-btn' }, icon('file', 16), 'Choisir un fichier (.txt, .md)',
        h('input', { type: 'file', accept: '.txt,.md,text/plain,text/markdown', class: 'sr-only', onchange: async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          if (f.size > 500000) return toast('Fichier trop gros (500 Ko max)');
          st.text = (await f.text()).slice(0, 40000); sh.refresh(); } })),
      h('p', { class: 'hint' }, bigReady() ? 'Le Big transcrit tout, même un texte en vrac. Tu vérifies avant d’enregistrer.' : run ? 'Sans le Big : une date par séance, puis « 4x60 m 7,8 7,7 » ou « 8,5 km en 45:30 ».' : 'Sans le Big : une ligne par exo (« DC barre 3x8 60kg », « Tractions 8/7/6 ») et une ligne de date (« 12/03 Push ») par séance.'),
    ] : [
      h('label', { class: 'btn ghost wide file-btn' }, icon('camera', 18), st.imgs.length ? 'Ajouter une autre photo' : 'Prendre ou choisir une photo',
        h('input', { type: 'file', accept: 'image/*', class: 'sr-only', onchange: async (e) => {
          const f = e.target.files?.[0]; if (!f) return;
          if (st.imgs.length >= 3) return toast('3 photos maximum à la fois');
          try { st.imgs.push(await fileToJpegB64(f)); sh.refresh(); } catch { toast('Photo illisible'); } } })),
      st.imgs.length ? h('div', { class: 'thumbs' }, st.imgs.map((i, k) => h('div', { class: 'thumb' }, h('img', { src: i.url, alt: `Photo ${k + 1}` }),
        h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Retirer la photo', onclick: () => { st.imgs.splice(k, 1); sh.refresh(); } }, icon('x', 14))))) : null,
      h('p', { class: 'hint' }, 'Bien à plat, bien éclairée, 3 photos max. La photo est envoyée au Big via ton relais pour être lue, puis oubliée : rien n’est gardé.'),
    ],
    Btn(st.busy ? 'Le Big lit ton carnet…' : 'Lire et vérifier', () => go2(sh), 'primary wide', 'sparkles'),
  ]);
}
// Écran de vérification : rien n'est enregistré avant validation
function openImportReview(sessions, mode, imgs = [], remarks = '') {
  const pid = me().id;
  const T = sessions.map((x) => ({ date: x.date, name: x.name || '', keep: true, open: false, items: x.items.filter((it) => it.exId).map((it) => ({ exId: it.exId, variant: L.normVariant(L.getEx(db, it.exId), it.variant || {}), src: it.name, guess: !!it.guess, note: it.note || undefined,
    sets: it.sets.map((q) => ({ kg: q.kg, reps: q.reps, rpe: q.rpe || null, done: true, ...(q.doubt || q.reps == null ? { doubt: true } : {}) })) })), miss: x.items.filter((it) => !it.exId) }));
  // Déjà enregistrée ? Même jour et au moins la moitié des exos en commun
  const twin = (x) => { const same = db.workouts.filter((w) => w.pid === pid && w.date === x.date), ids = new Set(x.items.map((it) => it.exId)); return { same, dup: same.find((w) => ids.size && w.items.filter((it) => ids.has(it.exId)).length > ids.size / 2) }; };
  for (const x of T) if (twin(x).dup) x.keep = false;
  const todo = (x) => (x.date && x.date <= todayISO() ? 0 : 1) + x.miss.length + x.items.reduce((a, it) => a + (it.guess ? 1 : 0) + it.sets.filter((q) => !(q.reps > 0)).length, 0);
  T.forEach((x) => { x.open = x.keep && todo(x) > 0; });
  if (T.length === 1) T[0].open = true;
  const all = () => T.filter((x) => x.keep).flatMap((x) => x.items);
  // Cette variante a-t-elle déjà une progression ?
  const Tag = (it, re) => {
    const vk = vkOf(it), H = L.exHistory(db, pid, it.exId), h0 = H.find((x) => x.vk === vk), ex = L.getEx(db, it.exId), out = [];
    if (it.src) out.push(h('p', { class: 'imp-src' }, `« ${it.src} »`));
    if (it.guess) out.push(h('button', { class: 'chip-btn need', type: 'button', onclick: () => { it.guess = false; re(); } }, 'Pas sûr de l’exo : c’est le bon'));
    if (h0) out.push(h('p', { class: 'imp-tag ok' }, icon('check', 13), `Déjà suivi · ${fmtDate(h0.date)} : ${h0.sets[0].band || L.kgLabel(h0.v, h0.top)} × ${h0.sets[0].reps}`));
    else {
      const n = all().filter((x) => x.exId === it.exId && vkOf(x) === vk).length;
      out.push(h('p', { class: 'imp-tag new' }, icon('plus', 13), n > 1 ? `Nouvelle progression · ${n} fois dans cet import` : 'Nouvelle progression'));
      const cnt = {}; for (const x of H) cnt[x.vk] = (cnt[x.vk] || 0) + 1;
      const usual = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], uv = usual && H.find((x) => x.vk === usual).v;
      if (uv) out.push(h('button', { class: 'chip-btn', type: 'button', onclick: () => { const old = { exId: it.exId, vk }; it.variant = { ...uv }; it.from = old; re(); } }, `Comme d’habitude : ${L.variantLabel(ex, uv, true) || L.EQUIP[uv.equip]}`));
    }
    const o = it.from, more = o ? all().filter((x) => x !== it && x.exId === o.exId && vkOf(x) === o.vk) : [];
    if (more.length) out.push(h('button', { class: 'chip-btn go', type: 'button', onclick: () => { for (const x of more) { x.exId = it.exId; x.variant = { ...it.variant }; x.guess = false; } delete it.from; re(); toast(`${more.length} autre${more.length > 1 ? 's' : ''} corrigé${more.length > 1 ? 's' : ''}`); } }, `Changer aussi les ${more.length} autres`.replace('les 1 autres', 'l’autre')));
    return out;
  };
  const sh = openSheet('Vérifie avant d’enregistrer', (sh) => {
    const re = () => sh.refresh(), kept = T.filter((x) => x.keep), left = kept.reduce((a, x) => a + todo(x), 0);
    return [
      h('p', { class: 'hint' }, `${T.length} séance${T.length > 1 ? 's' : ''} trouvée${T.length > 1 ? 's' : ''}${mode === 'local' ? ' (lecture sans le Big)' : ' par le Big'}. Touche une séance pour l’ouvrir. Rien n’est enregistré avant ta validation.`),
      remarks ? h('p', { class: 'warn' }, icon('info', 16), ' ', remarks) : null,
      imgs.length ? h('div', { class: 'thumbs' }, imgs.map((u, k) => h('div', { class: 'thumb' }, h('img', { src: u, alt: `Photo ${k + 1}` })))) : null,
      T.map((x) => {
        const n = todo(x), { same, dup } = twin(x), nb = x.items.reduce((a, it) => a + it.sets.length, 0);
        return h('div', { class: 'imp-w' + (x.keep ? '' : ' off') + (x.open ? ' open' : '') },
          h('div', { class: 'imp-bar' },
            h('button', { class: 'imp-open', type: 'button', 'aria-expanded': String(x.open), onclick: () => { x.open = !x.open; re(); } },
              h('span', { class: 'imp-chev' }, icon('right', 16)),
              h('span', { class: 'row-main' }, h('strong', {}, `${x.date ? fmtDate(x.date) : 'Date ?'} · ${x.name || 'Séance'}`),
                h('small', {}, `${x.items.length} exo${x.items.length > 1 ? 's' : ''} · ${nb} série${nb > 1 ? 's' : ''} · ${x.items.map((it) => L.getEx(db, it.exId).name).slice(0, 3).join(', ')}`))),
            !x.keep ? h('span', { class: 'tag' }, dup ? 'déjà là' : 'ignorée') : n ? h('span', { class: 'tag yellow' }, `${n} à voir`) : h('span', { class: 'tag green' }, 'ok'),
            h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': x.keep ? 'Ignorer cette séance' : 'Reprendre cette séance', onclick: () => { x.keep = !x.keep; re(); } }, icon(x.keep ? 'trash' : 'plus', 15))),
          dup ? h('p', { class: 'warn' }, icon('info', 16), ` Tu as déjà « ${dup.name} » ce jour-là, avec presque les mêmes exos. Touche + pour l’ajouter quand même.`) : same.length && x.keep ? h('p', { class: 'hint' }, `Tu as aussi « ${same[0].name} » ce jour-là.`) : null,
          x.open ? h('div', { class: 'imp-body' },
            h('div', { class: 'row2' },
              Field('Date', h('input', { class: 'input' + (x.date ? '' : ' need'), type: 'date', value: x.date || '', max: todayISO(), 'aria-label': 'Date de la séance', onchange: (e) => { x.date = e.target.value || null; re(); } })),
              Field('Nom', h('input', { class: 'input', value: x.name, maxLength: 60, placeholder: 'Facultatif', 'aria-label': 'Nom de la séance', oninput: (e) => { x.name = e.target.value; } }))),
            x.items.map((it, i) => EditExCard(x, it, i, re, { tag: Tag(it, re), onVar: (old) => { it.guess = false; it.from = old; } })),
            x.miss.map((m, k) => h('div', { class: 'card tight imp-miss' }, h('p', {}, h('strong', {}, `« ${m.name} »`), ' : exo non reconnu'),
              h('p', { class: 'muted small' }, m.sets.map((q) => `${q.kg ?? '?'}×${q.reps ?? '?'}`).join(' · ') || 'aucune série lue'),
              h('div', { class: 'row2' }, Btn('Choisir l’exo', () => openExercisePicker((exId, v) => { x.items.push({ exId, variant: v, src: m.name, note: m.note || undefined, sets: m.sets.map((q) => ({ kg: q.kg, reps: q.reps, rpe: q.rpe || null, done: true })) }); x.miss.splice(k, 1); re(); }, { title: m.name, cta: 'Choisir' }), 'small ghost', 'edit'),
                Btn('Retirer', () => { x.miss.splice(k, 1); re(); }, 'small ghost', 'trash')))),
            h('div', { class: 'row2' }, Btn('Ajouter un exo', () => openExercisePicker((exId, v) => { x.items.push({ exId, variant: v, sets: [{ kg: null, reps: null, rpe: null, done: true }] }); re(); }), 'small ghost', 'plus'),
              x.items.length > 1 ? Btn('Ordre', () => openReorder(x, -1, re), 'small ghost', 'grip') : null)) : null);
      }),
      left ? h('p', { class: 'warn' }, icon('info', 16), ` ${left} point${left > 1 ? 's' : ''} à voir. Une série sans reps ne sera pas enregistrée.`) : null,
      Btn(`Enregistrer ${kept.length} séance${kept.length > 1 ? 's' : ''}`, async () => {
        if (!kept.length) return toast('Aucune séance à enregistrer');
        const noDate = kept.find((x) => !x.date || x.date > todayISO());
        if (noDate) { noDate.open = true; re(); return toast('Ajoute la date de chaque séance'); }
        const nm = kept.find((x) => x.miss.length);
        if (nm) { nm.open = true; re(); return toast('Choisis l’exo non reconnu (ou retire-le)'); }
        const lost = kept.reduce((a, x) => a + x.items.reduce((b, it) => b + it.sets.filter((q) => !(q.reps > 0)).length, 0), 0);
        if (lost && !(await confirmSheet(`${lost} série${lost > 1 ? 's' : ''} sans reps : elle${lost > 1 ? 's' : ''} ne ser${lost > 1 ? 'ont' : 'a'} pas enregistrée${lost > 1 ? 's' : ''}. Continuer ?`, 'Continuer'))) return;
        const before = gameSnapshot(pid);
        let n = 0;
        for (const x of kept) {
          const w = { items: x.items.map((it) => { const v = vOf(it); return { exId: it.exId, variant: v, sets: it.sets.filter((q) => q.reps > 0).map(({ doubt, ...q }) => ({ ...q, kg: q.kg == null ? (L.isBW(v) ? 0 : null) : L.isBW(v) ? q.kg : Math.abs(q.kg) })), ...(it.group ? { group: it.group } : {}), ...(it.note ? { note: it.note } : {}) }; }).filter((it) => it.sets.length) };
          if (!w.items.length) continue;
          cleanGroups(w);
          const start = new Date(`${x.date}T18:00`).getTime();
          db.workouts.push({ id: uid(), pid, date: x.date, start, end: start + 3600e3, name: x.name.trim() || `Séance du ${fmtDate(x.date)}`, notes: 'Importée', readiness: null, items: w.items });
          n++;
        }
        save(); scheduleSync(2000);
        logProgress(pid, before, gameSnapshot(pid));
        closeAllSheets(); ui.muscuSub = 'hist'; ui.tab === 'muscu' ? render() : go('muscu');
        toast(`${n} séance${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''}`);
      }, 'primary wide', 'check'),
    ];
  }, { full: true });
}

function exerciseMenu(w, idx) {
  const it = w.items[idx];
  const ex = L.getEx(db, it.exId);
  const sh = openSheet(ex.name, () => [h('div', { class: 'list' },
    Row({ ic: 'edit', title: 'Changer de variante', sub: L.variantLabel(ex, vOf(it)), onclick: () => { closeSheet(sh); document.querySelectorAll('.ex-card')[idx]?.querySelector('.variant-btn')?.click(); } }),
    idx < w.items.length - 1 && !(it.group && w.items[idx + 1].group === it.group) ? Row({ ic: 'link', tone: 'lime', title: 'Enchaîner avec l’exo suivant (superset)',
      onclick: () => { const g = it.group || w.items[idx + 1].group || Math.random().toString(36).slice(2, 8); it.group = g; w.items[idx + 1].group = g; cleanGroups(w); save(); closeSheet(sh); render(); } }) : null,
    it.group ? Row({ ic: 'x', title: 'Sortir du superset', onclick: () => { delete it.group; cleanGroups(w); save(); closeSheet(sh); render(); } }) : null,
    w.items.length > 1 ? Row({ ic: 'grip', title: 'Déplacer dans la séance', onclick: () => { closeSheet(sh); openReorder(w); } }) : null,
    Row({ ic: 'calendar', title: 'Historique de l’exercice', onclick: () => { closeSheet(sh); openExerciseDetail(it.exId, vkOf(it)); } }),
    Row({ ic: 'edit', title: 'Modifier l’exercice (nom, matériels, prises)', onclick: () => { closeSheet(sh); openExerciseEditor(it.exId); } }),
    Row({ ic: 'trash', tone: 'red', title: 'Retirer de la séance', onclick: () => { w.items.splice(idx, 1); cleanGroups(w); save(); closeSheet(sh); render(); } }))]);
}
// ---------- Supersets ----------
function cleanGroups(w) {
  w.items.forEach((it, i) => {
    if (!it.group) return;
    const prev = w.items[i - 1], next = w.items[i + 1];
    if (prev?.group !== it.group && next?.group !== it.group) delete it.group;
  });
}
function addSuperset(p, w, idx) {
  openExercisePicker((exId, v) => {
    const it = w.items[idx];
    const g = it.group || Math.random().toString(36).slice(2, 8);
    it.group = g;
    let at = idx + 1;
    while (w.items[at] && w.items[at].group === g) at++;
    const nx = { exId, variant: v, group: g, sets: [] };
    w.items.splice(at, 0, nx);
    nx.sets = planSets(p.id, exId, it.sets.filter(L.isWork).length, L.vkey(v), undefined, L.sharedSuperset(db, w.items, at));
    save(); render();
  });
}
// Réordonner les exos en glissant. Un superset bouge en bloc ; on peut aussi changer l'ordre à l'intérieur.
function openReorder(w, focus = -1, done = render) {
  const sh = openSheet('Ordre des exercices', () => {
    const blocks = [];
    w.items.forEach((it) => { const b = blocks.at(-1); if (b && it.group && b[0].group === it.group) b.push(it); else blocks.push([it]); });
    const put = (bl) => { w.items.splice(0, w.items.length, ...bl.flat()); cleanGroups(w); save(); done(); sh.refresh(); };
    const move = (i, to) => { to = Math.max(0, Math.min(blocks.length - 1, to)); if (to === i) return sh.refresh(); const [m] = blocks.splice(i, 1); blocks.splice(to, 0, m); navigator.vibrate?.(15); put(blocks); };
    return [
      h('p', { class: 'hint' }, 'Maintiens la poignée et glisse. Un superset se déplace en bloc.'),
      h('div', { class: 'reorder' }, blocks.map((b, i) => {
        const ex = L.getEx(db, b[0].exId);
        const grip = h('button', { class: 'grip', type: 'button', 'aria-label': `Déplacer ${b.map((x) => L.getEx(db, x.exId).name).join(' et ')}, position ${i + 1} sur ${blocks.length}. Flèches haut et bas au clavier`,
          onkeydown: (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); move(i, i + (e.key === 'ArrowUp' ? -1 : 1)); } } }, icon('grip', 22));
        const row = h('div', { class: 're-row' + (b.some((x) => w.items.indexOf(x) === focus) ? ' on' : '') }, ExoImg(ex, vOf(b[0])),
          h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, b.map((x) => L.getEx(db, x.exId).name).join(' + ')),
            h('span', { class: 'row-sub' }, b.length > 1 ? groupName(b.length) : L.variantLabel(ex, vOf(b[0]), true) || ex.muscle)),
          b.length > 1 ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Inverser l’ordre dans le superset', onclick: () => { blocks[i] = [...b.slice(1), b[0]]; put(blocks); } }, icon('repeat', 18)) : null, grip);
        attachBlockDrag(grip, row, i, blocks.length, move);
        return row;
      })),
      Btn('OK', () => closeSheet(sh), 'primary wide', 'check'),
    ];
  });
}
function attachBlockDrag(handle, row, i, n, move) {
  let y0 = 0, H = 74, pid = null, to = i;
  const shift = () => [...row.parentElement.children].forEach((r, k) => { if (r === row) return; r.style.transform = k > i && k <= to ? `translateY(${-H}px)` : k < i && k >= to ? `translateY(${H}px)` : ''; });
  handle.addEventListener('pointerdown', (e) => { y0 = e.clientY; pid = e.pointerId; to = i; H = row.offsetHeight + 8; try { handle.setPointerCapture(pid); } catch { /* */ } row.classList.add('dragging'); e.preventDefault(); });
  handle.addEventListener('pointermove', (e) => {
    if (pid !== e.pointerId) return;
    e.preventDefault();
    const dy = Math.max(-H * i, Math.min(H * (n - 1 - i), e.clientY - y0));
    row.style.transform = `translateY(${dy}px)`;
    const t = Math.max(0, Math.min(n - 1, i + Math.round(dy / H)));
    if (t !== to) { to = t; shift(); navigator.vibrate?.(8); }
  });
  const end = (e) => { if (pid !== e.pointerId) return; pid = null; row.classList.remove('dragging'); move(i, e.type === 'pointercancel' ? i : to); };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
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
// ---------- Gamification : fin de séance ----------
function gameSnapshot(pid) {
  const st = G.playerStats(db, pid);
  return { total: st.total, ledger: st.ledger, lvl: G.level(st.total), ach: st.ach };
}
function fanfare() {
  navigator.vibrate?.([60, 40, 60, 40, 180]); // Android ; iPhone ne permet pas la vibration aux applis web
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.11;
      o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      o.start(t); o.stop(t + 0.34);
    });
    setTimeout(() => ctx.close?.(), 1200);
  } catch { /* son indisponible */ }
}
const Confetti = () => h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 22 }, (_, i) =>
  h('i', { style: { left: `${(i * 4.6 + (i % 3) * 7) % 100}%`, animationDelay: `${(i % 7) * 0.08}s`, '--c': ['var(--lime)', 'var(--orange)', 'var(--blue)', 'var(--violet)'][i % 4] } })));
// Bloc XP + succès (affiché dans le récap de séance / sortie)
function GainBlock(before, after, id) {
  const e = after.ledger.find((x) => x.id === id);
  const up = after.lvl.n > before.lvl.n, won = after.ach.filter((a) => a.ok && !before.ach.find((b) => b.id === a.id)?.ok);
  return h('div', { class: 'xp-card card' },
    Confetti(),
    h('p', { class: 'xp-big' }, `+${(e?.xp || 0) + won.reduce((a, x) => a + x.xp, 0)} XP`),
    h('div', { class: 'xp-parts' }, [...(e?.parts || []), ...won.map((a) => [`Succès : ${a.name}`, a.xp])].map(([lab, n]) => h('div', { class: 'np-row' }, h('span', {}, lab), h('strong', {}, `+${n}`)))),
    LevelBar(after.lvl, up));
}
// Succès et niveaux gagnés → boîte de notifications (cloche en haut)
function logProgress(pid, before, after) {
  const t = Date.now();
  const log = db.settings.achLog;
  const has = (id) => log.some((x) => x.id === id && (x.pid || pid) === pid);
  for (const a of after.ach) if (a.ok && !before.ach.find((b) => b.id === a.id)?.ok && !has(a.id)) log.push({ id: a.id, t, pid });
  for (let n = before.lvl.n + 1; n <= after.lvl.n; n++) if (!has('lvl-' + n)) log.push({ id: 'lvl-' + n, t, pid });
  db.settings.achLog = log.slice(-200);
  markAchSeen();
}
const myNotifs = (pid) => db.settings.achLog.filter((x) => (x.pid || pid) === pid);
function BellBtn(p) {
  const n = myNotifs(p.id).filter((x) => x.t > db.settings.notifSeenAt).length;
  return h('button', { class: 'bell', type: 'button', 'aria-label': n ? `Notifications, ${n} nouvelle${n > 1 ? 's' : ''}` : 'Notifications', onclick: openNotifs },
    icon('bell', 21), n ? h('span', { class: 'bell-badge' }, String(Math.min(n, 9))) : null);
}
function openNotifs() {
  const p = me();
  const seenAt = db.settings.notifSeenAt;
  const ach = G.achievements(db, p.id);
  const list = [...myNotifs(p.id)].reverse();
  db.settings.notifSeenAt = Date.now(); save(); render();
  openSheet('Notifications', () => [
    list.length ? h('div', { class: 'list' }, list.map((x) => {
      const lvl = x.id.startsWith('lvl-') ? Number(x.id.slice(4)) : null;
      const a = lvl ? null : ach.find((y) => y.id === x.id);
      if (!lvl && !a) return null;
      const d = new Date(x.t).toISOString().slice(0, 10);
      return h('div', { class: 'notif' + (x.t > seenAt ? ' new' : '') },
        h('span', { class: 'ach-ic on' }, icon(lvl ? 'up' : a.ic, 18)),
        h('span', { class: 'notif-main' },
          h('strong', {}, lvl ? `Niveau ${lvl} atteint · ${G.levelTitle(lvl)}` : `Succès débloqué : ${a.name}`),
          h('small', {}, `${lvl ? 'Continue comme ça.' : a.desc} · ${relDay(d).toLowerCase()}`)));
    })) : Empty('bell', 'Rien pour l’instant. Tes succès et tes passages de niveau arriveront ici.'),
    Btn('Voir tous les succès', () => { closeAllSheets(); openAchievements(); }, 'ghost wide', 'medal'),
  ]);
}
function LevelBar(lvl, up = false) {
  return h('div', { class: 'lvl-block' },
    up ? h('span', { class: 'tag green lvl-up' }, 'Niveau supérieur !') : null,
    h('div', { class: 'xp-row' }, h('strong', {}, `Niveau ${lvl.n} · ${lvl.title}`), h('span', { class: 'muted small' }, `${lvl.xp} / ${lvl.to} XP`)),
    h('span', { class: 'xp-track' }, h('span', { style: { width: `${Math.round(lvl.pct * 100)}%` } })));
}
function keepWon() { const p = me(); if (p) p.won = G.achievements(db, p.id).filter((a) => a.ok && G.KEEP_ACH.includes(a.id)).map((a) => a.id); }
function markAchSeen() { keepWon(); db.settings.achSeen = G.achievements(db, me().id).filter((a) => a.ok).map((a) => a.id); S.save(); }
async function finishWorkout() {
  const w = db.activeWorkout;
  const items = w.items.map((it) => ({ exId: it.exId, variant: vOf(it), sets: it.sets.filter((s) => s.done && s.reps > 0), ...(it.group ? { group: it.group } : {}), ...(it.note ? { note: it.note } : {}) })).filter((it) => it.sets.length);
  if (!items.length) {
    if (await confirmSheet('Aucune série validée (bouton ✓). Abandonner la séance ?', 'Abandonner', true)) { db.activeWorkout = null; save(); render(); }
    return;
  }
  const before = gameSnapshot(w.pid);
  const prs = [];
  const bw = L.bodyWeight(db, w.pid);
  for (const it of items) {
    const vk = L.vkey(it.variant);
    const prev = L.bestE1rm(db, w.pid, it.exId, vk);
    const v = it.variant;
    const now = Math.max(0, ...it.sets.filter(L.isWork).map((s) => L.e1rm(L.totalLoad({ ...v, uni: false, equip: v.equip === 'haltere' ? 'machine' : v.equip }, s.kg, bw), s.reps)));
    if (prev > 0 && now > prev + 0.01) prs.push({ name: exTitle(it), now, d: now - prev });
  }
  const done = { ...w, items, end: w.past ? w.start + (w.dur || 60) * 60000 : Date.now() };
  delete done.past; delete done.dur;
  delete done.mode;
  cleanGroups(done);
  db.workouts.push(done);
  db.activeWorkout = null; rest = null;
  save(); render();
  const after = gameSnapshot(w.pid);
  logProgress(w.pid, before, after);
  fanfare();
  const sets = items.reduce((a, it) => a + L.effSets(it.sets), 0);
  scheduleSync(2000);
  if (bigReady()) runDebrief(done);
  const legSets = items.reduce((a, it) => a + (['quadris', 'ischios', 'mollets'].includes(L.zoneOf(L.getEx(db, it.exId))) ? L.effSets(it.sets) : 0), 0);
  const ck = celebKind({ before, after, prs: prs.length, legs: legSets, tired: L.isTired(done.readiness?.level) });
  summarySheet = openSheet('Séance terminée', () => [
    BigCelebration(ck, { lvl: after.lvl.n, n: prs.length }),
    h('div', { class: 'grid3' },
      Stat({ label: 'Durée', value: fmtDur((done.end - done.start) / 1000), tone: 'lime' }),
      Stat({ label: 'Volume', value: fmt(workoutVolume(done) / 1000, 2), unit: 't', tone: 'lime' }),
      Stat({ label: 'Séries', value: String(sets), tone: 'lime' })),
    GainBlock(before, after, done.id),
    prs.length ? Section('Nouveaux records', null, h('div', { class: 'list' }, prs.map((r) =>
      h('div', { class: 'pr-row' }, icon('trophy', 18), h('span', {}, r.name), h('strong', {}, `${fmt(r.now)} kg`), h('small', {}, `${fmtSigned(r.d)} kg`))))) : null,
    bigReady() ? DebriefCard(done, 'fin') : null,
    Btn('Fermer', () => closeSheet(), 'primary wide'),
  ], { onClose: () => { summarySheet = null; } });
}
// ---------- Bilan du Big ----------
let summarySheet = null;
const debriefState = {}; // wid -> { status: 'loading' | 'error', err }
function refreshDebrief() { summarySheet?.refresh(); sheets.forEach((s) => { if (s !== summarySheet && s.body.querySelector('.big-card')) s.refresh(); }); if (ui.tab === 'coach' || (ui.tab === 'muscu' && !db.activeWorkout)) render(); }
// Bilan du Big : une ligne, on touche pour l'ouvrir
function DebriefLine(recentOnly) {
  const w = mine(db.workouts).sort((a, b) => b.date.localeCompare(a.date) || b.start - a.start)[0];
  if (!w) return null;
  const d = db.debriefs.find((x) => x.wid === w.id), st = debriefState[w.id]?.status;
  if (recentOnly ? w.date < addDays(todayISO(), -1) || (!d && !st) : !d && !bigReady()) return null;
  const txt = st === 'loading' ? 'Le Big analyse ta séance…' : st === 'error' ? 'Bilan pas arrivé : réessayer' : !d ? 'Demander le bilan au Big' : `Bilan · ${w.name || 'Séance'}`;
  return h('button', { class: 'big-line', type: 'button', onclick: () => openSheet('Bilan du Big', () => [DebriefCard(w, true)], { full: !!d }) }, BigAv('sm'), h('span', {}, txt), icon('right', 17));
}
async function runDebrief(w) {
  if (!bigReady() || debriefState[w.id]?.status === 'loading') return;
  debriefState[w.id] = { status: 'loading' };
  refreshDebrief();
  try {
    const a = await C.ask({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: db.settings.aiModel, tone: db.settings.bigTone,
      ctx: C.buildContext(db, w.pid, bigExtra(w.pid)), q: C.debriefQuestion(db, w), signal: AbortSignal.timeout?.(90000) });
    const { md, plans } = C.parseDebrief(a, db, w);
    db.debriefs = [{ pid: w.pid, wid: w.id, date: todayISO(), a: md.slice(0, 20000) }, ...db.debriefs.filter((d) => d.wid !== w.id)].slice(0, 30);
    for (const pl of plans) {
      if (L.exHistory(db, w.pid, pl.exId, pl.vk)[0]?.wid !== w.id) continue; // refait depuis : le plan le plus récent reste
      db.bigPlans = db.bigPlans.filter((b) => !(b.pid === w.pid && b.exId === pl.exId && b.vk === pl.vk));
      db.bigPlans.push({ pid: w.pid, exId: pl.exId, vk: pl.vk, wid: w.id, date: todayISO(), sets: pl.sets, note: pl.note });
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
  const plans = w.items.map((it) => ({ it, bp: db.bigPlans.find((b) => b.wid === w.id && b.exId === it.exId && b.vk === vkOf(it) && b.pid === w.pid) })).filter((x) => x.bp);
  const md = d ? C.renderMarkdown(d.a) : null;
  if (md && !full) md.classList.add('clamp');
  return h('div', { class: 'card big-card' },
    h('div', { class: 'big-card-head' }, BigAv('sm'),
      h('div', {}, h('strong', {}, 'Bilan · ' + (w.name || 'Séance')), h('p', { class: 'muted small' }, relDay(w.date) + (plans.length ? ' · prochaine séance prête' : '')))),
    st?.status === 'loading' ? h('p', { class: 'big-loading' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')), 'Le Big analyse ta séance…') : null,
    st?.status === 'error' ? [h('p', { class: 'warn' }, icon('info', 16), ' ', st.err), Btn('Réessayer', () => runDebrief(w), 'ghost wide', 'sparkles')] : null,
    d?.old && !st ? [h('p', { class: 'warn' }, icon('info', 16), ' Bilan fait avant ta modification : les chiffres ont changé.'), bigReady() ? Btn('Refaire le bilan (1 question)', () => runDebrief(w), 'ghost wide', 'sparkles') : null] : null,
    md,
    md && !full ? h('button', { class: 'link small', type: 'button', onclick: () => openSheet('Bilan du Big', () => [DebriefCard(w, true)], { full: true }) }, 'Lire tout le bilan') : null,
    !d && !st ? (bigReady() ? Btn('Demander le bilan au Big', () => runDebrief(w), 'ghost wide', 'sparkles') : h('p', { class: 'hint' }, 'Connecte le Big pour recevoir un bilan après chaque séance.')) : null,
    d && !d.old && !st && full && bigReady() ? h('button', { class: 'link small', type: 'button', onclick: () => runDebrief(w) }, 'Refaire le bilan (1 question)') : null,
    plans.length ? h('div', { class: 'next-plan' }, h('p', { class: 'label' }, icon('flag', 13), ' Prochaine séance'),
      plans.map(({ it, bp }) => h('div', { class: 'np-row' }, h('span', {}, exTitle(it)), h('strong', {}, planTarget(bp.sets, vOf(it)))))) : null,
    plans.length && full !== 'fin' && !db.activeWorkout ? Btn('Lancer la prochaine séance', () => createWorkout(w), 'primary wide', 'play') : null);
}
function openWorkoutDetail(w, after = null) {
  const sh = openSheet(w.name || 'Séance', () => [
    h('p', { class: 'muted' }, `${fmtDateLong(w.date)}${w.end ? ' · ' + fmtDur((w.end - w.start) / 1000) : ''} · ${fmt(workoutVolume(w) / 1000, 2)} t soulevées`),
    FormChip(w, () => openReadiness(w, () => sh.refresh())),
    w.items.map((it) => h('div', { class: 'card tight' }, h('h3', {}, exTitle(it), it.group ? h('span', { class: 'tag' }, 'superset') : null),
      h('p', { class: 'sets-inline' }, it.sets.filter((s) => s.done).map((s) => h('span', { class: 'pill' + (s.t ? ' soft' : '') }, `${s.t ? SET_TYPES[s.t] + ' ' : ''}${s.band ? 'élastique ' + s.band : L.kgLabel(vOf(it), s.kg)} × ${s.reps}${s.rpe ? ` · ${feelLabel(s.rpe)}` : ''}`))),
      it.note ? h('p', { class: 'ex-note old' }, icon('edit', 13), it.note) : null)),
    w.notes ? h('div', { class: 'card tight' }, h('p', { class: 'label' }, 'Note de séance'), h('p', {}, w.notes)) : null,
    Btn('Modifier la séance', () => { closeSheet(sh); openEditWorkout(w, { after }); }, 'ghost wide', 'edit'),
    h('div', { class: 'row2 mt' },
      Btn('Supprimer', async () => { if (await confirmSheet('Mettre cette séance à la corbeille ? Tu pourras la restaurer pendant 30 jours (Réglages → Corbeille).', 'Supprimer', true)) { toTrash('w', w); closeSheet(sh); render(); after?.(); } }, 'danger-ghost', 'trash'),
      (db.activeWorkout ? null : Btn('Refaire', () => createWorkout(w), 'primary', 'play'))),
  ]);
}
// Un exo modifiable (séance passée ou import) : image, variante, séries, note
function EditExCard(w, it, i, re, { tag = null, onVar = null, need = false } = {}) {
  const ex = L.getEx(db, it.exId), v = vOf(it);
  return h('div', { class: 'card tight edit-ex' },
    h('div', { class: 'ex-head' }, ExoImg(ex, v),
      h('div', { class: 'ex-title' }, h('h3', {}, exName(ex, v)),
        L.hasOptions(ex) ? h('button', { class: 'variant-btn', type: 'button', onclick: () => openVariantSheet(ex, v, (nv) => { const old = { exId: it.exId, vk: vkOf(it) }; it.variant = nv; onVar?.(old); re(); }, { cta: 'Valider' }) }, L.variantLabel(ex, v) || L.EQUIP[v.equip], icon('edit', 13)) : null,
        it.group ? h('p', { class: 'muted small' }, 'superset') : null),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Retirer ${ex.name}`, onclick: () => { w.items.splice(i, 1); cleanGroups(w); re(); } }, icon('trash', 18))),
    tag ? h('div', { class: 'imp-tags' }, tag) : null,
    h('div', { class: 'sets' }, it.sets.map((s, si) => {
      const nb = it.sets.slice(0, si + 1).filter(L.isWork).length, fe = FEEL.find((x) => x[0] === s.rpe);
      const idx = h('button', { class: 'idx-btn' + (s.t ? ' t-' + s.t : '') + (fe && s.t !== 'w' ? ' f' + fe[0] : ''), type: 'button', 'aria-label': `Série ${si + 1} : type et ressenti`, onclick: () => { if (!dragJustEnded) openFeel(s, false, re, { n: si + 1 }); } }, s.t === 'w' ? 'É' : s.t === 'd' ? 'D' : String(nb));
      if (it.sets.length > 1) attachSetDrag(idx, it, si, re);
      return h('div', { class: 'set-row edit' + (s.doubt ? ' doubt' : '') }, idx,
        L.isBW(v) ? BWLoad(s, si, re) : numInput(s.kg, (e) => { s.kg = parseNum(e.target.value); delete s.doubt; }, { class: 'num', placeholder: '0', 'aria-label': `Charge série ${si + 1}` }),
        h('input', { class: 'num', inputMode: 'numeric', value: s.reps ?? '', placeholder: 'reps', autocomplete: 'off', 'aria-label': `Répétitions série ${si + 1}`, oninput: (e) => { delete s.doubt; const n = parseNum(e.target.value); s.reps = n == null ? null : Math.max(0, Math.round(n)); } }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Supprimer la série ${si + 1}`, onclick: () => { it.sets.splice(si, 1); re(); } }, icon('x', 16)));
    })),
    h('p', { class: 'hint' }, `${L.loadShort(v)} · reps`),
    h('div', { class: 'ex-actions' },
      Btn('Série', () => { const pr = it.sets.at(-1); it.sets.push({ kg: pr?.kg ?? null, reps: pr?.reps ?? null, rpe: null, done: true, ...(pr?.band ? { band: pr.band } : {}) }); re(); }, 'small ghost', 'plus'),
      Btn('Changer d’exo', () => openExercisePicker((exId, nv) => { const old = { exId: it.exId, vk: vkOf(it) }; it.exId = exId; it.variant = nv; onVar?.(old); re(); }, { title: 'Remplacer par…', cta: 'Remplacer' }), 'small ghost', 'repeat'),
      Btn(it.note ? 'Modifier la note' : 'Note', () => editNote(it, re), 'small ghost', 'edit')),
    it.note ? h('p', { class: 'ex-note old' }, icon('edit', 13), it.note) : null);
}
// ---------- Modifier une séance déjà faite (on travaille sur une copie) ----------
function openEditWorkout(w0, o = {}) {
  const w = JSON.parse(JSON.stringify(w0));
  w.items.forEach((it) => { it.variant = vOf(it); it.from = { exId: it.exId, vk: vkOf(it) }; it.sets = it.sets.filter((s) => s.done); });
  const f = { dur: w.end ? Math.max(1, Math.round((w.end - w.start) / 60000)) : 60, all: false };
  let one = w.items[o.only] || null; // ouvert depuis un exo : lui seul, le reste replié
  const sig = () => JSON.stringify([w.name, w.date, f.dur, w.notes, w.items]);
  const s0 = sig();
  let ok = false;
  const re = () => sh.refresh();
  const sh = openSheet('Modifier la séance', () => {
    const moved = w.items.filter((it) => it.from && (it.from.exId !== it.exId || it.from.vk !== vkOf(it)));
    const others = moved.reduce((a, it) => a + L.countHistory(db, w.pid, it.from, w.id), 0);
    if (one && !w.items.includes(one)) one = null;
    const FixAll = () => h('div', { class: 'card tight toggle-row' },
        h('div', {}, h('strong', {}, 'Corriger aussi les autres séances'), h('p', { class: 'muted small' }, `${moved.map((it) => { const e0 = L.getEx(db, it.from.exId), e1 = L.getEx(db, it.exId); return e0.id === e1.id ? `${e1.name} → ${L.variantLabel(e1, vOf(it), true)}` : `${e0.name} → ${e1.name}`; }).join(', ')} : ${others} autre${others > 1 ? 's' : ''} fois`)),
        h('button', { class: 'switch' + (f.all ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(f.all), 'aria-label': 'Corriger aussi les autres séances', onclick: () => { f.all = !f.all; re(); } }, h('span', {})));
    const foot = [
      moved.length && others ? FixAll() : null,
      h('div', { class: 'row2 mt' }, Btn('Annuler', () => closeSheet(sh), 'ghost'), Btn('Enregistrer', saveIt, 'primary', 'check')),
    ];
    if (one) return [
      h('p', { class: 'muted' }, `${w.name || 'Séance'} · ${fmtDateLong(w.date)}`),
      EditExCard(w, one, w.items.indexOf(one), re),
      w.items.length > 1 ? Btn(`Voir toute la séance (${w.items.length} exos)`, () => { one = null; re(); }, 'ghost wide small', 'down') : Btn('Nom, date et durée', () => { one = null; re(); }, 'ghost wide small', 'edit'),
      foot,
    ];
    return [
      Field('Nom', h('input', { class: 'input', value: w.name, maxLength: 60, oninput: (e) => { w.name = e.target.value; } })),
      h('div', { class: 'row2' },
        Field('Date', h('input', { class: 'input', type: 'date', value: w.date, max: todayISO(), onchange: (e) => { w.date = e.target.value; } })),
        Field('Durée (min)', numInput(f.dur, (e) => { f.dur = parseNum(e.target.value); }))),
      w.items.map((it, i) => EditExCard(w, it, i, re)),
      h('div', { class: 'row2' },
        Btn('Ajouter un exo', () => openExercisePicker((exId, v) => { w.items.push({ exId, variant: v, sets: [{ kg: null, reps: null, rpe: null, done: true }] }); re(); }), 'ghost', 'plus'),
        w.items.length > 1 ? Btn('Ordre', () => openReorder(w, -1, re), 'ghost', 'grip') : null),
      Field('Note de séance', h('textarea', { class: 'input', rows: 2, maxLength: 1000, value: w.notes || '', oninput: (e) => { w.notes = e.target.value; } })),
      foot,
    ];
  }, { full: true, onClose: () => { if (!ok && sig() !== s0) toast('Modifications non enregistrées', '', { label: 'Reprendre', fn: () => openEditWorkout.resume(w0, w, f, { ...o, only: one ? w.items.indexOf(one) : undefined }) }); } });
  function saveIt() {
    const items = w.items.map((it) => ({ ...it, sets: it.sets.filter((s) => s.reps > 0).map((s) => ({ ...s, kg: s.kg ?? 0, done: true })) })).filter((it) => it.sets.length);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w.date) || w.date > todayISO()) return toast('Choisis une date passée');
    if (!items.length) return toast('Garde au moins une série avec des reps');
    const cur = db.workouts.find((x) => x.id === w.id);
    if (!cur) return toast('Cette séance n’existe plus');
    const undo = histSnapshot(), before = gameSnapshot(w.pid);
    const moves = f.all ? items.filter((it) => it.from && (it.from.exId !== it.exId || it.from.vk !== vkOf(it))).map((it) => [it.from, { exId: it.exId, variant: vOf(it) }]) : [];
    // même heure, nouvelle date
    const t = new Date(cur.start), d = new Date(`${w.date}T00:00`);
    d.setHours(t.getHours(), t.getMinutes(), t.getSeconds());
    const next = { ...cur, name: w.name.trim() || 'Séance', date: w.date, notes: w.notes || '', start: d.getTime(), end: d.getTime() + Math.max(1, Math.min(600, Math.round(f.dur || 60))) * 60000,
      items: items.map(({ from, ...it }) => it) };
    cleanGroups(next);
    db.workouts = db.workouts.map((x) => (x.id === w.id ? next : x));
    // Le Big : son bilan parlait des anciens chiffres, son plan partait des anciennes séries
    if (JSON.stringify(cur.items) !== JSON.stringify(next.items)) {
      db.bigPlans = db.bigPlans.filter((b) => b.wid !== w.id);
      const g = db.debriefs.find((x) => x.wid === w.id);
      if (g) g.old = true;
    }
    let n = 0;
    for (const [a, b] of moves) n += L.moveHistory(db, w.pid, a, b);
    ok = true; closeSheet(sh);
    logProgress(w.pid, before, gameSnapshot(w.pid));
    save(); render(); o.after?.();
    toast(n ? `Séance modifiée, ${n} autre${n > 1 ? 's' : ''} corrigée${n > 1 ? 's' : ''}` : 'Séance modifiée', '', { label: 'Annuler', fn: () => { histRestore(undo); o.after?.(); toast('Modification annulée'); } });
  }
  return { w, f, re, focus: (i) => { one = w.items[i] || null; } };
}
openEditWorkout.resume = (w0, w, f, o) => { const e = openEditWorkout(w0, o); Object.assign(e.w, w); Object.assign(e.f, f); e.focus(o?.only); e.re(); };
const HIST_KEYS = ['workouts', 'activeWorkout', 'bigPlans', 'debriefs', 'calib', 'customEx', 'exPrefs'];
const histSnapshot = () => JSON.stringify(Object.fromEntries(HIST_KEYS.map((k) => [k, db[k]])));
function histRestore(j) { const o = JSON.parse(j); for (const k of HIST_KEYS) db[k] = o[k]; save(); render(); }
// Fusionner : toutes les performances d'un exo (ou d'une variante) passent sur un autre
function openMerge(exId, vk0 = null) {
  const pid = me().id, ex = L.getEx(db, exId);
  const vks = [...new Map(L.exHistory(db, pid, exId).map((x) => [x.vk, x.v])).entries()];
  const st = { vk: vks.length > 1 ? vk0 : null, to: null, del: ex.custom };
  const sh = openSheet('Déplacer les performances', () => {
    const n = L.countHistory(db, pid, { exId, vk: st.vk }), te = st.to && L.getEx(db, st.to.exId);
    const cur = st.vk ? vks.find(([k]) => k === st.vk)?.[1] : vks[0]?.[1] || L.normVariant(ex);
    const bwMix = te && L.isBW(cur) !== L.isBW(st.to.variant), same = te && st.to.exId === exId && (st.vk ?? vks[0]?.[0]) === L.vkey(st.to.variant) && (st.vk != null || vks.length < 2);
    return [
      h('p', { class: 'muted' }, 'Utile si tu as créé un exo en double, ou noté tes séries sur la mauvaise machine.'),
      h('p', { class: 'label' }, 'De'),
      h('div', { class: 'list' }, h('div', { class: 'row with-img static' }, ExoImg(ex, cur), h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, ex.name), h('span', { class: 'row-sub' }, `${n} séance${n > 1 ? 's' : ''}`)))),
      vks.length > 1 ? Chips([['', 'Toutes les variantes'], ...vks.map(([k, v]) => [k, L.variantLabel(ex, v, true) || L.EQUIP[v.equip]])], st.vk || '', (k) => { st.vk = k || null; sh.refresh(); }, 'wrap') : null,
      h('p', { class: 'label' }, 'Vers'),
      h('div', { class: 'list' }, te ? Row({ img: ExoImg(te, st.to.variant), title: te.name, sub: L.variantLabel(te, st.to.variant) || te.muscle, onclick: choose }) : Row({ ic: 'plus', tone: 'lime', title: 'Choisir l’exercice', onclick: choose })),
      bwMix ? h('p', { class: 'warn' }, icon('info', 16), ' L’un des deux est au poids du corps : les charges seront lues autrement (lest ou aide). Vérifie après.') : null,
      ex.custom && st.vk == null ? h('div', { class: 'card tight toggle-row' }, h('div', {}, h('strong', {}, `Supprimer ensuite « ${ex.name} »`), h('p', { class: 'muted small' }, 'L’exo vide disparaît de ta liste')),
        h('button', { class: 'switch' + (st.del ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(st.del), 'aria-label': `Supprimer ensuite ${ex.name}`, onclick: () => { st.del = !st.del; sh.refresh(); } }, h('span', {}))) : null,
      Btn('Déplacer', () => {
        if (!st.to) return toast('Choisis l’exercice d’arrivée');
        if (same) return toast('C’est déjà le même exercice');
        const undo = histSnapshot(), before = gameSnapshot(pid), m = L.moveHistory(db, pid, { exId, vk: st.vk }, st.to);
        if (ex.custom && st.del && st.vk == null && st.to.exId !== exId && !db.workouts.some((w) => w.items.some((i) => i.exId === exId))) db.customEx = db.customEx.filter((x) => x.id !== exId);
        logProgress(pid, before, gameSnapshot(pid));
        save(); closeAllSheets(); render();
        toast(`${m} séance${m > 1 ? 's' : ''} déplacée${m > 1 ? 's' : ''} vers ${te.name}`, '', { label: 'Annuler', fn: () => { histRestore(undo); toast('Déplacement annulé'); } });
      }, 'primary wide', 'check'),
    ];
  });
  function choose() { openExercisePicker((id, v) => { st.to = { exId: id, variant: v }; sh.refresh(); }, { title: 'Déplacer vers…', cta: 'Choisir' }); }
}
const equipsTxt = (ex) => ex.equips.map((e) => L.EQUIP[e].toLowerCase()).join(', ');
// Dans un groupe musculaire : isolation d'abord, puis polyarticulaires, puis exos où ce muscle est secondaire
function kindGroups(list, m) {
  const prim = list.filter((e) => e.muscle === m);
  return [['Isolation', prim.filter((e) => e.iso)], ['Polyarticulaires', prim.filter((e) => !e.iso)], ['Travaille aussi ce muscle', list.filter((e) => e.muscle !== m)]].filter(([, l]) => l.length);
}
function ExerciseList(p) {
  const used = new Set(mine(db.workouts).flatMap((w) => w.items.map((i) => i.exId)));
  const all = L.allExercises(db);
  return [
    Btn('Créer un exercice', () => openCustomExercise(), 'ghost wide dashed', 'plus'),
    L.MUSCLES.map((m) => {
      const list = all.filter((e) => L.musclesOf(e).includes(m));
      if (!list.length) return null;
      const row = (e) => {
        const all0 = used.has(e.id) ? L.exHistory(db, p.id, e.id) : [], mk = mainVk(all0), H = all0.filter((x) => x.vk === mk);
        return h('div', { class: 'row-wrap' }, Row({ img: ExoImg(e, H[0]?.v), title: e.name,
          sub: H.length ? `${L.variantLabel(e, H[0].v, true) || L.EQUIP[H[0].v.equip]} · dernier : ${L.kgLabel(H[0].v, H[0].top)} × ${H[0].sets[0].reps}` : `${equipsTxt(e)}`,
          onclick: () => openExerciseDetail(e.id) }),
          h('button', { class: 'row-edit', type: 'button', 'aria-label': `Modifier ${e.name}`, onclick: () => openExerciseEditor(e.id) }, icon('edit', 16)));
      };
      return h('div', { class: 'group' }, h('p', { class: 'label' }, m),
        kindGroups(list, m).map(([lab, l]) => [h('p', { class: 'label sub-group' }, lab), h('div', { class: 'list' }, l.map(row))]));
    }),
  ];
}
function Records(p) {
  const keys = new Map();
  for (const w of mine(db.workouts)) for (const it of w.items) keys.set(it.exId + '#' + vkOf(it), it);
  const rows = [...keys.values()].map((it) => {
    const H = L.exHistory(db, p.id, it.exId, vkOf(it));
    if (!H.length) return null;
    const b = H.reduce((a, x) => (x.e1rm > a.e1rm ? x : a));
    return { it, b };
  }).filter(Boolean).sort((a, b) => b.b.e1rm - a.b.e1rm);
  if (!rows.length) return Empty('trophy', 'Tes records s’afficheront après ta première séance.');
  return h('div', { class: 'list' }, rows.map(({ it, b }) => Row({ ic: 'trophy', tone: 'yellow', title: exName(L.getEx(db, it.exId), vOf(it)),
    sub: `${L.variantLabel(L.getEx(db, it.exId), vOf(it), true) || L.EQUIP[vOf(it).equip]} · ${fmtDate(b.date)}`,
    right: h('span', { class: 'big-num' }, fmt(b.e1rm), h('small', {}, ' kg')), onclick: () => openExerciseDetail(it.exId, vkOf(it)) })));
}
function openExercisePicker(onPick, opts = {}) {
  let q = '', m = 'Tous';
  const pid = me().id;
  const listEl = h('div', { class: 'list' });
  const pick = (e, vs) => {
    closeSheet(sh);
    const v0 = vs || L.lastVariant(db, pid, e.id);
    L.hasOptions(e) ? openVariantSheet(e, v0, (v) => onPick(e.id, v), opts) : onPick(e.id, v0);
  };
  const fill = () => {
    const nq = norm(q);
    const all = L.allExercises(db).filter((e) => (m === 'Tous' || L.musclesOf(e).includes(m)) && norm(e.name).includes(nq));
    const row = (e) => Row({ img: ExoImg(e, L.lastVariant(db, pid, e.id)), title: e.name, sub: `${e.muscle} · ${equipsTxt(e)}`, onclick: () => pick(e) });
    const grouped = m !== 'Tous' && !nq;
    // « marteau » : le curl biceps déjà réglé en prise neutre
    const cu = nq.length > 2 && ['curl marteau', 'marteau', 'hammer curl', 'brachial', 'biceps brachial'].some((x) => x.includes(nq)) && !norm('curl biceps').includes(nq) ? L.getEx(db, 'p-curl') : null;
    if (cu) {
      const cv = L.exHistory(db, pid, cu.id).find((x) => x.v.equip === 'haltere' && x.v.grip === 'neutre')?.v || L.normVariant(cu, { equip: 'haltere', grip: 'neutre' });
      listEl.replaceChildren(Row({ img: ExoImg(cu, cv), title: 'Curl marteau', sub: 'Curl biceps · haltères · prise neutre', onclick: () => pick(cu, cv) }), ...all.filter((e) => e.id !== cu.id).map(row));
      return;
    }
    listEl.replaceChildren(...(all.length ? (grouped ? kindGroups(all, m).flatMap(([lab, l]) => [h('p', { class: 'label sub-group' }, lab), ...l.map(row)]) : all.map(row))
      : [Empty('dumbbell', 'Aucun exercice trouvé.', Btn('Créer « ' + q.slice(0, 30) + ' »', () => { closeSheet(sh); openCustomExercise(q, onPick); }, 'ghost small'))]));
  };
  let chips;
  const mkChips = () => Chips([['Tous', 'Tous'], ...L.MUSCLES.map((x) => [x, x])], m, (v) => { m = v; const n = mkChips(); chips.replaceWith(n); chips = n; fill(); }, 'scroll');
  chips = mkChips();
  const sh = openSheet(opts.title || 'Ajouter un exercice', () => [
    h('input', { class: 'input search', type: 'search', placeholder: 'Rechercher…', value: q, oninput: (e) => { q = e.target.value; fill(); }, autocomplete: 'off' }),
    chips, listEl, Btn('Créer un exercice personnalisé', () => { closeSheet(sh); openCustomExercise('', onPick); }, 'ghost wide dashed', 'plus'),
  ], { full: true });
  fill();
}
// Matériels et prises déjà utilisés dans l'historique : verrouillés pour ne pas casser la progression
function usedOptions(exId) {
  const eq = new Set(), gr = new Set();
  for (const w of db.workouts) for (const it of w.items) if (it.exId === exId) { if (it.variant?.equip) eq.add(it.variant.equip); if (it.variant?.grip) gr.add(it.variant.grip); }
  if (db.activeWorkout) for (const it of db.activeWorkout.items) if (it.exId === exId) { if (it.variant?.equip) eq.add(it.variant.equip); if (it.variant?.grip) gr.add(it.variant.grip); }
  return { eq, gr };
}
function ExerciseForm(e, sh, lock = { eq: new Set(), gr: new Set() }, preset = null) {
  const toggle = (arr, k, locked) => (arr.includes(k) ? (locked ? arr : arr.filter((x) => x !== k)) : [...arr, k]);
  return [
    Field('Nom', h('input', { class: 'input', value: e.name, maxLength: 60, placeholder: preset?.baseName || 'ex. Rowing T-Bar', oninput: (ev) => { e.name = ev.target.value; } })),
    preset ? null : Field('Muscle travaillé', h('select', { class: 'input', onchange: (ev) => { e.zone = ev.target.value; } },
      L.MUSCLE_PICK.map(([k, l]) => h('option', { value: k, selected: k === e.zone }, l)))),
    preset ? null : [h('p', { class: 'label' }, 'Type de mouvement'),
      Seg([['poly', 'Polyarticulaire'], ['iso', 'Isolation']], e.iso ? 'iso' : 'poly', (x) => { e.iso = x === 'iso'; sh.refresh(); }),
      h('p', { class: 'hint' }, e.iso ? 'Isolation : un seul muscle, une articulation (ex. curl, écarté, leg extension).' : 'Polyarticulaire : plusieurs muscles, plusieurs articulations (ex. développé, squat, rowing).')],
    h('p', { class: 'label' }, 'Matériels possibles'),
    h('div', { class: 'chips wrap' }, L.EQUIP_PICK.map((k) => [k, L.EQUIP[k]]).map(([k, l]) => {
      const locked = lock.eq.has(k) || (preset && preset.baseEquips.includes(k));
      return h('button', { class: 'chip-btn' + (e.equips.includes(k) ? ' on' : '') + (locked && e.equips.includes(k) ? ' locked' : ''), type: 'button', 'aria-pressed': String(e.equips.includes(k)),
        onclick: () => { const n = toggle(e.equips, k, locked); if (n.length) e.equips = n; sh.refresh(); } }, l);
    })),
    h('p', { class: 'label' }, 'Prises possibles'),
    h('div', { class: 'grip-btns' }, L.GRIP_ORDER.map((g) => {
      const locked = lock.gr.has(g) || (preset && (preset.baseGrips || []).includes(g));
      return h('button', { class: 'grip-btn' + (e.grips.includes(g) ? ' on' : ''), type: 'button', 'aria-pressed': String(e.grips.includes(g)),
        onclick: () => { e.grips = toggle(e.grips, g, locked); sh.refresh(); } }, L.GRIPS[g]);
    })),
    h('p', { class: 'hint' }, 'Aucune prise cochée = pas de choix de prise. Reps et charges s’ajustent toutes seules au fil des séances.'),
  ];
}
function openCustomExercise(name = '', onCreated) {
  const e = { name, zone: 'pecs', equips: ['machine'], grips: [] };
  openSheet('Nouvel exercice', (sh) => [
    ExerciseForm(e, sh),
    Btn('Créer', () => {
      const n = e.name.trim();
      if (!n) return toast('Donne un nom à l’exercice');
      const [repMin, repMax] = L.defaultReps(e.equips[0]);
      const ex = { id: 'c-' + uid(), name: n.slice(0, 60), muscle: L.ZONE_MUSCLE[e.zone] || 'Autre', equip: e.equips[0], equips: e.equips, ...(e.zone ? { zone: e.zone } : {}),
        ...(e.grips.length ? { grips: L.GRIP_ORDER.filter((g) => e.grips.includes(g)) } : {}), custom: true, repMin, repMax, ...(e.iso ? { iso: true } : {}) };
      db.customEx.push(ex); save(); closeSheet(sh);
      if (onCreated) { const fam = L.getEx(db, ex.id); L.hasOptions(fam) ? openVariantSheet(fam, L.normVariant(fam), (v) => onCreated(ex.id, v)) : onCreated(ex.id, L.normVariant(fam)); } else render();
      toast('Exercice créé');
    }, 'primary wide'),
  ]);
}
function openExerciseEditor(exId) {
  const ex = L.getEx(db, exId);
  const lock = usedOptions(exId);
  if (ex.custom) {
    const c = db.customEx.find((x) => x.id === exId);
    const e = { name: c.name, zone: c.zone || '', equips: [...ex.equips], grips: [...(ex.grips || [])], iso: !!c.iso };
    openSheet('Modifier l’exercice', (sh) => [
      ExerciseForm(e, sh, lock),
      Btn('Enregistrer', () => {
        const n = e.name.trim();
        if (!n) return toast('Donne un nom à l’exercice');
        Object.assign(c, { name: n.slice(0, 60), muscle: L.ZONE_MUSCLE[e.zone] || 'Autre', equips: e.equips, equip: e.equips.includes(c.equip) ? c.equip : e.equips[0] });
        if (e.iso) c.iso = true; else delete c.iso;
        if (e.zone) c.zone = e.zone; else delete c.zone;
        if (e.grips.length) c.grips = L.GRIP_ORDER.filter((g) => e.grips.includes(g)); else delete c.grips;
        save(); closeSheet(sh); render(); toast('Exercice modifié');
      }, 'primary wide', 'check'),
      Btn('Supprimer cet exercice', async () => {
        if (!(await confirmSheet('Supprimer cet exercice ? L’historique des séances est conservé.', 'Supprimer', true))) return;
        db.customEx = db.customEx.filter((x) => x.id !== exId); save(); closeAllSheets(); render();
      }, 'danger-ghost wide', 'trash'),
    ]);
    return;
  }
  const base = L.PRESETS.find((x) => x.id === exId);
  const pr = db.exPrefs[exId] || {};
  const e = { name: pr.name || '', equips: [...ex.equips], grips: [...(ex.grips || [])] };
  openSheet('Modifier l’exercice', (sh) => [
    ExerciseForm(e, sh, lock, { baseName: base.name, baseEquips: base.equips, baseGrips: base.grips }),
    h('p', { class: 'hint' }, `Nom d’origine : ${base.name}. Laisse vide pour le garder. Tu peux ajouter des matériels ou des prises, pas retirer ceux de base.`),
    Btn('Enregistrer', () => {
      const q = { ...(db.exPrefs[exId] || {}) };
      const n = e.name.trim();
      if (n && n !== base.name) q.name = n.slice(0, 60); else delete q.name;
      const addE = e.equips.filter((x) => !base.equips.includes(x));
      if (addE.length) q.equips = addE; else delete q.equips;
      const addG = e.grips.filter((x) => !(base.grips || []).includes(x));
      if (addG.length) q.grips = addG; else delete q.grips;
      if (Object.keys(q).length) db.exPrefs[exId] = q; else delete db.exPrefs[exId];
      save(); closeSheet(sh); render(); toast('Exercice modifié');
    }, 'primary wide', 'check'),
  ]);
}
const cleanProg = (e) => {
  const repMin = Math.min(50, Math.max(1, Math.round(e.repMin) || 8));
  const r = { repMin, repMax: Math.max(repMin, Math.min(100, Math.round(e.repMax) || 12)) };
  if (e.inc != null && e.inc >= 0) r.inc = Math.min(50, e.inc);
  return r;
};
function ProgFields(e) {
  return [h('div', { class: 'row3' },
    Field('Reps min', numInput(e.repMin, (ev) => { e.repMin = parseNum(ev.target.value); })),
    Field('Reps max', numInput(e.repMax, (ev) => { e.repMax = parseNum(ev.target.value); })),
    Field('Incrément kg', numInput(e.inc ?? '', (ev) => { e.inc = parseNum(ev.target.value); }, { placeholder: 'auto' }))),
  h('p', { class: 'hint' }, 'Tu gagnes des reps jusqu’à « reps max » sur toutes les séries, puis la charge monte de l’incrément (auto = selon le matériel : 2,5 kg barre, 2 kg haltères, 5 kg machine…).')];
}
function openExerciseDetail(exId, vk0 = null) {
  const p = me();
  const ex = L.getEx(db, exId);
  let all = [], vks = [], vk = vk0;
  const e = { repMin: ex.repMin, repMax: ex.repMax, inc: ex.incOverride }, pg = { m: null, per: 'all', pick: null, cmp: false };
  const edit = (x) => { const w = db.workouts.find((y) => y.id === x.wid); if (w) openEditWorkout(w, { only: x.idx, after: () => { pg.pick = null; sh.refresh(); } }); };
  const sh = openSheet(ex.name, (sh) => {
    all = L.exHistory(db, p.id, exId);
    vks = [...new Map(all.map((x) => [x.vk, x.v])).entries()];
    if (!vk || (all.length && !vks.some(([k]) => k === vk))) vk = mainVk(all) ?? L.vkey(L.normVariant(ex));
    const H = all.filter((x) => x.vk === vk);
    const curV = vks.find(([k]) => k === vk)?.[1] || L.normVariant(ex);
    return [
      ExoImg(ex, curV, true),
      vks.length > 1 ? Chips(vks.map(([k, v]) => [k, L.variantLabel(ex, v, true) || L.EQUIP[v.equip]]), vk, (k) => { vk = k; pg.pick = null; sh.refresh(); }, 'scroll') : null,
      Suggestion(L.suggest(db, p.id, exId, vk), H[0]),
      ProgCard(H, ex, curV, pg, () => sh.refresh(), edit, all),
      all.length ? Section('Historique', null, h('div', { class: 'list compact' }, all.slice(0, 25).map((x) =>
        h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(x.date)),
          h('button', { class: 'hist-main', type: 'button', 'aria-label': `Voir la séance du ${fmtDate(x.date)}`, onclick: () => { const w = db.workouts.find((y) => y.id === x.wid); if (w) openWorkoutDetail(w, () => sh.refresh()); } }, x.sets.map((s) => `${s.band || kgShort(x.v, s.kg)}×${s.reps}`).join(' · ') + (x.ss ? ' (superset)' : ''), vks.length > 1 ? h('small', { class: 'muted' }, L.variantLabel(ex, x.v, true)) : null),
          L.isTired(x.form) ? h('span', { class: 'tag yellow' }, 'fatigué') : null,
          pencil(`Modifier la séance du ${fmtDate(x.date)}`, () => edit(x), 'icon-btn sm hist-edit'))))) : null,
      Btn('Modifier l’exercice', () => { closeSheet(sh); openExerciseEditor(exId); }, 'ghost wide', 'edit'),
      all.length ? Btn('Déplacer vers un autre exo', () => openMerge(exId, vk), 'ghost wide', 'repeat') : null,
      h('details', { class: 'card tight' }, h('summary', {}, 'Réglages avancés (facultatif)'),
        h('div', { class: 'stack' }, ProgFields(e),
          Btn('Enregistrer', () => {
            const pr = cleanProg(e);
            if (ex.custom) { const c = db.customEx.find((x) => x.id === exId); Object.assign(c, pr); if (pr.inc == null) delete c.inc; } else db.exPrefs[exId] = { ...(db.exPrefs[exId] || {}), ...pr };
            save(); closeSheet(sh); render(); toast('Réglages enregistrés');
          }, 'primary wide'))),
    ];
  }, { full: true });
}
// =============================================================== Foulée (carnet de sorties)
const KIND_IC = { run: 'shoe', endurance: 'pulse', interval: 'repeat', sprint: 'bolt' };
function Sprint(p) {
  const done = mine(db.sprints).filter((s) => s.status === 'done').sort(byDateDesc);
  const todo = mine(db.sprints).filter((s) => s.status !== 'done').sort(byDateDesc);
  const month = todayISO().slice(0, 7);
  const dist = (s) => L.RUN_KINDS[L.kindOf(s)].mode === 'distance';
  const kmMonth = done.filter((s) => s.date.startsWith(month)).reduce((a, s) => a + L.runKm(s), 0);
  const kmAll = done.reduce((a, s) => a + L.runKm(s), 0);
  const longest = done.filter((s) => dist(s) && s.km).reduce((a, s) => (!a || s.km > a.km ? s : a), null);
  const fastest = done.filter((s) => dist(s) && s.km >= 3 && s.dur).reduce((a, s) => (!a || L.paceOf(s.km, s.dur) < L.paceOf(a.km, a.dur) ? s : a), null);
  const pbs = L.sprintPBs(db, p.id);
  const keys = Object.keys(pbs).sort((a, b) => pbs[a].dist - pbs[b].dist);
  if (!ui.pbKey || !pbs[ui.pbKey]) ui.pbKey = keys[0] || null;
  return [
    h('h1', { class: 'sr-only' }, 'Foulée'),
    h('div', { class: 'kind-grid' }, Object.entries(L.RUN_KINDS).map(([k, v]) => h('button', { class: 'kind-btn', type: 'button', onclick: () => openRunEditor({ kind: k }) },
      h('span', { class: 'kind-ic' }, icon(KIND_IC[k], 20)), h('strong', {}, v.short), h('small', {}, v.desc)))),
    Btn('Ajouter une séance passée', openPastRun, 'ghost wide small', 'calendar'),
    done.length ? h('div', { class: 'grid3' },
      Stat({ label: 'Ce mois-ci', value: fmt(kmMonth, 1), unit: 'km', tone: 'orange' }),
      Stat({ label: 'Sorties', value: String(done.length), tone: 'orange' }),
      Stat({ label: 'Au total', value: fmt(kmAll, 0), unit: 'km', tone: 'orange' })) : null,
    done.length ? Section('Ton niveau de coureur', null, RunPolygonCard(p, true)) : null,
    longest || fastest || keys.length ? Section('Records', null,
      longest || fastest ? h('div', { class: 'list' },
        longest ? Row({ ic: 'trophy', tone: 'orange', title: 'Plus longue sortie', sub: `${fmtDate(longest.date)} · ${L.RUN_KINDS[L.kindOf(longest)].short}`, right: `${fmt(longest.km, 1)} km`, onclick: () => openRunEditor(longest) }) : null,
        fastest ? Row({ ic: 'bolt', tone: 'orange', title: 'Meilleure allure (3 km et +)', sub: `${fmtDate(fastest.date)} · ${fmt(fastest.km, 1)} km`, right: L.fmtPace(L.paceOf(fastest.km, fastest.dur)), onclick: () => openRunEditor(fastest) }) : null) : null,
      keys.length ? [
        h('div', { class: 'pb-grid' }, keys.map((k) => h('button', { class: 'pb' + (k === ui.pbKey ? ' on' : ''), type: 'button', onclick: () => { ui.pbKey = k; render(); } },
          h('span', { class: 'pb-d' }, L.pbLabel(pbs[k])), h('strong', {}, fmt(pbs[k].t, 2), h('small', {}, ' s')), h('span', { class: 'pb-v' }, `${fmt((pbs[k].dist / pbs[k].t) * 3.6)} km/h`)))),
        ui.pbKey && pbSeries(p.id, ui.pbKey).length > 1 ? h('div', { class: 'card tight' }, h('p', { class: 'label' }, `Meilleur chrono par séance · ${L.pbLabel(pbs[ui.pbKey])}`),
          lineChart({ series: [{ points: pbSeries(p.id, ui.pbKey), color: cssVar('--orange'), area: true, dots: true }], yFmt: (v) => fmt(v, 2), lowerIsBetter: true })) : null,
      ] : null) : null,
    todo.length ? Section('À compléter', null, h('div', { class: 'list' }, todo.map((s) => RunRow(s)))) : null,
    Section('Journal', null, done.length ? h('div', { class: 'list' }, done.map((s) => RunRow(s))) : Empty('shoe', 'Note ta première sortie : choisis un type ci-dessus.')),
  ];
}
function pbSeries(pid, key) {
  return mine(db.sprints).filter((s) => s.status === 'done').sort(byDate).map((s) => {
    const t = s.blocks.filter((b) => L.pbKey(b) === key).flatMap((b) => b.times || []).filter(Boolean);
    return t.length ? { date: s.date, v: Math.min(...t) } : null;
  }).filter(Boolean);
}
function RunRow(s) {
  const k = L.kindOf(s);
  return Row({ ic: KIND_IC[k], tone: 'orange', title: s.title || L.RUN_KINDS[k].label, sub: `${relDay(s.date)}${L.isTired(s.readiness?.level) ? ' · fatigué' : ''} · ${L.runSummary(s)}`, right: icon('edit', 15), onclick: () => openRunEditor(s) });
}
function openRunPicker() {
  openSheet('Noter une sortie', (sh) => [h('div', { class: 'list' }, Object.entries(L.RUN_KINDS).map(([k, v]) =>
    Row({ ic: KIND_IC[k], tone: 'orange', title: v.label, sub: v.desc, onclick: () => { closeSheet(sh); openRunEditor({ kind: k }); } })))]);
}
function openPastRun() {
  const sh = openSheet('Ajouter une séance passée', () => [
    h('p', { class: 'hint' }, 'Sprint, fractionné, footing : pour une sortie oubliée, ou pour reprendre tes anciennes notes.'),
    h('div', { class: 'list' },
      Row({ ic: 'edit', tone: 'orange', title: 'À la main', sub: 'Choisis la date et le type, puis tes chronos ou ta distance', onclick: () => { closeSheet(sh); openPastRunManual(); } }),
      Row({ ic: 'file', tone: 'violet', title: 'Importer un texte ou un fichier', sub: 'Note de téléphone, fichier .txt / .md', onclick: () => openImport('text', 'run') }),
      Row({ ic: 'camera', tone: 'violet', title: 'Importer une photo', sub: 'Carnet ou capture d’écran (le Big transcrit)', onclick: () => openImport('photo', 'run') })),
  ]);
}
function openPastRunManual(date0 = addDays(todayISO(), -1), kind0 = 'sprint') {
  const f = { date: date0, kind: kind0 };
  const sh = openSheet('Séance passée', () => [
    Field('Date', h('input', { class: 'input', type: 'date', value: f.date, max: todayISO(), onchange: (e) => { f.date = e.target.value; } })),
    h('p', { class: 'label' }, 'Type'),
    Chips(Object.entries(L.RUN_KINDS).map(([k, v]) => [k, v.short]), f.kind, (k) => { f.kind = k; sh.refresh(); }, 'wrap orange'),
    Btn('Continuer', () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date > todayISO()) return toast('Choisis une date passée');
      closeSheet(sh); openRunEditor({ kind: f.kind, date: f.date, past: true });
    }, 'primary wide orange', 'right'),
  ]);
}
// Réponse du Big → valeurs sûres uniquement (tout le reste est écarté ou signalé)
function cleanRunImport(list) {
  const num = (v, a, b) => { const n = v == null || v === '' ? NaN : Number(v); return Number.isFinite(n) && n >= a && n <= b ? n : null; };
  return (Array.isArray(list) ? list : []).slice(0, 80).map((s) => {
    const date = typeof s?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && !isNaN(Date.parse(s.date)) ? s.date : null;
    const doubts = (Array.isArray(s?.doutes) ? s.doutes : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 6).map((x) => x.slice(0, 200));
    if (date && date > todayISO()) doubts.push('Date dans le futur');
    const blocks = (Array.isArray(s?.blocks) ? s.blocks : []).slice(0, 20).map((b) => {
      const times = (Array.isArray(b?.times) ? b.times : []).slice(0, 30).map((t) => num(t, 0.5, 900)).filter(Boolean);
      return { dist: num(b?.dist, 5, 2000) && Math.round(b.dist), reps: Math.max(times.length, Math.round(num(b?.reps, 1, 30) || 1)), rest: num(b?.rest, 0, 1800), times };
    });
    const kind = L.RUN_KINDS[s?.kind] ? s.kind : blocks.length ? 'sprint' : 'run';
    return { date: date && date <= todayISO() ? date : null, kind, title: typeof s?.title === 'string' ? s.title.slice(0, 60) : '', km: num(s?.km, 0.01, 500), dur: num(s?.dur, 1, 86400) && Math.round(s.dur), blocks,
      notes: typeof s?.notes === 'string' ? s.notes.slice(0, 1500) : '', doubts };
  }).filter((s) => s.blocks.length || s.km || s.dur);
}
function openRunReview(list, mode, imgs = [], remarks = '') {
  const T = list.map((s) => ({ ...s, keep: true }));
  const txt = (a) => a.map((t) => String(t).replace('.', ',')).join('  ');
  const sh = openSheet('Vérifie avant d’enregistrer', () => {
    const kept = T.filter((s) => s.keep), bad = (s) => !s.date || (L.RUN_KINDS[s.kind].mode === 'blocks' ? !s.blocks.length || s.blocks.some((b) => !b.dist) : !s.km && !s.dur);
    const miss = kept.filter(bad).length;
    return [
      h('p', { class: 'hint' }, `${kept.length} sortie${kept.length > 1 ? 's' : ''} trouvée${kept.length > 1 ? 's' : ''}${mode === 'local' ? ' (lecture sans le Big)' : ' par le Big'}. Rien n’est enregistré avant ta validation.`),
      remarks ? h('p', { class: 'warn' }, icon('info', 16), ' ', remarks) : null,
      imgs.length ? h('div', { class: 'thumbs' }, imgs.map((u, k) => h('div', { class: 'thumb' }, h('img', { src: u, alt: `Photo ${k + 1}` })))) : null,
      T.map((s, si) => h('div', { class: 'card tight imp-s' + (s.keep ? '' : ' off') },
        h('div', { class: 'imp-head' },
          h('input', { class: 'input' + (s.date ? '' : ' need'), type: 'date', value: s.date || '', max: todayISO(), 'aria-label': `Date de la sortie ${si + 1}`, onchange: (e) => { s.date = e.target.value && e.target.value <= todayISO() ? e.target.value : null; sh.refresh(); } }),
          h('select', { class: 'input', 'aria-label': `Type de la sortie ${si + 1}`, onchange: (e) => { s.kind = e.target.value; if (L.RUN_KINDS[s.kind].mode === 'blocks' && !s.blocks.length) s.blocks = [{ dist: null, reps: 1, rest: null, times: [] }]; sh.refresh(); } },
            Object.entries(L.RUN_KINDS).map(([k, v]) => h('option', { value: k, selected: k === s.kind }, v.short))),
          h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': s.keep ? 'Ignorer cette sortie' : 'Reprendre cette sortie', onclick: () => { s.keep = !s.keep; sh.refresh(); } }, icon(s.keep ? 'trash' : 'repeat', 15))),
        s.keep ? [
          s.doubts.length ? h('div', { class: 'warn run-doubt' }, icon('info', 16), h('div', {}, s.doubts.map((d) => h('p', {}, d))), h('button', { class: 'chip-btn', type: 'button', onclick: () => { s.doubts = []; sh.refresh(); } }, 'Vu')) : null,
          L.RUN_KINDS[s.kind].mode === 'distance' ? h('div', { class: 'row2' },
            Field('Distance (km)', numInput(s.km ?? '', (e) => { const n = parseNum(e.target.value); s.km = n > 0 && n <= 500 ? n : null; }, { placeholder: '8,5' })),
            Field('Durée', h('input', { class: 'input', inputMode: 'numeric', value: L.fmtDuration(s.dur), placeholder: '45:30', oninput: (e) => { s.dur = L.parseDuration(e.target.value); } })))
            : [s.blocks.map((b, bi) => h('div', { class: 'run-imp' },
              h('div', { class: 'run-imp-l' },
                h('input', { class: 'num', inputMode: 'numeric', value: b.reps, 'aria-label': 'Répétitions', onchange: (e) => { b.reps = Math.max(1, Math.min(30, Math.round(parseNum(e.target.value) || 1))); sh.refresh(); } }), h('span', {}, '×'),
                h('input', { class: 'num' + (b.dist ? '' : ' need'), inputMode: 'numeric', value: b.dist ?? '', placeholder: '?', 'aria-label': 'Distance en mètres', onchange: (e) => { const n = Math.round(parseNum(e.target.value)); b.dist = n >= 5 && n <= 2000 ? n : null; sh.refresh(); } }), h('span', {}, 'm'),
                h('input', { class: 'num', inputMode: 'decimal', value: b.rest != null ? String(Math.round((b.rest / 60) * 10) / 10).replace('.', ',') : '', placeholder: 'récup', 'aria-label': 'Récupération en minutes', oninput: (e) => { const n = parseNum(e.target.value); b.rest = n == null ? null : Math.round(Math.min(30, Math.max(0, n)) * 60); } }), h('span', {}, 'min'),
                h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Retirer le bloc', onclick: () => { s.blocks.splice(bi, 1); sh.refresh(); } }, icon('x', 13))),
              h('input', { class: 'input', inputMode: 'text', value: txt(b.times), placeholder: 'Chronos, séparés par un espace (facultatif)', 'aria-label': 'Chronos en secondes', onchange: (e) => { b.times = (e.target.value.replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((t) => t >= 0.5 && t <= 900).slice(0, 30); b.reps = Math.max(b.reps, b.times.length); sh.refresh(); } }))),
              h('button', { class: 'chip-btn', type: 'button', onclick: () => { s.blocks.push({ dist: null, reps: 1, rest: null, times: [] }); sh.refresh(); } }, '+ bloc')],
          h('textarea', { class: 'input run-note', rows: 2, maxLength: 1500, value: s.notes, placeholder: 'Notes', 'aria-label': 'Notes', oninput: (e) => { s.notes = e.target.value; } }),
        ] : null)),
      miss ? h('p', { class: 'warn' }, icon('info', 16), ` ${miss} sortie${miss > 1 ? 's' : ''} à compléter (date, distance ou durée).`) : null,
      Btn(`Enregistrer ${kept.length} sortie${kept.length > 1 ? 's' : ''}`, () => {
        if (!kept.length) return toast('Aucune sortie à enregistrer');
        if (kept.some(bad)) return toast('Complète d’abord les cases en jaune');
        const p = me(), before = gameSnapshot(p.id);
        for (const s of kept) {
          const bl = L.RUN_KINDS[s.kind].mode === 'blocks';
          db.sprints.push({ id: uid(), pid: p.id, date: s.date, kind: s.kind, type: 'libre', title: s.title || '', status: 'done', warmup: '', notes: s.notes || '', rpe: null, readiness: null, km: bl ? null : s.km, dur: s.dur, elev: null, hr: null,
            blocks: bl ? s.blocks.map((b) => ({ dist: b.dist, reps: b.reps, int: 100, start: 'debout', rest: b.rest, times: b.times.slice(0, b.reps) })) : [] });
        }
        save(); scheduleSync(2000); logProgress(p.id, before, gameSnapshot(p.id));
        closeAllSheets(); ui.tab === 'sprint' ? render() : go('sprint');
        toast(`${kept.length} sortie${kept.length > 1 ? 's' : ''} enregistrée${kept.length > 1 ? 's' : ''}`);
      }, 'primary wide orange', 'check'),
    ];
  }, { full: true });
}
const EFFORT = [[3, 'Facile'], [5, 'Modéré'], [7, 'Dur'], [9, 'Très dur'], [10, 'À fond']];
function openRunEditor(src) {
  const p = me();
  const existing = src.id ? db.sprints.find((x) => x.id === src.id) : null;
  const newBlock = (k) => ({ dist: k === 'sprint' ? 60 : 400, reps: k === 'sprint' ? 4 : 6, int: 100, start: 'debout', rest: null, times: [] });
  const s = existing ? structuredClone(existing) : { id: uid(), pid: p.id, date: src.date || todayISO(), kind: src.kind, type: 'libre', title: '', status: 'done', warmup: '', notes: '',
    rpe: null, readiness: null, km: null, dur: null, elev: null, hr: null, blocks: L.RUN_KINDS[src.kind].mode === 'blocks' ? [newBlock(src.kind)] : [] };
  s.kind = L.kindOf(s);
  let again = false;
  const sh = openSheet(existing ? L.RUN_KINDS[s.kind].label : src.past ? 'Séance passée' : 'Nouvelle sortie', (sh) => {
    const mode = L.RUN_KINDS[s.kind].mode;
    const paceTxt = h('p', { class: 'pace-line' });
    const paintPace = () => {
      const pc = L.paceOf(s.km, s.dur);
      paceTxt.textContent = pc ? `Allure ${L.fmtPace(pc)} · ${fmt((s.km / s.dur) * 3600, 1)} km/h` : 'Renseigne distance et durée pour voir ton allure.';
    };
    paintPace();
    return [
      Chips(Object.entries(L.RUN_KINDS).map(([k, v]) => [k, v.short]), s.kind, (k) => {
        s.kind = k;
        if (L.RUN_KINDS[k].mode === 'blocks' && !s.blocks.length) s.blocks = [newBlock(k)];
        sh.refresh();
      }, 'wrap orange'),
      h('div', { class: 'row2' },
        Field('Date', h('input', { class: 'input', type: 'date', value: s.date, max: todayISO(), onchange: (e) => { if (e.target.value) s.date = e.target.value; } })),
        Field('Titre (facultatif)', h('input', { class: 'input', value: s.title, maxLength: 60, placeholder: L.RUN_KINDS[s.kind].short, oninput: (e) => { s.title = e.target.value; } }))),
      src.past ? null : FormChip(s, () => openReadiness(s, () => sh.refresh())),
      mode === 'distance' ? [
        h('div', { class: 'row2 wrap' },
          Field('Distance (km)', numInput(s.km, (e) => { const n = parseNum(e.target.value); s.km = n != null && n > 0 && n <= 500 ? n : null; paintPace(); }, { placeholder: '8,5' })),
          Field('Durée', h('input', { class: 'input', inputMode: 'numeric', value: L.fmtDuration(s.dur), placeholder: '45:30', autocomplete: 'off',
            oninput: (e) => { s.dur = L.parseDuration(e.target.value); paintPace(); } }), 'min:s ou h:min:s')),
        paceTxt,
        h('div', { class: 'row2' },
          Field('Dénivelé + (m)', numInput(s.elev, (e) => { const n = parseNum(e.target.value); s.elev = n != null && n >= 0 ? Math.round(n) : null; }, { placeholder: 'facultatif' })),
          Field('FC moyenne', numInput(s.hr, (e) => { const n = parseNum(e.target.value); s.hr = n != null && n >= 30 && n <= 230 ? Math.round(n) : null; }, { placeholder: 'facultatif' }))),
      ] : [
        s.blocks.map((b, i) => h('div', { class: 'block' },
          h('div', { class: 'block-head' }, h('span', { class: 'block-n' }, `Bloc ${i + 1}`),
            s.blocks.length > 1 ? h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer le bloc', onclick: () => { s.blocks.splice(i, 1); sh.refresh(); } }, icon('trash', 17)) : null),
          h('div', { class: 'row3' },
            Field('Distance (m)', h('input', { class: 'input', inputMode: 'numeric', value: b.dist, onchange: (e) => { const n = Math.round(parseNum(e.target.value)); if (n >= 5 && n <= 2000) { b.dist = n; sh.refresh(); } } })),
            Field('Répétitions', h('div', { class: 'stepper' },
              h('button', { type: 'button', 'aria-label': 'Moins', onclick: () => { b.reps = Math.max(1, b.reps - 1); b.times = b.times.slice(0, b.reps); sh.refresh(); } }, '−'),
              h('span', {}, String(b.reps)),
              h('button', { type: 'button', 'aria-label': 'Plus', onclick: () => { b.reps = Math.min(30, b.reps + 1); sh.refresh(); } }, '+'))),
            Field('Récup (min)', numInput(b.rest != null ? Math.round((b.rest / 60) * 100) / 100 : '', (e) => { const n = parseNum(e.target.value); b.rest = n == null ? null : Math.round(Math.min(30, Math.max(0, n)) * 60); }, { placeholder: '–' }))),
          h('p', { class: 'label' }, 'Chronos (s, facultatif)'),
          h('div', { class: 'times' }, Array.from({ length: b.reps }, (_, r) => h('input', { class: 'num', inputMode: 'decimal', placeholder: `#${r + 1}`, 'aria-label': `Chrono ${r + 1}`,
            value: b.times[r] != null ? String(b.times[r]).replace('.', ',') : '',
            oninput: (e) => { const n = parseNum(e.target.value); b.times[r] = n != null && n >= 0.5 && n <= 900 ? n : null; } }))))),
        Btn('Ajouter un bloc', () => { const l = s.blocks.at(-1); s.blocks.push({ ...newBlock(s.kind), dist: l?.dist || 60, reps: l?.reps || 4 }); sh.refresh(); }, 'ghost wide dashed', 'plus'),
        Field('Durée totale (facultatif)', h('input', { class: 'input', inputMode: 'numeric', value: L.fmtDuration(s.dur), placeholder: '50:00', autocomplete: 'off', oninput: (e) => { s.dur = L.parseDuration(e.target.value); } })),
      ],
      h('p', { class: 'label' }, 'Effort ressenti'),
      Chips(EFFORT, s.rpe, (v) => { s.rpe = s.rpe === v ? null : v; sh.refresh(); }, 'wrap orange'),
      Field('Notes', h('textarea', { class: 'input', rows: 3, maxLength: 1500, value: s.notes, placeholder: 'Parcours, météo, sensations…', oninput: (e) => { s.notes = e.target.value; } })),
      src.past ? h('label', { class: 'check-line' }, h('input', { type: 'checkbox', checked: again, onchange: (e) => { again = e.target.checked; } }), ' En ajouter une autre ensuite') : null,
      Btn('Enregistrer', () => {
        if (s.date > todayISO()) return toast('Choisis une date passée ou aujourd’hui');
        if (L.RUN_KINDS[s.kind].mode === 'distance' && !s.km && !s.dur) return toast('Indique au moins la distance ou la durée');
        if (L.RUN_KINDS[s.kind].mode === 'blocks') { if (!s.blocks.length) return toast('Ajoute au moins un bloc'); s.blocks.forEach((b) => { b.times = (b.times || []).slice(0, b.reps); }); }
        const before = L.sprintPBs(db, p.id, s.id);
        const gBefore = existing ? null : gameSnapshot(p.id);
        s.status = 'done';
        const i = db.sprints.findIndex((x) => x.id === s.id);
        i >= 0 ? (db.sprints[i] = s) : db.sprints.push(s);
        const after = L.sprintPBs(db, p.id);
        const news = Object.keys(after).filter((k) => !before[k] || after[k].t < before[k].t);
        save(); scheduleSync(2000); closeAllSheets(); render();
        if (again) { logProgress(p.id, gBefore, gameSnapshot(p.id)); toast(`${L.RUN_KINDS[s.kind].short} du ${fmtDate(s.date)} enregistré`); return openPastRunManual(addDays(s.date, -1), s.kind); }
        if (gBefore) {
          const gAfter = gameSnapshot(p.id);
          logProgress(p.id, gBefore, gAfter); fanfare();
          openSheet('Sortie enregistrée', (x) => [
            news.length ? h('p', { class: 'pr-line' }, icon('trophy', 18), `Record : ${news.map((k) => `${L.pbLabel(after[k])} en ${fmt(after[k].t, 2)} s`).join(', ')}`) : null,
            BigCelebration(celebKind({ before: gBefore, after: gAfter, prs: news.length, run: true }), { lvl: gAfter.lvl.n, n: news.length }),
            GainBlock(gBefore, gAfter, s.id), Btn('Fermer', () => closeSheet(x), 'primary wide')]);
        } else toast(news.length ? `Record : ${news.map((k) => `${L.pbLabel(after[k])} en ${fmt(after[k].t, 2)} s`).join(', ')}` : 'Sortie modifiée', news.length ? 'pr' : '');
      }, 'primary wide orange', 'check'),
      existing ? Btn('Supprimer', async () => {
        if (!(await confirmSheet('Supprimer cette sortie ?', 'Supprimer', true))) return;
        toTrash('r', s); closeAllSheets(); render();
      }, 'danger-ghost wide', 'trash') : null,
    ];
  }, { full: true });
}

// =============================================================== Corps
function Corps(p) {
  const ws = mine(db.weights).sort(byDate);
  const ms = mine(db.measures).sort(byDate);
  const sub = ui.corpsSub === 'mob' && p.mobOff ? 'poids' : ui.corpsSub || (p.mobOff ? 'poids' : 'mob');
  return [
    Seg([...(p.mobOff ? [] : [['mob', 'Mobilité']]), ['poids', 'Poids'], ['mens', 'Mesures'], ['food', 'Assiette']], sub, (v) => { ui.corpsSub = v; render(); }),
    sub === 'mob' ? MU().Panel() : sub === 'poids' ? WeightPanel(ws, p) : sub === 'mens' ? MeasurePanel(ms, p) : FoodPanel(p),
  ];
}
let mobInst = null;
const MU = () => mobInst || (mobInst = mobUI({ db: () => db, me, save, render, openSheet, closeSheet, Section, Empty, Field, Btn, Seg, Chips, Row, numInput, confirmSheet, toTrash, pencil, cssVar, beep,
  paint: (el, i, big) => paintExo(el, i, big, P3.persoOf(me())),
  wakeAudio: () => { try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { audio = null; } },
  isLeg: (exId) => ['Jambes', 'Mollets', 'Fessiers', 'Ischios', 'Quadriceps'].includes(L.getEx(db, exId).muscle), isSprint: (s) => L.kindOf(s) === 'sprint' }));
// IMC, poids de forme, métabolisme : une ligne, on touche pour tout voir
function bodyStats(p) {
  const last = mine(db.weights).sort(byDate).at(-1), waist = [...mine(db.measures).sort(byDate)].reverse().find((m) => m.waist != null), a = L.age(p.birth);
  const b = last && p.height ? L.bmi(last.kg, p.height) : null, bm = last && p.height && a ? L.bmr(p.sex, last.kg, p.height, a) : null;
  return { b, cat: b ? L.bmiCat(b) : null, rng: p.height ? L.healthyRange(p.height) : null, bm, whtr: waist && p.height ? waist.waist / p.height : null };
}
function openBodyStats(p) {
  openSheet('Mes chiffres', (sh) => {
    const { b, cat, rng, bm, whtr } = bodyStats(p), pos = b ? Math.min(100, Math.max(0, ((b - 15) / 20) * 100)) : 0;
    return [
      h('div', { class: 'card bmi-card' },
        h('div', { class: 'bmi-top' }, h('div', {}, h('p', { class: 'label' }, 'IMC'), h('p', { class: 'bmi-val' }, b ? fmt(b) : '–')), cat ? h('span', { class: 'tag ' + cat.tone }, cat.label) : null),
        h('div', { class: 'bmi-scale' }, h('span', { class: 'z blue', style: { width: '17.5%' } }), h('span', { class: 'z green', style: { width: '32.5%' } }),
          h('span', { class: 'z yellow', style: { width: '25%' } }), h('span', { class: 'z red', style: { width: '25%' } }), b ? h('span', { class: 'bmi-marker', style: { left: pos + '%' } }) : null),
        h('div', { class: 'bmi-legend' }, ['15', '18,5', '25', '30', '35'].map((t) => h('span', {}, t))),
        h('p', { class: 'hint' }, 'L’IMC ne distingue pas muscle et graisse : en muscu, suis surtout ton tour de taille et le ratio taille/hauteur.')),
      h('div', { class: 'grid2' },
        Stat({ label: 'Poids de forme', value: rng ? `${fmt(rng[0], 0)}–${fmt(rng[1], 0)}` : '–', unit: 'kg', sub: 'IMC 18,5 – 25', tone: 'blue' }),
        Stat({ label: 'Taille / hauteur', value: whtr ? fmt(whtr, 2) : '–', sub: whtr ? (whtr < 0.5 ? 'Bon (< 0,5)' : 'À surveiller (≥ 0,5)') : 'Mesure ton tour de taille', tone: whtr && whtr >= 0.5 ? 'yellow' : 'blue' }),
        Stat({ label: 'Métabolisme de base', value: bm ? fmt(bm, 0) : '–', unit: 'kcal', sub: 'Mifflin-St Jeor', tone: 'blue' }),
        Stat({ label: 'Dépense estimée', value: bm ? fmt(bm * p.activity, 0) : '–', unit: 'kcal/j', sub: 'Selon ton activité', tone: 'blue' })),
      Btn('Modifier mon profil', () => { closeSheet(sh); openProfileForm(p); }, 'ghost wide', 'edit'),
    ];
  });
}
// ---------- Alimentation : des principes, pas un compteur ----------
function FoodPanel(p) {
  const today = todayISO();
  if (!ui.foodDay || ui.foodDay > today || daysBetween(ui.foodDay, today) > 6) ui.foodDay = today;
  const d = ui.foodDay, cur = N.day(db, p.id, d)?.ok || [];
  const wk = N.week(db, p.id, today);
  const tap = (id) => () => { N.toggle(db, p.id, d, id); navigator.vibrate?.(8); save(); render(); };
  const Check = (id, title, sub) => h('button', { class: 'food-row' + (cur.includes(id) ? ' on' : ''), type: 'button', role: 'checkbox', 'aria-checked': String(cur.includes(id)), onclick: tap(id) },
    h('span', { class: 'food-box' }, icon('check', 16)), h('span', { class: 'food-txt' }, h('strong', {}, title), h('small', {}, sub)));
  const DAY = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];
  return [
    h('div', { class: 'food-days' }, Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((x) => h('button', { class: 'food-day' + (x === d ? ' on' : ''), type: 'button', 'aria-pressed': String(x === d), 'aria-label': fmtDateLong(x),
      onclick: () => { ui.foodDay = x; render(); } }, h('small', {}, DAY[isoToDate(x).getDay()]), h('strong', {}, String(isoToDate(x).getDate())), h('i', { class: N.day(db, p.id, x) ? 'has' : '' })))),
    WaterCard(p, d),
    h('div', { class: 'food-list' }, N.DAILY.map(([id, t, sub]) => Check(id, t, sub))),
    h('p', { class: 'label' }, `Dans la semaine · mangé ${d === today ? 'aujourd’hui' : 'ce jour-là'} ?`),
    h('div', { class: 'food-list' }, N.WEEKLY.map(([id, t, , sub]) => Check(id, t, sub))),
    Section('Tes 7 derniers jours', null, h('div', { class: 'card tight' },
      wk.days ? [
        wk.daily.map((x) => h('div', { class: 'food-bar' }, h('span', {}, x.title), h('span', { class: 'food-track' }, h('span', { style: { width: `${Math.round(100 * x.n / x.days)}%` } })), h('small', {}, `${x.n}/${x.days} j`))),
        wk.weekly.map((x) => h('div', { class: 'food-bar' }, h('span', {}, x.title), h('span', { class: 'food-track' }, h('span', { style: { width: `${Math.min(100, Math.round(100 * x.n / x.goal))}%` } })), h('small', {}, `${x.n} / ${x.goal}`))),
        h('p', { class: 'hint' }, wk.weak ? `Le plus simple à renforcer : ${wk.weak.title.toLowerCase()}.` : wk.days < 4 ? 'Remplis au moins 4 jours pour voir une tendance.' : 'Bon équilibre sur la semaine.'),
      ] : h('p', { class: 'hint' }, 'Coche ce que tu as mangé, quand tu y penses. Un jour vide ne compte pas contre toi.'))),
    FoodWatch(p),
    h('p', { class: 'hint' }, 'Repères : Manger Bouger (Santé publique France) et Anses. Information générale, pas un avis médical. Si l’alimentation te préoccupe ou te stresse, parles-en à un médecin ou à un diététicien.'),
  ];
}
function WaterCard(p, d) {
  const goal = MB.waterGoal(p), ml = MB.waterDay(db, p.id, d), add = (n) => () => { MB.addWater(db, p.id, d, n); navigator.vibrate?.(8); save(); render(); };
  const L1 = (x) => `${fmt(x / 1000, 2)} L`;
  return h('div', { class: 'card tight water' },
    h('div', { class: 'wc-top' }, h('div', {}, h('p', { class: 'muted small' }, 'Eau et boissons'), h('p', { class: 'water-val' }, L1(ml), h('small', {}, ` / ${L1(goal)}`))),
      h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Objectif et rappels', onclick: () => openWater(p) }, icon('sliders', 17))),
    h('div', { class: 'water-bar', role: 'progressbar', 'aria-valuenow': String(ml), 'aria-valuemax': String(goal), 'aria-label': 'Eau bue' }, h('span', { style: { width: `${Math.min(100, (100 * ml) / goal)}%` } })),
    h('div', { class: 'water-btns' }, Btn('Verre 25 cl', add(250), 'ghost small', 'plus'), Btn('Gourde 50 cl', add(500), 'ghost small', 'plus'), ml ? Btn('−25 cl', add(-250), 'ghost small') : null));
}
function openWater(p) {
  const f = { g: MB.waterGoal(p) / 1000 };
  openSheet('Eau', (sh) => [
    Field('Objectif par jour (litres)', numInput(f.g, (e) => { f.g = parseNum(e.target.value); })),
    h('p', { class: 'hint' }, 'Repère de l’EFSA (autorité européenne) : environ 2 L de boissons par jour pour un homme, 1,6 L pour une femme. Bois plus s’il fait chaud ou si tu t’entraînes. En cas de maladie du cœur ou des reins, suis ton médecin.'),
    Btn('Enregistrer', () => { const g = Math.round(f.g * 1000); if (!(g >= 500 && g <= 6000)) return toast('Entre 0,5 et 6 litres'); p.water.goal = g; save(); render(); toast('Objectif enregistré'); }, 'primary wide', 'check'),
    WaterRemind(p, () => { render(); sh.refresh(); }),
    h('p', { class: 'hint' }, db.settings.push ? 'Notifications actives.' : 'Pour les recevoir, active les notifications dans Réglages → Notifications.'),
  ]);
}
function FoodWatch(p) {
  const list = N.answered(p.food) ? N.watch(p.food, p.sex, new Date().getMonth() + 1) : null;
  return Section('Ton profil de départ', null, h('div', { class: 'card tight' },
    list ? [
      list.length ? list.map((x) => h('div', { class: 'food-watch' }, h('strong', {}, x.name, x.strong ? h('span', { class: 'tag yellow' }, 'important') : null), h('p', { class: 'muted small' }, x.why), h('p', { class: 'small' }, x.food + '.'), x.care ? h('p', { class: 'small warn-t' }, x.care) : null))
        : h('p', {}, 'Rien de particulier à surveiller selon tes réponses. Garde une assiette variée.'),
      h('p', { class: 'hint' }, 'Ce sont des risques probables, pas une carence constatée. Seule une prise de sang prescrite par un médecin peut le dire.'),
      Btn('Modifier mes réponses', () => openFoodProfile(p), 'ghost wide small', 'edit'),
    ] : [h('p', { class: 'muted' }, '7 questions pour savoir quels nutriments surveiller selon ta façon de manger et l’endroit où tu vis.'), Btn('Répondre (30 s)', () => openFoodProfile(p), 'primary wide', 'right')]));
}
function openFoodProfile(p) {
  const f = { ...(p.food || {}) };
  openSheet('Ton profil de départ', (sh) => [
    N.QUESTIONS.map(([k, q, opts]) => [h('p', { class: 'label' }, q), Seg(opts, f[k], (v) => { f[k] = v; sh.refresh(); })]),
    h('p', { class: 'hint' }, 'Tes réponses restent sur ton téléphone (et dans ta sauvegarde chiffrée).'),
    Btn('Voir le résultat', () => { if (!N.answered(f)) return toast('Il reste une question'); p.food = f; save(); closeSheet(sh); render(); }, 'primary wide', 'check'),
  ]);
}
const condTxt = (w) => {
  if (w.fasted == null && w.toilet == null) return '';
  if (w.fasted !== false && w.toilet !== false) return 'à jeun ✓';
  return [w.fasted === false ? 'après repas' : null, w.toilet === false ? 'avant toilettes' : null].filter(Boolean).join(' · ');
};
function WeightPanel(ws, p) {
  const today = todayISO(), last = ws.at(-1);
  const pts = ws.filter((w) => !ui.wRange || daysBetween(w.date, today) <= ui.wRange).map((w) => ({ date: w.date, v: w.kg }));
  const sl = L.slopePerWeek(ws.filter((w) => daysBetween(w.date, today) <= 90).map((w) => ({ date: w.date, v: w.kg })));
  const { b, whtr, bm } = bodyStats(p), r = p.remind;
  const line = [b ? `IMC ${fmt(b)}` : null, whtr ? `taille/hauteur ${fmt(whtr, 2)}` : null, bm ? `${fmt(bm * p.activity, 0)} kcal/j` : null].filter(Boolean).join(' · ');
  const days = DAY_ORDER.filter((d) => r.days.includes(d)).map((d) => ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][d]).join(', ');
  return [
    h('div', { class: 'card weight-card' },
      h('div', { class: 'wc-top' }, h('div', {}, h('p', { class: 'muted small' }, last ? `Dernière pesée · ${relDay(last.date).toLowerCase()}` : 'Aucune pesée'), h('p', { class: 'wc-val' }, last ? fmt(last.kg) : '–', h('small', {}, ' kg'))),
        sl != null ? h('span', { class: 'tag' }, `${fmtSigned(sl * 4.345, 1)} kg / mois`) : null),
      pts.length > 1 ? lineChart({ height: 150, series: [{ points: pts, color: cssVar('--blue'), thin: true, dots: true }, { points: L.movingAvg(pts), color: cssVar('--blue'), area: true }] }) : h('p', { class: 'hint' }, 'La courbe apparaît à la deuxième pesée.'),
      ws.length > 1 ? Chips([[30, '30 j'], [90, '90 j'], [365, '1 an'], [0, 'Tout']], ui.wRange, (v) => { ui.wRange = v; render(); }, 'mini') : null),
    Btn('Me peser', openWeigh, 'primary wide', 'plus'),
    h('div', { class: 'list' },
      Row({ ic: 'user', title: 'Mes chiffres', sub: line || 'IMC, poids de forme, dépense', onclick: () => openBodyStats(p) }),
      Row({ ic: 'bell', title: 'Rappels de pesée', sub: r.on && r.days.length ? `${days} à ${r.time}` : 'Désactivés', onclick: () => openReminders() }),
      ws.length ? Row({ ic: 'calendar', title: 'Historique', sub: `${ws.length} pesée${ws.length > 1 ? 's' : ''}`, onclick: openWeights }) : null),
  ];
}
const openReminders = () => openSheet('Rappels', (sh) => ReminderPanel(me(), () => { render(); sh.refresh(); }));
function openWeights() {
  openSheet('Pesées', (sh) => {
    const ws = mine(db.weights).sort(byDate);
    return [ws.length ? h('div', { class: 'list compact' }, [...ws].reverse().slice(0, 120).map((w, i, arr) => {
      const prev = arr[i + 1], c = condTxt(w);
      return h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(w.date)),
        h('span', {}, h('strong', {}, `${fmt(w.kg)} kg`), c ? h('small', { class: 'cond' + (c.includes('✓') ? '' : ' off') }, c) : null),
        h('span', { class: 'delta ' + (prev ? (w.kg > prev.kg ? 'up' : 'down') : '') }, prev ? fmtSigned(w.kg - prev.kg) : ''),
        h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer la pesée', onclick: () => { toTrash('p', w); render(); sh.refresh(); } }, icon('trash', 16)));
    })) : Empty('scale', 'Aucune pesée.')];
  }, { full: true });
}
function addWeight(date, kg, cond = {}) {
  if (kg == null || kg < 20 || kg > 400) { toast('Poids invalide'); return false; }
  const p = me();
  const ex = db.weights.find((w) => w.pid === p.id && w.date === date);
  const c = { fasted: cond.fasted ?? null, toilet: cond.toilet ?? null };
  if (ex) Object.assign(ex, { kg }, c); else db.weights.push({ id: uid(), pid: p.id, date, kg, ...c });
  save(); toast('Pesée enregistrée');
  return true;
}
function openWeigh() {
  const f = { kg: null, waist: null, date: todayISO(), fasted: true, toilet: true };
  const last = mine(db.weights).sort(byDate).at(-1);
  const YesNo = (label, key) => h('div', { class: 'yn' }, h('span', {}, label),
    Seg([[true, 'Oui'], [false, 'Non']], f[key], (v) => { f[key] = v; sh.refresh(); }));
  const sh = openSheet('Pesée', () => [
    h('div', { class: 'row2' },
      Field('Poids (kg)', numInput(f.kg, (e) => { f.kg = parseNum(e.target.value); }, { placeholder: last ? fmt(last.kg) : '70' })),
      h('div', { class: 'field' }, h('span', { class: 'label label-guide' }, 'Tour de taille (cm)', GuideBtn('waist')),
        numInput(f.waist, (e) => { f.waist = parseNum(e.target.value); }, { placeholder: 'facultatif', 'aria-label': 'Tour de taille (cm)' }))),
    h('div', { class: 'card tight yn-card' }, YesNo('À jeun ?', 'fasted'), YesNo('Passé aux toilettes ?', 'toilet')),
    h('p', { class: 'hint' }, 'Pour comparer d’une fois sur l’autre : le matin, à jeun, après les toilettes. Si ce n’est pas le cas, note-le : la pesée sera signalée.'),
    Field('Date', h('input', { class: 'input', type: 'date', value: f.date, onchange: (e) => { f.date = e.target.value || todayISO(); } })),
    Btn('Enregistrer', () => {
      if (f.kg == null && f.waist == null) return toast('Renseigne au moins une valeur');
      if (f.kg != null && !addWeight(f.date, f.kg, f)) return;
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
// ---------- Tuto : comment se mesurer (bonhomme animé) ----------
// Position du ruban sur la silhouette : [cx, cy, demi-largeur]
const BANDS = { neck: [60, 41, 8], shoulders: [60, 55, 31], chest: [60, 72, 25], arm: [91, 76, 7], waist: [60, 102, 21], hips: [60, 124, 25], thigh: [47, 150, 11], calf: [46, 198, 7] };
function MeasureFigure(key) {
  const [cx, cy, rx] = BANDS[key] || BANDS.waist;
  const body = [
    'M60 8a12 12 0 1 0 0.01 0', // tête
    'M54 33v8M66 33v8', // cou
    'M37 52q23-10 46 0l5 4-2 44q-2 13-6 22l3 14H37l3-14q-4-9-6-22l-2-44z', // tronc
    'M33 55l-8 40-3 32M87 55l8 40 3 32', // bras
    'M48 136l-3 50 1 40M72 136l3 50-1 40', // jambes
  ];
  return h('svg:svg', { viewBox: '0 0 120 236', class: 'mfig', role: 'img', 'aria-label': 'Où placer le mètre ruban' },
    body.map((d) => h('svg:path', { d, class: 'mfig-body' })),
    h('svg:ellipse', { cx, cy, rx: rx + 1, ry: 4.2, class: 'mfig-back' }),
    h('svg:ellipse', { cx, cy, rx: rx + 1, ry: 4.2, class: 'mfig-tape' }),
    h('svg:circle', { cx: cx + rx + 1, cy, r: 2.6, class: 'mfig-end' }));
}
const GuideBtn = (key) => h('button', { class: 'guide-btn', type: 'button', 'aria-label': 'Comment mesurer', onclick: (e) => { e.preventDefault(); openMeasureGuide(key); } }, '?');
function openMeasureGuide(key = 'waist') {
  let k = key;
  openSheet('Comment se mesurer', (sh) => [
    Chips(L.MEASURES, k, (x) => { k = x; sh.refresh(); }, 'scroll'),
    h('div', { class: 'guide' }, MeasureFigure(k),
      h('div', { class: 'guide-txt' }, h('h3', {}, L.MEASURES.find((x) => x[0] === k)[1]), h('p', {}, L.MEASURE_GUIDE[k]))),
    h('p', { class: 'hint' }, 'Règles d’or : mètre ruban souple, bien à plat sans serrer la peau, le matin, toujours au même endroit et dans la même position.'),
  ]);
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
    h('div', { class: 'row2' }, Btn('Ajouter', openMeasureForm, 'primary blue', 'plus'), Btn('Aide', () => openMeasureGuide(k), 'ghost', 'ruler')),
    IndicesCard(p, ms),
    Chips(L.MEASURES, k, (x) => { ui.mKey = x; render(); }, 'scroll'),
    h('div', { class: 'card tight' }, h('p', { class: 'label' }, `${lab} (cm)`),
      lineChart({ series: [{ points: v.map((m) => ({ date: m.date, v: m[k] })), color: cssVar('--blue'), area: true, dots: true }] })),
    lastAny ? h('div', { class: 'measure-grid' }, L.MEASURES.map(([key, l]) => {
      const vals = ms.filter((m) => m[key] != null);
      if (!vals.length) return null;
      const cur = vals.at(-1)[key], first = vals[0][key];
      return h('button', { class: 'measure' + (key === k ? ' on' : ''), type: 'button', onclick: () => { ui.mKey = key; render(); } },
        h('span', { class: 'muted small' }, l), h('strong', {}, fmt(cur), h('small', {}, ' cm')),
        vals.length > 1 ? h('span', { class: 'small delta ' + (cur > first ? 'up' : cur < first ? 'down' : '') }, `${fmtSigned(cur - first)} depuis le ${fmtDate(vals[0].date)}`) : null);
    })) : Empty('ruler', 'Aucune mensuration. Touche « Aide » pour bien commencer.'),
    ms.length ? Section('Relevés', null, h('div', { class: 'list compact' }, [...ms].reverse().slice(0, 20).map((m) =>
      h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(m.date)),
        h('span', { class: 'small' }, L.MEASURES.filter(([kk]) => m[kk] != null).map(([kk, ll]) => `${ll.split(' ').at(-1)} ${fmt(m[kk])}`).join(' · ')),
        h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer', onclick: async () => { if (await confirmSheet('Mettre ce relevé à la corbeille (30 jours) ?', 'Supprimer', true)) { toTrash('m', m); render(); } } }, icon('trash', 16)))))) : null,
  ];
}
const RANGE_DEF = { neck: 38, shoulders: 115, chest: 100, arm: 33, waist: 85, hips: 98, thigh: 56, calf: 37 };
// Champ de mesure : vide = « je ne sais pas » ; − / + partent de ta dernière valeur (pas de 0,5 cm)
function MeasureStepper(k, label, f, lastV) {
  const inp = numInput(f[k] ?? '', (e) => { f[k] = parseNum(e.target.value); }, { class: 'input ms-val', placeholder: lastV != null ? fmt(lastV, 1) : '–', 'aria-label': `${label} (cm)` });
  const step = (d) => {
    const base = f[k] ?? lastV ?? RANGE_DEF[k] ?? 50;
    f[k] = Math.max(5, Math.round((base + (f[k] == null && lastV != null ? d : f[k] == null ? 0 : d)) * 10) / 10);
    inp.value = String(f[k]).replace('.', ',');
    navigator.vibrate?.(8);
  };
  return h('div', { class: 'field' },
    h('span', { class: 'label label-guide' }, `${label} (cm)`, GuideBtn(k)),
    h('div', { class: 'ms' },
      h('button', { class: 'ms-btn', type: 'button', 'aria-label': `${label} moins 0,5`, onclick: () => step(-0.5) }, '−'),
      inp,
      h('button', { class: 'ms-btn', type: 'button', 'aria-label': `${label} plus 0,5`, onclick: () => step(0.5) }, '+')));
}
function openMeasureForm() {
  const f = { date: todayISO() };
  const lastM = L.latestMeasures(mine(db.measures));
  const sh = openSheet('Mensurations', () => [
    Field('Date', h('input', { class: 'input', type: 'date', value: f.date, onchange: (e) => { f.date = e.target.value || todayISO(); } })),
    Object.keys(lastM).length ? Btn('Reprendre mes dernières valeurs', () => { for (const [k] of L.MEASURES) if (f[k] == null && lastM[k]) f[k] = lastM[k].v; sh.refresh(); }, 'ghost wide small', 'repeat') : null,
    h('div', { class: 'row2 wrap' }, L.MEASURES.map(([k, l]) => MeasureStepper(k, l, f, lastM[k]?.v))),
    h('p', { class: 'hint' }, 'En gris : ta dernière mesure. − / + partent de là (0,5 cm), ou tape la valeur. Laisse vide ce que tu n’as pas mesuré. « ? » montre où placer le mètre ruban.'),
    Btn('Enregistrer', () => {
      const vals = {};
      for (const [k] of L.MEASURES) if (f[k] != null) { if (f[k] < 5 || f[k] > 300) return toast('Valeur invalide'); vals[k] = f[k]; }
      if (!Object.keys(vals).length) return toast('Renseigne au moins une mesure');
      addMeasure(f.date, vals); closeSheet(sh); render(); toast('Mensurations enregistrées');
    }, 'primary wide blue', 'check'),
  ], { full: true });
}
const SwitchBtn = (label, on, onclick) => h('button', { class: 'switch' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': label, onclick }, h('span', {}));
const WaterRemind = (p, re) => h('div', { class: 'card' }, h('div', { class: 'toggle-row' }, h('div', {}, h('h3', {}, 'Eau'), h('p', { class: 'muted small' }, p.water.on ? `Rappel à ${p.water.times.join(', ')}` : 'Quelques rappels par jour, pas plus de 4')),
  SwitchBtn('Rappels d’eau', p.water.on, () => { p.water.on = !p.water.on; save(); re(); pushResync(); })),
p.water.on ? h('div', { class: 'water-times' }, p.water.times.map((t, i) => h('input', { class: 'input', type: 'time', value: t, 'aria-label': `Heure du rappel ${i + 1}`, onchange: (e) => { const T = [...p.water.times]; if (/^\d{2}:\d{2}$/.test(e.target.value)) T[i] = e.target.value; else T.splice(i, 1); if (T.length) { p.water.times = [...new Set(T)].sort(); save(); } re(); pushResync(); } })),
  p.water.times.length < 4 ? Btn('Heure', () => { const n = ['12:00', '16:00', '20:00', '09:00', '21:00'].find((x) => !p.water.times.includes(x)); p.water.times = [...p.water.times, n].sort(); save(); re(); pushResync(); }, 'ghost small', 'plus') : null,
  p.water.times.length > 1 ? Btn('Retirer la dernière', () => { p.water.times = p.water.times.slice(0, -1); save(); re(); pushResync(); }, 'ghost small') : null) : null);
function ReminderPanel(p, re) {
  const r = p.remind;
  const nextDay = (() => { for (let i = 0; i < 8; i++) { const d = addDays(todayISO(), i); if (r.days.includes(new Date(d + 'T12:00').getDay())) return d; } return null; })();
  return [
    h('div', { class: 'card' },
      h('div', { class: 'toggle-row' }, h('div', {}, h('h3', {}, 'Pesée + tour de taille'), h('p', { class: 'muted small' }, r.on && nextDay ? `Prochain : ${relDay(nextDay)} à ${r.time}` : 'Désactivé')),
        h('button', { class: 'switch' + (r.on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(r.on), 'aria-label': 'Activer les rappels', onclick: () => { r.on = !r.on; save(); re(); pushResync(); } }, h('span', {}))),
      h('p', { class: 'label mt' }, 'Jours'),
      h('div', { class: 'days' }, DAY_ORDER.map((d) => h('button', { class: 'day' + (r.days.includes(d) ? ' on' : ''), type: 'button', 'aria-pressed': String(r.days.includes(d)),
        onclick: () => { r.days = r.days.includes(d) ? r.days.filter((x) => x !== d) : [...r.days, d]; save(); re(); pushResync(); } }, DAYS[d]))),
      Field('Heure', h('input', { class: 'input', type: 'time', value: r.time, onchange: (e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) { r.time = e.target.value; save(); re(); pushResync(); } } })),
      h('p', { class: 'hint' }, db.settings.push ? 'Notifications actives : tu seras prévenu à ces jours et à cette heure, même appli fermée.' : 'Pour être prévenu même appli fermée, active les notifications dans Réglages → Notifications.')),
    p.mobOff ? null : h('div', { class: 'card' }, h('div', { class: 'toggle-row' }, h('div', {}, h('h3', {}, 'Mobilité'), h('p', { class: 'muted small' }, 'Tous les jours, un message court et discret')),
      SwitchBtn('Rappel de mobilité', p.mobRemind.on, () => { p.mobRemind.on = !p.mobRemind.on; save(); re(); pushResync(); })),
    p.mobRemind.on ? Field('Heure', h('input', { class: 'input', type: 'time', value: p.mobRemind.time, onchange: (e) => { if (/^\d{2}:\d{2}$/.test(e.target.value)) { p.mobRemind.time = e.target.value; save(); re(); pushResync(); } } })) : null),
    WaterRemind(p, re),
  ];
}

// =============================================================== Le Big (coach IA)
// ---------- Le Big fête la fin de séance (animations CSS de l'avatar) ----------
const CELEB = {
  levelup: { tacleur: (c) => `Niveau ${c.lvl} ! Tu commences enfin à ressembler à quelque chose.`, cool: (c) => `Niveau ${c.lvl} atteint, bravo !`, ic: 'up' },
  pr: { tacleur: (c) => (c.n > 1 ? `${c.n} records d’un coup ? Ok… je retire ce que j’ai dit sur toi.` : 'Record ! Ok… je retire ce que j’ai dit sur toi.'), cool: (c) => (c.n > 1 ? `${c.n} nouveaux records, énorme !` : 'Nouveau record, énorme !'), ic: 'trophy' },
  legs: { tacleur: () => 'Leg day validé. Respect, la plupart fuient.', cool: () => 'Séance jambes : la base de tout. Bien joué.', ic: 'up' },
  tired: { tacleur: () => 'Venu fatigué quand même. Ça, c’est du mental.', cool: () => 'Même fatigué, tu es venu : c’est ça qui compte.', ic: 'shield' },
  run: { tacleur: () => 'Les jambes ont parlé. Va t’étirer, champion.', cool: () => 'Belle sortie, bien joué !', ic: 'shoe' },
  done: { tacleur: () => 'Séance pliée. Reviens vite, je surveille.', cool: () => 'Belle séance, continue comme ça !', ic: 'check' },
};
function BigCelebration(kind, c = {}) {
  if (!db.settings.bigAnim) return null;
  const k = CELEB[kind] || CELEB.done;
  const tone = db.settings.bigTone === 'cool' ? 'cool' : 'tacleur';
  return h('div', { class: 'celeb celeb-' + kind, role: 'img', 'aria-label': 'Le Big te félicite : ' + k[tone](c) },
    h('div', { class: 'celeb-stage' },
      h('span', { class: 'celeb-spark s1' }), h('span', { class: 'celeb-spark s2' }), h('span', { class: 'celeb-spark s3' }),
      h('img', { src: bigSrc(), alt: '', class: 'big-av celeb-av', width: 96, height: 96, decoding: 'async' }),
      h('span', { class: 'celeb-badge' }, icon(k.ic, 16))),
    h('p', { class: 'celeb-say' }, k[tone](c)));
}
function celebKind({ before, after, prs = 0, legs = 0, tired = false, run = false }) {
  if (after && before && after.lvl.n > before.lvl.n) return 'levelup';
  if (prs > 0) return 'pr';
  if (run) return 'run';
  if (legs >= 6) return 'legs';
  if (tired) return 'tired';
  return 'done';
}
// Bonnet de Noël du 1er décembre au 6 janvier
const bigSrc = () => { const t = todayISO().slice(5); return t >= '12-01' || t <= '01-06' ? 'icons/big-noel.webp' : 'icons/big.webp'; };
const BigAv = (cls = '') => h('img', { src: bigSrc(), alt: '', class: 'big-av ' + cls, width: 64, height: 64, decoding: 'async' });
const bigReady = () => (BIG_PROXY_URL ? !!db.settings.accessCode : !!db.settings.aiKey);
function Coach(p) {
  const log = db.coachLog.filter((c) => c.pid === p.id);
  const q = h('textarea', { class: 'input', rows: 3, maxLength: 1000, placeholder: 'Pose ta question au Big…', value: ui.coachQ, oninput: (e) => { ui.coachQ = e.target.value; } });
  const ready = bigReady();
  return [
    h('div', { class: 'big-head' }, BigAv('lg'),
      h('div', {}, h('h1', { class: 'sr-only' }, 'Le Big'), h('p', { class: 'muted' }, 'Ton coach. Il voit toutes tes séances, tes chronos et tes mensurations. Rien ne lui échappe.'))),
    ready ? null : SetupCard(),
    DebriefLine(false),
    h('button', { class: 'banner big', onclick: () => openWeeklyBilan() }, icon('chart'),
      h('span', {}, h('strong', {}, bilanDue(p) ? 'Ton bilan de la semaine est prêt' : 'Bilan de la semaine'), h('small', {}, 'Muscles travaillés, rangs gagnés, avis du Big')), h('span', { class: 'banner-cta' }, 'Voir')),
    h('div', { class: 'card violet-card' },
      h('p', { class: 'label' }, 'Questions rapides'),
      h('div', { class: 'chips wrap' }, C.QUESTIONS.map((x) => h('button', { class: 'chip-btn', type: 'button', onclick: () => { ui.coachQ = x; q.value = x; } }, x))),
      q,
      Btn(ui.coachBusy ? 'Le Big réfléchit…' : 'Demander au Big', runCoach, 'primary violet wide', 'sparkles', { disabled: ui.coachBusy || !ready }),
      h('button', { class: 'link small', type: 'button', onclick: copyPrompt }, 'Ou copier la question avec tes données (pour Claude / ChatGPT)')),
    ui.coachAnswer ? h('div', { class: 'card answer' }, h('p', { class: 'label' }, BigAv('sm'), ' ', ui.coachAnswer.q), C.renderMarkdown(ui.coachAnswer.a)) : null,
    log.length > (ui.coachAnswer ? 1 : 0) ? Section('Réponses précédentes', null, h('div', { class: 'list' }, log.slice(ui.coachAnswer ? 1 : 0, 8).map((c) =>
      Row({ ic: 'sparkles', tone: 'violet', title: c.q, sub: fmtDate(c.date), onclick: () => openSheet(fmtDate(c.date), () => [h('p', { class: 'label' }, c.q), C.renderMarkdown(c.a)], { full: true }) })))) : null,
    NotesCard(p),
    h('details', { class: 'card tight' }, h('summary', {}, 'Ce que le Big reçoit (sans ton prénom)'), h('pre', { class: 'ctx' }, C.buildContext(db, p.id, bigExtra(p.id)))),
    ready ? h('details', { class: 'card tight' }, h('summary', {}, 'Connexion du Big'), ConnectionInfo()) : null,
  ];
}
const bigExtra = (pid) => { const st = G.playerStats(db, pid); return { level: G.level(st.total), ach: G.achievements(db, pid).filter((a) => a.ok).length }; };
function NotesCard(p) {
  const f = { v: p.bigNotes || '' };
  return h('details', { class: 'card tight', open: !p.bigNotes }, h('summary', {}, 'Ce que le Big doit savoir'),
    h('div', { class: 'stack' },
      h('p', { class: 'hint' }, 'Tes objectifs, blessures, programme (ex. Push/Pull/Legs), matériel de ta salle, disponibilités… Envoyé au Big à chaque question.'),
      h('textarea', { class: 'input', rows: 5, maxLength: 1500, value: f.v, placeholder: 'Ex. : objectif prise de muscle + 100 m en 12 s. Programme PPL 4×/semaine. Gêne à l’épaule droite au développé militaire. Salle avec machines Technogym.',
        oninput: (e) => { f.v = e.target.value; } }),
      Btn('Enregistrer', () => { p.bigNotes = f.v.trim().slice(0, 1500); save(); toast('Le Big en tiendra compte'); }, 'primary wide', 'check')));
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
    Field('Personnalité du Big', h('select', { class: 'input', onchange: (e) => { db.settings.bigTone = e.target.value; save(); } },
      [['tacleur', 'Tacleur & strict (chambre, ne laisse rien passer)'], ['cool', 'Bienveillant']].map(([v, l]) => h('option', { value: v, selected: v === (db.settings.bigTone || 'tacleur') }, l)))),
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
    const a = await C.ask({ proxy: BIG_PROXY_URL || null, code: db.settings.accessCode, key: db.settings.aiKey, model: db.settings.aiModel, tone: db.settings.bigTone,
      ctx: C.buildContext(db, p.id, bigExtra(p.id)), q, signal: AbortSignal.timeout?.(90000) });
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
  const text = C.buildPrompt(C.buildContext(db, me().id, bigExtra(me().id)), ui.coachQ.trim() || C.QUESTIONS[0], db.settings.bigTone);
  try { await navigator.clipboard.writeText(text); toast('Copié : colle-le dans Claude ou ChatGPT'); } catch {
    openSheet('Copie le texte', () => [h('textarea', { class: 'input', rows: 14, readOnly: true, value: text, onfocus: (e) => e.target.select() })], { full: true });
  }
}

// =============================================================== Profil & réglages
// Choix du personnage : corps, peau, coupe, avec aperçu
function PersoPicker(per, set, body = true) {
  const ex = L.getEx(db, 'p-curl');
  return h('div', { class: 'perso' },
    ExoImg(ex, { equip: 'haltere', grip: 'supination' }, true, per),
    !body ? null : Seg([['M', 'Homme'], ['F', 'Femme']], per.sx, (sx) => set({ sx, skin: per.skin, cut: P3.CUTS[sx][0][0] })),
    h('p', { class: 'label' }, 'Couleur de peau'),
    h('div', { class: 'colors skins' }, P3.SKINS.map(([k, lab, c]) => h('button', { class: 'color' + (per.skin === k ? ' on' : ''), type: 'button', style: { '--c': c }, 'aria-label': `Peau ${lab.toLowerCase()}`, 'aria-pressed': String(per.skin === k), onclick: () => set({ ...per, skin: k }) }))),
    h('p', { class: 'label' }, 'Coupe'),
    Chips(P3.CUTS[per.sx], per.cut, (cut) => set({ ...per, cut }), 'wrap'));
}
function openPerso(first = false) {
  const p = me();
  let per = P3.persoOf(p);
  const seen = () => { if (!db.settings.persoSeen) { db.settings.persoSeen = true; S.save(); } };
  const sh = openSheet('Ton personnage', () => [
    h('p', { class: 'muted' }, 'C’est lui qui te montre les exercices. Tu pourras changer dans les Réglages.'),
    PersoPicker(per, (x) => { per = x; sh.refresh(); }),
    h('div', { class: 'row2 mt' }, Btn(first ? 'Plus tard' : 'Annuler', () => closeSheet(sh), 'ghost'),
      Btn('Choisir', () => { p.av = per; seen(); save(); closeSheet(sh); render(); keepImages(); toast('Personnage choisi'); }, 'primary', 'check')),
  ], { onClose: seen });
}
// Garde hors ligne les images des personnages utilisés sur ce téléphone
function keepImages() {
  navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ images: [...new Set(db.profiles.flatMap((p) => P3.filesOf(P3.persoOf(p))))] })).catch(() => {});
}
function ProfileFields(f, withWeight) {
  return [
    Field('Prénom', h('input', { class: 'input', value: f.name, maxLength: 30, autocomplete: 'given-name', oninput: (e) => { f.name = e.target.value; } })),
    h('p', { class: 'label' }, 'Sexe (pour le métabolisme)'),
    Seg([['M', 'Homme'], ['F', 'Femme']], f.sex, (v) => { f.sex = v; if (f.av) f.av = { ...P3.persoOf({ sex: v }), skin: f.av.skin }; f._r?.(); }),
    withWeight ? [h('p', { class: 'label' }, 'Ton personnage'), PersoPicker(P3.persoOf(f), (x) => { f.av = x; f._r?.(); }, false)] : null,
    h('div', { class: 'row2' },
      Field('Date de naissance', h('input', { class: 'input', type: 'date', value: f.birth || '', onchange: (e) => { f.birth = e.target.value || null; } })),
      Field('Taille (cm)', numInput(f.height, (e) => { f.height = parseNum(e.target.value); }, { placeholder: '178' }))),
    withWeight ? Field('Poids actuel (kg)', numInput(f.kg ?? '', (e) => { f.kg = parseNum(e.target.value); }, { placeholder: '72,5' })) : null,
    Field('Niveau d’activité', h('select', { class: 'input', onchange: (e) => { f.activity = Number(e.target.value); } }, L.ACTIVITY.map(([v, l]) => h('option', { value: String(v), selected: v === f.activity }, l)))),
    withWeight ? [
      h('p', { class: 'label' }, 'Rythme de progression'),
      Seg([['debutant', 'Débutant'], ['standard', 'Standard'], ['prudent', 'Prudent']], f.pace || 'standard', (v) => { f.pace = v; f._r?.(); }),
      h('p', { class: 'hint' }, { debutant: 'Moins d’un an de muscu : la charge monte vite tant que c’est facile.', standard: 'Pour la plupart : +2 reps si c’était facile, +1 sinon.', prudent: 'Reprise, blessure récente ou longue expérience : petits pas.' }[f.pace || 'standard']),
    ] : [
      h('p', { class: 'label' }, 'Couleur'),
      h('div', { class: 'colors' }, L.COLORS.map((c) => h('button', { class: 'color' + (f.color === c ? ' on' : ''), type: 'button', style: { '--c': c }, 'aria-label': 'Couleur ' + c, onclick: () => { f.color = c; f._r?.(); } }))),
    ],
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
  const p = { id: uid(), name: f.name.trim().slice(0, 30), sex: f.sex, birth: f.birth, height: f.height, activity: f.activity, color: f.color, av: P3.persoOf(f), remind: { on: true, days: [1, 3, 5], time: '08:00' }, water: { on: false, goal: null, times: ['10:30', '14:30', '18:00'] }, mobRemind: { on: false, time: '18:30' } };
  db.profiles.push(p); db.active = p.id;
  if (f.kg != null) db.weights.push({ id: uid(), pid: p.id, date: todayISO(), kg: f.kg });
  if (f.pace) db.settings.pace = f.pace;
  db.settings.persoSeen = true;
  save(); keepImages();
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
// ---------- Tutoriel de prise en main ----------
const TUTO = [
  ['dumbbell', 'Fonte : ta muscu', 'Démarre une séance, choisis tes exos et leur variante (barre, haltères, machine, prise, un bras…). En mode Surcharge, tes séries sont déjà remplies avec l’objectif du jour.'],
  ['check', 'Valide, note ton ressenti', 'Fais ta série, touche ✓, puis dis comment tu l’as sentie (Facile → À fond) : l’appli adapte ta progression. Glisse le numéro d’une série pour la déplacer.'],
  ['shoe', 'Foulée : tes sorties', 'Course, endurance, fractionné ou sprint : note distance et durée, ou tes chronos. Allure et records se calculent tout seuls.'],
  ['scale', 'Corps : pesée & mensurations', 'Pèse-toi le matin à jeun. Pour les mensurations, le bouton « ? » te montre où placer le mètre ruban. Dans « Assiette », coche en 10 secondes si tu as bien mangé : pas de calories à compter.'],
  ['big', 'Le Big, ton coach', 'Il analyse tes séances, fait un bilan après chacune et prépare la suivante. Dans son onglet, dis-lui tes objectifs dans « Ce que le Big doit savoir ».'],
  ['medal', 'Gagne des points', 'Chaque séance rapporte de l’XP, même les jours de fatigue. Monte de niveau, débloque des succès et fais grimper ton polygone de D à S.'],
  ['bell', 'Installe-la', 'iPhone : Safari → Partager → « Sur l’écran d’accueil », puis Réglages → Notifications. Garde ton lien perso secret : il permet de tout récupérer.'],
];
function openTutorial() {
  let i = 0;
  const first = !db.settings.tutoDone;
  let asked = false;
  const after = () => { if (first && !asked && !db.settings.push) { asked = true; setTimeout(openNotifOnboarding, 450); } };
  const done = () => { db.settings.tutoDone = true; S.save(); closeSheet(sh); after(); };
  const sh = openSheet('Bienvenue', (sh) => {
    const [ic, title, txt] = TUTO[i];
    return [
      h('div', { class: 'tuto' },
        h('div', { class: 'tuto-ic' }, ic === 'big' ? BigAv('lg') : icon(ic, 34)),
        h('h2', {}, title), h('p', {}, txt),
        h('div', { class: 'tuto-dots' }, TUTO.map((_, k) => h('span', { class: k === i ? 'on' : '' })))),
      h('div', { class: 'row2' },
        i < TUTO.length - 1 ? Btn('Passer', done, 'ghost') : Btn('Précédent', () => { i--; sh.refresh(); }, 'ghost'),
        i < TUTO.length - 1 ? Btn('Suivant', () => { i++; sh.refresh(); }, 'primary', 'right') : Btn('C’est parti', done, 'primary', 'check')),
    ];
  }, { onClose: () => { db.settings.tutoDone = true; S.save(); after(); } });
}
function renderOnboarding() {
  const f = newProfileDraft();
  const draw = () => root.replaceChildren(h('div', { class: 'onboard' },
    h('div', { class: 'ob-hero' }, Logo(72), h('h1', {}, APP_NAME), h('p', { class: 'muted' }, 'Muscu & sprint · surcharge progressive · le Big, ton coach IA')),
    h('div', { class: 'card' }, (f._r = draw, ProfileFields(f, true)),
      Btn('C’est parti', () => { if (!validProfile(f)) return; createProfile(f); render(); if (!db.settings.tutoDone) setTimeout(openTutorial, 350); }, 'primary wide', 'right')),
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
    Section('Ton personnage', null, h('div', { class: 'list' }, Row({ img: ExoImg(L.getEx(db, 'p-curl'), { equip: 'haltere' }), title: 'Changer de personnage', sub: 'Homme ou femme, couleur de peau, coupe', onclick: () => openPerso() }))),
    Section('Apparence', null, Seg([['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']], db.settings.theme || 'auto', (v) => { db.settings.theme = v; S.save(); applyTheme(); render(); sh.refresh(); })),
    Section('Progression', null,
      h('div', { class: 'card tight' },
        h('p', { class: 'label' }, 'Rythme de la surcharge progressive'),
        Seg([['debutant', 'Débutant'], ['standard', 'Standard'], ['prudent', 'Prudent']], db.settings.pace, (v) => { db.settings.pace = v; save(); sh.refresh(); }),
        h('p', { class: 'hint' }, { debutant: 'Monte plus vite quand tout est facile (charge directe près du haut de fourchette).', standard: '+2 reps si tes séries étaient faciles, +1 sinon.', prudent: '+1 rep à la fois, la charge ne monte que sans série très dure.' }[db.settings.pace]),
        h('p', { class: 'label mt' }, 'Séries au démarrage'),
        Seg([['prog', 'Surcharge (pré-remplies)'], ['free', 'Libre (vides)']], db.settings.prefill, (v) => { db.settings.prefill = v; save(); sh.refresh(); }))),
    Section('Notifications', null, NotifCard(sh)),
    Section('Séance', null,
      h('div', { class: 'toggle-row card tight' }, h('div', {}, h('h3', {}, 'Demander le ressenti'), h('p', { class: 'muted small' }, 'Après chaque série validée. Se change aussi exo par exo, avec le bouton « Ressenti »')),
        h('button', { class: 'switch' + (db.settings.askFeel ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(db.settings.askFeel), 'aria-label': 'Demander le ressenti',
          onclick: () => { db.settings.askFeel = !db.settings.askFeel; save(); sh.refresh(); } }, h('span', {}))),
      h('div', { class: 'toggle-row card tight' }, h('div', {}, h('h3', {}, 'Animations du Big'), h('p', { class: 'muted small' }, 'Il fête la fin de séance (coupées si « réduire les animations » est activé sur le téléphone)')),
        h('button', { class: 'switch' + (db.settings.bigAnim ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(db.settings.bigAnim), 'aria-label': 'Animations du Big',
          onclick: () => { db.settings.bigAnim = !db.settings.bigAnim; save(); sh.refresh(); } }, h('span', {}))),
      h('div', { class: 'toggle-row sub' }, h('div', {}, h('strong', {}, 'Onglet Mobilité'), h('p', { class: 'muted small' }, 'Dans Corps. Le masquer n’efface rien.')),
        SwitchBtn('Onglet Mobilité', !me().mobOff, () => { const q = me(); if (q.mobOff) delete q.mobOff; else q.mobOff = true; save(); render(); pushResync(); sh.refresh(); })),
      VoiceCard(sh),
      BandsCard(sh)),
    Section('Sécurité', null,
      h('div', { class: 'toggle-row card tight' }, h('div', {}, h('h3', {}, 'Verrouillage par code'), h('p', { class: 'muted small' }, S.isEncrypted() ? 'Actif : données chiffrées (AES-256)' : 'Chiffre toutes tes données sur le téléphone')),
        h('button', { class: 'switch' + (S.isEncrypted() ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(S.isEncrypted()), 'aria-label': 'Verrouillage par code', onclick: () => toggleLock(sh) }, h('span', {}))),
      h('div', { class: 'sec-list' }, [
        'Tes données vivent sur ton téléphone. La sauvegarde en ligne (facultative) est chiffrée avant de partir : le serveur ne peut pas la lire.',
        'Politique de sécurité stricte (CSP) : aucun script externe, connexions limitées à ton relais (le Big, sauvegarde, notifications).',
        'Aucune donnée n’est interprétée comme du code (protection XSS) et les imports sont validés champ par champ.',
      ].map((t) => h('p', {}, icon('shield', 15), t)))),
    Section('Sauvegarde', null, SyncCard(sh),
      h('p', { class: 'label mt' }, 'Fichier de sauvegarde'),
      h('div', { class: 'row2' }, Btn('Exporter', exportData, 'ghost', 'download'), Btn('Importer', importData, 'ghost', 'upload')),
      h('p', { class: 'hint' }, 'Exporter crée un fichier .json (iPhone : enregistre-le dans Fichiers / iCloud Drive). Importer le restaure sur n’importe quel téléphone. Les codes et clés ne sont jamais exportés.'),
      h('p', { class: 'label mt' }, 'Carnet en texte (.md)'),
      Btn('Enregistrer ou copier mon carnet', () => openCarnet(), 'ghost wide', 'download'),
      FolderCard(sh),
      h('p', { class: 'hint' }, `Tout ce que tu notes, sans perte, lisible dans n’importe quel éditeur. L’appli peut aussi le relire : Fonte → Ajouter une séance passée → Importer un texte.${db.settings.lastExport ? ` Dernière copie : ${relDay(new Date(db.settings.lastExport).toISOString().slice(0, 10)).toLowerCase()}.` : ''}`),
      h('div', { class: 'list mt' }, Row({ ic: 'trash', title: 'Corbeille', sub: `${(db.trash || []).filter((e) => e.item.pid === me().id).length} élément(s) · gardés 30 jours`, onclick: () => openTrash() })),
      Btn('Tout effacer', async () => { if (await confirmSheet('Effacer TOUTES les données de ce téléphone ? Action irréversible.', 'Tout effacer', true)) { db = S.wipe(); syncChecked = false; closeAllSheets(); render(); } }, 'danger-ghost wide', 'trash')),
    Section('Aide', null, h('div', { class: 'list' },
      Row({ ic: 'play', tone: 'blue', title: 'Revoir le tutoriel', onclick: () => { closeAllSheets(); openTutorial(); } }),
      Row({ ic: 'medal', tone: 'yellow', title: 'Mes succès', onclick: () => { closeAllSheets(); openAchievements(); } }),
      Row({ ic: 'lock', title: 'Contrôle de sécurité', sub: 'Relais, limites, code, verrouillage', onclick: () => openSecurity() }),
      Row({ ic: 'sliders', title: 'Outils développeur', sub: 'Diagnostic des notifications', onclick: () => openDiagnostic() }))),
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
  weekly: { on: p.weekly.on, time: p.weekly.time }, weigh: { on: p.remind.on, days: p.remind.days, time: p.remind.time },
  water: { on: p.water.on, times: p.water.times }, mob: { on: p.mobRemind.on && !p.mobOff, time: p.mobRemind.time } });
let pushTimer = 0;
function pushResync() {
  if (!db.settings.push || !Y.syncAvailable(db)) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => P.update(db.settings.accessCode, pushSchedule(me())).catch((e) => toast(e.message)), 1500);
}
// ---------- Contrôle de sécurité ----------
const EXAMPLE_CODES = ['lucas-7Gk2pQ9xR', 'pote-Vb4mT8zrW']; // exemples publiés dans l'ancien mode d'emploi
const codeStrong = (c) => c.length >= 20 && new Set(c).size >= 10 && /[0-9]/.test(c) && /[A-Za-z]/.test(c);
function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  while (out.length < 26) for (const b of crypto.getRandomValues(new Uint8Array(40))) if (b < 224 && out.length < 26) out += abc[b % 56];
  return out;
}
function openSecurity() {
  const st = { relay: null };
  const sh = openSheet('Contrôle de sécurité', () => {
    const c = db.settings.accessCode, r = st.relay, rows = [];
    const add = (ok, t, d) => rows.push(h('li', {}, h('strong', {}, `${ok == null ? '…' : ok ? '✅' : '⚠️'} ${t}`), h('p', { class: 'muted small' }, d)));
    if (BIG_PROXY_URL && c) {
      if (!r) add(null, 'Relais', 'Vérification…');
      else if (r.err) add(false, 'Relais', r.err);
      else {
        add(true, 'Relais à jour', 'Consignes du Big protégées, notifications limitées aux vrais services.');
        add(r.db, r.db ? 'Limites actives' : 'Limites partielles', r.db ? 'Mauvais codes bloqués, questions au Big plafonnées chaque jour.' : 'La base D1 « DB » n’est pas reliée au relais : le blocage et les quotas peuvent être contournés.');
      }
      if (EXAMPLE_CODES.includes(c)) add(false, 'Code public', 'Ton code est l’exemple du mode d’emploi, visible par tous. Change-le.');
      else add(codeStrong(c), codeStrong(c) ? 'Code solide' : 'Code trop faible', codeStrong(c) ? 'Impossible à deviner en pratique.' : 'Prends un code long et tiré au hasard : il protège ta sauvegarde.');
    } else add(true, 'Pas de code sur ce téléphone', 'Tes données ne quittent pas l’appareil, sauf si tu les exportes.');
    add(S.isEncrypted(), S.isEncrypted() ? 'Verrouillage actif' : 'Verrouillage éteint', S.isEncrypted() ? 'Les données sont chiffrées sur ce téléphone.' : 'Facultatif : quelqu’un qui a ton téléphone déverrouillé peut ouvrir l’appli.');
    return [h('ul', { class: 'secu-list' }, rows),
      Btn('Créer un code solide', async () => {
        const n = newCode();
        try { await navigator.clipboard.writeText(n); toast('Code copié : colle-le dans ACCESS_CODES sur Cloudflare'); } catch { openSheet('Nouveau code', () => [h('p', { class: 'secu-code' }, n)]); }
      }, 'wide', 'lock')];
  });
  if (BIG_PROXY_URL && db.settings.accessCode) {
    fetch(BIG_PROXY_URL.replace(/\/$/, '') + '/health', { headers: { 'x-access-code': db.settings.accessCode }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout?.(15000) })
      .then(async (r) => { st.relay = r.ok ? await r.json() : { err: r.status === 401 ? 'Code refusé par le relais.' : r.status === 429 ? 'Connexion bloquée 15 minutes après trop de mauvais codes.' : 'Ancienne version : colle le nouveau worker.js sur Cloudflare.' }; })
      .catch(() => { st.relay = { err: 'Relais injoignable.' }; }).finally(() => sh.refresh());
  }
}
// ---------- Outils développeur : diagnostic des notifications ----------
function openDiagnostic() {
  let res = null, busy = true;
  const run = async (sh) => { busy = true; sh?.refresh(); res = await P.diagnose(db.settings.accessCode); busy = false; sh?.refresh(); };
  const sh = openSheet('Diagnostic des notifications', (sh) => {
    if (busy || !res) return [h('p', { class: 'big-loading' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')), 'Vérification…')];
    const ok = (b) => h('span', { class: 'diag-ic ' + (b ? 'ok' : 'ko') }, icon(b ? 'check' : 'x', 15));
    const ago = res.relay?.lastCron ? Math.round((Date.now() - res.relay.lastCron) / 60000) : null;
    const lines = [
      [!res.ios || res.standalone, 'Appli installée sur l’écran d’accueil', res.ios ? (res.standalone ? 'Oui' : 'Non : Safari → Partager → « Sur l’écran d’accueil », puis ouvre l’appli depuis son icône') : 'Non nécessaire sur ce téléphone'],
      [res.supported, 'Notifications gérées', res.supported ? 'Oui' : 'Ce navigateur ne les gère pas (ou appli non installée)'],
      [res.perm === 'granted', 'Autorisation', { granted: 'Accordée', denied: 'Refusée : Réglages du téléphone → Notifications → Fonte', default: 'Pas encore demandée' }[res.perm] || res.perm],
      [Y.syncAvailable(db), 'Relais du Big connecté', Y.syncAvailable(db) ? 'Oui' : 'Non : connecte d’abord le Big avec ton code'],
      [res.sub, 'Abonnement sur ce téléphone', res.sub ? 'Oui' : 'Non : active les notifications dans Réglages'],
      [!!res.relay?.known, 'Abonnement connu du relais', res.relay ? (res.relay.known ? `Oui (${res.relay.devices} appareil${res.relay.devices > 1 ? 's' : ''} pour ton code)` : 'Non : désactive puis réactive les notifications') : res.err || '—'],
      [ago != null && ago <= 75, 'Rappels programmés (cron)', ago == null ? 'Aucun passage vu : vérifie le Cron Trigger « * * * * * » dans Cloudflare' : `Dernier passage noté il y a ${ago} min`],
    ];
    const sch = res.relay?.schedule;
    return [
      h('div', { class: 'list' }, lines.map(([b, t, d]) => h('div', { class: 'diag-row' }, ok(b), h('span', {}, h('strong', {}, t), h('small', {}, d))))),
      sch ? h('p', { class: 'hint' }, `Le relais a : pesée ${sch.weigh.on ? `à ${sch.weigh.time}, jours ${sch.weigh.days.map((d) => ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'][d]).join(' ')}` : 'désactivée'} · bilan ${sch.weekly.on ? `le dimanche à ${sch.weekly.time}` : 'désactivé'} · fuseau ${sch.tz}.`) : null,
      h('div', { class: 'row2' },
        Btn('Test immédiat', async () => { try { await P.test(db.settings.accessCode); toast('Envoyée : elle arrive dans quelques secondes'); } catch (e) { toast(e.message); } }, 'ghost', 'bell'),
        Btn('Test dans 1 min', async () => { try { await P.test(db.settings.accessCode, 60); toast('Programmée : ferme l’appli, elle doit arriver dans ~1 minute'); } catch (e) { toast(e.message); } }, 'ghost', 'timer')),
      h('p', { class: 'hint' }, 'Le test immédiat vérifie l’envoi. Le test « dans 1 minute » vérifie toute la chaîne des rappels programmés : s’il arrive avec 15 min de retard, le Cron Trigger est encore réglé sur « */15 ».'),
      Btn('Revérifier', () => run(sh), 'ghost wide small', 'repeat'),
    ];
  });
  run(sh);
}
// ---------- Notifications à la création du profil ----------
function openNotifOnboarding() {
  const p = me();
  if (!Y.syncAvailable(db)) return;
  if (P.isIOS() && !P.isStandalone()) { db.settings.notifAsk = true; S.save(); }
  openSheet('Tes rappels', (sh) => {
    const needInstall = P.isIOS() && !P.isStandalone();
    const dayTxt = DAY_ORDER.filter((d) => p.remind.days.includes(d)).map((d) => ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'][d]).join(', ');
    return [
      h('div', { class: 'tuto' }, h('div', { class: 'tuto-ic' }, icon('bell', 34)), h('h2', {}, 'Ne rate rien'),
        h('p', {}, `Rappel pesée + tour de taille (${dayTxt} à ${p.remind.time}) et ton bilan du dimanche soir. Modifiable à tout moment dans Corps → Poids → Rappels et Réglages.`)),
      needInstall ? [
        h('div', { class: 'card tight' }, h('h3', {}, 'D’abord : installe l’appli'),
          h('p', { class: 'muted small' }, 'Sur iPhone, les notifications ne marchent que depuis l’icône de l’écran d’accueil : Safari → Partager → « Sur l’écran d’accueil ». Ouvre ensuite Fonte depuis son icône : on te reproposera d’activer les rappels.')),
        Btn('Compris', () => closeSheet(sh), 'primary wide', 'check'),
      ] : [
        Btn('Activer les rappels', async () => {
          try { await P.enable(db.settings.accessCode, pushSchedule(p)); db.settings.push = true; db.settings.notifAsk = false; S.save(); toast('Rappels activés 🔔'); closeSheet(sh); }
          catch (e) { toast(e.message || 'Impossible d’activer les notifications'); }
        }, 'primary wide', 'bell'),
        Btn('Plus tard', () => { db.settings.notifAsk = false; S.save(); closeSheet(sh); }, 'ghost wide'),
      ],
    ];
  });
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
      h('div', { class: 'toggle-row sub' }, h('div', {}, h('strong', {}, 'Pesée + tour de taille'), h('p', { class: 'muted small' }, p.remind.on ? `${dayTxt} à ${p.remind.time} · à régler dans Corps → Poids → Rappels` : 'Désactivé')),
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
  closeAllSheets(); render(); folderSoon();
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
  ['weights', 'measures', 'workouts', 'sprints', 'coachLog', 'meals', 'mobProgs', 'mobLogs', 'water', 'debriefs', 'bigPlans', 'calib'].forEach((k) => { db[k] = db[k].filter(keep); });
  db.trash = (db.trash || []).filter((t) => t.item.pid !== p.id);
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
// ---------- Élastiques (aide aux tractions / dips) ----------
function BandsCard(sh) {
  const f = { name: '', kg: null };
  return h('div', { class: 'card tight' },
    h('h3', {}, 'Mes élastiques'),
    h('p', { class: 'muted small' }, 'Pour les exos au poids du corps : touche « + » sur une série pour passer en assisté et choisir l’élastique.'),
    db.settings.bands.length ? h('div', { class: 'list compact' }, db.settings.bands.map((b, i) => h('div', { class: 'hist-row' }, h('span', {}, b.name), h('span', { class: 'muted' }, `aide ≈ ${fmt(b.kg, 1)} kg`),
      h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Supprimer ${b.name}`, onclick: () => { db.settings.bands.splice(i, 1); save(); sh.refresh(); } }, icon('trash', 15))))) : null,
    h('div', { class: 'row2' },
      h('input', { class: 'input', placeholder: 'ex. Rouge', maxLength: 24, 'aria-label': 'Nom de l’élastique', oninput: (e) => { f.name = e.target.value; } }),
      numInput('', (e) => { f.kg = parseNum(e.target.value); }, { placeholder: 'Aide en kg', 'aria-label': 'Aide estimée en kg' })),
    Btn('Ajouter l’élastique', () => {
      const n = f.name.trim();
      if (!n || !(f.kg > 0)) return toast('Nom et aide en kg (ex. 20)');
      db.settings.bands = [...db.settings.bands, { name: n.slice(0, 24), kg: Math.min(150, f.kg) }].slice(0, 10); save(); sh.refresh();
    }, 'ghost wide small', 'plus'),
    h('p', { class: 'hint' }, 'Repère : un élastique léger aide d’environ 5–15 kg, un moyen 15–25 kg, un fort 25–40 kg. L’aide exacte varie selon la tension.'));
}
// ---------- Carnet en texte, sans perte ----------
const slug = (n) => norm(n).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moi';
function carnetPeriod(k) {
  const t = todayISO();
  if (k === 'all') return ['0000-01-01', '9999-12-31', null, 'complet'];
  if (k === 'month') return [t.slice(0, 7) + '-01', t.slice(0, 7) + '-31', `mois ${t.slice(5, 7)}/${t.slice(0, 4)}`, t.slice(0, 7)];
  const ws = k === 'last' ? L.weekStart(addDays(t, -7)) : L.weekStart(t);
  return [ws, addDays(ws, 6), `semaine du ${ws.split('-').reverse().join('/')}`, `semaine-${ws}`];
}
// Le dimanche et le lundi : proposer le carnet de la semaine (une fois), si rien n'est déjà copié sur l'ordinateur
const carnetWeek = () => (new Date().getDay() === 0 ? 'week' : 'last');
function carnetDue(p) {
  if (![0, 1].includes(new Date().getDay()) || folderOn) return false;
  const [a, b] = carnetPeriod(carnetWeek());
  return db.settings.carnetSeen !== a && [db.workouts, db.sprints, db.weights, db.measures].some((l) => l.some((x) => x.pid === p.id && x.date >= a && x.date <= b));
}
function openCarnet(k0 = null) {
  const p = me(), st = { k: k0 === 'week' ? carnetWeek() : 'all' };
  const text = () => { const [a, b, lab] = carnetPeriod(st.k); return K.buildCarnet(db, p.id, a, b, lab); };
  const done = () => { db.settings.lastExport = Date.now(); if (k0) db.settings.carnetSeen = carnetPeriod(carnetWeek())[0]; save(); };
  openSheet('Mon carnet', (sh) => {
    const md = text();
    return [
      Chips([['all', 'Tout'], ['month', 'Ce mois-ci'], ['week', 'Cette semaine'], ['last', 'Semaine dernière']], st.k, (k) => { st.k = k; sh.refresh(); }, 'wrap'),
      h('pre', { class: 'carnet' }, md.length > 6000 ? md.slice(0, 6000) + '\n…' : md),
      h('div', { class: 'row2' },
        Btn('Copier', async () => { try { await navigator.clipboard.writeText(md); done(); toast('Copié : colle-le dans une note'); } catch { toast('Copie impossible ici : utilise « Enregistrer »'); } }, 'ghost', 'copy'),
        Btn('Enregistrer', async () => {
          const name = `carnet-${slug(p.name)}-${carnetPeriod(st.k)[3]}${st.k === 'all' ? '-' + todayISO() : ''}.md`;
          try {
            const file = new File([md], name, { type: 'text/markdown' });
            if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Mon carnet Fonte & Foulée' }); done(); return; }
          } catch (e) { if (e?.name === 'AbortError') return; }
          download(name, md, 'text/markdown'); done(); toast('Carnet enregistré');
        }, 'primary', 'download')),
    ];
  }, { full: true, onClose: () => { if (k0) { db.settings.carnetSeen = carnetPeriod(carnetWeek())[0]; save(); render(); } } });
}
async function importCarnet(text) {
  const pid = me().id, c = K.parseCarnet(db, text, pid);
  const tot = ['workouts', 'sprints', 'weights', 'measures'].map((k) => c[k].length);
  if (!tot.some(Boolean)) return toast('Ce carnet est vide');
  if (!(await confirmSheet(`Carnet reconnu : ${tot[0]} séance${tot[0] > 1 ? 's' : ''}, ${tot[1]} sortie${tot[1] > 1 ? 's' : ''}, ${tot[2]} pesée${tot[2] > 1 ? 's' : ''}, ${tot[3]} relevé${tot[3] > 1 ? 's' : ''}.${c.bad.length ? ` ${c.bad.length} ligne${c.bad.length > 1 ? 's' : ''} non comprise${c.bad.length > 1 ? 's' : ''}, ignorée${c.bad.length > 1 ? 's' : ''}.` : ''} Ce que tu as déjà ne sera pas doublé.`, 'Ajouter'))) return;
  const before = gameSnapshot(pid), copy = JSON.parse(JSON.stringify(db)), n = K.mergeCarnet(copy, c, pid);
  const clean = S.sanitize(copy); // mêmes contrôles que toute donnée importée
  for (const k of ['workouts', 'sprints', 'weights', 'measures', 'meals', 'customEx']) db[k] = clean[k];
  save(); scheduleSync(2000); logProgress(pid, before, gameSnapshot(pid));
  closeAllSheets(); render();
  const s2 = n.workouts + n.sprints + n.weights + n.measures;
  toast(s2 ? `${s2} élément${s2 > 1 ? 's' : ''} ajouté${s2 > 1 ? 's' : ''}` : 'Tout était déjà dans l’appli');
}
// ---------- Copie automatique dans un dossier de l'ordinateur ----------
let folderOn = false, folderWait = false, folderTimer = null, folderMsg = '', folderBusy = false;
async function folderSync(ask = false) {
  if (!K.folderOk() || !db?.profiles.length || folderBusy) return;
  const d = await K.getFolder();
  folderOn = !!d;
  if (!d) return;
  folderBusy = true;
  try {
    const ok = await K.folderReady(d, ask), was = folderWait;
    folderWait = !ok;
    if (ok) { const r = await K.writeFolder(d, db, slug); folderMsg = `« ${d.name} » à jour, ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`; if (ask) toast(r.written ? `Dossier mis à jour (${r.written} fichier${r.written > 1 ? 's' : ''})` : 'Dossier déjà à jour'); }
    if (was !== folderWait && !sheets.length && ui.tab === 'home') render();
  } catch (e) { folderMsg = 'Écriture impossible : choisis de nouveau le dossier.'; if (ask) toast(folderMsg); } finally { folderBusy = false; }
}
const folderSoon = () => { if (!folderOn) return; clearTimeout(folderTimer); folderTimer = setTimeout(() => folderSync(), 6000); };
function FolderCard(sh) {
  if (!K.folderOk()) return h('p', { class: 'hint' }, 'Sur ordinateur, avec Chrome ou Edge, tu peux choisir un dossier : ton carnet s’y copie tout seul à chaque ouverture de l’appli.');
  return h('div', { class: 'card tight folder' }, h('h3', {}, 'Dossier de l’ordinateur'),
    h('p', { class: 'muted small' }, folderOn ? folderMsg || 'Dossier choisi.' : 'Un carnet .md par mois et une sauvegarde complète, copiés à chaque ouverture de l’appli ici.'),
    h('p', { class: 'hint' }, 'Ces fichiers sont lisibles par toute personne qui utilise cet ordinateur. Tes codes et clés n’y sont pas.'),
    h('div', { class: 'row2' }, Btn(folderOn ? 'Changer' : 'Choisir un dossier', async () => { try { await K.pickFolder(); } catch (e) { if (e?.name !== 'AbortError') toast('Dossier refusé par le navigateur'); return; } folderOn = true; await folderSync(true); sh.refresh(); }, 'ghost', 'file'),
      folderOn ? Btn('Arrêter', async () => { await K.dropFolder(); folderOn = folderWait = false; folderMsg = ''; sh.refresh(); toast('Copie arrêtée. Les fichiers déjà écrits restent.'); }, 'ghost', 'x') : null));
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
  applyTheme();
  // Un lien reçu ne remplace jamais en silence le code d'un téléphone déjà utilisé : sinon un lien piégé
  // enverrait tes données dans la sauvegarde de quelqu'un d'autre.
  let ask = null;
  if (pendingCode && pendingCode !== db.settings.accessCode) {
    if (db.profiles.length || db.settings.accessCode) ask = pendingCode;
    else { db.settings.accessCode = pendingCode; S.save(); setTimeout(() => toast('Connecté avec ton lien perso 💪'), 600); }
  }
  pendingCode = null;
  ui.tab = location.hash.slice(1) || 'home';
  if (!TABS.some((t) => t[0] === ui.tab)) ui.tab = 'home';
  if (db.profiles.length) handleSpecialHash();
  render();
  if (db.profiles.length && db.settings.achSeen == null) markAchSeen();
  if (db.profiles.length) keepWon();
  if (db.profiles.length) setTimeout(() => folderSync(), 3000); // laisse d'abord la synchro récupérer les séances du téléphone
  // Nouveauté v2.2 : le personnage est proposé une seule fois
  if (db.profiles.length && db.settings.tutoDone && !db.settings.persoSeen && !db.activeWorkout) setTimeout(() => { if (!sheets.length) openPerso(true); }, 1200);
  // iPhone : rappels proposés à l'inscription dans Safari → on les repropose au 1er lancement depuis l'écran d'accueil
  if (db.profiles.length && db.settings.notifAsk && !db.settings.push && P.isStandalone()) setTimeout(openNotifOnboarding, 800);
  if (ask) confirmInvite(ask); else checkSync();
}
async function confirmInvite(code) {
  const ok = await confirmSheet(`Ce lien veut connecter l’appli à un autre code (••••${code.slice(-3)}). Tes données seraient sauvegardées avec ce code, et toute personne qui le connaît pourrait les lire. Accepte seulement si c’est TON lien perso.`, 'C’est bien mon lien', true);
  if (ok) { db.settings.accessCode = code; await S.save(); syncChecked = false; syncErr = ''; render(); toast('Connecté avec ton lien perso 💪'); }
  checkSync();
}
window.addEventListener('ff:saveerror', () => toast('Échec de la sauvegarde (stockage plein ou bloqué)'));

// ---------- Mises à jour (appli sur l'écran d'accueil) ----------
// iPhone garde l'appli en mémoire et ne recharge jamais la page : on vérifie à chaque retour au premier plan,
// et on recharge dès qu'une nouvelle version a pris la main (sauf si une fenêtre est ouverte : au prochain passage).
let pendingReload = false;
function safeReload() {
  if (document.querySelector('.overlay') && document.visibilityState === 'visible') { pendingReload = true; return; }
  location.reload();
}
async function setupUpdates() {
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) safeReload(); });
    const check = () => reg.update().catch(() => {});
    setTimeout(keepImages, 4000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
      else if (pendingReload) location.reload();
    });
    window.addEventListener('focus', check);
    setInterval(check, 30 * 60 * 1000);
  } catch { /* aperçu hors GitHub Pages */ }
}
function boot() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    setupUpdates();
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
// Jamais dans le cadre d'un autre site (piège au clic)
if (window.top === window.self) boot();
