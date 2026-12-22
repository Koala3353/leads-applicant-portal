// Every rule of the game, checked against stand-ins for Google's services (google.js).
//   node mock.js         the checks below · node load.js = 200 phones and 100 codes at once, really overlapping · node gate.js = the portal's code gate
//   node mock.js serve   the page on http://127.0.0.1:8933/room-call/ with a game that's about to start
const a = require('assert'), fs = require('fs'), path = require('path'), { world, mnl, mail, id, T0 } = require('./setup');
console.log = (l => (...x) => /^Ready: /.test(x[0]) || l(...x))(console.log);
const quiet = f => { const e = console.error, w = console.warn; console.error = console.warn = () => {}; try { return f(); } finally { console.error = e; console.warn = w; } };
// what counts on a card, worked out a different way from the server on purpose (backwards: the last thing that happened to a cell decides)
const CELLS = { KEY: [1, 2, 3, 6, 8, 11, 13, 17, 22, 23], CROSS: [0, 4, 6, 8, 16, 18, 20, 24], FRAME: [0, 1, 2, 3, 4, 5, 9, 10, 14, 15, 19, 20, 21, 22, 23, 24] };
const counts = (card, turns, i) => { if (i === 12) return true; for (let k = turns.length - 1; k >= 0; k--) { const x = turns[k]; if (x === 'C' + Math.floor(i / 5)) return false; if (x === 'O' + i || x === card[i] || (Array.isArray(x) && x.includes(card[i]))) return true; } return false; };
const keyOf = (cards, turns, shape = 'KEY') => { const c = cards.findIndex(k => CELLS[shape].every(i => counts(k, turns, i))); return c < 0 ? null : { card: c + 1 }; };
const EVERY = 8000, TURNS = 340;   // the defaults in Settings
module.exports = { CELLS, counts, keyOf, EVERY, TURNS };
if (require.main !== module) return;
if (process.argv[2] === 'serve') return require('./serve')();
let checks = 0; const ok = (name, f) => { f(); checks++; console.log('  ok  ' + name); };

ok('tokens: only accepted and confirmed people, one each, and running it again adds only new ones', () => {
  const w = world(30); w.run('make_tokens'); let p = w.players(); a.equal(p.length, 30); a.equal(new Set(p.map(x => x.Token)).size, 30); a(p.every(x => /^k[a-km-z2-9]{27}$/.test(x.Token)));
  a(!p.some(x => /^APP-90/.test(x.ApplicantID)));
  w.run('make_tokens'); a.deepEqual(w.players(), p);
  w.B.tab('PORTAL', 'Applicants').rows.find(r => r[0] === 'APP-9002')[4] = 'ACCEPTED'; w.run('make_tokens'); a.equal(w.players().length, 31); a.deepEqual(w.players().slice(0, 30), p);
  w.set('ELIGIBLE_STATUSES', 'CONFIRMED'); w.run('make_tokens'); a.equal(w.players().filter(x => x.Cards === 0).length, 23);   // the setting is read again every time; the rest are switched off, not deleted
  w.set('ELIGIBLE_STATUSES', 'ACCEPTED,CONFIRMED'); w.run('make_tokens'); a.equal(w.players().filter(x => x.Cards === 0).length, 0); a.equal(w.players().length, 31);
});

ok('ranking: ties share the better place, the average is ranked again, thirds get 3 / 2 / 1', () => {
  const w = world(3), rank = l => w.app.ctx.rank_(l.map(([points, referrals, matched = true]) => ({ points, referrals, matched })));
  a.deepEqual([...rank([[23, 2], [10, 1], [0, 0]])].map(x => [x.rank, x.cards]), [[1, 3], [2, 2], [3, 1]]);
  // points ranks 1 1 3 4 5 6, referral ranks 6 1 1 3 3 3 → averages 3.5 1 2 3.5 4 4.5 → places 3 1 2 3 5 6
  a.deepEqual([...rank([[20, 0], [20, 5], [15, 5], [9, 1], [5, 1], [1, 1]])].map(x => [x.rank, x.cards]), [[3, 2], [1, 3], [2, 3], [3, 2], [5, 1], [6, 1]]);
  a.deepEqual([...rank([[5, 0], [5, 0], [5, 0]])].map(x => x.cards), [3, 3, 3]);   // everybody tied for first is in the top third
  const m = [...rank([[23, 3, false], [1, 0], [0, 0], [0, 0]])]; a.deepEqual(m.map(x => [x.rank, x.cards]), [['', 1], [1, 3], [2, 2], [2, 2]]);   // unmatched: 1 card, and not counted in the thirds
});

ok('cards: the snapshot follows the tracker and the referral rule, and never changes', () => {
  // people 1 to 3 have referrals: 1 has two (a third one is WITHDRAWN, so it doesn't count; REJECTED and WAITLISTED do), 2 has one, 3 has one
  const w = world(9, { points: [0, 23, 9, 5, '', 3, 3, 1, 14], by: { 5: id(3) }, missing: 1 }); w.run('make_tokens'); w.run('deal_cards');
  const p = Object.fromEntries(w.players().map(x => [x.ApplicantID, x])); a.equal(p[id(1)].Referrals, 2); a.equal(p[id(2)].Referrals, 1); a.equal(p[id(3)].Referrals, 1); a.equal(p[id(4)].Referrals, 0);
  a.equal(p[id(2)].AddReqPoints, 23); a.equal(p[id(5)].AddReqPoints, 0); a.equal(p[id(1)].AddReqPoints, 0);   // not the 999 in the leaderboard on the right
  a.equal(p[id(9)].Cards, 1); a.equal(p[id(9)].Rank, ''); a(w.said.at(-1).includes(id(9)));                     // not in the tracker: 1 card, and it says so
  a.equal(p[id(2)].Cards, 3); a.equal(p[id(3)].Cards, 3); a.equal(p[id(8)].Cards, 1);
  const cards = w.read('Cards'); for (const x of w.players()) a.equal(cards.filter(c => c.Token === x.Token).length, x.Cards);
  a.equal(new Set(cards.map(c => c.Numbers)).size, cards.length);
  for (const c of cards) { const n = c.Numbers.split(',').map(Number); a.equal(n.length, 25); a.equal(n[12], 0); a.equal(new Set(n).size, 25); n.forEach((x, i) => i === 12 || a(x > (i % 5) * 15 && x <= (i % 5) * 15 + 15)); }
  const was = [w.players(), cards]; w.B.tab('TRACK', '[01] AddReq Tracker').rows[9][6] = 23; w.run('deal_cards'); a.deepEqual([w.players(), w.read('Cards')], was);
  w.B.tab('PORTAL', 'Applicants').rows.find(r => r[0] === 'APP-9002')[4] = 'ACCEPTED'; w.run('make_tokens'); w.run('deal_cards');   // accepted later: only they get cards
  a.deepEqual(w.players().slice(0, 9), was[0]); a.equal(w.players()[9].Cards, 1); a.deepEqual(w.read('Cards').slice(0, cards.length), cards);
});

ok('why they have the cards they have: only their own numbers, only when they open the link, and nothing before the deal', () => {
  const w = world(6, { points: [0, 23, 9, 5, '', 3], by: { 5: id(3) }, missing: 1 }); w.run('make_tokens'); a.equal(w.post({ do: 'open', t: w.token(2) }).score, undefined); w.run('deal_cards');
  const p = Object.fromEntries(w.players().map(x => [x.ApplicantID, x]));
  for (let i = 1; i <= 6; i++) { const r = w.post({ do: 'open', t: w.token(i) }), x = p[id(i)]; const { top, ...rest } = r.score; a.deepEqual(rest, { points: x.AddReqPoints, most: 23, referrals: x.Referrals, found: i !== 6 }); if (i === 6) a(!('top' in r.score)); a.equal(r.cards.length, x.Cards); }
  a.equal(w.post({ do: 'poll', t: w.token(2) }).score, undefined);
});

ok('top %: ties count everybody in them, and the lower 40% is never told', () => {
  const w = world(3), top = (rank, ranks) => w.app.ctx.top_(rank, ranks), line = n => Array.from({ length: n }, (_, i) => i + 1);
  a.deepEqual([1, 12, 60, 61, 100].map(r => top(r, line(100))), [1, 12, 60, 0, 0]); a.deepEqual([1, 72, 73, 121].map(r => top(r, line(121))), [1, 60, 0, 0]);
  const tied = [...Array(43).fill(1), ...Array(78).fill(44)]; a.equal(top(1, tied), 36); a.equal(top(44, tied), 0);   // the real tracker before anybody has referrals
  a.equal(top(0, line(10)), 0); a.equal(top(NaN, line(10)), 0); a.equal(top(1, []), 0); a.equal(top(1, [1]), 0);
  // the whole way through: ten people, one clear order, one person the tracker doesn't have
  const g = world(11, { points: [20, 18, 16, 14, 12, 10, 8, 6, 4, 2, 0], missing: 1 }); g.run('make_tokens'); g.run('deal_cards');
  const got = g.players().map((p, i) => g.post({ do: 'open', t: g.token(i + 1) }).score);
  a.deepEqual(got.slice(0, 6).map(s => s.top), [10, 20, 30, 40, 50, 60]); got.slice(6).forEach(s => a(!('top' in s), 'the lower 40% must not be in the answer at all'));
});

ok('a deal that stops halfway is finished by running it again, without a second set of cards', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); const cards = w.read('Cards'); w.B.tab('ROOM', 'Players').rows.slice(1).forEach(r => { r[6] = ''; }); w.run('deal_cards');
  a.deepEqual(w.read('Cards'), cards); for (const x of w.players()) a.equal(cards.filter(c => c.Token === x.Token).length, x.Cards);
});

ok('tracker trouble is said in plain words and nothing is dealt', () => quiet(() => {
  const w = world(4); w.run('make_tokens'); w.B.tab('TRACK', '[01] AddReq Tracker').rows[8][6] = 'Pts'; w.run('deal_cards'); a.equal(w.read('Cards').length, 0);   // "Points" now only exists in the leaderboard, which doesn't count
  a(/needs the headers/.test(w.said.at(-1)));
  w.B.props.room.TRACKER_SHEET_ID = ''; w.run('deal_cards'); a(/TRACKER_SHEET_ID is empty/.test(w.said.at(-1))); a.equal(w.read('Cards').length, 0);
}));

ok('no turn before the start, one every CALL_INTERVAL after it, and the plan never leaves the server', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); const t = w.token(1);
  let r = w.post({ do: 'open', t }); a.equal(r.phase, 'soon'); a.equal(r.start, 0); a.deepEqual(r.calls, []);              // nothing scheduled yet
  const at = w.scheduled(); r = w.post({ do: 'open', t }); a.equal(r.start, at); a.equal(r.phase, 'soon'); a.deepEqual(r.calls, []); a.equal(r.cards.length, w.players()[0].Cards); a.equal(r.shape, 'KEY');
  const order = JSON.parse(w.B.props.room.GAME_L).order; a.equal(order.length, TURNS);
  for (const [ms, n] of [[-1, 0], [0, 1], [EVERY - 1, 1], [EVERY, 2], [EVERY * 200, 201]]) { w.go(at + ms); r = w.post({ do: 'poll', t }); a.deepEqual(r.calls, order.slice(0, n)); a(!JSON.stringify(r).includes(JSON.stringify(order.slice(n, n + 6)).slice(1, -1))); }
  a.equal(r.phase, 'live'); a.equal(r.cards, undefined); a.equal(r.left, 20);
  w.go(at + TURNS * EVERY - 1); a.equal(w.post({ do: 'poll', t }).calls.length, TURNS); a.equal(w.post({ do: 'poll', t }).phase, 'live');
  w.go(at + TURNS * EVERY); r = w.post({ do: 'poll', t }); a.equal(r.phase, 'over'); a.equal(r.calls.length, TURNS);               // MAX_CALLS
  a(!/order/.test(JSON.stringify(r)));
});

ok('the plan of a night: a calm start, warned wipes, doors and crossed lines in between, and a last call that takes nothing away', () => {
  const w = world(3), f = w.app.ctx; w.app.begin();
  for (const shape of Object.keys(CELLS)) for (const max of [60, 240, 340, 600]) for (let k = 0; k < 12; k++) {
    const o = f.night_(max, shape), last = o.indexOf('L'), text = JSON.stringify(o); a.equal(o.length, max); a.equal(last, max - Math.round(max * .2)); a(text.length < 8000, 'fits in one Script Property (9 KB)');
    a(o.slice(0, Math.round(max * .1)).every(x => typeof x === 'number')); a(o.slice(last + 1).every(x => Array.isArray(x)));
    let ago = {}, n = 0; o.forEach((x, i) => {
      if (typeof x === 'string') { a(/^(W|T|L|C[0-4]|O\d{1,2})$/.test(x), x); a.equal(x[0] === 'C', o[i - 1] === 'W'); if (x[0] === 'O') a(CELLS[shape].includes(+x.slice(1))); if (x === 'T') a(o.slice(i + 1, i + 5).every(y => Array.isArray(y) || y === 'L')); return; }
      for (const y of [].concat(x)) { a(Number.isInteger(y) && y >= 1 && y <= 75); if (y in ago) a(n - ago[y] > 25, 'not the same room again so soon'); a(n - (ago[y] || 0) < 130 + 40, 'nobody waits all night for a room'); ago[y] = n++; } });
    if (max >= 340) { a(/"C/.test(text) && /"O/.test(text) && /"T"/.test(text)); a.equal(Object.keys(ago).length, 75, 'every room gets its turn'); }
  }
});

ok('what counts on a card: the server and a second way of working it out always agree', () => {
  const w = world(12), f = w.app.ctx; w.run('make_tokens'); w.run('deal_cards'); w.app.begin(); const cards = w.read('Cards').map(c => String(c.Numbers).split(',').map(Number)); let wiped = 0;
  for (let k = 0; k < 40; k++) { const o = f.night_(340, 'KEY'); for (const n of [0, 1, 40, 90, 170, 260, 340]) for (const c of cards.slice(0, 6)) { const on = f.holds_(c, o.slice(0, n)); a.equal(on.length, 25); on.forEach((v, i) => a.equal(v, counts(c, o.slice(0, n), i))); if (n > 90 && on.some(v => !v)) wiped++; } }
  a(wiped > 100);
});

ok('nobody plays without a token, and a token only ever shows its own player', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); w.scheduled(); const t = w.token(1);
  for (const x of [undefined, '', 'k', 5, {}, 'k' + 'a'.repeat(27), t.slice(0, -1), t.toUpperCase(), '__proto__', 'r' + t.slice(1)]) { const r = w.post({ do: 'open', t: x }); a.equal(r.ok, false); a.equal(r.code, 'token'); a.equal(Object.keys(r).length, 2); }
  for (const x of ['', '{', '[]', 'null', '"x"', JSON.stringify({ do: 'open', t, pad: 'x'.repeat(400) }), JSON.stringify({ do: 'toString', t }), JSON.stringify({ t })]) a.equal(w.post(x).code, 'bad');
  const mine = w.post({ do: 'open', t }), text = JSON.stringify(mine); a.equal(mine.file, id(1)); a(!/@/.test(text)); w.players().slice(1).forEach(p => { a(!text.includes(p.ApplicantID)); a(!text.includes(p.Token)); });
  a.deepEqual(Object.keys(mine).sort(), ['calls', 'cards', 'every', 'file', 'game', 'left', 'max', 'now', 'of', 'ok', 'openAll', 'phase', 'score', 'shape', 'start']);
  a(w.players()[0].JoinedAt instanceof Date); a.equal(w.players()[1].JoinedAt, '');
  const first = +w.players()[0].JoinedAt; w.tick(60000); w.post({ do: 'open', t }); a.equal(+w.players()[0].JoinedAt, first);
});

ok('claims: false ones are refused, logged and cost 3 seconds; marks the page sends mean nothing', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(), t = w.token(1), my = w.post({ do: 'open', t }).cards;
  a.equal(w.post({ do: 'claim', t, card: 1 }).code, 'soon');
  w.go(at + 1000);
  for (const x of [{ card: 0 }, { card: 4 }, { card: -1 }, { card: '1' }, { card: 1.5 }, {}, { card: null }, { card: 'constructor' }, { card: [1] }]) a.equal(w.post({ do: 'claim', t, ...x }).code, 'bad');
  let r = w.post({ do: 'claim', t, card: 1, marks: my[0], calls: my[0], shape: 'NONE' }); a.equal(r.code, 'false'); a.equal(r.wait, 3000);
  w.tick(1000); r = w.post({ do: 'claim', t, card: 1 }); a.equal(r.code, 'locked'); a.equal(r.wait, 2000);
  w.tick(2001); a.equal(w.post({ do: 'claim', t, card: 1 }).code, 'false');
  const c = w.read('Claims'); a.equal(c.length, 2); a.deepEqual([c[0].Line, c[0].Valid, c[0].CardNo, c[1].Line], ['KEY', false, 1, 'KEY']); a.equal(w.read('Codes').length, 0);
  let n = 0; for (let i = 0; i < 40; i++) { w.tick(3001); if (w.post({ do: 'claim', t, card: 1 }).code === 'limit') n++; } a(n > 0, 'rate limited');
  w.B.props.room.GAME_L = JSON.stringify({ ...JSON.parse(w.B.props.room.GAME_L), order: Array(TURNS).fill('W') }); w.set('REHEARSAL', 'OFF');   // (set drops the cached game) a night where nobody can ever finish anything
  for (let i = 0; i < 400; i++) { w.tick(3001); w.post({ do: 'claim', t, card: 1 }); } a(w.read('Claims').length <= 41);   // can't fill the Sheet
});

ok('the page and the server agree on what counts: the same shapes, and the same squares after every turn', () => {
  const fs = require('fs'), path = require('path'), src = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8'), w = world(3), f = w.app.ctx; w.app.begin();
  const page = new Function(src('docs/room-call/rules.js').replace(/^export /gm, '') + '; return { SHAPES, holds, roomsOf, FREE }')(), theirs = new Function('return ' + /const PATTERNS = (\{[\s\S]*?\n\});/.exec(src('room-call-api/Code.gs'))[1])();
  a.deepEqual(Object.fromEntries(Object.entries(page.SHAPES).map(([k, v]) => [k, v.cells])), theirs); a.equal(page.FREE, 12);
  for (const shape in theirs) for (let g = 0; g < 4; g++) { const night = f.night_(TURNS, shape), c = Array.from({ length: 25 }, (_, i) => i === 12 ? 0 : i % 5 * 15 + 1 + (Math.floor(i / 5) * 3 + g) % 15); for (let n = 0; n <= night.length; n += 1 + n % 3) a.deepEqual(page.holds(c, night.slice(0, n)).on, [...f.holds_(c, night.slice(0, n))]); }
});

ok('one room short is not a key: every room has to be out at the moment of the claim', () => {
  const w = world(12); w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(), who = [1, 2, 3, 4, 5, 6].map(w.token), all = who.map(t => w.post({ do: 'open', t }).cards), order = JSON.parse(w.B.props.room.GAME_L).order;
  let n = 0, x = -1; while (x < 0) { n++; x = all.findIndex(c => keyOf(c, order.slice(0, n))); } const t = who[x], win = keyOf(all[x], order.slice(0, n)), other = who[(x + 1) % 6], me = x + 1;
  w.go(at + (n - 1) * EVERY - 1); let r = w.post({ do: 'claim', t, ...win }); a.equal(r.code, 'false');
  w.go(at + (n - 1) * EVERY + 3000); r = w.post({ do: 'claim', t, ...win }); a.equal(r.ok, true); a.equal(r.won, true); a(/^[34679CDFGHJKMNPQRTVWXY]{8}$/.test(r.code));
  const row = w.read('Codes')[0]; a.deepEqual([row.Code, row.EarnedBy, row.Status, row.RedeemedBy], [r.code, mail(me), 'UNUSED', '']); a.equal(w.read('Claims').at(-1).Valid, true);
  // asking again, in any way, gives the same code and never a second one
  for (const y of [win, { card: 1 }]) a.equal(w.post({ do: 'claim', t, ...y }).code, r.code); a.equal(w.post({ do: 'open', t }).code, r.code); a.equal(w.read('Codes').length, 1);
  a.equal(w.post({ do: 'poll', t: other }).code, undefined); a.equal(w.post({ do: 'poll', t: other }).left, 19);
});

/** Somebody with one whole card, in a night we write ourselves: the key's ten rooms, then whatever comes after. */
const staged = after => { const w = world(6); w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(), t = w.token(1), c = w.post({ do: 'open', t }).cards[0], g = JSON.parse(w.B.props.room.GAME_L), plan = CELLS.KEY.map(i => c[i]).concat(after(c));
  g.order = plan.concat(Array(TURNS - plan.length).fill('W')); w.B.props.room.GAME_L = JSON.stringify(g); w.B.cache = {}; return { w, t, c, turn: (n, ms = 0) => w.go(at + (n - 1) * EVERY + ms), claim: () => w.post({ do: 'claim', t, card: 1 }) }; };

ok('a wiped row has to be called again, an open door counts, and a wipe never beats somebody already reaching for the button', () => {
  let s = staged(() => ['W', 'C0', 'W', 'W']); s.turn(12, 9000); a.equal(s.claim().won, true);                                                  // finished before the wipe, called in 9 seconds after it
  s = staged(() => ['W', 'C0', 'W', 'W']); s.turn(12, 11000); a.equal(s.claim().code, 'false');                                                // too long after
  s = staged(c => ['W', 'C0', c[1], c[2], 'W']); s.turn(15, 7000); a.equal(s.claim().code, 'false');                                             // two of its three rooms came back
  s = staged(c => ['W', 'C0', c[1], [c[2], c[3]], 'W']); s.turn(14); a.equal(s.claim().won, true);                                                // all three
  s = staged(c => ['W', 'C0', c[1], c[2], 'O3', 'W']); s.turn(14, 7999); a.equal(s.claim().code, 'false'); s.turn(15, 3001); a.equal(s.claim().won, true);   // the third one's door was left open
  s = staged(c => ['W', 'C0', c[1], c[2], 'O3', 'W', 'C0', 'W', 'W', 'W']); s.turn(19, 5000); a.equal(s.claim().code, 'false');                    // and that goes too when the row is wiped
  s = staged(() => ['W', 'C2', 'W', 'W', 'W']); s.turn(14); a.equal(s.claim().code, 'false');                                                      // the middle one is always free, the rooms beside it aren't
});

ok('another shape: the claim follows Settings, and changing it before the start draws up a new night', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(), t = w.token(1), cards = w.post({ do: 'open', t }).cards, plan = () => JSON.parse(w.B.props.room.GAME_L), first = JSON.stringify(plan().order);
  w.set('WINNER_COUNT', '3'); a.equal(w.post({ do: 'poll', t }).of, 3); a.equal(JSON.stringify(plan().order), first, 'the night only changes if it has to');
  w.set('PATTERN', 'cross'); a.equal(w.post({ do: 'poll', t }).shape, 'CROSS'); a.notEqual(JSON.stringify(plan().order), first); w.set('MAX_CALLS', '90'); a.equal(w.post({ do: 'poll', t }).max, 90); a.equal(plan().order.length, 90);
  const g = plan(); g.order = CELLS.CROSS.map(i => cards[0][i]).concat(Array(82).fill('W')); w.B.props.room.GAME_L = JSON.stringify(g); w.B.cache = {};
  w.go(at + 6 * EVERY); a.equal(w.post({ do: 'claim', t, card: 1 }).code, 'false'); w.go(at + 7 * EVERY); w.set('PATTERN', 'KEY'); a.equal(w.post({ do: 'claim', t, card: 1 }).won, true); a.equal(w.read('Claims').at(-1).Line, 'CROSS');
});

ok('the game that was drawn up before this version (75 numbers, no shape) is replaced, not played', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(); w.B.props.room.GAME_L = JSON.stringify({ order: Array.from({ length: 75 }, (_, i) => i + 1), start: at, every: 8, max: 75, winners: 20, id: 'Lold' }); w.B.cache = {};
  const r = w.post({ do: 'open', t: w.token(1) }); a.deepEqual([r.phase, r.max, r.shape, r.start], ['soon', TURNS, 'KEY', at]); a.equal(JSON.parse(w.B.props.room.GAME_L).order.length, TURNS);
});

ok('a full game with 200 players: exactly WINNER_COUNT codes, all different, one each, and late joiners can win', () => {
  const N = 200, w = world(N, { by: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i + 100, id(1 + i % 40)])) }); w.run('make_tokens'); w.run('deal_cards');
  const count = [1, 2, 3].map(c => w.players().filter(p => p.Cards === c).length); a.equal(count.reduce((x, y) => x + y), N); a(count.every(c => c > 40));
  const at = w.scheduled(), who = w.players().map((p, i) => ({ t: p.Token, i, late: i % 9 === 0 ? 8 : 0 })); let won = 0, missed = 0, over = 0;
  for (let k = 0; k < TURNS && !over; k++) {
    w.go(at + k * EVERY + 500);
    const line = who.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    for (const x of line) {
      if (k < x.late) continue;
      if (!x.cards) { const r = w.post({ do: 'open', t: x.t }); a.equal(r.calls.length, k + 1); x.cards = r.cards; }   // a late one sees every number so far
      if (x.done) continue; w.tick(5);
      const r = w.post({ do: 'poll', t: x.t }); a.equal(r.ok, true); if (r.phase === 'over') { over++; continue; }
      const l = keyOf(x.cards, r.calls); if (!l) continue;
      const c = w.post({ do: 'claim', t: x.t, ...l }); if (c.ok) { won++; x.done = c.code; } else { a.equal(c.code, 'over'); missed++; }
    }
  }
  const codes = w.read('Codes'); a.equal(won, 20); a.equal(codes.length, 20); a.equal(new Set(codes.map(c => c.Code)).size, 20); a.equal(new Set(codes.map(c => c.EarnedBy)).size, 20); a(over > 0);
  who.filter(x => x.done).forEach(x => a.equal(codes.find(c => c.EarnedBy === mail(x.i + 1)).Code, x.done));
  w.B.cache = {}; w.tick(600000); const end = w.post({ do: 'open', t: who.find(x => !x.done).t }); a.equal(end.phase, 'over'); a.equal(end.left, 0); a(end.openAll > at); a(end.calls.length < TURNS);   // the calling stopped with the last key, and stays stopped
  const winner = who.find(x => x.done); a.equal(w.post({ do: 'open', t: winner.t }).code, winner.done); a.deepEqual(w.post({ do: 'open', t: winner.t }).cards, winner.cards);
});

ok('once the calling starts, Settings can\'t bend the game; a new GAME_START begins a new one', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(), t = w.token(1); w.post({ do: 'open', t }); w.go(at + 100000); const r = w.post({ do: 'poll', t });
  for (const [k, v] of [['CALL_INTERVAL', '60'], ['MAX_CALLS', '70'], ['PATTERN', 'FRAME'], ['WINNER_COUNT', '1'], ['GAME_START', 'soon'], ['GAME_START', ''], ['GAME_START', mnl(at - 600000)]]) { w.set(k, v); const x = w.post({ do: 'poll', t }); a.deepEqual([x.calls, x.every, x.max, x.of, x.game, x.shape], [r.calls, 8, TURNS, 20, r.game, 'KEY'], k); }
  w.set('GAME_START', mnl(at + 7200000)); const n = w.post({ do: 'poll', t }); a.equal(n.phase, 'soon'); a.notEqual(n.game, r.game); a.equal(n.every, 60); w.go(at + 7200000 + 60000 * 5); a.notDeepEqual(w.post({ do: 'poll', t }).calls.slice(0, 6), r.calls);
});

ok('a claim sent in the last turn still counts if it lands a moment late, and not after that', () => {
  const w = world(12); w.run('make_tokens'); w.run('deal_cards'); const end = w.scheduled() + TURNS * EVERY, all = w.players().map(p => [p.Token, w.post({ do: 'open', t: p.Token }).cards]); w.go(end - 1); const calls = w.post({ do: 'poll', t: all[0][0] }).calls, [t, cards] = all.find(x => keyOf(x[1], calls)), l = keyOf(cards, calls);
  w.go(end + 6000); a.equal(w.post({ do: 'claim', t, ...l }).code, 'over'); w.go(end + 2000); a.equal(w.post({ do: 'claim', t, ...l }).won, true);
});

ok('somebody no longer accepted: their link stops, their row stays', () => {
  const w = world(6); w.run('make_tokens'); w.run('deal_cards'); w.scheduled(); const t = w.token(3); a.equal(w.post({ do: 'open', t }).ok, true);
  w.B.tab('PORTAL', 'Applicants').rows[3][4] = 'WITHDRAWN'; w.run('make_tokens'); a.equal(w.post({ do: 'open', t }).code, 'token'); a.equal(w.players().length, 6);
  w.B.tab('PORTAL', 'Applicants').rows[3][4] = 'CONFIRMED'; w.run('make_tokens'); const r = w.post({ do: 'open', t }); a.equal(r.ok, true); a.equal(r.cards.length, w.players()[2].Cards); a(r.cards.length > 0);
});

ok('rehearsal: fast, core team only, never touches a real row, and Reset clears only its own', () => {
  const w = world(12); w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(), real = () => ['Players', 'Cards', 'Claims', 'Codes', 'Flags'].map(n => w.read(n)); let before = JSON.stringify(real());
  w.set('REHEARSAL', 'ON'); w.run('make_tokens'); w.run('deal_cards'); a.equal(JSON.stringify(real()), before);
  const p = w.players(' (rehearsal)'); a.equal(p.length, 9); a(p.every(x => /^core/.test(x.Email) && x.Token[0] === 'r')); a.deepEqual([3, 2, 1].map(n => p.filter(x => x.Cards === n).length), [3, 3, 3]);
  const s = Object.fromEntries(w.read('Settings').map(x => [x.Setting, x.Value])); a(s.REHEARSAL_START && s.REHEARSAL_OPEN_ALL_AT);
  let r = w.post({ do: 'open', t: p[0].Token }); a.equal(r.rehearsal, true); a.equal(r.every, 5); a.equal(r.of, 3); const start = r.start; a(start - w.B.now() >= 180000 && start - w.B.now() <= 240000);
  a.equal(w.post({ do: 'open', t: w.token(1) }).start, at); a.equal(w.post({ do: 'open', t: w.token(1) }).rehearsal, undefined); before = JSON.stringify(real());   // the real game is still where it was
  a.equal(r.max, 240); w.go(start + 5000 * 239); for (const x of p) { const c = w.post({ do: 'open', t: x.Token }), l = c.cards && keyOf(c.cards, c.calls); if (l) w.post({ do: 'claim', t: x.Token, ...l }); }
  a.equal(w.read('Codes (rehearsal)').length, 3); a.equal(JSON.stringify(real()), before);
  w.set('REHEARSAL', 'OFF'); a.equal(w.post({ do: 'open', t: p[0].Token }).code, 'token'); w.set('REHEARSAL', 'ON'); a.equal(w.post({ do: 'open', t: p[0].Token }).ok, true);
  w.env.yes = false; w.run('reset_rehearsal'); a.equal(w.players(' (rehearsal)').length, 9); w.env.yes = true; w.run('reset_rehearsal');
  for (const n of ['Players', 'Cards', 'Claims', 'Codes', 'Flags']) a.equal(w.read(n + ' (rehearsal)').length, 0); a.equal(JSON.stringify(real()), before); a.equal(w.post({ do: 'open', t: p[0].Token }).code, 'token'); a.equal(w.B.props.room.GAME_R, undefined); a(w.B.props.room.GAME_L);
});

ok('invites: one each, nobody twice, a failure is tried again, and nothing goes out without a yes', () => quiet(() => {
  const w = world(8); w.run('make_tokens'); w.run('send_invites'); a.equal(w.B.mails.length, 0); w.run('deal_cards'); w.run('send_invites'); a.equal(w.B.mails.length, 0); a(/GAME_START/.test(w.said.at(-1)));
  w.scheduled(); const own = w.env.email; for (const e of ['owner@gmail.com', '']) { w.env.email = e; w.run('send_invites'); a.equal(w.B.mails.length, 0); a(/isn't a school account/.test(w.said.at(-1))); } w.env.email = own;   // Google picked another signed-in account
  w.env.yes = false; w.run('send_invites'); a(w.said.at(-1).includes('from ' + own + '.')); a.equal(w.B.mails.length, 0); w.env.yes = true;
  const real = w.B.do.bind(w.B); w.B.do = (p, op, x) => { if (op === 'mail' && x[0].to === mail(4)) throw new Error('bounced'); return real(p, op, x); }; w.run('send_invites'); a.equal(w.B.mails.length, 7); a(w.said.at(-1).includes(id(4))); a.equal(w.players()[3].InviteSentAt, '');
  w.B.do = real; w.run('send_invites'); a.equal(w.B.mails.length, 8); w.run('send_invites'); a.equal(w.B.mails.length, 8);
  for (const p of w.players()) { const m = w.B.mails.filter(x => x.to === p.Email); a.equal(m.length, 1); a(m[0].html.includes('?t=' + p.Token)); a(m[0].text.includes('?t=' + p.Token)); a(p.InviteSentAt instanceof Date); w.players().filter(q => q !== p && q.Token !== p.Token).forEach(q => a(!m[0].html.includes(q.Token))); }
  const m = w.B.mails[0]; a.equal(m.subject, 'Room Call: your phone rings Friday at 8:00 PM'); a.equal(m.replyTo, 'contact@example.edu'); a(/Friday, January 15 at 8:00 PM/.test(m.text));
  w.B.mails.length = 0; w.env.email = 'keene@example.com'; w.run('send_test_invite'); a.equal(w.B.mails.length, 1); a.equal(w.B.mails[0].to, 'keene@example.com'); a(w.B.mails[0].html.includes('?practice=1')); a(/^\[TEST\]/.test(w.B.mails[0].subject));
  w.env.email = own; w.set('REHEARSAL', 'ON'); w.run('make_tokens'); w.run('deal_cards'); w.B.mails.length = 0; w.run('send_invites'); a.equal(w.B.mails.length, 9); a(w.B.mails.every(x => /^core/.test(x.to)));   // a rehearsal can't reach an applicant
}));

ok('the invite follows EMAIL_DARK_MODE.md', () => {
  const w = world(3), v = w.app.ctx.invite_({ Token: 'k' + 'a'.repeat(27), ApplicantID: 'APP-0001' }, '<b>Bea</b>', { start: T0, every: 8, max: 340, winners: 80, shape: 'KEY' }), h = v.html; a(/About 45 minutes/.test(h) && /shape of a key/.test(h) && /shape of a key/.test(v.text) && /first 80 people/.test(v.text) && !/five in a row|full line/i.test(h + v.text));
  a.deepEqual([...new Set(h.match(/background-color:[^;}"]+/g))].sort(), ['background-color:#a32620', 'background-color:#b83029 !important']); a(!/bgcolor/i.test(h)); a(/light only/.test(h)); a(h.trim().endsWith('</html>') && /gmail-fix[^]*<\/div>\s*<\/body>/.test(h));
  for (const c of new Set([...h.matchAll(/class="[^"]*\b(t-[a-z]+)/g)].map(x => x[1]))) { a(h.includes('[data-ogsc] .' + c + ' {'), c); a(new RegExp('prefers-color-scheme: dark\\) \\{[^@]*\\.' + c + ' \\{').test(h), c); }
  a(!h.includes('<b>Bea')); a(!v.text.includes('!')); a(!/officer/i.test(h + v.text)); a(Buffer.byteLength(h) < 100000);   // Gmail cuts emails off at 102 KB
});

ok('settings: bad values fall back and are reported; dates are Manila time', () => {
  const w = world(3), f = w.app.ctx; a.equal(f.when_('2027-01-15 20:00'), T0 + 3600000); a.equal(f.when_('2027-01-15 8:00 PM'), T0 + 3600000); a.equal(f.when_('2027-02-31 20:00'), 0); a.equal(f.when_('tomorrow'), 0); a.equal(f.when_('2027-01-15'), 0); a.equal(f.when_('2027-01-15 24:10'), 0);
  a.deepEqual(['60', '90m', '2h', '1d', '0', '1.5h', 'x', ''].map(f.duration_), [3600000, 5400000, 7200000, 86400000, 0, 5400000, null, null]);
  w.set('CALL_INTERVAL', '1'); w.set('WINNER_COUNT', 'lots'); w.set('CHEAT_DELAY', 'a while'); w.set('GAME_START', 'friday'); w.set('MAX_CALLS', '75.5'); w.set('PATTERN', 'constructor'); w.app.begin(); const s = f.settings_(); a.deepEqual([s.CALL_INTERVAL, s.WINNER_COUNT, s.CHEAT_DELAY, s.GAME_START, s.MAX_CALLS, s.PATTERN], [8, 20, 3600000, 0, TURNS, 'KEY']); a.deepEqual([...s.bad].sort(), ['CALL_INTERVAL', 'CHEAT_DELAY', 'GAME_START', 'MAX_CALLS', 'PATTERN', 'WINNER_COUNT']);
  w.run('make_tokens'); w.run('check_setup'); a(/can't be read/.test(w.said.at(-1)) && /OPEN_ALL_AT is empty/.test(w.said.at(-1)) && /without cards/.test(w.said.at(-1)));
});

ok('chance is fair and the game still works when Google\'s cache is down', () => quiet(() => {
  const w = world(4), n = Array(22).fill(0); for (let i = 0; i < 22000; i++) n[w.app.ctx.pick_(22)]++; a(n.every(x => x > 800 && x < 1200));
  w.run('make_tokens'); w.run('deal_cards'); const at = w.scheduled(), real = w.B.do.bind(w.B); w.B.do = (p, op, x) => { if (op === 'cachePut' && Object.keys(x[0]).some(k => /\.0$/.test(k))) throw new Error('cache down'); return real(p, op, x); };
  w.go(at + 3 * EVERY + 5000); const r = w.post({ do: 'open', t: w.token(1) }); a.equal(r.calls.length, 4);
}));

ok('setup_sheet can run again without changing anything', () => { const w = world(4); w.run('make_tokens'); w.run('deal_cards'); w.scheduled(); const was = JSON.stringify(w.B.books.ROOM); w.run('setup_sheet'); a.equal(JSON.stringify(w.B.books.ROOM), was);
  const t = w.B.tab('ROOM', 'Settings'); t.rows = t.rows.filter(r => r[0] !== 'PATTERN'); const before = t.rows.length; w.run('setup_sheet'); a.equal(t.rows.length, before + 1); a.equal(t.rows.at(-1)[1], 'KEY'); });   // an older Sheet gets the new setting
console.log(checks + ' checks passed');
