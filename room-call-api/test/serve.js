// node mock.js serve: docs/ on http://127.0.0.1:8933 with the real game code behind /mock, for looking at the page.
// /dev starts a fresh game in 20 seconds (?in=5 ?every=3 ?winners=2 ?n=40 ?shape=CROSS change it) and lists links to open. Players' links stay the same until then.
const http = require('http'), fs = require('fs'), path = require('path'), { world, mnl } = require('./setup'), { portal } = require('./portal'), DOCS = path.join(__dirname, '../../docs');
const PORT = Number(process.argv[3]) || 8933;   // node mock.js serve 8934 = a second one next to it
const TYPE = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', m4a: 'audio/mp4', mp4: 'video/mp4' };
const RUN = `<script>window.google={script:{run:new Proxy({},{get:(t,k)=>{const make=(ok,no)=>new Proxy({},{get:(_,f)=>f==='withSuccessHandler'?h=>make(h,no):f==='withFailureHandler'?h=>make(ok,h):(...a)=>fetch('/portal/run',{method:'POST',body:JSON.stringify([f,a])}).then(r=>r.json()).then(r=>r.e?no&&no(new Error(r.e)):ok&&ok(r.v),e=>no&&no(e))});return make()[k]}})}};</script>`;
module.exports = () => {
  let w, p, down = 0; const make = q => { w = world(Number(q.get('n')) || 30); w.B.base = Date.now(); w.B.now = () => Date.now(); w.run('make_tokens'); if (!q.has('nocards')) w.run('deal_cards');
    const at = q.get('in') === 'never' ? 0 : Date.now() + (Number(q.get('in')) || 0) * 1000, set = { GAME_START: at, OPEN_ALL_AT: at && at + (Number(q.get('open')) || 1440) * 60000, WINNER_COUNT: Number(q.get('winners')) || 20, MAX_CALLS: Number(q.get('max')) || 340, CALL_INTERVAL: Number(q.get('every')) || 8, ...(q.has('shape') && { PATTERN: q.get('shape') }) };
    const real = w.app.ctx.settings_; w.app.ctx.settings_ = () => Object.assign(real(), set); w.B.cache = {};
    for (const k in set) w.set(k, /_AT$|_START$/.test(k) ? set[k] ? mnl(set[k]) : '' : set[k]); w.B.cache = {};   // the portal reads the Sheet itself, so Home and the front desk show the same game
    p = portal(w.B, { loud: true }); };   // Settings only takes whole minutes; this can start in 5 seconds
  make(new URLSearchParams('in=never'));
  http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x'), send = (c, b, t = 'text/html; charset=utf-8') => { s.writeHead(c, { 'Content-Type': t, 'Cache-Control': 'no-store' }); s.end(b); };
    if (u.pathname === '/mock') { let b = ''; q.on('data', d => b += d); q.on('end', () => setTimeout(() => down ? send(500, '<html>Google is busy') : send(200, JSON.stringify(w.post(b)), 'text/plain'), 250 + Math.random() * 500)); return; }
    // the portal's own pages: /portal?page=rooms&as=player4@student.example.edu (core1@… = the core team). The email sticks in a cookie
    if (u.pathname === '/portal') { const who = u.searchParams.has('as') ? u.searchParams.get('as') : (/as=([^;]*)/.exec(q.headers.cookie || '') || [])[1] || ''; s.setHeader('Set-Cookie', 'as=' + who + '; Path=/');
      try { return send(200, p.page(who, Object.fromEntries(u.searchParams)).replace('<head>', '<head>' + RUN).replace(/https:\/\/script\.google\.com\/a\/macros\/[^"'?]*\/s\/LOCAL\/dev/g, '/portal').replace(/https:\/\/koala3353\.github\.io\/leads-applicant-portal\/room-call/g, '/room-call')); } catch (e) { return send(500, '<pre>' + e.stack); } }
    if (u.pathname === '/portal/run') { let b = ''; q.on('data', d => b += d); q.on('end', () => setTimeout(() => { try { if (down) throw new Error('Service invoked too many times: simultaneous'); const [fn, args] = JSON.parse(b); if (/_$/.test(fn)) throw new Error('private'); send(200, JSON.stringify({ v: p.as((/as=([^;]*)/.exec(q.headers.cookie || '') || [])[1] || '', fn, ...args) }), 'application/json'); } catch (e) { send(200, JSON.stringify({ e: e.message }), 'application/json'); } }, 400 + Math.random() * 500)); return; }
    if (u.pathname === '/dev/key') { const c = 'KEY' + Array.from({ length: 5 }, () => 'CDFGHJKMNPQRTVWXY'[Math.floor(Math.random() * 17)]).join(''); w.B.tab('ROOM', 'Codes' + (u.searchParams.has('r') ? ' (rehearsal)' : '')).rows.push([c, 'player1@student.example.edu', '', '', '', 'UNUSED']); return send(200, c); }   // a fresh code to type at the desk
    if (u.pathname === '/dev/win') { const k = Number(u.searchParams.get('k')) || 1; for (let i = 0; i < k; i++) w.B.tab('ROOM', 'Codes').rows.push(['WIN' + Math.random().toString(36).slice(2, 7).toUpperCase(), 'else' + Math.random() + '@student.example.edu', new Date(), '', '', 'UNUSED']); w.B.cache = {}; return send(200, 'gone: ' + k); }   // somebody else gets a key (?k=3)
    // /dev/jump?to=C&in=5: the first wiped row comes up in 5 seconds (W on its way, C wiped, O open door, T crossed lines, L last call, or a turn number; &nth=2 the second one)
    if (u.pathname === '/dev/jump') { const g = JSON.parse(w.B.props.room.GAME_L || 'null'), to = u.searchParams.get('to') || '0'; if (!g) return send(409, 'no game yet: open a link first'); let nth = Number(u.searchParams.get('nth')) || 1;
      const i = /^\d+$/.test(to) ? Number(to) : g.order.findIndex(x => x[0] === to && !--nth); if (i < 0) return send(404, 'that never happens tonight'); g.start = Date.now() + (Number(u.searchParams.get('in')) || 5) * 1000 - i * g.every * 1000; w.B.props.room.GAME_L = JSON.stringify(g); w.B.cache = {}; return send(200, 'turn ' + i + ' of ' + g.max); }
    if (u.pathname === '/dev/set') { u.searchParams.forEach((v, k) => w.set(k, v)); w.B.cache = {}; return send(200, 'ok'); }
    if (u.pathname === '/dev/deal') { w.run('deal_cards'); return send(200, 'dealt'); }   // after /dev?nocards: hand them out while somebody is already waiting
    if (u.pathname === '/dev/down') { down = u.searchParams.get('v') !== '0'; return send(200, String(down)); }
    if (u.pathname === '/dev/order') return send(200, JSON.stringify((JSON.parse(w.B.props.room.GAME_L || '{}')).order || 'no game yet: open a link first'), 'application/json');
    if (u.pathname === '/dev') { if (u.search) make(u.searchParams); return send(200, w.players().slice(0, 12).map(p => `<p><a href="/room-call/?t=${p.Token}">${p.ApplicantID}, ${p.Cards} cards</a></p>`).join('')); }
    let f = path.join(DOCS, decodeURIComponent(u.pathname)); if (!f.startsWith(DOCS)) return send(403, ''); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    fs.readFile(f, (e, b) => e ? send(404, 'not found') : send(200, b, TYPE[path.extname(f).slice(1)] || 'application/octet-stream'));
  }).listen(PORT, '127.0.0.1', () => console.log('http://127.0.0.1:' + PORT + '/dev'));
};
