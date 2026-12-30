// Graphiques SVG légers (aucune librairie externe).
import { h, isoToDate, fmt } from './util.js';

let gid = 0;
export function lineChart({ series, height = 170, yFmt = (v) => fmt(v, 1), lowerIsBetter = false, pick = null, onPick = null }) {
  const pts = series.flatMap((s) => s.points);
  if (pts.length < 2) return h('div', { class: 'chart-empty' }, 'Ajoute au moins deux mesures pour voir la courbe.');
  const W = 340, H = height, pl = 38, pr = 10, pt = 12, pb = 22;
  const xs = pts.map((p) => isoToDate(p.date).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 864e5 * 3; x1 += 864e5 * 3; }
  let y0 = Math.min(...pts.map((p) => p.v)), y1 = Math.max(...pts.map((p) => p.v));
  const pad = (y1 - y0) * 0.15 || Math.max(1, Math.abs(y1) * 0.02);
  y0 -= pad; y1 += pad;
  const sx = (d) => pl + ((isoToDate(d).getTime() - x0) / (x1 - x0)) * (W - pl - pr);
  const sy = (v) => {
    const r = (v - y0) / (y1 - y0);
    return lowerIsBetter ? pt + r * (H - pt - pb) : H - pb - r * (H - pt - pb);
  };
  const id = 'g' + ++gid;
  const kids = [h('svg:defs', {}, series.filter((s) => s.area).map((s, i) =>
    h('svg:linearGradient', { id: id + i, x1: 0, y1: 0, x2: 0, y2: 1 },
      h('svg:stop', { offset: '0%', 'stop-color': s.color, 'stop-opacity': 0.28 }),
      h('svg:stop', { offset: '100%', 'stop-color': s.color, 'stop-opacity': 0 }))))];
  for (let i = 0; i <= 3; i++) {
    const v = y0 + ((y1 - y0) * i) / 3, y = sy(v);
    kids.push(h('svg:line', { x1: pl, x2: W - pr, y1: y, y2: y, class: 'grid' }));
    kids.push(h('svg:text', { x: pl - 6, y: y + 3.5, 'text-anchor': 'end', class: 'axis' }, yFmt(v)));
  }
  const d0 = new Date(x0), d1 = new Date(x1);
  const df = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  kids.push(h('svg:text', { x: pl, y: H - 5, class: 'axis' }, df(d0)));
  kids.push(h('svg:text', { x: W - pr, y: H - 5, 'text-anchor': 'end', class: 'axis' }, df(d1)));
  series.forEach((s, i) => {
    const P = [...s.points].sort((a, b) => a.date.localeCompare(b.date));
    if (!P.length) return;
    const line = P.map((p, j) => `${j ? 'L' : 'M'}${sx(p.date).toFixed(1)} ${sy(p.v).toFixed(1)}`).join('');
    if (s.area && P.length > 1) {
      const base = H - pb;
      kids.push(h('svg:path', { d: `${line}L${sx(P.at(-1).date).toFixed(1)} ${base}L${sx(P[0].date).toFixed(1)} ${base}Z`, fill: `url(#${id}${i})` }));
    }
    kids.push(h('svg:path', { d: line, fill: 'none', stroke: s.color, 'stroke-width': s.thin ? 1.4 : 2.4,
      'stroke-dasharray': s.dashed ? '4 4' : null, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: s.thin ? 0.55 : 1 }));
    if (s.dots && P.length <= 40) P.forEach((p) => kids.push(h('svg:circle', { cx: sx(p.date), cy: sy(p.v), r: 2.4, fill: s.color })));
    if (!s.thin) {
      const L = P.at(-1);
      kids.push(h('svg:circle', { cx: sx(L.date), cy: sy(L.v), r: 6, fill: s.color, opacity: 0.25 }));
      kids.push(h('svg:circle', { cx: sx(L.date), cy: sy(L.v), r: 3.5, fill: s.color }));
    }
  });
  const S0 = series[0].points;
  if (S0[pick]) kids.push(h('svg:line', { x1: sx(S0[pick].date), x2: sx(S0[pick].date), y1: pt, y2: H - pb, class: 'chart-pick' }), h('svg:circle', { cx: sx(S0[pick].date), cy: sy(S0[pick].v), r: 5, fill: series[0].color, class: 'chart-dot' }));
  return h('svg:svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' + (onPick ? ' tap' : ''), role: 'img', 'aria-label': 'Graphique d’évolution',
    onclick: onPick ? (e) => { const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; let k = 0; S0.forEach((p, i) => { if (Math.abs(sx(p.date) - x) <= Math.abs(sx(S0[k].date) - x)) k = i; }); onPick(k); } : null }, kids);
}
