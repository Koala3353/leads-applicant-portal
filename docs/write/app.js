/* Eyes on LEADS: "write to them". Gate -> film -> one question at a time -> review -> filed. No libraries.
   The questions live in questions.js; nothing here knows any of them by name. Everything typed goes in with textContent. */
import { QUESTIONS as Q } from './questions.js';
import { CAPS, PLACE, CALM } from './film/cues.js';
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const API = LOCAL ? '/mock' : 'https://script.google.com/macros/s/AKfycbzfGat_1L3y0yDc5EN086fLY4XFtmtGPM83P-HYsuGiGFrahxiTjZYe3TmJb812Dwcb/exec';   // write-api's one deployment: update it, never make a new one
const FILM = 'film/out/';   // tall, wide and their calm versions, each .mp4 + .jpg (film/build.sh)
const KEY = 'leads-write-draft', TIMEOUT = 30000;
const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const say = t => { $('live').textContent = ''; setTimeout(() => { $('live').textContent = t; }, 60); };

/* ---------- draft: on this device only, gone once it is filed ---------- */
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + x.toString(16).padStart(2, '0')).join('');
}
const fresh = (a = {}) => ({ id: uuid(), step: 0, a, open: {} });
let D = fresh(), restored = false;
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.id && s.a) { D = { ...fresh(), ...s }; D.step = Math.min(Math.max(0, D.step | 0), Q.length); restored = Object.values(D.a).some(Boolean); } } catch (e) { /* no draft */ }
let saveT;
function save(now) {
  clearTimeout(saveT);
  const go = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); $('saved').textContent = 'Draft kept on this device'; } catch (e) { /* storage off: they can still send */ } };
  now ? go() : saveT = setTimeout(go, 300);
}
function forget() { clearTimeout(saveT); try { localStorage.removeItem(KEY); } catch (e) { /* nothing kept */ } }
addEventListener('pagehide', () => { if (view !== 'filed' && Object.values(D.a).some(Boolean)) save(true); });

/* ---------- sound: made in code (a key, a stamp), only after a tap ---------- */
let view = 'gate', cur = null, sending = false;
let ac = null, on = false;
function sound(v) {
  on = v; $('sound').textContent = v ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', v); $('video').muted = !v; if (!v) hush();
  if (v) try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { ac = null; }
  if (v && view !== 'gate' && $('film').hidden) room();
}
/* music under the form: the film's tune, very low, in a loop (film/out/room.m4a is three identical turns; the middle one loops) */
let loop = null, vol = null; const got = {};
const tune = n => got[n] = got[n] || fetch(FILM + n + '.m4a').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).catch(() => { delete got[n]; return null; });
async function room() {
  if (!on || !ac || loop || calm.matches) return; loop = 1; const b = await tune('room'); if (!b || !on || loop !== 1) { if (loop === 1) loop = null; return; }
  loop = ac.createBufferSource(); vol = ac.createGain(); loop.buffer = b; loop.loop = true; loop.loopStart = 10.144; loop.loopEnd = 20.288; vol.gain.value = 0; vol.gain.setTargetAtTime(.2, ac.currentTime, 1.5); loop.connect(vol).connect(ac.destination); loop.start(0, 10.144);
}
function hush(s = .15) { if (loop && loop !== 1) { vol.gain.setTargetAtTime(0, ac.currentTime, s); loop.stop(ac.currentTime + s * 6); } loop = null; }
async function home() { hush(.6); if (!on || !ac) return; const b = await tune('home'); if (!b || !on) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = .5; s.connect(g).connect(ac.destination); s.start(); }
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : on && ac.resume(); });
function hit(freq, len, gain) {
  if (!on || !ac) return;
  const n = Math.ceil(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 5);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = gain; s.connect(f).connect(g).connect(ac.destination); s.start();
}
const key = () => hit(1700 + Math.random() * 500, .05, .22), thunk = () => hit(150, .3, 1.6);
$('sound').onclick = () => sound(!on);

/* ---------- gate and film ---------- */
if (restored) { $('begin').textContent = 'Pick up where you left off'; $('watch').hidden = false; }
$('begin').onclick = () => { sound(true); $('gate').hidden = true; restored ? openForm() : film(); };
$('watch').onclick = () => { sound(true); $('gate').hidden = true; film(); };
const pick = () => FILM + (innerHeight > innerWidth ? 'tall' : 'wide') + (calm.matches ? '-calm' : '');
function ready() { const v = $('video'), src = pick(); if (v.dataset.src !== src) { v.dataset.src = src; v.poster = src + '.jpg'; v.src = src + '.mp4'; } return v; }
if (!(navigator.connection && navigator.connection.saveData)) { $('video').preload = 'auto'; ready(); }   // loads while they read the gate, so it starts at once
function film() {
  const v = ready(), box = $('film'), caps = calm.matches ? CALM : CAPS; let done = false, seen = -1, idle = 0, lost = 0;
  const end = () => { if (done) return; done = true; clearInterval(watch); removeEventListener('keydown', esc); v.pause(); v.onended = v.onerror = v.ontimeupdate = null; $('skip').hidden = true; $('cap').textContent = ''; openForm();
    box.classList.add('out'); setTimeout(() => { box.hidden = true; v.removeAttribute('src'); delete v.dataset.src; v.load(); if (view !== 'filed') room(); }, calm.matches ? 0 : 450); };   // the film is paper by now; from Skip it dissolves into the same paper
  const esc = e => { if (e.key === 'Escape') end(); };
  $('paper').hidden = true; box.classList.remove('out'); $('skip').hidden = false; box.hidden = false; $('skip').onclick = end; addEventListener('keydown', esc); $('skip').focus();
  v.muted = !on;
  v.onended = v.onerror = end;
  const watch = setInterval(() => {   // bad data: 6 s frozen, or 12 s of stutter in all, and they go straight to the form
    if (document.hidden) return; if (v.currentTime !== seen) { seen = v.currentTime; idle = 0; } else { idle += .25; lost += .25; } if (idle >= 6 || lost >= 12) end();
  }, 250);
  v.ontimeupdate = () => { const at = v.currentTime, put = (id, L) => { const c = L.find(c => at >= c[0] && at < c[1]), t = c ? c[2] : ''; if ($(id).textContent !== t) $(id).textContent = t; };
    put('cap', caps); put('place', calm.matches ? [] : PLACE); $('osd').hidden = v.duration - at < 1.8; };
  if (v.error) return end();   // it already failed while loading
  const p = v.play(); if (p) p.catch(() => { v.muted = true; v.play().catch(end); });
}
function openForm() { $('paper').hidden = false; room(); scrollTo(0, 0); show(D.step, 0); if (restored) say('Your draft is still here from last time.'); }

/* ---------- the form ---------- */
const value = q => String(D.a[q.key] || '').trim();
const opened = q => q.type === 'choice' && (D.open[q.key] || (value(q) && !q.options.some(o => o.value === value(q))));
function problem(q) {
  const v = value(q);
  if (opened(q) && !v) return q.options.find(o => o.ask).empty;
  if (!v) return q.required ? q.empty : '';
  return q.test && !q.test.test(v) ? q.wrong : '';
}
function swap(node, dir) {   // the new one is in place and usable at once; only a copy of the old one animates away
  const slot = $('slot'); slot.querySelectorAll('.leaving').forEach(n => n.remove());
  const old = cur; cur = node;
  if (old) {
    if (dir && !calm.matches) {
      old.className = 'q leaving' + (dir < 0 ? ' back' : ''); old.inert = true; old.setAttribute('aria-hidden', 'true');
      old.querySelectorAll('[id]').forEach(n => n.removeAttribute('id')); old.querySelectorAll('[name]').forEach(n => n.removeAttribute('name'));
      if (dir > 0) old.append(el('span', 'stamp', 'Noted'));
      old.addEventListener('animationend', e => { if (e.target === old) old.remove(); }); setTimeout(() => old.remove(), 600);
    } else old.remove();
  }
  node.classList.add('in'); if (dir < 0) node.classList.add('back');
  slot.append(node);
}
function progress(i, text) { $('line').textContent = text; $('bar').style.transform = `scaleX(${i / Q.length})`; }
function nav(back, next, label) {
  const n = el('div', 'nav');
  if (back) { const b = el('button', 'btn ghost', 'Back'); b.type = 'button'; b.onclick = back; n.append(b); }
  const b = el('button', 'btn', label); b.type = next ? 'button' : 'submit'; if (next) b.onclick = next; n.append(b); return n;
}

function show(i, dir, err) {
  if (i >= Q.length) return review(dir);
  const q = Q[i], group = q.type === 'choice', box = el(group ? 'fieldset' : 'div', 'q'), fid = 'f-' + q.key;
  view = 'ask'; D.step = i; progress(i, `Question ${i + 1} of ${Q.length}`);
  const title = el(group ? 'legend' : 'h2'); let focus;
  if (q.type === 'line' || q.type === 'long') { const l = el('label', '', q.label); l.htmlFor = fid; title.append(l); } else title.textContent = q.label;
  box.append(title);
  const before = Q[i - 1], said = dir > 0 && before && before.note && value(before) ? (typeof before.note === 'function' ? before.note(value(before)) : before.note) : '';
  if (said) box.prepend(el('p', 'pen', said));   // the handler, in red pen
  const hint = q.hint && el('p', 'hint', q.hint), e = el('p', 'err', err || ''); e.id = 'err'; e.setAttribute('role', 'alert');
  if (hint) hint.id = 'hint';
  const desc = (hint ? 'hint ' : '') + 'err', fix = () => { e.textContent = ''; box.querySelectorAll('[aria-invalid]').forEach(n => n.removeAttribute('aria-invalid')); };
  const text = (max, long) => {
    const f = el(long ? 'textarea' : 'input', 'field'); if (long) f.rows = q.rows || 8; else f.type = q.input || 'text';
    f.maxLength = max; f.setAttribute('aria-describedby', desc); f.oninput = () => { D.a[q.key] = f.value; fix(); key(); save(); }; return f;
  };
  if (q.type === 'line' || q.type === 'long') {
    if (hint) box.append(hint);
    const f = focus = text(q.max, q.type === 'long'); f.id = fid; f.name = q.key; f.value = D.a[q.key] || ''; f.autocomplete = q.auto || 'off'; if (q.required) f.required = true;
    if (q.input === 'email') { f.inputMode = 'email'; f.autocapitalize = 'none'; f.spellcheck = false; }
    if (q.starters) {   // a first line to lean on; gone once they have written something
      const s = el('div', 'starters'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Ways to start'); s.hidden = !!value(q);
      q.starters.forEach(t => { const b = el('button', 'starter', t.trim().replace(/:$/, '') + '...'); b.type = 'button'; b.onclick = () => { f.value = t; f.dispatchEvent(new Event('input')); f.focus(); f.setSelectionRange(t.length, t.length); }; s.append(b); });
      f.addEventListener('input', () => { s.hidden = !!f.value.trim(); }); box.append(s);
    }
    box.append(f);
    if (q.type === 'long') { const c = el('p', 'count'), up = () => { c.textContent = `${f.value.length} / ${q.max}`; }; up(); f.addEventListener('input', () => { up(); const left = q.max - f.value.length; if (left === 50 || left === 0) say(left ? '50 characters left' : 'No characters left'); }); box.append(c); }
  } else if (group) {
    if (hint) box.append(hint);
    const wrap = el('div'), v = value(q); let extra;
    q.options.forEach((o, n) => {
      const l = el('label', 'opt'), r = el('input'); r.type = 'radio'; r.name = q.key; r.setAttribute('aria-describedby', desc);
      r.checked = o.ask ? !!opened(q) : v === o.value; if (!n || r.checked) focus = r;
      r.onchange = () => { D.open[q.key] = !!o.ask; D.a[q.key] = o.ask ? (extra ? extra.value : '') : o.value; if (extra) extra.hidden = !o.ask; fix(); key(); save(); if (o.ask) extra.focus(); };
      l.append(r, el('span', '', o.label)); wrap.append(l);
      if (o.ask) { extra = text(o.max); extra.placeholder = o.ask; extra.setAttribute('aria-label', o.ask); extra.autocomplete = 'off'; extra.style.marginTop = '10px'; extra.hidden = !r.checked; extra.value = r.checked ? D.a[q.key] || '' : ''; }
    });
    if (extra) wrap.append(extra); box.append(wrap);
  } else {
    const l = el('label', 'opt'), c = focus = el('input'); c.type = 'checkbox'; c.name = q.key; c.checked = D.a[q.key] === 'Y'; c.setAttribute('aria-describedby', desc);
    c.onchange = () => { D.a[q.key] = c.checked ? 'Y' : ''; fix(); key(); save(); }; l.append(c, el('span', '', q.text)); box.append(l); if (hint) box.append(hint);
  }
  box.append(e, nav(i ? () => show(i - 1, -1) : null, null, i === Q.length - 1 ? 'Review' : 'Next'));
  box.next = () => {
    const p = problem(q);
    if (p) { e.textContent = p; const bad = box.querySelector('.field:not([hidden])') || focus; bad.setAttribute('aria-invalid', 'true'); bad.focus(); return; }
    thunk(); save(true); show(edit ? Q.length : i + 1, 1); };
  swap(box, dir); if (err) focus.setAttribute('aria-invalid', 'true');
  focus.focus({ preventScroll: true }); if (dir) $('paper').scrollIntoView({ block: 'start' });
}
let edit = false;   // came from the review: Next goes straight back to it
$('form').addEventListener('submit', e => { e.preventDefault(); if (view === 'ask' && cur.next) cur.next(); });

function shown(q) { const v = value(q); if (!v) return 'Left blank'; if (q.type === 'check') return 'Yes'; const o = (q.options || []).find(o => o.value === v); return o ? o.label : v; }
function review(dir, err) {
  const missing = Q.findIndex(problem); if (missing >= 0) { edit = false; return show(missing, dir, problem(Q[missing])); }
  view = 'review'; edit = false; D.step = Q.length; progress(Q.length, 'Review'); save(true);
  const box = el('div', 'q'), h = el('h2', '', 'Read it over before we send it in.'), dl = el('dl', 'list'); h.tabIndex = -1;
  Q.forEach((q, i) => { const r = el('div'), b = el('button', '', 'Edit'); b.type = 'button'; b.setAttribute('aria-label', 'Edit ' + q.short); b.onclick = () => { if (sending) return; edit = true; show(i, -1); }; r.append(el('dt', '', q.short), el('dd', '', shown(q)), b); dl.append(r); });
  const e = el('p', 'err', err || ''); e.setAttribute('role', 'alert');
  const n = nav(() => { if (!sending) show(Q.length - 1, -1); }, () => send(n.lastChild, e), err ? 'Try again' : 'Send it in');
  box.append(h, dl, e, n); swap(box, dir); h.focus({ preventScroll: true }); if (dir) $('paper').scrollIntoView({ block: 'start' });
}

/* ---------- sending: the same id every time, so a double tap or a retry is never a second row ---------- */
const WHY = {
  limit: 'We\'ve taken in as many messages as we can for now. Yours is saved on this device, so come back and send it later.',
  busy: 'A lot of people are sending at once. Your message is safe here, so give it a minute and try again.',
  closed: 'The core team has already read this one, so it can\'t be changed anymore. You can still write another.',
  net: 'We lost contact before we could confirm your message got through. It\'s still here, so check your connection and try again. It won\'t be sent twice.',
  server: 'Something broke on our side, but your message is still here. Please try again in a minute.'
};
async function send(btn, e) {
  if (sending) return; sending = true; btn.setAttribute('aria-disabled', 'true'); btn.textContent = 'Sending'; e.textContent = ''; say('Sending your message.'); save(true);
  const answers = {}; Q.forEach(q => { answers[q.key] = value(q); });
  const ab = new AbortController(), to = setTimeout(() => ab.abort(), TIMEOUT); let r;
  try {   // text/plain keeps it a simple request: Apps Script can't answer a CORS preflight
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ id: D.id, website: $('website').value, answers }), signal: ab.signal, credentials: 'omit' });
    r = await res.json();
  } catch (x) { r = { ok: false, code: 'net' }; }
  clearTimeout(to); sending = false;
  if (r && r.ok === true) return filed(String(r.file || ''));
  const i = r && r.code === 'field' ? Q.findIndex(q => q.key === r.field) : -1;
  if (i >= 0) return show(i, -1, 'We couldn\'t accept this answer. Have a look at it and try again.');
  btn.removeAttribute('aria-disabled'); btn.textContent = 'Try again'; e.textContent = WHY[r && r.code] || WHY.server;
  if (r && r.code === 'closed') { btn.textContent = 'Write another'; btn.onclick = again; }
}
function filed(no) {
  forget(); view = 'filed'; $('fileno').textContent = 'File no. ' + no; $('saved').textContent = ''; progress(Q.length, 'Filed');
  const box = el('div', 'q'), h = el('h2', '', 'Mission complete. We have your message.'); h.tabIndex = -1;
  box.append(el('p', 'stamp thunk', 'Filed'), h,
    el('p', 'warm', 'Someone from the core team will read it before it goes to the batch.'),
    el('p', 'warm', 'You didn\'t have to do this, and somebody in there is going to be glad you did. If you think of something else later, you can always write again.'), nav(null, again, 'Write another'), more());
  box.prepend(letter()); box.querySelector('.stamp').remove(); swap(box, 1); thunk(); home(); if (navigator.vibrate && !calm.matches) navigator.vibrate(40); h.focus({ preventScroll: true }); $('paper').scrollIntoView({ block: 'start' });
}
/* the letter: folded, sealed, pushed under a lit door, and somebody on the other side takes it. Decoration only */
function letter() {
  const s = el('div', 'scene'); s.setAttribute('aria-hidden', 'true'); const env = el('div', 'env'); env.append(el('i', 'flap'), el('span', 'seal', 'Filed'));
  const door = el('div', 'door'); door.append(el('b', '', '26/27')); s.append(door, el('div', 'glow'), el('div', 'feet'), env, el('span', 'pill', 'People behind door: 26/27')); return s;
}
function more() {   // bring somebody else in, or see the film again
  const d = el('div', 'more'), b = el('button', 'link', 'Recruit someone else'), w = el('button', 'link', 'Watch the film again'), url = location.origin + location.pathname; b.type = w.type = 'button';
  b.onclick = async () => {
    const data = { title: 'We have a job for you', text: 'A new batch is about to start LEADS, and they need a message from you before they go in.', url };
    try { if (navigator.share) return await navigator.share(data); await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; say('Link copied.'); }
    catch (e) { if (e.name !== 'AbortError') { const p = el('p', 'hint', url); p.style.userSelect = 'all'; b.replaceWith(p); } }
  };
  w.onclick = () => { D = fresh(kept()); restored = false; $('fileno').textContent = 'File no. pending'; hush(); film(); }; d.append(b, w); return d;
}
const kept = () => { const a = {}; Q.forEach(q => { if (q.keep && D.a[q.key]) a[q.key] = D.a[q.key]; }); return a; };
function again() { D = fresh(kept()); $('fileno').textContent = 'File no. pending'; show(0, 1); room(); }
