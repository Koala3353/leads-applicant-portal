/* What the film says and when, in seconds: [from, to, text]. Used by the page (app.js) and by the film's own preview (film.js).
   Changing the words needs no new render. CALM is for the reduced-motion version. */
export const CAPS = [[.5, 3.3, 'We kept your file open\nafter you left, just in case.'],
  [5, 6.7, 'Sorry. He gets like that when\nhe recognizes somebody.'],
  [6.9, 8.6, 'You\u2019re going back in,\nfor one job only.'],
  [9.5, 11.6, 'There\u2019s a new batch coming,\nand they\u2019ll be sitting\nright where you sat.'],
  [12.35, 13.35, 'Don\u2019t turn around.'],
  [15.3, 17.2, 'Write them something\nbefore they go in.']];
export const PLACE = [[0, 1.15, 'People in hall: 0'], [1.15, 1.95, 'People in hall: 1'], [1.95, 3.7, 'People in hall: 0'], [4.35, 6.6, 'Former agent recognized'], [11.5, 12.3, 'People in hall: 1'], [12.3, 13.4, 'People in hall: 2']];
export const CALM = [[.4, 3.1, CAPS[0][2]], [3.9, 6.3, CAPS[2][2]], [7.1, 9.5, CAPS[3][2]], [10.3, 12.6, CAPS[5][2]]];
