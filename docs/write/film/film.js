/* Eyes on LEADS: "One quiet job", the film in front of docs/write/. One unbroken camera move, no cuts:
   a torch finds someone standing in the records hall, and then it doesn't -> the poster -> the lights die and only its
   painted eyes are left, and they turn to you -> his face -> the finger -> back up into his left eye (it blinks) -> the iris
   is a lens, and the glass shows you, and somebody behind you -> the shutter -> the order on the desk -> bare paper, which is
   where the page's form begins. Rendered to video with render.js; sound is sound.py. Nothing flashes more than twice a second.
   Everything lives in poster units (900 across, see make_plates.py) and is a pure function of the film time.
   The picture is greys first, then printed as halftone by a shader whose dots are stuck to the poster and split in two
   as the camera gets closer, so there is never a swap between one picture and another. */
import { rng, ease, span, lerp } from '../../reveal/ink.js?v=3';
import { brush, scanPattern, vignette } from '../../reveal/xerox.js?v=3';
import { CAPS, PLACE } from './cues.js';
export const DUR = 18.8, PAPER = '#e9e6dc', INK = '#070707', RED = '#e50000';
const load = s => { const i = new Image(); i.src = s; return i; };
export const PL = { poster: load('poster.jpg'), hall: load('hall.jpg'), w0: load('white0.png'), w1: load('white1.png'), o0: load('open0.png'), o1: load('open1.png'), i0: load('iris0.png'), i1: load('iris1.png') };
const F = (px, f) => `${px}px ${f}`, VT = 'VT323, monospace', TYPE = '"Special Elite", monospace', ANTON = 'Anton, sans-serif', HAND = '"Reenie Beanie", cursive';
const EYE = [[408.1, 320.5], [486.9, 310.9]], IR = 6.5, TIP = [425, 464];
export { CAPS };

/* ---------- the camera: where it looks, and how many units fit across the short side ---------- */
const E = EYE[0], PATH = {
  tall: [[0, 500, 589, 4300], [3.2, 500, 589, 780], [3.7, 498, 560, 740], [4.35, 452, 345, 300], [5.3, 452, 338, 278], [6.9, ...TIP, 235], [8.4, 425, 461, 215], [10.3, ...E, 66], [11.7, ...E, 22], [13.5, ...E, 19.5], [14.9, ...E, .9], [99, ...E, .9]],
  wide: [[0, 500, 589, 3650], [3.2, 500, 589, 1150], [3.7, 498, 560, 1090], [4.35, 450, 330, 270], [5.3, 450, 326, 250], [6.9, ...TIP, 250], [8.4, 425, 461, 228], [10.3, ...E, 62], [11.7, ...E, 23], [13.5, ...E, 21], [14.9, ...E, .5], [99, ...E, .5]] };
function curve(K, j, t) {   // monotone cubic: it eases through every key without overshooting
  const v = i => j === 3 ? Math.log(K[i][3]) : K[i][j], n = K.length, sl = i => (v(i + 1) - v(i)) / (K[i + 1][0] - K[i][0]);
  const tan = i => { if (!i || i >= n - 1) return 0; const a = sl(i - 1), b = sl(i); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  let i = 0; while (i < n - 2 && t >= K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], u = Math.min(1, Math.max(0, (t - K[i][0]) / h)), u2 = u * u, u3 = u2 * u;
  const r = (2 * u3 - 3 * u2 + 1) * v(i) + (u3 - 2 * u2 + u) * h * tan(i) + (3 * u2 - 2 * u3) * v(i + 1) + (u3 - u2) * h * tan(i + 1); return j === 3 ? Math.exp(r) : r;
}
function camera(W, H, t) { const K = H > W ? PATH.tall : PATH.wide; return { x: curve(K, 1, t), y: curve(K, 2, t), s: Math.min(W, H) / curve(K, 3, t), W, H }; }
const to = (c, x, y) => [c.W / 2 + (x - c.x) * c.s, c.H / 2 + (y - c.y) * c.s];
function put(g, c, img, x, y, w) { const [X, Y] = to(c, x, y), k = w * c.s / img.naturalWidth; g.drawImage(img, X, Y, img.naturalWidth * k, img.naturalHeight * k); }

/* ---------- printing: greys in, two-tone halftone out ---------- */
let gl, G, M, U;
function printer(W, H) {
  if (G && G.width === W && G.height === H) return; G = Object.assign(document.createElement('canvas'), { width: W, height: H }); M = Object.assign(document.createElement('canvas'), { width: 400, height: 240 });
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); gl = c.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
  const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision highp float;uniform sampler2D g;uniform vec2 R,off;uniform float cell,f;
    float dots(vec2 q,float c){vec2 u=vec2(q.x+q.y,q.y-q.x)*.70710678*6.2831853/c;return .5+.25*(cos(u.x)+cos(u.y));}
    void main(){vec2 px=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);float a=texture2D(g,px/R).r;a=clamp((a-.5)*1.12+.53,0.,1.);
      vec2 q=px-off;float w=smoothstep(.15,.85,f),th=mix(dots(q,cell),dots(q,cell*.5),w),amp=mix(1.,.72,4.*w*(1.-w));th=.5+(th-.5)/amp;
      float d=clamp((a*1.06-.03-(1.-th))*(cell*.42)+.5,0.,1.);gl_FragColor=vec4(mix(vec3(.0275),vec3(.914,.902,.863),d),1.);}`));
  gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'p'); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  U = n => gl.getUniformLocation(p, n); gl.uniform2f(U('R'), W, H); gl.viewport(0, 0, W, H);
}
function print(g, c) {   // dots are 7 to 14 px wide on a 720 px phone frame; past 14 a finer set has grown in between them
  const min = Math.min(c.W, c.H) / 720 * 7, L = Math.log2(c.s * 4096 / min), n = Math.floor(L), cell = c.s * 4096 / Math.pow(2, n), [ox, oy] = to(c, ...E), P = cell * Math.SQRT2 * 2;
  gl.uniform1f(U('cell'), cell); gl.uniform1f(U('f'), L - n); gl.uniform2f(U('off'), ox % P, oy % P); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, G); gl.drawArrays(gl.TRIANGLES, 0, 3); g.drawImage(gl.canvas, 0, 0);
}

/* ---------- things on the poster ---------- */
function txt(g, str, x, y, font, col, o = {}) { g.save(); g.globalAlpha = o.a == null ? 1 : o.a; g.font = font; g.fillStyle = col; g.textAlign = o.align || 'left'; if (o.rot) { g.translate(x, y); g.rotate(o.rot); x = y = 0; } g.fillText(str, x, y); g.restore(); }
function fitTxt(g, str, x, y, w, col) { g.font = F(100, ANTON); const s = 100 * w / g.measureText(str).width; txt(g, str, x, y + s * .86, F(s, ANTON), col); return s; }
const MASK = [];
function mask(i) {   // the eye opening as transparency (the plate is white on black)
  if (MASK[i]) return MASK[i]; const o = Object.assign(document.createElement('canvas'), { width: 400, height: 240 }), x = o.getContext('2d'); x.drawImage(PL['o' + i], 0, 0, 400, 26 * 400 / 44); const d = x.getImageData(0, 0, 400, 240); for (let p = 0; p < d.data.length; p += 4) { d.data[p + 3] = d.data[p]; } x.putImageData(d, 0, 0); return MASK[i] = o;
}
/* look -1 = off to the side, 0 = exactly as painted; lid 0..1 closes them; only = nothing but the eyes */
function eyes(g, c, look, lid = 0, only = false) {
  if (!look && !lid && !only) return;
  for (const i of [0, 1]) {
    const [ex, ey] = EYE[i], m = M.getContext('2d'), k = 400 / 44; if (look && !only) put(g, c, PL['w' + i], ex - 22, ey - 13, 44);
    m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, 400, 240); if (look || only) m.drawImage(PL['w' + i], 0, 0, 400, 26 * k);
    if (look || only) { m.save(); m.beginPath(); m.arc(200 + look * 4.6 * k, 13 * k - look * .5, IR * k, 0, 7); m.clip(); m.drawImage(PL['i' + i], 200 + (look * 4.6 - 9) * k, 4 * k, 18 * k, 18 * k); m.restore(); }
    if (lid) { const y = (6.5 + 16 * lid) * k, q = m.createLinearGradient(0, 6 * k, 0, 22 * k); q.addColorStop(0, '#2a2a2a'); q.addColorStop(1, '#6a6a6a'); m.fillStyle = q; m.fillRect(0, 0, 400, y); m.fillStyle = '#0c0c0c'; m.fillRect(0, y - 1.1 * k, 400, 1.1 * k); }
    m.globalCompositeOperation = 'destination-in'; m.drawImage(mask(i), 0, 0); const [X, Y] = to(c, ex - 22, ey - 13); g.drawImage(M, X, Y, 44 * c.s, 240 / k * c.s);
  }
}
/* the lens that grows out of the iris. form 0..1: rings and blades arrive; hole = the shutter's opening (of R) */
function lens(g, x, y, R, form, hole, rec, through) {
  g.save(); g.translate(x, y); g.globalAlpha = form; const ring = (r, col, w) => { g.beginPath(); g.arc(0, 0, r, 0, 7); if (w) { g.strokeStyle = col; g.lineWidth = w; g.stroke(); } else { g.fillStyle = col; g.fill(); } };
  ring(R * 1.2, INK); for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, b = i % 6 ? 1.09 : 1.04; g.strokeStyle = PAPER; g.lineWidth = R * .011; g.beginPath(); g.moveTo(Math.cos(a) * R * b, Math.sin(a) * R * b); g.lineTo(Math.cos(a) * R * 1.14, Math.sin(a) * R * 1.14); g.stroke(); }
  const gr = g.createRadialGradient(-R * .25, -R * .3, 0, 0, 0, R); gr.addColorStop(0, '#5a5f66'); gr.addColorStop(.5, '#25282c'); gr.addColorStop(1, '#060606'); ring(R, gr); ring(R * .985, 'rgba(233,230,220,.55)', R * .012);
  const ap = hole * R, tw = .5 + hole * 1.6, V = [...Array(7)].map((_, i) => { const a = i / 7 * Math.PI * 2 + tw; return [Math.cos(a) * ap, Math.sin(a) * ap]; }); g.strokeStyle = 'rgba(233,230,220,.5)'; g.lineWidth = R * .009;
  V.forEach(([x, y], i) => { const n = V[(i + 1) % 7], L = Math.hypot(n[0] - x, n[1] - y) || 1, dx = (n[0] - x) / L, dy = (n[1] - y) / L, b = x * dx + y * dy, q = -b + Math.sqrt(Math.max(0, b * b - (x * x + y * y) + R * R * .95)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * q, y + dy * q); g.stroke(); });
  g.beginPath(); V.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = '#020202'; g.fill();
  if (through) { g.save(); g.clip(); g.translate(-x, -y); through(); g.restore(); }
  if (rec > 0) { g.globalAlpha = form * rec; ring(R * .085, RED); g.globalAlpha = form; }
  const gl = g.createLinearGradient(-R * .8, -R * .8, R * .1, R * .1); gl.addColorStop(0, 'rgba(233,230,220,.5)'); gl.addColorStop(.75, 'rgba(233,230,220,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, 0, R * .93, Math.PI * .95, Math.PI * 1.72); g.arc(R * .16, R * .16, R * .9, Math.PI * 1.66, Math.PI * 1.01, true); g.fill(); g.restore();
}
function words(g, c) {   // our own words, printed under the figure
  const [x, y] = to(c, 205, 770), s = c.s, w = 590 * s; if (y > c.H || 590 * s > c.W * 8) return; g.font = F(100, ANTON); const a = g.measureText('I WANT ').width, b = g.measureText('YOU').width, fs = 100 * w / (a + b), base = y + fs * .86;
  txt(g, 'I WANT ', x, base, F(fs, ANTON), INK); txt(g, 'YOU', x + a * fs / 100, base, F(fs, ANTON), RED); const s2 = fitTxt(g, 'FOR ONE QUIET JOB', x, base + 17 * s, w, INK);
  g.fillStyle = INK; g.fillRect(x, base + 17 * s + s2, w, 2.5 * s); txt(g, 'LEADS 26/27  //  NOW RECRUITING', x, base + 46 * s + s2, F(25 * s, TYPE), INK);
}
function corners(g, x, y, bx, by, L, w, seed, f, a = 1) { if (a > 0) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) brush(g, [[x + i * bx, y + j * by - j * L], [x + i * bx, y + j * by], [x + i * bx - i * L, y + j * by]], w, seed + i + j * 2, RED, a, f); }

/* ---------- the paper behind the lens ---------- */
function form(g, W, H, t, u) {
  const pw = W > H ? Math.min(W * .62, H * 1.05) : W * .9, z = lerp(.5, 1, span(t, 11.4, 12.9)), up = Math.pow(span(t, 14.9, 16.1), 1.3), grow = lerp(1, W * 1.02 / pw, span(t, 14.6, 15.7)), q = pw * z * grow / 100, x = W / 2 - 50 * q + (W > H ? W * .1 * span(t, 12.4, 13.2) * (1 - span(t, 14.5, 15.6)) : 0), top = H * .5 - (W > H ? 40 : 66) * q + (1 - z) * 10 * q - up * q * 150, r = rng(4);
  g.fillStyle = INK; g.fillRect(0, 0, W, H); const fo = 1 - span(t, 14.7, 15.3);
  if (fo > 0) { g.save(); g.globalAlpha = fo; g.translate(x + 50 * q, top); g.rotate(-.022); g.fillStyle = '#37352c'; g.fillRect(-54 * q, -7 * q, 108 * q, H * 3); g.fillRect(-50 * q, -13 * q, 34 * q, 8 * q); txt(g, 'RECRUITS', -46 * q, -8.2 * q, F(q * 4.4, VT), '#a9a594', { a: fo }); g.restore(); g.fillStyle = `rgba(0,0,0,${.5 * fo})`; g.fillRect(x + 1.4 * q, top + 1.6 * q, 100 * q, H * 3); }
  g.fillStyle = PAPER; g.fillRect(x, top, 100 * q, H * 9);
  for (let y = top + q * 4; y < H; y += q * 7) for (const X of [x + q * 2.6, x + q * 97.4]) { g.fillStyle = INK; g.beginPath(); g.arc(X, y, q * 1.1, 0, 7); g.globalAlpha = 1 - span(t, 15.2, 15.9); g.fill(); g.globalAlpha = 1; }
  const L = x + q * 9, n = (s, p) => s.slice(0, Math.max(0, Math.round(s.length * p))), ln = (y, h = .22) => { g.fillStyle = INK; g.fillRect(L, top + q * y, q * 82, q * h); };
  txt(g, 'MISSION 26/27-W', L, top + q * 11, F(q * 5, VT), INK); txt(g, 'EYES ONLY', x + q * 91, top + q * 11, F(q * 5, VT), INK, { align: 'right' }); ln(14, .5);
  fitTxt(g, 'YOU HAVE ONE', L, top + q * 18, q * 48, INK); fitTxt(g, 'JOB TO DO', L, top + q * 32.5, q * 36, INK);
  txt(g, n('FROM:  someone on the outside', (t - 12.5) / .8), L, top + q * 64, F(q * 4.6, TYPE), INK); txt(g, n('TO:    someone about to go in', (t - 13.3) / .7), L, top + q * 73, F(q * 4.6, TYPE), INK); for (const y of [66, 75]) ln(y); g.fillStyle = INK; [[84, 46, 22], [84, 71, 12], [90.5, 9, 41], [90.5, 53, 30], [97, 9, 18], [97, 30, 44], [103.5, 9, 27]].forEach(([y, a, w]) => g.fillRect(x + q * a, top + q * y, q * w, q * 3.6)); txt(g, 'THEY GO IN ON', L, top + q * 87.2, F(q * 4.2, TYPE), INK);
  const st = span(t, 14.05, 14.17); if (st > 0) { g.save(); g.translate(x + q * 78, top + q * 46); g.rotate(-.2); g.scale(1.7 - .7 * st, 1.7 - .7 * st); g.globalAlpha = .9 * st; g.strokeStyle = RED; g.lineWidth = q * .9; for (const R of [13.5, 10.6]) { g.beginPath(); g.arc(0, 0, q * R, 0, 7); g.stroke(); } txt(g, 'CLEARED', 0, -q * .4, F(q * 5.2, VT), RED, { align: 'center', a: .9 * st }); txt(g, 'FOR DUTY', 0, q * 4, F(q * 5.2, VT), RED, { align: 'center', a: .9 * st }); g.restore(); }
}

/* ---------- the telescreen over everything ---------- */
function screen(g, W, H, t, u, caps) {
  const k = 1 - span(t, 17.2, 18.1); if (k <= 0) return; g.save(); g.globalAlpha = .5 * k; g.fillStyle = scanPattern(g); g.fillRect(0, 0, W, H); g.restore(); vignette(g, 0, 0, W, H, .6 * k); if (!caps) return;   // the page draws the words itself, clear of its buttons
  g.save(); g.globalAlpha = k; const m = u * .045, fs = u * .044, pill = (s, x, y, al) => { g.font = F(fs, VT); const w = g.measureText(s).width; g.fillStyle = 'rgba(5,5,5,.82)'; g.fillRect(al ? x - w - fs * .3 : x - fs * .3, y - fs * .78, w + fs * .6, fs * 1.05); txt(g, s, x, y, F(fs, VT), PAPER, { align: al ? 'right' : 'left', a: k }); };
  pill('   REC  ' + (t < 14.4 ? 'CAM 06' : 'DESK 01'), m, m + fs); if (t % 1 < .6) { g.fillStyle = RED; g.beginPath(); g.arc(m + fs * .35, m + fs * .72, fs * .26, 0, 7); g.fill(); }
  pill(`03:07:${String(7 + Math.floor(t)).padStart(2, '0')}`, W - m, m + fs, 1); const place = (PLACE.find(p => t >= p[0] && t < p[1]) || [])[2]; if (place) pill(place.toUpperCase(), m, m + fs * 2.3);
  const cap = caps && CAPS.find(c => t >= c[0] && t < c[1]); if (cap) { const A = cap[2].split('\n'); g.font = F(100, TYPE); const cs = Math.min(u * .062, (W - m * 2) / (Math.max(...A.map(l => g.measureText(l).width)) / 100 + 1)), y0 = H - m * 2.2 - (A.length - 1) * cs * 1.35; g.font = F(cs, TYPE); A.forEach((l, i) => { const w = g.measureText(l).width, cx = W > H ? m + cs * .5 + w / 2 : W / 2; g.fillStyle = 'rgba(5,5,5,.9)'; g.fillRect(cx - w / 2 - cs * .5, y0 + i * cs * 1.35 - cs * .95, w + cs, cs * 1.37); txt(g, l, cx, y0 + i * cs * 1.35, F(cs, TYPE), PAPER, { align: 'center' }); }); }
  g.restore();
}

/* ---------- the light: a torch in your hand, and a hall whose power is going ---------- */
const bump = (t, a, b, f = .05) => span(t, a, a + f) * (1 - span(t, b - f, b));
function torch(t) {   // [x, y, radius] in units, and how dark it is outside the beam
  const s = span(t, .75, 1.2) * (1 - span(t, 2, 2.5)), w = Math.sin(t * 2.1) * 60 + Math.sin(t * 5.3) * 22;
  return { x: lerp(500, -270, ease(s)) + w, y: lerp(560, 760, s) + Math.cos(t * 1.7) * 50, r: lerp(1500, 1050, span(t, 0, 2.6)), out: lerp(.95, .8, span(t, 2.2, 3.1)) };
}
const power = t => 1 - .92 * bump(t, 1.95, 2.2) - bump(t, 3.5, 4.35, .03) - .5 * bump(t, 8.75, 8.95);   // 1 = on
function shade(g, c, t, k) {
  if (t < 3.6) { const b = torch(t), [x, y] = to(c, b.x, b.y), q = g.createRadialGradient(x, y, 0, x, y, b.r * c.s); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(.45, `rgba(0,0,0,${.25 * k})`); q.addColorStop(1, `rgba(0,0,0,${b.out * k})`); g.fillStyle = q; g.fillRect(0, 0, c.W, c.H); }
  else if (t < 13.6) { const q = g.createRadialGradient(c.W / 2, c.H * .46, Math.min(c.W, c.H) * .3, c.W / 2, c.H * .46, Math.hypot(c.W, c.H) * .56); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, `rgba(0,0,0,${.78 * k})`); g.fillStyle = q; g.fillRect(0, 0, c.W, c.H); }
  const p = 1 - power(t); if (p > 0) { g.fillStyle = `rgba(0,0,0,${p})`; g.fillRect(0, 0, c.W, c.H); }
}
/* a person as a shape: x, feet y, height, shade */
function person(g, x, y, h, col, lean = 0) {
  g.save(); g.translate(x, y); g.scale(h, h); g.fillStyle = col; g.beginPath(); g.ellipse(lean, -.93, .052, .07, lean * 2, 0, 7); g.fill();
  g.beginPath(); g.moveTo(-.03 + lean, -.89); g.bezierCurveTo(-.05, -.83, -.14, -.83, -.15, -.76); g.bezierCurveTo(-.17, -.62, -.16, -.5, -.155, -.4); g.lineTo(-.12, -.4); g.lineTo(-.105, -.62); g.lineTo(-.1, 0); g.lineTo(-.02, 0); g.lineTo(0, -.42); g.lineTo(.02, 0); g.lineTo(.1, 0); g.lineTo(.105, -.62); g.lineTo(.12, -.4); g.lineTo(.155, -.4); g.bezierCurveTo(.16, -.5, .17, -.62, .15, -.76); g.bezierCurveTo(.14, -.83, .05, -.83, .03 + lean, -.89); g.fill(); g.restore();
}
/* the other one: a long coat and a hat, so you never mistake it for you */
function stranger(g, x, y, h, col) {
  g.save(); g.translate(x, y); g.scale(h, h); g.fillStyle = col; const e = (X, Y, a, b) => { g.beginPath(); g.ellipse(X, Y, a, b, -.04, 0, 7); g.fill(); };
  e(.004, -.905, .046, .062); e(0, -.942, .108, .0165); g.beginPath(); g.moveTo(-.058, -.94); g.bezierCurveTo(-.06, -1.0, -.046, -1.025, -.02, -1.016); g.quadraticCurveTo(0, -1.006, .022, -1.018); g.bezierCurveTo(.05, -1.024, .06, -.99, .058, -.94); g.fill();
  g.beginPath(); g.moveTo(-.06, -.875); g.lineTo(-.03, -.855); g.lineTo(.034, -.855); g.lineTo(.066, -.877); g.bezierCurveTo(.1, -.825, .145, -.825, .158, -.77); g.bezierCurveTo(.178, -.66, .176, -.5, .168, -.4); g.lineTo(.142, -.385); g.lineTo(.165, -.17); g.quadraticCurveTo(0, -.145, -.165, -.17); g.lineTo(-.142, -.385); g.lineTo(-.168, -.4); g.bezierCurveTo(-.176, -.5, -.178, -.66, -.158, -.77); g.bezierCurveTo(-.145, -.825, -.1, -.825, -.06, -.875); g.fill();
  g.fillRect(-.085, -.18, .062, .175); g.fillRect(.024, -.18, .062, .175); e(-.06, -.006, .05, .013); e(.062, -.006, .05, .013); g.restore();
}
/* what the glass shows: the lit doorway behind you, you, and after a while somebody else */
function glass(a, W, H, x, y, R, t) {
  a.fillStyle = '#0a0a0a'; a.fillRect(0, 0, W, H); const two = t > 12.3, near = span(t, 12.3, 13.2), dip = .8 * bump(t, 12.12, 12.34, .04);
  const q = a.createRadialGradient(x, y - R * .05, 0, x, y, R * .75); q.addColorStop(0, '#8a8a8a'); q.addColorStop(1, '#101010'); a.fillStyle = q; a.fillRect(x - R, y - R, R * 2, R * 2);
  a.fillStyle = '#f2f2f2'; a.beginPath(); a.moveTo(x - R * .27, y - R * .5); a.lineTo(x + R * .27, y - R * .5); a.lineTo(x + R * .31, y + R * .6); a.lineTo(x - R * .31, y + R * .6); a.fill();
  if (two) stranger(a, x + R * lerp(.19, .15, near), y + R * lerp(.72, .98, near), R * lerp(1.06, 1.42, near), '#1c1c1c');
  person(a, x - R * .08, y + R * .98, R * 1.12, '#000'); if (dip) { a.fillStyle = `rgba(0,0,0,${dip})`; a.fillRect(0, 0, W, H); }
}

export function draw(g, W, H, t, o = {}) {
  const u = Math.min(W, H * .8), f = Math.floor(t * 10), c = camera(W, H, t); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  const hand = (1 - span(t, 9.6, 11)) * Math.min(W, H) * .007 / c.s; c.x += (Math.sin(t * 1.7) + .6 * Math.sin(t * 3.1 + 1)) * hand; c.y += (Math.cos(t * 1.3) + .5 * Math.sin(t * 2.7)) * hand;
  const sh = t > 4.35 && t < 4.95 ? Math.pow(1 - (t - 4.35) / .6, 2) * u * .02 : 0; if (sh) { const r = rng(Math.floor(t * 24)); c.x += (r() - .5) * sh / c.s * 2; c.y += (r() - .5) * sh / c.s * 2; }
  if (t < 15) {
    printer(W, H); const a = G.getContext('2d'), [ex, ey] = to(c, ...E), k = span(t, 10.1, 11.5), crisp = span(t, 10.9, 11.8), R2 = IR * c.s * lerp(1, 1.12, k);
    const hole = t < 13.2 ? lerp(.3, .78, ease(span(t, 11.35, 12))) : t < 13.42 ? lerp(.78, .03, span(t, 13.2, 13.32)) : lerp(.03, .62, span(t, 13.5, 14.6)), look = t < 3.95 ? -1 : -1 + span(t, 3.95, 4.08), lid = bump(t, 9.2, 9.46, .1);
    a.fillStyle = '#000'; a.fillRect(0, 0, W, H);
    if (c.s * 900 < W * 4) { put(a, c, PL.hall, 500 - 527 * 6.48, 589 - 742 * 6.48, 1080 * 6.48); a.fillStyle = 'rgba(0,0,0,.22)'; a.fillRect(0, 0, W, H);
      const [lx, ly] = to(c, 300, 620), lr = 1900 * c.s, gr = a.createRadialGradient(lx, ly, 0, lx, ly, lr); gr.addColorStop(0, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); a.fillStyle = gr; a.fillRect(0, 0, W, H);
      if (t < 2.08) { const [px, py] = to(c, -250, 1560); stranger(a, px, py, 1390 * c.s, '#000'); }
      const [sx, sy] = to(c, 162, 80); a.fillStyle = 'rgba(0,0,0,.6)'; a.fillRect(sx, sy, 700 * c.s, 1050 * c.s); }
    put(a, c, PL.poster, 150, 64, 700); eyes(a, c, look, lid); if (k) lens(a, ex, ey, R2, k, hole, 0); shade(a, c, t, 1); print(g, c);
    words(g, c); shade(g, c, t, .6);
    if (t > 3.5 && t < 4.35) { g.globalAlpha = span(t, 3.62, 3.8); eyes(g, c, look, bump(t, 3.8, 3.97, .05), true); g.globalAlpha = 1; }   // the dark, with his eyes still in it
    const hb = bump(t, 1.2, 1.95, .08); if (hb > 0) { const [x, y] = to(c, -250, 900); corners(g, x, y, 330 * c.s, 760 * c.s, 170 * c.s, u * .008, 3, f, hb); }
    const cp = span(t, 6.75, 7.25), ca = 1 - span(t, 8.7, 9.1); if (cp > 0 && ca > 0) { const [x, y] = to(c, ...TIP), r = 37 * c.s, P = []; for (let i = 0; i <= 30 * cp; i++) { const an = -2 + i / 30 * 6.7; P.push([x + Math.cos(an) * r * (1 + i * .002), y + Math.sin(an) * r * .95 * (1 + i * .002)]); } if (P.length > 1) brush(g, P, 4.2 * c.s, 9, RED, ca, f);
      const hp = span(t, 7.2, 7.6); if (hp > 0) { const [hx, hy] = to(c, TIP[0] - 30, TIP[1] - 43), hs = 34 * c.s; g.save(); g.font = F(hs, HAND); const w = g.measureText('yes, you').width; g.beginPath(); g.rect(hx - hs, hy - hs * 2, hs + (w + hs) * hp, hs * 3.4); g.clip(); for (const [dx, dy] of [[0, 0], [.9, .4], [1.6, -.5]]) txt(g, 'yes, you', hx + dx * c.s * .4, hy + dy * c.s * .4, F(hs, HAND), RED, { rot: -.05, a: ca }); g.restore(); } }
    if (crisp > 0) lens(g, ex, ey, R2, crisp, hole, 0, t > 13.42 ? () => form(g, W, H, t - 2.4, u) : () => { glass(a, W, H, ex, ey, R2, t); print(g, c); });
    const b2 = bump(t, 12.42, 13.2, .08); if (b2 > 0) corners(g, ex + R2 * .14, ey - R2 * .1, R2 * .3, R2 * .46, R2 * .13, u * .009, 20, f, b2);
  } else form(g, W, H, t - 2.4, u);
  if (t > 13.4 && t < 18) { const z = (1 - span(t, 16.9, 17.9)) * span(t, 13.6, 14.6), lx = W / 2 + Math.sin((t - 14) * 1.9) * W * .16 * (1 - span(t, 14.6, 17.6)), q = g.createRadialGradient(lx, H * .5, u * .25, lx, H * .5, Math.hypot(W, H) * .6); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, `rgba(0,0,0,${.85 * z})`); g.fillStyle = q; g.fillRect(0, 0, W, H); }   // the desk lamp is still swinging
  if (t < 17) { const r = rng(91), z = 1 - span(t, 15.8, 17); g.fillStyle = PAPER; for (let i = 0; i < 26; i++) { const a = r() * 7, v = .012 + r() * .03, X = ((r() + Math.sin(t * .5 + a) * .05 + t * v * .4) % 1) * W, Y = ((r() - t * v + 2) % 1) * H, d = Math.hypot(X - W / 2, Y - H * .45) / Math.hypot(W, H); g.globalAlpha = z * Math.max(0, .5 - d) * (.35 + .65 * r()); g.beginPath(); g.arc(X, Y, u * (.0012 + r() * .0022), 0, 7); g.fill(); } g.globalAlpha = 1; }   // dust in the light
  if (!o.bare) screen(g, W, H, t, u, o.caps !== false);
}
