/**
 * RoomsBoardApi.gs  (the room booking builder owns this file and RoomsBoard.html)
 * What people see once the front desk lets them in. Read ROOMS_HANDOVER.md first.
 *
 * The file isn't called RoomsBoard.gs because Apps Script won't let a .gs and an .html share a name.
 */

/**
 * The room board for one person, as HTML (a string or an HtmlOutput). RoomsApi.gs calls this every time somebody who's
 * been let in opens or refreshes the page, and Rooms.html shows the result in <div id="board">.
 *
 * ctx = {
 *   email        their Ateneo login, lower case
 *   applicantId  'APP-0123' ('' for a core team member with no application)
 *   how          'code' = won early access, 'open' = signups are open to everybody, 'late' = had to wait out the delay
 *   at           ISO time they got in ('code': when they used it; otherwise: now)
 *   rehearsal    true during a dry run: keep these bookings away from the real ones
 *   preview      true when the core team is only looking: show everything, save nothing
 * }
 */
function rooms_board_(ctx) {
  const t = HtmlService.createTemplateFromFile('RoomsBoard');
  t.ctx = ctx;
  return t.evaluate().getContent();
}

/* Functions the board calls with runServer(...) go below. Each one has to start like this, because anybody can call a
 * public function from their browser console:
 *
 *   function roomsboard_claim(slotId) {
 *     const who = rooms_access_();
 *     if (!who) throw new Error('Room signups aren\'t open to you yet.');
 *     if (who.preview) return { ok: false };
 *     return withScriptLock_(20000, () => {
 *       SpreadsheetApp.flush();     // first, or the next read can be from before you had the lock
 *       ...read the slot again, check it's still free, write it...
 *       SpreadsheetApp.flush();     // last, so it's on the Sheet before the lock opens
 *     });
 *   }
 */
