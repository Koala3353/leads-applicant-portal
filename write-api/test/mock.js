// A stand-in for Google's services, so Code.gs runs in Node. `node mock.js` runs the checks; `node mock.js serve` serves docs/ + POST /mock.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
function make() {
  const rows = [], props = { SHEET_ID: 'x' }, cache = {}; let flushes = 0;
  const strip = v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v;
  const sh = { raw: rows, getLastRow: () => rows.length, getLastColumn: () => rows[0].length,
    getRange: (r, c, n = 1, m = 1) => ({ getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => strip((rows[r - 1 + i] || [])[c - 1 + j] ?? ''))),
      setValues: v => v.forEach((x, i) => { rows[r - 1 + i] = rows[r - 1 + i] || []; x.forEach((y, j) => rows[r - 1 + i][c - 1 + j] = y); }), setValue: v => { rows[r - 1][c - 1] = v; } }) };
  const P = { getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } };
  const ctx = { console, SpreadsheetApp: { openById: () => ({ getSheetByName: () => sh }), flush: () => flushes++ }, PropertiesService: { getScriptProperties: () => P },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: d => d.toISOString().slice(0, 10) }, ContentService: { MimeType: {}, createTextOutput: s => ({ setMimeType: () => s }) } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../Code.gs'), 'utf8') + ';this.HEAD=HEAD;this.LIMITS=LIMITS', ctx);
  rows.push([...ctx.HEAD]);
  return { ctx, rows, cache, props, post: o => JSON.parse(ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } })) };
}
const A = o => ({ Name: 'Test', Batch: '22/23', For: 'The whole batch', Message: 'Hello', Advice: '', SignAs: 'NAME', Email: '', Consent: 'Y', ...o });
const uid = () => crypto.randomUUID();
if (process.argv[2] === 'serve') {
  const m = make(), root = path.join(__dirname, '../../docs'), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', m4a: 'audio/mp4', mp3: 'audio/mpeg' };
  let fail = 0;
  require('http').createServer((q, s) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/fail') { fail = +u.searchParams.get('n') || 1; return s.end('ok'); }
    if (u.pathname === '/rows') return s.end(JSON.stringify(m.rows));
    if (q.method === 'POST') { let b = ''; q.on('data', d => b += d); q.on('end', () => setTimeout(() => { if (fail-- > 0) return s.destroy(); s.setHeader('content-type', 'application/json'); s.end(JSON.stringify(m.post(b))); }, 900)); return; }
    let f = path.join(root, decodeURIComponent(u.pathname)); if (!f.startsWith(root)) return s.end(); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, d) => { if (e) { s.statusCode = 404; return s.end('404'); } s.setHeader('content-type', T[f.split('.').pop()] || 'text/plain'); s.end(d); });
  }).listen(8932, '127.0.0.1');
} else {
  const a = require('assert'); let m = make(), id = uid();
  const bad = (o, code, field) => { const r = m.post(o); a.equal(r.ok, false); a.equal(r.code, code); if (field) a.equal(r.field, field); };
  a.equal(m.post({ id, answers: A() }).ok, true); a.equal(m.rows.length, 2); a(Object.prototype.toString.call(m.rows[1][0]) === '[object Date]'); a.equal(m.rows[1][10], "'NEW");
  a.equal(m.post({ id, answers: A() }).ok, true); a.equal(m.rows.length, 2);                                   // double tap
  a.equal(m.post({ id, answers: A({ Message: 'Edited' }) }).ok, true); a.equal(m.rows.length, 2); a.equal(m.rows[1][5], "'Edited");   // edited, then retried
  m.rows[1][10] = "'APPROVED"; bad({ id, answers: A({ Message: 'Again' }) }, 'closed'); a.equal(m.rows[1][5], "'Edited");
  for (const x of ['=IMPORTXML("x")', '+1', '-1', '@a', '10-11']) { m.post({ id: uid(), answers: A({ Name: x, Message: x }) }); a.equal(m.rows.at(-1)[2], "'" + x); a.equal(m.rows.at(-1)[5], "'" + x); }
  const n = m.rows.length;
  for (const k of ['Name', 'Batch', 'For', 'Message', 'SignAs', 'Consent']) bad({ id: uid(), answers: A({ [k]: '  ' }) }, 'field', k);
  bad({ id: uid(), answers: A({ Message: 'x'.repeat(1001) }) }, 'field', 'Message'); bad({ id: uid(), answers: A({ SignAs: 'BOSS' }) }, 'field', 'SignAs'); bad({ id: uid(), answers: A({ Consent: 'N' }) }, 'field', 'Consent');
  bad({ id: uid(), answers: A({ Email: 'nope' }) }, 'field', 'Email'); bad({ id: uid(), answers: A({ Name: { a: 1 } }) }, 'field', 'Name'); bad({ id: uid() }, 'field', 'Name');
  bad({ id: uid(), website: 'x', answers: A() }, 'bad'); bad({ id: '1', answers: A() }, 'bad'); bad('{', 'bad'); bad('[]', 'bad'); bad('null', 'bad'); bad('"' + 'x'.repeat(13000) + '"', 'bad');
  a.equal(m.rows.length, n);
  m.post({ id: uid(), answers: A({ Status: 'APPROVED', Timestamp: 'x' }) }); a.equal(m.rows.at(-1)[10], "'NEW");   // can't approve yourself
  m = make(); let ok = 0; for (let i = 0; i < 30; i++) ok += m.post({ id: uid(), answers: A() }).ok; a.equal(ok, 20);
  m = make(); ok = 0; for (let i = 0; i < 320; i++) { for (const k in m.cache) delete m.cache[k]; ok += m.post({ id: uid(), answers: A() }).ok; } a.equal(ok, 300);
  m = make(); m.props.SHEET_ID = ''; const e = console.error; console.error = () => {}; bad({ id: uid(), answers: A() }, 'server'); console.error = e;
  console.log('API checks passed');
}
