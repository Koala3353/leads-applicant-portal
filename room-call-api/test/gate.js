/** node gate.js: the front desk (?page=rooms) and Home's Room Call card, run from the portal's own .gs files. */
const assert = require('assert'), { world, mail, id, mnl } = require('./setup'), { portal, FILES } = require('./portal'), { pool } = require('./threads'), { keyOf, EVERY, TURNS } = require('./mock');
const HOUR = 3600000, DAY = 24 * HOUR;
let n = 0; const check = async (name, fn) => { try { await fn(); n++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n' + (e && e.stack || e)); process.exitCode = 1; } };
/** A world with the game set for 8 PM, everybody in 24 hours later, and `codes` already won by players 1, 2, 3… */
function desk(codes = 3, o = {}) {
  const w = world(o.n || 30, o); w.run('make_tokens'); w.run('deal_cards'); const start = w.scheduled(), open = start + DAY;
  const list = Array.from({ length: codes }, (_, i) => 'CDFG' + String(i + 1).padStart(4, 'H').replace(/[0-258]/g, d => 'JKMNPQ'[d % 6]) );
  const uniq = list.map((c, i) => 'KEY' + 'CDFGHJKMNP'[Math.floor(i / 10)] + 'CDFGHJKMNP'[i % 10] + 'RTV');
  const tab = w.B.tab('ROOM', 'Codes'); uniq.forEach((c, i) => tab.rows.push([c, mail(i + 1), '', '', '', 'UNUSED']));
  const p = portal(w.B, o.portal); w.go(start + HOUR); w.B.cache = {};
  return Object.assign(w, p, { codes: uniq, start, open, row: c => w.read('Codes').find(r => r.Code === c), fresh: () => { w.B.cache = {}; } });
}

(async () => {
  await check('who can stand at the desk: not guests, not people without a file, not anybody who wasn\'t accepted', () => {
    const w = desk(); const state = e => w.as(e, 'rooms_get').state;
    assert.equal(state(''), 'guest'); assert.equal(state('nobody@student.example.edu'), 'nofile'); assert.equal(state(mail(1)), 'code');
    assert.deepEqual([w.as('stranger@gmail.com', 'rooms_get'), w.as('', 'rooms_get'), w.as(mail(3), 'rooms_get')].map(v => [v.state, v.email]), [['nofile', 'stranger@gmail.com'], ['guest', ''], ['code', mail(3)]]);   // the page names the account it was opened with
    assert.equal(w.as('stranger@gmail.com', 'rooms_redeem', w.codes[0]).state, 'nofile'); assert.equal(w.row(w.codes[0]).Status, 'UNUSED');   // the wrong account can't use a key up
    for (const e of ['no1@x.edu', 'no2@x.edu', 'no3@x.edu', 'no4@x.edu']) { const v = w.as(e, 'rooms_get'); assert.deepEqual([v.state, v.board, v.until], ['noteligible', undefined, undefined]); assert.equal(w.as(e, 'rooms_redeem', w.codes[0]).state, 'noteligible'); }
    assert.equal(w.row(w.codes[0]).Status, 'UNUSED'); assert.equal(w.read('Flags').length, 0);
    w.go(w.open + DAY); w.fresh(); assert.equal(state('no1@x.edu'), 'noteligible'); assert.equal(state(mail(9)), 'in');
    const early = desk(3, { portal: { settings: [['ResultsReleased', '']] } }); early.B.tab('PORTAL', 'Settings').rows = early.B.tab('PORTAL', 'Settings').rows.filter(r => !(r[0] === 'ResultsReleased' && r[1] === true)); early.fresh();
    assert.equal(early.as(mail(1), 'rooms_get').state, 'noteligible'); assert.equal(early.as('no1@x.edu', 'rooms_get').state, 'noteligible');   // the same answer, so it gives no decision away
    const none = desk(3, { portal: { props: { ROOM_CALL_SHEET_ID: '' } } }); assert.equal(none.as(mail(1), 'rooms_get').state, 'closed'); assert.equal(none.as(mail(1), 'rooms_redeem', none.codes[0]).state, 'closed');
  });

  await check('a code won in the real game opens the desk, once, and that person stays in', () => {
    const w = desk(0); w.go(w.start - 60000); const t = w.token(4), first = w.post({ do: 'open', t }); let s, card; w.go(w.start + 1000);
    for (let k = 0; k < TURNS && !card; k++) { s = w.post({ do: 'poll', t }); const hit = keyOf(first.cards, s.calls); if (hit) card = hit.card; else w.tick(EVERY); }
    const won = w.post({ do: 'claim', t, card }); assert.ok(won.won && won.code, JSON.stringify(won)); w.fresh();
    assert.equal(w.as(mail(4), 'rooms_get').state, 'code');
    const v = w.as(mail(4), 'rooms_redeem', ' ' + won.code.slice(0, 4).toLowerCase() + '-' + won.code.slice(4).toLowerCase() + ' ');
    assert.deepEqual([v.state, v.how, /room board opens here/.test(v.board)], ['in', 'code', true]);
    const r = w.row(won.code); assert.deepEqual([r.EarnedBy, r.RedeemedBy, r.Status, Math.abs(r.RedeemedAt - w.B.now()) < 1000], [mail(4), mail(4), 'USED', true]);
    assert.deepEqual([w.as(mail(4), 'rooms_get').state, w.as(mail(4), 'rooms_redeem', 'WHATEVER').state], ['in', 'in']);
    w.fresh(); w.tick(HOUR); const later = w.as(mail(4), 'rooms_get'); assert.deepEqual([later.state, later.how], ['in', 'code']);   // from the Sheet, with nothing cached
    assert.equal(w.read('Flags').length, 0); assert.ok(!JSON.stringify(v).includes('@'));
  });

  await check('a used code: flagged, told the later time, and no other code gets them in', () => {
    const w = desk(); w.as(mail(1), 'rooms_redeem', w.codes[0]); const v = w.as(mail(8), 'rooms_redeem', w.codes[0]);
    assert.deepEqual([v.state, v.until, v.board, v.said], ['cheat', w.open + HOUR, undefined, undefined]);
    const f = w.read('Flags'); assert.equal(f.length, 1); assert.deepEqual([f[0].Email, f[0].Code, Math.abs(f[0].At - w.B.now()) < 1000], [mail(8), w.codes[0], true]);
    assert.equal(w.as(mail(8), 'rooms_redeem', w.codes[1]).state, 'cheat'); assert.equal(w.row(w.codes[1]).Status, 'UNUSED');
    w.fresh(); assert.equal(w.as(mail(8), 'rooms_redeem', w.codes[1]).state, 'cheat'); assert.equal(w.row(w.codes[1]).Status, 'UNUSED'); assert.equal(w.read('Flags').length, 1);
    assert.equal(w.row(w.codes[0]).RedeemedBy, mail(1)); assert.ok(!JSON.stringify(v).includes(mail(1)));
    w.go(w.open + 1000); assert.equal(w.as(mail(8), 'rooms_get').state, 'cheat'); assert.equal(w.as(mail(9), 'rooms_get').how, 'open');
    w.go(w.open + HOUR - 1000); w.fresh(); assert.equal(w.as(mail(8), 'rooms_get').state, 'cheat');
    w.go(w.open + HOUR + 1000); const l = w.as(mail(8), 'rooms_get'); assert.deepEqual([l.state, l.how], ['in', 'late']);
  });

  await check('the core team can let somebody off by deleting their Flags row', () => {
    const w = desk(); w.as(mail(1), 'rooms_redeem', w.codes[0]); w.as(mail(8), 'rooms_redeem', w.codes[0]); w.B.tab('ROOM', 'Flags').rows.length = 1; w.tick(181000);
    assert.equal(w.as(mail(8), 'rooms_get').state, 'code'); assert.equal(w.as(mail(8), 'rooms_redeem', w.codes[1]).state, 'in');
  });

  await check('a wrong code says so and nothing else; eight in ten minutes, then even a right one has to wait', () => {
    const w = desk(); const near = w.codes[0].slice(0, 7) + (w.codes[0][7] === 'V' ? 'W' : 'V') === w.codes[0] ? 'KEYCCRTW' : w.codes[0].slice(0, 7) + 'W';
    for (const c of ['', 'ABC', near, '=1+1', { a: 1 }, null, 'X'.repeat(5000), 12345678]) { const v = w.as(mail(5), 'rooms_redeem', c); assert.deepEqual([v.state, v.said], ['code', 'unknown'], String(c).slice(0, 20)); }
    assert.equal(w.as(mail(5), 'rooms_redeem', 'KEYCCRTW').said, 'slow'); assert.equal(w.as(mail(5), 'rooms_redeem', w.codes[0]).said, 'slow'); assert.equal(w.row(w.codes[0]).Status, 'UNUSED');
    assert.equal(w.as(mail(6), 'rooms_redeem', w.codes[1]).state, 'in');   // only that person has to wait
    w.tick(601000); assert.equal(w.as(mail(5), 'rooms_redeem', w.codes[0]).state, 'in'); assert.equal(w.read('Flags').length, 0);
  });

  await check('the times: a countdown before, everybody at OPEN_ALL_AT, and "not set yet" when it\'s blank', () => {
    const w = desk(); assert.equal(w.as(mail(3), 'rooms_get').until, w.open); w.go(w.open - 1); assert.equal(w.as(mail(3), 'rooms_get').state, 'code'); w.go(w.open); const v = w.as(mail(3), 'rooms_get'); assert.deepEqual([v.state, v.how], ['in', 'open']);
    w.set('OPEN_ALL_AT', ''); w.fresh(); assert.deepEqual([w.as(mail(3), 'rooms_get').state, w.as(mail(3), 'rooms_get').until], ['code', 0]); assert.equal(w.as(mail(1), 'rooms_redeem', w.codes[0]).state, 'in');
    w.as(mail(2), 'rooms_redeem', w.codes[0]); assert.deepEqual([w.as(mail(2), 'rooms_get').state, w.as(mail(2), 'rooms_get').until], ['cheat', 0]);
    w.set('OPEN_ALL_AT', mnl(w.B.now() + DAY)); w.set('CHEAT_DELAY', '2h'); w.fresh(); assert.equal(w.as(mail(2), 'rooms_get').until - w.as(mail(3), 'rooms_get').until, 2 * HOUR);
  });

  await check('the shared copy never holds an unused code, and the page never holds anybody else', () => {
    const w = desk(); w.as(mail(1), 'rooms_redeem', w.codes[0]); w.tick(31000); w.as(mail(9), 'rooms_get'); const cache = JSON.stringify(w.B.cache); w.codes.forEach(c => assert.ok(!cache.includes(c)));
    for (const v of [w.as(mail(9), 'rooms_get'), w.as(mail(9), 'home_getContext')]) { const s = JSON.stringify(v).split(mail(9)).join(''); assert.ok(!/player\d+@|KEY[A-Z]{5}/.test(s), s.slice(0, 400)); }
  });

  await check('rooms_access_ (what the board\'s own functions call) says no until the desk lets them in', () => {
    const w = desk(); assert.equal(w.as(mail(7), 'rooms_access_'), null); assert.equal(w.as('', 'rooms_access_'), null); assert.equal(w.as('no1@x.edu', 'rooms_access_'), null);
    w.as(mail(7), 'rooms_redeem', w.codes[2]); const c = w.as(mail(7), 'rooms_access_'); assert.deepEqual([c.email, c.applicantId, c.how, c.rehearsal, c.preview, c.at], [mail(7), id(7), 'code', false, false, new Date(Math.floor(w.B.now())).toISOString()]);
    w.tick(HOUR); w.fresh(); assert.equal(w.as(mail(7), 'rooms_access_').at, c.at); w.go(w.open + 5000); assert.equal(w.as(mail(9), 'rooms_access_').how, 'open');
  });

  await check('if the board breaks, the person is still in; if the Sheet can\'t be read, the last copy is used', () => {
    const w = desk(); w.as(mail(1), 'rooms_redeem', w.codes[0]); const real = w.app.ctx.rooms_board_; w.app.ctx.rooms_board_ = () => { throw new Error('boom'); }; const v = w.as(mail(1), 'rooms_get'); assert.deepEqual([v.state, v.board], ['in', '']); assert.ok(w.log().some(r => r.Event === 'rooms_board' && /boom/.test(r.Details)));
    w.app.ctx.rooms_board_ = ctx => ({ getContent: () => 'hello ' + ctx.applicantId }); assert.equal(w.as(mail(1), 'rooms_get').board, 'hello ' + id(1)); w.app.ctx.rooms_board_ = real;
    w.tick(31000); w.as(mail(2), 'rooms_get'); const book = w.B.books.ROOM; delete w.B.books.ROOM; w.tick(HOUR); assert.equal(w.as(mail(2), 'rooms_get').state, 'code'); assert.equal(w.as(mail(1), 'rooms_get').state, 'in');
    w.fresh(); assert.throws(() => w.as(mail(2), 'rooms_get'), /Try again/); assert.equal(w.as(mail(2), 'home_getContext').roomCall, null); w.B.books.ROOM = book; assert.equal(w.as(mail(2), 'rooms_get').state, 'code');
  });

  await check('a rehearsal with a faked cheat, seen by the core team only, that never touches the real tabs', () => {
    const w = desk(), core = i => 'core' + i + '@student.example.edu'; w.set('REHEARSAL', 'ON'); w.set('REHEARSAL_OPEN_ALL_AT', mnl(w.B.now() + 600000)); w.B.tab('ROOM', 'Codes (rehearsal)').rows.push(['KEYTRYNW', core(1), '', '', '', 'UNUSED']); w.fresh(); const real = JSON.stringify([w.read('Codes'), w.read('Flags')]);
    const v = w.as(core(1), 'rooms_get'); assert.deepEqual([v.state, v.rehearsal, v.admin], ['code', true, true]); assert.equal(w.as(core(1), 'rooms_redeem', w.codes[0]).said, 'unknown');
    assert.deepEqual([w.as(core(1), 'rooms_redeem', 'KEYTRYNW').state, w.as(core(1), 'rooms_access_').rehearsal], ['in', true]); const c = w.as(core(2), 'rooms_redeem', 'keytrynw'); assert.deepEqual([c.state, c.until - v.until], ['cheat', 120000]);
    assert.equal(JSON.stringify([w.read('Codes'), w.read('Flags')]), real); const p = w.as(mail(2), 'rooms_get'); assert.deepEqual([p.state, p.rehearsal, p.until], ['code', false, w.open]); assert.equal(w.as(mail(2), 'rooms_redeem', 'KEYTRYNW').said, 'unknown');
    w.set('REHEARSAL', 'OFF'); w.fresh(); assert.equal(w.as(core(1), 'rooms_get').state, 'code'); assert.equal(w.as(core(1), 'rooms_redeem', w.codes[2]).said, 'real'); assert.equal(w.row(w.codes[2]).Status, 'UNUSED');
    const look = w.as(core(1), 'rooms_get', true); assert.deepEqual([look.state, look.preview, /board opens here/.test(look.board)], ['in', true, true]); assert.equal(w.as(mail(2), 'rooms_get', true).state, 'code'); assert.equal(w.as(core(1), 'rooms_access_'), null);
  });

  await check('Home\'s card: the right link for the right person, a practice link in a preview, and nothing for anybody else', () => {
    const w = desk(); const card = (e, ...a) => w.as(e, ...(a.length ? a : ['home_getContext'])).roomCall, c = card(mail(4));
    assert.deepEqual(c, { link: 'https://koala3353.github.io/leads-applicant-portal/room-call/?t=' + w.token(4), start: w.start, ends: w.start + TURNS * EVERY, openAt: w.open, mine: null, sample: false });
    assert.deepEqual(['', 'nobody@student.example.edu', 'no1@x.edu', 'no2@x.edu', 'core1@student.example.edu'].map(e => card(e)), [null, null, null, null, null]);
    const v = card('core1@student.example.edu', 'home_viewAs', id(4)); assert.equal(v.sample, true); assert.ok(v.link.endsWith('?practice=1')); assert.equal(card('core1@student.example.edu', 'home_viewAs', 'APP-9001'), null);
    w.set('PAUSED', '12'); w.fresh(); assert.equal(card(mail(4)).ends, w.start + TURNS * EVERY + 12 * 60000);   // a pause pushes the end back, so the card doesn't hide the link of a game that's still going
    w.set('PAUSED', 'soon'); w.fresh(); assert.equal(card(mail(4)).ends, w.start + TURNS * EVERY);
    w.B.tab('PORTAL', 'Settings').rows.find(r => r[0] === 'ResultsReleased')[1] = false; w.fresh(); assert.equal(card(mail(4)), null);
  });

  await check('Home says which room is theirs once the room board can tell it, and carries on without it', () => {
    const w = desk(), ask = []; const mine = () => { w.fresh(); return w.as(mail(4), 'home_getContext').roomCall.mine; }, C = w.app.ctx;
    C.roomsboard_mine_ = x => { ask.push(x); return { room: 'Room 204', bed: 'bed B' }; }; assert.deepEqual([mine(), ask], [{ room: 'Room 204', bed: 'bed B' }, [id(4)]]);
    C.roomsboard_mine_ = () => ({ room: 12 }); assert.deepEqual(mine(), { room: '12', bed: '' }); C.roomsboard_mine_ = () => null; assert.equal(mine(), null); C.roomsboard_mine_ = () => ({ bed: 'B' }); assert.equal(mine(), null);
    C.roomsboard_mine_ = () => { throw new Error('their tab is gone'); }; assert.equal(mine(), null); assert.ok(w.log().some(r => /rooms_mine/.test(r.join ? r.join(' ') : JSON.stringify(r))));
    ask.length = 0; C.roomsboard_mine_ = x => { ask.push(x); return { room: 'Room 204' }; }; w.go(w.start - HOUR); assert.equal(mine(), null); assert.equal(ask.length, 0);   // nobody has a room before the game, so it isn't asked
    delete C.roomsboard_mine_;
  });

  await check('both pages print without an error, and the link ?page=rooms opens the desk', () => {
    const w = desk(); assert.ok(w.page(mail(4), { page: 'room' }).includes('FRONT_DESK.EXE'));   // the old step 05 link
    const h = w.page(mail(4), { page: 'rooms' }); assert.ok(h.includes('FRONT_DESK.EXE') && h.includes('"fn":"rooms_get"') && !/<\?/.test(h)); assert.ok(w.page(mail(4), {}).includes('window.__BOOT')); assert.ok(!h.includes('</script>";'));
  });

  await check('100 people hand over 20 codes at the same moment: 20 get in, 80 are flagged, nobody is both', async () => {
    const w = desk(20, { n: 100, scale: 4 }), P = await pool(FILES, w.B, { project: 'portal', active: 'PORTAL' }); let again = 0; const nap = ms => new Promise(r => setTimeout(r, ms * (.7 + Math.random() * .6) / 4));
    const hand = async (i, fn, ...args) => { let tries = 0, line = 0; for (;;) { const v = await P.run(fn, args, mail(i)); if (v.v && v.v.said === 'busy') { if (++line % 6 === 0) again++; tries = 0; await nap(3000); continue; } if (v.v) return v.v; if (v.e && !/too many|try again|lock/i.test(v.e)) throw new Error(v.e); if (tries % 24 === 23) again++; await nap([900, 2200, 4800, 3000][tries++ % 4]); if (tries > 60) throw new Error('never got through: ' + (v.e || 'full')); } };
    const t0 = Date.now(), got = await Promise.all(Array.from({ length: 100 }, (_, i) => hand(i + 1, 'rooms_redeem', w.codes[i % 20]))), took = (Date.now() - t0) * 4 / 1000;
    const rows = w.read('Codes'), flags = w.read('Flags'), by = rows.map(r => r.RedeemedBy), inside = got.map((v, i) => v.state === 'in' ? mail(i + 1) : '').filter(Boolean);
    assert.deepEqual([rows.every(r => r.Status === 'USED'), new Set(by).size, inside.length, flags.length, new Set(flags.map(f => f.Email)).size], [true, 20, 20, 80, 80]); assert.deepEqual([...by].sort(), [...inside].sort()); assert.ok(flags.every(f => !by.includes(f.Email)));
    const most = P.most; const all = await Promise.all(Array.from({ length: 100 }, (_, i) => hand(i + 1, 'rooms_get'))); assert.deepEqual([all.filter(v => v.state === 'in').length, all.filter(v => v.state === 'cheat').length], [20, 80]);
    await P.stop(); console.log(`        everybody had an answer in ${took.toFixed(0)} s, ${most} of 30 at once, ${P.refused} turned away and retried, ${again} would have had to press the button again`);
  });

  console.log(process.exitCode ? 'something failed' : n + ' checks passed');
  process.exit();   // a check that failed halfway leaves its threads running
})();
