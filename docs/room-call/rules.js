/* What counts on a floor plan. The service has the final say (PATTERNS and holds_ in room-call-api/Code.gs); this works it out the same way, so the page can show it.
   A night is a list of turns: 17 = a room, [17, 52] = two at once, 'W' = housekeeping's coming, 'C3' = row 3 (0 to 4) got wiped, 'O16' = the door of cell 16 is open on
   every plan, 'T' = the next few turns are two rooms each, 'L' = last call. */
export const FREE = 12;
export const SHAPES = {   // cells = 0 to 24, read across; draw = the pencil line through them, on a plan 100 wide and 100 high
  KEY: { name: 'key', cells: [1, 2, 3, 6, 8, 11, 13, 17, 22, 23], draw: 'M50 50H37Q30 50 30 43V17Q30 10 37 10H63Q70 10 70 17V43Q70 50 63 50H50V90H71' },
  CROSS: { name: 'cross', cells: [0, 4, 6, 8, 16, 18, 20, 24], draw: 'M9 9L91 91M91 9L9 91' },
  FRAME: { name: 'frame', cells: [0, 1, 2, 3, 4, 5, 9, 10, 14, 15, 19, 20, 21, 22, 23, 24], draw: 'M12 10H88Q90 10 90 12V88Q90 90 88 90H12Q10 90 10 88V11' }
};
/** just the rooms, in the order they were called */
export const roomsOf = turns => turns.filter(x => typeof x !== 'string').flat();
/** on = which of the 25 cells count after these turns, doors = the ones that count because somebody left them open */
export function holds(card, turns) {
  const on = card.map((n, i) => i === FREE), doors = new Set();
  for (const x of turns) {
    if (typeof x !== 'string') for (const n of [].concat(x)) { const i = card.indexOf(n); if (i >= 0) on[i] = true; }
    else if (x[0] === 'O') { on[+x.slice(1)] = true; doors.add(+x.slice(1)); }
    else if (x[0] === 'C') for (let i = x[1] * 5; i < x[1] * 5 + 5; i++) { on[i] = i === FREE; doors.delete(i); }
  }
  return { on, doors };
}
