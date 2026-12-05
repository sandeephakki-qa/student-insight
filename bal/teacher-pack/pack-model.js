// Teacher Pack model — pure functions, no DOM, no imports. State is the decrypted payload (see docs/teacher-pack/SPEC.md in StudIn Pro).
// Rules enforced here (StudIn Pro enforces them again on import; this is only so the teacher sees the problem at once):
//   marks: number 0..max (max two decimals), or AB / NA / empty. Class teacher: every subject of her class. Subject teacher: only her subjects.
//   absent days (whole 0..366) and remarks (<=1000 chars): class teacher only.
export const MAX_REMARK = 1000;

const key = (t, s, sub) => `${t}|${s}|${sub}`;

export function createState(payload) {
  const cells = new Map(), extras = new Map();
  (payload.sections || []).forEach((sec, i) => {
    (sec.cells || []).forEach(c => cells.set(`${i}|${key(c.t, c.s, c.sub)}`, c));
    (sec.extras || []).forEach(e => extras.set(`${i}|${e.t}|${e.s}`, e));
  });
  return { payload, cells, extras, dirty: false };
}

export const sectionLabel = sec => `${sec.class}${sec.section ? ' ' + sec.section : ''}`;
export const isClassTeacher = sec => sec.role === 'class_teacher';
export const canEditMarks = (sec, subId) => (sec.subject_ids || []).includes(subId);
export const canEditRemarks = sec => isClassTeacher(sec);

export const getCell = (st, i, t, s, sub) => st.cells.get(`${i}|${key(t, s, sub)}`);
export const getExtra = (st, i, t, s) => st.extras.get(`${i}|${t}|${s}`);

/** What the teacher sees in a box: the number, or AB / NA, or empty. */
export function showCell(c) { if (!c) return ''; if (c.st === 'P') return c.v === null || c.v === undefined ? '' : String(c.v); return c.st || ''; }

/** Checks typed marks. Returns {ok:true, st, v} or {ok:false, code, max?}. Codes are translated by the UI. */
export function parseMarks(raw, max) {
  const t = String(raw ?? '').trim();
  if (t === '') return { ok: true, st: '', v: null };
  const u = t.toUpperCase();
  if (u === 'AB' || u === 'NA') return { ok: true, st: u, v: null };
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false, code: 'type' };
  const n = Number(t);
  if (n > max) return { ok: false, code: 'max', max };
  return { ok: true, st: 'P', v: n };
}

export function setMark(st, i, t, s, sub, raw) {
  const sec = st.payload.sections[i];
  if (!canEditMarks(sec, sub)) return { ok: false, code: 'not_yours' };
  const c = getCell(st, i, t, s, sub); if (!c) return { ok: false, code: 'not_in_pack' };
  const test = sec.tests.find(x => x.id === t);
  const r = parseMarks(raw, test?.max?.[String(sub)]);
  if (!r.ok) return r;
  if (c.st !== r.st || c.v !== r.v) { c.st = r.st; c.v = r.v; st.dirty = true; }
  return { ok: true };
}

export function setAttendance(st, i, t, s, { absent, remark }) {
  const sec = st.payload.sections[i];
  if (!canEditRemarks(sec)) return { ok: false, code: 'not_yours' };
  const e = getExtra(st, i, t, s); if (!e) return { ok: false, code: 'not_in_pack' };
  if (absent !== undefined) {
    const d = String(absent).trim();
    if (!/^\d{1,3}$/.test(d) || Number(d) > 366) return { ok: false, code: 'days' };
    if (e.absent !== Number(d)) { e.absent = Number(d); st.dirty = true; }
  }
  if (remark !== undefined) {
    const r = String(remark).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​⁠﻿‪-‮⁦-⁩]/g, '');
    if (r.length > MAX_REMARK) return { ok: false, code: 'remark_long' };
    if (e.remark !== r) { e.remark = r; st.dirty = true; }
  }
  return { ok: true };
}

/** The payload to encrypt back into the same file: same content, rev + 1. */
export function toPayload(st) { return { ...st.payload, rev: (st.payload.rev || 0) + 1, saved_at: new Date().toISOString() }; }

const academicYear = y => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
const sheetName = n => String(n).replace(/[\[\]:*?\/\\]/g, '-').slice(0, 31) || 'Test';

/**
 * Rows for the workbook shape the StudIn analysis already reads (SETUP, STUDENTS, one sheet per test).
 * Returns {sheets: [{name, rows}]} (array-of-arrays); the caller turns them into a SheetJS workbook.
 */
export function toWorkbookRows(st, i) {
  const p = st.payload, sec = p.sections[i], ins = p.institution || {};
  const subs = sec.subjects, ct = isClassTeacher(sec);
  const setup = [['MODE', null], ['Usage Mode', 'institution'], ['INSTITUTION', null], ['Institution Name', ins.name || 'School'], ['Type', ins.type || ''], ['Location', ins.location || ''], ['Contact', ''],
    ['CLASS / BATCH', null], ['Class / Batch', sec.class], ['Section', sec.section || ''], ['Academic Year', academicYear(p.year)], ['Teacher Name', p.teacher?.name || ''], ['SUBJECTS', null]];
  subs.forEach((s, n) => setup.push([`Subject ${n + 1}`, s.name]));
  setup.push(['TESTS', null]);
  const names = sec.tests.map(t => sheetName(t.name));
  sec.tests.forEach((t, n) => {
    setup.push([`Test ${n + 1} Name`, names[n]], [`Test ${n + 1} Date`, t.date || '']);
    subs.forEach(s => setup.push([`Max Marks - ${s.name} (Test ${n + 1})`, t.max[String(s.id)] ?? 0]));
  });
  setup.push(['SCORING CONFIG', null], ['Pass Threshold %', 35], ['Absent Alert (days)', 3], ['Drop Alert %', 20], ['Display Marks', 'Yes'], ['Display Percentage', 'Yes'], ['Display Grade', 'Yes'], ['Display Pass/Fail', 'Yes']);
  const sheets = [{ name: 'SETUP', rows: setup }, { name: 'STUDENTS', rows: [['Student ID', 'Full Name', 'Gender'], ...sec.students.map(s => [s.id, s.name, s.gender || ''])] }];
  sec.tests.forEach((t, n) => {
    const head = ['Student ID', ...subs.map(s => `${s.name} Marks`), ...(ct ? ['Absent Days'] : []), ...(ct ? ['Remark'] : [])];
    const rows = [head];
    for (const s of sec.students) {
      const row = [s.id];
      for (const sub of subs) { const c = getCell(st, i, t.id, s.id, sub.id); row.push(!c ? null : c.st === 'P' ? c.v : (c.st || null)); }
      if (ct) { const e = getExtra(st, i, t.id, s.id); row.push(e ? e.absent : 0, e ? e.remark : ''); }
      rows.push(row);
    }
    sheets.push({ name: names[n], rows });
  });
  return { sheets };
}
