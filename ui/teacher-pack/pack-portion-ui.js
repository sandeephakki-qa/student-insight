// Teacher Pack: the Portion tab. Pick a test and one of her subjects, then tick the chapters that are in it. One tap per chapter, saved at once into the pack.
import { srT } from '../../core/render-i18n.js';
import { esc } from '../../core/dom-helpers.js';
import { chaptersFor, getPortion, setPortion, toggleChapter } from '../../bal/teacher-pack/pack-portion.js';

const mySubjects = sec => (sec.subjects || []).filter(s => (sec.subject_ids || []).includes(s.id));
export function poInit(tp, sec) {
  const o = tp.po = tp.po || {};
  if (!sec.tests.some(t => t.id === o.t)) o.t = sec.tests.length ? sec.tests[sec.tests.length - 1].id : null;
  const subs = mySubjects(sec);
  if (!subs.some(s => s.id === o.s)) o.s = (subs.find(s => chaptersFor(sec, s.id).length) || subs[0])?.id ?? null;
  return o;
}

export function portionHtml(tp, sec) {
  const o = poInit(tp, sec), st = tp.state, i = tp.sec;
  const pills = (items, cur, key) => `<div class="tp-pills" role="group">${items.map(x => `<button type="button" class="tp-pill" data-tp="${key}" data-id="${esc(x.id)}" aria-pressed="${x.id === cur}">${esc(x.name)}</button>`).join('')}</div>`;
  const klass = st.payload.sections.length > 1 ? `<div class="tp-pills" role="group" style="margin-bottom:8px">${st.payload.sections.map((s, k) => `<button type="button" class="tp-pill" data-tp="sec" data-i="${k}" aria-pressed="${k === i}">${esc(s.class)}${s.section ? ' ' + esc(s.section) : ''}</button>`).join('')}</div>` : '';
  let body;
  if (!sec.tests.length) body = `<div class="tp-empty">${esc(srT('tp_no_tests'))}</div>`;
  else {
    const chs = chaptersFor(sec, o.s), on = new Set(getPortion(st, i, o.t, o.s));
    body = `${pills(sec.tests, o.t, 'po-test')}${mySubjects(sec).length > 1 ? pills(mySubjects(sec), o.s, 'po-sub') : ''}`;
    if (!chs.length) body += `<div class="tp-empty">${esc(srT('tp_po_none'))}</div>`;
    else body += `<div class="tp-asum" role="status">${esc(srT('tp_po_count', { n: on.size, m: chs.length }))}</div>
      <div class="tp-act tp-aacts"><button class="tp-btn" data-tp="po-all">${esc(srT('tp_po_all'))}</button><button class="tp-btn" data-tp="po-none">${esc(srT('tp_po_clear'))}</button></div>
      ${chs.map(c => `<button type="button" class="tp-chap" data-tp="po-chap" data-id="${c.id}" aria-pressed="${on.has(c.id)}"><span class="tp-chk" aria-hidden="true">${on.has(c.id) ? '✓' : ''}</span><span><b>${esc(c.no)}.</b> ${esc(c.name)}</span></button>`).join('')}`;
  }
  return `<div class="card tp-po"><h3>${esc(srT('tp_portion_title'))} · ${esc(sec.class)}${sec.section ? ' ' + esc(sec.section) : ''}</h3>${klass}${body}</div>`;
}

export const PO_CSS = `
  .tp-chap{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;padding:8px 4px;background:none;border:0;border-bottom:1px solid var(--c-border,#e0e0e0);text-align:left;font-size:16px;color:var(--c-text,#1d1d1f);cursor:pointer;touch-action:manipulation}
  .tp-chk{flex:0 0 28px;height:28px;border-radius:8px;border:2px solid var(--c-border-strong,#d2d2d7);display:flex;align-items:center;justify-content:center;font-weight:800;color:#fff}
  .tp-chap[aria-pressed=true] .tp-chk{background:var(--c-success,#1c7c4a);border-color:var(--c-success,#1c7c4a)}
  .tp-po .tp-pills{margin:6px 0}body.tp-demo [data-tp=po-chap],body.tp-demo [data-tp=po-all],body.tp-demo [data-tp=po-none]{cursor:default}`;

/** Routes one tap. Returns true when the key was a portion key. */
export function poClick(k, b, tp, ctx) {
  if (!k.startsWith('po-')) return false;
  const st = tp.state, i = tp.sec, sec = st.payload.sections[i], o = poInit(tp, sec);
  if (tp.demo && ['po-chap', 'po-all', 'po-none'].includes(k)) { ctx.toast(srT('tp_demo_block'), 'info'); return true; }
  if (k === 'po-test') o.t = Number(b.dataset.id);
  else if (k === 'po-sub') o.s = Number(b.dataset.id);
  else if (k === 'po-chap') toggleChapter(st, i, o.t, o.s, Number(b.dataset.id));
  else if (k === 'po-all') setPortion(st, i, o.t, o.s, chaptersFor(sec, o.s).map(c => c.id));
  else if (k === 'po-none') setPortion(st, i, o.t, o.s, []);
  ctx.again(); return true;
}
