/* What counts on a floor plan. The service has the final say (PATTERNS and holds_ in room-call-api/Code.gs); this works it out the same way, so the page can show it.
   A night is a list of turns: 17 = a room, [17, 52] = two at once (three after a report), 'W' = Oversight is on its way, 'C3' = row 3 (0 to 4) got redacted, 'O16' = the door of
   cell 16 is open on every plan, 'T' = the next few turns are two rooms each, 'N' = the next turn is three rooms in a row, 'U17' = room 17 was a mistake, 'S03' = rows 0 and 3 changed
   places, 'B' = the power's out, 'M' = everybody gets a clearance pass, 'L' = curfew. */
export const FREE = 12, COLUMN = 20, FLOOR_KEYS = 3, DARK = 4;   // DARK = how many turns after a 'B' the page goes without showing the last rooms
export const WHOLE = Array.from({ length: 25 }, (_, i) => i).filter(i => i !== FREE);
export const SHAPES = {   // cells = 0 to 24, read across; draw = the pencil line through them, on a plan 100 wide and 100 high
  KEY: { name: 'key', cells: [1, 2, 3, 6, 8, 11, 13, 17, 22, 23], draw: 'M50 50H37Q30 50 30 43V17Q30 10 37 10H63Q70 10 70 17V43Q70 50 63 50H50V90H71' },
  CROSS: { name: 'cross', cells: [0, 4, 6, 8, 16, 18, 20, 24], draw: 'M9 9L91 91M91 9L9 91' },
  FRAME: { name: 'frame', cells: [0, 1, 2, 3, 4, 5, 9, 10, 14, 15, 19, 20, 21, 22, 23, 24], draw: 'M12 10H88Q90 10 90 12V88Q90 90 88 90H12Q10 90 10 88V11' }
};
/** how much of the game has been played by the moment t, in ms: the time since the start, without the pauses. S.holds = [[from, to], …], and to = 0 while nobody knows yet */
export const played = (S, t) => (S.holds || []).reduce((ms, [from, to]) => ms - Math.max(0, Math.min(t, to || t) - from), t - S.start);
/** just the rooms, in the order they were called */
export const roomsOf = turns => turns.filter(x => typeof x !== 'string').flat();
/** two rows of a list of 25 trade places */
export const swapped = (l, a, b) => l.map((v, i) => { const r = Math.floor(i / 5); return r === a ? l[i + (b - a) * 5] : r === b ? l[i + (a - b) * 5] : v; });
/** card = the plan the way it looks by now (rows can change places), on = which of its 25 cells count, doors = the ones that count because somebody left them open.
    sign = how many turns had passed when it went under watch (0 = none): after that nothing is taken off it */
export function holds(card, turns, sign = 0) {
  let c = card.slice(), on = c.map((n, i) => i === FREE), open = c.map(() => false);
  turns.forEach((x, t) => {
    if (typeof x !== 'string') { for (const n of [].concat(x)) { const i = c.indexOf(n); if (i >= 0) on[i] = true; } return; }
    if (x[0] === 'O') { on[+x.slice(1)] = open[+x.slice(1)] = true; return; }
    if (sign && t >= sign) return;
    if (x[0] === 'C') for (let i = x[1] * 5; i < x[1] * 5 + 5; i++) { on[i] = i === FREE; open[i] = false; }
    else if (x[0] === 'U') { const i = c.indexOf(+x.slice(1)); if (i >= 0) on[i] = open[i] = false; }
    else if (x[0] === 'S') { c = swapped(c, +x[1], +x[2]); on = swapped(on, +x[1], +x[2]); open = swapped(open, +x[1], +x[2]); }
  });
  return { card: c, on, doors: new Set(open.flatMap((v, i) => v ? [i] : [])) };
}
