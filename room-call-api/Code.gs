/**
 * Eyes on LEADS: room call. The live game's server (docs/room-call/ on GitHub Pages posts here).
 * A separate Apps Script project from the portal, attached to the "LEADS room call" Sheet. Runs as the owner, open to
 * anyone, no sign-in: a player is whoever holds their personal token, and all a token can read is its own player's state.
 *
 *   Code.gs     this file: open / poll / claim
 *   Deal.gs     the Sheet's Room Call menu: tabs, tokens, cards, rehearsal
 *   Invite.gs   the invite email
 *
 * Script Properties (this repo is public: never paste an ID here): SHEET_ID (setup_sheet fills it in), PORTAL_SHEET_ID,
 * TRACKER_SHEET_ID. The game keeps its own there too: GAME_L and GAME_R (the secret call order; see game_).
 *
 * Two games never mix: L = the real one, R = the rehearsal. The token's first letter says which, and each has its own
 * tabs ("Players" and "Players (rehearsal)"), so nothing done in a rehearsal can reach a real row.
 *
 * Load: 200 phones ask every 4 to 5 seconds and Google runs about 30 requests at a time, so a poll is one read of
 * CacheService and nothing else. Whoever finds a copy going stale refreshes it while everybody else keeps using the old one.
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
const CODE_LEN = 8, PER_CARD = 25, FREE = 12, BALLS = 75, ADDREQ_MOST = 23;   // 9 add req tasks: Easy 1, Medium 3, Hard 5
const TOP_SHOWN = 60;                                   // players see their "Top X%" only up to this
const LOCKOUT = 3000;                                  // ms, after a false claim
const LIMITS = { body: 300, claimsPerMinute: 12, falseLogged: 40 };
const FRESH = { game: 15000, roster: 300000, won: 45000 };   // ms before a cached copy gets refreshed
const REHEARSAL = { every: 5, max: 75 };               // a rehearsal calls fast

/** The 12 lines of a card as cell numbers (0 to 24, read across): rows 1-5, columns L E A D S, two diagonals. */
const LINES = (function () {
  const out = [], five = f => [0, 1, 2, 3, 4].map(f);
  for (let r = 0; r < 5; r++) out.push(five(i => r * 5 + i));
  for (let c = 0; c < 5; c++) out.push(five(i => i * 5 + c));
  out.push(five(i => i * 6), five(i => (i + 1) * 4));
  return out;
})();
const LINE_NAMES = ['ROW 1', 'ROW 2', 'ROW 3', 'ROW 4', 'ROW 5', 'COLUMN L', 'COLUMN E', 'COLUMN A', 'COLUMN D', 'COLUMN S', 'DIAGONAL 1', 'DIAGONAL 2'];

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
  lookAhead_(['r' + mode, 'g' + mode, 'w' + mode]);
  const who = roster_(mode); if (!who) return { ok: false, code: 'busy' };
  if (!Object.prototype.hasOwnProperty.call(who, t)) return { ok: false, code: 'token' };
  const me = { t: t, mode: mode, email: who[t][0], id: who[t][1], joined: who[t][2], score: who[t][3] };
  const g = game_(mode), won = won_(mode);
  if (!g || !won) return { ok: false, code: 'busy' };
  if (mode === 'R' && !g.rehearsing) return { ok: false, code: 'token' };   // the dry run is over: its links stop working
  if (d.do === 'poll') return state_(me, g, won, now);
  if (d.do === 'open') {
    const cards = cards_(me); if (!cards) return { ok: false, code: 'busy' };
    joined_(me);
    return Object.assign(state_(me, g, won, now), { file: me.id, cards: cards }, me.score ? { score: Object.assign({ points: me.score[0], most: ADDREQ_MOST, referrals: me.score[1], found: !!me.score[2] }, me.score[3] ? { top: me.score[3] } : {}) } : {});
  }
  if (d.do === 'claim') return claim_(me, g, won, d, now);
  return { ok: false, code: 'bad' };
}

/** What one player may know: the calls so far (never one that hasn't been made), how many keys are left, their own code. */
function state_(me, g, won, now) {
  const at = phase_(g, won, now), mine = won.by[me.email];
  const out = { ok: true, now: Date.now(), game: g.id, phase: at.phase, start: g.start, every: g.every, max: g.max,
    calls: g.order.slice(0, at.called), left: Math.max(0, g.winners - won.n), of: g.winners, openAll: g.openAll };
  if (me.mode === 'R') out.rehearsal = true;
  if (mine) out.code = mine;
  return out;
}

/** soon → live → over, and how many numbers have been called. The last number gets a full turn before the game closes. */
function phase_(g, won, now) {
  if (!g.start || now < g.start) return { phase: 'soon', called: 0 };
  const full = won.n >= g.winners, end = g.start + g.max * g.every * 1000;
  const until = full ? Math.min(end, Math.max(g.start, won.last)) : Math.min(now, end);   // the calling stops with the last key
  return { phase: full || now >= end ? 'over' : 'live', called: Math.min(g.max, Math.floor((until - g.start) / (g.every * 1000)) + 1), end: end };
}

/* ---------------- claims ---------------- */

/**
 * "I have a line." Nothing the page says about marks is believed: the line has to be on their own card and every
 * number in it already called when the request arrived. The first `winners` valid claims each get one code.
 * Asking again after winning (a retry, a second tab, a second line) gives the same code back, never another one.
 */
function claim_(me, g, won, d, now) {
  const mine = cards_(me); if (!mine) return { ok: false, code: 'busy' };
  const card = Number.isInteger(d.card) ? mine[d.card - 1] : null, line = Number.isInteger(d.line) ? LINES[d.line] : null;
  if (!card || !line) return { ok: false, code: 'bad' };
  const win = w => Object.assign(state_(me, g, w, now), { won: true }), miss = w => Object.assign(state_(me, g, w, now), { ok: false, code: 'over' });
  if (won.by[me.email]) return win(won);
  const at = phase_(g, won, now);
  if (at.phase === 'soon') return { ok: false, code: 'soon' };
  // the last number's turn ends exactly at `end`; a claim sent in time can take a few seconds to get here
  if (at.phase === 'over' && (won.n >= g.winners || now > at.end + 4000)) return miss(won);

  const cache = CacheService.getScriptCache(), wait = Number(cache.get('x' + me.t) || 0) - now;
  if (wait > 0) return { ok: false, code: 'locked', wait: Math.min(LOCKOUT, wait) };
  const mk = 'c' + Math.floor(now / 60000) + me.t, n = Number(cache.get(mk) || 0) + 1;
  cache.put(mk, String(n), 90);
  if (n > LIMITS.claimsPerMinute) return { ok: false, code: 'limit', wait: 60000 - now % 60000 };

  const row = valid => ({ Token: me.t, CardNo: d.card, Line: LINE_NAMES[d.line], At: new Date(now), Valid: valid });
  const called = {}; g.order.slice(0, at.called).forEach(x => { called[x] = 1; });
  if (!line.every(i => i === FREE || called[card[i]])) {
    cache.put('x' + me.t, String(now + LOCKOUT), 5);
    try {
      const f = Number(cache.get('f' + me.t) || 0);   // a stuck or scripted page can't fill the Sheet
      if (f < LIMITS.falseLogged) { cache.put('f' + me.t, String(f + 1), 21600); add_(tab_('Claims', me.mode), row(false)); }
    } catch (err) { console.error('false claim not logged: ' + err); }
    return { ok: false, code: 'false', wait: LOCKOUT };
  }

  const codes = tab_('Codes', me.mode), claims = tab_('Claims', me.mode);   // opened before the lock: it's the slow part
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, code: 'busy' };
  try {
    SpreadsheetApp.flush();        // forget anything this request read before it had the lock
    const used = {}, fresh = readWon_(codes, used);   // the Sheet itself, not the copy
    if (!fresh.by[me.email] && fresh.n < g.winners) {
      const code = newCode_(used);
      add_(codes, { Code: code, EarnedBy: me.email, EarnedAt: new Date(now), Status: 'UNUSED' });
      SpreadsheetApp.flush();      // only say "it's yours" once the Sheet has it
      fresh.by[me.email] = code; fresh.n++; fresh.last = Math.max(fresh.last, now);
      try { add_(claims, row(true)); } catch (err) { console.error('valid claim not logged (its code is safe in Codes): ' + err); }
    }
    put_('w' + me.mode, fresh);
    return fresh.by[me.email] ? win(fresh) : miss(fresh);
  } finally { lock.releaseLock(); }
}

/** A code nobody has had: 22^8 is about 55 billion, from Google's secure generator. */
function newCode_(used) {
  for (let i = 0; i < 20; i++) { const c = random_(CODE_ABC, CODE_LEN); if (!used[c]) return c; }
  throw new Error('No free code');
}

/** Who has a code: { by: { email: code }, n, last: when the newest was earned }. */
function readWon_(sh, used) {
  const out = { by: {}, n: 0, last: 0 };
  rows_(sh).forEach(r => {
    const e = email_(r.EarnedBy), c = String(r.Code || '').trim(), at = r.EarnedAt instanceof Date ? r.EarnedAt.getTime() : 0;
    if (used && c) used[c] = 1;
    if (!e || !c) return;
    out.n++; out.last = Math.max(out.last, at); if (!out.by[e]) out.by[e] = c;
  });
  return out;
}
/** Refreshed only while holding the claims lock, so an old reading can never cover up a code that was just earned. */
function won_(mode) { return copy_('w' + mode, FRESH.won, () => LockService.getScriptLock(), () => readWon_(tab_('Codes', mode))); }

/* ---------------- the game's clock and its secret order ---------------- */

/**
 * The running game: { id, start, every, max, winners, order, openAll }. The order is shuffled once and lives in Script
 * Properties, so it is never in the Sheet, a log or a reply. What Settings say counts until the first number is out;
 * from then on the start, pace, length and number of winners are fixed, whatever anybody types. The one way to begin
 * again is a new GAME_START in the future: that is a new game with a new order (codes already earned still count).
 */
function game_(mode) {
  const players = mode === 'R' ? Object.keys(roster_(mode) || {}).length : 0;   // read before the lock: one lock at a time
  return copy_('g' + mode, FRESH.game, () => LockService.getUserLock(), () => {
    const s = settings_(), P = PropertiesService.getScriptProperties(), key = 'GAME_' + mode, now = Date.now(), R = mode === 'R';
    let g = null; try { g = JSON.parse(P.getProperty(key) || 'null'); } catch (err) { g = null; }
    const start = (R ? s.REHEARSAL_START : s.GAME_START) || 0, begun = !!(g && g.start && now >= g.start);
    const again = begun && start !== g.start && start > now;
    if (!g || again || !Array.isArray(g.order) || g.order.length !== BALLS) g = { order: shuffle_(Array.from({ length: BALLS }, (_, i) => i + 1)), start: 0 };
    if (!begun || again) {
      const was = JSON.stringify(g);
      Object.assign(g, { start: start, every: R ? REHEARSAL.every : s.CALL_INTERVAL, max: R ? REHEARSAL.max : s.MAX_CALLS,
        winners: R ? Math.max(1, Math.min(s.WINNER_COUNT, Math.ceil(players / 3))) : s.WINNER_COUNT, id: mode + start.toString(36) });
      if (JSON.stringify(g) !== was || !P.getProperty(key)) P.setProperty(key, JSON.stringify(g));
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
  const all = copy_('k' + me.mode, FRESH.roster, () => LockService.getUserLock(), () => readCards_(me.mode));
  return all && (Object.prototype.hasOwnProperty.call(all, me.t) ? all[me.t] : []).map(c => c.split(',').map(Number));
}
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
  return n.length === PER_CARD && n.every((x, i) => i === FREE ? x === 0 : Number.isInteger(x) && x > (i % 5) * 15 && x <= (i % 5) * 15 + 15) ? n : null;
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
  ['CALL_INTERVAL', '20', 'Seconds between numbers (8 to 120).'],
  ['WINNER_COUNT', '20', 'How many players can win a code.'],
  ['MAX_CALLS', '60', 'The game also ends after this many numbers (24 to 75).'],
  ['OPEN_ALL_AT', '', 'When room signups open to everybody, Manila time, like 2027-01-16 20:00.'],
  ['CHEAT_DELAY', '60', 'How much later somebody gets in if they tried a used code. Minutes, or like 2h or 1d.'],
  ['ELIGIBLE_STATUSES', 'ACCEPTED,CONFIRMED', 'Applicants with these statuses can play. Read again every time Make tokens runs.'],
  ['REHEARSAL', 'OFF', 'ON = the menu works on the rehearsal tabs, and the core team sees the rehearsal at ?page=rooms. Real players notice nothing.'],
  ['REHEARSAL_START', '', 'Filled in by Deal cards during a rehearsal (three minutes later). You can type another time.'],
  ['REHEARSAL_OPEN_ALL_AT', '', 'The same, for when signups open to all in the rehearsal.']
];
/** The Settings tab, checked. Anything unreadable falls back to its default and is listed in `bad` (Check the setup shows it). */
function settings_() {
  const raw = {}, bad = [], sh = book_().getSheetByName('Settings');
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { raw[String(r[0]).trim().toUpperCase()] = r[1]; });
  const text = k => raw[k] instanceof Date ? raw[k] : String(raw[k] == null ? '' : raw[k]).trim();
  const whole = (k, lo, hi) => { const d = Number(SETTINGS.find(s => s[0] === k)[1]), v = text(k), n = Number(v); if (v !== '' && Number.isInteger(n) && n >= lo && n <= hi) return n; if (v !== '') bad.push(k); return d; };
  const date = k => { const v = text(k), w = when_(v); if (v !== '' && !w) bad.push(k); return w; };
  const wait = duration_(text('CHEAT_DELAY')); if (wait == null && text('CHEAT_DELAY') !== '') bad.push('CHEAT_DELAY');
  return { GAME_START: date('GAME_START'), CALL_INTERVAL: whole('CALL_INTERVAL', 8, 120), WINNER_COUNT: whole('WINNER_COUNT', 1, 500), MAX_CALLS: whole('MAX_CALLS', 24, BALLS),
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
 * they wait for the one that has the lock. Null = still busy after 8 seconds: the page asks again.
 */
function copy_(key, fresh, lockFor, build) {
  const memo = copy_.memo = copy_.memo || {};   // one request never reads the same thing twice
  if (memo[key]) return memo[key];
  const have = get_(key);
  if (have && Date.now() - have.at < fresh) return (memo[key] = have.v);
  const lock = lockFor();
  if (lock.tryLock(have ? 1 : 8000)) {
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
/** A poll needs three copies: fetch them in one trip. */
function lookAhead_(keys) {
  try { const got = CacheService.getScriptCache().getAll(keys.map(k => k + '.0')); get_.ahead = {}; keys.forEach(k => { get_.ahead[k + '.0'] = got[k + '.0'] || null; }); }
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
