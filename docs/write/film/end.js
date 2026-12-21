/* The ending, drawn live after a message is saved (about 7.5 s): the page pulls back off their own letter (greeting, body, sign-off), it is folded, sealed and
   stamped, and the man in the hat takes it down the hall and shuts the door. One move, no cuts. Sound: `home` in sound.py, same times.
   draw() is a pure function of time. Their words are only drawn on this screen; nothing is sent from here. */
export const END = 7.5;
const PAPER = '#e9e6dc', INK = '#070707', RED = '#e50000', TYPE = '"Special Elite","Courier New",monospace', VT = 'VT323,monospace';
const sp = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a))), es = x => x * x * (3 - 2 * x), io = (t, a, b) => es(sp(t, a, b)), lerp = (a, b, k) => a + (b - a) * k;
const quad = (g, p, c) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
const warm = v => `rgb(${Math.round(255 * v)},${Math.round(251 * v)},${Math.round(240 * v)})`;
const grey = v => { const k = Math.round(255 * Math.max(0, Math.min(1, v))); return `rgb(${k},${k},${k})`; };

/* greys in, ink dots out: the film's halftone, fixed size. Without WebGL the hall is simply grey */
let gl, G, R;
function printer(W, H) {
  if (G && G.width === W && G.height === H) return; G = Object.assign(document.createElement('canvas'), { width: W, height: H }); const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  gl = c.getContext('webgl', { preserveDrawingBuffer: true, antialias: false }); if (!gl) return;
  const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision highp float;uniform sampler2D g;uniform vec2 R;uniform float cell;
    void main(){vec2 q=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);float a=texture2D(g,q/R).r;vec2 u=vec2(q.x+q.y,q.y-q.x)*.70710678*6.2831853/cell;
      float th=.5+.25*(cos(u.x)+cos(u.y)),d=clamp((a*1.06-.03-(1.-th))*(cell*.42)+.5,0.,1.);gl_FragColor=vec4(mix(vec3(.0275),vec3(.914,.902,.863),d),1.);}`));
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl = null; return; } gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform2f(gl.getUniformLocation(p, 'R'), W, H); gl.uniform1f(gl.getUniformLocation(p, 'cell'), Math.min(W, H) / 720 * 8); gl.viewport(0, 0, W, H); R = 1;
}
const print = () => { if (!gl) return G; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, G); gl.drawArrays(gl.TRIANGLES, 0, 3); return gl.canvas; };

/* their letter as a picture, 1000 wide, three equal folds */
const LW = 1000, LH = 1290;
export function letter(d) {
  const c = Object.assign(document.createElement('canvas'), { width: LW, height: LH }), g = c.getContext('2d'); g.fillStyle = PAPER; g.fillRect(0, 0, LW, LH); g.fillStyle = INK; g.textBaseline = 'alphabetic';
  const wrap = fs => { g.font = `${fs}px ${TYPE}`; const out = []; for (const p of d.text.split('\n')) { let l = ''; for (let w of p.split(' ')) { while (g.measureText(w).width > 820) { let n = w.length; while (g.measureText(w.slice(0, n)).width > 820) n--; if (l) { out.push(l); l = ''; } out.push(w.slice(0, n)); w = w.slice(n); } if (l && g.measureText(l + ' ' + w).width > 820) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } out.push(l); } return out; };
  let fs = 64, L = wrap(fs); while (L.length * fs * 1.4 > 850 && fs > 26) L = wrap(fs -= 4); const most = Math.floor(850 / (fs * 1.4)); if (L.length > most) { L = L.slice(0, most); L[most - 1] += '...'; }
  g.font = `52px ${TYPE}`; g.fillText(d.to.slice(0, 30), 90, 140);
  g.font = `${fs}px ${TYPE}`; L.forEach((l, i) => g.fillText(l, 90, 170 + fs * 1.4 * (i + 1))); g.font = `40px ${TYPE}`; g.textAlign = 'right'; g.fillText(d.sign.slice(0, 32), 910, 1200); return c;
}

/* ---------- the envelope: centre x, y and width. open 1 = flap standing up, 0 = shut ---------- */
const EH = .6;
function pocket(g, x, y, w) { const h = w * EH, l = x - w / 2, t = y - h / 2; quad(g, [[l, t], [x, t + h * .56], [l + w, t], [l + w, t + h], [l, t + h]], '#d9d5c7'); quad(g, [[l, t + h], [x, t + h * .46], [l + w, t + h]], '#e3dfd2'); g.strokeStyle = 'rgba(60,55,40,.45)'; g.lineWidth = w * .003; g.beginPath(); g.moveTo(l, t + h); g.lineTo(x, t + h * .46); g.lineTo(l + w, t + h); g.stroke(); }
function flap(g, x, y, w, open) { const h = w * EH, l = x - w / 2, t = y - h / 2, k = Math.cos(open * Math.PI), e = .05 * w * Math.sin(open * Math.PI); if (k > 0) quad(g, [[l, t], [l + w, t], [x, t + h * .66 * k + w * .012]], 'rgba(0,0,0,.28)'); quad(g, [[l - e, t], [l + w + e, t], [x, t + h * .64 * k]], open > .5 ? '#bdb9aa' : warm(.9 - .25 * Math.sin(open * Math.PI))); }
function seal(g, x, y, w, k) {
  if (k <= 0) return; const s = w / 100 * (2.2 - 1.2 * k); g.save(); g.translate(x, y + w * .04); g.rotate(-.12); g.scale(s, s); g.globalAlpha *= Math.min(1, k * 1.4); g.strokeStyle = g.fillStyle = RED; g.lineWidth = 1.7; g.strokeRect(-23, -8.5, 46, 17); g.lineWidth = .6; g.strokeRect(-20.8, -6.3, 41.6, 12.6); g.font = `11px ${TYPE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SEALED', 0, .9); g.restore();
}
function envelope(g, x, y, w, rot) { g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = '#c9c5b6'; g.fillRect(-w / 2, -w * EH / 2, w, w * EH); pocket(g, 0, 0, w); flap(g, 0, 0, w, 0); seal(g, 0, 0, w, 1); g.restore(); }

/* ---------- the hall ---------- */
/* him from behind: feet at x, y; h tall; `step` swings the legs; one arm out, holding it */
function man(g, x, y, h, step, col) {
  g.save(); g.translate(x, y); g.scale(h, h); g.fillStyle = col; const e = (X, Y, a, b) => { g.beginPath(); g.ellipse(X, Y, a, b, 0, 0, 7); g.fill(); }, s = Math.sin(step) * .022;
  g.fillRect(-.082, -.22, .066, .205 - Math.max(0, s)); g.fillRect(.018, -.22, .066, .205 + Math.min(0, s)); e(-.05, -.014 - Math.max(0, s), .046, .016); e(.052, -.014 + Math.min(0, s), .046, .016);
  e(0, -.9, .047, .06); e(0, -.938, .112, .017); g.beginPath(); g.moveTo(-.06, -.937); g.bezierCurveTo(-.062, -1, -.05, -1.022, -.02, -1.014); g.quadraticCurveTo(0, -1.004, .022, -1.016); g.bezierCurveTo(.052, -1.022, .062, -.99, .06, -.937); g.fill();
  g.beginPath(); g.moveTo(-.062, -.872); g.lineTo(.062, -.872); g.bezierCurveTo(.1, -.83, .15, -.825, .163, -.765); g.bezierCurveTo(.185, -.66, .2, -.55, .2, -.45); g.lineTo(.165, -.43); g.lineTo(.135, -.58); g.lineTo(.15 + s, -.16); g.quadraticCurveTo(0, -.135, -.15 + s, -.16); g.lineTo(-.135, -.58); g.lineTo(-.16, -.4); g.lineTo(-.195, -.41); g.bezierCurveTo(-.195, -.55, -.182, -.66, -.163, -.765); g.bezierCurveTo(-.15, -.825, -.1, -.83, -.062, -.872); g.fill();
  e(.186, -.425, .022, .03); g.restore();
}
function hall(W, H, t) {
  printer(W, H); const a = G.getContext('2d'), vx = W / 2, vy = H * .43, dh = H * .2, dw = dh * .47, fl = vy + dh * .55, top = fl - dh, shut = io(t, 6.05, 6.5), lit = (1 - shut) * io(t, 3.3, 4.1), P = k => [vx - dw * 2.1 * k, vx + dw * 2.1 * k, vy - dh * .95 * k, vy + dh * .55 * k];
  a.fillStyle = '#000'; a.fillRect(0, 0, W, H);
  const zs = [1]; while (zs[zs.length - 1] < 9) zs.push(zs[zs.length - 1] * 1.3);   // cabinets down both walls, each one nearer and darker
  for (let i = zs.length - 2; i >= 0; i--) {
    const [l0, r0, c0, f0] = P(zs[i]), [l1, r1, c1, f1] = P(zs[i + 1]), v = (.3 * lit + .02) / (1 + i * .42), odd = i % 2 ? 1 : .72, hgt = .74;
    quad(a, [[l0, f0], [r0, f0], [r1, f1], [l1, f1]], grey(v * .7)); quad(a, [[l0, c0], [r0, c0], [r1, c1], [l1, c1]], grey(v * .28));
    for (const [x0, x1] of [[l0, l1], [r0, r1]]) { quad(a, [[x0, c0], [x1, c1], [x1, f1], [x0, f0]], grey(v * .35)); const y0 = lerp(f0, c0, hgt), y1 = lerp(f1, c1, hgt), g1 = lerp(x0, x1, .08); quad(a, [[g1, lerp(y0, y1, .08)], [x1, y1], [x1, f1], [g1, lerp(f0, f1, .08)]], grey(v * odd * 1.25));
      for (let d = 1; d < 4; d++) { a.strokeStyle = '#000'; a.lineWidth = Math.max(1, (f1 - c1) * .006); a.beginPath(); a.moveTo(g1, lerp(lerp(f0, f1, .08), lerp(y0, y1, .08), d / 4)); a.lineTo(x1, lerp(f1, y1, d / 4)); a.stroke(); const m = lerp(x0, x1, .55), my = lerp(lerp(f0, f1, .55), lerp(y0, y1, .55), (d - .5) / 4), s = (f1 - c1) * .018; a.fillStyle = grey(v * 2.1); a.fillRect(m - s, my - s * .3, s * 2, s * .6); } }
  }
  quad(a, [[P(1)[0], P(1)[2]], [P(1)[1], P(1)[2]], [P(1)[1], fl], [P(1)[0], fl]], grey(.1 * lit + .012));
  const open = dw * (1 - shut), L = vx - dw / 2, Rr = L + open;   // the door swings shut from the right
  if (open > .5) { quad(a, [[L, fl], [Rr, fl], [lerp(Rr, vx + (Rr - vx) * 7, 1), H * 1.1], [vx + (L - vx) * 7, H * 1.1]], `rgba(255,255,255,${.34 * lit})`); const q = a.createRadialGradient(vx, vy, 0, vx, vy, dh * 2.2); q.addColorStop(0, `rgba(255,255,255,${.3 * lit})`); q.addColorStop(1, 'rgba(255,255,255,0)'); a.fillStyle = q; a.fillRect(0, 0, W, H); a.fillStyle = grey(lit); a.fillRect(L, top, open, dh); }
  if (shut > 0) { quad(a, [[Rr, top], [L + dw, top], [L + dw, fl], [Rr, fl]], grey(.11 * (1 - shut) + .03)); const u = 1 - io(t, 6.85, 7.05); a.fillStyle = `rgba(255,255,255,${.95 * u * shut})`; a.fillRect(L, fl - dh * .012, dw, Math.max(2, dh * .02)); }
  /* where he is: size falls away as he walks, and his hand starts exactly where the sealed envelope is */
  const k = Math.exp(lerp(Math.log(2.45 * H / dh), Math.log(.84), Math.pow(io(t, 3.35, 6), .8))), h = dh * k, step = (t - 3.7) / .5 * Math.PI, x = vx - H * .34 * sp(k, .84, 2.45 * H / dh) + Math.sin(step) * h * .008, y = vy + dh * .55 * k - Math.abs(Math.sin(step)) * h * .008;
  const gone = t > 6, body = () => man(a, x, y, h, step, '#000'); if (t < 6.6) { if (gone) { a.save(); a.beginPath(); a.rect(L, top, open, dh); a.clip(); body(); a.restore(); } else body(); }
  return { hx: x + .205 * h, hy: y - .36 * h, h, clip: gone && [L, top, open, dh], sway: Math.sin(step) * .05 };
}

export function draw(g, W, H, t, page) {
  const u = Math.min(W, H * .75), cx = W / 2, cy = H * .46; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = INK; g.fillRect(0, 0, W, H);
  const hit = t > 3 && t < 3.3 ? Math.pow(1 - (t - 3) / .3, 2) * u * .016 : 0; if (hit) g.translate(Math.sin(t * 190) * hit, Math.cos(t * 160) * hit);
  const ew = u * .74, ink = io(t, 0, .3), back = io(t, .75, 1.45), lw = lerp(Math.min(W, H), u * .66, back), lh = lw * LH / LW, f = lh / 3;
  if (t < 3.35) {
    const bare = 1 - io(t, .75, 1.15);   // the page they were on, going dark around the letter
    if (back > 0) { const q = g.createRadialGradient(cx, cy, 0, cx, cy, u * 1.05); q.addColorStop(0, '#34322a'); q.addColorStop(1, INK); g.fillStyle = q; g.fillRect(-9, -9, W + 18, H + 18); }
    if (bare > 0) { g.globalAlpha = bare; g.fillStyle = PAPER; g.fillRect(-9, -9, W + 18, H + 18); g.globalAlpha = 1; }
    const a1 = io(t, 1.4, 1.85), a2 = io(t, 1.75, 2.15), drop = io(t, 2.3, 2.62), ey = lerp(H + ew, cy, io(t, 2.02, 2.42)), py = lerp(lerp(H * .5, cy, back), ey + ew * .03, drop), l = cx - lw / 2, y0 = py - f / 2, sl = f * 3;
    if (t > 2.02) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(cx - ew / 2 + u * .012, ey - ew * EH / 2 + u * .02, ew, ew * EH); g.fillStyle = '#b4b0a1'; g.fillRect(cx - ew / 2, ey - ew * EH / 2, ew, ew * EH); if (t < 2.82) flap(g, cx, ey, ew, 1 - io(t, 2.66, 2.94)); }
    if (t < 2.94) {
      /* three panels: the middle stays, the bottom comes up over it, then the top comes down */
      const part = (i, y, h) => g.drawImage(page, 0, i * LH / 3, LW, LH / 3, l, y, lw, h), fold = (hinge, dir, a, i) => { const k = Math.cos(a * Math.PI), e = Math.sin(a * Math.PI) * lw * .05, far = hinge + dir * f * k; if (k > 0) { part(i, dir > 0 ? hinge : far, f * k); if (a > 0) quad(g, [[l, hinge], [l + lw, hinge], [l + lw, far], [l, far]], `rgba(0,0,0,${.4 * Math.sin(a * Math.PI)})`); } else quad(g, [[l, hinge], [l + lw, hinge], [l + lw + e, far], [l - e, far]], warm(.87 - .4 * Math.sin(a * Math.PI))); };
      if (back > 0) { g.fillStyle = `rgba(0,0,0,${.4 * back})`; g.fillRect(l + u * .012, y0 - (a2 < .5 ? f * Math.cos(a2 * Math.PI) : 0) + u * .02, lw, f * (1 + (a2 < .5 ? Math.cos(a2 * Math.PI) : 0) + (a1 < .5 ? Math.cos(a1 * Math.PI) : 0))); }
      g.globalAlpha = 1; part(1, y0, f + 1); if (a2 < .5) fold(y0, -1, a2, 0); fold(y0 + f, 1, a1, 2); if (a2 >= .5) fold(y0, -1, a2, 0);
      if (ink < 1) { g.globalAlpha = 1 - ink; g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }   // their words come up on the bare page
    }
    if (t > 2.02) { pocket(g, cx, ey, ew); if (t >= 2.82) flap(g, cx, ey, ew, 1 - io(t, 2.66, 2.94)); seal(g, cx, ey, ew, sp(t, 2.96, 3.04)); }
    if (back > 0) { const lx = cx + Math.sin(t * 1.9) * W * .08, q = g.createRadialGradient(lx, cy, u * .3, lx, cy, u * 1.15); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, `rgba(0,0,0,${.8 * back})`); g.fillStyle = q; g.fillRect(-9, -9, W + 18, H + 18); }
    return;
  }
  const m = hall(W, H, t), b = io(t, 3.35, 3.95); g.globalAlpha = io(t, 3.35, 3.9); g.drawImage(print(), 0, 0); g.globalAlpha = 1;
  if (t < 6.6) { g.save(); if (m.clip) { g.beginPath(); g.rect(...m.clip); g.clip(); } envelope(g, lerp(cx, m.hx, b), lerp(cy, m.hy + m.h * .045, b), lerp(ew, m.h * .17, b), (-.1 + m.sway) * b); g.restore(); }
  const n = io(t, 3.8, 4) * (1 - sp(t, 7.1, 7.4)), fs = u * .05, s = 'PEOPLE IN HALL: ' + (t < 6.5 ? 1 : 0); if (n > 0) { g.globalAlpha = n; g.font = `${fs}px ${VT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const w = g.measureText(s).width; g.fillStyle = 'rgba(5,5,5,.82)'; g.fillRect(u * .035, u * .035, w + fs * .7, fs * 1.3); g.fillStyle = PAPER; g.fillText(s, u * .035 + fs * .35, u * .035 + fs * .95); g.globalAlpha = 1; }
}

/* plays it over the page. Resolves when the hall is dark, or at once on a tap or Esc (true = skipped) */
export function play(box, d) {
  return new Promise(done => {
    const c = box.querySelector('canvas'), k = Math.min(devicePixelRatio || 1, 2, 720 / Math.min(innerWidth, innerHeight)), g = c.getContext('2d'); c.width = Math.round(innerWidth * k); c.height = Math.round(innerHeight * k);
    const page = letter(d), t0 = performance.now(); let over = false; const stop = skipped => { if (over) return; over = true; removeEventListener('keydown', esc); box.onclick = null; done(skipped); }, esc = e => { if (e.key === 'Escape') stop(true); };
    addEventListener('keydown', esc); box.onclick = () => stop(true); setTimeout(() => stop(false), END * 1000 + 1500);   // if the tab stops drawing
    (function frame() { if (over) return; const t = (performance.now() - t0) / 1000; try { draw(g, c.width, c.height, Math.min(t, END), page); } catch (e) { return stop(true); } t >= END ? stop(false) : requestAnimationFrame(frame); })();
  });
}
