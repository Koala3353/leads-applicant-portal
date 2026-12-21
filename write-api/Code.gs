/**
 * Eyes on LEADS: the public message form's save API (docs/write/ on GitHub Pages posts here).
 * A separate Apps Script project from the portal: runs as the owner, open to anyone, no sign-in. It only adds rows to
 * the UpperBatchMessages tab and photos to one Drive folder. Nothing here can read letters back (the only thing it
 * returns besides OK is the sender's own rank by time), and there is no doGet.
 * The letters Sheet's ID is in Project Settings > Script Properties > SHEET_ID (this repo is public: never paste it here).
 * Since Dec 21 2026 that is its own Sheet ("LEADS letters"), made by move_to_own_sheet; before that it was a tab in the portal Sheet.
 * First time, and again after new columns are added: run setup_tab once from the editor. It asks for permission, makes the tab
 * or adds any missing headers at the end, and makes the photo folder (Script Property PHOTO_FOLDER).
 *
 * New question: a line in RULES + its name at the END of HEAD here, and a line in docs/write/questions.js.
 */
const TAB = 'UpperBatchMessages';   // StatusReport.gs (the daily email) reads this tab by this name
// never rename or reorder; new ones go at the END. Batch, Advice, SignAs and Email are no longer asked (Dec 21 2026) and stay blank
const HEAD = ['Timestamp', 'MessageID', 'Name', 'Batch', 'For', 'Message', 'Advice', 'SignAs', 'Email', 'Consent', 'Status', 'Salutation', 'Signoff', 'Photos', 'Seconds', 'Visits'];
const RULES = {
  For: { req: true, max: 80 },          // the participant's name or nickname
  Salutation: { req: true, max: 80 },
  Message: { req: true, max: 1600, words: 250, multi: true },   // the letter's body
  Name: { req: true, max: 60 },         // the sender's full name (core team only)
  Signoff: { req: true, max: 80 },
  Consent: { req: true, oneOf: ['Y'] }
};
// Apps Script never sees the sender's IP, so the limits are for everyone together.
const LIMITS = { perMinute: 20, perDay: 300, body: 5500000 };
const PHOTOS = { most: 3, bytes: 1500000, folder: 'LEADS letters: photos' };   // the page sends JPEGs of about 600 KB at most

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
  const pics = pictures_(d.photos); if (!pics) return { ok: false, code: 'field', field: 'Photos' };
  const sec = seconds_(d.clock);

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
      const pc = head.indexOf('Photos'); if (pics.length && !String(was[pc]) && String(was[head.indexOf('Status')]) === 'NEW') { sh.getRange(at, pc + 1).setValue(text_(photos_(pics, id))); changed.push('Photos'); }
      if (changed.length) SpreadsheetApp.flush();
      return Object.assign({ ok: true, file: file_(id) }, rank_(sh, head, Number(was[head.indexOf('Seconds')])));
    }

    if (!allow_()) return { ok: false, code: 'limit' };
    row.Timestamp = new Date(); row.Status = 'NEW'; row.Photos = photos_(pics, id); row.Seconds = sec.seconds || ''; row.Visits = sec.seconds ? sec.visits : '';
    const values = head.map(h => row[h] == null ? '' : NUM.indexOf(h) >= 0 ? row[h] : text_(row[h]));
    sh.getRange(sh.getLastRow() + 1, 1, 1, head.length).setValues([values]);
    SpreadsheetApp.flush();   // only say "filed" once the Sheet has it
    return Object.assign({ ok: true, file: file_(id) }, rank_(sh, head, sec.seconds));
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
    if (v && r.words && (v.match(/\S+/g) || []).length > r.words) return { field: k };
    if (v && (v.length > (r.max || 20) || (r.oneOf && r.oneOf.indexOf(v) < 0) || (r.re && !r.re.test(v)))) return { field: k };
    clean[k] = v;
  }
  return { clean: clean };
}
const NUM = ['Timestamp', 'Seconds', 'Visits'];   // stored as they are; everything else is text
/** Photos: base64 JPEGs, at most PHOTOS.most. Returns the decoded bytes, or null if anything is off. */
function pictures_(list) {
  if (list == null) return [];
  if (!Array.isArray(list) || list.length > PHOTOS.most) return null;
  const out = [];
  for (const p of list) {
    if (typeof p !== 'string' || !p || p.length > PHOTOS.bytes * 1.37 || !/^[A-Za-z0-9+/]+={0,2}$/.test(p)) return null;
    let b; try { b = Utilities.base64Decode(p); } catch (err) { return null; }
    if (b.length < 100 || b.length > PHOTOS.bytes || b[0] !== -1 || b[1] !== -40 || b[2] !== -1) return null;   // FF D8 FF: a JPEG
    out.push(b);
  }
  return out;
}
/** Saves them as <file no>-1.jpg and so on, private to the owner. A retry finds the files it already made. Returns the links. */
function photos_(pics, id) {
  if (!pics.length) return '';
  const fid = PropertiesService.getScriptProperties().getProperty('PHOTO_FOLDER');
  if (!fid) throw new Error('No PHOTO_FOLDER: run setup_tab');
  const folder = DriveApp.getFolderById(fid);
  return pics.map((b, i) => { const name = file_(id) + '-' + (i + 1) + '.jpg', old = folder.getFilesByName(name); return (old.hasNext() ? old.next() : folder.createFile(Utilities.newBlob(b, 'image/jpeg', name))).getUrl(); }).join('\n');
}
/** From when they first saw the film to now, counted here (the page only says when it started). Silly answers are left out. */
function seconds_(c) {
  const start = Number(c && c.start), s = Math.round((Date.now() - start) / 1000);
  if (!(start > 0) || !(s >= 20) || s > 60 * 86400) return {};
  return { seconds: s, visits: Math.min(999, Math.max(1, Math.floor(Number(c.visits)) || 1)) };
}
/** Where `sec` falls among every timed letter, fastest first. Only these numbers ever go back. */
function rank_(sh, head, sec) {
  const col = head.indexOf('Seconds') + 1, n = sh.getLastRow() - 1;
  if (!(sec > 0) || !col || n < 1) return {};
  const all = sh.getRange(2, col, n, 1).getValues().map(r => Number(r[0])).filter(x => x > 0);
  return { seconds: sec, rank: 1 + all.filter(x => x < sec).length, of: all.length };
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
  const look = r => r.setFontWeight('bold').setBackground('#0b1f4b').setFontColor('#ffffff');
  if (sh) {   // add any missing headers at the end; never rename or move one
    const have = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(h => String(h).trim()), miss = HEAD.filter(h => have.indexOf(h) < 0);
    if (miss.length) look(sh.getRange(1, have.length + 1, 1, miss.length).setValues([miss]));
  }
  if (!sh) {
    sh = ss.insertSheet(TAB, ss.getNumSheets());
    look(sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]));
    sh.setFrozenRows(1);
    const st = HEAD.indexOf('Status') + 1;
    sh.getRange(2, st, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['NEW', 'APPROVED', 'HIDDEN'], true).build());
  }
  const P = PropertiesService.getScriptProperties(); let folder = null;
  try { folder = P.getProperty('PHOTO_FOLDER') && DriveApp.getFolderById(P.getProperty('PHOTO_FOLDER')); } catch (err) { folder = null; }
  if (!folder) { folder = DriveApp.createFolder(PHOTOS.folder); folder.setDescription('Photos sent with letters on the Eyes on LEADS message page. Private: share with the core team only.'); P.setProperty('PHOTO_FOLDER', folder.getId()); }
  console.log('Ready: ' + ss.getName() + ' / ' + TAB + ', ' + Math.max(0, sh.getLastRow() - 1) + ' letters. Photos go to ' + folder.getUrl());
}

/** Run once from the editor (Dec 21 2026): makes a separate "LEADS letters" Sheet in the owner's Drive, copies the letters tab
 *  (rows, headers, the Status dropdown) into it, and points SHEET_ID at it. The old tab in the portal Sheet is left as it was. */
function move_to_own_sheet() {
  const P = PropertiesService.getScriptProperties(), from = SpreadsheetApp.openById(P.getProperty('SHEET_ID'));
  if (from.getName() === 'LEADS letters') { console.log('Already moved: ' + from.getUrl()); return; }
  const old = from.getSheetByName(TAB); if (!old) throw new Error('No ' + TAB + ' tab to copy');
  const to = SpreadsheetApp.create('LEADS letters');
  const copy = old.copyTo(to).setName(TAB);
  to.getSheets().filter(s => s.getSheetId() !== copy.getSheetId()).forEach(s => to.deleteSheet(s));
  to.setActiveSheet(copy); copy.setFrozenRows(1);
  P.setProperty('SHEET_ID', to.getId()); SpreadsheetApp.flush();
  console.log('Letters now go to ' + to.getUrl() + ' (' + Math.max(0, copy.getLastRow() - 1) + ' rows copied). Old tab left in ' + from.getName());
}
