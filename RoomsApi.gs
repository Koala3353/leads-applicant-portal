/**
 * RoomsApi.gs  (Keene) The front desk, ?page=rooms (Rooms.html): decides who gets into room signups, and when.
 * What's behind the desk (the board where people pick a room) is RoomsBoardApi.gs + RoomsBoard.html, which belong to the
 * room booking builder. ROOMS_HANDOVER.md is the contract between the two.
 *
 * Everything lives in the "LEADS room call" Sheet that the bingo game writes to (Script Property ROOM_CALL_SHEET_ID):
 *   Codes     a winner's code is UNUSED until somebody uses it here, then USED + RedeemedBy + RedeemedAt
 *   Flags     whoever typed a code somebody else had already used
 *   Settings  OPEN_ALL_AT (everybody gets in), CHEAT_DELAY (flagged people wait this much longer), ELIGIBLE_STATUSES
 * The core team can let a flagged person off by deleting their Flags row. It takes about three minutes to show.
 *
 * Rehearsal (Settings › REHEARSAL = ON): the core team sees the "(rehearsal)" tabs and times here. Participants never do.
 */

const ROOMS_FRESH_ = 30;        // seconds before the shared copy of the Sheet gets refreshed
const ROOMS_KEEP_ = 21600;      // the last good copy, in case the Sheet can't be opened for a moment
const ROOMS_OWN_ = 180;         // seconds one person's own result outranks the shared copy (which may be a little older)
const ROOMS_TRIES_ = 8;         // wrong codes per person...
const ROOMS_TRIES_FOR_ = 600;   // ...in this many seconds
const ROOMS_REHEARSAL_DELAY_ = 120000;   // CHEAT_DELAY in a rehearsal: two minutes, so nobody waits around for it
const ROOMS_GAME_URL_ = 'https://koala3353.github.io/leads-applicant-portal/room-call/';

/** What the page shows this person right now. peek = true: the core team looks at the board before it opens. */
function rooms_get(peek) {
  return traced_('rooms_get', 'rooms', () => rooms_view_(rooms_who_(), peek === true), v => v.state + (v.how ? ' ' + v.how : '') + (v.rehearsal ? ' (rehearsal)' : ''));
}

/** Somebody hands over a code. Same answer as rooms_get, plus `said` when it didn't work: 'unknown', 'slow', 'busy' or 'real'. */
function rooms_redeem(code) {
  return traced_('rooms_redeem', 'rooms', () => rooms_redeem_(rooms_who_(), code), v => v.state + (v.said ? ' ' + v.said : '') + (v.rehearsal ? ' (rehearsal)' : ''),
    v => !!v.said);
}

/**
 * For the room board's own server functions: who is asking, or null if they aren't in yet. Anyone can call a public
 * Apps Script function from the browser console, so every function in RoomsBoardApi.gs has to start with this.
 * Same object that rooms_board_ gets: { email, applicantId, how: 'code' | 'open' | 'late', at, rehearsal, preview }.
 */
function rooms_access_() {
  const w = rooms_who_();
  return rooms_blocked_(w) ? null : rooms_ctx_(w, rooms_standing_(w));
}

/* ---------------- who is asking ---------------- */

function rooms_who_() {
  const email = currentEmail_(), found = email ? getApplicantForPortal_(email) : null, a = found ? found.data : null, admin = isAdmin_(email);
  const w = { email: email, admin: admin, id: a ? String(a.ApplicantID || '') : '', status: a ? String(a.Status || '').trim().toUpperCase() : '', mode: 'L', data: null };
  if (!email || !PropertiesService.getScriptProperties().getProperty('ROOM_CALL_SHEET_ID')) return w;
  w.data = rooms_data_('L');
  if (admin && w.data.rehearsal) { w.mode = 'R'; w.data = rooms_data_('R'); }
  w.eligible = w.data.statuses.indexOf(w.status) >= 0;   // UNDER REVIEW until results are out (getApplicantForPortal_), so this gives nothing away
  return w;
}

/** Why this person can't use the desk at all, or ''. */
function rooms_blocked_(w) {
  if (!w.email) return 'guest';
  if (!w.data) return 'closed';
  if (w.admin && (w.mode === 'R' || !w.eligible)) return '';   // the core team can always look, file or no file
  return !w.id ? 'nofile' : w.eligible ? '' : 'noteligible';
}

/** Where they stand: { how, at } once they're in, { flagged, until } or { until } while they wait (until 0 = no time set yet). */
function rooms_standing_(w) {
  const d = w.data, now = Date.now(), own = rooms_own_(w), used = (own && own.used) || d.used[w.email], flag = (own && own.flag) || d.flags[w.email];
  if (used) return { how: 'code', at: used };
  if (flag) { const until = d.openAt ? d.openAt + d.delay : 0; return until && now >= until ? { how: 'late', at: now } : { flagged: true, until: until }; }
  return d.openAt && now >= d.openAt ? { how: 'open', at: now } : { until: d.openAt };
}

function rooms_ctx_(w, s) {
  return s.how ? { email: w.email, applicantId: w.id, how: s.how, at: new Date(s.at).toISOString(), rehearsal: w.mode === 'R', preview: w.mode === 'L' && !w.eligible } : null;
}

function rooms_view_(w, peek) {
  const why = rooms_blocked_(w), out = { state: why, now: Date.now(), admin: w.admin, rehearsal: w.mode === 'R', email: w.email };   // their own address: with several Google accounts signed in, the page says which one this is
  if (why) return out;
  let s = rooms_standing_(w), ctx = rooms_ctx_(w, s);
  if (!ctx && peek && w.admin) { ctx = Object.assign(rooms_ctx_(w, { how: 'open', at: Date.now() }), { preview: true }); s = { how: 'open' }; }
  if (!ctx) return Object.assign(out, { state: s.flagged ? 'cheat' : 'code', until: s.until || 0 });
  delete out.email; Object.assign(out, { state: 'in', how: s.how, preview: ctx.preview, board: '' });
  try {   // the other half of the page: if it breaks, they're still in, and the page says so
    const b = rooms_board_(ctx);
    out.board = b && typeof b.getContent === 'function' ? b.getContent() : String(b || '');
  } catch (e) {
    activity_('rooms_board', (e && e.message) + (e && e.stack ? '\n' + e.stack : ''), { level: 'ERROR', page: 'rooms' });
  }
  return out;
}

/* ---------------- a code ---------------- */

function rooms_redeem_(w, code) {
  const again = said => Object.assign(rooms_view_(w), said ? { said: said } : {});
  if (rooms_blocked_(w)) return again();
  const s = rooms_standing_(w);
  if (s.how || s.flagged) return again();                      // already in, or already waiting: another code changes nothing
  if (w.mode === 'L' && !w.eligible) return again('real');     // the core team, without a participant's file: don't burn a real code
  const key = 'roomtry:' + w.email;
  if (!bump_(key, ROOMS_TRIES_, ROOMS_TRIES_FOR_, true)) return again('slow');
  const typed = String(code == null ? '' : code).slice(0, 40).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const codes = rooms_tab_('Codes', w.mode), find = () => rooms_codes_(codes).filter(c => c.code === typed)[0];
  // Only a code nobody has used yet needs the lock (everything applicants submit waits on that same lock). A wrong code
  // never does, and neither does a used one, because a code that's been used stays used.
  let row = /^[A-Z0-9]{8}$/.test(typed) ? find() : null;
  if (!row) return again(bump_(key, ROOMS_TRIES_, ROOMS_TRIES_FOR_) ? 'unknown' : 'slow');
  const flags = rooms_tab_('Flags', w.mode), before = rooms_flags_(flags)[w.email];
  if (before) { rooms_ownSet_(w, { flag: before }); return again(); }
  if (!row.used) {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return again('busy');            // the page tries again by itself
    try {
      // Somebody else may have used it a moment ago, so look again now that nobody else can. The flush is what makes this a
      // fresh look: without it Apps Script hands back what it read before the lock, and two people get in on one code.
      SpreadsheetApp.flush();
      row = find();
      if (row && !row.used) {
        const at = Date.now(), put = (name, v) => codes.sh.getRange(row.row, codes.head[name] + 1).setValue(v);
        put('RedeemedBy', w.email); put('RedeemedAt', new Date(at)); put('Status', 'USED');
        SpreadsheetApp.flush();                                // on the Sheet before the lock opens, or the next person reads it as unused
        rooms_ownSet_(w, { used: at });
        return again();
      }
    } finally { lock.releaseLock(); }
    if (!row) return again('unknown');                         // the core team deleted it this very second
  }
  if (row.by === w.email) { rooms_ownSet_(w, { used: row.at || Date.now() }); return again(); }   // their own, from another tab or phone
  const at = Date.now(), line = flags.width.map(() => '');
  line[flags.head.Email] = w.email; line[flags.head.Code] = "'" + typed; line[flags.head.At] = new Date(at);
  flags.sh.appendRow(line);
  rooms_ownSet_(w, { flag: at });
  return again();
}

/** One person's own result, for the few minutes the shared copy may not have it yet. Kept in memory too, in case the cache is down. */
function rooms_own_(w) {
  if (w.own !== undefined) return w.own;
  try { const hit = CacheService.getScriptCache().get('rooms:own:' + w.mode + ':' + w.email); w.own = hit ? JSON.parse(hit) : null; } catch (e) { w.own = null; }
  return w.own;
}
function rooms_ownSet_(w, v) {
  w.own = v;
  try { CacheService.getScriptCache().put('rooms:own:' + w.mode + ':' + w.email, JSON.stringify(v), ROOMS_OWN_); } catch (e) { /* the shared copy catches up in half a minute */ }
}

/* ---------------- the room call Sheet ---------------- */

/** A tab with its columns found by header: { sh, head: { Code: 0, … }, width: [headers] }. */
function rooms_tab_(name, mode) {
  rooms_tab_.book = rooms_tab_.book || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('ROOM_CALL_SHEET_ID'));
  const full = name + (mode === 'R' ? ' (rehearsal)' : ''), sh = rooms_tab_.book.getSheetByName(full);
  if (!sh) throw new Error('The room call Sheet has no "' + full + '" tab. Run setup_sheet there.');
  const width = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(h => String(h).trim()), head = {};
  width.forEach((h, i) => { if (h && !(h in head)) head[h] = i; });
  const need = { Codes: ['Code', 'RedeemedBy', 'RedeemedAt', 'Status'], Flags: ['Email', 'Code', 'At'], Players: ['Token', 'Email', 'Cards'] }[name] || [];
  need.forEach(h => { if (!(h in head)) throw new Error('"' + full + '" has no ' + h + ' column.'); });
  return { sh: sh, head: head, width: width };
}
function rooms_rows_(t) {
  const last = t.sh.getLastRow();
  return last < 2 ? [] : t.sh.getRange(2, 1, last - 1, t.width.length).getValues();
}
const rooms_mail_ = v => String(v == null ? '' : v).trim().toLowerCase();

function rooms_codes_(t) {
  const h = t.head;
  return rooms_rows_(t).map((r, i) => ({ row: i + 2, code: String(r[h.Code]).trim().toUpperCase(), by: rooms_mail_(r[h.RedeemedBy]), at: rooms_when_(r[h.RedeemedAt]),
    used: !!rooms_mail_(r[h.RedeemedBy]) || String(r[h.Status]).trim().toUpperCase() === 'USED' })).filter(c => c.code);
}
function rooms_flags_(t) {
  const out = {};
  rooms_rows_(t).forEach(r => { const e = rooms_mail_(r[t.head.Email]); if (e) out[e] = rooms_when_(r[t.head.At]) || 1; });
  return out;
}

/**
 * The settings, who has used a code and who is flagged: one copy for everybody, refreshed every half minute by whoever
 * comes first while the rest keep using the old one. Codes nobody has used yet are never in it.
 */
function rooms_data_(mode) {
  rooms_data_.memo = rooms_data_.memo || {};
  if (rooms_data_.memo[mode]) return rooms_data_.memo[mode];
  const cache = CacheService.getScriptCache(), key = 'rooms:data:' + mode;
  let old = null;
  try { old = JSON.parse(cache.get(key)); } catch (e) { old = null; }
  const age = old ? (Date.now() - old.made) / 1000 : Infinity;
  if (age < ROOMS_FRESH_) return (rooms_data_.memo[mode] = old);
  if (age < 300) {
    try { if (cache.get(key + ':busy')) return (rooms_data_.memo[mode] = old); cache.put(key + ':busy', '1', 20); } catch (e) { return old; }
  }
  let d;
  try {
    const s = rooms_settings_(), used = {};
    rooms_codes_(rooms_tab_('Codes', mode)).forEach(c => { if (c.by) used[c.by] = c.at || Date.now(); });
    d = { made: Date.now(), openAt: mode === 'R' ? s.rehearsalOpenAt : s.openAt, delay: mode === 'R' ? ROOMS_REHEARSAL_DELAY_ : s.delay, statuses: s.statuses,
      rehearsal: s.rehearsal, start: s.start, ends: s.ends, used: used, flags: rooms_flags_(rooms_tab_('Flags', mode)) };
  } catch (e) {
    activity_('rooms_data', 'Could not read the room call Sheet: ' + (e && e.message), { level: old ? 'WARN' : 'ERROR', page: 'rooms' });
    if (!old) throw new Error('The front desk can\'t find its book right now. Try again in a minute.');
    d = old;
  }
  try { cache.put(key, JSON.stringify(d), ROOMS_KEEP_); cache.remove(key + ':busy'); } catch (e) { /* cache down: read again next time */ }
  return (rooms_data_.memo[mode] = d);
}

/** The Settings tab, read the way the game reads it (settings_ in room-call-api/Code.gs). */
function rooms_settings_() {
  const v = {}, t = rooms_tab_('Settings');
  rooms_rows_(t).forEach(r => { v[String(r[0]).trim().toUpperCase()] = r[1]; });
  const text = k => String(v[k] == null ? '' : v[k]).trim(), num = (k, lo, hi, def) => { const n = Number(text(k)); return text(k) !== '' && Number.isInteger(n) && n >= lo && n <= hi ? n : def; };
  const wait = text('CHEAT_DELAY').match(/^(\d+(?:\.\d+)?)\s*(m|min|mins|minutes?|h|hrs?|hours?|d|days?)?$/i), start = rooms_when_(v.GAME_START);
  return { start: start, ends: start ? start + num('CALL_INTERVAL', 8, 120, 8) * num('MAX_CALLS', 60, 600, 340) * 1000 + num('PAUSED', 0, 600, 0) * 60000 : 0, openAt: rooms_when_(v.OPEN_ALL_AT), rehearsalOpenAt: rooms_when_(v.REHEARSAL_OPEN_ALL_AT),
    delay: wait ? Math.round(Number(wait[1]) * ({ h: 60, d: 1440 }[(wait[2] || 'm')[0].toLowerCase()] || 1) * 60000) : 3600000,
    statuses: (text('ELIGIBLE_STATUSES') || 'ACCEPTED,CONFIRMED').split(',').map(x => x.trim().toUpperCase()).filter(String), rehearsal: /^(on|yes|true|1)$/i.test(text('REHEARSAL')) };
}
/** "2027-01-15 20:00" (Manila) or a real date cell → ms; 0 if blank or not a date. Same rules as when_ in the game. */
function rooms_when_(v) {
  if (v instanceof Date) return isNaN(v) ? 0 : v.getTime();
  const m = String(v == null ? '' : v).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T]+(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?$/i);
  if (!m) return 0;
  const h = m[6] ? Number(m[4]) % 12 + (/pm/i.test(m[6]) ? 12 : 0) : Number(m[4]), ms = Date.UTC(+m[1], m[2] - 1, +m[3], h - 8, +m[5]), back = new Date(ms + 8 * 3600000);
  return h < 24 && m[5] < 60 && back.getUTCMonth() === m[2] - 1 && back.getUTCDate() === +m[3] ? ms : 0;
}

/* ---------------- the Room Call card on Home ---------------- */

/**
 * For home_getContext_: { link, start, ends, openAt, mine, sample } or null (no card): results aren't out, not accepted, no
 * game link yet, or the Sheet isn't set up. Never throws, so it can't take the hub down with it.
 * preview = the core team looking at Home as somebody else (?viewas=): the card opens a practice round, never that person's own link.
 */
function rooms_homeCard_(email, status, released, preview, applicantId) {
  try {
    if (!released || !email || !status || !PropertiesService.getScriptProperties().getProperty('ROOM_CALL_SHEET_ID')) return null;
    const d = rooms_data_('L');
    if (d.statuses.indexOf(String(status).trim().toUpperCase()) < 0) return null;
    const token = rooms_links_()[rooms_mail_(email)];
    if (!token && !preview) return null;
    return { link: ROOMS_GAME_URL_ + (preview ? '?practice=1' : '?t=' + token), start: d.start, ends: d.ends, openAt: d.openAt, mine: rooms_mine_(applicantId, d), sample: !!preview };
  } catch (e) {
    activity_('rooms_homeCard', String(e && e.message), { level: 'WARN', page: 'home' });
    return null;
  }
}
/**
 * { room, bed } once this person has one, else null. The room board knows: roomsboard_mine_(applicantId) in RoomsBoardApi.gs
 * (ROOMS_HANDOVER.md). Nobody can have a room before the game starts, so Home doesn't ask until then.
 */
function rooms_mine_(applicantId, d) {
  const from = Math.min(d.start || Infinity, d.openAt || Infinity);
  if (typeof roomsboard_mine_ !== 'function' || !applicantId || Date.now() < from) return null;
  try {
    const m = roomsboard_mine_(String(applicantId)), text = v => String(v == null ? '' : v).trim().slice(0, 40);
    return m && text(m.room) ? { room: text(m.room), bed: text(m.bed) } : null;
  } catch (e) {
    activity_('rooms_mine', String(e && e.message), { level: 'WARN', page: 'home' });
    return null;
  }
}
/** Everybody's game link token by email (Players tab, leaving out Cards = 0: no longer accepted). One copy for everybody, read again every five minutes. */
function rooms_links_() {
  return shared_('rooms:links2', 300, 1800, () => {
    const t = rooms_tab_('Players', 'L'), h = t.head, out = {};
    rooms_rows_(t).forEach(r => { const e = rooms_mail_(r[h.Email]), k = String(r[h.Token]).trim(); if (e && /^k[a-z0-9]{27}$/.test(k) && r[h.Cards] !== 0) out[e] = k; });
    return out;
  });
}

/* ---------------- when everybody comes at once ---------------- */

/** Is a crowd on its way or already here? From 45 minutes before the game to 30 after it, and the same before signups open to 2 hours after. */
function rooms_rush_() {
  if (!PropertiesService.getScriptProperties().getProperty('ROOM_CALL_SHEET_ID')) return false;
  const d = rooms_data_('L'), now = Date.now(), M = 60000;
  return !!(d.start && now > d.start - 45 * M && now < d.ends + 30 * M) || !!(d.openAt && now > d.openAt - 45 * M && now < d.openAt + 120 * M);
}
/** Called by the 5-minute trigger during a rush: has everything Home and the front desk need waiting in the cache, so page loads don't read a Sheet. */
function rooms_warm_() { rooms_links_(); home_cohort_(); return warmApplicants_(); }
