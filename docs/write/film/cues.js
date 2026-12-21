/* What the film says and when, in seconds: [from, to, text]. Used by the page (app.js) and by the film's own preview (film.js).
   Changing the words needs no new render. CALM is for the reduced-motion version.
   Never assume the visitor has been through LEADS: anyone can be sent this link.
   Participants open the messages towards the end of LEADS, not before it starts. */
export const CAPS = [[.5, 3.3, 'Somebody gave us your name,\nso we opened a file on you.'],
  [5, 6.7, 'Sorry. He gets like that when\nhe finds who he was looking for.'],
  [6.9, 8.6, 'We have one quiet job,\nand we\u2019d like you to do it.'],
  [9.5, 11.6, 'A new batch is going into LEADS,\nand they\u2019ll need to hear from you\nbefore it\u2019s over.'],
  [12.35, 13.35, 'Don\u2019t turn around.'],
  [15.3, 17.2, 'Write it now, and they\u2019ll\nopen it near the end.']];
export const PLACE = [[0, 1.15, 'People in hall: 0'], [1.15, 1.95, 'People in hall: 1'], [1.95, 3.7, 'People in hall: 0'], [4.35, 6.6, 'Match found: you'], [11.5, 12.3, 'People in hall: 1'], [12.3, 13.4, 'People in hall: 2']];
export const CALM = [[.4, 3.1, CAPS[0][2]], [3.9, 6.3, CAPS[2][2]], [7.1, 9.5, CAPS[3][2]], [10.3, 12.6, CAPS[5][2]]];
