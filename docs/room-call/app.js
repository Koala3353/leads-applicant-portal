/* Eyes on LEADS: Room Call. Pick up → see how many floor plans you get and why → wait on the line → circle the rooms that get called → once the shaded ones make a whole key, call it in → a key with a code on it.
   The service (room-call-api/) decides everything that matters: which rooms have been called, what is on a card, who has won. This page only
   draws it, and slows down anybody who guesses. No libraries. Everything from the service goes in with textContent. */
import { Hall, Bedside, Door, ringing } from './corridor.js';
import { sound } from './sound.js';
import { practice } from './practice.js';
import { SHAPES, FREE, holds, roomsOf } from './rules.js';
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const API = LOCAL ? '/mock' : 'https://script.google.com/macros/s/AKfycbynnrNPgAdya7UDd3buB9DA10A-O0k-EkqYZuSHdcouthlxz5ZJElH7gNGCqPE__b2m/exec';   // room-call-api's one deployment (its /exec link): update it, never make a new one
/* The fonts come in behind the page, so a slow font server never leaves anybody looking at nothing */
const type = new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = l.onerror = ok; l.href = 'https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600&family=Reenie+Beanie&family=Special+Elite&family=VT323&display=swap'; document.head.append(l); }).then(() => document.fonts && document.fonts.load('40px Anton', '2627')).catch(() => {});
const Q = new URLSearchParams(location.search), TOKEN = (Q.get('t') || '').trim(), LETTERS = 'LEADS', TIMEOUT = 20000, HOLD = 3000, PAST = 4, SPARE = 8500, KEEP = 'leads-room-';
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const svg = (tag, at, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };
const say = t => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = t; }, 60); };
const buzz = p => { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); };   // Android only
const wait = ms => new Promise(r => setTimeout(r, ms)), name = n => LETTERS[Math.floor((n - 1) / 15)] + n, many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
const when = ms => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric' }).format(ms) + ' at ' + new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }).format(ms).replace(/\s/g, ' ');

/* What the voice says after a room. Every fourth one is about somebody at the door, because every fourth time there is (corridor.js) */
const SAID = ['The lamp in there is still warm.', 'Somebody left a tap running.', 'That one. Don\'t knock.', 'I can see feet under the door.', 'It\'s been empty since June, or it\'s supposed to be.', 'There\'s a tray outside with two cups on it.', 'The television\'s on with the sound off.', 'Somebody\'s standing right behind that door.',
  'That door was shut a minute ago.', 'The bed\'s made. The pillow isn\'t.', 'They asked for a room without a mirror.', 'Wait, somebody\'s home.', 'The curtain in there just moved.', 'Housekeeping won\'t go in that one.', 'You\'d like the view from there.', 'There\'s a shadow under that door.', 'Whoever has that one paid in coins.', 'The phone in there has been off the hook all night.', 'I walked past it twice before I saw it.', 'Somebody is listening at that one.',
  'They checked in with no bags.', 'I\'d remember that number if I were you.', 'It\'s two doors down from yours.', 'Somebody in there just stopped walking.', 'The key for that one never came back.', 'The clock in there runs a little fast.', 'It smells like rain in there.', 'Don\'t look now, but that one\'s awake.', 'The wallpaper in there is newer than the wall.', 'Somebody in there is still up.'];
const AGAIN = ['Yes, that one again.', 'We\'re back at that door.', 'You\'ve heard that one before.', 'They\'re calling down a second time.', 'It keeps coming up tonight.'], PAIR = ['Take both of them down.', 'They\'re talking over each other.', 'Try to keep up.', 'I heard both, so circle both.'];
const ROWS = ['top row', 'second row', 'middle row', 'fourth row', 'bottom row'];
/* What the voice says when something happens, and the word that gets stamped on the picture */
const HAPPENS = {
  W: () => ['Hold on, housekeeping is on the way up. If you have the whole ' + shape().name + ', call it in now.', 'Housekeeping'],
  C: k => ['They wiped the ' + ROWS[k] + '. Those rooms have to be called again.', 'Row wiped'],
  O: k => ['Somebody left a door open: ' + ROWS[Math.floor(k / 5)] + ', under ' + LETTERS[k % 5] + '. ' + (cards.length > 1 ? 'It\'s yours on every floor plan.' : 'That one\'s yours.'), 'Open door'],
  T: () => ['The lines are crossed. I\'m getting two rooms at a time, so listen closely.', 'Crossed lines'],
  L: () => ['Last call. It\'s two rooms at a time until the end, and housekeeping has gone home.', 'Last call']
};

/* ---------- talking to the service ---------- */
async function net(o) {   // the answer, or null when nothing usable came back
  if (!API) return { ok: false, code: 'nowhere' };
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), TIMEOUT), sent = Date.now();
  try {
    const r = await fetch(API, { method: 'POST', body: JSON.stringify(o), signal: stop.signal, credentials: 'omit', cache: 'no-store' }), j = JSON.parse(await r.text()), took = Date.now() - sent;   // no headers: a plain request needs no permission check first
    if (j && j.now && took <= best * 1.5) { best = Math.min(best, took); skew = j.now - (Date.now() - took / 3); }   // the service's clock, from the quickest answers
    return j && typeof j === 'object' ? j : null;
  } catch (e) { return null; } finally { clearTimeout(t); }
}
let skew = 0, best = 1e9, ask = net, run = 0, drill = false;   // run goes up when we switch between the real game and practice, so late answers get dropped
const now = () => Date.now() + (drill ? 0 : skew);

/* ---------- what we know ---------- */
let S = null, file = '', score = null, told = false, cards = [], marks = [], game = '', view = 'gate', picked = false, timer = 0, miss = 0, holdTo = 0, calling = false, asking = false, shown = 0, bell = 0, left = -1, stand = [], doors = new Set(), saved = [];
const shape = () => SHAPES[S && S.shape] || SHAPES.KEY;
const key = () => KEEP + TOKEN.slice(0, 9) + '-' + game;
function keep() { if (drill || !game) return; try { localStorage.setItem(key(), JSON.stringify({ marks: marks.map(m => [...m]), hold: holdTo, code: S && S.code || '' })); } catch (e) { /* private window: it lasts as long as the page */ } }
function recall() {
  marks = cards.map(() => new Set()); saved = []; holdTo = 0; if (drill) return;
  try {
    const s = JSON.parse(localStorage.getItem(key())); if (s) { marks = cards.map((c, i) => new Set((s.marks[i] || []).filter(n => c.includes(n)))); holdTo = Math.min(Number(s.hold) || 0, Date.now() + HOLD); }
    Object.keys(localStorage).filter(k => k.startsWith(KEEP + TOKEN.slice(0, 9) + '-') && k !== key()).forEach(k => localStorage.removeItem(k));   // an older game's circles
  } catch (e) { /* nothing kept */ }
}
addEventListener('storage', e => { if (!drill && game && e.key === key() && view === 'game') { recall(); settle(); } });   // the same link open twice

/* ---------- the loop: ask, take in the answer, wait 4 to 5 seconds, ask again ---------- */
async function beat() {
  if (asking) return; clearTimeout(timer); asking = true; const mine = run;
  const r = await ask({ do: S && S.game === game && cards.length ? 'poll' : 'open', t: TOKEN });
  asking = false; if (mine !== run) return beat();
  take(r); again();
}
function again(ms = pace()) { clearTimeout(timer); if (ms != null) timer = setTimeout(beat, ms); }
function pace() {
  if (view === 'dead' || (S && (S.code || S.phase === 'over'))) return null;   // nothing more to hear
  if (miss) return Math.min(20000, 2500 * 2 ** Math.min(miss, 3)) * (.7 + Math.random() * .6);
  if (!S || S.phase === 'live') return (document.hidden ? 15000 : cards.length ? 4000 : 9000) + Math.random() * 1000;
  const left = S.start ? S.start - now() : Infinity; return left > 75000 ? Math.min(left - 40000, 60000 + Math.random() * 20000) : Math.max(1200, Math.min(left, 25000)) + Math.random() * 2500;   // before the game: once a minute, then right after it starts
}
function take(r) {
  if (!r || (!r.ok && r.code !== 'token' && r.code !== 'nowhere')) { miss++; if (!S && miss > 3 && picked) dead('lost'); else if (miss > 1) note('The line is breaking up. I\'m still here, so keep circling while it comes back.'); return; }
  if (miss) { miss = 0; note(''); }
  if (!r.ok) return dead(r.code);
  const dealt = r.cards && r.cards.length !== cards.length; if (r.file) file = r.file; if (r.cards) { cards = r.cards; score = r.score || null; }
  S = r; if (r.game !== game) { game = r.game; recall(); shown = 0; left = -1; hall.reset(); build(); } else if (dealt) { recall(); build(); if (!drill) told = false; }   // handed out while they were waiting: show them what they got
  document.querySelectorAll('.file').forEach(n => { n.textContent = drill ? 'Practice' : 'File ' + file; });
  if (view === 'dead') { view = 'gate'; }
  if (picked) stage(); else gateNote();
}
/** the right screen for what we know */
function stage() {
  if (!S) return go('lobby'), lobby();
  if (S.code) return finish(true);
  if (S.phase === 'over') return finish(false);
  if (S.phase === 'live' && cards.length) { if (view !== 'game') { go('game'); if (!drill) awake(); } return rooms(); }
  if (drill) { if (view !== 'game') go('game'); return rooms(); }
  if (S.phase === 'soon' && !told) return go('bill'), bill();
  go('lobby'); lobby();
}
function go(v) {
  if (view === v) return; view = v; for (const id of ['gate', 'bill', 'lobby', 'game', 'end', 'dead']) $(id).hidden = id !== v;
  document.body.classList.toggle('playing', v === 'game'); sound.hang(); sound.pulse(0); bedside.stop(); door.stop(); hall.stop(); hall2.stop(); if (v === 'game') hall.play(); if (v === 'end') hall2.play();
  scrollTo(0, 0); $(v + '-h').focus({ preventScroll: true }); if (v === 'lobby' || v === 'bill') sound.music('lobby'); if (v === 'game') sound.music('game'); if (v === 'dead') sound.music('');
}

/* ---------- picking up ---------- */
const bedside = new Bedside($('bedside')), hall = new Hall($('hall')), hall2 = new Hall($('hall2')), door = new Door($('doors'), () => ringing(bedside.now));
$('sound').onclick = () => { sound.set(!sound.on, true); chip(); if (sound.on) hear(); gateNote(); };
/** The phone rings out loud as soon as the browser allows it: right away for some, for most at the first tap or key anywhere on the page. */
async function hear() {
  const no = () => view !== 'gate' || picked || sound.muted || sound.call; if (no() || !await sound.allowed() || no()) return;
  sound.set(true); chip(); bedside.t0 = performance.now(); sound.phone(() => bedside.now, () => { if (!calm.matches) buzz([850, 300, 850]); }, inside); gateNote();   // from the top of a ring, so the picture and the bell start together
}
/** The page's loading screen, and the reason the phone can be heard: a walk down the hall, then a door. Browsers keep a page quiet until somebody taps it,
    so opening the door is that tap. If they've turned the sound off, or the browser already lets us, nobody has to tap: the door opens by itself. */
let inside = false;
async function arrive() {
  bedside.play(); door.play(); $('gate').classList.add('shut'); $('gate-in').inert = true; gateNote(); hear(); const free = sound.muted ? Promise.resolve(true) : sound.allowed();
  const ready = Promise.all([type, new Promise(r => { if (bedside.hall.complete) r(); else bedside.hall.addEventListener('load', r), bedside.hall.addEventListener('error', r); })]);
  await Promise.all([wait(calm.matches ? 0 : 1500), Promise.race([ready, wait(5000)])]); await door.arrive(); if (inside || view !== 'gate') return;
  if (await free) { await wait(calm.matches ? 0 : 900); return enter(); }
  $('door-s').hidden = true; $('door-t').hidden = false; say('This one\'s yours. There\'s a phone ringing in there. Press Open the door.');
}
async function enter() {
  if (inside || view !== 'gate') return; inside = true; if (!sound.muted) { sound.set(true); chip(); sound.latch(); } hear(); sound.closer(); door.enter(); const [x, y] = door.mid || [.5, .5]; $('door').style.transformOrigin = x * 100 + '% ' + y * 100 + '%'; $('door').classList.add('going');
  await wait(calm.matches ? 0 : 1400); $('gate').classList.remove('shut'); $('gate-in').inert = false; if (view === 'gate') $('gate-h').focus({ preventScroll: true }); await wait(calm.matches ? 0 : 400); door.stop(); $('door').hidden = true;
}
$('enter').onclick = enter;
new ResizeObserver(() => { const y = $('gate-in').offsetTop; if (!y || y === bedside.words) return; bedside.words = y; $('gate').style.setProperty('--words', $('gate').offsetHeight - y + 'px'); bedside.redo(); }).observe($('gate-in'));   // the phone in the picture stays above the words
function gateNote() { if (view === 'gate') $('gate-s').textContent = (file ? 'This line is yours alone, file ' + file + '. ' : '') + (sound.call || sound.muted ? 'It\'s better with the sound on.' : 'Tap anywhere to hear it ring.'); }
for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, v => { if (view === 'gate' && !picked && !(v.target.closest && v.target.closest('#sound'))) hear(); }, { passive: true });
function chip() { $('sound').textContent = sound.on ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', sound.on); }
let reach = false;
$('pick').onclick = async () => {
  if (!picked && !reach && !sound.muted) {   // if this tap is what let the sound in, it rings for a second before they lift it. A second tap doesn't wait
    reach = true; hear(); if (await sound.allowed()) { await wait(0); const c = sound.call; if (c) await wait(1100 - (performance.now() - c.at)); }
  }
  if (picked) return; picked = true; if (!sound.muted) sound.set(true); chip(); sound.hang(); buzz(0); sound.lift(); buzz(20);
  $('gate').classList.add('up'); bedside.answer(); await wait(calm.matches ? 0 : 900);
  if (Q.has('practice') && !TOKEN) return drillStart();
  if (view === 'gate') { stage(); if (miss > 3) dead('lost'); }
};

/* ---------- how many floor plans, and why ---------- */
/** pencil strokes in fives: n of them drawn, the rest of `of` printed faintly */
function tally(n, of) {
  const all = Math.min(30, Math.max(n, of)), W = 46, box = svg('svg', { viewBox: `0 0 ${Math.max(1, Math.ceil(all / 5)) * W} 36`, focusable: 'false' });
  for (let i = 0; i < all; i++) { const g = Math.floor(i / 5) * W, k = i % 5, x = g + 6 + k * 8, j = (i * 7 % 5 - 2) * .7, p = svg('path', { pathLength: 1, d: k < 4 ? `M${x + j} ${5 + j}C${x - 1} 14 ${x + 1.5} 22 ${x - j} ${31 + j}` : `M${g + 1} ${27 + j}C${g + 12} 21 ${g + 24} 15 ${g + 37} ${9 - j}` }); if (i < n) { p.setAttribute('class', 'on'); p.style.animationDelay = .5 + i * .05 + 's'; } box.append(p); }
  box.style.width = Math.ceil(all / 5) * W + 'px'; return box;
}
/** the corridor, one door for every 5% of the players, front of the line on the left: theirs is the one with a circle around it */
function placed(top) {
  const box = svg('svg', { viewBox: '0 0 300 38', focusable: 'false' }), mine = Math.min(19, Math.ceil(top / 5) - 1), at = i => 4 + i * 15;
  for (let i = 0; i < 20; i++) box.append(svg('path', { d: `M${at(i)} 31V9h8v22M${at(i) + 5.6} 20v1.4`, class: i === mine ? 'mine' : '' }));
  const x = at(mine) + 4, ring = svg('path', { pathLength: 1, class: 'on', d: `M${x + 4} 4C${x - 7} 1 ${x - 11} 12 ${x - 9} 23C${x - 7} 37 ${x + 8} 38 ${x + 10} 23C${x + 12} 9 ${x + 5} 2 ${x - 4} 5` }); ring.style.animationDelay = '1.7s'; box.append(ring);
  box.style.width = '300px'; return box;
}
let billed = '';
function bill() {
  const n = cards.length, s = n ? score : null, as = JSON.stringify([game, n, s]); if (billed === as) return; billed = as;
  const lost = s && !s.found, points = s ? Math.max(0, s.points) : 0, refs = s ? Math.max(0, s.referrals) : 0, W = ['', 'one floor plan', 'two floor plans', 'three floor plans'];
  $('bill-h').textContent = n ? 'You get ' + W[n] + '.' : 'Your floor plans aren\'t ready yet.';
  $('bill-p').textContent = !n ? 'Everybody gets at least one. You can get up to three, depending on your add reqs and referrals, and I haven\'t counted those yet.' : n > 1 ? 'Everybody gets one. The rest came from what you\'ve done so far, so I went through your file and added it up.' : 'Everybody gets at least one, and one is all it takes to win. The extra ones come from add reqs and referrals.';
  $('dealt').replaceChildren(...[1, 2, 3].map(i => { const li = el('li', i <= n ? 'got' : ''), p = el('i'); if (i <= n) p.append(svg('svg', { viewBox: '0 0 30 30' }, svg('use', { href: '#cctv' }))); li.append(p, el('span', '', i <= n ? 'Plan ' + i : n ? 'Not yours' : 'Not yet')); return li; }));
  const none = n ? '' : 'Not counted yet';   // floor plans but no score: the service didn't say, so the page only explains the rules
  $('add-n').textContent = lost ? 'Not found' : s ? points + ' of ' + many(s.most, 'point') : none; $('add-t').replaceChildren(...(n && !s ? [] : [tally(Math.floor(points), s ? s.most : 23)]));
  $('add-p').textContent = lost ? 'You aren\'t on the add req list, so you get one floor plan. If that\'s wrong, tell the core team.' : 'There are nine tasks. An easy one is worth 1 point, a medium one 3 and a hard one 5.';
  $('ref-n').textContent = !s ? none : refs ? refs + (refs === 1 ? ' person' : ' people') : 'Nobody'; $('ref-t').replaceChildren(...(refs ? [tally(refs, 0)] : []));
  const top = s && s.top > 0 ? s.top : 0; $('place').hidden = !top; $('place-n').textContent = top ? 'Top ' + top + '%' : ''; $('place-t').replaceChildren(...(top ? [placed(top)] : []));   // the lower 40% isn't told: the service doesn't send it
  $('sum-n').textContent = n || '?'; $('bill-pen').textContent = ['there\'s still time', 'one is enough', 'not bad at all', 'you\'ve been busy'][n];
  $('lift').querySelectorAll('li').forEach(li => { const on = +li.dataset.n === n; li.classList.toggle('on', on); const tag = li.querySelector('em'); if (tag) tag.remove(); if (on) li.append(el('em', '', 'You\'re here')); });
  $('bill-l').textContent = !n ? 'I\'ll count once, right before the floor plans are handed out. Anything you finish before then still goes in.' : (S.rehearsal && s ? 'The numbers on your bill are made up, because this is a rehearsal. ' : '') + 'I only count once, when the floor plans are handed out, so yours won\'t change now.' + (n > 1 ? ' Finishing any one of them is enough, so each extra one is another chance.' : '');
  $('told').textContent = n ? (n > 1 ? 'Show me my floor plans' : 'Show me my floor plan') : 'Wait on the line';
}
$('told').onclick = () => { told = true; sound.pencil(); stage(); }; $('why').onclick = () => { told = false; stage(); };

/* ---------- waiting on the line ---------- */
function lobby() {
  if (!S) { $('when').textContent = 'Connecting you now.'; $('clock').hidden = true; return; }
  $('when').textContent = S.phase === 'live' ? 'The game has started. Your floor plans aren\'t here yet, so stay on the line.' : S.start ? 'I\'ll read out the first room on ' + when(S.start) + '. Leave this open, and it starts by itself.' : 'There\'s no time for the call yet. You\'ll get it by email, and it will show up here too.';
  $('r-every').textContent = many(S.every, 'second'); $('r-of').textContent = S.of; $('r-mins').textContent = Math.max(5, Math.round(S.every * S.max / 300) * 5); document.querySelectorAll('.shape').forEach(n => { n.textContent = shape().name; }); if (S.rehearsal) $('lobby-h').textContent = 'This is a rehearsal.';
  $('plans-p').textContent = cards.length ? 'You get ' + many(cards.length, 'floor plan') + ' for this game. ' + (cards.length > 1 ? 'You only have to finish one of them.' : 'One is all it takes.') : 'They\'re still being drawn up. They\'ll be here before the game starts.';
  clocks();
}
/* a clock made of paper leaves: days, hours, minutes, seconds */
function flip(box, ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), v = [[Math.floor(s / 86400), 'days'], [Math.floor(s / 3600) % 24, 'hrs'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'sec']]; if (!v[0][0]) v.shift();
  if (box.children.length !== v.length) box.replaceChildren(...v.map(([, l]) => { const d = el('div', 'leaf'); d.append(el('b'), el('span', '', l)); return d; }));
  v.forEach(([n], i) => { const b = box.children[i].firstChild, t = String(n).padStart(2, '0'); if (b.textContent !== t) { b.textContent = t; b.classList.remove('drop'); void b.offsetWidth; b.classList.add('drop'); } }); box.hidden = false;
}
let opened = false;
function clocks() {
  if (!S) return; const n = now();
  if (view === 'lobby') { if (S.start && S.phase === 'soon' && S.start > n) flip($('clock'), S.start - n); else $('clock').hidden = true; if (S.start && S.start <= n && S.phase === 'soon') $('when').textContent = 'It\'s time. Hold on, I\'m putting you through.'; }
  if (view === 'end' && !drill && S.openAll) { if (S.openAll > n) flip($('end-clock'), S.openAll - n); else if (!opened && !S.code) finish(false); }
  if (view === 'game') { const due = S.start + S.calls.length * S.every * 1000 - n, k = Math.max(0, Math.min(1, due / (S.every * 1000))); $('next').style.transform = `scaleX(${k})`; $('next').parentNode.classList.toggle('soon', k < .2); }
  if (drill && real && real.start && real.start - (Date.now() + skew) < 20000) { drillStop(); note('That\'s enough practice. The real one is about to start.'); }
}
setInterval(clocks, 200);

/* ---------- floor plans ---------- */
const RINGS = ['M52 9C24 5 5 22 6 46c1 26 21 42 47 40 27-2 43-19 41-43C92 20 74 5 45 12', 'M38 11C14 18 3 36 8 57c5 22 27 33 51 29 25-4 38-22 34-45C89 18 66 6 40 9c-8 1-14 4-19 8', 'M61 8C34 3 11 14 6 38 2 63 18 85 44 88c28 3 49-12 51-37C97 26 80 9 52 7', 'M29 14C9 25 1 45 10 65c9 19 33 26 56 19 24-8 33-28 26-49C85 14 60 5 35 11'];
function plan(c, i, live) {
  const p = el(live ? 'section' : 'div', 'plan'), h = el('header'), g = el('div', 'grid'), L = el('div', 'cols'), sh = shape(); p.setAttribute('aria-label', 'Floor plan ' + (i + 1)); if (!live) p.setAttribute('role', 'group');
  h.append(el('h4', '', 'Floor plan ' + (i + 1)), el('span', 'vt togo', live ? '' : cards.length > 1 ? (i + 1) + ' of ' + cards.length : drill ? 'Practice' : file)); [...LETTERS].forEach(x => L.append(el('span', '', x))); L.setAttribute('aria-hidden', 'true');
  const inside = k => k === FREE || sh.cells.includes(k), wall = k => [['t', k < 5 || !inside(k - 5)], ['r', k % 5 === 4 || !inside(k + 1)], ['b', k > 19 || !inside(k + 5)], ['l', k % 5 === 0 || !inside(k - 1)]].filter(x => x[1]).map(x => ' ' + x[0]).join('');   // a red pencil line around the outside of the shape
  g.append(...c.map((n, k) => {
    if (k === FREE) { const f = el('div', 'room free'); f.setAttribute('role', 'img'); f.setAttribute('aria-label', 'Middle room, already yours'); f.append(svg('svg', { viewBox: '0 0 30 30' }, svg('use', { href: '#cctv' }))); return f; }
    const b = el(live ? 'button' : 'div', 'room' + (sh.cells.includes(k) ? ' want' + wall(k) : ''), n); if (live) { b.type = 'button'; b.dataset.n = n; b.dataset.c = i; b.dataset.k = k; b.setAttribute('aria-pressed', 'false'); label(b); } return b;
  }));
  p.append(h, L, g);
  if (live) { const b = el('button', 'btn call'); b.type = 'button'; b.dataset.c = i; b.append(svg('svg', { viewBox: '0 0 28 28', 'aria-hidden': 'true' }, svg('path', { d: 'M7 3l5 1 1 6-3 2c1 3 3 5 6 6l2-3 6 1 1 5c0 2-2 4-4 4C11 25 3 17 3 7c0-2 2-4 4-4z', fill: 'currentColor' })), el('span', '', 'Call it in')); p.append(b); }
  return p;
}
function label(b) { const k = +b.dataset.k; b.setAttribute('aria-label', name(+b.dataset.n) + (shape().cells.includes(k) ? ', part of the ' + shape().name : '') + (doors.has(k) ? ', door open, already yours' : '')); }
function build() {
  $('plans').replaceChildren(...cards.map((c, i) => plan(c, i, true))); $('preview').replaceChildren(...cards.map((c, i) => plan(c, i, false))); $('plans').dataset.n = $('preview').dataset.n = cards.length; $('preview').classList.add('still');
  settle();
}
/* A room counts if it's circled and the call still stands, or if its door was left open. A finished plan stays finished for a few seconds after housekeeping gets to it (the service allows the same) */
const has = (i, k) => k === FREE || doors.has(k) || marks[i].has(cards[i][k]), togo = i => shape().cells.filter(k => !has(i, k)).length, spared = i => (saved[i] || 0) > now(), full = i => spared(i) || !togo(i);
let sparing = 0;
/** After the calls changed: rub out the circles that no longer count, open the doors that are open, and draw it all. wiped = the row housekeeping just did, if it should be seen */
function settle(wiped, fresh) {
  if (!cards.length) return; const T = S ? S.calls : [], last = T.reduce((a, x, i) => x[0] === 'C' ? i : a, -1), until = last < 0 ? 0 : S.start + last * S.every * 1000 + SPARE, was = cards.map((c, i) => full(i)); clearTimeout(sparing);
  stand = cards.map(c => holds(c, T)); const next = stand[0].doors;
  cards.forEach((c, i) => {
    const gone = [...marks[i]].filter(n => !stand[i].on[c.indexOf(n)]), shut = [...doors].some(k => !next.has(k));
    if (was[i] && (gone.length || shut) && until > now()) { saved[i] = until; return; } if (!spared(i)) gone.forEach(n => marks[i].delete(n));
  });
  doors = next; keep(); if (cards.some((c, i) => spared(i))) sparing = setTimeout(() => settle(), until - now() + 60);
  paintMarks(fresh, wiped);
}
function paintMarks(fresh, wiped) {
  $('plans').querySelectorAll('.room[data-n]').forEach(b => {
    const i = +b.dataset.c, k = +b.dataset.k, on = marks[i].has(+b.dataset.n), ajar = doors.has(k); if (b.classList.toggle('ajar', ajar) !== (b.dataset.ajar === '1')) { b.dataset.ajar = ajar ? 1 : 0; label(b); if (ajar) b.append(el('span', 'open', 'Open')); else b.querySelector('.open').remove(); }
    if (on === (b.getAttribute('aria-pressed') === 'true')) return; b.setAttribute('aria-pressed', on);
    if (!on) { const old = b.querySelector('.ring:not(.gone)'); if (!old) return; if (wiped == null || calm.matches) return old.remove(); old.classList.add('gone'); old.style.animationDelay = .12 + k % 5 * .11 + 's'; setTimeout(() => old.remove(), 1300); return; }
    b.append(svg('svg', { viewBox: '0 0 100 95', preserveAspectRatio: 'none', class: 'ring' + (fresh ? ' new' : ''), 'aria-hidden': 'true' }, svg('path', { d: RINGS[(+b.dataset.n * 7 + i) % 4], pathLength: 1, 'vector-effect': 'non-scaling-stroke' })));
  });
  let best = 99;
  [...$('plans').children].forEach((p, i) => {
    const n = togo(i), ok = full(i), had = p.classList.contains('ready'), tag = p.querySelector('.togo'), text = ok ? 'Call it in' : n + ' to go'; best = Math.min(best, ok ? 0 : n);
    if (tag.textContent !== text) { tag.textContent = text; tag.classList.remove('bump'); void tag.offsetWidth; if (fresh) tag.classList.add('bump'); } p.classList.toggle('near', !ok && n <= 3); p.classList.toggle('one', !ok && n === 1);
    p.querySelectorAll('.want').forEach(b => b.classList.toggle('last', !ok && n === 1 && !has(i, +b.dataset.k)));
    if (wiped != null && !calm.matches) { const m = el('i', 'mop'); m.style.top = wiped * 20 + '%'; p.querySelector('.grid').append(m); setTimeout(() => m.remove(), 1500); }
    if (ok === had) return; p.classList.toggle('ready', ok); if (!ok) return p.querySelector('.strike').remove();
    p.querySelector('.grid').append(svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'strike', 'aria-hidden': 'true' }, svg('path', { d: shape().draw, pathLength: 1 })));
    if (fresh) { sound.line(); buzz([20, 40, 20, 40, 60]); say('That\'s the whole ' + shape().name + ' on floor plan ' + (i + 1) + '. Call it in.'); }
    if (fresh && innerWidth < 760) p.querySelector('.call').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  });
  heat(best);
}
/** How fast the heart beats: it goes up as the keys run out and as you get close */
function heat(best) {
  if (view !== 'game' || !S || S.phase !== 'live') return sound.pulse(0); const used = 1 - S.left / Math.max(1, S.of), h = Math.max((used - .35) / .65, S.calls.includes('L') ? .55 : 0, [1, .85, .5, .25][best] || 0), v = Math.max(0, Math.min(1, h));
  sound.pulse(v); $('game').style.setProperty('--heat', v.toFixed(2)); $('game').classList.toggle('hot', v >= .5);
}
$('plans').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !S || calling) return; const i = +b.dataset.c;
  if (Date.now() < holdTo) return; if (b.classList.contains('call')) return claim(i);
  const n = +b.dataset.n, k = +b.dataset.k; if (marks[i].has(n) || doors.has(k)) return;
  if (!stand[i].on[k]) return hold(HOLD, name(n) + (roomsOf(S.calls).includes(n) ? ' was called before they wiped that row, so it has to come up again. Hold still for a second.' : ' hasn\'t been called. Hold still for a second, they heard that.'));
  marks[i].add(n); keep(); sound.pencil(); buzz(12); paintMarks(true);
});
$('plans').addEventListener('keydown', e => {   // arrow keys walk the floor plan
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[e.key], b = e.target.closest('.room'); if (!d || !b) return; e.preventDefault();
  let k = +b.dataset.k + d; if (k === FREE) k += d; if (k < 0 || k > 24 || (Math.abs(d) === 1 && Math.floor(k / 5) !== Math.floor(b.dataset.k / 5))) return; b.parentNode.children[k].focus();
});
/** a guess costs three seconds on every floor plan */
function hold(ms, text) {
  if (!(ms > 0)) return; holdTo = Date.now() + ms; keep(); sound.still(); buzz([30, 40, 30]); held(text); say(text);
}
let holdT = 0;
function held(text) {
  const total = Math.max(1, holdTo - Date.now()); clearInterval(holdT); $('hold-t').textContent = text; $('hold').hidden = false; $('game').classList.add('held');
  const step = () => { const left = holdTo - Date.now(); $('hold-b').style.transform = `scaleX(${Math.max(0, left / total)})`; if (left <= 0) { clearInterval(holdT); $('hold').hidden = true; $('game').classList.remove('held'); } }; step(); holdT = setInterval(step, 60);
}

/* ---------- the next turn ---------- */
const seen = () => view === 'game' && !document.hidden;   // is anybody looking at the game right now?
function rooms() {
  const T = S.calls, n = T.length; $('cam').textContent = drill ? 'Practice' : S.rehearsal ? 'Rehearsal' : 'Cam 05'; $('leave').hidden = !drill; rack();
  if (!n) { $('said').textContent = 'Here we go. Have your pencil ready.'; $('past').textContent = ''; if (!bell) { bell = 1; sound.ring(); } return; }
  if (n === shown) return; const first = !shown, news = T.slice(shown), jump = first ? n > 1 : news.length > 2, x = T[n - 1], what = typeof x === 'string', all = roomsOf(T), here = what ? [] : [].concat(x); shown = n;
  const wiped = jump ? null : news.filter(v => v[0] === 'C').map(v => +v[1]).pop(); settle(wiped); $('game').classList.toggle('last', T.includes('L')); hall.red = T.includes('L');
  hall.show(all.map(name), jump, here.length || 1);
  const before = all.slice(0, all.length - here.length), again = here.some(v => before.includes(v));
  const [text, stamp] = what ? HAPPENS[x[0]](+x.slice(1)) : [here.map(name).join(' and ') + '. ' + (here.length > 1 ? PAIR[n % PAIR.length] : again ? AGAIN[n % AGAIN.length] : SAID[(n - 1) % SAID.length])];
  $('said').textContent = text; $('said').classList.toggle('news', what);
  $('past').replaceChildren(...(before.length ? [el('span', '', what ? 'Last rooms' : 'Before that'), ...before.slice(-PAST).reverse().map(v => el('b', '', name(v)))] : [el('span', '', 'The first room')]));
  if (first && n > PAST + 1) note([...marks].some(m => m.size) ? 'There you are. Your circles are where you left them, but I only repeat the last four rooms, so check those first.' : 'You came in late, and ' + many(all.length, 'room') + ' have already gone by. They do come up again, so listen closely from here.');
  if (!jump) news.slice(0, -1).filter(v => typeof v === 'string' && v !== 'W').forEach(v => note(HAPPENS[v[0]](+v.slice(1))[0]));   // two turns came in together: the first one still gets said
  if (what && !jump) { if (stamp) flash(stamp); hall.happen(x[0], S.every); sound.happen(x[0]); if (seen()) buzz(x[0] === 'C' ? [60, 40, 60] : 40); }
  if (here.length && (!first || !jump)) { here.forEach((v, i) => sound.room(name(v)[0], i * 1.1)); if (seen()) buzz(30); }
  say(text); if (Date.now() < holdTo && $('hold').hidden) held('Hold still. You were in the middle of something.');
}
/* ---------- the keys: how many are left on the rack, and what happens when somebody gets one ---------- */
const COUNT = { 40: 'Forty keys left', 20: 'Twenty keys left', 10: 'Ten keys left', 5: 'Five keys left', 3: 'Three keys left', 2: 'Two keys left', 1: 'One key left' };
function rack() {
  const box = $('rack'), of = Math.min(120, S.of), up = Math.ceil(S.left * of / Math.max(1, S.of)); if (box.children.length !== of) box.replaceChildren(...Array.from({ length: of }, () => el('i')));
  const was = left, k = was - S.left, show = was >= 0 && k > 0 && seen(); [...box.children].forEach((n, i) => { const off = i >= up; if (off && !n.classList.contains('off')) n.style.transitionDelay = show ? Math.min(1.4, (up + Math.round(k * of / S.of) - 1 - i) * .14) + 's' : '0s'; n.classList.toggle('off', off); });
  if (S.left === was) return; left = S.left; $('keys').hidden = false; $('keys').classList.toggle('few', S.left <= 10); const b = $('left'); b.textContent = S.left; $('left-t').textContent = S.left === 1 ? 'key left' : 'keys left';
  if (!show) return; b.classList.remove('drop'); void b.offsetWidth; b.classList.add('drop');
  const mark = Object.keys(COUNT).map(Number).sort((x, y) => x - y).find(m => S.left <= m && was > m && m < S.of); flash(mark === S.left ? COUNT[mark] : k === 1 ? 'Somebody got a key' : k + ' keys just went', true); if (mark === S.left) say(COUNT[mark]);
  hall.run(Math.min(3, k)); sound.taken(Math.min(3, k), mark === S.left); buzz([25, 50, 25]); const g = $('game'); g.classList.remove('hit'); void g.offsetWidth; g.classList.add('hit');
}
let flashes = [], flashT = 0; new ResizeObserver(() => $('game').style.setProperty('--cap', $('said').offsetHeight + 'px')).observe($('said'));
/** One thing at a time gets stamped across the picture. If they pile up, only the newest waits */
function flash(text, key) {
  if (document.hidden) return; if (flashT) { flashes = [[text, key]]; return; }
  const f = $('flash'); f.textContent = text; f.className = key ? 'key' : ''; f.hidden = false; void f.offsetWidth; f.classList.add('go');
  flashT = setTimeout(() => { flashT = 0; f.hidden = true; f.classList.remove('go'); const n = flashes.shift(); if (n) flash(...n); }, 1900);
}
let noteT = 0;
function note(t) { const n = $('note'); clearTimeout(noteT); n.textContent = t || ''; n.hidden = !t; if (t) noteT = setTimeout(() => { if (!miss) n.hidden = true; }, 14000); }

/* ---------- calling it in ---------- */
async function claim(i) {
  if (!full(i)) return hold(HOLD, 'You\'re not there yet. That plan still needs ' + many(togo(i), 'room') + ', so hold still for a second.');
  calling = true; const mine = run, b = $('plans').children[i].querySelector('.call'), label = b.lastChild; b.setAttribute('aria-disabled', 'true'); label.textContent = 'Calling it in'; sound.dial(); say('Calling it in.');
  let r = null; for (let k = 0; k < 8 && mine === run; k++) {   // asking twice is safe: the service gives one player one key
    if (k) { label.textContent = 'Still ringing'; await wait(1200 + Math.random() * 1600); } r = await ask({ do: 'claim', t: TOKEN, card: i + 1 }); if (r && (r.ok || !['busy', 'server'].includes(r.code))) break;
  }
  calling = false; if (mine !== run) return; b.removeAttribute('aria-disabled'); label.textContent = 'Call it in';
  if (r && r.ok && r.won) { S = r; keep(); clearTimeout(timer); return finish(true); }
  if (!r || ['busy', 'server', 'bad'].includes(r.code)) return note('Nobody picked up. Your circles are safe, so press Call it in again.');
  if (r.code === 'over') { S = { ...r, ok: true }; return finish(false); }
  if (r.code === 'token' || r.code === 'nowhere') return dead(r.code);
  if (r.code === 'limit') return hold(Math.min(r.wait, 60000), 'You\'ve called too many times. Give the line a minute.');
  again(0);   // this phone may have missed something, like a row that got wiped, so look again right away
  hold(Math.min(r.wait || HOLD, HOLD), 'They checked, and that isn\'t the whole ' + shape().name + '. Hold still for a second.');
}

/* ---------- how it ends ---------- */
let done = '';
function finish(won) {
  const all = S.openAll, open = all && all <= now(), as = game + won + open + (S.code || ''); if (view === 'end' && done === as) return; const from = view, played = from === 'game', was = hall.rooms.length ? hall.rooms : roomsOf(S.calls).map(name); done = as; opened = open; sleepy();
  $('end-tag').textContent = drill ? 'Practice' : S.rehearsal ? 'Rehearsal' : won ? 'Room signups' : 'Line closed'; $('fob').hidden = !won; $('end-clock').hidden = true; $('end-l').textContent = won && !drill && !open && all ? 'Everybody else gets in when this runs out:' : ''; $('end').querySelector('.wrap').classList.toggle('won', won);
  $('copy').hidden = !won || drill; $('desk').hidden = drill; $('desk').className = won ? 'btn ghost' : 'btn'; $('desk').textContent = !won && open ? 'Go to room signups' : 'Go to the front desk'; $('desk').href = '../go/?page=rooms'; $('again').hidden = !drill; $('back').hidden = !(drill && real);
  if (won) {
    $('end-h').textContent = drill ? 'That\'s how you do it.' : 'You got a key.'; $('code').textContent = S.code.slice(0, 4) + '\n' + S.code.slice(4);
    $('end-p').textContent = drill ? 'In the real game, there\'s a code here that gets you into room signups early. This one doesn\'t open anything.' : open ? 'Room signups are open to everybody now, so you can walk straight in.' : 'Type this code at the front desk and you\'re into room signups before everybody else. It works once, for whoever uses it first, so keep it to yourself.';
    $('end-s').textContent = drill ? '' : 'The front desk asks you to sign in, so use the Ateneo account you applied with. If you close this page, your link will always bring you back to this key.';
  } else {
    $('end-h').textContent = drill ? 'Nobody called it in.' : S.left ? 'That was the last room.' : 'The keys are all gone.';
    $('end-p').textContent = drill ? 'The other people on the line were faster this time. It\'s only practice, so go again.' : open ? 'Room signups are open to everybody now, and you don\'t need a key.' : all ? 'Room signups open to everybody on ' + when(all) + '. You won\'t need a key then, so come back and pick yours.' : 'Room signups open to everybody soon. We\'ll tell you when, and you won\'t need a key.'; $('end-s').textContent = drill ? '' : 'When you go, sign in with the Ateneo account you applied with.';
  }
  hall2.reset(); hall2.show(was, true); go('end'); $('end').querySelector('.wrap').classList.toggle('come', played);
  if (won) hall2.open(); else hall2.lightsOut(); if (played) sound.once(won ? 'win' : 'over', won ? .85 : .7); else sound.music('lobby');
  if (played && won) buzz([40, 60, 40, 60, 90]); say($('end-h').textContent + (won && !drill ? ' Your code is ' + S.code.split('').join(' ') + '.' : '')); clocks();
}
$('copy').onclick = async () => {
  const b = $('copy'); let ok = false; try { await navigator.clipboard.writeText(S.code); ok = true; } catch (e) { const r = document.createRange(); r.selectNodeContents($('code')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }   // some in-app browsers don't allow it: select it instead
  b.textContent = ok ? 'Copied' : 'Hold the code to copy it'; say(b.textContent); setTimeout(() => { b.textContent = 'Copy the code'; }, 2600);
};
function dead(why) {
  const D = { token: TOKEN ? ['This line isn\'t connected.', 'The link you used doesn\'t belong to a player. Check that you copied all of it, or open your own from the email we sent you or your card in the portal.'] : ['You need your own line.', 'Room Call works through a personal link. Yours is in the email we sent you, and on your card in the portal.'], nowhere: ['The phones aren\'t in yet.', 'Room Call hasn\'t been switched on. You can still see how it works with a practice round.'], lost: ['Nobody\'s picking up.', 'We can\'t reach the front desk from here. Check your connection and try the line again. Your circles are safe.'] }[why];
  clearTimeout(timer); $('dead-h').textContent = D[0]; $('dead-p').textContent = D[1]; $('redo').hidden = why !== 'lost'; $('portal').hidden = why === 'lost'; if (picked || why !== 'lost') { picked = true; go('dead'); }
}
$('redo').onclick = () => { miss = 0; $('dead-p').textContent = 'Dialling again.'; beat().then(() => { if (view === 'dead' && miss) dead('lost'); }); };

/* ---------- practice ---------- */
let real = null, realFile = '', realCards = [], realScore = null;
function drillStart() {
  if (!drill) { real = S; realFile = file; realCards = cards; realScore = score; } if (!sound.muted && !sound.on) { sound.set(true); chip(); }
  run++; drill = true; ask = practice(); S = null; cards = []; game = ''; miss = 0; bell = 0; left = -1; done = ''; note(''); clearTimeout(timer); asking = false; beat().then(() => note('This is practice. It\'s a lot shorter than the real thing, and nothing here counts.'));
}
function drillStop() { run++; drill = false; ask = net; S = real; file = realFile; cards = realCards; score = realScore; game = ''; miss = 0; bell = 0; left = -1; done = ''; asking = false; clearTimeout(timer); if (S) { const s = S; S = null; take(s); beat(); } else if (TOKEN) beat(); else dead('token'); }
$('try').onclick = $('try2').onclick = $('again').onclick = () => { picked = true; drillStart(); }; $('leave').onclick = $('back').onclick = drillStop;

/* ---------- the phone itself ---------- */
let lock = null;
async function awake() { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { lock = null; } }   // a phone that dims in the middle of a game is no good
function sleepy() { if (lock) lock.release().catch(() => {}); lock = null; }
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (view === 'game' && !drill) awake(); if (S || miss) { const p = pace(); if (p != null && !asking) again(Math.random() * 700); } });
addEventListener('online', () => { if (miss && view !== 'dead') again(200); });

if (Q.has('practice') && !TOKEN) { $('gate-tag').textContent = 'Practice line'; $('gate-p').textContent = 'Room Call is how a few people get into room signups before everybody else. This line is only for practice, so you can see how it works.'; arrive(); }
else if (!TOKEN) dead('token');
else { beat(); arrive(); }
type.then(() => { door.redo(); hall.redo(); hall2.redo(); });
