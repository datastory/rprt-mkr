/**
 * Pure logic: no Google services used here, so it is unit-tested with Node.
 */

// "Report_SR_49" (Google Doc) or "Report_SR_49.docx" (the converted original).
const REPORT_NAME_RE = /^Report_SR_(\d{1,2})(?:\.docx)?$/;
// The same week number comes back every year; older than this = last year's.
const STALE_AFTER_MS = 300 * 24 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;

// Patterns for Document.findText (RE2 syntax) ...
const WEEK_FIND = '(?i)REPORT:[ \\x{00A0}\\t]*\\d{1,2}\\.[ \\x{00A0}\\t]*týden';
const RANGE_FIND =
  '(?i)Období:[ \\x{00A0}\\t]*\\d{1,2}\\.[ \\x{00A0}\\t]*(?:\\d{1,2}\\.[ \\x{00A0}\\t]*)?' +
  '[–—-][ \\x{00A0}\\t]*\\d{1,2}\\.[ \\x{00A0}\\t]*\\d{1,2}\\.';
// ... and the same ones in JS, with the part to replace as group 1 (always at the end).
const WEEK_JS = /REPORT:[  \t]*(\d{1,2})(?=\.[  \t]*týden)/i;
const RANGE_JS =
  /Období:[  \t]*(\d{1,2}\.[  \t]*(?:\d{1,2}\.[  \t]*)?[–—-][  \t]*\d{1,2}\.[  \t]*\d{1,2}\.)/i;

/** Monday 00:00 UTC of the week containing `date`. */
function weekMonday(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

/**
 * Report week number: week 1 is the week that starts on the year's first Monday,
 * so the number is "how many Mondays this year so far". A week belongs to the
 * year of its Monday (e.g. 7. 12. 2026 -> 49, 4. 1. 2027 -> 1).
 */
function weekNumber(monday) {
  const year = monday.getUTCFullYear();
  const first = new Date(Date.UTC(year, 0, 1));
  first.setUTCDate(1 + ((8 - first.getUTCDay()) % 7)); // first Monday of the year
  return Math.round((monday.getTime() - first.getTime()) / DAY_MS / 7) + 1;
}

/** '7. – 11. 12.'  or, across months, '30. 11. – 4. 12.' */
function formatRange(monday) {
  const friday = new Date(monday.getTime() + 4 * DAY_MS);
  const m = monday.getUTCMonth() + 1;
  const f = friday.getUTCMonth() + 1;
  const start = m === f ? `${monday.getUTCDate()}.` : `${monday.getUTCDate()}. ${m}.`;
  return `${start} – ${friday.getUTCDate()}. ${f}.`;
}

function reportName(week) {
  return 'Report_SR_' + String(week).padStart(2, '0');
}

function weekFromName(name) {
  const m = REPORT_NAME_RE.exec(name);
  return m ? Number(m[1]) : null;
}

/** files: [{id, name, created: Date}] -> only the report files, with .week set. */
function onlyReports(files) {
  return files
    .map((f) => Object.assign({}, f, { week: weekFromName(f.name) }))
    .filter((f) => f.week !== null);
}

function newest(files) {
  return files.reduce((a, b) => (!a || b.created > a.created ? b : a), null);
}

/** Same-week files split into this year's newest (`current`) and last years' (`stale`). */
function classify(files, week, now) {
  const sameWeek = onlyReports(files).filter((f) => f.week === week);
  const fresh = sameWeek.filter((f) => now - f.created < STALE_AFTER_MS);
  const stale = sameWeek.filter((f) => now - f.created >= STALE_AFTER_MS);
  return { current: newest(fresh), stale };
}

/** Newest report to copy; a stale one only if nothing else exists. */
function pickSource(files, stale) {
  const staleIds = new Set(stale.map((f) => f.id));
  const candidates = onlyReports(files).filter((f) => !staleIds.has(f.id));
  return newest(candidates) || newest(stale);
}

/**
 * Where inside `matched` (text found by WEEK_FIND / RANGE_FIND) the value goes.
 * Returns {start, end, text} (end exclusive) or null.
 */
function locateEdit(matched, kind, value) {
  const m = (kind === 'week' ? WEEK_JS : RANGE_JS).exec(matched);
  if (!m) return null;
  const start = m.index + m[0].length - m[1].length;
  return { start, end: start + m[1].length, text: String(value) };
}
