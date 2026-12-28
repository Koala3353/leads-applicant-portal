/* Eyes on LEADS: Room Call. Pick up → see how many floor plans you get and why → wait on the line → connect the rooms that get called → once the shaded ones make a whole key, call it in →
   take one key with a code on it, or have that plan put under watch and go for the whole floor, which is worth three.
   The service (room-call-api/) decides everything that matters: which rooms have been called, what is on a card, who has won. This page only
   draws it, and slows down anybody who guesses. No libraries. Everything from the service goes in with textContent. */
import { Hall, Bedside, Door, ringing } from './corridor.js';
import { sound } from './sound.js';
import { practice } from './practice.js';
import { SHAPES, WHOLE, FREE, COLUMN, FLOOR_KEYS, DARK, holds, roomsOf, played } from './rules.js';
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const API = LOCAL ? '/mock' : 'https://script.google.com/macros/s/AKfycbynnrNPgAdya7UDd3buB9DA10A-O0k-EkqYZuSHdcouthlxz5ZJElH7gNGCqPE__b2m/exec';   // room-call-api's one deployment (its /exec link): update it, never make a new one
/* The fonts come in behind the page, so a slow font server never leaves anybody looking at nothing */
const type = new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = l.onerror = ok; l.href = 'https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600&family=Reenie+Beanie&family=Special+Elite&family=VT323&display=swap'; document.head.append(l); }).then(() => document.fonts && document.fonts.load('40px Anton', '2627')).catch(() => {});
const Q = new URLSearchParams(location.search), TOKEN = (Q.get('t') || '').trim(), LETTERS = 'LEADS', TIMEOUT = 20000, HOLD = 3000, SLIP = 20000, LONG = 180000, WARNINGS = 3, PAST = 4, SPARE = 8500, KEEP = 'leads-room-';
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const svg = (tag, at, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };
const say = t => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = t; }, 60); };
const buzz = p => { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); };   // Android only
const wait = ms => new Promise(r => setTimeout(r, ms)), name = n => LETTERS[Math.floor((n - 1) / COLUMN)] + n, list = a => a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1], many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
const when = ms => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric' }).format(ms) + ' at ' + new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }).format(ms).replace(/\s/g, ' ');

/* What the voice says after a room. Every fourth one is about somebody at the door, because every fourth time there is (corridor.js) */
const SAID = ['The lamp in there is still warm.', 'They have that one on tape.', 'That one. Don\'t knock.', 'I can see feet under the door.', 'It\'s been empty since June, or that\'s what the register says.', 'There\'s a tray outside with two cups on it.', 'The mirror in there works both ways.', 'Somebody\'s standing right behind that door.',
  'That door was shut a minute ago.', 'The bed\'s made. The pillow isn\'t.', 'They asked for a room without a mirror.', 'Wait, somebody\'s home.', 'The curtain in there just moved.', 'Officially, there\'s nobody in that one.', 'Somebody turned the camera in there to the wall.', 'There\'s a shadow under that door.', 'Whoever has that one signed in as somebody else.', 'The phone in there has been off the hook all night.', 'I walked past it twice before I saw it.', 'Somebody is listening at that one.',
  'They checked in with no bags.', 'I\'d remember that number if I were you.', 'That page of the register is missing.', 'Somebody in there just stopped walking.', 'They get asked the same question in there every night.', 'The clock in there runs a little fast.', 'The file on that one is thicker than yours.', 'Don\'t look now, but that one\'s awake.', 'The wallpaper in there is newer than the wall.', 'It\'s two doors down from yours.', 'They\'ve stopped pretending in there.', 'Somebody in there is still up.'];
const AGAIN = ['Yes, that one again.', 'We\'re back at that door.', 'You\'ve heard that one before.', 'They\'re calling down a second time.', 'It keeps coming up tonight.'], PAIR = ['Take both of them down.', 'They\'re talking over each other.', 'Try to keep up.', 'I heard both, so connect both.'], THREE = ['That\'s the one that got reported and both of its neighbours.', 'They\'re checking all three of them.', 'You can hear it through the wall on both sides.'];
const ROWS = ['top row', 'second row', 'middle row', 'fourth row', 'bottom row'];
/* What the voice says when something happens, and the word that gets stamped on the picture. The voice is I.R.I.S., from the front desk of the building on Home. Its network is down, the locks run on it, and the players reconnect it room by room. I.R.I.S. answers to Oversight: they keep the record, and they change it. x = the turn as it came (rules.js) */
const plural = () => cards.length > 1, spareSign = () => S && S.sign && plural() ? ' They didn\'t touch the plan you have under watch.' : '', left1 = what => [what + ' your plan is under watch, so they left it alone.', 'Under watch'];
const HAPPENS = {
  W: () => ['Hold on, Oversight is on this floor with the files. ' + (S.sign ? 'They won\'t touch the plan you have under watch.' : 'If you have the whole ' + shape().name + ', call it in now.'), 'Oversight is here'],
  C: x => S.sign && !plural() ? left1('They came to redact the ' + ROWS[x[1]] + ', but') : ['They redacted the ' + ROWS[x[1]] + '. Those lines are cut, so the rooms have to come up again.' + spareSign(), 'Row redacted'],
  O: x => { const k = +x.slice(1); return ['Even Oversight misses things. They left a door open: ' + ROWS[Math.floor(k / 5)] + ', under ' + LETTERS[k % 5] + '. ' + (plural() ? 'It\'s yours on every floor plan.' : 'That one\'s yours.'), 'An oversight']; },
  T: () => ['They\'ve switched on a second monitor, so I\'m getting two rooms at a time. Listen closely.', 'Two feeds'],
  N: () => ['Somebody reported their neighbour. They\'re checking that room and the ones on both sides. Get ready for three in a row.', 'Report filed'],
  U: x => ['The record\'s been corrected. It was never ' + name(+x.slice(1)) + ', and I never said it was. That one has to be called again.' + spareSign(), 'Record corrected'],
  S: x => S.sign && !plural() ? left1('They\'re reassigning rows, but') : ['They reassigned two rows. The ' + ROWS[x[1]] + ' and the ' + ROWS[x[2]] + ' have traded places, and your connections moved with them.' + spareSign(), 'Rows reassigned'],
  B: () => ['We\'ve lost the picture. I can still read you the rooms, but you won\'t see the last ones until it\'s back.', 'Signal lost'],
  M: () => ['I slid something under your door. It\'s a clearance pass, and it opens any one room on your floor ' + (plural() ? 'plans' : 'plan') + ', called or not.', 'Clearance'],
  L: () => ['It\'s curfew. From here it\'s two rooms at a time until the end, and they can\'t take anything away from you now.', 'Curfew']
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
let S = null, file = '', score = null, told = false, cards = [], marks = [], game = '', view = 'gate', picked = false, timer = 0, miss = 0, holdTo = 0, slips = 0, calling = false, asking = false, shown = 0, bell = 0, left = -1, stand = [], live = [], saved = [], skel = null, armed = false, cut = null, gap = null, gone = '';   // cut = how many turns they'd heard when the line went down · gap = the rooms called in the meantime (missed) · gone = why there's no line at all · stand = what each floor plan looks like and what counts on it · live = the same, without the few seconds of mercy · skel = where the skeleton key is, { i: plan, n: room }
const shape = () => SHAPES[S && S.shape] || SHAPES.KEY;
const key = () => KEEP + TOKEN.slice(0, 9) + '-' + game;
function keep() { if (drill || !game) return; try { localStorage.setItem(key(), JSON.stringify({ marks: marks.map(m => [...m]), hold: holdTo, slips, skel, cut, gap })); } catch (e) { /* private window: it lasts as long as the page */ } }
function recall() {
  marks = cards.map(() => new Set()); saved = []; stand = []; skel = null; armed = false; holdTo = 0; slips = 0; if (drill) return;
  try {
    const s = JSON.parse(localStorage.getItem(key())); if (s) { marks = cards.map((c, i) => new Set((s.marks[i] || []).filter(n => c.includes(n)))); holdTo = Math.min(Number(s.hold) || 0, Date.now() + LONG); slips = Math.max(0, Number(s.slips) || 0); const k = s.skel; if (k && cards[k.i] && cards[k.i].includes(k.n) && k.n) skel = { i: k.i, n: k.n }; if (cut == null && s.cut > 0) cut = s.cut; if (!gap && Array.isArray(s.gap)) gap = s.gap.filter(n => n && cards.some(c => c.includes(n))); if (gap && !gap.length) gap = null; }
    Object.keys(localStorage).filter(k => k.startsWith(KEEP + TOKEN.slice(0, 9) + '-') && k !== key()).forEach(k => localStorage.removeItem(k));   // an older game's marks
  } catch (e) { /* nothing kept */ }
}
addEventListener('storage', e => { if (!drill && game && e.key === key() && view === 'game') { recall(); settle(); still(); } });   // the same link open twice

/* ---------- the loop: ask, take in the answer, wait 4 to 5 seconds, ask again ---------- */
async function beat() {
  if (asking) return; clearTimeout(timer); asking = true; const mine = run;
  const sent = Date.now(), r = await ask({ do: S && S.game === game && cards.length ? 'poll' : 'open', t: TOKEN, ...(slips && { w: slips }) });
  asking = false; if (mine !== run) return beat();
  take(r, Date.now() - sent > TIMEOUT + 3000); again();   // that long means the phone was asleep, not that the line was down
}
let nextTry = 0;
function again(ms = pace()) { clearTimeout(timer); nextTry = ms == null ? 0 : Date.now() + ms; if (ms != null) timer = setTimeout(beat, ms); }
function pace() {
  if (gone === 'lost') return 8000 + Math.random() * 8000;   // nobody's picking up: keep dialling, but not all at once
  if (gone || (S && (S.code || S.phase === 'over'))) return null;   // nothing more to hear
  if (miss) return Math.min(20000, 2500 * 2 ** Math.min(miss, 3)) * (.7 + Math.random() * .6);
  if (!S || S.phase === 'live') return (document.hidden ? 15000 : cards.length ? 4000 : 9000) + Math.random() * 1000;
  const left = S.start ? S.start - now() : Infinity; return left > 75000 ? Math.min(left - 40000, 60000 + Math.random() * 20000) : Math.max(1200, Math.min(left, 25000)) + Math.random() * 2500;   // before the game: once a minute, then right after it starts
}
function take(r, asleep) {
  if (!r || (!r.ok && r.code !== 'token' && r.code !== 'nowhere')) { miss++; if (cut == null && shown && !asleep) { cut = shown; keep(); } if (!S && miss > 3 && picked) dead('lost'); else if (miss > 1) note('The line is breaking up. I\'m still here, so keep connecting rooms while it comes back.'); return; }
  if (miss) { miss = 0; note(''); }
  if (!r.ok) return dead(r.code);
  const dealt = r.cards && r.cards.length !== cards.length; if (r.file) file = r.file; if (r.cards) { cards = r.cards; score = r.score || null; }
  gone = ''; S = r; if (r.game !== game) { if (game) cut = gap = null; game = r.game; recall(); shown = 0; left = -1; hall.reset(); build(); } else if (dealt) { recall(); build(); if (!drill) told = false; }   // handed out while they were waiting: show them what they got
  if (!drill && r.slips && r.slips[0] > slips) { slips = r.slips[0]; holdTo = Math.max(holdTo, Math.min(r.slips[1] - now(), LONG) + Date.now()); keep(); still(); }   // they guessed on another phone, or this one forgot
  document.querySelectorAll('.file').forEach(n => { n.textContent = drill ? 'Practice' : 'File ' + file; });
  if (view === 'dead') { view = 'gate'; }
  if (picked) stage(); else gateNote();
}
/* The info page and the how-to normally come while people wait for the game. Two kinds of people never wait: whoever opens the practice line, and whoever
   picks up after the game has begun. first = which of the two is reading now ('drill' or 'late'). It's remembered on the phone, so a reload in the middle of a game goes straight back in. */
let first = '', read = false;
const READ = 'leads-room-read'; function hasRead() { if (!read) try { read = localStorage.getItem(READ) === '1'; } catch (e) { /* private window: as long as the page */ } return read; }
function gotIt() { if (read) return; read = true; try { localStorage.setItem(READ, '1'); } catch (e) { /* the same */ } }
function intro(kind) {
  if (first === kind) return; first = kind; if (kind === 'drill') { document.querySelectorAll('.file').forEach(n => { n.textContent = 'Practice'; }); go('bill'); return bill(); }
  howto();
}
function howto() {
  const late = first === 'late'; go('lobby'); lobby(); $('lobby-h').textContent = 'Here\'s how it works.';
  $('when').textContent = late ? 'The game has already started, but you can still get a key. Read this quickly, then come and help me.' : 'This is how the real game goes. The practice round is shorter, and nothing in it counts.';
  $('start').textContent = $('start2').textContent = late ? 'Take me to the game' : 'Start the practice round';
}
/** the right screen for what we know */
function stage() {
  if (!S) return go('lobby'), lobby();
  if (S.code) return finish(true);
  if (S.phase === 'over') return finish(false);
  if (S.phase === 'live' && cards.length && !drill && view !== 'game' && !hasRead()) return intro('late');   // they came late: nobody plays without having seen how it works
  if (S.phase === 'live' && cards.length) { if (view !== 'game') { go('game'); if (!drill) awake(); } return rooms(); }
  if (drill) { if (view !== 'game') go('game'); return rooms(); }
  if (S.phase === 'soon' && !told) return go('bill'), bill();
  go('lobby'); lobby(); gotIt();
}
function go(v) {
  if (view === v) return; view = v; halted = ''; $('halt').hidden = true; $('game').classList.remove('halted'); choose(null); for (const id of ['gate', 'bill', 'lobby', 'game', 'end', 'dead']) $(id).hidden = id !== v;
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
  $('door-s').hidden = true; $('door-t').hidden = false; say('You can wait in here. There\'s a phone ringing in there, and it\'s for you. Press Open the door.');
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
  if (Q.has('practice') && !TOKEN) return intro('drill');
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
  const n = cards.length, s = n ? score : null, as = JSON.stringify([game, n, s, first]); if (billed === as) return; billed = as;
  const lost = s && !s.found, points = s ? Math.max(0, s.points) : 0, refs = s ? Math.max(0, s.referrals) : 0, W = ['', 'one floor plan', 'two floor plans', 'three floor plans'];
  $('bill-h').textContent = n ? 'You get ' + W[n] + '.' : 'Your floor plans aren\'t ready yet.';
  $('bill-p').textContent = !n ? 'Everybody gets at least one. You can get up to three, depending on your add reqs and referrals, and I haven\'t counted those yet.' : n > 1 ? 'Everybody gets one. The rest came from what you\'ve done so far. I went through your file and added it up.' : 'Everybody gets at least one, and you only need one to win. The extra ones come from add reqs and referrals.';
  $('dealt').replaceChildren(...[1, 2, 3].map(i => { const li = el('li', i <= n ? 'got' : ''), p = el('i'); if (i <= n) p.append(svg('svg', { viewBox: '0 0 30 30' }, svg('use', { href: '#cctv' }))); li.append(p, el('span', '', i <= n ? 'Plan ' + i : n ? 'Not yours' : 'Not yet')); return li; }));
  const none = n ? '' : 'Not counted yet';   // floor plans but no score: the service didn't say, so the page only explains the rules
  $('add-n').textContent = lost ? 'Not found' : s ? points + ' of ' + many(s.most, 'point') : none; $('add-t').replaceChildren(...(n && !s ? [] : [tally(Math.floor(points), s ? s.most : 23)]));
  $('add-p').textContent = lost ? 'You aren\'t on the add req list, so you get one floor plan. If that\'s wrong, tell the core team.' : 'There are nine tasks. An easy one is worth 1 point, a medium one 3 and a hard one 5.';
  $('ref-n').textContent = !s ? none : refs ? refs + (refs === 1 ? ' person' : ' people') : 'Nobody'; $('ref-t').replaceChildren(...(refs ? [tally(refs, 0)] : []));
  const top = s && s.top > 0 ? s.top : 0; $('place').hidden = !top; $('place-n').textContent = top ? 'Top ' + top + '%' : ''; $('place-t').replaceChildren(...(top ? [placed(top)] : []));   // the lower 40% isn't told: the service doesn't send it
  $('sum-n').textContent = n || '?'; $('bill-pen').textContent = ['there\'s still time', 'one is enough', 'not bad at all', 'you\'ve been busy'][n];
  $('lift').querySelectorAll('li').forEach(li => { const on = +li.dataset.n === n; li.classList.toggle('on', on); const tag = li.querySelector('em'); if (tag) tag.remove(); if (on) li.append(el('em', '', 'You\'re here')); });
  $('bill-l').textContent = !n ? 'I\'ll count once, right before the floor plans are handed out. Anything you finish before then still goes in.' : (S.rehearsal && s ? 'The numbers on your bill are made up, because this is a rehearsal. ' : '') + 'I only count once, when the floor plans are handed out, so yours won\'t change now.' + (n > 1 ? ' Finishing any one of them is enough, so each extra one is another chance.' : '');
  if (first === 'drill') {   // the practice line doesn't know who's calling, so it only explains
    $('bill-h').textContent = 'First, your floor plans.'; $('bill-p').textContent = 'You play on them. Everybody gets at least one, and you can get up to three, depending on your add reqs and referrals. For practice, you get two.';
    $('add-n').textContent = $('ref-n').textContent = ''; $('bill-pen').textContent = 'yours is on your own line'; $('bill-l').textContent = 'This is the practice line, so I don\'t have your file here. Your own link shows how many you got and why.'; $('told').textContent = 'Show me how to play'; return;
  }
  $('told').textContent = n ? (n > 1 ? 'Show me my floor plans' : 'Show me my floor plan') : 'Wait on the line';
}
$('told').onclick = () => { sound.pencil(); if (first === 'drill') return howto(); told = true; stage(); };
$('start').onclick = $('start2').onclick = () => { const drilling = first === 'drill'; first = ''; gotIt(); sound.pencil(); if (drilling) drillStart(); else stage(); }; $('why').onclick = () => { told = false; stage(); };

/* ---------- waiting on the line ---------- */
function lobby() {
  for (const id of ['start-p', 'start2-p']) $(id).hidden = !first; $('try-p').hidden = !!first; $('mine').hidden = first === 'drill'; if (first === 'drill') { $('clock').hidden = true; return; } if (!first) $('lobby-h').textContent = 'Stay close to the phone.';
  if (!S) { $('when').textContent = 'Connecting you now.'; $('clock').hidden = true; return; }
  if (!first) $('when').textContent = S.phase === 'live' ? 'The game has started, but your floor plans aren\'t here yet. Stay on the line.' : S.start ? 'I\'ll read out the first room on ' + when(S.start) + '. Leave this open, and it starts by itself.' : 'There\'s no time for the call yet. You\'ll get it by email, and it will show up here too.';
  const mins = Math.max(5, Math.round(S.every * S.max / 300) * 5); $('r-every').textContent = many(S.every, 'second'); $('r-of').textContent = many(S.of, 'key'); $('r-mins').textContent = mins === 60 ? 'an hour' : mins + ' minutes'; document.querySelectorAll('.shape').forEach(n => { n.textContent = shape().name; }); if (S.rehearsal) $('lobby-h').textContent = 'This is a rehearsal.';
  $('plans-p').textContent = cards.length ? 'You get ' + many(cards.length, 'floor plan') + ' for this game. ' + (cards.length > 1 ? 'You only have to finish one of them.' : 'You only need the one.') : 'They\'re still being drawn up. They\'ll be here before the game starts.';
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
  if (view === 'dead' && gone === 'lost') { const s = Math.ceil((nextTry - Date.now()) / 1000); $('dead-s').textContent = asking || s <= 0 ? 'Dialling again.' : 'I\'ll dial again in ' + many(s, 'second') + '.'; }
  if (!S) return; const n = now();
  if (view === 'lobby') { if (S.start && S.phase === 'soon' && S.start > n) flip($('clock'), S.start - n); else $('clock').hidden = true; if (S.start && S.start <= n && S.phase === 'soon') $('when').textContent = 'It\'s time. Hold on, I\'m putting you through.'; }
  if (view === 'end' && !drill && S.openAll) { if (S.openAll > n) flip($('end-clock'), S.openAll - n); else if (!opened && !S.code) finish(false); }
  if (view === 'game') { halt(); const due = S.calls.length * S.every * 1000 - played(S, n), k = Math.max(0, Math.min(1, due / (S.every * 1000))); $('next').style.transform = `scaleX(${k})`; $('next').parentNode.classList.toggle('soon', k < .2); }
  if (drill && real && real.start && real.start - (Date.now() + skew) < 20000) { drillStop(); note('That\'s enough practice. The real one is about to start.'); }
}
setInterval(clocks, 200);

/* ---------- floor plans ---------- */
/** what's plugged in: a short cable through the wall between every two neighbours that both count */
function wire(p, i) {
  const at = k => [(k % 5) * 100 + 50, Math.floor(k / 5) * 100 + 50], on = k => had(i, stand[i], k), d = [...Array(25).keys()].filter(on).map(k => { const [x, y] = at(k); return (k % 5 < 4 && on(k + 1) ? `M${x + 36} ${y}q14 9 28 0` : '') + (k < 20 && on(k + 5) ? `M${x} ${y + 36}q-9 14 0 28` : ''); }).join('');
  let w = p.querySelector('.wires'); if (!w) { w = svg('svg', { viewBox: '0 0 500 500', preserveAspectRatio: 'none', class: 'wires', 'aria-hidden': 'true' }, svg('path', { 'vector-effect': 'non-scaling-stroke' })); p.querySelector('.grid').append(w); }
  w.firstChild.setAttribute('d', d);
}
const RINGS = ['M50 7H76Q93 7 93 24V71Q93 88 76 88H24Q7 88 7 71V24Q7 7 24 7H50', 'M24 7Q7 7 7 24V71Q7 88 24 88H76Q93 88 93 71V24Q93 7 76 7H24', 'M93 47V71Q93 88 76 88H24Q7 88 7 71V24Q7 7 24 7H76Q93 7 93 24V47', 'M7 47V24Q7 7 24 7H76Q93 7 93 24V71Q93 88 76 88H24Q7 88 7 71V47'];   // the cable round a connected room, plugged in at a different side each time
const cctv = () => svg('svg', { viewBox: '0 0 30 30', 'aria-hidden': 'true' }, svg('use', { href: '#cctv' })), art = (id, box, cls) => svg('svg', { viewBox: box, 'aria-hidden': 'true', focusable: 'false', ...(cls && { class: cls }) }, svg('use', { href: '#' + id }));
/** which cells matter on plan i: the shape, or everything once there's a sign on it */
const signOn = i => S && S.sign && S.sign.card === i + 1 ? S.sign.turn : 0, goal = i => signOn(i) ? WHOLE : shape().cells;
const edges = (cells, k) => { const inside = x => x === FREE || cells.includes(x); return [['t', k < 5 || !inside(k - 5)], ['r', k % 5 === 4 || !inside(k + 1)], ['b', k > 19 || !inside(k + 5)], ['l', k % 5 === 0 || !inside(k - 1)]].filter(x => x[1]).map(x => x[0]); };   // a red pencil line around the outside of it
function plan(c, i, live) {
  const p = el(live ? 'section' : 'div', 'plan'), h = el('header'), g = el('div', 'grid'), L = el('div', 'cols'); p.setAttribute('aria-label', 'Floor plan ' + (i + 1)); if (!live) p.setAttribute('role', 'group');
  h.append(el('h4', '', 'Floor plan ' + (i + 1)), el('span', 'vt togo', live ? '' : cards.length > 1 ? (i + 1) + ' of ' + cards.length : drill ? 'Practice' : file)); [...LETTERS].forEach(x => L.append(el('span', '', x))); L.setAttribute('aria-hidden', 'true');
  g.append(...c.map((n, k) => {
    if (k === FREE) { const f = el('div', 'room free'); f.setAttribute('role', 'img'); f.setAttribute('aria-label', 'Middle room, already yours'); f.append(cctv()); return f; }
    const b = el(live ? 'button' : 'div', 'room', n); if (live) { b.type = 'button'; b.dataset.n = n; b.dataset.c = i; b.dataset.k = k; b.setAttribute('aria-pressed', 'false'); } else if (shape().cells.includes(k)) b.classList.add('want', ...edges(shape().cells, k)); return b;
  }));
  p.append(h, L, g); if (!live) return p;
  const btn = (cls, text, ...kids) => { const b = el('button', cls); b.type = 'button'; b.dataset.c = i; b.append(...kids, el('span', '', text)); return b; };
  p.append(btn('btn call', 'Call it in', svg('svg', { viewBox: '0 0 28 28', 'aria-hidden': 'true' }, svg('path', { d: 'M7 3l5 1 1 6-3 2c1 3 3 5 6 6l2-3 6 1 1 5c0 2-2 4-4 4C11 25 3 17 3 7c0-2 2-4 4-4z', fill: 'currentColor' }))));
  const one = btn('btn take', 'Take one key instead'); one.hidden = true; p.append(one, art('watch', '0 0 60 104', 'watch')); return p;
}
function label(b, i) { const k = +b.dataset.k, sk = skel && skel.i === i && skel.n === +b.dataset.n; b.setAttribute('aria-label', name(+b.dataset.n) + (signOn(i) ? '' : shape().cells.includes(k) ? ', part of the ' + shape().name : '') + (stand[i].doors.has(k) ? ', door open, already yours' : sk ? ', opened with your clearance pass' : gap && gap.includes(+b.dataset.n) && needs(+b.dataset.n).includes(i) ? ', called while you were cut off' : '')); }
function build() {
  $('plans').replaceChildren(...cards.map((c, i) => plan(c, i, true))); $('preview').replaceChildren(...cards.map((c, i) => plan(c, i, false))); $('plans').dataset.n = $('preview').dataset.n = cards.length; $('preview').classList.add('still');
  settle();
}
/* A room counts if it's connected and the call still stands, if its door was left open, or if their clearance pass is on it. When something gets taken off a finished plan, the plan stays the way it was for
   a few more seconds, so whoever is already reaching for the button still makes it (the service allows the same) */
const had = (i, h, k) => k === FREE || h.doors.has(k) || (h.on[k] && marks[i].has(h.card[k])) || (!!skel && skel.i === i && skel.n === h.card[k]), missing = (i, h = stand[i], cells = goal(i)) => cells.filter(k => !had(i, h, k));
const togo = i => missing(i).length, full = i => !togo(i), spared = i => !!S && (saved[i] || 0) > played(S, now()), given = () => !!S && S.calls.includes('M'), inHand = () => given() && !skel;
let sparing = 0;
/** After the calls changed: work out every plan again, unplug the rooms that no longer count, and draw it all. news = the turns that just came in, if they should be seen happening */
function settle(news = [], fresh) {
  if (!cards.length) return; const T = S ? S.calls : [], last = T.reduce((a, x, i) => typeof x === 'string' && 'CUS'.includes(x[0]) ? i : a, -1), until = last < 0 ? 0 : last * S.every * 1000 + SPARE, at = S ? played(S, now()) : 0; clearTimeout(sparing); if (skel && !given()) skel = null;
  cards.forEach((c, i) => {
    const sign = signOn(i), h = live[i] = holds(c, T, sign); saved[i] = 0;
    if (until > at && !(sign && last >= sign)) { const before = holds(c, T.slice(0, last), sign); if (!missing(i, before).length && missing(i, h).length) { saved[i] = until; stand[i] = before; return; } }
    stand[i] = h; [...marks[i]].forEach(n => { if (!h.on[h.card.indexOf(n)]) marks[i].delete(n); });
  });
  if (!inHand()) armed = false; keep(); if (cards.some((c, i) => spared(i))) sparing = setTimeout(() => settle(news.filter(x => x[0] !== 'O')), until - at + 60);
  paintMarks(fresh, news);
}
const DRAWN = 'M8 5C34 3 68 4 93 6C97 34 95 67 95 93C68 97 33 96 6 95C3 66 4 33 6 7';   // the pencil line around a whole floor
/** the rooms in the order they're in by now; when two rows trade places, they're seen doing it */
function arrange(p, i, moving) {
  const g = p.querySelector('.grid'), free = g.querySelector('.free'), at = {}, cells = goal(i), seenAt = moving && !calm.matches; g.querySelectorAll('.room[data-n]').forEach(b => { at[b.dataset.n] = b; }); const was = seenAt ? Object.fromEntries(Object.entries(at).map(([n, b]) => [n, b.offsetTop])) : null;
  stand[i].card.forEach((n, k) => { const b = k === FREE ? free : at[n]; if (g.children[k] !== b) g.insertBefore(b, g.children[k]); if (k === FREE) return; b.dataset.k = k; b.classList.remove('want', 't', 'r', 'b', 'l'); if (cells.includes(k)) b.classList.add('want', ...edges(cells, k)); });
  if (was) Object.entries(at).forEach(([n, b]) => { const d = was[n] - b.offsetTop; if (d && b.animate) { b.classList.add('moving'); b.animate([{ transform: `translateY(${d}px)` }, { transform: `translate(${d > 0 ? 5 : -5}px,${d * .5}px)` }, { transform: 'none' }], { duration: 1100, delay: b.dataset.k % 5 * 60, fill: 'backwards', easing: 'cubic-bezier(.6,0,.25,1)' }).onfinish = () => b.classList.remove('moving'); } });
}
function paintMarks(fresh, news = []) {
  $('plans').classList.toggle('armed', armed); let best = 99;
  [...$('plans').children].forEach((p, i) => {
    const sign = signOn(i), mine = news.filter(x => typeof x === 'string' && !(sign && S.calls.lastIndexOf(x) >= sign)), wiped = mine.filter(x => x[0] === 'C').map(x => +x[1]).pop(), was = [...p.querySelectorAll('.room')].map(b => +b.dataset.n || 0).join(), hung = p.classList.contains('signed');
    if (was !== stand[i].card.join() || hung !== !!sign || !p.querySelector('.want')) arrange(p, i, was !== stand[i].card.join() && mine.some(x => x[0] === 'S')); p.classList.toggle('signed', !!sign); p.querySelector('.take').hidden = !sign; if (sign && !hung) { const old = p.querySelector('.strike'); if (old) old.remove(); p.classList.remove('ready'); }
    p.querySelectorAll('.room[data-n]').forEach(b => {
      const n = +b.dataset.n, k = +b.dataset.k, on = marks[i].has(n), ajar = stand[i].doors.has(k), opened = !!skel && skel.i === i && skel.n === n, due = !ajar && !opened && !on && !!gap && gap.includes(n) && needs(n).includes(i), tag = ajar ? 'Open' : opened ? 'Yours' : due ? 'Called' : '', old = b.querySelector('.open'); b.classList.toggle('ajar', ajar || opened); b.classList.toggle('skel', opened && !ajar); b.classList.toggle('due', due);
      if ((old ? old.textContent : '') !== tag) { if (old) old.remove(); if (tag) b.append(el('span', 'open', tag)); } label(b, i);
      if (on === (b.getAttribute('aria-pressed') === 'true')) return; b.setAttribute('aria-pressed', on);
      if (!on) { const ring = b.querySelector('.ring:not(.gone)'); if (!ring) return; if (!news.length || calm.matches) return ring.remove(); ring.classList.add('gone'); ring.style.animationDelay = (wiped == null ? 0 : .12 + k % 5 * .11) + 's'; setTimeout(() => ring.remove(), 1300); return; }
      b.append(svg('svg', { viewBox: '0 0 100 95', preserveAspectRatio: 'none', class: 'ring' + (fresh ? ' new' : ''), 'aria-hidden': 'true' }, svg('path', { d: RINGS[(n * 7 + i) % 4], pathLength: 1, 'vector-effect': 'non-scaling-stroke' })));
    });
    wire(p, i);
    const lack = missing(i), n = lack.length, ok = !n, had = p.classList.contains('ready'), tag = p.querySelector('.togo'), text = ok ? 'Call it in' : n + ' to go'; best = Math.min(best, n);
    if (tag.textContent !== text) { tag.textContent = text; tag.classList.remove('bump'); void tag.offsetWidth; if (fresh) tag.classList.add('bump'); } p.classList.toggle('near', !ok && n <= 3); p.classList.toggle('one', n === 1);
    p.querySelectorAll('.want').forEach(b => b.classList.toggle('last', n === 1 && lack[0] === +b.dataset.k));
    if (wiped != null && !calm.matches && !spared(i)) { const m = el('i', 'redact', 'Redacted'); m.setAttribute('aria-hidden', 'true'); m.style.top = wiped * 20 + '%'; p.querySelector('.grid').append(m); setTimeout(() => m.remove(), 2300); }
    if (ok === had) return; p.classList.toggle('ready', ok); if (!ok) return p.querySelector('.strike').remove();
    p.querySelector('.grid').append(svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'strike', 'aria-hidden': 'true' }, svg('path', { d: sign ? DRAWN : shape().draw, pathLength: 1 })));
    if (fresh) { sound.line(); buzz([20, 40, 20, 40, 60]); say(sign ? 'That\'s every room on floor plan ' + (i + 1) + '. Call it in.' : 'That\'s the whole ' + shape().name + ' on floor plan ' + (i + 1) + '. Call it in.'); }
    if (fresh && innerWidth < 760) p.querySelector('.call').scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  });
  const b = $('skel'); b.hidden = !inHand() || view !== 'game' || S.phase !== 'live'; b.classList.toggle('on', armed); b.setAttribute('aria-pressed', armed); $('skel-t').textContent = armed ? 'Tap the room you want to open' : 'Use your clearance pass'; $('game').classList.toggle('holding', !b.hidden);
  if (choice && (choice.what === 'pick' || !signOn(choice.i)) && !full(choice.i)) { choose(null); note('They got to that plan before you picked, so keep going.'); }
  gapPaint(); terms(); heat(best);
}
/** How fast the heart beats: it goes up as the keys run out and as you get close */
function heat(best) {
  if (view !== 'game' || !S || S.phase !== 'live' || (halted && halted !== 'soon')) { $('game').style.setProperty('--heat', 0); return sound.pulse(0); } const used = 1 - S.left / Math.max(1, S.of), h = Math.max((used - .35) / .65, S.calls.includes('L') ? .55 : 0, S.close && S.close >= S.left ? .8 : 0, [1, .85, .5, .25][best] || 0), v = Math.max(0, Math.min(1, h));
  sound.pulse(v); $('game').style.setProperty('--heat', v.toFixed(2)); $('game').classList.toggle('hot', v >= .5);
}
$('plans').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !S || calling || choice) return; const i = +b.dataset.c;
  if (Date.now() < holdTo) return; if (b.classList.contains('call')) return callIn(i); if (b.classList.contains('take')) return choose('one', i);
  const n = +b.dataset.n, k = +b.dataset.k, on = stand[i].on[k] || live[i].on[live[i].card.indexOf(n)], mine = skel && skel.i === i && skel.n === n; if (marks[i].has(n) || stand[i].doors.has(k)) return;
  if (mine) { skel = null; if (!on) { sound.latch(); note('You took your clearance pass back. You can still use it on another room.'); keep(); return paintMarks(true); } }   // it's been called by now: connect it, and the pass is free again
  if (!on && armed) { skel = { i, n }; armed = false; keep(); sound.happen('O'); buzz([15, 40, 15]); say(name(n) + ' is open.'); return paintMarks(true); }
  if (!on) return roomsOf(S.calls).slice(-PAST).includes(n) ? hold(SLIP, name(n) + why(n) + ' You did hear it, so that isn\'t a warning. Hold still.') : slip(name(n) + why(n));
  marks[i].add(n); keep(); sound.plug(); buzz(12); paintMarks(true);
});
/** why a room that isn't out can't be connected */
function why(n) { const T = S.calls, at = T.reduce((a, x, i) => typeof x !== 'string' && [].concat(x).includes(n) ? i : a, -1); return at < 0 ? ' hasn\'t been called.' : T.lastIndexOf('U' + n) > at ? ' was taken off the record, so it has to come up again.' : ' was called before they redacted that row, so it has to come up again.'; }
$('skel').onclick = () => { armed = !armed && inHand(); sound.pencil(); paintMarks(); };
$('plans').addEventListener('keydown', e => {   // arrow keys walk the floor plan
  if (e.key === 'Escape' && armed) { armed = false; return paintMarks(); }
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[e.key], b = e.target.closest('.room'); if (!d || !b) return; e.preventDefault();
  let k = +b.dataset.k + d; if (k === FREE) k += d; if (k < 0 || k > 24 || (Math.abs(d) === 1 && Math.floor(k / 5) !== Math.floor(b.dataset.k / 5))) return; b.parentNode.children[k].focus();
});
/** A guess, or calling in too early, is a warning and costs 20 seconds on every floor plan (SLIP). After three warnings each one costs three minutes (LONG): without that, tapping every
    room pays, because most of them have been called by the middle of the night. The service keeps the count too (slips_ in Code.gs), so a second phone or a cleared browser doesn't start over */
function slip(text) {
  slips++; const over = slips > WARNINGS, long = drill ? 60000 : LONG;
  hold(over ? long : SLIP, text + ' ' + (over ? 'You\'re out of warnings, so they\'ve taken your plans for ' + (drill ? 'a minute. In the real game, it\'s three.' : 'three minutes.') : slips === WARNINGS ? 'That was your last warning. Guess again and they take your plans for three minutes.' : 'That\'s warning ' + slips + ' of ' + WARNINGS + '.'));
  terms(); if (!drill) again(0);
}
/** back on the page with time left on the clock */
function still() { terms(); if (view === 'game' && holdTo > Date.now()) held(slips > WARNINGS ? 'You\'re out of warnings, and they still have your plans.' : 'You guessed, so hold still.'); }
/** the line over the plans: what a key is worth, and how many warnings they've had */
function terms() {
  if (!S) return; $('terms-t').textContent = S.sign ? 'Connect the whole plan under watch and you get 3 keys.' : S.left <= FLOOR_KEYS ? 'We\'re down to the last keys, so it\'s one each.' : 'The shaded ' + shape().name + ' gets you 1 key. The whole plan gets you 3.';
  const w = $('warns'), n = Math.min(slips, WARNINGS); w.setAttribute('aria-label', n + ' of ' + WARNINGS + ' warnings'); w.classList.toggle('out', slips >= WARNINGS); [...w.querySelectorAll('i')].forEach((x, i) => x.classList.toggle('on', i < n));
}
/** HOLD is the short one,
    for when the page thought it was fine and the service didn't: that's a slow line, not a guess */
function hold(ms, text) {
  if (!(ms > 0)) return; holdTo = Date.now() + ms; keep(); sound.still(); buzz([30, 40, 30]); held(text); say(text);
}
let holdT = 0;
function held(text) {
  const total = Math.max(1, holdTo - Date.now()); clearInterval(holdT); $('hold-t').textContent = text; $('hold').hidden = false; $('game').classList.add('held');
  const step = () => { const left = holdTo - Date.now(); $('hold-b').style.transform = `scaleX(${Math.max(0, left / total)})`; const s = Math.max(1, Math.ceil(left / 1000)); $('hold-n').textContent = s > 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : s; if (left <= 0) { clearInterval(holdT); $('hold').hidden = true; $('game').classList.remove('held'); } }; step(); holdT = setInterval(step, 60);
}

/* ---------- the next turn ---------- */
const seen = () => view === 'game' && !document.hidden;   // is anybody looking at the game right now?
function rooms() {
  const T = S.calls, n = T.length; $('cam').textContent = drill ? 'Practice' : S.rehearsal ? 'Rehearsal' : 'Cam 05'; $('leave').hidden = !drill; rack(); near(); const since = cut; if (cut != null) { cut = null; keep(); }
  if (!n) { $('said').textContent = 'Here we go. Have your pencil ready.'; $('past').textContent = ''; if (!bell) { bell = 1; sound.ring(); } return; }
  if (n === shown) return; const first = !shown, news = T.slice(shown), jump = first ? n > 1 : news.length > 2, x = T[n - 1], what = typeof x === 'string', all = roomsOf(T), here = what ? [] : [].concat(x), off = T.lastIndexOf('B'), dark = off >= 0 && n - 1 - off <= DARK; shown = n;
  settle(jump ? [] : news); $('game').classList.toggle('last', T.includes('L')); hall.red = T.includes('L'); if (dark !== hall.cut) { hall.power(dark, jump); $('game').classList.toggle('cut', dark); if (!dark && !jump) sound.happen('back'); }
  hall.show(all.map(name), jump, here.length || 1);
  const before = all.slice(0, all.length - here.length), again = here.some(v => before.includes(v)), of = a => a[n % a.length];
  const [text, stamp] = what ? HAPPENS[x[0]](x) : [list(here.map(name)) + '. ' + (here.length > 2 ? of(THREE) : here.length > 1 ? of(PAIR) : again ? of(AGAIN) : SAID[(n - 1) % SAID.length])];
  $('said').textContent = text; $('said').classList.toggle('news', what);
  $('past').replaceChildren(...(dark ? [el('span', '', 'No picture on this floor')] : before.length ? [el('span', '', what ? 'Last rooms' : 'Before that'), ...before.slice(-PAST).reverse().map(v => el('b', '', name(v)))] : [el('span', '', 'The first room')]));
  const listed = since != null && missed(since, T, dark ? [] : [...before.slice(-PAST), ...here]);
  if (first && n > PAST + 1 && !listed && !gap) note([...marks].some(m => m.size) || S.sign ? 'There you are. Your rooms are still connected, but I only repeat the last four rooms. Check those first.' : 'You came in late, and ' + many(all.length, 'room') + ' have already gone by. They do come up again, so listen closely from here.' + (inHand() ? ' There\'s also a clearance pass at the bottom of your screen, and it opens any one room.' : ''));
  if (!jump) news.slice(0, -1).filter(v => typeof v === 'string' && v !== 'W' && v !== 'N').forEach(v => note(HAPPENS[v[0]](v)[0]));   // two turns came in together: the first one still gets said
  if (what && !jump) { if (stamp) flash(stamp); hall.happen(x[0], S.every, x[0] === 'U' ? name(+x.slice(1)) : ''); sound.happen(x[0]); if (seen()) buzz(x[0] === 'C' || x[0] === 'S' ? [60, 40, 60] : 40); }
  if (here.length && (!first || !jump)) { here.forEach((v, i) => sound.room(name(v)[0], i * 1.1)); if (seen()) buzz(30); }
  say(text); if (Date.now() < holdTo && $('hold').hidden) still();
}
/* ---------- when the line goes down ---------- */
/** the floor plans that still need room n: it counts, and it isn't connected */
const needs = n => cards.flatMap((c, i) => { const h = live[i], k = h ? h.card.indexOf(n) : -1; return k >= 0 && h.on[k] && !h.doors.has(k) && !marks[i].has(n) ? [i] : []; });
/** 0 = room n is part of the shape on a plan that still needs it, 1 = it only matters for the whole floor */
const aside = n => needs(n).some(i => goal(i).includes(live[i].card.indexOf(n))) ? 0 : 1;
const gapList = () => $('gap-l').replaceChildren(...gap.map(n => { const l = el('li', aside(n) ? '' : 'w', name(n)); l.dataset.n = n; return l; }));
/** Somebody whose line went down gets told, once, which rooms they didn't hear. Everybody else only ever sees the last four. true = it's been said */
function missed(since, T, inSight) {
  const news = T.slice(since), all = [...new Set(roomsOf(news))], mine = [...new Set([...(gap || []), ...all])].filter(n => needs(n).length), moved = news.some(x => typeof x === 'string' && 'CSU'.includes(x[0]));
  if (news.length < 2) return false; const lead = 'I called ' + many(all.length, 'room') + ' while your line was down', also = moved ? ' They changed the record too, so some of your connections may have moved or gone. What\'s on your plans now is right.' : '';
  if (!mine.some(n => !inSight.includes(n))) { if (news.length > 2) note('There you are. ' + lead + ', and ' + (mine.length ? 'the ones you need are still up there on the screen.' : 'you didn\'t need any of them.') + also); return news.length > 2; }
  gap = mine.sort((x, y) => aside(x) - aside(y) || x - y); keep(); note('');
  $('gap-p').textContent = lead + '. You still need ' + (mine.length === 1 ? 'this one, and it\'s' : 'these, and they\'re') + ' marked on your ' + (plural() ? 'plans' : 'plan') + '.'; $('gap-s').textContent = also.trim(); $('gap-s').hidden = !also;
  gapList(); paintMarks(); scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); say($('gap-p').textContent + ' ' + list(gap.map(name)) + '.' + also); return true;
}
function gapPaint() {   // it stays where it is until they put it away, so the plans never jump under a finger
  const box = $('gap'); box.hidden = !gap; if (!gap) return; if (!$('gap-l').children.length) { $('gap-s').hidden = true; $('gap-p').textContent = 'I called these while your line was down, and they\'re marked on your ' + (plural() ? 'plans' : 'plan') + '.'; gapList(); }
  const open = gap.filter(n => needs(n).length); if (open.length < gap.length) { gap = open; keep(); }   // connected, or it doesn't count any more: crossed out for good, even if it's called again later
  for (const l of $('gap-l').children) l.classList.toggle('done', !gap.includes(+l.dataset.n)); $('gap-x').textContent = gap.length ? 'Put this away' : 'All caught up'; box.classList.toggle('done', !gap.length);
}
$('gap-x').onclick = () => { gap = null; $('gap-l').replaceChildren(); keep(); paintMarks(); };

/** The clock can stop for everybody: because somebody stopped it, or because nobody could reach the front desk for a while. S.holds says when, and when it starts again */
let halted = '';
function halt() {
  const n = now(), H = S.holds || [], h = H.find(([from, to]) => n >= from && (!to || n < to)), as = h ? h[1] ? 'back' : 'held' : H.some(([from]) => from > n) ? 'soon' : '', was = halted;
  if (as === 'back') { const s = Math.ceil((h[1] - n) / 1000); $('halt-n').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  if (as === was) return; halted = as; $('halt').hidden = !h; $('game').classList.toggle('halted', !!h); $('halt').classList.toggle('held', as === 'held'); $('halt-t').textContent = as === 'back' ? 'Back in' : 'Please hold'; if (as !== 'back') $('halt-n').textContent = 'Stay on the line';
  const text = { soon: 'They\'re about to stop the clock for everybody. Stay on the line, and leave your plans the way they are.', held: 'They\'ve stopped the clock for everybody. Your rooms stay connected, and if you\'ve finished a plan, you can still call it in.',
    back: was === 'held' ? 'We\'re about to carry on from the same room. Get your pencil ready.' : 'The line went dead for everybody, so the clock stopped too. We carry on from the same room in a few seconds.' }[as];
  if (text) { note(text); say(text); } else { note(''); if (was !== 'soon') { flash('We\'re back on'); if (seen()) buzz(40); } }
  if (h && !(was === 'held' || was === 'back')) sound.happen('B'); else if (!as && was !== 'soon') sound.happen('back'); paintMarks();
}

/** How many other people are one room away. Only the number: who they are never leaves the service */
let close = -1, stepped = 0;
function near() {
  const n = S.close, on = n != null; $('near').hidden = !on; $('game').classList.toggle('counted', on); if (!on) { close = -1; return; }
  const last = n > 0 && S.left <= n, who = n === 1 ? 'Somebody else is' : n + ' others are'; $('near-t').textContent = !n ? 'Nobody else is one room away' : last ? who + ' one room from the last ' + (S.left === 1 ? 'key' : S.left + ' keys') : who + ' one room away';
  $('near').classList.toggle('tense', last || n >= 10); const box = $('near-i'), k = last ? 0 : Math.min(8, n); while (box.children.length > k) box.lastChild.remove(); while (box.children.length < k) box.append(el('i'));
  if (close >= 0 && n > close && seen()) { const b = $('near'); b.classList.remove('up'); void b.offsetWidth; b.classList.add('up'); if (Date.now() - stepped > 15000) { stepped = Date.now(); sound.steps(); } } close = n;
}

/* ---------- the keys: how many are left on the rack, and what happens when somebody gets one ---------- */
const COUNT = { 40: 'Forty keys left', 20: 'Twenty keys left', 10: 'Ten keys left', 5: 'Five keys left', 3: 'Three keys left', 2: 'Two keys left', 1: 'One key left' };
function rack() {
  const box = $('rack'), of = Math.min(120, S.of), up = Math.ceil(S.left * of / Math.max(1, S.of)); if (box.children.length !== of) box.replaceChildren(...Array.from({ length: of }, () => el('i')));
  const was = left, k = was - S.left, show = was >= 0 && k > 0 && seen(); [...box.children].forEach((n, i) => { const off = i >= up; if (off && !n.classList.contains('off')) n.style.transitionDelay = show ? Math.min(1.4, (up + Math.round(k * of / S.of) - 1 - i) * .14) + 's' : '0s'; n.classList.toggle('off', off); });
  const were = going; going = Math.max(0, (S.going || 0) - (S.sign ? 1 : 0)); if (choice) choiceSay(); if (S.left === was) { if (was >= 0 && going > were && seen()) flash('Somebody\'s staying'); return; } left = S.left; $('keys').hidden = false; $('keys').classList.toggle('few', S.left <= 10); const b = $('left'); b.textContent = S.left; $('left-t').textContent = S.left === 1 ? 'key left' : 'keys left';
  if (!show) return; b.classList.remove('drop'); void b.offsetWidth; b.classList.add('drop');
  const mark = Object.keys(COUNT).map(Number).sort((x, y) => x - y).find(m => S.left <= m && was > m && m < S.of); flash(mark === S.left ? COUNT[mark] : k === 1 ? 'Somebody got a key' : k >= FLOOR_KEYS && going < were ? 'Somebody got three' : k + ' keys just went', true); if (mark === S.left) say(COUNT[mark]);
  hall.run(Math.min(3, k)); sound.taken(Math.min(3, k), mark === S.left); buzz([25, 50, 25]); const g = $('game'); g.classList.remove('hit'); void g.offsetWidth; g.classList.add('hit');
}
let going = 0, flashes = [], flashT = 0; new ResizeObserver(() => { $('game').style.setProperty('--cap', $('said').offsetHeight + 'px'); hall.cap = $('hall').getBoundingClientRect().bottom - $('said').getBoundingClientRect().top; }).observe($('said'));
/** One thing at a time gets stamped across the picture. If they pile up, only the newest waits */
function flash(text, key) {
  if (document.hidden) return; if (flashT) { flashes = [[text, key]]; return; }
  const f = $('flash'); f.textContent = text; f.className = key ? 'key' : ''; f.hidden = false; void f.offsetWidth; f.classList.add('go');
  flashT = setTimeout(() => { flashT = 0; f.hidden = true; f.classList.remove('go'); const n = flashes.shift(); if (n) flash(...n); }, 1900);
}
let noteT = 0;
function note(t) { const n = $('note'); clearTimeout(noteT); n.textContent = t || ''; n.hidden = !t; if (t) noteT = setTimeout(() => { if (!miss && halted !== 'held') n.hidden = true; }, 14000); }

/* ---------- calling it in ---------- */
function callIn(i) {
  const lack = missing(i); if (lack.length === 1 && inHand()) { skel = { i, n: stand[i].card[lack[0]] }; armed = false; keep(); sound.latch(); paintMarks(true); note('You were one room short, so I used your clearance pass on ' + name(skel.n) + '.'); }
  if (!full(i)) return slip('You\'re not there yet. That plan still needs ' + many(togo(i), 'room') + '.');
  if (!missing(i, stand[i], WHOLE).length) return claim(i, true);   // every room on it: that's the three
  if (S.sign) return choose('one', i);
  if (S.left <= FLOOR_KEYS) return claim(i); choose('pick', i);     // with the last few going, there's no time for the long way round
}
/* One key now, or the whole floor for three. The calls go on behind it, so it stays short, and it stays clear of the picture */
let choice = null, back = null;
function choose(what, i) {
  if (!what && !choice) return; const box = $('choice'); choice = what ? { what, i } : null; box.hidden = !what; $('plans').inert = !!what; $('game').classList.toggle('choosing', !!what); if (!what) { if (back && back.isConnected && view === 'game') back.focus({ preventScroll: true }); back = null; return; }
  back = document.activeElement; const rest = missing(i, stand[i], WHOLE).length, pick = what === 'pick';
  $('choice-h').textContent = pick ? 'That\'s a whole ' + shape().name + '.' : 'Take one key?'; $('choice-p').textContent = pick ? 'Nothing\'s yours until you pick, and ' + (halted && halted !== 'soon' ? 'other people can still take a key while we\'re on hold.' : 'I\'m still reading out rooms.') : 'You\'ll have one key, and that\'s your game finished.';
  $('one-t').textContent = pick ? 'Take my key' : 'Take one key'; $('one-p').textContent = pick ? 'You get one key, and that\'s your game finished.' : 'It gets you into room signups early.';
  $('stay-t').textContent = pick ? 'Stay for three' : 'Keep going'; $('stay-p').textContent = pick ? 'Connect the other ' + many(rest, 'room') + ' on this plan and you get three keys. Two friends get in early with you. I\'ll put it under watch, and nobody can redact it or move it after that.' : 'You still need ' + many(missing(S.sign.card - 1, stand[S.sign.card - 1], WHOLE).length, 'room') + ' on floor plan ' + S.sign.card + ' for all three.';
  choiceSay(); box.scrollTop = 0; $('choice-h').focus({ preventScroll: true }); sound.pencil();
}
function choiceSay() { const others = going; $('choice-n').textContent = (S.left === 1 ? 'There\'s only one key left.' : 'There are ' + S.left + ' keys left' + (others > 0 ? ', and ' + (others === 1 ? 'one other person is' : others + ' other people are') + ' staying for three.' : '.')) + (choice.what === 'pick' ? ' If you stay, you can still change your mind and take one, but only while there are some left.' : ''); }
$('one').onclick = () => { const c = choice; if (!c || calling) return; choose(null); claim(c.i); };
$('stay').onclick = () => { const c = choice; if (!c || calling) return; choose(null); if (c.what === 'pick') stay(c.i); };
$('not').onclick = () => choose(null);
$('choice').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); return choose(null); } if (e.key !== 'Tab') return; const all = [...$('choice').querySelectorAll('button')], a = document.activeElement, end = e.shiftKey ? all[0] : all[all.length - 1];
  if (a === end || !all.includes(a)) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
});
/** ask until somebody picks up. Asking twice is safe: the service gives the same answer to the same player */
async function dial(i, o, busy) {
  calling = true; const mine = run, b = $('plans').children[i].querySelector('.call'), label = b.lastChild; b.setAttribute('aria-disabled', 'true'); label.textContent = busy; sound.dial(); say(busy + '.');
  let r = null; for (let k = 0; k < 8 && mine === run; k++) {
    if (k) { label.textContent = 'Still ringing'; await wait(1200 + Math.random() * 1600); } r = await ask({ t: TOKEN, card: i + 1, ...(slips && { w: slips }), ...o }); if (r && (r.ok || !['busy', 'server'].includes(r.code))) break;
  }
  calling = false; if (mine !== run) return null; b.removeAttribute('aria-disabled'); label.textContent = 'Call it in';
  if (r && r.ok) return r;
  if (!r || ['busy', 'server', 'bad'].includes(r.code)) note('Nobody picked up. Your connections are safe, so press Call it in again.');
  else if (r.code === 'over') { S = { ...r, ok: true }; finish(false); }
  else if (r.code === 'token' || r.code === 'nowhere') dead(r.code);
  else if (r.code === 'limit') hold(Math.min(r.wait, 60000), 'You\'ve called too many times. Give the line a minute.');
  else if (r.code === 'locked' && r.wait > HOLD) hold(Math.min(r.wait, LONG), 'The desk isn\'t taking your call yet. Hold still.');
  else { again(0); hold(Math.min(r.wait || HOLD, HOLD), 'They checked, and that isn\'t the whole ' + (o.all ? 'floor' : shape().name) + '. Hold still for a second.'); }   // this phone may have missed something, like a row that got redacted, so look again right away
  return null;
}
async function claim(i, all) { const r = await dial(i, { do: 'claim', ...(all && { all: true }) }, 'Calling it in'); if (!r) return; S = r; if (!r.code) return stage(); keep(); clearTimeout(timer); finish(true); }
async function stay(i) {
  const r = await dial(i, { do: 'stay' }, 'Hanging the sign'); if (!r) return; S = r; if (r.code) return finish(true); if (!r.sign || r.phase !== 'live') return stage();
  settle(); rooms(); sound.sign(); buzz([20, 60, 20]); flash('Under watch'); const p = r.sign.card; note('Floor plan ' + p + ' is under watch, so nobody can redact it or move it now. You need ' + many(togo(p - 1), 'more room') + ' for all three keys.');
}

/* ---------- how it ends ---------- */
let done = '';
const codes = () => S.codes || (S.code ? [S.code] : []);
function finish(won) {
  const got = codes(), some = got.length > 1;
  const all = S.openAll, open = all && all <= now(), as = game + won + open + codes().join(); if (view === 'end' && done === as) return; const from = view, played = from === 'game', was = hall.rooms.length ? hall.rooms : roomsOf(S.calls).map(name); done = as; opened = open; sleepy();
  $('end-tag').textContent = drill ? 'Practice' : S.rehearsal ? 'Rehearsal' : won ? 'Room signups' : 'Line closed'; $('fobs').hidden = !won; $('fobs').dataset.n = got.length; $('end-clock').hidden = true; $('end-l').textContent = won && !drill && !open && all ? 'Everybody else gets in when this runs out:' : ''; $('end').querySelector('.wrap').classList.toggle('won', won);
  $('copy').hidden = !won || drill; $('copy').textContent = copyText(); $('desk').hidden = drill; $('desk').className = won ? 'btn ghost' : 'btn'; $('desk').textContent = !won && open ? 'Go to room signups' : 'Go to the front desk'; $('desk').href = '../go/?page=rooms'; $('again').hidden = !drill; $('back').hidden = !(drill && real);
  if (won) {
    $('end-h').textContent = drill ? 'That\'s how you do it.' : some ? 'You got ' + (got.length === 2 ? 'two' : 'three') + ' keys.' : 'You got a key.';
    $('fobs').replaceChildren(...got.map((c, i) => { const f = el('div', 'fob'), p = el('p'), o = el('output', '', c.slice(0, 4) + '\n' + c.slice(4)); o.setAttribute('aria-label', some ? 'Code ' + (i + 1) + ' of ' + got.length : 'Your code'); p.append(el('span', 'vt', some ? i ? 'For a friend' : 'For you' : 'Eyes on LEADS'), o, ...(some ? [] : [el('span', 'tiny', 'If found, leave it where it is')])); f.append(art('fob-art', '0 0 260 400'), p); return f; }));
    $('end-p').textContent = drill ? some ? 'In the real game, there\'s a different code on each of these, one for you and two for friends. These don\'t open anything.' : 'In the real game, there\'s a code here that gets you into room signups early. This one doesn\'t open anything.' : open ? 'Room signups are open to everybody now. You can walk straight in.' : some ? 'Keep one and send ' + (got.length === 2 ? 'the other' : 'each of the others') + ' to a friend who\'s coming to the Offsite too. Each code gets one person into room signups before everybody else, and it only works once.' + (got.length < FLOOR_KEYS ? ' It would have been three, but those were the last ones on the rack.' : '') : 'Bring it to the front desk. Type this code there and you pick your room before everybody else. It works once, for whoever uses it first, so keep it to yourself.';
    $('end-s').textContent = drill ? '' : 'The front desk asks ' + (some ? 'everybody to sign in, so each of you should use the Ateneo account you applied with. If you close this page, your link will always bring you back to these keys.' : 'you to sign in, so use the Ateneo account you applied with. If you close this page, your link will always bring you back to this key.');
  } else {
    $('end-h').textContent = drill ? 'Nobody called it in.' : S.left ? 'That was the last room.' : 'The keys are all gone.';
    $('end-p').textContent = (!drill && S.sign && !open ? 'You stayed for three, and they ran out first. ' : '') + (drill ? 'The other people on the line were faster this time. It\'s only practice. Go again.' : open ? 'Room signups are open to everybody now, and you don\'t need a key.' : all ? 'Room signups open to everybody on ' + when(all) + '. You won\'t need a key then, so come back and pick yours.' : 'Room signups open to everybody soon. We\'ll tell you when, and you won\'t need a key.'); $('end-s').textContent = drill ? '' : 'When you go, sign in with the Ateneo account you applied with.';
  }
  hall2.reset(); hall2.show(was, true); go('end'); $('end').querySelector('.wrap').classList.toggle('come', played);
  if (won) hall2.open(); else hall2.lightsOut(); if (played) sound.once(won ? 'win' : 'over', won ? .85 : .7); else sound.music('lobby');
  if (played && won) buzz([40, 60, 40, 60, 90]); say($('end-h').textContent + (won && !drill ? (some ? ' Your codes are ' : ' Your code is ') + list(got.map(c => c.split('').join(' '))) + '.' : '')); clocks();
}
const copyText = () => codes().length > 1 ? 'Copy the codes' : 'Copy the code';
$('copy').onclick = async () => {
  const b = $('copy'); let ok = false; try { await navigator.clipboard.writeText(codes().join('\n')); ok = true; } catch (e) { const r = document.createRange(); r.selectNodeContents($('fobs').querySelector('output')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }   // some in-app browsers don't allow it: select it instead
  b.textContent = ok ? 'Copied' : 'Hold the code to copy it'; say(b.textContent); setTimeout(() => { b.textContent = copyText(); }, 2600);
};
function dead(why) {
  const D = { token: TOKEN ? ['This line isn\'t connected.', 'The link you used doesn\'t belong to a player. Check that you copied all of it, or open your own from the email we sent you or your card in the portal.'] : ['You need your own line.', 'Room Call works through a personal link. Yours is in the email we sent you, and on your card in the portal.'], nowhere: ['The phones aren\'t in yet.', 'Room Call hasn\'t been switched on. You can still see how it works with a practice round.'], lost: ['Nobody\'s picking up.', 'We can\'t reach the front desk from here, but I\'ll keep dialling. Leave this open, and I\'ll put you through as soon as somebody answers. Your connections are safe.'] }[why];
  clearTimeout(timer); gone = why; $('dead-s').hidden = why !== 'lost'; $('dead-h').textContent = D[0]; $('dead-p').textContent = D[1]; $('redo').hidden = why !== 'lost'; $('portal').hidden = why === 'lost'; if (picked || why !== 'lost') { picked = true; go('dead'); }
  if (why === 'lost') again();
}
$('redo').onclick = () => { if (!asking) beat(); };

/* ---------- practice ---------- */
let real = null, realFile = '', realCards = [], realScore = null;
function drillStart() {
  if (!drill) { real = S; realFile = file; realCards = cards; realScore = score; } if (!sound.muted && !sound.on) { sound.set(true); chip(); }
  run++; drill = true; ask = practice(); slips = 0; holdTo = 0; S = null; cards = []; game = ''; miss = 0; bell = 0; left = -1; going = 0; done = ''; hall.cut = false; $('game').classList.remove('cut'); cut = gap = null; gone = ''; close = -1; note(''); clearTimeout(timer); asking = false; beat().then(() => note('This is practice. It\'s a lot shorter than the real thing, and nothing here counts.'));
}
function drillStop() { run++; drill = false; ask = net; slips = 0; holdTo = 0; S = real; file = realFile; cards = realCards; score = realScore; game = ''; miss = 0; bell = 0; left = -1; going = 0; done = ''; choose(null); hall.cut = false; $('game').classList.remove('cut'); cut = gap = null; close = -1; asking = false; clearTimeout(timer); if (S) { const s = S; S = null; take(s); beat(); } else if (TOKEN) beat(); else dead('token'); }
$('try').onclick = $('again').onclick = () => { picked = true; drillStart(); }; $('try2').onclick = () => { picked = true; if (gone === 'lost' || hasRead()) drillStart(); else intro('drill'); }; $('leave').onclick = $('back').onclick = drillStop;

/* ---------- the phone itself ---------- */
let lock = null;
async function awake() { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { lock = null; } }   // a phone that dims in the middle of a game is no good
function sleepy() { if (lock) lock.release().catch(() => {}); lock = null; }
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (view === 'game' && !drill) awake(); if (S || miss) { const p = pace(); if (p != null && !asking) again(Math.random() * 700); } });
addEventListener('online', () => { if (miss && !asking) again(200 + Math.random() * 1500); });

if (Q.has('practice') && !TOKEN) { $('gate-tag').textContent = 'Practice line'; $('gate-p').textContent = 'It\'s I.R.I.S., from the front desk. The network is down. I read out the rooms as their lines come back, and you connect them. A whole key lets you pick your room before everybody else. This line is only for practice.'; arrive(); }
else if (!TOKEN) dead('token');
else { beat(); arrive(); }
type.then(() => { door.redo(); hall.redo(); hall2.redo(); });
