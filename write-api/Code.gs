/**
 * Eyes on LEADS: the public message form's save API (docs/write/ on GitHub Pages posts here).
 * A separate Apps Script project from the portal: runs as the owner, open to anyone, no sign-in. It only adds rows to
 * the UpperBatchMessages tab. Nothing here can read messages back, and there is no doGet.
 * The portal Sheet's ID is in Project Settings > Script Properties > SHEET_ID (this repo is public: never paste it here).
 * First time: set SHEET_ID, then run setup_tab once from the editor (it asks for permission and makes the tab).
 *
 * New question: a line in RULES + its name at the END of HEAD here, and a line in docs/write/questions.js.
 */
const TAB = 'UpperBatchMessages';   // StatusReport.gs (the daily email) reads this tab by this name
const HEAD = ['Timestamp', 'MessageID', 'Name', 'Batch', 'For', 'Message', 'Advice', 'SignAs', 'Email', 'Consent', 'Status'];   // never rename
const RULES = {
  Name: { req: true, max: 60 },
  Batch: { req: true, max: 40 },
  For: { req: true, max: 80 },
  Message: { req: true, max: 1000, multi: true },
  Advice: { max: 500, multi: true },
  SignAs: { req: true, oneOf: ['NAME', 'ANONYMOUS'] },
  Email: { max: 120, re: /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/ },
  Consent: { req: true, oneOf: ['Y'] }
};
// Apps Script never sees the sender's IP, so the limits are for everyone together.
const LIMITS = { perMinute: 20, perDay: 300, body: 12000 };

function doPost(e) {
  let out;
  try { out = receive_(e && e.postData && e.postData.contents); }
  catch (err) { console.error(err && err.stack || err); out = { ok: false, code: 'server' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function receive_(body) {
  if (!body || body.length > LIMITS.body) return { ok: false, code: 'bad' };
  let d; try { d = JSON.parse(body); } catch (err) { return { ok: false, code: 'bad' }; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, code: 'bad' };
  if (d.website) return { ok: false, code: 'bad' };   // the honeypot: people never see this field
  const id = String(d.id || '').toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) return { ok: false, code: 'bad' };
  const c = check_(d.answers);
  if (c.field) return { ok: false, code: 'field', field: c.field };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { ok: false, code: 'busy' };
  try {
    const sheetId = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
    const sh = sheetId && SpreadsheetApp.openById(sheetId).getSheetByName(TAB);
    if (!sh) throw new Error('No SHEET_ID, or no tab called ' + TAB);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(h => String(h).trim());
    const missing = HEAD.filter(h => head.indexOf(h) < 0);
    if (missing.length) throw new Error('Missing headers: ' + missing.join(', '));
    const row = {}; HEAD.forEach(h => { row[h] = c.clean[h] == null ? '' : c.clean[h]; });
    row.MessageID = id;

    // the same ID again = a double tap or a retry: never a second row. If they corrected it before retrying, fix that row.
    const at = findRow_(sh, head.indexOf('MessageID') + 1, id);
    if (at) {
      const was = sh.getRange(at, 1, 1, head.length).getValues()[0];
      const changed = Object.keys(RULES).filter(k => String(was[head.indexOf(k)]) !== row[k]);
      if (changed.length && String(was[head.indexOf('Status')]) !== 'NEW') return { ok: false, code: 'closed' };
      changed.forEach(k => sh.getRange(at, head.indexOf(k) + 1).setValue(text_(row[k])));
      if (changed.length) SpreadsheetApp.flush();
      return { ok: true, file: file_(id) };
    }

    if (!allow_()) return { ok: false, code: 'limit' };
    row.Timestamp = new Date(); row.Status = 'NEW';
    const values = head.map(h => row[h] == null ? '' : h === 'Timestamp' ? row[h] : text_(row[h]));
    sh.getRange(sh.getLastRow() + 1, 1, 1, head.length).setValues([values]);
    SpreadsheetApp.flush();   // only say "filed" once the Sheet has it
    return { ok: true, file: file_(id) };
  } finally { lock.releaseLock(); }
}

/** Keeps only known fields, tidied. field = the first one that isn't acceptable. */
function check_(a) {
  const clean = {}; a = a && typeof a === 'object' ? a : {};
  for (const k of Object.keys(RULES)) {
    const r = RULES[k]; let v = a[k] == null ? '' : a[k];
    if (typeof v !== 'string') return { field: k };
    v = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069]/g, ' ');
    v = (r.multi ? v.replace(/\n{3,}/g, '\n\n') : v.replace(/\s+/g, ' ')).trim();
    if (!v && r.req) return { field: k };
    if (v && (v.length > (r.max || 20) || (r.oneOf && r.oneOf.indexOf(v) < 0) || (r.re && !r.re.test(v)))) return { field: k };
    clean[k] = v;
  }
  return { clean: clean };
}
/** Stored as plain text (leading apostrophe), same as the portal's textCell_: no formulas, and "10-11" never becomes a date. */
function text_(v) { return v === '' ? '' : "'" + v; }
function file_(id) { return 'W-' + id.slice(0, 6).toUpperCase(); }
function findRow_(sh, col, id) {
  const n = sh.getLastRow() - 1; if (n < 1) return 0;
  const i = sh.getRange(2, col, n, 1).getValues().findIndex(r => String(r[0]).toLowerCase() === id);
  return i < 0 ? 0 : i + 2;
}
/** Called inside the script lock. */
function allow_() {
  const cache = CacheService.getScriptCache(), props = PropertiesService.getScriptProperties(), now = new Date();
  const mk = 'm' + Math.floor(now.getTime() / 60000), m = Number(cache.get(mk) || 0);
  const day = Utilities.formatDate(now, 'Asia/Manila', 'yyyy-MM-dd'), was = String(props.getProperty('DAY') || '').split('|'), n = was[0] === day ? Number(was[1]) : 0;
  if (m >= LIMITS.perMinute || n >= LIMITS.perDay) return false;
  cache.put(mk, String(m + 1), 120); props.setProperty('DAY', day + '|' + (n + 1));
  return true;
}

/** Run once from the editor, by the owner. Makes the tab if it isn't there; never changes an existing one. */
function setup_tab() {
  const ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  let sh = ss.getSheetByName(TAB);
  if (!sh) {
    sh = ss.insertSheet(TAB, ss.getNumSheets());
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#0b1f4b').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    const st = HEAD.indexOf('Status') + 1;
    sh.getRange(2, st, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['NEW', 'APPROVED', 'HIDDEN'], true).build());
  }
  console.log('Ready: ' + ss.getName() + ' / ' + TAB + ', ' + Math.max(0, sh.getLastRow() - 1) + ' messages');
}
