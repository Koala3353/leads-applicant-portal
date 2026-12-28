/**
 * Eyes on LEADS: room call. The live game's server (docs/room-call/ on GitHub Pages posts here).
 * A separate Apps Script project from the portal, attached to the "LEADS room call" Sheet. Runs as the owner, open to
 * anyone, no sign-in: a player is whoever holds their personal token, and all a token can read is its own player's state.
 *
 *   Code.gs     this file: open / poll / claim / stay
 *   Deal.gs     the Sheet's Room Call menu: tabs, tokens, cards, rehearsal
 *   Invite.gs   the invite email
 *
 * Script Properties (this repo is public: never paste an ID here): SHEET_ID (setup_sheet fills it in), PORTAL_SHEET_ID,
 * TRACKER_SHEET_ID. The game keeps its own there too: GAME_L and GAME_R (the secret plan of the night; see game_ and night_).
 *
 * Two games never mix: L = the real one, R = the rehearsal. The token's first letter says which, and each has its own
 * tabs ("Players" and "Players (rehearsal)"), so nothing done in a rehearsal can reach a real row.
 *
 * Load: 200 phones ask every 4 to 5 seconds and Google runs about 30 requests at a time, so a poll is one read of
 * CacheService and next to nothing else. Whoever finds a copy going stale refreshes it while everybody else keeps using the old one.
 *
 * When it goes wrong: the clock can stop. By hand (the menu's Pause the game), or by itself when nobody could reach the game
 * for a while (heard_), so an outage costs people time and never rooms.
 */
const TABS = {   // fixed headers: the portal's gate and the room board read these by name. New columns go at the END
  Players: ['Token', 'Email', 'ApplicantID', 'AddReqPoints', 'Referrals', 'Rank', 'Cards', 'JoinedAt', 'InviteSentAt'],
  Cards: ['Token', 'CardNo', 'Numbers'],
  Claims: ['Token', 'CardNo', 'Line', 'At', 'Valid'],
  Codes: ['Code', 'EarnedBy', 'EarnedAt', 'RedeemedBy', 'RedeemedAt', 'Status'],
  Flags: ['Email', 'Code', 'At']
};
const REHEARSAL_TAG = ' (rehearsal)';
const TOKEN = /^[kr][a-km-z2-9]{27}$/;                 // k… = a real player, r… = a rehearsal one. No l, 0 or 1
const TOKEN_ABC = 'abcdefghijkmnopqrstuvwxyz23456789';
const CODE_ABC = '34679CDFGHJKMNPQRTVWXY';            // no 0/O, 1/I/L, 2/Z, 5/S, 8/B; no A, E or U either, so a code never spells anything
const CODE_LEN = 8, PER_CARD = 25, FREE = 12, COLUMN = 20, BALLS = COLUMN * 5, ADDREQ_MOST = 23;   // 9 add req tasks: Easy 1, Medium 3, Hard 5
const TOP_SHOWN = 60;                                   // players see their "Top X%" only up to this
const LOCKOUT = 3000;                                  // ms, after a false claim
const WARNINGS = 3, SLIP = 20000, LONG = 180000;        // wrong taps, as the page counts them: 20 seconds each, and after three warnings it's three minutes (slips_). app.js has the same numbers
const FALSE_LOCK = 60000;                               // ms, after a false claim by somebody who's had three already: a script can't just keep asking
const GRACE = 10000;                                   // ms: a finished shape can still be called in this long after something was taken off it (a phone hears about it up to 5 s late)
const FLOOR_KEYS = 3;                                  // codes for circling the whole floor plan instead of the shape: one to keep, two for friends
const LIMITS = { body: 300, claimsPerMinute: 12, falseLogged: 40 };
const FRESH = { game: 15000, roster: 300000, won: 45000 };   // ms before a cached copy gets refreshed
const STOP = {                                         // when the clock stops (ms). Pauses are kept with the plan as [from, to], and to = 0 while it's still paused
  silence: 30000,                                      // nobody got an answer for this long: something's down
  reach: 5000,                                         // the last answer may have been followed by a turn somebody heard, so the clock stops this long after it
  back: 30000,                                         // from the first phone that gets through (or Carry on) to the calling: everybody else has to find their way back too
  notice: 20000,                                       // from Pause the game to the pause. Longer than FRESH.game, so no phone ever sees a turn taken back
  longest: 1800000, most: 12                           // quiet for longer than this, or this many pauses: leave the clock alone
};
const BEAT = 4000, SEEN = 60000, THERE = 150000;       // how often an answer is noted down (for heard_), how often a player is, and how long they count as being there
const REHEARSAL = { every: 5, max: 300 };              // a rehearsal calls fast: 25 minutes at most

/** What has to be circled to win, as cell numbers (0 to 24, read across; the middle, 12, is always free). Settings › PATTERN picks one. The page draws the same shapes: docs/room-call/rules.js. */
const PATTERNS = {
  KEY: [1, 2, 3, 6, 8, 11, 13, 17, 22, 23],
  CROSS: [0, 4, 6, 8, 16, 18, 20, 24],
  FRAME: [0, 1, 2, 3, 4, 5, 9, 10, 14, 15, 19, 20, 21, 22, 23, 24]
};
const WHOLE = Array.from({ length: PER_CARD }, (_, i) => i).filter(i => i !== FREE);
/** How a night goes (night_). Tuned with test/night.js so 80 keys last about 50 minutes at 450 turns of 8 seconds: run that again after changing anything here. */
const NIGHT = { quiet: .08, last: .2, gap: 33, most: 170, between: [4, 8], deck: 'CCCCCOONNTSSUUBB', pairs: 4, pass: .55 };

function doPost(e) {
  let out; copy_.memo = {}; get_.ahead = null; book_.open = null;
  try { out = answer_(e && e.postData && e.postData.contents, Date.now()); }
  catch (err) { console.error(err && err.stack || err); out = { ok: false, code: 'server' }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** now = when the request arrived, so waiting in line for a lock never makes somebody late. */
function answer_(body, now) {
  if (!body || body.length > LIMITS.body) return { ok: false, code: 'bad' };
  let d; try { d = JSON.parse(body); } catch (err) { return { ok: false, code: 'bad' }; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, code: 'bad' };
  const t = d.t;
  if (typeof t !== 'string' || !TOKEN.test(t)) return { ok: false, code: 'token' };
  const mode = t[0] === 'r' ? 'R' : 'L';
  lookAhead_(['r', 'g', 'w', 's', 'b', 'n'].map(k => k + mode).concat('p' + t, 'l' + t));
  const who = roster_(mode); if (!who) return { ok: false, code: 'busy' };
  if (!Object.prototype.hasOwnProperty.call(who, t)) return { ok: false, code: 'token' };
  const me = { t: t, mode: mode, email: who[t][0], id: who[t][1], joined: who[t][2], score: who[t][3] };
  const won = won_(mode), signs = signs_(mode), g = won && heard_(mode, game_(mode), won, who, now);
  if (!g || !won || !signs) return { ok: false, code: 'busy' };
  if (mode === 'R' && !g.rehearsing) return { ok: false, code: 'token' };   // the dry run is over: its links stop working
  me.going = Object.keys(signs).filter(x => signs[x][2] === g.id && who[x] && !won.by[who[x][0]]).length;
  me.sign = signs[t] && signs[t][2] === g.id ? signs[t] : null;
  me.close = close_(me, g, won, who, signs, now);
  me.slips = slips_(me, g, d.w, now);
  if (d.do === 'poll') return state_(me, g, won, now);
  if (d.do === 'open') {
    const cards = cards_(me); if (!cards) return { ok: false, code: 'busy' };
    joined_(me);
    return Object.assign(state_(me, g, won, now), { file: me.id, cards: cards }, me.score ? { score: Object.assign({ points: me.score[0], most: ADDREQ_MOST, referrals: me.score[1], found: !!me.score[2] }, me.score[3] ? { top: me.score[3] } : {}) } : {});
  }
  if (d.do === 'claim' || d.do === 'stay') return claim_(me, g, won, d, now);
  return { ok: false, code: 'bad' };
}

/** What one player may know: the turns so far (never one that hasn't come), how many keys are left, how many people are
 *  holding out for the whole floor and how many are one room away (only the numbers), when the clock stood still, their own
 *  sign and their own codes. */
function state_(me, g, won, now) {
  const at = phase_(g, won, now), mine = won.by[me.email];
  const out = { ok: true, now: Date.now(), game: g.id, phase: at.phase, start: g.start, every: g.every, max: g.max, shape: g.shape,
    calls: g.order.slice(0, at.called), left: Math.max(0, g.winners - won.n), of: g.winners, going: me.going, openAll: g.openAll };
  if (g.holds && g.holds.length) out.holds = g.holds;
  if (at.phase === 'live') out.close = me.close;
  if (me.mode === 'R') out.rehearsal = true;
  if (me.slips) out.slips = [me.slips.n, me.slips.until];
  if (me.sign) out.sign = { card: me.sign[0], turn: me.sign[1] };
  if (mine) { out.code = mine[0]; if (mine.length > 1) out.codes = mine; }
  return out;
}

/** How many wrong taps this player has had in this game, and until when their plans are locked. The page counts them and sends the
 *  number along (w); it only ever goes up, so a second phone or a cleared browser doesn't start again. Null = none. */
function slips_(me, g, w, now) {
  const key = 'l' + me.t, kept = get_(key), had = kept && kept.v.g === g.id ? kept.v : null, n = Number.isInteger(w) && w > 0 ? Math.min(w, 99) : 0;
  if (n <= (had ? had.n : 0)) return had;
  return put_(key, { g: g.id, n: n, until: Math.max(had ? had.until : 0, now + (n > WARNINGS ? LONG : SLIP)) });
}

/** soon → live → over, and how many turns have passed. The last one gets its full time before the game closes. */
function phase_(g, won, now) {
  if (!g.start || now < g.start) return { phase: 'soon', called: 0 };
  const full = won.n >= g.winners, late = played_(g, now) - g.max * g.every * 1000;
  return { phase: full || late >= 0 ? 'over' : 'live', called: called_(g, played_(g, full ? won.last : now)), late: late };   // the calling stops with the last key
}
/** How much of the game had been played by the moment t, in ms: the time since the start, without the pauses. The page works it out the same way (docs/room-call/rules.js). */
function played_(g, t) { return (g.holds || []).reduce((ms, h) => ms - Math.max(0, Math.min(t, h[1] || t) - h[0]), t - g.start); }
function called_(g, ms) { return Math.max(1, Math.min(g.max, Math.floor(ms / (g.every * 1000)) + 1)); }

/* ---------------- when the line goes dead ---------------- */

/**
 * Every few seconds somebody's answer is noted down. If a game is on and the last note is old, then nobody could reach us:
 * Google was down, not one player's signal. The clock then stops where it was when the last phone was heard, and starts again
 * STOP.back after the first one that gets through, so the only thing anybody loses is time. The first one in does this while
 * the rest wait at the lock. No note at all (the cache forgot) means we don't know, and then the clock is left alone.
 * Returns the game to go by, or null: ask again.
 */
function heard_(mode, g, won, who, now) {
  if (!g || !g.start) return g;
  const key = 'b' + mode, quiet = (b, x) => b && b.v === x.id && won.n < x.winners ? Math.max(0, played_(x, now)) - Math.max(0, played_(x, b.at)) : 0;   // only time that was being played counts
  let b = get_(key);
  if (quiet(b, g) > STOP.silence) {
    const lock = LockService.getScriptLock(); if (!lock.tryLock(8000)) return null;
    try {
      const other = get_('g' + mode, true); if (other) g = copy_.memo['g' + mode] = other.v;   // somebody may have been first
      b = get_(key, true);
      if (quiet(b, g) > STOP.silence) {
        const holds = g.holds || [], from = Math.max(b.at + STOP.reach, g.start, holds.length ? holds[holds.length - 1][1] : 0);
        if (holds.length < STOP.most && now - from <= STOP.longest && played_(g, from) < g.max * g.every * 1000 && there_(Object.keys(who).filter(t => !won.by[who[t][0]]), b.at - THERE).length) g = pauses_(mode, g, holds.concat([[from, Date.now() + STOP.back]]));   // …and somebody who was still playing got cut off
        put_(key, g.id); b = null;
      }
    } finally { lock.releaseLock(); }
    return g;
  }
  if (!b || b.v !== g.id || Date.now() - b.at > BEAT) put_(key, g.id);
  return g;
}
/** Which of these players have been here since then. */
function there_(tokens, since) { lookAhead_(tokens.map(t => 'p' + t)); return tokens.filter(t => { const p = get_('p' + t); return p && p.at > since; }); }
/** Writes down the pauses: the plan first, then the copy everybody reads. Only while holding the claims lock; the other lock is the one game_ refreshes under. */
function pauses_(mode, g, holds) {
  const lock = LockService.getUserLock(); if (!lock.tryLock(8000)) throw new Error('The game is busy. Try again in a few seconds.');
  try {
    const P = PropertiesService.getScriptProperties(), plan = JSON.parse(P.getProperty('GAME_' + mode) || 'null'); if (!plan || plan.id !== g.id) throw new Error('The game has changed. Try again.');
    plan.holds = holds; P.setProperty('GAME_' + mode, JSON.stringify(plan)); g = put_('g' + mode, Object.assign({}, g, { holds: holds }));
  } finally { lock.releaseLock(); }
  if (mode === 'L') try { set_('PAUSED', pausedFor_(holds)); } catch (err) { console.error('PAUSED not saved: ' + err); }
  return g;
}
/** Settings › PAUSED, in minutes, for the portal: its Home card works out the end of the game from Settings. Three hours while nobody knows yet. */
function pausedFor_(holds) { const l = holds[holds.length - 1]; return !l ? '' : String(l[1] ? Math.ceil(holds.reduce((ms, h) => ms + h[1] - h[0], 0) / 60000) : 180); }

/**
 * How many OTHER players are one room away from the shape, going by what has been called. Only the number ever leaves here.
 * It's counted once a turn by whoever comes first, and everybody else reads that. People with a key, people under watch and
 * people who closed the page don't count. Never worth failing a poll for.
 */
function close_(me, g, won, who, signs, now) {
  try {
    const seen = get_('p' + me.t); if (!seen || Date.now() - seen.at > SEEN) put_('p' + me.t, 1);
    const at = phase_(g, won, now); if (at.phase !== 'live') return 0;
    const key = 'n' + me.mode, have = get_(key), fresh = have && have.v.game === g.id ? played_(g, now) % (g.every * 1000) + 1 : 0, still = t => t !== me.t && who[t] && !won.by[who[t][0]] && !(signs[t] && signs[t][2] === g.id);
    const all = have && Date.now() - have.at < fresh ? null : allCards_(me.mode);   // read before the lock
    const near = all ? copy_(key, fresh, () => LockService.getUserLock(), () => ({ game: g.id, who: near_(all, g, at.called, who) }), 1) : have.v;
    return near && near.game === g.id ? near.who.filter(still).length : 0;
  } catch (err) { console.error('not counted: ' + err); return 0; }
}
function near_(all, g, called, who) {
  const turns = g.order.slice(0, called), short = turns.indexOf('M') < 0 ? 1 : 2, cells = PATTERNS[g.shape];   // a clearance pass is worth one room
  const lack = c => { const on = holds_(c.split(',').map(Number), turns, 0); return cells.filter(i => !on[i]).length; };
  return there_(Object.keys(all).filter(t => who[t] && Math.min.apply(null, all[t].map(lack)) === short), Date.now() - THERE);
}

/* ---------------- claims ---------------- */

/**
 * "I have it." Nothing the page says about marks is believed: the rooms have to count on their own card (held_) when the
 * request arrives, or have counted in the last few seconds: a row redacted while they were pressing the button doesn't take
 * the key away. Three things can be asked:
 *   claim            the shape is whole: one code, and that's their game over
 *   claim, all:true  the whole floor plan is: FLOOR_KEYS codes, or as many as are left
 *   stay             the shape is whole, but they want to go on for the whole floor. A sign goes on that card, and from then
 *                    on nothing is taken off it. No code is set aside: they can still claim the shape while there are any left
 * Asking again after winning (a retry, a second tab, a second card) gives the same codes back, never another one.
 */
function claim_(me, g, won, d, now) {
  const mine = cards_(me); if (!mine) return { ok: false, code: 'busy' };
  const card = Number.isInteger(d.card) ? mine[d.card - 1] : null, stay = d.do === 'stay', all = !stay && d.all === true;
  if (!card) return { ok: false, code: 'bad' };
  const win = w => Object.assign(state_(me, g, w, now), { won: true }), miss = w => Object.assign(state_(me, g, w, now), { ok: false, code: 'over' });
  if (won.by[me.email]) return win(won);
  const at = phase_(g, won, now);
  if (at.phase === 'soon') return { ok: false, code: 'soon' };
  // a claim sent in time in the last turn can take a few seconds to get here
  if (at.phase === 'over' && (won.n >= g.winners || at.late > 4000)) return miss(won);
  if (stay && me.sign) return state_(me, g, won, now);   // one sign each, and it stays where it is

  if (me.slips && me.slips.until - now > 5000) return { ok: false, code: 'locked', wait: me.slips.until - now };   // the page hears about it first, so it may be a few seconds ahead
  const cache = CacheService.getScriptCache(), wait = Number(cache.get('x' + me.t) || 0) - now;
  if (wait > 0) return { ok: false, code: 'locked', wait: Math.min(FALSE_LOCK, wait) };
  const mk = 'c' + Math.floor(now / 60000) + me.t, n = Number(cache.get(mk) || 0) + 1;
  cache.put(mk, String(n), 90);
  if (n > LIMITS.claimsPerMinute) return { ok: false, code: 'limit', wait: 60000 - now % 60000 };

  const row = (line, valid) => ({ Token: me.t, CardNo: d.card, Line: line, At: new Date(now), Valid: valid });
  const turn = held_(g, won, card, all ? WHOLE : PATTERNS[g.shape], me.sign && me.sign[0] === d.card ? me.sign[1] : 0, now);
  if (!turn) {
    const f = Number(cache.get('f' + me.t) || 0), locked = f >= WARNINGS ? FALSE_LOCK : LOCKOUT; cache.put('x' + me.t, String(now + locked), Math.ceil(locked / 1000) + 2);
    try {   // a stuck or scripted page can't fill the Sheet
      if (f < LIMITS.falseLogged) { cache.put('f' + me.t, String(f + 1), 21600); add_(tab_('Claims', me.mode), row(all ? 'FLOOR' : g.shape, false)); }
    } catch (err) { console.error('false claim not logged: ' + err); }
    return { ok: false, code: 'false', wait: locked };
  }

  const codes = tab_('Codes', me.mode), claims = tab_('Claims', me.mode);   // opened before the lock: it's the slow part
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, code: 'busy' };
  try {
    SpreadsheetApp.flush();        // forget anything this request read before it had the lock
    if (stay) {
      const signs = readSigns_(claims);
      if (!signs[me.t] || signs[me.t][2] !== g.id) {
        add_(claims, row('SIGN ' + turn + ' ' + g.id, true)); SpreadsheetApp.flush();
        signs[me.t] = [d.card, turn, g.id]; me.going++;
      }
      put_('s' + me.mode, signs); me.sign = signs[me.t];
      return state_(me, g, won, now);
    }
    const used = {}, fresh = readWon_(codes, used);   // the Sheet itself, not the copy
    if (!fresh.by[me.email] && fresh.n < g.winners) {
      const got = [];
      for (let k = Math.min(all ? FLOOR_KEYS : 1, g.winners - fresh.n); k > 0; k--) { const c = newCode_(used); used[c] = 1; got.push(c); }
      addAll_(codes, got.map(c => ({ Code: c, EarnedBy: me.email, EarnedAt: new Date(now), Status: 'UNUSED' })));   // in one go: never two of their three
      SpreadsheetApp.flush();      // only say "it's yours" once the Sheet has it
      fresh.by[me.email] = got; fresh.n += got.length; fresh.last = Math.max(fresh.last, now);
      try { add_(claims, row(all ? 'FLOOR' : g.shape, true)); } catch (err) { console.error('valid claim not logged (its code is safe in Codes): ' + err); }
    }
    put_('w' + me.mode, fresh);
    return fresh.by[me.email] ? win(fresh) : miss(fresh);
  } finally { lock.releaseLock(); }
}

/** The turn at which all of `cells` counted on this card, looking back GRACE ms of play from now. 0 = they don't. A clearance pass ('M') stands in for one room, whichever it is. */
function held_(g, won, card, cells, sign, now) {
  const at = played_(g, now), from = called_(g, at - GRACE);
  for (let n = called_(g, at); n >= from; n--) {
    const turns = g.order.slice(0, n), on = holds_(card, turns, sign);
    if (cells.filter(i => !on[i]).length <= (turns.indexOf('M') < 0 ? 0 : 1)) return n;
  }
  return 0;
}

/** A code nobody has had: 22^8 is about 55 billion, from Google's secure generator. */
function newCode_(used) {
  for (let i = 0; i < 20; i++) { const c = random_(CODE_ABC, CODE_LEN); if (!used[c]) return c; }
  throw new Error('No free code');
}

/** Who has codes: { by: { email: [codes] }, n: how many codes are gone, last: when the newest was earned }. */
function readWon_(sh, used) {
  const out = { by: {}, n: 0, last: 0 };
  rows_(sh).forEach(r => {
    const e = email_(r.EarnedBy), c = String(r.Code || '').trim(), at = r.EarnedAt instanceof Date ? r.EarnedAt.getTime() : 0;
    if (used && c) used[c] = 1;
    if (!e || !c) return;
    out.n++; out.last = Math.max(out.last, at); (out.by[e] = out.by[e] || []).push(c);
  });
  return out;
}
/** Refreshed only while holding the claims lock, so an old reading can never cover up a code that was just earned. */
function won_(mode) { return copy_('w' + mode, FRESH.won, () => LockService.getScriptLock(), () => readWon_(tab_('Codes', mode))); }

/** The floor plans under watch, kept in the Claims tab as "SIGN <turn> <game>": { token: [card, how many turns had passed, game] }. The first one counts. */
function readSigns_(sh) {
  const out = {};
  rows_(sh).forEach(r => { const m = /^SIGN (\d+) (\w+)$/.exec(String(r.Line)), t = String(r.Token).trim(); if (m && (!out[t] || out[t][2] !== m[2])) out[t] = [Number(r.CardNo), Number(m[1]), m[2]]; });
  return out;
}
function signs_(mode) { return copy_('s' + mode, FRESH.won, () => LockService.getScriptLock(), () => readSigns_(tab_('Claims', mode))); }

/* ---------------- what happens during the night, and what counts ---------------- */

/**
 * The whole night, turn by turn. One turn passes every CALL_INTERVAL seconds, and it is one of these:
 *   17         a room                          [17, 52]   two rooms at once
 *   'W'        Oversight is on its way with the files: one turn of warning, no room
 *   'C3'       row 3 (0 to 4) is redacted on every card: its rooms have to be called again
 *   'O16'      somebody left a door open: cell 16 counts on every card, until its row is redacted
 *   'T'        the lines are crossed: the next few turns are two rooms each
 *   'N'        a report: the next turn is three rooms in a row, [16, 17, 18]
 *   'U17'      room 17 was a mistake: it has to be called again
 *   'S03'      rows 0 and 3 change places on every card, and what's circled goes with them (never the middle row)
 *   'B'        the power is out: the page can't show the last rooms for a few turns. Nothing changes on a card
 *   'M'        a clearance pass for everybody, once a night: from then on it can stand in for one room that hasn't been called
 *   'L'        curfew: two rooms a turn until the end, and nothing is taken away any more
 * Rooms are drawn from all 100 every time, so they come up more than once: never twice within NIGHT.gap rooms, and never
 * much longer than NIGHT.most apart, so nobody waits all night for one that isn't coming. The same thing happens to every
 * card, except the ones with a sign on them (claim_).
 */
function night_(max, shape) {
  const out = [], seen = {}, cells = PATTERNS[shape], last = max - Math.round(max * NIGHT.last), all = Array.from({ length: BALLS }, (_, i) => i + 1); let drawn = 0;
  const rested = n => !(n in seen) || drawn - seen[n] > NIGHT.gap, take = n => { seen[n] = drawn++; return n; };
  const room = () => { const late = all.filter(n => drawn - (seen[n] || 0) > NIGHT.most), from = late.length ? late : all.filter(rested); return take(from[pick_(from.length)]); };
  let next = Math.round(max * NIGHT.quiet) + pick_(4), pairs = 0, deck = [], pass = Math.round(max * NIGHT.pass) + pick_(20);
  while (out.length < max) {
    if (out.length >= last) { out.push(out.length === last ? 'L' : [room(), room()]); continue; }
    if (pairs) { pairs--; out.push([room(), room()]); continue; }
    if (out.length > last - 3) { out.push(room()); continue; }
    if (pass && out.length >= pass) { out.push('M'); pass = 0; next = Math.max(next, out.length + 3); continue; }
    if (out.length < next) { out.push(room()); continue; }
    if (!deck.length) deck = shuffle_(NIGHT.deck.split(''));
    const what = deck.pop();
    if (what === 'C') out.push('W', 'C' + pick_(5));
    else if (what === 'O') out.push('O' + cells[pick_(cells.length)]);
    else if (what === 'T') { out.push('T'); pairs = NIGHT.pairs; }
    else if (what === 'N') { const mid = all.slice(1, -1).filter(n => [n - 1, n, n + 1].every(rested)), n = mid.length ? mid[pick_(mid.length)] : 2 + pick_(BALLS - 2); out.push('N', [n - 1, n, n + 1].map(take)); }
    else if (what === 'U') { const near = all.filter(n => n in seen && drawn - seen[n] > 1 && drawn - seen[n] < 14); out.push('U' + near[pick_(near.length)]); }
    else if (what === 'S') { const rows = shuffle_([0, 1, 3, 4]).slice(0, 2).sort(); out.push('S' + rows.join('')); }
    else out.push(what);
    next = out.length + pairs + NIGHT.between[0] + pick_(NIGHT.between[1] - NIGHT.between[0] + 1);
  }
  return out;
}
/**
 * Which of a card's 25 cells count after these turns, in the order the card is in by then. sign = how many turns had passed when
 * it went under watch (0 = it isn't): nothing after that takes anything off it.
 * The page works it out the same way (holds in docs/room-call/rules.js).
 */
function holds_(card, turns, sign) {
  let c = card.slice(), on = c.map((n, i) => i === FREE); const call = n => { const i = c.indexOf(n); if (i >= 0) on[i] = true; };
  turns.forEach((x, t) => {
    if (typeof x === 'number') return call(x);
    if (Array.isArray(x)) return x.forEach(call);
    if (x[0] === 'O') { on[Number(x.slice(1))] = true; return; }
    if (sign && t >= sign) return;
    if (x[0] === 'C') for (let k = 0; k < 5; k++) { const i = Number(x[1]) * 5 + k; on[i] = i === FREE; }
    else if (x[0] === 'U') { const i = c.indexOf(Number(x.slice(1))); if (i >= 0) on[i] = false; }
    else if (x[0] === 'S') { const a = Number(x[1]) * 5, b = Number(x[2]) * 5, swap = l => l.map((v, i) => i >= a && i < a + 5 ? l[i - a + b] : i >= b && i < b + 5 ? l[i - b + a] : v); c = swap(c); on = swap(on); }
  });
  return on;
}

/* ---------------- the game's clock and its secret plan ---------------- */

/**
 * The running game: { id, start, every, max, winners, shape, order, holds, openAll }. The order (night_) is decided once and lives
 * in Script Properties, so it is never in the Sheet, a log or a reply. What Settings say counts until the first turn; from
 * then on the start, pace, length, shape and number of winners are fixed, whatever anybody types. The one way to begin
 * again is a new GAME_START in the future: that is a new game with a new order (codes already earned still count).
 */
function game_(mode) {
  const players = mode === 'R' ? Object.keys(roster_(mode) || {}).length : 0;   // read before the lock: one lock at a time
  return copy_('g' + mode, FRESH.game, () => LockService.getUserLock(), () => {
    const s = settings_(), P = PropertiesService.getScriptProperties(), key = 'GAME_' + mode, now = Date.now(), R = mode === 'R';
    let g = null; try { g = JSON.parse(P.getProperty(key) || 'null'); } catch (err) { g = null; }
    const start = (R ? s.REHEARSAL_START : s.GAME_START) || 0, max = R ? REHEARSAL.max : s.MAX_CALLS;
    const whole = !!g && g.balls === BALLS && Array.isArray(g.order) && g.order.length === g.max && !!PATTERNS[g.shape];   // balls: a night drawn up before there were 100 rooms isn't one of ours
    const begun = whole && !!g.start && now >= g.start, again = begun && start !== g.start && start > now;
    if (!begun || again) {
      const keep = whole && !again && g.max === max && g.shape === s.PATTERN, was = JSON.stringify(g);   // nobody has seen any of it yet, so another length or shape gets a night of its own
      g = { order: keep ? g.order : night_(max, s.PATTERN), start: start, every: R ? REHEARSAL.every : s.CALL_INTERVAL, max: max, shape: s.PATTERN, balls: BALLS,
        winners: R ? Math.max(1, Math.min(s.WINNER_COUNT, Math.ceil(players * 2 / 3))) : s.WINNER_COUNT, id: mode + start.toString(36) };
      if (JSON.stringify(g) !== was) P.setProperty(key, JSON.stringify(g));
      if (again && !R && JSON.parse(was).holds) set_('PAUSED', '');
    }
    return Object.assign({}, g, { openAll: (R ? s.REHEARSAL_OPEN_ALL_AT : s.OPEN_ALL_AT) || 0, rehearsing: s.REHEARSAL });
  });
}

/* ---------------- players ---------------- */

/** Everybody who can play: { token: [email, ApplicantID, joined] }. Cards = 0 means out (no longer accepted): the link stops working. */
function roster_(mode) { return copy_('r' + mode, FRESH.roster, () => LockService.getUserLock(), () => readRoster_(mode)); }
function readRoster_(mode) {
  const p = {}, rows = rows_(tab_('Players', mode)), ranks = rows.map(r => Number(r.Rank)).filter(n => n > 0);
  rows.forEach(r => {
    const t = String(r.Token).trim(); if (!TOKEN.test(t) || !email_(r.Email) || String(r.Cards).trim() === '0') return;
    p[t] = [email_(r.Email), String(r.ApplicantID).trim(), r.JoinedAt ? 1 : 0];
    // why they have the cards they have, for their own page only: points, referrals, and whether the tracker knew them (no Rank = it didn't), and their top %
    if (Number(r.Cards) > 0) p[t].push([Number(r.AddReqPoints) || 0, Number(r.Referrals) || 0, String(r.Rank).trim() ? 1 : 0, top_(Number(r.Rank), ranks)]);
  });
  return p;
}
/**
 * "Top 12%": how much of the list is level with this person or ahead of them. Everybody in a tie counts, so 40 people sharing
 * first place out of 120 are the top 34%, not the top 1%. 0 = in the lower 40% (or no rank): it never leaves the server and
 * the page says nothing (Keene, Dec 22 2026).
 */
function top_(rank, ranks) {
  const n = ranks.length, at = rank > 0 ? ranks.filter(x => x <= rank).length : 0;
  return at && at * 100 <= n * TOP_SHOWN ? Math.ceil(at * 100 / n) : 0;
}
/** This player's cards: [[25 numbers, 0 = the free one], …], [] before Deal cards. Kept apart from the roster so a poll stays small. */
function cards_(me) {
  const all = allCards_(me.mode);
  return all && (Object.prototype.hasOwnProperty.call(all, me.t) ? all[me.t] : []).map(c => c.split(',').map(Number));
}
function allCards_(mode) { return copy_('k' + mode, FRESH.roster, () => LockService.getUserLock(), () => readCards_(mode)); }
function readCards_(mode) {
  const all = {};
  rows_(tab_('Cards', mode)).forEach(r => {
    const n = numbers_(r.Numbers), t = String(r.Token).trim(), no = Number(r.CardNo);
    if (n && TOKEN.test(t) && no >= 1 && no <= 3) (all[t] = all[t] || [])[no - 1] = n.join(',');
  });
  Object.keys(all).forEach(t => { all[t] = all[t].filter(Boolean); });
  return all;
}
/** "3,17,40,…" with 0 in the middle → 25 numbers, or null if somebody has been editing the cell. */
function numbers_(v) {
  const n = String(v || '').split(',').map(x => Number(x.trim()));
  return n.length === PER_CARD && n.every((x, i) => i === FREE ? x === 0 : Number.isInteger(x) && x > (i % 5) * COLUMN && x <= (i % 5) * COLUMN + COLUMN) ? n : null;
}
/** Players › JoinedAt, the first time they open the link. Never worth failing an open for. */
function joined_(me) {
  try {
    const cache = CacheService.getScriptCache();
    if (me.joined || cache.get('j' + me.t)) return;
    cache.put('j' + me.t, '1', 21600);
    const sh = tab_('Players', me.mode), head = head_(sh), at = find_(sh, head, 'Token', me.t), c = head.indexOf('JoinedAt') + 1;
    if (at && c && !sh.getRange(at, c).getValue()) sh.getRange(at, c).setValue(new Date());
  } catch (err) { console.error('JoinedAt not saved: ' + err); }
}

/* ---------------- Settings ---------------- */

const SETTINGS = [   // name, default, note. Dates are Manila time
  ['GAME_START', '', 'When the calling starts, Manila time, like 2027-01-15 20:00. Changing it after the game has begun starts a new game with a new order.'],
  ['CALL_INTERVAL', '8', 'Seconds between turns (8 to 120). A turn is a room being called, or something happening.'],
  ['WINNER_COUNT', '20', 'How many codes there are. A player wins one, or three for circling a whole floor plan.'],
  ['MAX_CALLS', '450', 'The game also ends after this many turns (60 to 600). 450 turns of 8 seconds is an hour, and most games end around 50 minutes.'],
  ['OPEN_ALL_AT', '', 'When room signups open to everybody, Manila time, like 2027-01-16 20:00.'],
  ['CHEAT_DELAY', '60', 'How much later somebody gets in if they tried a used code. Minutes, or like 2h or 1d.'],
  ['ELIGIBLE_STATUSES', 'ACCEPTED,CONFIRMED', 'Applicants with these statuses can play. Read again every time Make tokens runs.'],
  ['REHEARSAL', 'OFF', 'ON = the menu works on the rehearsal tabs, and the core team sees the rehearsal at ?page=rooms. Real players notice nothing.'],
  ['REHEARSAL_START', '', 'Filled in by Deal cards during a rehearsal (three minutes later). You can type another time.'],
  ['REHEARSAL_OPEN_ALL_AT', '', 'The same, for when signups open to all in the rehearsal.'],
  ['PATTERN', 'KEY', 'The shape to circle: KEY (10 rooms), CROSS (8) or FRAME (16). It can change until the game starts.'],
  ['PAUSED', '', 'Filled in by itself when the game is paused: for how many minutes, so the portal knows when it ends. To pause, use the menu.']
];
/** The Settings tab, checked. Anything unreadable falls back to its default and is listed in `bad` (Check the setup shows it). */
function settings_() {
  const raw = {}, bad = [], sh = book_().getSheetByName('Settings');
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { raw[String(r[0]).trim().toUpperCase()] = r[1]; });
  const text = k => raw[k] instanceof Date ? raw[k] : String(raw[k] == null ? '' : raw[k]).trim();
  const whole = (k, lo, hi) => { const d = Number(SETTINGS.find(s => s[0] === k)[1]), v = text(k), n = Number(v); if (v !== '' && Number.isInteger(n) && n >= lo && n <= hi) return n; if (v !== '') bad.push(k); return d; };
  const date = k => { const v = text(k), w = when_(v); if (v !== '' && !w) bad.push(k); return w; };
  const shape = String(text('PATTERN') || 'KEY').toUpperCase(), known = Object.prototype.hasOwnProperty.call(PATTERNS, shape); if (!known) bad.push('PATTERN');
  const wait = duration_(text('CHEAT_DELAY')); if (wait == null && text('CHEAT_DELAY') !== '') bad.push('CHEAT_DELAY');
  return { GAME_START: date('GAME_START'), CALL_INTERVAL: whole('CALL_INTERVAL', 8, 120), WINNER_COUNT: whole('WINNER_COUNT', 1, 500), MAX_CALLS: whole('MAX_CALLS', 60, 600), PATTERN: known ? shape : 'KEY',
    OPEN_ALL_AT: date('OPEN_ALL_AT'), CHEAT_DELAY: wait == null ? 3600000 : wait,
    ELIGIBLE_STATUSES: (String(text('ELIGIBLE_STATUSES')) || 'ACCEPTED,CONFIRMED').split(',').map(x => x.trim().toUpperCase()).filter(Boolean),
    REHEARSAL: /^(on|yes|true|1)$/i.test(String(text('REHEARSAL'))), REHEARSAL_START: date('REHEARSAL_START'), REHEARSAL_OPEN_ALL_AT: date('REHEARSAL_OPEN_ALL_AT'), bad: bad };
}
/** "2027-01-15 20:00" (Manila) or a real date cell → ms. 0 if blank or not a date. RoomsApi.gs in the portal reads it the same way. */
function when_(v) {
  if (v instanceof Date) return isNaN(v) ? 0 : v.getTime();
  const m = String(v || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T]+(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!m) return 0;
  const h = m[6] ? Number(m[4]) % 12 + (/pm/i.test(m[6]) ? 12 : 0) : Number(m[4]);
  const ms = Date.UTC(+m[1], m[2] - 1, +m[3], h - 8, +m[5]), back = new Date(ms + 8 * 3600000);
  return h < 24 && m[5] < 60 && back.getUTCMonth() === m[2] - 1 && back.getUTCDate() === +m[3] ? ms : 0;   // no February 31
}
/** "60" = minutes, "90m", "2h", "1d" → ms, or null. */
function duration_(v) {
  const m = String(v).trim().match(/^(\d+(?:\.\d+)?)\s*(m|min|mins|minutes?|h|hrs?|hours?|d|days?)?$/i);
  return m ? Math.round(Number(m[1]) * ({ h: 60, d: 1440 }[(m[2] || 'm')[0].toLowerCase()] || 1) * 60000) : null;
}

/* ---------------- the Sheet ---------------- */

function book_() {
  if (!book_.open) { const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID'); if (!id) throw new Error('No SHEET_ID: run setup_sheet'); book_.open = SpreadsheetApp.openById(id); }
  return book_.open;
}
function tab_(name, mode, optional) {
  const full = name + (mode === 'R' ? REHEARSAL_TAG : ''), sh = book_().getSheetByName(full);
  if (!sh && !optional) throw new Error('No tab called ' + full + ': run setup_sheet');
  return sh;
}
function head_(sh) { return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(h => String(h).trim()); }
/** Every row as an object by header, with its row number in _row. */
function rows_(sh) {
  const n = sh.getLastRow(); if (n < 2) return [];
  const v = sh.getRange(1, 1, n, sh.getLastColumn()).getValues(), head = v[0].map(h => String(h).trim());
  return v.slice(1).map((r, i) => { const o = { _row: i + 2 }; head.forEach((h, j) => { if (h) o[h] = r[j]; }); return o; });
}
/** appendRow is atomic, so two requests can never write over each other. Text goes in as text (no formulas, no dates). */
function add_(sh, o) { sh.appendRow(head_(sh).map(h => o[h] == null ? '' : typeof o[h] === 'string' ? text_(o[h]) : o[h])); }
/** Several rows in one write. Only under the claims lock: it writes below the last row, so two at once would land on each other. */
function addAll_(sh, list) {
  if (!list.length) return; const head = head_(sh), at = sh.getLastRow() + 1;
  if (at + list.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), at + list.length - 1 - sh.getMaxRows());
  sh.getRange(at, 1, list.length, head.length).setValues(list.map(o => head.map(h => o[h] == null ? '' : typeof o[h] === 'string' ? text_(o[h]) : o[h])));
}
function text_(v) { return v === '' ? '' : "'" + v; }
function find_(sh, head, col, v) {
  const n = sh.getLastRow() - 1, c = head.indexOf(col) + 1; if (n < 1 || !c) return 0;
  const i = sh.getRange(2, c, n, 1).getValues().findIndex(r => String(r[0]).trim() === v);
  return i < 0 ? 0 : i + 2;
}
function email_(v) { return String(v || '').trim().toLowerCase(); }

/* ---------------- cached copies ---------------- */

/**
 * The value behind `key`, rebuilt when it's older than `fresh` ms. One request does the rebuilding; the rest keep the old
 * copy meanwhile, so a refresh never holds up a crowd. With no copy at all (the first request, or Google dropped it)
 * they wait for the one that has the lock (up to `wait` ms). Null = still busy: the page asks again.
 */
function copy_(key, fresh, lockFor, build, wait) {
  const memo = copy_.memo = copy_.memo || {};   // one request never reads the same thing twice
  if (memo[key]) return memo[key];
  const have = get_(key);
  if (have && Date.now() - have.at < fresh) return (memo[key] = have.v);
  const lock = lockFor();
  if (lock.tryLock(have ? 1 : wait || 8000)) {
    try {
      const again = have ? null : get_(key, true);     // somebody may have built it while this one waited
      return (memo[key] = again ? again.v : put_(key, build()));
    } catch (err) { if (!have) throw err; console.error('kept the old copy of ' + key + ': ' + err); }
    finally { lock.releaseLock(); }
  }
  const last = have || get_(key, true);
  return last ? (memo[key] = last.v) : null;
}
/** CacheService holds 100 KB per key, so a big value is split into numbered parts that carry the same stamp. */
function put_(key, v) {
  if (copy_.memo) copy_.memo[key] = v;
  const s = JSON.stringify({ at: Date.now(), v: v }), size = 90000, n = Math.ceil(s.length / size), stamp = Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), all = {};
  for (let i = 0; i < n; i++) all[key + '.' + i] = stamp + '|' + n + '|' + s.slice(i * size, (i + 1) * size);
  try { CacheService.getScriptCache().putAll(all, 21600); } catch (err) { console.error('not cached: ' + key + ' ' + err); }
  return v;
}
function get_(key, again) {
  try {
    const cache = CacheService.getScriptCache(), ahead = !again && get_.ahead && (key + '.0') in get_.ahead, first = ahead ? get_.ahead[key + '.0'] : cache.get(key + '.0'); if (!first) return null;
    const cut = s => { const a = s.indexOf('|'), b = s.indexOf('|', a + 1); return [s.slice(0, a), Number(s.slice(a + 1, b)), s.slice(b + 1)]; };
    const p = cut(first); let s = p[2];
    if (p[1] > 1) {
      const keys = []; for (let i = 1; i < p[1]; i++) keys.push(key + '.' + i);
      const more = cache.getAll(keys);
      for (const k of keys) { const q = more[k] && cut(more[k]); if (!q || q[0] !== p[0]) return null; s += q[2]; }
    }
    return JSON.parse(s);
  } catch (err) { return null; }
}
/** A poll needs several copies: fetch them in one trip. */
function lookAhead_(keys) {
  if (!keys.length) return;
  try { const got = CacheService.getScriptCache().getAll(keys.map(k => k + '.0')); get_.ahead = get_.ahead || {}; keys.forEach(k => { get_.ahead[k + '.0'] = got[k + '.0'] || null; }); }
  catch (err) { get_.ahead = null; }
}
function forget_(key) { if (copy_.memo) delete copy_.memo[key]; CacheService.getScriptCache().remove(key + '.0'); }

/* ---------------- chance ---------------- */

/** Secure random bytes: Google's UUIDs come from a secure generator (Math.random doesn't), hashed so every byte counts. */
function bytes_() {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).map(b => b & 255);
}
/** A fair whole number from 0 to n - 1 (n up to 256): bytes past the last full lap are thrown away, not folded over. */
function pick_(n) {
  const top = 256 - 256 % n;
  for (;;) { if (!pick_.pool || !pick_.pool.length) pick_.pool = bytes_(); const b = pick_.pool.pop(); if (b < top) return b % n; }
}
function random_(abc, len) { let s = ''; while (s.length < len) s += abc[pick_(abc.length)]; return s; }
function shuffle_(a) { for (let i = a.length - 1; i > 0; i--) { const j = pick_(i + 1), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
