/**
 * A stand-in for Google's services, so the Apps Script code runs in Node. Two ways to use it:
 *   direct    one call at a time, with a clock the test can move (new Backend(), then load())
 *   workers   real threads that really overlap (load.js): every service call goes to one Backend, one at a time, after a
 *             delay about as long as Google's. Sheets behave the way Apps Script's do: a request reads from its own copy until
 *             it flushes, and its writes only reach the Sheet on a flush (or at the end). A missing lock or flush shows up here.
 */
const fs = require('fs'), vm = require('vm'), crypto = require('crypto'), path = require('path'), PORTAL = path.join(__dirname, '../..');

// what each call costs at Google, in ms (rough, from the portal's own Activity log)
const COST = { cacheGet: 12, cachePut: 12, propGet: 25, propSet: 60, open: 300, read: 110, write: 60, append: 140, flush: 180, lock: 15, mail: 700 };

class Backend {
  constructor(o = {}) { this.scale = o.scale || 0; this.t0 = Date.now(); this.base = o.now || Date.now(); this.books = {}; this.cache = {}; this.props = {}; this.locks = {}; this.mails = []; this.count = {}; this.user = o.user || 'owner@example.com'; }
  now() { return this.scale ? this.base + (Date.now() - this.t0) * this.scale : this.base; }
  book(id, name) { return this.books[id] = this.books[id] || { id, name: name || id, tabs: [] }; }
  tab(id, name, rows) { const b = this.book(id); let t = b.tabs.find(x => x.name === name); if (!t) b.tabs.push(t = { name, rows: [], text: {} }); if (rows) t.rows = rows.map(r => r.map(pack)); return t; }
  /** the rows of a tab as objects by header, for the tests */
  read(id, name, headRow = 1) { const v = this.tab(id, name).rows.map(r => r.map(x => unpack(x, Date))), h = v[headRow - 1] || []; return v.slice(headRow).filter(r => r.some(x => x !== '' && x != null)).map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))); }
  t(id, name) { const t = this.books[id] && this.books[id].tabs.find(x => x.name === name); if (!t) throw new Error('no tab ' + name); return t; }
  /** one service call. Returns the value, or a promise when it has to wait for a lock. */
  do(project, op, a) {
    this.count[op] = (this.count[op] || 0) + 1;
    const ck = k => project + '/' + k;
    switch (op) {
      case 'cacheGet': { const out = {}; a[0].forEach(k => { const c = this.cache[ck(k)]; if (c && c.until > this.now()) out[k] = c.v; }); return out; }
      case 'cachePut': if (a[1] > 21600 || a[1] < 1) throw new Error('bad cache time ' + a[1]); Object.entries(a[0]).forEach(([k, v]) => { if (k.length > 250) throw new Error('Argument too large: key'); if (Buffer.byteLength(v) > 102400) throw new Error('Argument too large: value'); this.cache[ck(k)] = { v, until: this.now() + a[1] * 1000 }; }); return null;
      case 'cacheDel': a[0].forEach(k => delete this.cache[ck(k)]); return null;
      case 'propGet': return (this.props[project] || {})[a[0]] ?? null;
      case 'propSet': (this.props[project] = this.props[project] || {})[a[0]] = String(a[1]); if (String(a[1]).length > 9216) throw new Error('Property too large'); return null;
      case 'propDel': delete (this.props[project] || {})[a[0]]; return null;
      case 'open': { const b = this.books[a[0]]; if (!b) throw new Error('No item with the given ID could be found.'); return { name: b.name, tabs: b.tabs.map(t => t.name) }; }
      case 'read': { const t = this.t(a[0], a[1]); let n = t.rows.length; while (n && (t.rows[n - 1] || []).every(x => x === '' || x == null)) n--; return { rows: t.rows.slice(0, n).map(r => [...r]), max: Math.max(1000, t.rows.length) }; }
      case 'write': a[0].forEach(w => this.write(w)); return null;
      case 'mail': this.mails.push(a[0]); return null;
      case 'flush': return null;
      case 'lock': return this.lock(a[0] === 'user' ? project + '/u/' + a[2] : project + '/' + a[0], a[1], a[3]);
      case 'unlock': return this.unlock(a[0] === 'user' ? project + '/u/' + a[2] : project + '/' + a[0], a[3]);
    }
    throw new Error('unknown service call ' + op);
  }
  write(w) {
    if (w.new) { this.tab(w.id, w.new); return; }
    const t = this.t(w.id, w.tab), put = (r, c, v) => { while (t.rows.length < r) t.rows.push([]); const row = t.rows[r - 1]; while (row.length < c) row.push(''); row[c - 1] = asCell(v, t.text[r + ':' + c]); };
    if (w.text) { for (let i = 0; i < w.n; i++) for (let j = 0; j < w.m; j++) t.text[(w.r + i) + ':' + (w.c + j)] = 1; return; }
    if (w.append) { let n = t.rows.length; while (n && t.rows[n - 1].every(x => x === '' || x == null)) n--; w.append.forEach((v, j) => put(n + 1, j + 1, v)); return; }   // atomic: finds the last row now, not when it was asked for
    w.v.forEach((row, i) => row.forEach((v, j) => put(w.r + i, w.c + j, v)));
  }
  lock(key, ms, who) {
    const l = this.locks[key] = this.locks[key] || { by: null, line: [] };
    if (!l.by) { l.by = who; return true; }
    if (l.by === who) return true;
    if (!this.scale) return false;
    return new Promise(done => { const w = { who, done }; w.timer = setTimeout(() => { l.line = l.line.filter(x => x !== w); done(false); }, ms / this.scale); l.line.push(w); });
  }
  unlock(key, who) { const l = this.locks[key]; if (!l || l.by !== who) return null; const n = l.line.splice(Math.floor(Math.random() * l.line.length), 1)[0]; l.by = null; if (n) { clearTimeout(n.timer); l.by = n.who; n.done(true); } return null; }   // like Google's, not first come first served
}
const pack = v => Object.prototype.toString.call(v) === '[object Date]' ? { d: +v } : v == null ? '' : v;
const unpack = (v, D) => v && typeof v === 'object' ? new D(v.d) : v;
/** What Sheets does with a value: a leading apostrophe means text; otherwise "007" turns into 7 and "=1+1" into a formula. */
function asCell(v, isText) {
  if (typeof v !== 'string') return v;
  if (v[0] === "'") return v.slice(1);
  if (isText || v === '') return v;
  if (/^[=+]/.test(v)) return '#FORMULA!';
  return /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(v) ? { d: Date.parse(v.replace(' ', 'T') + (v.length > 10 ? ':00+08:00' : 'T00:00:00+08:00')) } : v;
}

/** The globals an Apps Script file expects. call(op, args) does one service call and returns its value. env: { email, now(), ui } */
function services(call, env) {
  let who = crypto.randomUUID(), seen = {}, pending = [], books = {};
  class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(env.now()); } static now() { return Math.floor(env.now()); } }
  const flush = () => { if (pending.length) { call('write', [pending]); pending = []; } seen = {}; };
  const send = w => { pending.push(w); delete seen[w.id + '/' + (w.tab || w.new)]; };
  const load = (id, tab) => { const k = id + '/' + tab; if (!seen[k]) { if (pending.length) { call('write', [pending]); pending = []; } seen[k] = call('read', [id, tab]); } return seen[k]; };
  const nothing = o => new Proxy(o, { get: (t, k, self) => k in t ? t[k] : typeof k === 'symbol' || k === 'then' ? undefined : () => self });   // setFontWeight and friends
  function sheet(id, name) {
    const rows = () => load(id, name).rows, sh = nothing({
      getName: () => name, getSheetId: () => name, getLastRow: () => rows().length, getLastColumn: () => rows().reduce((m, r) => { let n = r.length; while (n && (r[n - 1] === '' || r[n - 1] == null)) n--; return Math.max(m, n); }, 0), getMaxRows: () => load(id, name).max,
      appendRow: v => { send({ id, tab: name, append: v.map(pack) }); return sh; },
      getDataRange: () => sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())),
      getRange: (r, c, n = 1, m = 1) => {
        if (!(r >= 1 && c >= 1 && n >= 1 && m >= 1)) throw new Error('The number of rows in the range must be at least 1.');
        const get = () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => unpack((rows()[r - 1 + i] || [])[c - 1 + j] ?? '', FakeDate)));
        const R = nothing({ getValues: get, getValue: () => get()[0][0], getDisplayValues: () => get().map(x => x.map(String)),
          setValues: v => { if (v.length !== n || v.some(x => x.length !== m)) throw new Error('The number of rows or columns in the data does not match the range.'); send({ id, tab: name, r, c, v: v.map(x => x.map(pack)) }); return R; },
          setValue: v => { send({ id, tab: name, r, c, v: [[pack(v)]] }); return R; }, setNumberFormat: f => { if (f === '@') send({ id, tab: name, r, c, n, m, text: 1 }); return R; },
          createTextFinder: text => { let exact = false, asIs = true; const F = { matchEntireCell: v => (exact = v, F), matchCase: v => (asIs = v, F), findNext: () => { const n = v => asIs ? String(v) : String(v).toLowerCase(), v = get(); for (let i = 0; i < v.length; i++) for (const x of v[i]) if (exact ? n(x) === n(text) : n(x).includes(n(text))) return { getRow: () => r + i }; return null; } }; return F; },
          clearContent: () => { send({ id, tab: name, r, c, v: Array.from({ length: n }, () => Array(m).fill('')) }); return R; } });
        return R;
      }
    });
    return sh;
  }
  const book = id => { if (!books[id]) books[id] = call('open', [id]); const b = books[id];
    return nothing({ getId: () => id, getName: () => b.name, getUrl: () => 'https://docs.example/' + id, getNumSheets: () => b.tabs.length, getSheetByName: n => b.tabs.includes(n) ? sheet(id, n) : null, getSheets: () => b.tabs.map(n => sheet(id, n)),
      insertSheet: n => { b.tabs.push(n); send({ id, new: n }); flush(); return sheet(id, n); } }); };
  const Button = { YES: 'YES', NO: 'NO', OK: 'OK' }, lock = kind => { let has = false; return { tryLock: ms => (has = call('lock', [kind, ms, env.email, who])), waitLock: ms => { if (!(has = call('lock', [kind, ms, env.email, who]))) throw new Error('Lock timeout: another process was holding the lock for too long.'); }, hasLock: () => has, releaseLock: () => { if (has) call('unlock', [kind, 0, env.email, who]); has = false; } }; };
  const cache = { get: k => call('cacheGet', [[k]])[k] ?? null, getAll: ks => call('cacheGet', [ks]), put: (k, v, s = 600) => call('cachePut', [{ [k]: String(v) }, s]), putAll: (o, s = 600) => call('cachePut', [o, s]), remove: k => call('cacheDel', [[k]]), removeAll: ks => call('cacheDel', [ks]) };
  const page = (name, vars) => template(fs.readFileSync(path.join(PORTAL, name + '.html'), 'utf8'), Object.assign(Object.create(g), vars)), out = text => ({ getContent: () => text, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } });
  const html = { XFrameOptionsMode: {}, createHtmlOutputFromFile: n => out(fs.readFileSync(path.join(PORTAL, n + '.html'), 'utf8')), createTemplateFromFile: n => { if (!fs.existsSync(path.join(PORTAL, n + '.html'))) throw new Error('No HTML file named ' + n + ' was found.'); const t = { evaluate: () => out(page(n, t)) }; return t; } };
  const g = { console, Date: FakeDate,
    SpreadsheetApp: { openById: book, flush: () => { call('flush', []); flush(); }, getActiveSpreadsheet: () => book(env.active), getActive: () => book(env.active), newDataValidation: () => nothing({}),
      getUi: () => { if (!env.ui) throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); return { Button, ButtonSet: { YES_NO: 'YES_NO', OK: 'OK' }, alert: (t, x, b) => env.ui(t, x, b) }; } },
    CacheService: { getScriptCache: () => cache }, LockService: { getScriptLock: () => lock('script'), getUserLock: () => lock('user'), getDocumentLock: () => lock('doc') },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => call('propGet', [k]), setProperty: (k, v) => call('propSet', [k, v]), deleteProperty: k => call('propDel', [k]) }) },
    Session: { getActiveUser: () => ({ getEmail: () => env.email }), getEffectiveUser: () => ({ getEmail: () => env.owner || env.email }), getTemporaryActiveUserKey: () => env.email },
    MailApp: { getRemainingDailyQuota: () => env.quota ?? 1500, sendEmail: (to, subject, text, o) => typeof to === 'object' ? call('mail', [{ to: to.to, subject: to.subject, text: to.body, html: to.htmlBody, name: to.name, replyTo: to.replyTo }]) : call('mail', [{ to, subject, text, html: o && o.htmlBody, name: o && o.name, replyTo: o && o.replyTo }]) },
    HtmlService: html, ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/LOCAL/dev' }), getProjectTriggers: () => [] },
    ContentService: { MimeType: {}, createTextOutput: s => ({ setMimeType: () => s }) },
    Utilities: { DigestAlgorithm: { SHA_256: 1 }, getUuid: () => crypto.randomUUID(), computeDigest: (_, s) => [...crypto.createHash('sha256').update(s).digest()].map(b => b > 127 ? b - 256 : b), formatDate: fmt, sleep: () => {}, base64Encode: s => Buffer.from(s).toString('base64'), base64EncodeWebSafe: s => Buffer.from(s).toString('base64url') } };
  return { g, begin: () => { who = crypto.randomUUID(); seen = {}; pending = []; books = {}; }, end: flush };   // begin/end = one execution
}
/** An Apps Script page template: <? code ?>, <?= escaped ?>, <?!= as is ?>. scope = the project's globals and what doGet handed over. */
function template(src, scope) {
  let js = 'let __ = "";with (scope) {', at = 0; const esc = 'const __e = v => String(v == null ? "" : v).replace(/[&<>"\']/g, c => "&#" + c.charCodeAt(0) + ";");';
  src.replace(/<\?(!=|=)?([\s\S]*?)\?>/g, (all, kind, code, i) => { js += '__ += ' + JSON.stringify(src.slice(at, i)) + ';' + (kind === '=' ? '__ += __e(' + code + ');' : kind ? '__ += (' + code + ');' : code + '\n'); at = i + all.length; });
  return vm.runInContext('(function (scope) {' + esc + js + '__ += ' + JSON.stringify(src.slice(at)) + ';} return __;})', scope.__ctx())(scope);
}
/** Utilities.formatDate, for the patterns the code uses. Manila time. */
function fmt(d, tz, p) {
  const x = new Date(+d + 8 * 3600000), D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][x.getUTCDay()], M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][x.getUTCMonth()], z = n => String(n).padStart(2, '0'), h = x.getUTCHours();
  return p.replace(/'([^']*)'|EEEE|EEE|MMMM|MMM|MM|yyyy|dd|d|HH|mm|ss|h|a/g, (k, q) => q !== undefined ? q : ({ EEEE: D, EEE: D.slice(0, 3), MMMM: M, MMM: M.slice(0, 3), MM: z(x.getUTCMonth() + 1), yyyy: x.getUTCFullYear(), dd: z(x.getUTCDate()), d: x.getUTCDate(), HH: z(h), mm: z(x.getUTCMinutes()), ss: z(x.getUTCSeconds()), h: h % 12 || 12, a: h < 12 ? 'AM' : 'PM' })[k]);
}
/** Runs the .gs files in a fresh context. extra = globals the test wants to replace. Returns the context plus begin/end. */
function load(files, call, env, extra) {
  const s = services(call, env), ctx = vm.createContext(Object.assign(s.g, extra));
  vm.runInContext(files.map(f => fs.readFileSync(f, 'utf8')).join('\n;\n'), ctx);
  s.g.__ctx = () => ctx;
  // every request at Google starts from nothing, so whatever a function kept on itself (cols_.memo) goes between requests
  const fns = Object.values(ctx).filter(v => typeof v === 'function').map(f => [f, Object.keys(f)]);
  const begin = () => { s.begin(); fns.forEach(([f, had]) => Object.keys(f).forEach(k => { if (!had.includes(k)) delete f[k]; })); };
  return { ctx, begin, end: s.end, get: name => vm.runInContext(name, ctx) };
}
module.exports = { Backend, load, fmt, COST, pack };
