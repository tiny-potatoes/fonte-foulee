// Personnage des images : corps (homme / femme), couleur de peau et coupe, assemblés sur le téléphone.
// Une planche par corps ; un masque dit où est la peau ; chaque coupe est un petit morceau de tête posé par-dessus.
import { IMGS, THUMB_GRID, PATCH } from './imgs.js';

export const SKINS = [['neutre', 'Gris', '#a9a9ad'], ['clair', 'Claire', '#ecc4a6'], ['dore', 'Dorée', '#d3a076'], ['mat', 'Mate', '#a8744f'], ['fonce', 'Foncée', '#6b4431']];
export const CUTS = { M: [['degrade', 'Dégradé'], ['middle', 'Middle part'], ['boucles', 'Boucles'], ['ras', 'Rasé']], F: [['queue', 'Queue de cheval'], ['carre', 'Carré'], ['chignon', 'Chignon']] };
const TONE = { clair: [1.55, 1.06, 0.80], dore: [1.22, 0.78, 0.52], mat: [0.80, 0.52, 0.36], fonce: [0.40, 0.235, 0.165] };
export function cleanPerso(a) {
  if (!a || typeof a !== 'object') return null;
  const sx = a.sx === 'F' ? 'F' : 'M';
  return { sx, skin: SKINS.some((s) => s[0] === a.skin) ? a.skin : 'neutre', cut: CUTS[sx].some((c) => c[0] === a.cut) ? a.cut : CUTS[sx][0][0] };
}
export const persoOf = (p) => cleanPerso(p?.av) || { sx: p?.sex === 'F' ? 'F' : 'M', skin: 'neutre', cut: p?.sex === 'F' ? 'queue' : 'degrade' };
const alt = (a) => a.cut !== CUTS[a.sx][0][0];
const pre = (a) => (a.sx === 'F' ? 'f' : '');
const F = (n) => `img/exos-${n}.webp?v=4`; // changer le numéro quand les planches changent
export const hdUrl = (a, i) => F(`${pre(a)}hd${Math.floor(i / 4) + 1}`);
export const miniUrl = (a) => F(`${pre(a)}mini${alt(a) ? '-' + a.cut : ''}`);
// Rien à assembler : l'image de la planche suffit
export const plainBig = (a) => a.skin === 'neutre' && !alt(a);
export const plainMini = (a) => a.skin === 'neutre';
const N = Object.keys(IMGS).length;
// Fichiers utiles à ce personnage (gardés hors ligne)
export function filesOf(a) {
  const n = (k, u) => Array.from({ length: Math.ceil(N / k) }, (_, i) => F(`${pre(a)}${u}${i + 1}`));
  const tone = a.skin !== 'neutre';
  return [miniUrl(a), ...(tone ? [F(`${pre(a)}mini${alt(a) ? '-' + a.cut : ''}-m`)] : []), ...n(4, 'hd'), ...(tone ? n(16, 'm') : []),
    ...(alt(a) ? PATCH[a.cut].files.flatMap((_, k) => [F(`c-${a.cut}${k + 1}`), ...(tone ? [F(`c-${a.cut}${k + 1}-m`)] : [])]) : [])];
}
const imgs = new Map();
function load(url) {
  if (!imgs.has(url)) {
    const im = new Image();
    im.src = url;
    imgs.set(url, im.decode().then(() => im));
    imgs.get(url).catch(() => imgs.delete(url));
    if (imgs.size > 10) imgs.delete(imgs.keys().next().value); // la mémoire d'un téléphone est comptée
  }
  return imgs.get(url);
}
// Table : valeur de départ → valeur teintée, en lumière réelle, avec des reflets qui ne brûlent pas
const lut = {};
function table(skin) {
  return (lut[skin] ||= TONE[skin].map((t) => Uint8Array.from({ length: 256 }, (_, v) => {
    let q = ((v / 255) ** 2.2) * t;
    if (q > 0.8) q = 0.8 + 0.2 * (1 - Math.exp(-(q - 0.8) / 0.2));
    return Math.round(255 * q ** (1 / 2.2));
  })));
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function tint(ctx, mctx, w, h, skin) {
  const im = ctx.getImageData(0, 0, w, h), d = im.data, m = mctx.getImageData(0, 0, w, h).data, T = table(skin);
  for (let i = 0; i < d.length; i += 4) {
    const a = m[i + 3];
    if (a < 4 || (d[i] > 251 && d[i + 1] > 251 && d[i + 2] > 251)) continue;
    const k = a / 255;
    for (let c = 0; c < 3; c++) d[i + c] += (T[c][d[i + c]] - d[i + c]) * k;
  }
  ctx.putImageData(im, 0, 0);
}
const toUrl = (c, q) => new Promise((ok, ko) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : ko(new Error('image'))), 'image/jpeg', q));
const urls = new Map();
const once = (key, fn) => {
  if (!urls.has(key)) { urls.set(key, fn()); urls.get(key).catch(() => urls.delete(key)); }
  const bigs = [...urls.keys()].filter((k) => k.startsWith('b|'));
  if (bigs.length > 16) { const k = bigs[0], u = urls.get(k); urls.delete(k); u.then((x) => setTimeout(() => URL.revokeObjectURL(x), 60000), () => {}); }
  return urls.get(key);
};
const id = (a) => `${a.sx}|${a.skin}|${a.cut}`;
export const bigImage = (a, i) => once(`b|${id(a)}|${i}`, async () => {
  const S = 1000, c = canvas(S, S), x = c.getContext('2d', { willReadFrequently: true });
  const tone = a.skin !== 'neutre', p = alt(a) ? PATCH[a.cut] : null, b = p?.at[i]; // [x, y, l, h, fichier, x dans le fichier, y]
  const [base, mask, pc, pm] = await Promise.all([load(hdUrl(a, i)), tone ? load(F(`${pre(a)}m${Math.floor(i / 16) + 1}`)) : null,
    b ? load(F(`c-${a.cut}${b[4]}`)) : null, b && tone ? load(F(`c-${a.cut}${b[4]}-m`)) : null]);
  x.drawImage(base, (i % 2) * S, Math.floor((i % 4) / 2) * S, S, S, 0, 0, S, S);
  if (pc) x.drawImage(pc, b[5], b[6], b[2], b[3], b[0], b[1], b[2], b[3]);
  if (tone) {
    const m = canvas(S, S), y = m.getContext('2d', { willReadFrequently: true }), k = i % 16;
    y.drawImage(mask, (k % 4) * 500, Math.floor(k / 4) * 500, 500, 500, 0, 0, S, S);
    if (pm) { y.clearRect(b[0], b[1], b[2], b[3]); y.drawImage(pm, b[5] / 2, b[6] / 2, b[2] / 2, b[3] / 2, b[0], b[1], b[2], b[3]); }
    tint(x, y, S, S, a.skin);
  }
  return toUrl(c, 0.92);
});
export const miniImage = (a) => once(`m|${id(a)}`, async () => {
  const [base, mask] = await Promise.all([load(miniUrl(a)), load(miniUrl(a).replace('.webp', '-m.webp'))]);
  const w = base.naturalWidth, h = base.naturalHeight, c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }), m = canvas(w, h), y = m.getContext('2d', { willReadFrequently: true });
  x.drawImage(base, 0, 0); y.drawImage(mask, 0, 0, w, h);
  tint(x, y, w, h, a.skin);
  return toUrl(c, 0.9);
});
export { THUMB_GRID };
