// A whole game with 200 phones polling at once, on threads that really overlap: node load.js [players] [speed-up] [keys] [outages]
// outages: 10:180,25:60 = nobody can reach the service from minute 10 for 180 seconds, and again from minute 25 for 60
const a = require('assert'), { isMainThread } = require('worker_threads'); if (!isMainThread) return;
const { world, mail, id, API, T0 } = require('./setup'), { pool } = require('./threads'), { keyOf } = require('./mock');
(async () => {
  const N = Number(process.argv[2]) || 200, scale = Number(process.argv[3]) || 8, KEYS = Number(process.argv[4]) || 80, OUT = (process.argv[5] || '').split(',').filter(Boolean).map(x => x.split(':').map(Number)).map(([m, s]) => [T0 + 60000 + m * 60000, s * 1000]), w = world(N); w.run('make_tokens'); w.run('deal_cards');
  const B = w.B, at = (w.set('WINNER_COUNT', String(KEYS)), w.scheduled(T0 + 60000)), players = w.players(); B.scale = scale; B.base = T0; B.t0 = Date.now(); B.count = {};
  const P = await pool(API, B, { project: 'room', active: 'ROOM' }), sleep = ms => new Promise(r => setTimeout(r, ms / scale)), S = { polls: 0, retries: 0, lost: 0, odd: 0, late: [], winners: {}, over: 0 };
  let order = null;
  // the page's own rules: open, poll every 4 to 5 s, wait longer after each failure, ask again when a claim gets no answer
  const down = () => OUT.some(([from, ms]) => B.now() >= from && B.now() < from + ms), cut = {};
  const post = async o => { if (down()) { cut[o.t] = 1; await sleep(1000); return null; } const r = await P.run('doPost', [{ postData: { contents: JSON.stringify(o) } }]); if (r.e) { S.lost++; return null; } return r.full ? null : r.v; };
  const phone = async (p, i) => {
    await sleep(i % 10 === 0 ? 60000 + Math.random() * 120000 : Math.random() * 50000);   // one in ten joins late
    let r, bad = 0, cards = null, seen = 0, done = false;
    for (;;) {
      r = await post({ do: cards ? 'poll' : 'open', t: p.Token }); S.polls++;
      if (!r || r.code === 'busy') { S.retries++; bad++; await sleep(Math.min(20000, 2500 * 2 ** Math.min(bad, 3)) * (.7 + Math.random() * .6)); continue; }
      bad = 0; if (r.cards) cards = r.cards; a.equal(r.ok, true);
      a(r.calls.length >= seen, 'a turn was taken back'); const held = (r.holds || []).reduce((ms, h) => ms + Math.max(0, Math.min(B.now(), h[1] || Infinity) - h[0]), 0);
      if (cut[p.Token]) { delete cut[p.Token]; if (seen) S.jump = Math.max(S.jump || 0, r.calls.length - seen); }
      if (r.calls.length > seen) { S.late.push(B.now() - (r.start + (r.calls.length - 1) * r.every * 1000) - held); seen = r.calls.length; }
      if (r.close != null) S.close = Math.max(S.close || 0, r.close);
      order = order || JSON.parse(B.props.room.GAME_L).order; a.deepEqual(r.calls, order.slice(0, r.calls.length));
      if (r.phase === 'over') { S.over++; if (done) a.equal(r.code, done); return; }
      const l = !done && keyOf(cards, r.calls);
      if (l) {
        await sleep(1000 + Math.random() * 6000);   // find it, press it
        let c = null; for (let k = 0; !c || c.code === 'busy'; k++) { if (k) await sleep(1500 + Math.random() * 1500); c = await post({ do: 'claim', t: p.Token, ...l }); }
        if (c.ok) { done = c.code; S.winners[p.Email] = c.code; } else a.equal(c.code, 'over');
      }
      await sleep(4000 + Math.random() * 1000);
    }
  };
  await Promise.all(players.map(phone)); await P.stop();
  const codes = B.read('ROOM', 'Codes'); a.equal(S.lost, 0, 'no request crashed'); a.equal(codes.length, KEYS); a.equal(new Set(codes.map(c => c.Code)).size, KEYS); a.equal(new Set(codes.map(c => c.EarnedBy)).size, KEYS);
  a.deepEqual(Object.fromEntries(codes.map(c => [c.EarnedBy, c.Code])), S.winners); a.equal(S.over, N); a.equal(B.read('ROOM', 'Claims').filter(c => c.Valid === true).length, KEYS); a.equal(B.read('ROOM', 'Players').filter(p => p.JoinedAt).length, N);
  const holds = JSON.parse(B.props.room.GAME_L).holds || []; a.equal(holds.length, OUT.length, 'one pause for each outage, however many phones come back at once');
  if (OUT.length) console.log('  ok  ' + OUT.length + ' outages: the clock stood still for ' + holds.map(h => Math.round((h[1] - h[0]) / 1000) + ' s').join(' and ') + ', nothing was taken back, and nobody missed more than ' + S.jump + ' turns over it');
  const q = (v, x) => (v.sort((m, n) => m - n)[Math.floor(v.length * x)] / 1000).toFixed(1) + ' s';
  console.log('  ok  ' + N + ' phones, one game: ' + KEYS + ' codes, all different, and every phone saw the same calls\n      ' + S.polls + ' polls, at most ' + P.most + ' of 30 running at once, ' + P.refused + ' refused and asked again' +
    '\n      a poll takes ' + P.slow(.5) + ' ms (19 in 20 under ' + P.slow(.95) + ' ms); a number reaches a phone ' + q(S.late, .5) + ' after it is called (19 in 20 within ' + q(S.late, .95) + ')\n      at most ' + S.close + ' others one room away; Sheet reads: ' + B.count.read + ', opens: ' + B.count.open);
})().catch(e => { console.error(e); process.exit(1); });
