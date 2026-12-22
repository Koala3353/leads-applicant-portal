/* The practice round: a made-up game on this device, answering the way the real service does (room-call-api/Code.gs). Nothing here is sent anywhere,
   and its key opens nothing. */
export const LINES = [0, 5, 10, 15, 20].map(r => [0, 1, 2, 3, 4].map(i => r + i)).concat([0, 1, 2, 3, 4].map(c => [0, 5, 10, 15, 20].map(r => r + c)), [[0, 6, 12, 18, 24], [4, 8, 12, 16, 20]]);
export const FREE = 12;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const card = () => { const cols = [0, 1, 2, 3, 4].map(c => shuffle(Array.from({ length: 15 }, (_, i) => c * 15 + i + 1)).slice(0, 5)); return Array.from({ length: 25 }, (_, i) => i === FREE ? 0 : cols[i % 5][Math.floor(i / 5)]); };
export function practice() {
  const every = 4, cards = [card(), card()], order = shuffle(Array.from({ length: 75 }, (_, i) => i + 1)), start = Date.now() + 1500, id = 'P' + start; let code = '';
  const state = () => { const n = Date.now() < start ? 0 : Math.min(75, Math.floor((Date.now() - start) / (every * 1000)) + 1); return { ok: true, now: Date.now(), game: id, phase: n ? code || Date.now() > start + 75 * every * 1000 ? 'over' : 'live' : 'soon', start, every, max: 75, calls: order.slice(0, n), left: code ? 0 : 1, of: 1, openAll: 0, ...(code && { code }) }; };
  return async o => {
    await new Promise(r => setTimeout(r, 120 + Math.random() * 200)); const s = state();
    if (o.do === 'open') return { ...s, file: 'Practice', cards };
    if (o.do !== 'claim') return s;
    const has = new Set(s.calls); if (!LINES[o.line].every(i => i === FREE || has.has(cards[o.card - 1][i]))) return { ok: false, code: 'false', wait: 3000 };
    code = 'PRACTICE'; return { ...state(), won: true };
  };
}
