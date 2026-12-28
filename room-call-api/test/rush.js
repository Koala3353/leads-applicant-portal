/**
 * Game night on both sides at once, under the one limit of 30 that the game and the portal share: node rush.js [people] [speed-up]
 *   1. everybody's phone is in the game and keeps asking every 4 to 5 seconds, and everybody also opens the portal within 20 seconds
 *   2. the core team's Sheet trigger runs in the middle of it
 *   (DROP=1: Google forgets everything in the cache in the middle of it)
 *   3. twenty winners walk to the front desk with their code while the game goes on
 * PORTAL_DIR=<another copy> runs it with that copy's portal code. PORTAL_MS = how long Google takes to build a page (measured: 1.3 s and up).
 */
const a = require('assert'), { isMainThread } = require('worker_threads'); if (!isMainThread) return;
const { world, mail, API, T0 } = require('./setup'), { portal, FILES } = require('./portal'), { pool } = require('./threads');
(async () => {
  const N = Number(process.argv[2]) || 120, scale = Number(process.argv[3]) || 3, w = world(N), B = w.B; w.run('make_tokens'); w.run('deal_cards'); w.set('WINNER_COUNT', '80');
  w.scheduled(T0 + 600000); const p = portal(B), codes = Array.from({ length: 20 }, (_, i) => 'KEYC' + 'CDFGHJKMNP'[Math.floor(i / 10)] + 'CDFGHJKMNP'[i % 10] + 'RT');
  codes.forEach((c, i) => B.tab('ROOM', 'Codes').rows.push([c, mail(i + 1), '', '', '', 'UNUSED'])); B.cache = {};
  B.base = T0 + 590000; p.as('owner@example.com', 'tracker_syncTrigger');   // the trigger's last run before the start
  B.scale = scale; B.base = T0 + 600000; B.t0 = Date.now(); B.count = {};
  const gate = { busy: 0 }, [G, P] = await Promise.all([pool(API, B, { project: 'room', active: 'ROOM', gate }), pool(FILES, B, { project: 'portal', active: 'PORTAL', gate, start: Number(process.env.PORTAL_MS) || 1300 })]);
  B.t0 = Date.now(); const sleep = ms => new Promise(r => setTimeout(r, ms / scale)), S = { asks: 0, polls: [], pages: [], desks: [], lost: 0 }, T = w.players().map(x => x.Token); let on = true;
  const until = async (run, waits) => { const t = Date.now(); for (let n = 0; ; n++) { const v = await run(); if (!v.full && !v.e && !(v.v && (v.v.said === 'busy' || v.v.code === 'busy'))) return { v: v.v, ms: (Date.now() - t) * scale, n }; if (v.e && !/busy|try again|lock/i.test(v.e)) throw new Error(v.e); if (n > 40) { S.lost++; return { ms: 1e6, n }; } await sleep(waits[Math.min(n, waits.length - 1)] * (.7 + Math.random() * .6)); } };
  const phone = async t => { await sleep(Math.random() * 5000); for (let first = true; on; first = false) { const r = await until(() => G.run('doPost', [{ postData: { contents: JSON.stringify({ do: first ? 'open' : 'poll', t }) } }]), [2500, 5000, 10000]); a.equal(r.v.ok, true); S.asks++; S.polls.push(r.ms); await sleep(4000 + Math.random() * 1000); } };
  const visit = async i => { await sleep(Math.random() * 20000); const r = await until(() => P.run('doGet', [{ parameter: {} }], mail(i)), [900, 2200, 4800, 6000, 7000, 8000]); S.pages.push(r.ms); };
  const winner = async i => { await sleep(24000 + Math.random() * 4000); const r = await until(() => P.run('rooms_redeem', [codes[i - 1]], mail(i)), [900, 2200, 4800, 6000, 7000, 8000]); a.equal(r.v.state, 'in'); S.desks.push(r.ms); };
  if (process.env.DROP) sleep(12000).then(() => { B.cache = {}; });
  const phones = T.map(phone), trigger = sleep(22000).then(() => until(() => P.run('tracker_syncTrigger', [], 'owner@example.com'), [2000]));
  await Promise.all(Array.from({ length: N }, (_, i) => visit(i + 1)).concat(codes.map((_, i) => winner(i + 1)), trigger)); on = false; await Promise.all(phones); await Promise.all([G.stop(), P.stop()]);
  const used = B.read('ROOM', 'Codes').filter(c => c.Status === 'USED'); a.equal(used.length, 20); a.equal(new Set(used.map(c => c.RedeemedBy)).size, 20); a.equal(B.read('ROOM', 'Flags').length, 0); a.equal(S.lost, 0, 'nobody was left without an answer');
  const q = (v, x) => (v.sort((m, n) => m - n)[Math.floor((v.length - 1) * x)] / 1000).toFixed(1) + ' s', line = v => q(v, .5) + ' (19 in 20 within ' + q(v, .95) + ', slowest ' + q(v, 1) + ')';
  console.log('  ok  ' + N + ' phones in the game and ' + N + ' people opening the portal at once: everybody got through, all 20 codes worked\n      a phone in the game has its answer after ' + line(S.polls) + ', ' + S.asks + ' asked\n      a portal page is ready after ' + line(S.pages) + '\n      a code is accepted after ' + line(S.desks) + '\n      at most ' + gate.most + ' of 30 at once, ' + (G.refused + P.refused) + ' turned away and asked again; Sheet opens ' + (B.count.open || 0) + ', reads ' + (B.count.read || 0));
  process.exit();
})().catch(e => { console.error(e); process.exit(1); });
