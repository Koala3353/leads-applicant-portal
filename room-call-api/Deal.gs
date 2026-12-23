/**
 * Deal.gs: the "Room Call" menu in the LEADS room call Sheet, for the core team.
 *   Make tokens   a personal link for everybody accepted. Run it again whenever more people are accepted: it only adds.
 *   Deal cards    the one-time score snapshot, then 1 to 3 cards each. Players who have cards keep them. The one exception is a card
 *                 that can't be played any more (dealt when there were 75 rooms): it gets new numbers, before the game only.
 *   Pause the game, Carry on with the game   for when something goes wrong on the night: everybody's clock stops, and starts again.
 * With Settings › REHEARSAL on ON, everything here works on the "(rehearsal)" tabs and the players are the core team.
 * The portal Sheet and the Participant Tracker are only ever read.
 */
const PAGE_URL = 'https://koala3353.github.io/leads-applicant-portal/room-call/';
const TRACKER = { tab: '[01] AddReq Tracker', headRow: 9, id: 'applicant id', points: 'points' };

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Room Call')
    .addItem('Make tokens', 'make_tokens').addItem('Deal cards', 'deal_cards').addSeparator()
    .addItem('Send me a test invite', 'send_test_invite').addItem('Send Room Call invites', 'send_invites').addSeparator()
    .addItem('Pause the game', 'pause_game').addItem('Carry on with the game', 'carry_on').addSeparator()
    .addItem('Check the setup', 'check_setup').addItem('Reset rehearsal', 'reset_rehearsal').addToUi();
}

/* ---------------- setting up ---------------- */

/** Run once from the editor (safe to run again): makes any missing tab, header or setting. Never changes what's already there. */
function setup_sheet() {
  const P = PropertiesService.getScriptProperties();
  if (!P.getProperty('SHEET_ID')) P.setProperty('SHEET_ID', SpreadsheetApp.getActiveSpreadsheet().getId());
  const ss = book_(), look = r => r.setFontWeight('bold').setBackground('#0b1f4b').setFontColor('#ffffff');
  ss.setSpreadsheetTimeZone('Asia/Manila');
  let sh = ss.getSheetByName('Settings');
  if (!sh) {
    sh = ss.insertSheet('Settings', 0);
    look(sh.getRange(1, 1, 1, 3).setValues([['Setting', 'Value', 'What it does']])); sh.setFrozenRows(1);
    sh.setColumnWidth(1, 210); sh.setColumnWidth(2, 200); sh.setColumnWidth(3, 620);
  }
  const have = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]).trim().toUpperCase()) : [];
  SETTINGS.filter(s => have.indexOf(s[0]) < 0).forEach(s => {
    const at = sh.getLastRow() + 1;
    sh.getRange(at, 2).setNumberFormat('@');   // text, so "2027-01-15 20:00" stays exactly as typed
    sh.getRange(at, 1, 1, 3).setValues([[s[0], s[1], s[2]]]);
    if (s[0] === 'REHEARSAL') sh.getRange(at, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['OFF', 'ON'], true).build());
  });
  ['L', 'R'].forEach(mode => Object.keys(TABS).forEach(name => {
    const full = name + (mode === 'R' ? REHEARSAL_TAG : ''), want = TABS[name];
    let t = ss.getSheetByName(full);
    if (!t) { t = ss.insertSheet(full, ss.getNumSheets()); look(t.getRange(1, 1, 1, want.length).setValues([want])); t.setFrozenRows(1); if (mode === 'R') t.setTabColor('#999999'); return; }
    const old = head_(t), miss = want.filter(h => old.indexOf(h) < 0);
    if (miss.length) look(t.getRange(1, old.length + 1, 1, miss.length).setValues([miss]));
  }));
  // looks only: times show the seconds (who used a code first can come down to them), and emails fit
  ['L', 'R'].forEach(mode => Object.keys(TABS).forEach(name => {
    const t = tab_(name, mode);
    head_(t).forEach((h, i) => {
      if (/At$/.test(h)) { t.getRange(2, i + 1, t.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss'); t.setColumnWidth(i + 1, 150); }
      if (/^(Email|EarnedBy|RedeemedBy|Token)$/.test(h)) t.setColumnWidth(i + 1, 250);
    });
  }));
  SpreadsheetApp.flush();
  console.log('Ready: ' + ss.getName() + '. Next: Script Properties PORTAL_SHEET_ID and TRACKER_SHEET_ID, then Settings.');
}

/* ---------------- the menu ---------------- */

function make_tokens() {
  menu_('Make tokens', (mode, s) => {
    const people = mode === 'R' ? coreTeam_() : applicants_().filter(a => s.ELIGIBLE_STATUSES.indexOf(a.status) >= 0 && a.email && a.id);
    if (!people.length) return mode === 'R' ? 'The portal Sheet has no emails in its Admins tab.' : 'Nobody has the status ' + s.ELIGIBLE_STATUSES.join(' or ') + ' yet.';
    const sh = tab_('Players', mode), head = head_(sh), rows = rows_(sh), col = h => head.indexOf(h) + 1;
    const byId = {}, byMail = {}; rows.forEach(r => { byId[id_(r.ApplicantID)] = r; byMail[email_(r.Email)] = r; });
    const has = {}; rows_(tab_('Cards', mode)).forEach(r => { has[r.Token] = (has[r.Token] || 0) + 1; });
    const won = readWon_(tab_('Codes', mode)).by, fresh = [], seen = {}, note = [];
    let back = 0, out = 0;
    people.forEach(p => {
      const r = byId[id_(p.id)] || byMail[p.email];
      if (r) {
        seen[r._row] = 1;
        if (String(r.Cards).trim() === '0') { sh.getRange(r._row, col('Cards')).setValue(has[r.Token] || ''); back++; }   // accepted again
        if (email_(r.Email) !== p.email && !won[email_(r.Email)]) { sh.getRange(r._row, col('Email')).setValue(text_(p.email)); note.push(p.id + ' has a new email.'); }
        return;
      }
      byId[id_(p.id)] = byMail[p.email] = { _row: -1 };   // the same person listed twice gets one line
      fresh.push(p);
    });
    // no longer accepted: the row stays, their link stops working
    if (mode === 'L') rows.forEach(r => { if (!seen[r._row] && String(r.Cards).trim() !== '0' && String(r.Token).trim()) { sh.getRange(r._row, col('Cards')).setValue(0); out++; } });
    if (fresh.length) {
      const at = sh.getLastRow() + 1, start = mode === 'R' ? 'r' : 'k';
      const make = p => { const o = { Token: start + random_(TOKEN_ABC, 27), Email: p.email, ApplicantID: p.id }; return head.map(h => o[h] ? text_(o[h]) : ''); };
      if (at + fresh.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), at + fresh.length - 1 - sh.getMaxRows());
      sh.getRange(at, 1, fresh.length, head.length).setValues(fresh.map(make));
    }
    refresh_(mode);
    return [plural_(fresh.length, 'new player') + ' added. ' + plural_(people.length, 'player') + ' in total.',
      back ? plural_(back, 'player') + ' accepted again, so their link works again.' : '',
      out ? plural_(out, 'player') + ' no longer accepted, so their link is off (Cards = 0).' : '',
      note.join(' '), fresh.length || back ? 'Next: Deal cards.' : ''];
  });
}

function deal_cards() {
  menu_('Deal cards', (mode, s) => {
    const sh = tab_('Players', mode), head = head_(sh), all = rows_(sh).filter(r => TOKEN.test(String(r.Token).trim()) && String(r.Cards).trim() !== '0');
    if (!all.length) return 'There are no players yet. Run Make tokens first.';
    const cs = tab_('Cards', mode), old = rows_(cs), has = {}; old.forEach(r => { has[r.Token] = (has[r.Token] || 0) + 1; });
    const isNew = r => String(r.Cards).trim() === '', due = all.filter(isNew), redone = redeal_(mode, cs, old);
    if (redone == null) return null; if (redone.stop) return redone.stop;
    if (!due.length) return redone.text || 'Everybody already has their cards. Cards never change once they are dealt.';
    if (!ask_('Deal cards' + (mode === 'R' ? ' (rehearsal)' : ''), 'This takes the score snapshot and deals cards to ' + plural_(due.length, 'player') + '. It can\'t be redone for them later. Go ahead?')) return null;

    const score = mode === 'R' ? madeUp_(all) : scores_(all);
    const ranked = rank_(all.map(r => { const x = score[id_(r.ApplicantID)]; return { row: r, points: x.points, referrals: x.referrals, matched: x.matched }; }));
    const taken = {}; old.forEach(r => { const n = numbers_(r.Numbers); if (n) taken[n.join(',')] = 1; });
    const cards = []; let count = { 1: 0, 2: 0, 3: 0 };
    ranked.filter(x => isNew(x.row)).forEach(x => {
      if (has[x.row.Token]) x.cards = has[x.row.Token];   // a deal that was cut off halfway: keep what was written
      else for (let n = 1; n <= x.cards; n++) cards.push({ Token: x.row.Token, CardNo: n, Numbers: newCard_(taken) });
      count[x.cards]++;
    });
    if (cards.length) {   // the cards first, the Players row after: if this stops in between, running it again finishes the job
      const ch = head_(cs), at = cs.getLastRow() + 1;
      if (at + cards.length - 1 > cs.getMaxRows()) cs.insertRowsAfter(cs.getMaxRows(), at + cards.length - 1 - cs.getMaxRows());
      cs.getRange(at, 1, cards.length, ch.length).setValues(cards.map(c => ch.map(h => typeof c[h] === 'string' ? text_(c[h]) : c[h] == null ? '' : c[h])));
      SpreadsheetApp.flush();
    }
    ranked.filter(x => isNew(x.row)).forEach(x => {
      const o = { AddReqPoints: x.points, Referrals: x.referrals, Rank: x.rank, Cards: x.cards };
      Object.keys(o).forEach(h => { const c = head.indexOf(h) + 1; if (c) sh.getRange(x.row._row, c).setValue(o[h]); });
    });
    const lost = ranked.filter(x => isNew(x.row) && !x.matched).map(x => String(x.row.ApplicantID));
    if (lost.length) console.warn('Not in the AddReq Tracker, dealt 1 card: ' + lost.join(', '));
    const high = ranked.filter(x => x.points > ADDREQ_MOST).map(x => String(x.row.ApplicantID));
    let when = '';
    if (mode === 'R') when = rehearsalTimes_(s);
    refresh_(mode);
    return [redone.text, plural_(due.length, 'player') + ' dealt: ' + count[3] + ' with 3 cards, ' + count[2] + ' with 2, ' + count[1] + ' with 1.',
      lost.length ? 'Not found in the AddReq Tracker, so they got 1 card: ' + lost.join(', ') + '.' : '',
      high.length ? 'More than ' + ADDREQ_MOST + ' points, worth a look in the tracker: ' + high.join(', ') + '.' : '', when];
  });
}

/**
 * Cards from before there were 100 rooms: the same players keep the same number of cards, points and place, and only the
 * numbers on them are new. null = they said no.
 */
function redeal_(mode, cs, old) {
  const bad = old.filter(r => TOKEN.test(String(r.Token).trim()) && !numbers_(r.Numbers)); if (!bad.length) return { text: '' };
  const g = game_(mode); if (g && g.start && Date.now() >= g.start) return { stop: plural_(bad.length, 'card') + ' can\'t be played, and the game has already started, so nothing was changed. Set a new GAME_START first.' };
  const who = {}; bad.forEach(r => { who[r.Token] = 1; });
  if (!ask_('Deal cards' + (mode === 'R' ? ' (rehearsal)' : ''), plural_(bad.length, 'card') + ' from before the rooms went up to ' + BALLS + ' can\'t be played any more. This puts new numbers on them, for ' + plural_(Object.keys(who).length, 'player') + '. How many cards they have, their points and their places stay the same. Go ahead?')) return null;
  const taken = {}; old.forEach(r => { const n = numbers_(r.Numbers); if (n) taken[n.join(',')] = 1; });
  bad.forEach(r => { r.Numbers = newCard_(taken); });
  const col = head_(cs).indexOf('Numbers') + 1, first = old[0]._row; cs.getRange(first, col, old.length, 1).setValues(old.map(r => [text_(String(r.Numbers))])); refresh_(mode);
  return { text: plural_(bad.length, 'card') + ' got new numbers, for ' + plural_(Object.keys(who).length, 'player') + '.' };
}

/* ---------------- on the night ---------------- */

function pause_game() {
  menu_('Pause the game', mode => {
    const no = clock_(mode, (g, live, last) => live || (last && !last[1] ? 'It\'s already paused. Use Carry on with the game to start it again.' : null)); if (no) return no;
    if (!ask_('Pause the game', 'The calling stops in about ' + STOP.notice / 1000 + ' seconds, for everybody at once, and stays stopped until you use Carry on with the game. Nobody loses a room or a circle, and anybody with a finished plan can still call it in. Go ahead?')) return null;
    return clock_(mode, (g, live, last, now) => {
      if (live) return live; if (last && !last[1]) return 'Somebody else just paused it.'; const from = Math.max(now + STOP.notice, last ? last[1] : 0);
      if (played_(g, from) >= g.max * g.every * 1000) return 'The game ends before a pause could start, so nothing was changed.';
      pauses_(mode, g, (g.holds || []).concat([[from, 0]])); return 'The calling stops in ' + Math.round((from - now) / 1000) + ' seconds. Use Carry on with the game when you\'re ready.';
    });
  });
}
function carry_on() {
  menu_('Carry on with the game', mode => clock_(mode, (g, live, last, now) => {
    if (!last || last[1]) return last && now < last[1] ? 'It starts again by itself in ' + Math.ceil((last[1] - now) / 1000) + ' seconds.' : 'The game isn\'t paused.';
    pauses_(mode, g, g.holds.slice(0, -1).concat([[last[0], now + STOP.back]])); return 'The calling starts again in ' + STOP.back / 1000 + ' seconds, from the room where it stopped.';
  }));
}
/** The clock as it stands, read with the claims lock held. what(game, why it can't be paused or '', the last pause, now) */
function clock_(mode, what) {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(15000)) throw new Error('The game is busy. Try again in a few seconds.');
  try {
    forget_('g' + mode); const g = game_(mode), now = Date.now(); if (!g) throw new Error('The game is busy. Try again in a few seconds.');
    const phase = phase_(g, readWon_(tab_('Codes', mode)), now).phase, holds = g.holds || [];
    return what(g, phase === 'soon' ? 'The game hasn\'t started, so there\'s nothing to pause. To move it, change ' + (mode === 'R' ? 'REHEARSAL_START' : 'GAME_START') + ' in Settings.' : phase === 'over' ? 'The game is already over.' : '', holds[holds.length - 1], now);
  } finally { lock.releaseLock(); }
}

/** Clears the rehearsal tabs and nothing else. */
function reset_rehearsal() {
  menu_('Reset rehearsal', () => {
    if (!ask_('Reset rehearsal', 'This clears every row in the five "(rehearsal)" tabs. The real players, cards, codes and flags are not touched. Go ahead?')) return null;
    Object.keys(TABS).forEach(name => {
      const sh = tab_(name, 'R'); if (sh.getName().slice(-REHEARSAL_TAG.length) !== REHEARSAL_TAG) throw new Error('Refused: ' + sh.getName() + ' is not a rehearsal tab.');
      if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
    });
    set_('REHEARSAL_START', ''); set_('REHEARSAL_OPEN_ALL_AT', '');
    PropertiesService.getScriptProperties().deleteProperty('GAME_R');
    SpreadsheetApp.flush();
    ['r', 'k', 'g', 'w', 's', 'b', 'n'].forEach(k => forget_(k + 'R'));
    return 'The rehearsal is empty again. Run Make tokens to start another, or set REHEARSAL to OFF.';
  });
}

/** Everything worth knowing before game day, in one box. Changes nothing. */
function check_setup() {
  menu_('Check the setup', (mode, s) => {
    const P = PropertiesService.getScriptProperties(), now = Date.now(), fix = [], ok = [], live = mode === 'L';
    const opens = (k, what) => { try { const id = P.getProperty(k); if (!id) return fix.push('Script Property ' + k + ' is empty.'); what(SpreadsheetApp.openById(id)); } catch (err) { fix.push(k + ': ' + (err.message || err)); } };
    opens('PORTAL_SHEET_ID', () => { ok.push(applicants_().filter(a => s.ELIGIBLE_STATUSES.indexOf(a.status) >= 0).length + ' accepted in the portal Sheet'); });
    opens('TRACKER_SHEET_ID', () => { ok.push(Object.keys(points_()).length + ' people in the AddReq Tracker'); });
    s.bad.forEach(k => fix.push('Settings › ' + k + ' can\'t be read, so it is being ignored.'));
    const start = live ? s.GAME_START : s.REHEARSAL_START, open = live ? s.OPEN_ALL_AT : s.REHEARSAL_OPEN_ALL_AT;
    const g = game_(mode), stops = (g && g.holds) || [], end = g && g.start ? g.start + g.every * g.max * 1000 + stops.reduce((ms, h) => ms + (h[1] || now) - h[0], 0) : 0;
    if (stops.some(h => !h[1])) fix.push('The game is paused. Use Carry on with the game to start it again.'); else if (stops.length) ok.push('Paused ' + plural_(stops.length, 'time') + ', ' + plural_(Math.round(stops.reduce((ms, h) => ms + h[1] - h[0], 0) / 60000), 'minute') + ' in all');
    if (!start) fix.push((live ? 'GAME_START' : 'REHEARSAL_START') + ' is empty.'); else ok.push('Game: ' + when_text_(start) + ', ' + g.max + ' turns of ' + g.every + ' seconds, at most ' + Math.round(g.every * g.max / 60) + ' minutes. Shape to circle: ' + g.shape);
    if (start && start < now) fix.push('The start time has passed.');
    if (!open) fix.push((live ? 'OPEN_ALL_AT' : 'REHEARSAL_OPEN_ALL_AT') + ' is empty, so nobody without a code can get in.');
    else { ok.push('Signups open to all: ' + when_text_(open)); if (end && open < end) fix.push('Signups open to everybody before the game can end, so codes would be worth nothing.'); }
    const players = rows_(tab_('Players', mode)).filter(r => String(r.Cards).trim() !== '0'), none = players.filter(r => String(r.Cards).trim() === '').length, won = readWon_(tab_('Codes', mode)).n;
    ok.push(plural_(players.length, 'player') + ', ' + plural_(players.filter(r => r.InviteSentAt).length, 'invite') + ' sent, ' + plural_(won, 'code') + ' earned');
    if (!players.length) fix.push('No players yet: run Make tokens.'); else if (none) fix.push(plural_(none, 'player') + ' without cards: run Deal cards.');
    if (g && won >= g.winners) fix.push('All ' + g.winners + ' codes have been earned. For another game, raise WINNER_COUNT.');
    if (g && players.length && g.winners >= players.length) fix.push('There are as many codes as players, so everybody could win.');
    return ['TO FIX' + (fix.length ? '' : ': nothing'), fix.map(x => '• ' + x).join('\n'), 'AS IT STANDS' + (live ? '' : ' (rehearsal)'), ok.map(x => '• ' + x).join('\n')];
  });
}

/* ---------------- scores and ranks ---------------- */

/**
 * list: [{ points, referrals, matched }] → adds rank and cards. Add reqs and referrals are ranked separately (ties share
 * the better place), the two places are averaged, and that average is ranked again. Top third 3 cards, middle 2, the rest 1.
 * Anybody the tracker doesn't know isn't ranked and gets 1.
 */
function rank_(list) {
  const pool = list.filter(x => x.matched), n = pool.length;
  const place = (vals, better) => vals.map(v => 1 + vals.filter(w => better(w, v)).length);
  const a = place(pool.map(x => x.points), (w, v) => w > v), b = place(pool.map(x => x.referrals), (w, v) => w > v);
  const r = place(a.map((x, i) => (x + b[i]) / 2), (w, v) => w < v);
  pool.forEach((x, i) => { x.rank = r[i]; x.cards = r[i] <= Math.ceil(n / 3) ? 3 : r[i] <= Math.ceil(2 * n / 3) ? 2 : 1; });
  list.forEach(x => { if (!x.matched) { x.rank = ''; x.cards = 1; } });
  return list;
}
function scores_(all) {
  const pts = points_(), refs = {}, out = {};
  applicants_().forEach(a => { if (a.by && a.status !== 'WITHDRAWN') refs[a.by] = (refs[a.by] || 0) + 1; });   // the same rule as referralMap_ (Referrals.gs)
  all.forEach(r => { const k = id_(r.ApplicantID), there = Object.prototype.hasOwnProperty.call(pts, k); out[k] = { points: there ? pts[k] : 0, referrals: refs[k] || 0, matched: there }; });
  return out;
}
/** A rehearsal deals from made-up scores, so the core team sees all three card counts. */
function madeUp_(all) { const out = {}; all.forEach((r, i) => { out[id_(r.ApplicantID)] = { points: Math.max(0, ADDREQ_MOST - i * 2), referrals: Math.max(0, 5 - i), matched: true }; }); return out; }

/** The add req tracker: { APPLICANT ID: points }. Columns by the header text in row 9, and only the first table (there's a leaderboard to its right). */
function points_() {
  const sh = other_('TRACKER_SHEET_ID').getSheetByName(TRACKER.tab); if (!sh) throw new Error('The tracker has no tab called ' + TRACKER.tab);
  const last = sh.getLastRow(), v = last < TRACKER.headRow ? [] : sh.getRange(TRACKER.headRow, 1, last - TRACKER.headRow + 1, sh.getLastColumn()).getValues();
  const head = (v[0] || []).map(h => String(h).replace(/\s+/g, ' ').trim().toLowerCase()), id = head.indexOf(TRACKER.id), end = head.findIndex((h, i) => i > id && (!h || h === TRACKER.id));   // the first table stops at a blank header
  const pt = head.slice(0, end < 0 ? head.length : end).indexOf(TRACKER.points, id + 1);
  if (id < 0 || pt < 0) throw new Error('Row ' + TRACKER.headRow + ' of ' + TRACKER.tab + ' needs the headers "Applicant ID" and "Points".');
  const out = {};
  v.slice(1).forEach(r => { const k = id_(r[id]); if (k) out[k] = (out[k] || 0) + (Number(r[pt]) || 0); });   // one row a person or one row a task: both add up
  return out;
}
/** The portal's Applicants tab, only the columns the game needs. */
function applicants_() {
  const sh = other_('PORTAL_SHEET_ID').getSheetByName('Applicants'); if (!sh) throw new Error('The portal Sheet has no Applicants tab.');
  const head = head_(sh), need = ['ApplicantID', 'Email', 'Status', 'ReferrerID'], miss = need.filter(h => head.indexOf(h) < 0);
  if (miss.length) throw new Error('The Applicants tab is missing: ' + miss.join(', '));
  return rows_(sh).filter(r => String(r.ApplicantID).trim()).map(r => ({ id: String(r.ApplicantID).trim(), email: email_(r.Email), status: String(r.Status).trim().toUpperCase(), by: id_(r.ReferrerID),
    nick: String(r.Nickname || '').trim() || String(r.FullName || '').replace(/^[^,]*,\s*/, '').trim() }));
}
/** Rehearsal players: the emails in the portal's Admins tab. */
function coreTeam_() {
  const sh = other_('PORTAL_SHEET_ID').getSheetByName('Admins'); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => email_(r[0])).filter((e, i, a) => /^\S+@\S+\.\S+$/.test(e) && a.indexOf(e) === i)
    .map((e, i) => ({ email: e, id: 'CORE-' + String(i + 1).padStart(2, '0') }));
}
function other_(key) { const id = PropertiesService.getScriptProperties().getProperty(key); if (!id) throw new Error('Script Property ' + key + ' is empty (Extensions › Apps Script › Project Settings).'); return SpreadsheetApp.openById(id); }
function id_(v) { return String(v == null ? '' : v).trim().toUpperCase(); }

/* ---------------- cards ---------------- */

/** One card nobody else has: five from each column (L 1-20, E 21-40, A 41-60, D 61-80, S 81-100), 0 in the middle. */
function newCard_(taken) {
  for (;;) {
    const cols = [0, 1, 2, 3, 4].map(c => shuffle_(Array.from({ length: COLUMN }, (_, i) => c * COLUMN + i + 1)).slice(0, 5));
    const n = Array.from({ length: PER_CARD }, (_, i) => i === FREE ? 0 : cols[i % 5][Math.floor(i / 5)]).join(',');
    if (!taken[n]) { taken[n] = 1; return n; }
  }
}

/* ---------------- odds and ends ---------------- */

/** Every menu item runs through here: one at a time, on the right tabs, and whatever happens is said in plain words. */
function menu_(title, fn) {
  copy_.memo = {}; get_.ahead = null; book_.open = null;
  const lock = LockService.getDocumentLock() || LockService.getScriptLock();
  if (!lock.tryLock(2000)) return say_(title, 'Somebody else is running something from this menu. Try again in a minute.');
  try {
    const s = settings_(), out = fn(s.REHEARSAL ? 'R' : 'L', s);
    if (out) say_(title + (s.REHEARSAL ? ' (rehearsal)' : ''), [].concat(out).filter(Boolean).join('\n\n'));
  } catch (err) { console.error(err && err.stack || err); say_(title, 'That didn\'t work: ' + (err && err.message || err)); }
  finally { lock.releaseLock(); }
}
/** New rows count at once: the fresh copies replace the old ones, so nobody playing has to wait for them. */
function refresh_(mode) { SpreadsheetApp.flush(); put_('r' + mode, readRoster_(mode)); put_('k' + mode, readCards_(mode)); }
/** Three minutes to get everybody's phones out, then a fast game, and signups for all a few minutes after the latest it can end. */
function rehearsalTimes_(s) {
  if (s.REHEARSAL_START > Date.now()) return 'The rehearsal starts ' + when_text_(s.REHEARSAL_START) + '.';
  const start = Math.ceil((Date.now() + 180000) / 60000) * 60000, open = start + Math.ceil((REHEARSAL.every * REHEARSAL.max * 1000 + 300000) / 60000) * 60000, f = t => Utilities.formatDate(new Date(t), 'Asia/Manila', 'yyyy-MM-dd HH:mm');
  set_('REHEARSAL_START', f(start)); set_('REHEARSAL_OPEN_ALL_AT', f(open));
  return 'The rehearsal starts at ' + f(start).slice(11) + ' and signups open to all at ' + f(open).slice(11) + '. Both are in Settings if you want other times.';
}
function set_(key, v) { const sh = book_().getSheetByName('Settings'), at = find_(sh, ['Setting'], 'Setting', key); if (at) sh.getRange(at, 2).setNumberFormat('@').setValue(v); }
function when_text_(ms) { return Utilities.formatDate(new Date(ms), 'Asia/Manila', 'EEEE, MMMM d, h:mm a'); }
function plural_(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
function say_(title, text) { try { const ui = SpreadsheetApp.getUi(); ui.alert(title, text, ui.ButtonSet.OK); } catch (err) { console.log(title + '\n' + text); } }
/** Yes or no. Without a Sheet window to ask in (run from the editor), the answer is no. */
function ask_(title, text) { try { const ui = SpreadsheetApp.getUi(); return ui.alert(title, text, ui.ButtonSet.YES_NO) === ui.Button.YES; } catch (err) { console.log('Run this from the Sheet\'s Room Call menu, so it can ask first.'); return false; } }
