# Room signups: what's built, and what's yours

For whoever builds the room board (the page where people pick a room). Read `AGENTS.md` first, then this.

## The short version

- The front desk at `?page=rooms` is done. It decides who gets in and when.
- Once somebody is in, the page calls **`rooms_board_(ctx)`** and shows whatever HTML it returns. Right now that's a placeholder.
- **You own two files: `RoomsBoardApi.gs` and `RoomsBoard.html`.** Everything else belongs to Keene, so ask before changing it.
- Every server function you add starts with `rooms_access_()`, and every booking happens inside a lock. Both are explained below.

The brief called your file `RoomsBoard.gs`. Apps Script won't let a `.gs` and an `.html` share a name, so it's `RoomsBoardApi.gs`.

## What the front desk already does

| Who | What they see |
|---|---|
| Not signed in, no application, or not accepted | A closed door with the reason. "Not accepted" and "results aren't out" look the same on purpose |
| Before `OPEN_ALL_AT` | A code box, and a countdown to when it opens to everybody |
| Hands over a good code | The code is marked `USED` and they're in. They stay in on every later visit |
| Hands over a code somebody else used | A `Flags` row, and "We've had an eye on you" with their new time: `OPEN_ALL_AT` + `CHEAT_DELAY`. Another code won't help |
| Hands over a code that doesn't exist | "That code isn't one of ours". Eight tries in ten minutes |
| After `OPEN_ALL_AT` | In, without a code. Flagged people get in after the delay |

If your board throws an error, the person sees "You're in, but the room board didn't load" with a retry button, and the error goes to the Activity tab as `rooms_board`.

## `rooms_board_(ctx)`

Called on the server each time somebody who's been let in opens or refreshes the page. Return a string of HTML, or an `HtmlOutput`.

| `ctx` field | What it is |
|---|---|
| `email` | Their Ateneo login, lower case |
| `applicantId` | `APP-0123`. Blank for a core team member who never applied |
| `how` | `'code'` won early access, `'open'` came once it was open to everybody, `'late'` waited out the delay |
| `at` | When they got in, as ISO text. For `'code'`, the moment they used it. For the other two, this visit |
| `rehearsal` | `true` in a dry run. Save these bookings somewhere separate |
| `preview` | `true` when the core team is only looking. Show everything, save nothing |

Your HTML goes into `<div id="board">` on `Rooms.html`:

- It has the portal's fonts, colours, `.btn`, `.card` and `runServer()`.
- `<script>` and `<style>` tags work. The script runs after the HTML is on the page, so don't wait for `DOMContentLoaded`.
- It can run a second time in the same visit, so wrap it in `(() => { ... })();`.
- Start ids and classes with `rb-` so they don't clash with the page around them.
- Put anything a person typed on the page with `textContent`, never `innerHTML`.

## Your own server functions

A public Apps Script function can be called by anybody from their browser console, even if the button is hidden. `rooms_access_()` gives you the same `ctx`, or `null` if that person isn't in.

```js
function roomsboard_claim(slotId) {
  const who = rooms_access_();
  if (!who) throw new Error('Room signups aren\'t open to you yet.');
  if (who.preview) return { ok: false };
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, busy: true };   // let the page try again by itself
  try {
    SpreadsheetApp.flush();      // first: without this you can read a copy from before you had the lock
    // read the slot again, check it's still free, check they don't have one already, write it
    SpreadsheetApp.flush();      // last: on the Sheet before the lock opens
    return { ok: true };
  } finally { lock.releaseLock(); }
}
```

Take the identity from `who`, never from something the page sends.

**The first flush matters.** Leaving it out of the front desk let 35 people in on 20 codes when 100 arrived at once in a test. On your side that would be two people in one bed.

## Showing their room on the home page

Write one function, `roomsboard_mine_(applicantId)`, in `RoomsBoardApi.gs`. Once somebody has a room, the first thing Home shows them is "You're in Room 204, bed B." with a **See my room** button.

```js
/** Home asks this each time an accepted person opens the hub. */
function roomsboard_mine_(applicantId) {
  // look them up in your bookings tab (cache it for a few seconds)
  return { room: 'Room 204', bed: 'bed B' };   // or null if they don't have one yet
}
```

- Home already calls it, and does without it until it exists. It only asks once the game has started or the desk is open.
- `room` is the full name as it should read. `bed` can be blank. Both are cut at 40 characters.
- Keep the underscore at the end, so nobody can call it from their browser with somebody else's ID.
- Leave rehearsal bookings out.
- If it throws, Home carries on without the room and logs a warning in the Activity tab.

## Staying fast

Google runs about 30 requests at a time for the account that owns the portal, and **the bingo game uses the same account, so it shares that limit**. When the desk opens to everybody, one or two hundred people arrive in the same few seconds.

- Read the slots once and keep them in `CacheService` for a few seconds. Don't read the Sheet for every visitor.
- Do as little as possible inside the lock: read the slot, write the slot. Work out names and layouts before or after it.
- The lock is the portal's own, so other pages wait while you hold it.
- If the page checks for changes, do it every 10 seconds or more, at slightly random times, and stop while the tab is hidden.
- `CacheService` holds 100 KB per key.

## The "LEADS room call" Sheet

Portal Script Property `ROOM_CALL_SHEET_ID`. Never write the ID in code, because this repo is public. **Don't rename a tab or a header.** Both the game and the desk find columns by name.

| Tab | Headers |
|---|---|
| `Players` | Token, Email, ApplicantID, AddReqPoints, Referrals, Rank, Cards, JoinedAt, InviteSentAt |
| `Cards` | Token, CardNo, Numbers |
| `Claims` | Token, CardNo, Line, At, Valid |
| `Codes` | Code, EarnedBy, EarnedAt, RedeemedBy, RedeemedAt, Status (`UNUSED` or `USED`) |
| `Flags` | Email, Code, At |
| `Settings` | Setting, Value, What it does |

Somebody who stayed for three keys has three rows in `Codes` with the same `EarnedBy`, and two of those codes are meant for friends. So go by who **used** a code (`RedeemedBy`), never by who earned it. `Claims` also has rows whose Line starts with `SIGN`: that's a player choosing to stay for three, not a win.

Each of the first five also has a `(rehearsal)` twin. Treat them all as read-only, and keep bookings in a tab of your own, with a rehearsal twin.

Settings you can use: `GAME_START`, `OPEN_ALL_AT`, `CHEAT_DELAY`, `ELIGIBLE_STATUSES`, `REHEARSAL`, `REHEARSAL_OPEN_ALL_AT`. Leave the rest to the game (`CALL_INTERVAL`, `WINNER_COUNT`, `MAX_CALLS`, `PATTERN`, `PAUSED`, `REHEARSAL_START`). `rooms_data_('L').openAt` gives you `OPEN_ALL_AT` in milliseconds from the cache (`'R'` for the rehearsal).

`Token` is a person's private game link and `Code` is a key, so neither should ever reach a page. Don't show anybody another person's email, score or code. Decide with the core team whether roommates' names may show.

To let somebody off who was flagged by mistake, delete their row in `Flags`. It takes about three minutes to show.

## Trying it out

- **On your computer:** `node room-call-api/test/mock.js serve`, then open
  `http://127.0.0.1:8933/portal?page=rooms&as=player4@student.example.edu`. It runs the real portal code with made-up people and saves nothing. `as=core1@student.example.edu` is the core team. `/dev/key` hands you a fresh code to type, and `/dev/set?OPEN_ALL_AT=2027-01-01%2020:00` changes a setting.
- **Tests:** `node room-call-api/test/gate.js`. Add yours there. The last check sends 100 people at once, so copy it for 100 people going after the same bed.
- **On the real portal:** open `?page=rooms` on the editor's test deployment as core team and press "Look at the board anyway".

## The dry run

1. In the room call Sheet, set `REHEARSAL` to `ON`, then Room Call › Make tokens, then Deal cards.
2. The core team plays from their own links. Somebody wins a code.
3. The winner uses it at `?page=rooms`. A second person tries the same code and gets the tape.
4. **Your part goes here.** The winner books a room. Two people try for the last bed at the same moment. When the rehearsal opens to all, everybody else books, and two minutes later the flagged person does too.
5. Room Call › Reset rehearsal, set `REHEARSAL` to `OFF`, and clear your own rehearsal tab.

Applicants only see changes once Keene publishes. Never publish it yourself.

## The story your page belongs to
Read "The story" in `CONTEXT.md`. In short: the person walked to a building with LEADS on the roof (it looks like an old hotel, but never call it one in anything people see: say "the building"). I.R.I.S., the television with an eye on the front desk, gave them a number and asked for help with the hotel's network, which was down with every lock on it. In Room Call they reconnected it room by room over the phone. I.R.I.S. is now at the desk with the book open. Your board is that book: the hotel's rooms. I.R.I.S. is the one talking ("I've put you in Room 204"), in short whole sentences, and anything about beds, times or errors stays plain. The page already has the television above your board, so don't draw another one.
