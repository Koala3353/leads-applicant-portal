/* The hotel, drawn live and printed in the film's halftone: greys go in, ink dots come out. Two sets:
     Door       the way in while the page loads: a walk down the hall to their door. It opens onto the phone
     Bedside    the phone that rings on the first screen (behind it, the hall from the film)
     Hall       the fifth floor: the camera tracks along a wall of doors, and stops where the latest room was called
   Everything here is decoration. The page says the same things in real text. Without WebGL it is drawn in plain greys. */
const PAPER = '#e9e6dc', INK = '#070707', RED = '#e50000';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sp = (t, a, b) => clamp((t - a) / (b - a)), es = x => x * x * (3 - 2 * x), lerp = (a, b, k) => a + (b - a) * k;
const grey = (v, a = 1) => { const k = Math.round(255 * clamp(v)); return `rgba(${k},${k},${k},${a})`; };
const rnd = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };   // the same door always looks the same

/* ---------- the printer ---------- */
class Print {
  constructor(canvas, cell) { this.canvas = canvas; this.out = canvas.getContext('2d'); this.cell = cell; this.src = document.createElement('canvas'); this.g = this.src.getContext('2d'); this.W = this.H = 0; this.start(); }
  start() {
    const c = this.glc = document.createElement('canvas'), gl = this.gl = c.getContext('webgl', { preserveDrawingBuffer: true, antialias: false }); if (!gl) return;
    c.addEventListener('webglcontextlost', () => { this.gl = null; });
    const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision highp float;uniform sampler2D g;uniform vec2 R;uniform float cell;
      void main(){vec2 q=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);float a=texture2D(g,q/R).r;vec2 u=vec2(q.x+q.y,q.y-q.x)*.70710678*6.2831853/cell;
        float th=.5+.25*(cos(u.x)+cos(u.y)),d=clamp((a*1.06-.03-(1.-th))*(cell*.42)+.5,0.,1.);gl_FragColor=vec4(mix(vec3(.0275),vec3(.914,.902,.863),d),1.);}`));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { this.gl = null; return; }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.uR = gl.getUniformLocation(p, 'R'); this.uCell = gl.getUniformLocation(p, 'cell');
  }
  /** true when there is something to draw on. Keeps the bitmap the size of the box on screen. */
  fit() {
    const b = this.canvas.getBoundingClientRect(), k = this.k = Math.min(devicePixelRatio || 1, 2), W = Math.round(b.width * k), H = Math.round(b.height * k); if (!W || !H) return false;
    if (W !== this.W || H !== this.H) {
      this.W = W; this.H = H; for (const c of [this.canvas, this.src, this.glc]) { c.width = W; c.height = H; }
      if (this.gl) { this.gl.viewport(0, 0, W, H); this.gl.uniform2f(this.uR, W, H); this.gl.uniform1f(this.uCell, this.cell * k); }
    }
    return true;
  }
  press() {
    const gl = this.gl; if (gl) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.src); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    this.out.drawImage(gl ? this.glc : this.src, 0, 0); return this.out;
  }
}
/* one loop for a scene: draw(seconds) at `fps` while it is on screen, once if the person asked for less motion */
class Scene {
  constructor(canvas, cell) { this.P = new Print(canvas, cell); this.fps = 12; this.on = false; this.t0 = performance.now(); this.last = 0; this.tick = this.tick.bind(this); this.redo = () => { if (this.on) this.paint(); }; }
  play() { if (this.on) return; this.on = true; addEventListener('resize', this.redo); this.raf = requestAnimationFrame(this.tick); this.paint(); }
  stop() { this.on = false; cancelAnimationFrame(this.raf); removeEventListener('resize', this.redo); }
  get now() { return (performance.now() - this.t0) / 1000; }
  tick(ms) { if (!this.on) return; if (!calm.matches || this.busy) { if (ms - this.last > 1000 / this.fps - 4) { this.last = ms; this.paint(); } } this.raf = requestAnimationFrame(this.tick); }
  paint() { if (this.P.fit()) this.draw(this.now); }
}
const box = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const down = (g, y0, y1, ...s) => { const q = g.createLinearGradient(0, y0, 0, y1); s.forEach(([k, v]) => q.addColorStop(k, grey(v))); return q; };
const across = (g, x0, x1, ...s) => { const q = g.createLinearGradient(x0, 0, x1, 0); s.forEach(([k, v, a]) => q.addColorStop(k, grey(v, a))); return q; };
const glow = (g, x, y, r, v, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, grey(v, a)); q.addColorStop(.35, grey(v, a * .45)); q.addColorStop(1, grey(v, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };

/* ---------- the phone by the bed ---------- */
/* a push-button hotel phone, seen from the front. Centre of its foot at 0,0; one unit = its width. shake = the bell, lift = the handset in somebody's hand */
function phone(g, shake, lift) {
  g.fillStyle = 'rgba(0,0,0,.75)'; g.beginPath(); g.ellipse(0, .012, .58, .045, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(-.47, -.02); g.quadraticCurveTo(-.48, .01, -.44, .012); g.lineTo(.44, .012); g.quadraticCurveTo(.48, .01, .47, -.02); g.lineTo(.355, -.45); g.quadraticCurveTo(.345, -.5, .3, -.5); g.lineTo(-.3, -.5); g.quadraticCurveTo(-.345, -.5, -.355, -.45); g.closePath();
  g.fillStyle = down(g, -.5, .012, [0, .82], [.12, .56], [.8, .4], [.93, .28], [1, .12]); g.fill(); g.fillStyle = across(g, -.48, .48, [0, 0, .55], [.18, 0, 0], [.7, 0, .05], [1, 0, .7]); g.fill();
  g.strokeStyle = grey(.85, .7); g.lineWidth = .006; g.beginPath(); g.moveTo(-.3, -.495); g.lineTo(.3, -.495); g.stroke();
  box(g, -.18, -.415, .36, .36, .02); g.fillStyle = grey(.05); g.fill();                       // the keys
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const x = -.158 + c * .112, y = -.395 + r * .085; box(g, x, y + .008, .092, .062, .012); g.fillStyle = grey(.24); g.fill(); box(g, x, y, .092, .06, .012); g.fillStyle = down(g, y, y + .06, [0, 1], [1, .72]); g.fill(); }
  box(g, -.345, -.2, .12, .1, .008); g.fillStyle = grey(.92); g.fill(); g.fillStyle = grey(.1); for (let i = 0; i < 3; i++) g.fillRect(-.33, -.177 + i * .024, [.09, .07, .05][i], .008);   // the card with the numbers on it
  box(g, .245, -.395, .06, .032, .012); g.fillStyle = grey(0); g.fill();                        // the message lamp's hole (the lamp is red, so it goes on after printing)
  for (const s of [-1, 1]) { box(g, s * .235 - .06, -.56, .12, .075, .02); g.fillStyle = down(g, -.56, -.485, [0, .55], [1, .16]); g.fill(); }
  // the cord: a coil from the left of the handset to the foot of the phone
  const hx = -.42, hy = -.6 - lift, coil = (w, v) => { g.strokeStyle = grey(v); g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 260; i++) { const k = i / 260, u = 1 - k, x = u * u * u * hx + 3 * u * u * k * (-.72) + 3 * u * k * k * (-.74) + k * k * k * (-.45), y = u * u * u * (hy + .1) + 3 * u * u * k * (hy + .42 + lift * .4) + 3 * u * k * k * .02 + k * k * k * (-.05), a = k * 6.283 * 21, b = .021 * Math.min(1, k * 8, u * 8); i ? g.lineTo(x + Math.cos(a) * b, y + Math.sin(a) * b) : g.moveTo(x, y); } g.stroke(); };
  g.lineJoin = 'round'; coil(.024, .02); coil(.011, .62);
  g.save(); g.translate(shake * .01, -.6 - lift - Math.abs(shake) * .012); g.rotate(shake * .022 - Math.min(lift, 1) * .16);   // the handset
  g.beginPath(); g.moveTo(-.52, .085); g.quadraticCurveTo(-.53, -.06, -.42, -.082); g.quadraticCurveTo(0, -.13, .42, -.082); g.quadraticCurveTo(.53, -.06, .52, .085); g.quadraticCurveTo(.41, .118, .3, .085); g.quadraticCurveTo(.3, .03, .235, .016); g.quadraticCurveTo(0, -.018, -.235, .016); g.quadraticCurveTo(-.3, .03, -.3, .085); g.quadraticCurveTo(-.41, .118, -.52, .085); g.closePath();
  g.fillStyle = down(g, -.12, .11, [0, 1], [.22, .82], [.6, .46], [1, .12]); g.fill(); g.fillStyle = across(g, -.53, .53, [0, 0, .5], [.2, 0, 0], [.75, 0, 0], [1, 0, .65]); g.fill();
  g.strokeStyle = grey(1, .8); g.lineWidth = .008; g.beginPath(); g.moveTo(-.4, -.07); g.quadraticCurveTo(0, -.116, .36, -.076); g.stroke(); g.restore();
}
/* I.R.I.S.: the television from the front desk, on a bracket in the corner. Middle of its foot at 0,0; one unit = its width. look = -1 to 1, wide = how open the eye is */
function telly(g, look, wide) {
  g.fillStyle = grey(.05); g.fillRect(-.05, -.04, .1, .3); g.fillStyle = grey(.3); g.fillRect(-.4, -.02, .8, .03);
  g.strokeStyle = grey(.5); g.lineWidth = .014; g.beginPath(); g.moveTo(-.03, -.7); g.lineTo(-.24, -.9); g.moveTo(.03, -.7); g.lineTo(.25, -.88); g.stroke();
  box(g, -.5, -.72, 1, .7, .06); g.fillStyle = down(g, -.72, -.02, [0, .85], [.1, .55], [1, .22]); g.fill(); box(g, -.45, -.67, .72, .59, .1); g.fillStyle = grey(.02); g.fill();
  g.save(); box(g, -.42, -.64, .66, .53, .08); g.clip(); glow(g, -.09, -.375, .46, .62, .9);
  g.beginPath(); g.moveTo(-.37, -.375); g.quadraticCurveTo(-.09, -.375 - .5 * wide, .19, -.375); g.quadraticCurveTo(-.09, -.375 + .5 * wide, -.37, -.375); g.closePath(); g.fillStyle = grey(1); g.fill(); g.strokeStyle = grey(0); g.lineWidth = .016; g.stroke(); g.clip();
  const x = -.09 + look * .09; g.fillStyle = grey(.08); g.beginPath(); g.arc(x, -.375, .115, 0, 7); g.fill(); g.fillStyle = grey(.5); g.beginPath(); g.arc(x, -.375, .095, 0, 7); g.fill(); g.fillStyle = grey(0); g.beginPath(); g.arc(x, -.375, .052, 0, 7); g.fill(); g.fillStyle = grey(1); g.beginPath(); g.arc(x + .035, -.415, .022, 0, 7); g.fill(); g.restore();
  for (const y of [-.58, -.44]) { g.fillStyle = grey(.04); g.beginPath(); g.arc(.385, y, .045, 0, 7); g.fill(); } g.fillStyle = grey(.1); for (let i = 0; i < 4; i++) g.fillRect(.33, -.33 + i * .05, .11, .016);
}
/* the ring: two short bursts, then quiet. The page's bell follows the same clock, so ear and eye agree */
export const RING = { every: 4.2, bursts: [[0, .85], [1.15, 2]] };
export const ringing = t => { const k = t % RING.every; return RING.bursts.some(b => k >= b[0] && k < b[1]); };
export class Bedside extends Scene {
  constructor(canvas) { super(canvas, 3.7); this.fps = 30; this.hall = new Image(); this.hall.onload = this.redo; this.hall.src = '../write/film/hall.jpg'; this.up = 0; }
  answer() { this.up = performance.now(); this.busy = 1; }
  draw(t) {
    const { g, W, H, k } = this.P, wide = W > H * 1.05, lift = this.up ? (performance.now() - this.up) / 1000 : 0, still = calm.matches, ring = !this.up && !still && ringing(t);
    const flick = still ? 1 : clamp(.93 + .07 * Math.sin(t * 9) - (rnd(Math.floor(t * 11)) > .955 ? .4 : 0));
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const im = this.hall, top = wide ? 0 : -H * .02, ih = wide ? H * 1.25 : H * .78, iw = ih * 2 / 3, ix = wide ? W * .7 - iw / 2 : (W - iw * 1.0) / 2, s = Math.max(1, wide ? W * .62 / iw : W / iw);
    if (im.complete && im.naturalWidth) g.drawImage(im, ix - iw * (s - 1) / 2, top - (wide ? H * .16 : 0), iw * s, ih * s);
    g.fillStyle = grey(0, 1 - .62 * flick); g.fillRect(0, 0, W, H);
    const over = wide ? H * .82 : Math.min(H * .5, (this.words || 1e4) * k - 14 * k), w = wide ? Math.min(W * .34, H * .62) : Math.max(W * .34, Math.min(W * .74, H * .4, (over - 46 * k) / .71)), px = wide ? W * .73 : W * .53, py = over;   // on a phone it stands above the words (app.js says how far down they start), however many there are
    g.fillStyle = down(g, py - w * .07, H, [0, .34], [.02, .2], [.3, .05], [1, 0]); g.fillRect(0, py - w * .055, W, H); g.fillStyle = grey(.8, .7); g.fillRect(0, py - w * .055, W, Math.max(1, k));   // the table
    if (wide) { g.fillStyle = across(g, W * .4, W * .62, [0, 0, 1], [.3, 0, .9], [1, 0, 0]); g.fillRect(0, 0, W * .62, H); }   // the left is for the words: the dots thin out to nothing before they start
    glow(g, px, py - w * .34, w * .82, 0, .95); g.fillStyle = down(g, py - w * .02, py + w * .3, [0, ring ? .3 : .22], [1, 0]); g.beginPath(); g.ellipse(px, py + w * .05, w * .72, w * .1, 0, 0, 7); g.fill();   // the dark behind it, and its light on the table
    const free = py - w * .74 - 26 * k, tw = Math.min(w * .7, free / 1.02);   // over the phone, if there's room for it
    if (tw > 84 * k) { const x = px - w * (wide ? .3 : .1), y = py - w * .76, b = still ? 1 : t % 5.7 < .13 ? .05 : ring ? .8 : .64; glow(g, x, y - tw * .36, tw * 1.1, .8, .34 * flick); g.save(); g.translate(x, y - tw * .06); g.scale(tw, tw); telly(g, still ? .2 : .45 * Math.sin(t * .55), b); g.restore(); }
    g.save(); g.translate(px, py); g.scale(w, w); phone(g, ring ? Math.sin(t * 62) : 0, es(sp(lift, 0, .8)) * 1.7); g.restore();
    const o = this.P.press(), lit = this.up ? 0 : still ? 1 : ring || t % 1.4 < .7 ? 1 : .15, lx = px + w * .275, ly = py - w * .379;
    if (lit > .2) { const q = o.createRadialGradient(lx, ly, 0, lx, ly, w * .2); q.addColorStop(0, 'rgba(229,0,0,.75)'); q.addColorStop(1, 'rgba(229,0,0,0)'); o.fillStyle = q; o.fillRect(lx - w * .2, ly - w * .2, w * .4, w * .4); }
    o.fillStyle = lit > .2 ? RED : '#4a0b0b'; box(o, lx - w * .026, ly - w * .012, w * .052, w * .024, w * .01); o.fill();
  }
}

/* ---------- the way in ---------- */
/* A hallway of doors. The camera walks along it while the page loads, and stops at the lit one: that's theirs. Something red blinks under it
   in time with the phone inside. enter() swings it open, and the open part of this picture is cut out, so the room behind it is really there. */
export class Door extends Scene {
  constructor(canvas, ring) { super(canvas, 3.7); this.fps = 30; this.ring = ring; this.x = 0; this.goal = 0; this.v = 0; this.at = 0; this.go = 0; this.was = 0; }
  /** stop at the next door. Resolves once the camera is there */
  arrive() { if (calm.matches) { this.at = 1; this.x = this.goal; this.redo(); return Promise.resolve(); } this.goal = Math.ceil(this.x + .75); this.at = this.now; return new Promise(r => { const look = () => this.on && this.goal - this.x > .004 ? setTimeout(look, 60) : r(); look(); }); }
  enter() { this.go = this.now; this.busy = 1; this.paint(); }
  draw(t) {
    const { g, W, H, k } = this.P, still = calm.matches, tall = H * 1.05 > W, dt = Math.min(.1, t - this.was); this.was = t;
    if (!still) { const want = this.at ? Math.min(1.15, (this.goal - this.x) * 2.6) : 1.15; this.v += (want - this.v) * Math.min(1, dt * 7); this.x = this.at ? Math.min(this.goal, this.x + this.v * dt) : this.x + this.v * dt; }
    const near = this.at ? 1 - clamp(this.goal - this.x) : 0, bob = Math.abs(Math.sin(this.x * 7.4)) * Math.min(1, this.v) * H * .006, open = this.go ? still ? 1 : es(sp(t, this.go, this.go + .95)) : 0, ring = !still && this.ring();
    const low = H / k < 640, cx = tall ? W / 2 : W * .68, dh = tall ? H * (low ? .44 : .5) : H * .74, dw = Math.min(dh * .47, W * .6), fl = H * (tall ? low ? .53 : .635 : .88) + bob, up = fl - dh, pitch = Math.max(dw * 2.15, tall ? W * .94 : 0), shake = ring ? Math.sin(t * 62) : 0; this.mid = [cx / W, (up + dh * .55) / H];   // the camera goes in there
    g.fillStyle = down(g, 0, fl, [0, .02], [.35, .13], [.8, .1], [1, .07]); g.fillRect(0, 0, W, fl); g.fillStyle = down(g, fl, H, [0, .13], [.5, .05], [1, .01]); g.fillRect(0, fl, W, H - fl);
    for (let x = -((this.x * pitch) % (dw * .13)) - dw; x < W + dw; x += dw * .13) { g.fillStyle = grey(0, .24); g.fillRect(x, 0, dw * .045, fl); }
    g.fillStyle = grey(.02); g.fillRect(0, fl - dh * .045, W, dh * .045); g.fillStyle = grey(.24); g.fillRect(0, fl - dh * .047, W, Math.max(1, dh * .005));   // the skirting board
    for (let i = Math.floor(this.x - cx / pitch - 1); i <= Math.ceil(this.x + (W - cx) / pitch + 1); i++) {
      const x = cx + (i - this.x) * pitch, L = x - dw / 2, R = x + dw / 2, mine = this.at && i === this.goal, on = mine ? .3 + .7 * near : .2 * (rnd(i * 7 + Math.floor(t * 10)) > .94 ? .5 : 1), v = .1 + .42 * on, off = mine ? open : 0;
      glow(g, x, up - dh * .12, dh * .9, 1, .5 * on); g.fillStyle = grey(1, .1 * on); g.beginPath(); g.moveTo(x - dw * .2, up - dh * .08); g.lineTo(x + dw * .2, up - dh * .08); g.lineTo(x + dw * 1.05, H); g.lineTo(x - dw * 1.05, H); g.fill();
      box(g, x - dw * .17, up - dh * .15, dw * .34, dh * .05, dh * .02); g.fillStyle = grey(.25 + .75 * on); g.fill();
      g.fillStyle = grey(.02); g.fillRect(L - dw * .13, up - dw * .13, dw * 1.26, dh + dw * .13); g.fillStyle = grey(.14 + .3 * on); g.fillRect(L - dw * .09, up - dw * .09, dw * 1.18, dh + dw * .09); g.fillStyle = grey(0); g.fillRect(L, up, dw, dh);
      const lw = dw * (1 - off * .93), d = Math.sin(off * 1.45) * dh * .05;                       // it opens into the room, hinged on the left
      g.save(); g.beginPath(); g.moveTo(L, up); g.lineTo(L + lw, up + d); g.lineTo(L + lw, fl - d); g.lineTo(L, fl); g.closePath(); g.clip();
      g.fillStyle = across(g, L, L + lw, [0, v * .7], [.45, v], [1, v * .78]); g.fillRect(L, up, lw, dh);
      for (const [a, b] of [[.045, .4], [.52, .95]]) { const px = L + lw * .13, pw = lw * .74, py = up + dh * a, ph = dh * (b - a); g.fillStyle = grey(v * .4); g.fillRect(px, py, pw, ph); g.fillStyle = grey(v * 1.3); g.fillRect(px + lw * .025, py + lw * .03, pw - lw * .03, ph - lw * .035); g.fillStyle = across(g, px, px + pw, [0, v * .72], [.5, v * .96], [1, v * .76]); g.fillRect(px + lw * .04, py + lw * .045, pw - lw * .08, ph - lw * .09); }
      g.fillStyle = grey(.02); g.beginPath(); g.arc(L + lw * .5, up + dh * .2, dw * .022, 0, 7); g.fill(); g.fillStyle = grey(mine ? .75 : .1); g.beginPath(); g.arc(L + lw * .5, up + dh * .2, dw * .012, 0, 7); g.fill();   // the peephole
      box(g, L + lw * .32, up + dh * .075, lw * .36, dh * .075, dh * .006); g.fillStyle = grey(mine ? .3 + .65 * near : .16); g.fill(); g.fillStyle = grey(.03); g.font = '400 ' + dh * .056 + 'px Anton,Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (mine) g.fillText('2627', L + lw * .5, up + dh * .116, lw * .3);   // the other rooms have no numbers
      g.fillStyle = grey(.04); g.beginPath(); g.arc(L + lw * .885, up + dh * .535, dw * .062, 0, 7); g.fill(); g.fillStyle = grey(.35 + .6 * on); g.beginPath(); g.arc(L + lw * .877, up + dh * .531, dw * .042, 0, 7); g.fill();
      if (mine) { g.translate(L + lw * .877, up + dh * .54); g.rotate(shake * .05 + Math.sin(t * 1.3) * .012); box(g, -dw * .085, 0, dw * .17, dh * .165, dw * .02); g.fillStyle = grey(.93); g.fill(); g.fillStyle = grey(.06); g.beginPath(); g.arc(0, dh * .022, dw * .038, 0, 7); g.fill(); for (let n = 0; n < 4; n++) g.fillRect(-dw * [.05, .034, .055, .04][n], dh * (.063 + n * .022), dw * [.1, .068, .11, .08][n], dh * .009); }   // the sign on the handle: it shakes when the phone does
      g.restore();
      if (mine && off < .05) { const w = Math.sin(t * .9), foot = t - this.at > 3.5 && w > .2 ? L + dw * (.3 + .35 * w) : 0; g.fillStyle = grey(.95, near); g.fillRect(L + dw * .03, fl - dh * .012, dw * .94, dh * .012); if (foot) { g.fillStyle = grey(0); for (const a of [0, .15]) g.fillRect(foot + dw * a, fl - dh * .013, dw * .1, dh * .014); } glow(g, x, fl, dw * .7, 1, .34 * near); }   // light under it, and now and then somebody's feet
    }
    if (!tall) { g.fillStyle = across(g, W * .3, W * .56, [0, 0, 1], [.35, 0, .85], [1, 0, 0]); g.fillRect(0, 0, W * .56, H); }   // the left is for the words
    const o = this.P.press(), x = cx + (this.goal - this.x) * pitch;
    if (this.at && near > .2 && !this.go) { const a = still || ring ? .72 : .12, q = o.createRadialGradient(x, fl, 0, x, fl, dw * .75); q.addColorStop(0, `rgba(229,0,0,${a * near})`); q.addColorStop(1, 'rgba(229,0,0,0)'); o.save(); o.beginPath(); o.rect(x - dw * .47, fl - dh * .012, dw * .94, dh * .012); o.rect(0, fl, W, H - fl); o.clip(); o.fillStyle = q; o.fillRect(x - dw, fl - dw * .8, dw * 2, dw * 1.6); o.restore(); }   // the message lamp inside, blinking
    if (open) { const L = x - dw / 2, lw = dw * (1 - open * .93), d = Math.sin(open * 1.45) * dh * .05; o.save(); o.globalCompositeOperation = 'destination-out'; o.beginPath(); o.rect(L, up, dw, dh); o.moveTo(L, up); o.lineTo(L + lw, up + d); o.lineTo(L + lw, fl - d); o.lineTo(L, fl); o.closePath(); o.fill('evenodd'); o.restore(); }
  }
}

/* ---------- people in the hallway ---------- */
/* Somebody seen from the side, all shadow. Feet at x, fl; h = how tall; p = where they are in their stride (radians); run = 0 walking, 1 running; dir = 1 going right. Returns the hand in front */
function person(g, x, fl, h, p, run, dir) {
  const up = run ? Math.abs(Math.sin(p)) * .035 : Math.abs(Math.sin(p)) * .012, lean = run ? .2 : .05, hip = [0, -.49 - up], neck = [Math.sin(lean) * .34, -.83 - up], go = (from, len, a) => [from[0] + Math.sin(a) * len, from[1] + Math.cos(a) * len];
  const line = (w, ...pts) => { g.lineWidth = w; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); };
  g.save(); g.translate(x, fl); g.scale(dir * h, h); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#000';
  for (const q of [p + Math.PI, p]) { const a = Math.sin(q) * (run ? .82 : .42), bend = (run ? .35 : .08) + (run ? 1.25 : .5) * Math.max(0, Math.cos(q + .5)), knee = go(hip, .25, a), foot = go(knee, .25, a - bend); line(.095, hip, knee); line(.07, knee, foot); line(.055, foot, [foot[0] + .08, foot[1] + .012]); }
  const tail = .1 + (run ? .12 : .03) * (1 + .5 * Math.sin(p * 2)); g.beginPath(); g.moveTo(neck[0] + .07, neck[1] + .03); g.quadraticCurveTo(.13, -.62, .1, -.42); g.lineTo(-.02 - tail, -.36 + (run ? -.05 : 0)); g.quadraticCurveTo(-.13, -.6, neck[0] - .1, neck[1] + .05); g.closePath(); g.fill();   // the coat
  const back = go([neck[0] - .02, neck[1] + .06], .17, -Math.sin(p) * (run ? .95 : .4) - .1); line(.055, [neck[0] - .02, neck[1] + .06], back, go(back, .16, -Math.sin(p) * .6 + (run ? .9 : .2)));
  const el = go([neck[0] + .02, neck[1] + .06], .17, run ? 1.05 + Math.sin(p) * .16 : 1.0), hand = go(el, .16, run ? 2.15 + Math.sin(p) * .2 : 1.45); line(.055, [neck[0] + .02, neck[1] + .06], el, hand);
  g.beginPath(); g.ellipse(neck[0] + .035, neck[1] - .075, .062, .078, .2, 0, 7); g.fill(); line(.07, neck, [neck[0] + .03, neck[1] - .05]); g.restore();
  return [x + dir * h * hand[0], fl + h * hand[1]];
}
/* the records cart: two shelves of case files, a few of them pulled halfway out. x = its middle */
function cart(g, x, fl, h, t) {
  const j = Math.sin(t * 23) * .006; g.save(); g.translate(x, fl); g.scale(h, h); g.fillStyle = g.strokeStyle = '#000'; g.lineCap = 'round';
  for (const [r, y] of [[0, -.14], [1, -.5]]) { g.fillRect(-.44, y + j, .88, .045); for (let i = 0; i < 10; i++) { const tall = .17 + .06 * rnd(i * 3 + r * 40) + (rnd(i * 5 + r * 17) > .8 ? .07 : 0); g.save(); g.translate(-.37 + i * .081, y + j); g.rotate((rnd(i + r * 9) - .5) * .2); g.fillRect(-.031, -tall, .062, tall); g.restore(); } }
  for (const a of [-.45, .41]) g.fillRect(a, -.6 + j, .04, .5); for (const w of [-.32, .32]) { g.beginPath(); g.arc(w, -.05, .05, 0, 7); g.fill(); } g.lineWidth = .032; g.beginPath(); g.moveTo(.43, -.56 + j); g.lineTo(.52, -.68 + j); g.stroke(); g.restore();
}

/* ---------- the fifth floor ---------- */
export class Hall extends Scene {
  constructor(canvas) { super(canvas, 3.4); this.canvasOf = canvas; this.cap = 0; this.now2 = 1; this.near = this.near0 = 0; this.rooms = []; this.cam = this.from = this.to = 0; this.moved = -9; this.fps = 12; this.opened = 0; this.dark = 0; this.feet = -99; this.runs = []; this.cart = null; this.ajar = this.buzzed = this.knock = this.shift = this.slid = this.flip = this.struck = -99; this.wrong = -1; this.cut = this.red = false; }
  /** every room called so far, newest last: ["L7", "S81", …] */
  show(rooms, jump, now = 1) {   // now = how many of them were called just now: with two, the camera stops in between
    const n = rooms.length, was = this.rooms.length; this.rooms = rooms.slice(); if (n === was) return; this.now2 = now; this.near0 = jump || calm.matches ? now - 1 : this.near;
    this.from = jump || calm.matches ? n - .5 - now / 2 : this.cam; this.to = n - .5 - now / 2; this.moved = this.now; this.busy = 1; if (jump || calm.matches || n < was) { this.cam = this.to; this.moved = -9; }
    if (n % 4 === 3 && !jump) this.feet = this.now + 4.5;   // now and then, somebody is standing on the other side of the door
    this.paint();
  }
  /** k people run past with a key each */
  run(k) { if (calm.matches || !this.on) return; const t = this.now, busy = Math.max(t, ...this.runs.map(r => r.t + .55)); for (let i = 0; i < k; i++) this.runs.push({ t: busy + i * .55, dir: (i + this.rooms.length) % 2 ? -1 : 1, v: .92 + rnd(busy + i) * .2 }); this.busy = 1; }
  /** the lights go out, or come back */
  power(out, jump) { this.cut = out; this.flip = jump || calm.matches ? -99 : this.now; this.busy = 1; this.paint(); }
  /** W somebody from Oversight comes up the hall with a cart of files · C it goes past · O the door comes open by itself · T the picture tears · N somebody pounds on the wall · S the two halves of the picture slide apart · U a number gets crossed out · M a clearance pass comes sliding out from under the door */
  happen(what, every, which) {
    const t = this.now; if (calm.matches || !this.on) return this.redo(); if (what === 'W') this.cart = { t, a: 1.35, b: .72, d: every }; if (what === 'C') this.cart = { t, a: this.cart && t - this.cart.t < this.cart.d * 2 ? .72 : 1.2, b: -.5, d: 4.6 };
    if (what === 'O') this.ajar = t; if (what === 'T' || what === 'L') this.buzzed = t; if (what === 'N') this.knock = t; if (what === 'S') this.shift = t; if (what === 'M') this.slid = t; if (what === 'U') { this.struck = t; this.wrong = this.rooms.lastIndexOf(which); } this.busy = 1;
  }
  open() { this.opened = this.now; this.busy = 1; this.fps = 30; }          // the door they won
  lightsOut() { this.dark = this.now; this.busy = 1; this.fps = 30; }
  reset() { this.rooms = []; this.cam = this.from = this.to = 0; this.opened = this.dark = 0; this.feet = -99; this.runs = []; this.cart = null; this.ajar = this.buzzed = this.knock = this.shift = this.slid = this.flip = this.struck = -99; this.wrong = -1; this.cut = this.red = false; this.now2 = 1; this.near = this.near0 = 0; }
  draw(t) {
    const { g, W, H, k } = this.P, still = calm.matches, move = sp(t - this.moved, 0, 1.5); this.cam = lerp(this.from, this.to, es(move)); this.runs = this.runs.filter(r => t - r.t < 1.6); if (this.cart && t - this.cart.t > this.cart.d) { if (this.cart.b < 0) this.cart = null; } const acts = this.runs.length || this.cart || t - this.ajar < 7 || t - this.buzzed < 1.3 || t - this.knock < 2.2 || t - this.shift < 1.7 || t - this.slid < 3.4 || t - this.flip < 1.4 || t - this.struck < 1.2; this.fps = move < 1 || this.opened || this.dark || acts ? 30 : 12; if (move >= 1 && !this.opened && !this.dark && !acts) this.busy = 0;
    const surge = still ? 0 : this.runs.reduce((a, r) => Math.max(a, sp(t - r.t, 0, .18) * (1 - sp(t - r.t, .95, 1.5))), 0), wide = es(sp(t - this.ajar, .2, 1.4)) * (1 - es(sp(t - this.ajar, 5.2, 6.8)));   // every lamp flares up while somebody runs past
    const tall = H > W * .9, near = this.near = lerp(this.near0, this.now2 - 1, es(move)), snug = Math.min(1, near) * (1 - sp(W / k, 560, 760)), third = Math.max(0, near - 1), dh = (tall ? H * .5 : H * .8) * (1 - .23 * snug * third), dw = dh * (tall ? .5 : .52), fl = tall ? H * .72 : H * .93, pitch = lerp(Math.max(dw * 2.5, tall ? W * .92 : dw * 2.5), dw * 1.3, snug), X = i => W * (.5 + .125 * snug * (1 - .2 * third)) + (i - this.cam) * pitch,   // on a phone, two or three rooms at once stand closer together, clear of the key counter
      first = Math.floor(this.cam - W / pitch / 2 - 1), last = Math.ceil(this.cam + W / pitch / 2 + 1);
    const o = this.opened ? still ? 1 : es(sp(t - this.opened, .15, 1.5)) : 0, out = i => this.dark ? 1 - (still ? 1 : sp(t - this.dark, .5 + Math.abs(i - this.cam) * -.35 + 1.4, 1.5 + Math.abs(i - this.cam) * -.35 + 1.4)) : 1;
    g.fillStyle = down(g, 0, fl, [0, .03], [.4, .13], [1, .09]); g.fillRect(0, 0, W, fl); g.fillStyle = down(g, fl, H, [0, .12], [1, .02]); g.fillRect(0, fl, W, H - fl);
    if (surge) { g.fillStyle = grey(.62, surge); g.fillRect(0, 0, W, fl); g.fillStyle = grey(.34, surge); g.fillRect(0, fl, W, H - fl); }
    for (let x = -((this.cam * pitch) % (dw * .14)) - dw; x < W + dw; x += dw * .14) { g.fillStyle = grey(.0, .28); g.fillRect(x, 0, dw * .05, fl); }   // striped wallpaper
    for (let i = first; i <= last; i++) {
      const x = X(i), here = Math.abs(i - this.cam) < .5, called = i >= 0 && i < this.rooms.length, newest = called && i >= this.rooms.length - this.now2, up = fl - dh;
      const on = (newest ? es(sp(t - this.moved, .9, 1.3)) || (this.moved < 0 ? 1 : 0) : called ? .34 : .16) * out(i) * (still ? 1 : 1 - (rnd(i * 7 + Math.floor(t * 12)) > .93 ? .28 : 0) - .04 * Math.sin(t * 7 + i));
      glow(g, x, up - dh * .1, dh * .95, 1, .62 * on); g.fillStyle = grey(1, .16 * on); g.beginPath(); g.moveTo(x - dw * .2, up - dh * .06); g.lineTo(x + dw * .2, up - dh * .06); g.lineTo(x + dw * 1.0, H); g.lineTo(x - dw * 1.0, H); g.fill();
      box(g, x - dw * .16, up - dh * .13, dw * .32, dh * .055, dh * .02); g.fillStyle = grey(.2 + .8 * on); g.fill();                 // the lamp over the door
      g.fillStyle = grey(.02); g.fillRect(x - dw * .6, up - dw * .1, dw * 1.2, dh + dw * .1); g.fillStyle = grey(.18 + .34 * on); g.fillRect(x - dw * .56, up - dw * .06, dw * 1.12, dh + dw * .06); g.fillStyle = grey(0); g.fillRect(x - dw * .5, up, dw, dh);
      const mine = here && newest ? Math.max(o, wide * .34) : 0; if (mine) { g.fillStyle = grey(1, mine); g.fillRect(x - dw * .5, up, dw, dh); glow(g, x, up + dh * .5, dh * 2.2, 1, .85 * mine); }
      const leaf = dw * (1 - mine * .86), v = .1 + .5 * on, L = x - dw * .5;                                                     // the door itself; it opens away from the camera, hinged on the left
      g.fillStyle = across(g, L, L + leaf, [0, v * .75], [.5, v], [1, v * .8]); g.fillRect(L + dw * .012, up + dw * .012, leaf - dw * .024, dh - dw * .02);
      for (const [a, b] of [[.05, .37], [.47, .94]]) for (const [m, h] of [[.13, .57], [.61, .87]].slice(0, 1).concat([])) { const px = L + leaf * m, pw = leaf * .74, py = up + dh * a, ph = dh * (b - a); g.fillStyle = grey(v * .45); g.fillRect(px, py, pw, ph); g.fillStyle = grey(v * 1.25); g.fillRect(px + leaf * .03, py + leaf * .035, pw - leaf * .045, ph - leaf * .05); g.fillStyle = grey(v * .86); g.fillRect(px + leaf * .045, py + leaf * .05, pw - leaf * .09, ph - leaf * .1); }
      g.fillStyle = grey(.05); g.beginPath(); g.arc(L + leaf * .9, up + dh * .54, dw * .055, 0, 7); g.fill(); g.fillStyle = grey(.4 + .6 * on); g.beginPath(); g.arc(L + leaf * .89, up + dh * .535, dw * .035, 0, 7); g.fill();
      if (called && out(i) > .3 && !mine) {                                                                                     // the strip of light under it, and whoever is in the way
        const gap = Math.max(2 * k, dh * .02); g.fillStyle = grey(1, .9 * Math.max(on, .3)); g.fillRect(x - dw * .47, fl - gap, dw * .94, gap); g.fillStyle = grey(1, .1 * on); g.fillRect(x - dw * .5, fl, dw, H - fl);
        if (newest && !still) { const f = t - this.feet, w = sp(f, 0, .5) * (1 - sp(f, 5.4, 6.4)); if (w > 0) { const sx = x + dw * (.08 + .5 * es(sp(f, 4.4, 6))); g.fillStyle = grey(0, w); g.fillRect(sx - dw * .19, fl - gap, dw * .13, gap); g.fillRect(sx + dw * .05, fl - gap, dw * .13, gap); } }
      }
    }
    g.fillStyle = grey(.01); g.fillRect(0, fl, W, Math.max(1, dh * .012));
    if (this.cart && !still) { const q = this.cart, u = sp(t - q.t, 0, q.d), x = W * lerp(q.a, q.b, q.b < 0 ? u : es(u)), clear = H - this.cap * k, low = Math.min(fl + (H - fl) * .45, clear + dh * .05), z = dh * Math.min(1, low / (dh * 1.04)); glow(g, x, low - z * .5, z * 1.15, 1, .5); cart(g, x, low, z * .82, t); person(g, x + z * .6, low, z * .92, t * (q.b < 0 ? 5.4 : u < 1 ? 4.2 : 0), 0, -1); }
    const hands = this.runs.filter(r => t >= r.t).map(r => { const u = (t - r.t) / 1.35 * r.v; return person(g, W / 2 + r.dir * (u - .5) * (W + dh * 1.6), fl + (H - fl) * .62, dh * 1.06, (t - r.t) * 13.5, 1, r.dir); });
    const c = this.P.press();
    if (this.red) { c.globalCompositeOperation = 'multiply'; c.fillStyle = '#ff6a55'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; }   // curfew: the emergency light
    if (!still && t - this.buzzed < 1.2) for (let i = 0; i < 7; i++) { const y = rnd(i + Math.floor(t * 9)) * H, h = H * (.03 + .09 * rnd(i * 3 + Math.floor(t * 9))); c.drawImage(this.canvasOf, 0, y, W, h, (rnd(i * 5 + Math.floor(t * 9)) - .5) * W * .16, y, W, h); }
    if (!still && t - this.knock < 2.2) { const u = t - this.knock, q = [0, .2, .4, 1.15, 1.35, 1.6, 1.8].reduce((a, b) => u < b ? a : Math.max(a, Math.exp((b - u) * 15)), 0); if (q > .05) c.drawImage(this.canvasOf, 0, 0, W, H, (Math.floor(t * 30) % 2 ? 1 : -1) * q * W * .013, q * H * .022, W, H); }   // every knock shakes the camera
    if (!still && t - this.shift < 1.5) { const d = Math.sin(es(sp(t - this.shift, 0, 1.5)) * Math.PI) * W * .3, h = H * .46; for (const [y, hh, m] of [[0, h, d], [h, H - h, -d]]) { const strip = this.strip = this.strip || document.createElement('canvas'); strip.width = W; strip.height = Math.ceil(hh); strip.getContext('2d').drawImage(this.canvasOf, 0, y, W, hh, 0, 0, W, hh); for (const w of [0, -Math.sign(m) * W]) c.drawImage(strip, m + w, y); } }
    const fl2 = t - this.flip, cut = this.cut ? (fl2 < .7 ? (rnd(Math.floor(t * 16)) > .45 ? .97 : .15) : .97) : fl2 < .8 ? (rnd(Math.floor(t * 16)) > .5 ? .8 : 0) : 0;   // the power: it flickers on the way out and on the way back. All that's left is a flashlight on this door
    if (cut) { const x = X(this.cam), y = fl - dh * .62, a = c.createRadialGradient(x, y, dh * .3, x, y, dh * (.72 + .4 * Math.min(2, this.now2 - 1))); a.addColorStop(0, 'rgba(7,7,7,0)'); a.addColorStop(1, 'rgba(7,7,7,' + cut + ')'); c.fillStyle = a; c.fillRect(0, 0, W, H); }
    for (const [x, y] of hands) { c.save(); c.translate(x, y); c.rotate(-.7); c.strokeStyle = PAPER; c.lineWidth = Math.max(1.5 * k, dh * .02); const s = dh * .055; c.beginPath(); c.arc(0, -s * 1.5, s, 0, 7); c.moveTo(0, -s * .5); c.lineTo(0, s * 2.4); c.moveTo(0, s * 1.3); c.lineTo(s, s * 1.3); c.moveTo(0, s * 2.3); c.lineTo(s, s * 2.3); c.stroke(); c.restore(); }   // the key in their hand
    for (let i = Math.max(0, first, this.rooms.length - (this.cut ? 0 : 4) - this.now2); i <= Math.min(last, this.rooms.length - 1); i++) {                                          // the number plates (this room and the four before it), on top of the print so they stay sharp
      const x = X(i), newest = i >= this.rooms.length - this.now2, s = newest && this.moved > 0 ? es(sp(t - this.moved, .85, 1.15)) : 1, a = s * out(i) * (newest ? 1 - Math.max(o, 0) : 1); if (a <= 0) continue;
      const pw = dw * (tall ? .74 : .94), ph = pw * .6, py = fl - dh * .75; c.globalAlpha = a; c.fillStyle = INK; c.fillRect(x - pw / 2 - 3 * k, py - ph / 2 - 3 * k, pw + 6 * k, ph + 6 * k); c.fillStyle = newest ? PAPER : '#8d897d'; c.fillRect(x - pw / 2, py - ph / 2, pw, ph);
      c.fillStyle = INK; c.font = `400 ${ph * .8}px Anton, Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.rooms[i], x, py + ph * .06, pw * .92);
      if (i === this.wrong) { const u = still ? 1 : sp(t - this.struck, .1, .4); c.strokeStyle = '#e50000'; c.lineWidth = ph * .13; c.beginPath(); c.moveTo(x - pw * .56, py + ph * .36); c.lineTo(x - pw * .56 + pw * 1.12 * u, py + ph * .36 - ph * .78 * u); c.stroke(); } c.globalAlpha = 1;
    }
    const u = t - this.slid; if (!still && u < 3.3) {   // the clearance pass, up from under the door
      const up = es(sp(u, .1, 1)), q = dh * lerp(.05, .15, up), w = q * 2, h = q * 2.8; c.save(); c.globalAlpha = sp(u, .1, .3) * (1 - sp(u, 2.8, 3.3)); const clear = Math.min(fl, H - this.cap * k); c.translate(W / 2 + Math.sin(u * 2) * dh * .02, lerp(clear, Math.min(fl - dh * .4, clear - h * .56), up)); c.rotate(lerp(1.5, -.14, up) + Math.sin(u * 2.4) * .06);
      c.fillStyle = INK; c.fillRect(-w / 2 - q * .13, -h / 2 - q * .13, w + q * .26, h + q * .26); c.fillStyle = '#fffc04'; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = INK; c.fillRect(-q * .32, -h / 2 + q * .16, q * .64, q * .16); c.fillRect(-w / 2, -h / 2 + q * .5, w, q * .46); c.fillRect(-w / 2 + q * .2, -q * .28, q * .72, q * .9);
      for (const [a, b] of [[-.22, .7], [.06, .5], [.34, .62]]) c.fillRect(q * .1, q * a, q * b, q * .11); c.fillRect(-w / 2 + q * .2, q * .86, w - q * .4, q * .11); c.fillStyle = '#fffc04'; c.font = `400 ${q * .4}px Anton, Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CLEARANCE', 0, -h / 2 + q * .76, w * .86); c.restore();
    }
  }
}
