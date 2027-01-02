// Écrans de Corps → Mobilité : programmes, séance guidée, gêne, éditeur
import * as B from './mobil.js';
import { h, icon, todayISO, fmtDate, relDay, uid, toast, parseNum, addDays } from './util.js';
import { lineChart } from './charts.js';
import { IMGS } from './imgs.js';

export function mobUI(X) {
  const { me, save, render, openSheet, closeSheet, Section, Empty, Field, Btn, Seg, Chips, Row, numInput, paint, confirmSheet, toTrash, pencil, cssVar, beep, wakeAudio, isLeg, isSprint } = X;
  const DB = () => X.db();
  const mine = () => DB().mobProgs.filter((p) => p.pid === me().id);
  const TONE = { soin: '--orange', skill: '--lime', souple: '--green' };

  const Img = (id, big = false) => {
    const k = B.exo(id)?.img;
    if (!k || IMGS[k] == null) return h('span', { class: 'exo-img none' + (big ? ' big' : '') }, icon('pulse', big ? 44 : 24));
    const el = h('span', { class: 'exo-img' + (big ? ' big' : ''), 'aria-hidden': 'true' });
    paint(el, IMGS[k], big);
    return el;
  };
  function Ring(part, label, tone, size = 54) {
    const NS = 'http://www.w3.org/2000/svg', C = 138.2, el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
    const s = el('svg', { viewBox: '0 0 54 54', width: size, height: size, class: 'mob-ring', 'aria-hidden': 'true' });
    s.append(el('circle', { cx: 27, cy: 27, r: 22, class: 'rg-bg' }));
    if (part > 0) { const c = el('circle', { cx: 27, cy: 27, r: 22, class: 'rg-fg', 'stroke-dasharray': `${C * Math.min(1, part)} ${C}`, transform: 'rotate(-90 27 27)' }); c.style.stroke = `var(${tone})`; s.append(c); }
    const t = el('text', { x: 27, y: 31.5, 'text-anchor': 'middle' }); t.textContent = label; s.append(t);
    return s;
  }
  const painScale = (v, on) => h('div', { class: 'pain', role: 'radiogroup', 'aria-label': 'Douleur de 0 à 10' }, Array.from({ length: 11 }, (_, i) =>
    h('button', { class: 'pn' + (v === i ? ' on' : ''), type: 'button', role: 'radio', 'aria-checked': String(v === i), onclick: () => on(i) }, String(i))));
  const Sw = (title, sub, on, fn) => h('div', { class: 'toggle-row' }, h('div', {}, h('strong', {}, title), h('p', { class: 'muted small' }, sub)),
    h('button', { class: 'switch' + (on ? ' on' : ''), type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': title, onclick: fn }, h('span', {})));

  // ---------- Onglet ----------
  function Panel() {
    const db = DB(), t = todayISO(), P = mine(), act = P.filter((p) => !p.end);
    const due = act.map((p) => ({ p, items: B.dueItems(db, p, t) })).filter((x) => x.items.length && B.weekCount(db, x.p, t) < 7);
    const n = due.reduce((a, x) => a + x.items.length, 0);
    const morning = B.morningDue(db, me().id, t);
    const group = (cat) => { const L = P.filter((p) => p.cat === cat); return L.length ? Section(B.CATS[cat], null, h('div', { class: 'list' }, L.map((p) => ProgRow(p, t)))) : null; };
    return [
      morning.map((m) => MorningCard(m)),
      n ? h('div', { class: 'card mob-today' },
        h('div', {}, h('p', { class: 'muted small' }, 'Aujourd’hui'), h('h3', {}, due.length === 1 ? due[0].p.name : `${due.length} programmes`), h('p', { class: 'muted small' }, `${n} exo${n > 1 ? 's' : ''} · environ ${B.estMin(due.flatMap((x) => x.items))} min`)),
        due.length === 1 ? Btn('Commencer', () => play(due[0].p, due[0].items), 'primary wide', 'play')
          : h('div', { class: 'mob-pick' }, due.map((x) => Btn(`${x.p.name} · ${B.estMin(x.items)} min`, () => play(x.p, x.items), 'ghost wide', 'play'))))
        : act.length ? h('div', { class: 'card mob-today' }, h('div', { class: 'mob-ok' }, icon('check', 20), h('div', {}, h('strong', {}, 'Rien de prévu aujourd’hui'), h('p', { class: 'muted small' }, 'Tu peux quand même ouvrir un programme et le faire.')))) : null,
      P.length ? null : Empty('pulse', 'Ici, tu fais ce qui aide le reste : soigner une gêne, débloquer un mouvement, gagner en souplesse.'),
      group('soin'), group('skill'), group('souple'),
      Btn('Ajouter un programme', openAdd, P.length ? 'ghost wide' : 'primary wide', 'plus'),
      h('p', { class: 'hint' }, 'Information générale, pas un avis médical. En cas de douleur qui dure, vois un médecin ou un kiné.'),
    ];
  }
  function ProgRow(p, t) {
    const db = DB(), wc = B.weekCount(db, p, t), c = TONE[p.cat];
    const ring = p.end ? Ring(1, '✓', '--green') : p.cat === 'skill' ? Ring(p.phase / p.phases.length, `${p.phase + 1}/${p.phases.length}`, c)
      : p.min ? Ring(B.weekMinutes(db, p, t) / p.min, `${B.weekMinutes(db, p, t)}′`, c) : Ring(wc / p.week, `${wc}/${p.week}`, c);
    const ph = p.phases[p.phase], last = B.logsOf(db, p).at(-1);
    const sub = p.end ? 'Terminé' : p.cat === 'skill' ? ph.name : p.min ? `Objectif ${p.min} min par semaine` : p.phases.length > 1 ? `Phase ${p.phase + 1} : ${ph.name}` : `${p.week} séance${p.week > 1 ? 's' : ''} par semaine`;
    return h('button', { class: 'row mob-row', type: 'button', onclick: () => openProg(p.id) }, ring,
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, p.name), h('span', { class: 'row-sub' }, sub),
        p.maxPain != null && last?.pain != null ? h('span', { class: 'row-sub' }, `Dernière douleur : ${last.pain}/10`) : null), icon('right', 18));
  }
  function MorningCard({ p, l }) {
    return h('div', { class: 'card mob-morning' }, h('strong', {}, `${p.name} : et ce matin ?`), h('p', { class: 'muted small' }, `Douleur au réveil, après ta séance ${l.date === addDays(todayISO(), -1) ? 'd’hier' : `du ${fmtDate(l.date)}`}.`),
      painScale(null, (v) => { l.next = v; save(); render(); toast(v > p.maxPain ? 'C’est trop : allège ou repose-toi, et parles-en si ça dure.' : v > (l.pain ?? v) ? 'Noté. Plus que pendant la séance : reste au même niveau.' : 'Noté, c’est bon signe.'); }));
  }

  // ---------- Fiche d'un programme ----------
  function openProg(id) {
    const sh = openSheet(mine().find((p) => p.id === id)?.name || 'Programme', () => {
      const db = DB(), t = todayISO(), p = mine().find((x) => x.id === id);
      if (!p) return [Empty('pulse', 'Programme supprimé.')];
      const Ls = B.logsOf(db, p), ph = p.phases[p.phase], due = B.dueItems(db, p, t), adv = B.advice(db, p), re = () => { save(); render(); sh.refresh(); };
      const P1 = Ls.filter((l) => l.pain != null).slice(-40).map((l) => ({ date: l.date, v: l.pain })), P2 = Ls.filter((l) => l.next != null).slice(-40).map((l) => ({ date: l.date, v: l.next }));
      const leg = p.zone === 'jambes' ? B.legLoad(db, p.pid, t, isLeg, isSprint) : null;
      const legTxt = leg ? [leg.sprint ? `${leg.sprint} sprint${leg.sprint > 1 ? 's' : ''}` : null, leg.run ? `${leg.run} sortie${leg.run > 1 ? 's' : ''}` : null, leg.legs ? `${leg.legs} séance${leg.legs > 1 ? 's' : ''} avec les jambes` : null].filter(Boolean).join(', ') : '';
      return [
        p.end ? h('div', { class: 'card tight mob-ok' }, icon('trophy', 20), h('div', {}, h('strong', {}, 'Programme terminé'), h('p', { class: 'muted small' }, `Le ${fmtDate(p.end)}. Le pistol squat et le handstand push-up sont aussi dans tes exos Fonte.`))) : null,
        adv === 'down' ? h('div', { class: 'card tight unusual' }, h('p', {}, icon('info', 16), h('span', {}, h('strong', {}, `Douleur au-dessus de ta limite (${p.maxPain}/10).`), ' Allège la prochaine séance ou repose-toi. Si ça continue, vois ton kiné ou ton médecin.')))
          : adv === 'up' && p.phase < p.phases.length - 1 && !p.end ? h('div', { class: 'card tight mob-ok' }, icon('check', 20), h('p', {}, 'Trois séances de suite sous ta limite : tu peux envisager la suite.')) : null,
        Btn(due.length ? `Commencer · ${B.estMin(due)} min` : 'Refaire quand même', () => play(p, due.length ? due : ph.items), due.length ? 'primary wide' : 'ghost wide', 'play'),
        h('div', { class: 'list' }, p.phases.map((x, i) => Phase(p, x, i, re))),
        p.maxPain != null ? h('div', { class: 'card tight prog' }, h('p', { class: 'label' }, 'Douleur'), P1.length + P2.length ? [
          lineChart({ series: [{ points: P1, color: cssVar('--orange'), dots: true }, { points: P2, color: cssVar('--blue'), dots: true }], yFmt: (v) => String(Math.round(v)) }),
          h('div', { class: 'cmp-leg' }, h('p', {}, h('i', { class: 'c-orange' }), h('span', {}, 'Pendant la séance')), h('p', {}, h('i', { class: 'c-blue' }), h('span', {}, 'Le lendemain matin'))),
        ] : h('p', { class: 'hint' }, 'La courbe apparaît après ta première séance.'), h('p', { class: 'hint' }, `Ta limite : ${p.maxPain}/10.`)) : null,
        leg ? h('p', { class: 'hint' }, legTxt ? `Tes jambes ont aussi eu, sur 7 jours : ${legTxt}. Tiens-en compte.` : 'Aucun autre effort de jambes sur 7 jours.') : null,
        Ls.length ? Section('Séances', null, h('div', { class: 'list compact' }, [...Ls].reverse().slice(0, 20).map((l) => h('div', { class: 'hist-row' }, h('span', { class: 'muted' }, fmtDate(l.date)),
          h('span', { class: 'small' }, `${l.done.length} exo${l.done.length > 1 ? 's' : ''} · ${Math.max(1, Math.round(l.done.reduce((a, d) => a + d.sec, 0) / 60))} min`, l.pain != null ? h('small', {}, `Douleur ${l.pain}/10${l.next != null ? `, lendemain ${l.next}/10` : ''}`) : null),
          pencil(`Modifier la séance du ${fmtDate(l.date)}`, () => editLog(p, l, re), 'icon-btn sm hist-edit'))))) : null,
        h('div', { class: 'list' },
          Row({ ic: 'edit', title: 'Modifier le programme', onclick: () => openEdit(p, () => sh.refresh()) }),
          Row({ ic: 'copy', title: 'Copier en texte', sub: 'Pour le garder ou le donner', onclick: () => navigator.clipboard.writeText(B.programText(p)).then(() => toast('Programme copié'), () => toast('Copie impossible')) })),
        h('div', { class: 'card tight' }, h('p', { class: 'label' }, 'Confidentialité'),
          Sw('Le Big peut le voir', 'Sinon, il n’en sait rien.', p.big, () => { p.big = !p.big; re(); }),
          Sw('Copier dans le dossier du PC', 'Sinon, il reste dans l’appli et sa sauvegarde chiffrée.', p.pc, () => { p.pc = !p.pc; re(); })),
        Btn('Supprimer ce programme', async () => { if (await confirmSheet(`Mettre « ${p.name} » à la corbeille ? Tes séances reviennent si tu le restaures.`, 'Supprimer', true)) { toTrash('g', p); closeSheet(sh); render(); } }, 'danger-ghost wide', 'trash'),
      ];
    }, { full: true });
  }
  function Phase(p, x, i, re) {
    const cur = i === p.phase && !p.end, done = i < p.phase || !!p.end, today = todayISO();
    return h('details', { class: 'mob-phase' + (cur ? ' cur' : done ? ' done' : ''), open: cur || null },
      h('summary', {}, h('span', { class: 'mob-n' }, done ? icon('check', 16) : !cur && x.lock ? icon('lock', 15) : String(i + 1)),
        h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, x.name || `Étape ${i + 1}`), x.crit ? h('span', { class: 'row-sub' }, x.crit) : null)),
      h('div', { class: 'mob-items' }, x.items.map((it) => h('div', { class: 'mob-it' }, Img(it.ex), h('div', {}, h('strong', {}, it.name), h('p', { class: 'muted small' }, B.itemTxt(it)))))),
      cur ? h('div', { class: 'mob-act' },
        x.crit ? Btn(x.val.includes(today) ? `Critère réussi aujourd’hui (${x.val.length}/2)` : `J’ai réussi le critère (${x.val.length}/2)`, () => {
          if (x.val.includes(today)) return toast('Déjà noté aujourd’hui : refais-le un autre jour.');
          x.val.push(today); re(); if (x.val.length >= 2) next(p, i, re);
        }, 'ghost wide small', 'check') : null,
        !x.crit || x.val.length >= 2 ? Btn(i < p.phases.length - 1 ? 'Passer à la suite' : 'J’ai terminé', () => next(p, i, re), (x.crit || B.advice(DB(), p) === 'up' ? 'primary' : 'ghost') + ' wide small', 'right') : null)
        : Btn(done ? 'Revenir à cette étape' : 'Aller à cette étape', () => (done ? (p.phase = i, delete p.end, re()) : next(p, i - 1, re)), 'ghost wide small'));
  }
  // Passer à l'étape suivante : la douleur et l'accord du soignant sont vérifiés avant
  async function next(p, i, re) {
    const n = p.phases[i + 1];
    if (B.advice(DB(), p) === 'down' && !(await confirmSheet(`Ta dernière douleur dépasse ta limite (${p.maxPain}/10). Il vaut mieux rester ici. Continuer quand même ?`, 'Continuer'))) return;
    if (!n) { p.end = todayISO(); re(); toast('Programme terminé, bravo !'); return; }
    if (p.phases.slice(p.phase + 1, i + 2).some((x) => x.lock) && !(await confirmSheet(`« ${n.name} » demande l’accord de ton kiné ou de ton médecin. Tu l’as ?`, 'Oui, il est d’accord'))) return;
    p.phase = i + 1; delete p.end; re(); toast(`Étape ${i + 2} : ${n.name}`);
  }

  // ---------- Séance guidée ----------
  function play(p, items) {
    const steps = [];
    items.forEach((it, i) => { for (let s = 1; s <= it.sets; s++) for (const sd of it.side === 'both' ? ['Gauche', 'Droite'] : [it.side === 'L' ? 'Gauche' : it.side === 'R' ? 'Droite' : '']) steps.push({ it, i, s, sd }); });
    const S = { k: 0, rest: null, run: null, pain: null, ask: false, end: false, done: new Map(), start: Date.now(), note: '', saved: false, stopped: false };
    let sh = null, tick = null, wake = null;
    navigator.wakeLock?.request('screen').then((w) => { wake = w; if (S.saved) w.release(); }, () => {});
    const log = () => {
      if (S.saved || !S.done.size) return null; S.saved = true;
      const l = { id: uid(), pid: p.pid, prog: p.id, date: todayISO(), start: S.start, phase: p.phase, pain: S.pain, next: null, note: '', done: [...S.done.values()] };
      DB().mobLogs.push(l); save(); return l;
    };
    const mark = (st) => { const d = S.done.get(st.i) || { n: st.it.name, s: 0, v: st.it.v, u: st.it.u, sec: 0 }; d.s++; d.sec += st.it.u === 's' ? st.it.v : st.it.v * 3; S.done.set(st.i, d); };
    const REST = (a, b) => (a.i === b.i && a.s === b.s ? 8 : 30);
    // après une série : repos, ou question sur la douleur si l'exo est fini
    const after = () => { const a = steps[S.k], b = steps[S.k + 1]; mark(a); S.run = null; if (p.maxPain != null && (!b || b.i !== a.i)) { S.ask = true; } else go(b ? REST(a, b) : 0); sh.refresh(); };
    const go = (r) => { S.k++; S.ask = false; if (S.k >= steps.length) { S.end = true; stop(); return; } S.rest = r ? { end: Date.now() + r * 1000, total: r } : null; };
    const stop = () => { clearInterval(tick); tick = null; wake?.release().catch(() => {}); };
    const clock = h('strong', { class: 'mob-t' }), lab = h('span', { class: 'mob-tl' }), arc = Ring(0.0001, '', '--lime', 190), fg = arc.querySelector('.rg-fg');
    arc.querySelector('text').remove();
    const paintClock = () => {
      const c = S.rest || S.run; if (!c) return;
      const left = Math.max(0, (c.end - Date.now()) / 1000), n = Math.ceil(left);
      clock.textContent = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
      fg.setAttribute('stroke-dasharray', `${138.2 * (1 - left / c.total)} 138.2`); fg.style.stroke = `var(${S.rest ? '--blue' : '--lime'})`;
      if (left <= 0) { beep(); navigator.vibrate?.([120, 60, 120]); if (S.rest) { S.rest = null; sh.refresh(); } else after(); }
    };
    const View = () => {
      if (S.end) {
        const l = log(); if (l) render();
        const tot = [...S.done.values()];
        return [h('div', { class: 'mob-fin' }, icon('check', 34), h('h3', {}, 'Séance terminée'), h('p', { class: 'muted' }, `${tot.length} exo${tot.length > 1 ? 's' : ''} · ${Math.max(1, Math.round((Date.now() - S.start) / 60000))} min`)),
          S.stopped ? h('p', { class: 'warn-t' }, 'Tu as arrêté un exo à cause de la douleur. Si ça se répète, parles-en à ton kiné ou à ton médecin.') : null,
          p.maxPain != null ? h('p', { class: 'hint' }, 'L’appli te demandera demain matin comment ça va : c’est le meilleur indicateur.') : null,
          Btn('Fermer', () => closeSheet(sh), 'primary wide', 'check')];
      }
      const st = steps[S.k], it = st.it, nx = steps[S.k + 1], e = B.exo(it.ex);
      if (S.ask) return [h('h3', {}, 'Douleur pendant cet exo ?'), h('p', { class: 'muted' }, it.name),
        painScale(null, (v) => {
          S.pain = Math.max(S.pain ?? 0, v);
          if (v > p.maxPain) { S.stopped = true; toast(`Au-dessus de ta limite (${p.maxPain}/10) : la prochaine fois, moins longtemps ou moins profond.`); }
          go(nx ? 30 : 0); sh.refresh();
        }), h('p', { class: 'hint' }, '0 : rien. 10 : la pire possible.'),
        S.stopped ? Btn('Arrêter la séance ici', () => { S.end = true; stop(); sh.refresh(); }, 'ghost wide', 'x') : null];
      const head = [h('p', { class: 'muted small' }, `Exo ${st.i + 1} sur ${items.length} · série ${st.s} sur ${it.sets}`), h('h3', { class: 'mob-h' }, it.name, st.sd ? h('span', { class: 'tag' }, st.sd) : null)];
      const timer = () => { queueMicrotask(paintClock); return h('div', { class: 'mob-clock' }, arc, h('div', {}, clock, lab)); };
      if (S.rest) {
        lab.textContent = 'Repos';
        return [head, timer(), h('p', { class: 'muted center' }, 'Ensuite : ', B.target({ ...it, sets: 1 }).replace('1 × ', '') + (it.u === 'r' ? ' reps' : ''), st.sd ? `, ${st.sd.toLowerCase()}` : ''),
          h('div', { class: 'row2' }, Btn('+15 s', () => { S.rest.end += 15000; S.rest.total += 15; }, 'ghost'), Btn('Passer', () => { S.rest = null; sh.refresh(); }, 'primary', 'right'))];
      }
      lab.textContent = S.run ? 'Tiens bon' : '';
      return [head, S.run ? timer() : h('div', { class: 'mob-img' }, Img(it.ex, true)), h('p', { class: 'mob-cue' }, [it.note.replace(/^./, (c) => c.toUpperCase()), e?.cue].filter(Boolean).join('. ').replace(/\.\. /g, '. ')),
        it.u === 's' ? (S.run ? Btn('Série finie', after, 'ghost wide', 'check') : Btn(`Lancer ${B.fmtSec(it.v)}`, () => { wakeAudio(); S.run = { end: Date.now() + it.v * 1000, total: it.v }; sh.refresh(); }, 'primary wide', 'play'))
          : Btn(`${it.v} reps faites`, () => { wakeAudio(); after(); }, 'primary wide', 'check'),
        h('div', { class: 'row2' }, Btn('Passer cet exo', () => { const j = steps.findIndex((x, q) => q > S.k && x.i > st.i); S.run = null; if (j < 0) { S.end = true; stop(); } else S.k = j; sh.refresh(); }, 'ghost small'),
          p.maxPain != null ? Btn('Ça fait mal', () => { S.run = null; S.ask = true; if (!S.done.has(st.i)) mark(st); const j = steps.findIndex((x, q) => q > S.k && x.i > st.i); S.k = (j < 0 ? steps.length : j) - 1; sh.refresh(); }, 'ghost small', 'info') : Btn('Terminer', () => { S.end = true; stop(); sh.refresh(); }, 'ghost small'))];
    };
    sh = openSheet(p.name, View, { full: true, onClose: () => { stop(); const l = !S.end && log(); if (l) { render(); toast('Séance gardée avec ce que tu as fait', '', { label: 'Annuler', fn: () => { const db = DB(); db.mobLogs = db.mobLogs.filter((x) => x !== l && x.id !== l.id); save(); render(); } }); } S.saved = true; } });
    tick = setInterval(paintClock, 200);
  }
  function editLog(p, l, re) {
    const f = { pain: l.pain, next: l.next };
    const sh = openSheet('Modifier', () => [h('p', { class: 'muted' }, `${p.name} · ${fmtDate(l.date)}`),
      h('div', { class: 'list compact' }, l.done.map((d) => h('div', { class: 'hist-row' }, h('span', {}, d.n), h('span', { class: 'muted small' }, `${d.s} × ${d.u === 's' ? B.fmtSec(d.v) : d.v}`)))),
      p.maxPain != null ? [h('p', { class: 'label' }, 'Douleur pendant'), painScale(f.pain, (v) => { f.pain = v; sh.refresh(); }), h('p', { class: 'label' }, 'Le lendemain matin'), painScale(f.next, (v) => { f.next = v; sh.refresh(); })] : null,
      Btn('Enregistrer', () => { Object.assign(l, f); closeSheet(sh); re(); }, 'primary wide', 'check'),
      Btn('Supprimer cette séance', () => { toTrash('l', l); closeSheet(sh); re(); }, 'danger-ghost wide', 'trash')]);
  }

  // ---------- Ajouter / modifier ----------
  function openAdd() {
    const sh = openSheet('Ajouter un programme', () => [
      Section('Modèles', null, h('div', { class: 'list' }, B.MODELS.map((m) => { const p = B.parseProgram(m.text); return h('button', { class: 'row', type: 'button', onclick: () => { closeSheet(sh); openReview(p); } }, Img(p.phases.at(-1).items[0].ex),
        h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, p.name), h('span', { class: 'row-sub' }, m.desc)), icon('right', 18)); }))),
      Section('Le tien', null, h('div', { class: 'list' },
        Row({ ic: 'copy', title: 'Coller un texte', sub: 'Un programme écrit par toi, ton kiné ou une IA', onclick: () => { closeSheet(sh); openPaste(); } }),
        Row({ ic: 'edit', title: 'Le créer à la main', sub: 'Tu choisis les exos un par un', onclick: () => { closeSheet(sh); openReview({ name: '', cat: 'soin', zone: null, maxPain: null, week: 3, min: null, phase: 0, phases: [{ name: 'Mes exos', crit: '', lock: false, val: [], items: [] }] }); } }))),
      h('p', { class: 'hint' }, 'Tes programmes sont à toi seul : les autres personnes qui utilisent l’appli ne les voient pas.')]);
  }
  function openPaste() {
    const f = { t: '' };
    const sh = openSheet('Coller un programme', () => [
      h('textarea', { class: 'input', rows: 11, maxLength: 20000, placeholder: 'Programme : Épaule\nDouleur max : 3/10\nSéances par semaine : 3\nPhase 1 : Tenir\n- Gainage latéral : 3 x 30 s, par côté', oninput: (e) => { f.t = e.target.value; } }),
      h('p', { class: 'hint' }, 'Un exo par ligne, avec un tiret. « 3 x 30 s » pour une durée, « 3 x 12 » pour des reps.'),
      Btn('Lire et vérifier', () => { const p = B.parseProgram(f.t); if (!p) return toast('Il faut au moins « Programme : nom » et un exo avec un tiret.'); closeSheet(sh); openReview(p); }, 'primary wide', 'check')]);
  }
  const openReview = (p) => openEdit(p, () => {}, true);
  function openEdit(p0, after, isNew = false) {
    const p = JSON.parse(JSON.stringify(p0));
    const swap = (a, i, d) => { const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; sh.refresh(); };
    const sh = openSheet(isNew ? 'Vérifier le programme' : 'Modifier le programme', () => [
      Field('Nom', h('input', { class: 'input', value: p.name, maxLength: 60, placeholder: 'Genou, épaule, grand écart…', oninput: (e) => { p.name = e.target.value; } })),
      Seg(Object.entries(B.CATS), p.cat, (v) => { p.cat = v; sh.refresh(); }),
      h('div', { class: 'row2' }, Field('Séances par semaine', numInput(p.week, (e) => { p.week = Math.min(7, Math.max(1, Math.round(parseNum(e.target.value)) || 3)); })),
        Field('Douleur max (0 à 10)', numInput(p.maxPain, (e) => { const v = parseNum(e.target.value); p.maxPain = v == null ? null : Math.min(10, Math.max(0, Math.round(v))); }, { placeholder: 'aucune' }))),
      p.phases.map((ph, i) => h('div', { class: 'card tight mob-ed' },
        h('div', { class: 'mob-edh' }, h('input', { class: 'input', value: ph.name, maxLength: 80, 'aria-label': `Nom de l’étape ${i + 1}`, placeholder: `Étape ${i + 1}`, oninput: (e) => { ph.name = e.target.value; } }),
          p.phases.length > 1 ? h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'Supprimer l’étape', onclick: async () => { if (!ph.items.length || await confirmSheet('Supprimer cette étape et ses exos ?', 'Supprimer', true)) { p.phases.splice(i, 1); p.phase = Math.min(p.phase, p.phases.length - 1); sh.refresh(); } } }, icon('trash', 16)) : null),
        p.phases.length > 1 ? h('input', { class: 'input', value: ph.crit, maxLength: 160, 'aria-label': 'Critère pour passer à la suite', placeholder: 'Critère pour passer à la suite (facultatif)', oninput: (e) => { ph.crit = e.target.value; } }) : null,
        i ? Sw('Demande l’accord du kiné', 'Une question avant d’y passer.', ph.lock, () => { ph.lock = !ph.lock; sh.refresh(); }) : null,
        ph.items.map((it, j) => h('div', { class: 'mob-it edit' }, Img(it.ex), h('button', { class: 'mob-ib', type: 'button', onclick: () => openItem(it, () => sh.refresh()) }, h('strong', {}, it.name), h('span', { class: 'muted small' }, B.itemTxt(it))),
          j ? h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Monter ${it.name}`, onclick: () => swap(ph.items, j, -1) }, icon('up', 16)) : null,
          h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': `Retirer ${it.name}`, onclick: () => { ph.items.splice(j, 1); sh.refresh(); } }, icon('x', 16)))),
        Btn('Ajouter un exo', () => pickExo((it) => { ph.items.push(it); sh.refresh(); }), 'ghost wide small', 'plus'))),
      Btn('Ajouter une étape', () => { p.phases.push({ name: '', crit: '', lock: false, val: [], items: [] }); sh.refresh(); }, 'ghost wide', 'plus'),
      Btn('Enregistrer', () => {
        p.name = p.name.trim(); p.phases = p.phases.filter((x) => x.items.length); p.phase = Math.min(p.phase, Math.max(0, p.phases.length - 1));
        if (!p.name || !p.phases.length) { if (!p.phases.length) p.phases = [{ name: '', crit: '', lock: false, val: [], items: [] }]; sh.refresh(); return toast('Il faut un nom et au moins un exo.'); }
        const db = DB();
        if (isNew) db.mobProgs.push({ ...p, id: uid(), pid: me().id, big: false, pc: false }); else { const o = db.mobProgs.find((x) => x.id === p0.id); if (o) { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, p); } }
        save(); closeSheet(sh); render(); after(); toast(isNew ? 'Programme ajouté' : 'Programme modifié');
      }, 'primary wide', 'check'),
    ], { full: true });
  }
  function pickExo(cb) {
    const f = { q: '' }, box = h('div', { class: 'list' });
    const draw = () => {
      const q = f.q.trim(), nq = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), hit = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(nq);
      const L = B.EXOS.filter((e) => !nq || hit(e.name) || e.alias.some(hit));
      box.replaceChildren(...L.map((e) => h('button', { class: 'row', type: 'button', onclick: () => done({ ex: e.id, name: e.name, sets: 3, u: e.u, v: e.v, side: e.side ? 'both' : null, freq: null, note: '' }) }, Img(e.id), h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, e.name), h('span', { class: 'row-sub' }, e.cue)))),
        ...(q ? [Row({ ic: 'plus', title: `Créer « ${q} »`, sub: 'Sans image', onclick: () => done({ ex: null, name: q.slice(0, 80), sets: 3, u: 'r', v: 10, side: null, freq: null, note: '' }) })] : []));
    };
    const sh = openSheet('Choisir un exo', () => [h('input', { class: 'input search', type: 'search', placeholder: 'Chercher ou créer', oninput: (e) => { f.q = e.target.value; draw(); } }), box]);
    const done = (it) => { closeSheet(sh); openItem(it, () => cb(it), true); };
    draw();
  }
  function openItem(it, after, isNew = false) {
    const f = { ...it };
    const sh = openSheet(it.name, () => [Img(f.ex, true),
      Seg([['s', 'Durée'], ['r', 'Reps']], f.u, (v) => { if (v !== f.u) { f.u = v; f.v = v === 's' ? 30 : 10; } sh.refresh(); }),
      h('div', { class: 'row2' }, Field('Séries', numInput(f.sets, (e) => { f.sets = parseNum(e.target.value); })), Field(f.u === 's' ? 'Secondes' : 'Reps', numInput(f.v, (e) => { f.v = parseNum(e.target.value); }))),
      h('p', { class: 'label' }, 'Côté'), Chips([[null, 'Les deux ensemble'], ['both', 'Chaque côté'], ['L', 'Gauche'], ['R', 'Droite']], f.side, (v) => { f.side = v; sh.refresh(); }),
      h('p', { class: 'label' }, 'Fréquence'), Chips([[null, 'Comme le programme'], [7, 'Tous les jours'], [3, '3 par semaine'], [2, '2 par semaine']], f.freq, (v) => { f.freq = v; sh.refresh(); }),
      Field('Consigne', h('input', { class: 'input', value: f.note, maxLength: 200, placeholder: 'Descente 4 s, dos plaqué…', oninput: (e) => { f.note = e.target.value; } })),
      Btn(isNew ? 'Ajouter' : 'Valider', () => {
        const s = Math.round(f.sets), v = Math.round(f.v);
        if (!(s >= 1 && s <= 20) || !(v >= 1 && v <= (f.u === 's' ? 900 : 200))) return toast('Vérifie les séries et la durée.');
        Object.assign(it, f, { sets: s, v, note: f.note.trim() }); closeSheet(sh); after();
      }, 'primary wide', 'check')]);
  }
  return { Panel, MorningCard, morning: () => (me().mobOff ? [] : B.morningDue(DB(), me().id, todayISO())), play };
}
