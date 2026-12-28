// Utilitaires DOM & formats.
// SÉCURITÉ : tout le rendu passe par h() qui crée des nœuds DOM et du texte
// (jamais innerHTML) => aucune donnée saisie ne peut être interprétée comme du code.

export const SVGNS = 'http://www.w3.org/2000/svg';
const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'type', 'min', 'max', 'step',
  'placeholder', 'inputMode', 'autocomplete', 'maxLength', 'readOnly', 'accept', 'name', 'title',
  'tabIndex', 'rows', 'required', 'enterKeyHint', 'id', 'htmlFor']);

export function h(tag, attrs, ...kids) {
  const svg = tag.startsWith('svg:');
  const el = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') svg ? el.setAttribute('class', v) : (el.className = v);
      else if (k === 'style') {
        for (const s in v) s.startsWith('--') ? el.style.setProperty(s, v[s]) : (el.style[s] = v[s]);
      } else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (!svg && PROPS.has(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const c of kids) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

// ---------- Icônes (traits simples, currentColor) ----------
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ICONS = {
  home: ['M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z'],
  dumbbell: ['M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11'],
  bolt: ['M13 2 4.5 13.5H11L10 22l8.5-11.5H13z'],
  scale: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M7.5 10a4.5 4.5 0 0 1 9 0', 'M12 10l2-2.5'],
  sparkles: ['M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z', 'M19 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z'],
  plus: ['M12 5v14M5 12h14'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  x: ['M6 6l12 12M18 6 6 18'],
  trash: ['M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'],
  right: ['M9 6l6 6-6 6'],
  left: ['M15 6l-6 6 6 6'],
  up: ['M12 19V5M6 11l6-6 6 6'],
  down: ['M12 5v14M6 13l6 6 6-6'],
  bell: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21a2 2 0 0 0 4 0'],
  lock: ['M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z', 'M8 11V8a4 4 0 0 1 8 0v3'],
  trophy: ['M8 4h8v5a4 4 0 0 1-8 0z', 'M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4', 'M12 13v4M8 21h8M10 17h4v4h-4z'],
  copy: ['M9 9h10v12H9z', 'M5 15V3h10'],
  calendar: ['M4 6h16v15H4z', 'M4 10h16M8 3v4M16 3v4'],
  download: ['M12 4v11M7 10l5 5 5-5M5 20h14'],
  upload: ['M12 15V4M7 9l5-5 5 5M5 20h14'],
  timer: [circ(12, 13, 8), 'M12 9v4l2.5 2M9.5 2h5'],
  grip: [circ(9, 6, 1.1), circ(15, 6, 1.1), circ(9, 12, 1.1), circ(15, 12, 1.1), circ(9, 18, 1.1), circ(15, 18, 1.1)],
  dots: [circ(5, 12, 1.2), circ(12, 12, 1.2), circ(19, 12, 1.2)],
  flag: ['M5 21V4M5 4h11l-2 4 2 4H5'],
  edit: ['M4 20h4L19 9l-4-4L4 16z', 'M13 7l4 4'],
  user: [circ(12, 8, 4), 'M4 21a8 8 0 0 1 16 0'],
  sliders: ['M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1', circ(15, 6, 2), circ(9, 12, 2), circ(17, 18, 2)],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M8.5 12l2.5 2.5 4.5-5'],
  ruler: ['M3 17 17 3l4 4L7 21z', 'M7 13l2 2M10 10l2 2M13 7l2 2'],
  flame: ['M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1.5 2 2 2 2s-1-3 1-7z'],
  info: [circ(12, 12, 9), 'M12 11v6M12 7.5v.5'],
  play: ['M7 4l13 8-13 8z'],
  shoe: ['M3 17V8l4.5 1.2 2 3.3 5 1.5 5.2 1.2A2 2 0 0 1 21 17v1H3z', 'M9.5 13l1.6-2M12.5 14l1.4-2'],
  pulse: ['M3 12h4l2.5-6 4 12 2.5-6H21'],
  repeat: ['M17 3l3 3-3 3', 'M20 6H8a4 4 0 0 0-4 4v1', 'M7 21l-3-3 3-3', 'M4 18h12a4 4 0 0 0 4-4v-1'],
  link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
  chart: ['M4 20V10M10 20V4M16 20v-7M22 20H2'],
  medal: [circ(12, 15, 5), 'M8.5 11 6 3h4l2 5 2-5h4l-2.5 8'],
  leaf: ['M5 19C4 10 9 4 20 4c0 11-6 16-15 15Z', 'M5 19c3-5 6-8 10-10'],
  mic: ['M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z', 'M5 11a7 7 0 0 0 14 0', 'M12 18v3', 'M8.5 21h7'],
  camera: ['M4 8h3l2-2.5h6L17 8h3v11H4Z', circ(12, 13, 3.5)],
  file: ['M6 3h8l4 4v14H6Z', 'M14 3v4h4'],
};
export function icon(name, size = 22) {
  return h('svg:svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' },
  (ICONS[name] || ICONS.info).map((d) => h('svg:path', { d })));
}

// ---------- Dates ----------
const z = (n) => String(n).padStart(2, '0');
export function todayISO(d = new Date()) { return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
export function isoToDate(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
export function daysBetween(a, b) { return Math.round((isoToDate(b) - isoToDate(a)) / 864e5); }
export function addDays(iso, n) { const d = isoToDate(iso); d.setDate(d.getDate() + n); return todayISO(d); }
export function fmtDate(iso) { return isoToDate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); }
export function fmtDateLong(iso) {
  const s = isoToDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function relDay(iso) {
  const d = daysBetween(todayISO(), iso);
  if (d === 0) return "Aujourd'hui";
  if (d === 1) return 'Demain';
  if (d === -1) return 'Hier';
  return fmtDate(iso);
}

// ---------- Nombres ----------
export function fmt(n, d = 1) {
  if (n == null || !Number.isFinite(n)) return '–';
  return n.toLocaleString('fr-FR', { maximumFractionDigits: d });
}
export function fmtSigned(n, d = 1) { if (n == null || !Number.isFinite(n)) return '–'; return (n > 0 ? '+' : n < 0 ? '−' : '±') + fmt(Math.abs(n), d); }
export function parseNum(v) {
  if (v == null) return null;
  const s = String(v).trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export function fmtDur(sec) {
  sec = Math.max(0, Math.floor(sec));
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  return hh ? `${hh}h${z(mm)}` : `${mm}:${z(ss)}`;
}
export function fmtRest(sec) { return sec >= 60 ? `${fmt(sec / 60, 1)} min` : `${sec} s`; }

export function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------- Toast & téléchargements ----------
let toastEl = null, toastT = 0;
// action : { label, fn } → bouton dans le toast (ex. « Annuler »), affiché plus longtemps
export function toast(msg, kind = '', action = null) {
  if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); }
  toastEl.className = 'toast show ' + kind + (action ? ' has-action' : '');
  toastEl.replaceChildren(...(kind === 'pr' ? [icon('trophy', 18)] : []), h('span', {}, msg),
    ...(action ? [h('button', { class: 'toast-btn', type: 'button', onclick: () => { toastEl.classList.remove('show'); action.fn(); } }, action.label)] : []));
  clearTimeout(toastT);
  toastT = setTimeout(() => toastEl.classList.remove('show'), action ? 5000 : 2800);
}
export function download(name, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
