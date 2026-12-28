/**
 * Requests that really overlap: 30 threads, like the 30 executions Google runs at once for one account. Each thread runs the
 * .gs files and talks to one Backend on the main thread, waiting as long as the real service would (sped up by `scale`).
 * A request that arrives while all 30 are busy is refused, the way Google refuses it.
 */
const { Worker, isMainThread, parentPort, workerData, receiveMessageOnPort, MessageChannel } = require('worker_threads'), { load, COST } = require('./google');
const START = Number(process.env.START) || 250;   // ms Google needs to get any request going (START=800 node load.js = a bad day)

if (!isMainThread) {
  const { files, port, sig, scale, base, t0, project, active, extra, start } = workerData, flag = new Int32Array(sig), nap = new Int32Array(new SharedArrayBuffer(4));
  const wait = ms => { if (ms > 0) Atomics.wait(nap, 0, 0, ms / scale); };
  const env = { email: '', active, now: () => base + (Date.now() - t0) * scale };
  const cost = op => COST[{ cacheGet: 'cacheGet', cachePut: 'cachePut', cacheDel: 'cachePut', propGet: 'propGet', propSet: 'propSet', propDel: 'propSet', open: 'open', read: 'read', write: 'write', flush: 'flush', lock: 'lock', unlock: 'lock', mail: 'mail' }[op]] || 0;
  const call = (op, a) => { wait(cost(op)); Atomics.store(flag, 0, 0); port.postMessage([op, a]); Atomics.wait(flag, 0, 0); const m = receiveMessageOnPort(port).message; if (m.e) throw new Error(m.e); return m.v; };
  console.warn = console.log = () => {};
  const app = load(files, call, env, extra);
  parentPort.on('message', ({ n, fn, args, email }) => {
    env.email = email || ''; wait((start || START) * (.6 + Math.random())); app.begin(); let v, e;
    try { v = app.ctx[fn](...args); app.end(); } catch (err) { e = String(err && err.stack || err); }
    parentPort.postMessage({ n, v: typeof v === 'string' ? v : JSON.stringify(v), e });
  });
  parentPort.postMessage({ ready: 1 });
}

/** pool(files, backend, { project, active, start: ms to get going, gate: { busy: 0 } shared by two pools = both under the same 30 }) → { run(fn, args, email) → { v } | { e } | { full: true }, most, refused, stop } */
async function pool(files, B, o) {
  const P = { most: 0, refused: 0, busy: 0, took: [] }, idle = [], jobs = {}; let n = 0;
  const all = await Promise.all(Array.from({ length: o.size || 30 }, () => new Promise(done => {
    const { port1, port2 } = new MessageChannel(), sig = new SharedArrayBuffer(4), flag = new Int32Array(sig);
    const w = new Worker(__filename, { workerData: { files, port: port2, sig, scale: B.scale, base: B.base, t0: B.t0, project: o.project, active: o.active, extra: o.extra, start: o.start }, transferList: [port2] });
    port1.on('message', async ([op, a]) => { let m; try { m = { v: await B.do(o.project, op, a) }; } catch (err) { m = { e: err.message }; } port1.postMessage(m); Atomics.store(flag, 0, 1); Atomics.notify(flag, 0); });
    w.on('message', m => { if (m.ready) { idle.push(w); return done(w); } P.busy--; if (o.gate) o.gate.busy--; idle.push(w); const j = jobs[m.n]; delete jobs[m.n]; P.took.push((Date.now() - j.at) * B.scale); j.done(m.e ? { e: m.e } : { v: m.v && JSON.parse(m.v) }); });
    w.on('error', err => { throw err; });
  })));
  P.run = (fn, args, email) => new Promise(done => { const w = o.gate && o.gate.busy >= 30 ? null : idle.pop(); if (!w) { P.refused++; return done({ full: true }); } P.busy++; if (o.gate) o.gate.most = Math.max(o.gate.most || 0, ++o.gate.busy); P.most = Math.max(P.most, P.busy); jobs[++n] = { done, at: Date.now() }; w.postMessage({ n, fn, args, email }); });
  P.stop = () => Promise.all(all.map(w => w.terminate()));
  P.slow = q => Math.round(P.took.slice().sort((a, b) => a - b)[Math.floor(P.took.length * q)] || 0);
  return P;
}
module.exports = { pool };
