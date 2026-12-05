// Teacher Pack screens (mobile first). Only reachable when a .studinpack file is opened; nothing here runs for ordinary Excel use.
// Flow: password -> pick class/section -> the pack becomes the same workbook the analysis already reads (handleHomeImport),
// plus a bottom bar with "Marks & remarks" and "Save pack". Save re-encrypts and downloads the SAME file name with the new values.
import { APP } from '../../core/app-state.js';
import { srT } from '../../core/render-i18n.js';
import { esc, toast } from '../../core/dom-helpers.js';
import { openPack, sealPack, isPack } from '../../core/pack-crypto.js';
import { createState, sectionLabel, isClassTeacher, canEditMarks, getCell, getExtra, showCell, setMark, setAttendance, toWorkbookRows, toPayload } from '../../bal/teacher-pack/pack-model.js';

const $ = id => document.getElementById(id);
const ERR = { type: 'tp_err_type', max: 'tp_err_max', days: 'tp_err_days', remark_long: 'tp_err_remark' };

function injectCss() {
  if ($('tp-css')) return;
  const s = document.createElement('style'); s.id = 'tp-css';
  s.textContent = `
  .tp-ov{position:fixed;inset:0;z-index:10001;background:var(--c-bg,#fff);color:var(--c-text,#1a1a1a);display:flex;flex-direction:column;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
  .tp-ov.tp-modal{background:rgba(0,0,0,.45);align-items:center;justify-content:center;padding:16px}
  .tp-box{background:var(--c-bg,#fff);border-radius:12px;padding:18px;width:100%;max-width:420px;box-shadow:0 10px 40px rgba(0,0,0,.25)}
  .tp-box h3{margin:0 0 10px;font-size:17px}
  .tp-box input{width:100%;box-sizing:border-box;font-size:16px;padding:12px;border:1px solid var(--c-border,#ccc);border-radius:8px;margin:8px 0}
  .tp-row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px}
  .tp-btn{min-height:44px;padding:0 16px;font-size:15px;border-radius:8px;border:1px solid var(--c-border,#ccc);background:var(--c-card,#f4f4f4);color:inherit;cursor:pointer}
  .tp-btn.tp-primary{background:var(--c-primary,#2563eb);border-color:var(--c-primary,#2563eb);color:#fff}
  .tp-err{color:var(--c-danger,#c0262d);font-size:13px;margin-top:4px}
  .tp-head{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid var(--c-border,#ddd);flex-wrap:wrap}
  .tp-head select{flex:1 1 140px;min-height:44px;font-size:16px;border-radius:8px;padding:0 8px;border:1px solid var(--c-border,#ccc);background:var(--c-bg,#fff);color:inherit}
  .tp-tabs{display:flex;border-bottom:1px solid var(--c-border,#ddd)}
  .tp-tabs button{flex:1;min-height:44px;background:none;border:0;border-bottom:3px solid transparent;font-size:15px;color:inherit;cursor:pointer}
  .tp-tabs button.on{border-bottom-color:var(--c-primary,#2563eb);font-weight:700}
  .tp-list{flex:1;overflow:auto;padding:8px 12px 80px;-webkit-overflow-scrolling:touch}
  .tp-card{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--c-border,#eee);flex-wrap:wrap}
  .tp-card .tp-name{flex:1 1 140px;min-width:0;font-size:15px;overflow-wrap:anywhere}
  .tp-card input[type=text],.tp-card textarea{font-size:16px;padding:10px;border:1px solid var(--c-border,#ccc);border-radius:8px;background:var(--c-bg,#fff);color:inherit;box-sizing:border-box}
  .tp-card input.tp-mark{width:84px;text-align:center}
  .tp-card input.tp-days{width:64px;text-align:center}
  .tp-card textarea{width:100%;min-height:64px}
  .tp-card .tp-max{font-size:12px;color:var(--c-text3,#777);min-width:56px}
  .tp-card .tp-chip{min-height:44px;min-width:44px;border-radius:8px;border:1px solid var(--c-border,#ccc);background:var(--c-card,#f4f4f4);color:inherit;font-size:13px;cursor:pointer}
  .tp-card input.bad,.tp-card textarea.bad{border-color:var(--c-danger,#c0262d)}
  .tp-note{font-size:12.5px;color:var(--c-text2,#555);padding:8px 12px}
  .tp-bar{position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:2900;background:var(--c-bg,#fff);border:1px solid var(--c-border,#ccc);border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.2);padding:8px 10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  body:has(#sw-update-banner) .tp-bar{bottom:calc(72px + env(safe-area-inset-bottom))}
  .tp-bar .tp-t{flex:1 1 160px;font-size:13px;min-width:0;overflow-wrap:anywhere}
  .tp-bar .tp-dirty{color:var(--c-warn,#b26a00);font-weight:700}
  @media (min-width:900px){.tp-bar{left:50%;right:auto;transform:translateX(-50%);width:640px}.tp-ov:not(.tp-modal) .tp-list{max-width:760px;margin:0 auto;width:100%}}`;
  document.head.appendChild(s);
}

function modal(html) {
  injectCss();
  const ov = document.createElement('div'); ov.className = 'tp-ov tp-modal'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  ov.innerHTML = `<div class="tp-box">${html}</div>`; document.body.appendChild(ov);
  return { ov, close: () => ov.remove() };
}

const askPassword = () => new Promise(res => {
  const m = modal(`<h3>${esc(srT('tp_title'))}</h3><p>${esc(srT('tp_password_prompt'))}</p><input type="password" id="tp-pw" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${esc(srT('tp_password'))}"><div class="tp-err" id="tp-pw-err" role="alert"></div>
    <div class="tp-row"><button class="tp-btn" id="tp-no">${esc(srT('tp_cancel'))}</button><button class="tp-btn tp-primary" id="tp-ok">${esc(srT('tp_unlock'))}</button></div>`);
  const pw = m.ov.querySelector('#tp-pw'); pw.focus();
  m.ov.querySelector('#tp-no').onclick = () => { m.close(); res(null); };
  const go = () => { if (pw.value) { m.close(); res(pw.value.trim()); } };
  m.ov.querySelector('#tp-ok').onclick = go; pw.onkeydown = e => { if (e.key === 'Enter') go(); };
});

const pickSection = (state) => new Promise(res => {
  const secs = state.payload.sections;
  if (secs.length === 1) return res(0);
  const m = modal(`<h3>${esc(srT('tp_pick_section'))}</h3>${secs.map((s, i) => `<button class="tp-btn" style="display:block;width:100%;text-align:left;margin:6px 0" data-i="${i}">${esc(sectionLabel(s))} — ${esc(srT(isClassTeacher(s) ? 'tp_role_class' : 'tp_role_subject'))} · ${esc(srT('tp_students', { n: s.students.length }))}</button>`).join('')}`);
  m.ov.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { m.close(); res(Number(b.dataset.i)); } };
});

function workbookFile(state, i) {
  const wb = XLSX.utils.book_new();
  for (const s of toWorkbookRows(state, i).sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s.rows), s.name);
  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new File([bytes], `${sectionLabel(state.payload.sections[i])}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Entry point: called by handleHomeImportFiles for a .studinpack file. `importFile` is the existing single-file import. */
export async function openPackFile(file, { importFile }) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPack(bytes)) { toast(srT('tp_not_pack'), 'warn'); return; }
  for (;;) {
    const pw = await askPassword(); if (!pw) return;
    try {
      const state = createState(await openPack(pw, bytes));
      APP.teacherPack = { state, password: pw, fileName: file.name, section: 0, importFile };
      return loadSection(await pickSection(state));
    } catch (e) {
      const key = { pack_too_large: 'tp_too_large', pack_newer_version: 'tp_newer', not_a_pack: 'tp_not_pack' }[e.message];
      if (key) { toast(srT(key), 'warn'); return; }
      toast(srT('tp_wrong'), 'warn'); // wrong password and damaged file look the same on purpose
    }
  }
}

function loadSection(i) {
  const tp = APP.teacherPack; tp.section = i;
  tp.importFile(workbookFile(tp.state, i));
  // handleHomeImport clears nothing of ours; the bar is repainted because it lives outside the page panels.
  paintBar();
}

function paintBar() {
  injectCss();
  let bar = $('tp-bar'); const tp = APP.teacherPack;
  if (!tp) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'tp-bar'; bar.className = 'tp-bar'; document.body.appendChild(bar); }
  const sec = tp.state.payload.sections[tp.section];
  const canShare = typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.studinpack')] });
  bar.innerHTML = `<div class="tp-t"><b>${esc(srT('tp_bar_title', { label: sectionLabel(sec) }))}</b> · ${esc(srT(isClassTeacher(sec) ? 'tp_role_class' : 'tp_role_subject'))}${tp.state.dirty ? ` · <span class="tp-dirty">${esc(srT('tp_unsaved'))}</span>` : ''}</div>
    ${tp.state.payload.sections.length > 1 ? `<button class="tp-btn" data-tp="switch">${esc(srT('tp_switch'))}</button>` : ''}
    <button class="tp-btn" data-tp="edit">${esc(srT('tp_edit'))}</button>
    <button class="tp-btn tp-primary" data-tp="save">${esc(srT('tp_save'))}</button>${canShare ? `<button class="tp-btn" data-tp="share">${esc(srT('tp_share'))}</button>` : ''}`;
  bar.onclick = async e => {
    const b = e.target.closest('[data-tp]'); if (!b) return;
    if (b.dataset.tp === 'edit') openEditor();
    else if (b.dataset.tp === 'save') await savePack(false);
    else if (b.dataset.tp === 'share') await savePack(true);
    else if (b.dataset.tp === 'switch') { if (!tp.state.dirty || await confirmDiscard()) { tp.state.dirty = false; loadSection(await pickSection(tp.state)); } }
  };
}

const confirmDiscard = () => new Promise(res => {
  const m = modal(`<h3>${esc(srT('tp_unsaved'))}</h3><div class="tp-row"><button class="tp-btn" id="n">${esc(srT('tp_cancel'))}</button><button class="tp-btn tp-primary" id="y">${esc(srT('tp_switch'))}</button></div>`);
  m.ov.querySelector('#n').onclick = () => { m.close(); res(false); }; m.ov.querySelector('#y').onclick = () => { m.close(); res(true); };
});

/** Re-encrypts with the same password and gives the teacher the same file name back. */
export async function savePack(share) {
  const tp = APP.teacherPack; if (!tp) return;
  const payload = toPayload(tp.state);
  const bytes = await sealPack(tp.password, payload);
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  const name = tp.fileName;
  if (share) {
    try { await navigator.share({ files: [new File([bytes], name, { type: 'application/octet-stream' })] }); } catch (e) { if (e.name === 'AbortError') return; throw e; }
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  }
  tp.state.payload = payload; tp.state.dirty = false; // the file now on disk is this one
  toast(srT('tp_saved'), 'success'); paintBar();
}

function openEditor() {
  injectCss();
  const tp = APP.teacherPack, st = tp.state, i = tp.section, sec = st.payload.sections[i], ct = isClassTeacher(sec);
  const mine = sec.subjects.filter(s => canEditMarks(sec, s.id));
  const ov = document.createElement('div'); ov.className = 'tp-ov'; ov.id = 'tp-editor';
  const v = { tab: 'marks', test: sec.tests[0]?.id, sub: mine[0]?.id };
  const head = () => `<div class="tp-head"><button class="tp-btn tp-primary" data-x="close">${esc(srT('tp_close'))}</button>
    <select data-x="test" aria-label="${esc(srT('tp_test'))}">${sec.tests.map(t => `<option value="${t.id}"${t.id === v.test ? ' selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
    ${v.tab === 'marks' ? `<select data-x="sub" aria-label="${esc(srT('tp_subject'))}">${mine.map(s => `<option value="${s.id}"${s.id === v.sub ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}</div>
    ${ct ? `<div class="tp-tabs"><button data-x="tab" data-tab="marks" class="${v.tab === 'marks' ? 'on' : ''}">${esc(srT('tp_tab_marks'))}</button><button data-x="tab" data-tab="remarks" class="${v.tab === 'remarks' ? 'on' : ''}">${esc(srT('tp_tab_remarks'))}</button></div>` : ''}`;
  const marksBody = () => {
    const t = sec.tests.find(x => x.id === v.test); if (!t) return `<div class="tp-note">${esc(srT('tp_no_tests'))}</div>`;
    if (!mine.length) return `<div class="tp-note">${esc(srT('tp_no_subjects'))}</div>`;
    const max = t.max[String(v.sub)];
    return (ct ? '' : `<div class="tp-note">${esc(srT('tp_only_yours', { subjects: mine.map(s => s.name).join(', ') }))}</div>`) + sec.students.map(s => `<div class="tp-card" data-s="${esc(s.id)}"><div class="tp-name">${esc(s.name)}</div>
      <input class="tp-mark" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" value="${esc(showCell(getCell(st, i, t.id, s.id, v.sub)))}" aria-label="${esc(s.name)}"><span class="tp-max">${esc(srT('tp_out_of', { max }))}</span>
      <button class="tp-chip" data-x="chip" data-val="AB" aria-label="AB">AB</button><button class="tp-chip" data-x="chip" data-val="NA" aria-label="NA">NA</button><div class="tp-err" role="alert" style="flex-basis:100%"></div></div>`).join('');
  };
  const remarksBody = () => { const t = sec.tests.find(x => x.id === v.test); if (!t) return `<div class="tp-note">${esc(srT('tp_no_tests'))}</div>`;
    return sec.students.map(s => { const e = getExtra(st, i, t.id, s.id) || { absent: 0, remark: '' }; return `<div class="tp-card" data-s="${esc(s.id)}"><div class="tp-name">${esc(s.name)}</div>
      <label style="font-size:12px">${esc(srT('tp_days'))} <input class="tp-days" type="text" inputmode="numeric" data-f="absent" value="${esc(String(e.absent))}"></label>
      <textarea data-f="remark" maxlength="1000" placeholder="${esc(srT('tp_remark'))}" aria-label="${esc(srT('tp_remark'))}: ${esc(s.name)}">${esc(e.remark)}</textarea><div class="tp-err" role="alert" style="flex-basis:100%"></div></div>`; }).join(''); };
  const paint = () => { ov.innerHTML = `${head()}<div class="tp-list">${v.tab === 'marks' ? marksBody() : remarksBody()}</div>`; };
  const apply = (card, input) => {
    const sid = card.dataset.s, err = card.querySelector('.tp-err');
    const r = input.classList.contains('tp-mark') ? setMark(st, i, v.test, sid, v.sub, input.value)
      : setAttendance(st, i, v.test, sid, { [input.dataset.f]: input.value });
    input.classList.toggle('bad', !r.ok); err.textContent = r.ok ? '' : srT(ERR[r.code] || 'tp_err_type', { max: r.max });
    if (r.ok) paintBarSoon();
  };
  ov.onchange = e => { const card = e.target.closest('.tp-card'); if (card && e.target.matches('input,textarea')) apply(card, e.target); else if (e.target.dataset.x === 'test') { v.test = Number(e.target.value); paint(); } else if (e.target.dataset.x === 'sub') { v.sub = Number(e.target.value); paint(); } };
  ov.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input.tp-mark')) { e.preventDefault(); const all = [...ov.querySelectorAll('input.tp-mark')]; e.target.blur(); all[all.indexOf(e.target) + 1]?.focus(); } };
  ov.onclick = e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'chip') { const card = b.closest('.tp-card'), inp = card.querySelector('.tp-mark'); inp.value = inp.value.toUpperCase() === b.dataset.val ? '' : b.dataset.val; apply(card, inp); }
    else if (b.dataset.x === 'tab') { v.tab = b.dataset.tab; paint(); }
    else if (b.dataset.x === 'close') { ov.remove(); if (st.dirty) { tp.importFile(workbookFile(st, i)); } paintBar(); }
  };
  paint(); document.body.appendChild(ov);
}
let barTimer = null; const paintBarSoon = () => { clearTimeout(barTimer); barTimer = setTimeout(paintBar, 150); };
