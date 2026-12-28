# LEADS Applicant Portal: Team Context File

> **Humans:** paste this whole file into your AI chat first, then your two files, then a prompt from §13. Read §1 yourself before you start.
>
> **AI:** you are helping a beginner on a student team build **one part** of a small Google Apps Script web app. Everything you need is here. Follow §3 strictly. When this file and your general knowledge disagree, this file wins.

**Contents:** 1 Setup · 2 The project · 3 Rules for the AI · 4 Shared helpers · 5 Gotchas · 6 Starter code · 7 Look, I.R.I.S., accessibility · 8 Responsiveness · 9 Specs (Apply, Referrals, Home) · 10 Edge-case checklist · 11 Testing · 12 Troubleshooting · 13 Prompts

---

## 1. Setup (humans, read this)

**Where you work.** The Google **Sheet** is the database (one row per applicant in `Applicants`). **Apps Script** is the code attached to it (Sheet → **Extensions → Apps Script**). It runs as a **web app** at a link ending in `/exec` (live) or `/dev` (your test version). No GitHub, nothing to install: edit in the browser, **Save** (Ctrl/Cmd+S), reload `/dev`.

**Access.** Ask Keene (the integrator) to share the Sheet with you as **Editor**; that includes the Apps Script project. Use your **Ateneo account**. Several Google accounts signed in at once confuses the web app ("unable to open the file", or the wrong email shows): click **Sign out** in the portal's top bar (signs you out of Google, then back to sign in), or use a separate Chrome profile / incognito with only your Ateneo account.

**Who owns what**

| Part | Where people see it | Files | Owner |
|---|---|---|---|
| **Application form** | `.../exec?page=apply` | `Apply.html`, `ApplyApi.gs` | **Member A** |
| **Threat assessment game** (step 2 of applying) | `.../exec?page=game` | `Game.html`, `GameApi.gs` | **Nathan** |
| **Home (the hub)** | `.../exec` | `Home.html`, `HomeApi.gs` | **Member B**, shared with Keene |
| Steps after acceptance: proof of payment (upload to Drive), requirements (Google Forms listed in the Requirements tab; a row whose Link is `onsite` is a paper requirement dropped off in person, e.g. PNF and DNU, and shows an "I dropped this off onsite" box instead of a form button), 1st GA, room booking | `.../exec?page=pay` · `reqs` · `ga` · `room` | `Steps.html`, `StepsApi.gs` | payment view: **Member B**, rest: Keene |
| **Pre-LEADS registration** | `.../exec?page=preleads` (or `pre-leads`) | `PreLeads.html`, `PreLeadsServer.gs` (never name it `PreLeadsApi`) | **Selina**, shared with Keene |
| **The front desk** (room signups: early with a Room Call code, then open to everybody) | `.../exec?page=rooms` | `Rooms.html`, `RoomsApi.gs` | Keene |
| **The room board** (what opens behind the front desk) | inside `?page=rooms` | `RoomsBoard.html`, `RoomsBoardApi.gs`. Contract: `ROOMS_HANDOVER.md` | **the room booking builder** |
| **Room Call** (the bingo game that wins a code) | `docs/room-call/` on GitHub Pages | `docs/room-call/`, `room-call-api/` (its own Apps Script project) | Keene |
| Core team side | **the Sheet itself**, with a **LEADS** menu | `AdminMenu.gs` | Keene (done) |

Member B: you edit `Home.html` + `HomeApi.gs` and the payment view of `Steps.html` + `StepsApi.gs` directly (all shared with Keene; pull before you start). Read §9.2 first. Everything else is **shared: don't edit it** (`Code.gs`, `Utils.gs`, `Brand.gs`, `Referrals.gs`, `Setup.gs`, `AdminMenu.gs`, `Styles.html`, `PageTop.html`, `Loader.html`, `Mascot.html`). Need a change there? Message Keene with *what*, *why*, and the exact function signature you want. Don't edit it even if your AI suggests it.

**Making your files.** Editor → **+** next to Files → **Script** → name it **without** `.gs` (e.g. `ApplyApi`) → delete the empty `myFunction` → paste → Save. `Apply.html` / `Home.html` / `HomeApi.gs` already exist; open and replace their contents. A `.gs` and an `.html` **can't share a name**, hence `Apply.html` + `ApplyApi.gs`.

**Testing.**
- **Deploy → Test deployments** → copy the Web app URL (ends `/dev`). Member A: add `?page=apply`. Member B: the plain link (Home). After each change: Save, reload. No redeploy needed for `/dev` (editors only; applicants use `/exec`, which Keene deploys).
- Run server code by hand: pick a function in the toolbar → **Run**. First time: **Review permissions → your account → Advanced → Go to LEADS Applicant Portal (unsafe) → Allow** (normal for internal scripts). Output in the **Execution log**. For functions with arguments, write a throwaway `function test_x() { console.log(apply_submit({ FullName: 'Test' })); }`, run it, **delete it**.
- Errors: browser → right-click → Inspect → **Console**. Server → editor's **Executions** (☰ icon): every call with its error and `console.log` output.

**Golden rules.** (1) Only edit your two files: in Apps Script, whoever saves last wins. (2) Before pasting AI code, back up your current file in a note; there's no undo after closing the tab. (3) Never test on real applicant data (§11). (4) No `console.log` of personal data in final code. (5) Never rename Sheet column headers.

**What to paste into your AI:** this file → your current two files → (optional) `Utils.gs` if it needs to see a helper → a prompt from §13.

---

## 2. The project

### 2.1 What LEADS is

**LEADS** is an off-site **leadership camp** by **MEA** (Management Engineering Association, Ateneo) for its members, **MEAns**. The portal takes someone from application to "you're in":

1. **Apply** (Member A): one application per person.
**Since Nov 9 2026 the core team's "[LEADS 2627] Participant Application Tracker" (Settings › `TrackerSheet`, `Tracker.gs`) decides Status, Payment and Requirements:** the ID Numbers typed in its `[02.1] Accepted` list = ACCEPTED, `[02.2]` first list = REJECTED, second = WAITLISTED; `[05] Payment Tracker` › Verification Status (No Payment / For Verification / Payment Verified) = Payment; `[04] PNF & DNU Tracker` (both Verified = APPROVED). A proof upload writes the Drive link + "For Verification" (+ Rate) into `[05]`; the "I dropped this off onsite" tick writes `[04]`'s PNF / DNU box. People are matched by ID Number; tracker columns are found by header text. Pages see a change within a minute; `tracker_syncTrigger` (every 5 min, installed by `setup_trackerTrigger`) or LEADS › Sync from the tracker now copies it into the Applicants columns. While it's on, the review panel / menu / hand edits refuse accept / waitlist / reject, Payment and Requirements. `TrackerSheet` = `off` brings the old flow back. The tracker's `[00]` tab imports Applicants **by header name**, so deleting or moving Applicants columns doesn't shift its other tabs (a deleted name just becomes a blank column there).

2. **Review:** the core team accept / waitlist / reject in the **tracker** (above; before Nov 9 2026: in the Sheet's review panel). Applicants only see the decision once Settings › `ResultsReleased` is ticked (`getApplicantForPortal_` masks ACCEPTED / WAITLISTED / REJECTED / CONFIRMED as UNDER REVIEW; every applicant-facing lookup goes through it).
3. **Payment (first):** proof of payment through the **payment Google Form**, after acceptance or any time after applying (a setting); the core team mark Payment.
4. **Requirements (after payment):** once Payment is **VERIFIED**, accepted applicants send PDFs + camp info through the **requirements Google Form**; the core team check and mark Requirements.
5. **Confirmed:** ACCEPTED + Requirements APPROVED + Payment VERIFIED → automatically **CONFIRMED**.
6. **Home:** where each person sees where they are and what's next; each step after acceptance has its own page (Steps.html). Member B works on Home and the payment page.

**Title: Eyes on LEADS** (Oct 2026; was "LEADS: Oversight"), set in JetBrains Mono, all caps (`--title`, the brand book's title font). **Theme: oversight.** "Oversight" means (1) watchful supervision and (2) an inadvertent error. The fears are being watched, feeling boxed in, and failing; the third reading is oversight as leadership. Brand-book concept: **"I Can See You / Do You See Yourself?"**: it starts unsettling and ends introspective; the applicant feels watched, then realizes the observer is a mirror (tone and voice in §7.5). Tagline "Someone is already watching. Apply anyway." The mood is **1984-style surveillance and analog horror, eerie, with scripted jump scares allowed, but never gory**: CCTV, case files, REC timestamps, watching eyes, warning tape, photocopy grain, CRT scanlines. No blood, skulls, ghosts or horror fonts. The mascot is **I.R.I.S.** (Inspection, Reconnaissance & Identification System: the portal's Big Brother), a pocket CRT television whose screen shows a real-looking eye that follows you; its power light, on-screen word and antennas change with its emotion (§7.2). Home has a CCTV wall of four custom SVG feeds (CAM 01 Lobby with a figure in the doorway, CAM 02 Hallway with flickering lights and a figure that steps closer, CAM 03 You with red tracking brackets on the pointer, CAM 04 Archive with colour bars and NO SIGNAL); it is Home-only, so don't copy it. Copy can be ominous in headings and labels; instructions and errors stay **clear first, creepy second**.

**Users:** Ateneo students, mostly **on phones**, signed in with `@student.ateneo.edu`. Timezone **Asia/Manila**. Currency **₱**.

### 2.2 How it's built

- Apps Script (V8) web app, deployed **Execute as: Me** (MEA's Ateneo account) and **Access: Anyone within Ateneo**. All server code runs with the owner's permissions, and **any visitor can call any public function**, so each one checks who's calling (§3.2).
- **One** `doGet` (Code.gs): no `?page=` → Home, `?page=apply` → Apply, `?page=game` → Game, `?page=pay | reqs | ga | room` → Steps, anything else → Home. Pages are HTML templates (`<?= ?>` scriptlets).
- Pages talk to the server only through `google.script.run` (async). The Sheet is the database. The only file the portal handles is the **proof of payment**: `steps_uploadProof` saves it to the Drive folder in Settings › `PaymentFolder` and links it in `PaymentProof`. Requirement files go through the Google Forms.
- Plain HTML/CSS/JS and Apps Script. **No React, Vue, Tailwind, jQuery, npm, CDNs.**

| File | What it does |
|---|---|
| `Code.gs` | `doGet` routing; `include(name)`, `includeTemplate_(name, vars)`, `includeOptional_(name, vars)`. Passes `BRAND`, `baseUrl`, `notice`, `page` into every template. |
| `Utils.gs` | All shared logic: settings (`SETTINGS_SCHEMA`), lookups, validation, status rules, Form links, `progress_()`, shared helpers (§4). |
| `Activity.gs` | The Activity tab (`activity_`, `traced_`), rate limits (`bump_`), the daily clean-up, `log_client`. |
| `ReportApi.gs` | "Report an issue" emails (`report_issue`, `report_authorize`). |
| `Brand.gs` | `BRAND`: all copy, colors, fonts, I.R.I.S.'s lines/faces/colors. `brand_css_()`, `brand_json_()`. |
| `AdminMenu.gs` | The LEADS menu, the review panel's server side (`review_*`, sidebar in `ReviewPanel.html`), and the check that logs/undoes hand edits to the three track columns. |
| `Setup.gs` | `setup_applyValidation()`: Sheet validation rules (owner runs it). |
| `PaymentMail.gs` + `PaymentMailTemplate.html` | The two payment emails (the core team's eol2627 design, rebuilt for phones and dark mode; the template can't be called `PaymentMail.html`: Apps Script refuses a .gs and an .html with the same name). **received** right after a proof upload ("not the confirmation yet; another email follows"); **verified** once Payment is VERIFIED (FILE 03: PNF + D&U, MEA Room drop-off, confirm on the portal), sent once per person by the 5-minute tracker trigger, only to ACCEPTED / CONFIRMED and only after `ResultsReleased`, stamped in Applicants › `PaymentVerifiedMail` before sending ("NOT SENT …" = failed; clear it to retry). `payMail_test()` sends both to you. |
| `Tracker.gs` | The Participant Application Tracker link (§2.1): reads it (`trackerRead_`, cached a minute), lays it over the applicant's row (`trackerApply_`, in `getApplicantForPortal_`), writes proof uploads / onsite ticks back, and syncs it into Applicants (`tracker_sync_`). Admins (Admins tab) can open every page whatever the switches say: `progressFor_` / `isOpenFor_` in Utils.gs. |
| `HomeApi.gs` + `Home.html` | **Member B, shared with Keene.** The hub: status card, next step, one card per step, referral card, FAQ/testimonials for non-applicants. |
| `StepsApi.gs` + `Steps.html` | **Member B works on the payment view (`?page=pay`), shared with Keene.** The steps after acceptance, one page with four views: `?page=pay` (02 proof of payment: details, QR codes, upload), `reqs` (03 requirements: the forms from the Requirements tab, with an inline preview), `ga` (04 1st GA: calendar button), `room` (05 room booking: placeholder). Copy in `BRAND.steps`. |
| `Styles.html` · `PageTop.html` · `Loader.html` · `Mascot.html` | Shared CSS · top bar (logo, "← Back to the hub", **Sign out**) · full-screen loading scenes between pages (§9) · **I.R.I.S.** in the bottom-right corner (§7.2). |
| `NightArt.html` | The people and the eyes on the accepted people's home page: one small picture (57 KB, WebP as text) and where each piece is in it. Data only, made by a script, so never edit it by hand; the drawing is `NightWorld` in `Home.html` (§9). Owner: Keene. |
| `Apply.html` + `ApplyApi.gs` | **Member A.** Placeholder now; you create `ApplyApi.gs`. |

### 2.3 The Sheet

Navy headers: **never rename** them. The code finds every Applicants column by its **header name** (`cols_()` / `col_(name)` in Utils.gs), so moving a column or deleting one the portal doesn't use is safe. Yellow cells: the core team edits.

**`Applicants`** (`COLS` in Utils.gs lists the columns the portal needs; a missing one is added at the end automatically):

| Column | Format | Set by / notes |
|---|---|---|
| `ApplicantID` | `APP-2317` style, unique. Starts at Settings › `ApplicantIdStart` (default 2300) and jumps by a random 1–9, so IDs don't reveal how many applied or who was first. Never renumber existing IDs. | Apply via `nextApplicantId_()`. Never typed by users; applicants enter it in the Forms (pre-filled). |
| `Timestamp` | Date | Apply |
| `Email` | lowercase, allowed domain, unique | Apply, **from the login**, never a form field. How we identify people. |
| `FullName` | 2–80 letters, spaces, `. ' -`, accents/ñ | Apply |
| `Nickname` | 1–30 letters | Apply. Used for "Hi ___". |
| `IDNumber` | exactly 6 digits within 200000–280000, **text**, unique | Apply (check uniqueness yourself, §9.1). Out-of-range IDs just get "Invalid ID number." (never reveal the range to applicants) |
| `Course` | free text, ≤60 chars | Apply. Autofilled from MemData's course column when the member is found. (`MEAInvolvement` was removed Oct 2026.) |
| `YearLevel` | integer 1–5 | Apply |
| `Mobile` | `09` + 9 digits, **text** (leading zero!) | Apply. `+63 917…`, `0917-…`, `917…` are cleaned to `09…` by `normalizeMobile_()` (server) / `normalizePhone()` (page) |
| `Status` / `Requirements` / `Payment` | §2.4 | Apply creates `SUBMITTED`/`NONE`/`NONE`; then core team only |
| `LastUpdated` | Date | automatic. (`ReviewedBy` and `Notes` were deleted Nov 9 2026: the tracker is the record.) |
| `Block` | letters/numbers, ≤30 | Apply. **Required for first years** (ID starts with `26` or YearLevel 1), optional otherwise |
| `MBTI` | one of the 16 types (`INTJ`…) or blank | Apply. Autofilled from MemData (header "MBTI", else column AB); `INTJ-A` → `INTJ` |
| `PastOrgs` | ≤500 chars, multiline, optional | Apply |
| `OffsiteAvailability` | `Yes` / `No` | Apply. (`FirstOvernight` and `FirstImpression` left the form Oct 23 2026; their columns were deleted Nov 9 2026.) `OffsiteAvailability` is one checkbox since Oct 23 2026 (RecSec): ticking it = `Yes`, and it's required, so new rows are always `Yes` (older rows may say `No`). Shows Settings › `EventDates` |
| `DataConsent` | `Y` (must be Y to submit) | Apply (RA 10173) |
| `WhyParticipant` / `TakesLeadership` / `FearLeadership` | 50–1000 chars each, multiline, required | Apply (the 3 essays). `Rumors` was dropped Oct 2026; its old column can stay in the Sheet. |
| `GameAnswers` | JSON text (≤5000 chars) | Game page: the choices made in the 3 CCTV rooms |
| `PaymentProof` | Drive link | Steps page upload (`steps_uploadProof`). A new upload replaces the link; old files stay in the folder. |
| `ReferralCode` | e.g. `BEA` | Made on submit (`makeReferralCode_`): the nickname in capitals (accents and spaces dropped, max 12 letters); if taken, `BEA2`, `BEA3`… Older `BEA-7K2Q` codes still work. Applicants from before referrals get one the first time they open the hub. |
| `ReferredBy` | a code, or blank | The code they applied with (optional field on Apply, pre-filled from `?ref=`). Checked and **locked on submit**. |
| `ReferrerID` | ApplicantID or blank | Who that code belongs to, filled in by the server. Filter/sort by it to see who invited whom. |
| `IntegrityFlags` | blank or `FLAG: …` | Apply's essay signals, summarised by `integrityFlags_` (ApplyApi.gs): an essay mostly pasted (≥40% and ≥120 characters), pasted into 3+ times, or the page left 4+ times mid-essay / 8+ times overall. A flag means read it closely, not proof; on a phone it says so (screen locks count as leaving). Shown in the review panel and the daily report. |
| `IntegrityLog` | JSON | The raw counts behind it (per essay: pastes, characters pasted / typed, biggest paste; page left: count, minutes, mid-essay). Counts only: never what was pasted or which tabs. |
| `RevealSeen` | date or blank | When they first watched the results reveal (set by `home_revealSeen`). Clear it to make the reveal play again for that person. |
| `OnsiteSubmitted` | `PNF; DNU` or blank | Paper requirements the applicant **says** they dropped off onsite (ticked on the Requirements page, `steps_markOnsite`). Names = the Requirements tab titles, so renaming a title un-ticks it for everyone. The core team still checks the paper and sets `Requirements` themselves. |
| `MessageToApplicant` | plain text or blank | Core team: a note shown on the applicant's hub and step pages ("Note from the core team"), e.g. what to fix. Set from the review panel or typed in the cell (logged either way). Shows at once for SUBMITTED / UNDER REVIEW files; for a decision that's still hidden (before `ResultsReleased`) the note is held back too, so it can't give the decision away. |

`WhyLEADS`, `FearEssay`, `MEAInvolvement` and `Rumors` were retired and deleted from the Sheet (Oct 2026). `ensureApplicantHeaders_()` adds any missing `COLS` header at the end.

Camp info (emergency contact, dietary, medical, shirt size) and requirement files live in the **Form responses**, not here.

**`Settings`** (Key | Value | What it does; any may be **blank**, so hide the line or show "TBA" / "check back here"):
- Event: `EventName`, `EventDates`, `EventVenue`, `ApplicationsOpen` (TRUE/FALSE), `Deadline`, `AllowedEmailDomains` (comma list), `ContactEmail`.
- 02 Payment: `PaymentOpen` (TRUE/FALSE switch), `PaymentDetails` (amount + how to pay, line breaks kept), `PaymentQRCodes` (one per line: `Label | link`; a Drive file link is read by the script as the owner, so it needn't be shared), `PaymentDeadline`, `PaymentFolder` (made on the first upload).
- 03 Requirements: `RequirementsOpen` (switch), `RequirementsNote`, `RequirementsDeadline`. The forms are rows in the **`Requirements`** tab: `Form | Link | What to do | Due`.
- 04 1st GA: `GACalendarLink` (the step stays locked until it's filled in), `GADetails`.
- 05 Room booking: the front desk (`?page=rooms`) goes by the room call Sheet's Settings (`GAME_START`, `OPEN_ALL_AT`), not by these. `RoomBookingOpen` and `RoomBookingNote` are left over from the old placeholder page; `RoomBookingOpen` only colours step 05 while there's no Room Call card.
- Dates may come back as a `Date` **or** text: always `parseDate_()`. Deadlines are **display-only**.
- Requirement form links can be pre-filled links with `APP-0000` as the Applicant ID: `formLink_(link, id)` swaps in the real ID.

**Other tabs.** The Sheet has `Applicants`, `Settings`, `Requirements`, `Admins`, `MemData` (member list for Apply autofill), plus **`Activity`** (the portal's debug/tracking log, see §4 `activity_`; status/track changes are its **CHANGE** rows, which are never skipped or trimmed. This replaced the old `Log` tab). A hidden **`Drafts`** tab (`Email | SavedAt | Data`) holds each applicant's unsent Apply draft, so it follows their account across browsers; `apply_saveDraft` writes only the signed-in person's row; rows are **never deleted or moved** (a cleared draft is a blank Data cell), so saving needs no script lock except the one-time append of a new row. Submitting/discarding clears the cell. Don't add code that deletes Drafts rows. The daily clean-up (`maintenance_daily`, Activity.gs) blanks drafts untouched for 30 days and the email of any row whose draft was already cleared (RA 10173). This portal is for participants only, not core-team applications. There is no `Lists` tab any more: the track dropdowns come from `STATUSES` / `REQUIREMENT_STATES` / `PAYMENT_STATES` in Utils.gs (`setup_applyValidation`). Tab names live in `SHEET` (Utils.gs); never type a tab name as a string. `Admins`: `Email | Name | Role` (LEADS menu, can edit tracks, see "Open the Sheet" on Home).

### 2.4 The three tracks

| Track | Values | Who changes it |
|---|---|---|
| **Status** | `SUBMITTED` → `UNDER REVIEW` → `ACCEPTED` / `WAITLISTED` / `REJECTED` → `CONFIRMED`; `WITHDRAWN` | Apply creates SUBMITTED; the core team (menu or by hand, both checked); system auto-sets CONFIRMED |
| **Payment** | `NONE` → `SUBMITTED` → `VERIFIED`; `REJECTED` = upload again | the upload sets SUBMITTED; the core team verifies/rejects |
| **Requirements** | `NONE` → `PARTIAL` → `SUBMITTED` → `APPROVED`; `RETURNED` = fix and resend | the core team |

**Your code never changes these** (the proof upload's SUBMITTED goes through `setTrack_`). Status moves (Oct 23 2026): any status can go to any other, so a misclick is fixed by picking the right one. Only CONFIRMED is checked (Requirements APPROVED **and** Payment VERIFIED). Applicants see decisions only after Settings › `ResultsReleased`.

**Unlock rules live only in `progress_(applicantData)`. Never re-implement them.**
Every step after the decision needs Status **ACCEPTED/CONFIRMED** and opens **in order**, each only once the core team switches it on:
1. **Apply** (+ the Game).
2. **Proof of payment**: `PaymentOpen` = TRUE. Locks again once VERIFIED.
3. **Requirements**: `RequirementsOpen` = TRUE **and Payment VERIFIED** (pay first).
4. **1st GA**: opens as soon as `GACalendarLink` has a link.
5. **Room booking**: the front desk, `?page=rooms` (`?page=room` opens it too). A Room Call code gets you in early; from `OPEN_ALL_AT` it's open to every accepted person. Home's step 05 follows it by itself (`followDesk`).
- REJECTED/WITHDRAWN still **see** their status, but every step shows as closed.

```js
progress_(a) → {
  status: 'ACCEPTED',
  apply: { state, unlocked }, review: { state, unlocked },
  payment:      { state, unlocked, value, why },   // value = Payment column
  requirements: { state, unlocked, value, why },   // value = Requirements column
  ga:   { state, unlocked, why },  room: { state, unlocked, why },
  confirmed: { state, unlocked }
}
// state: 'open' | 'locked' | 'waiting' (on the core team) | 'action' (applicant's move) | 'done' | 'stopped' (rejected/withdrawn)
// why (when locked): 'accept' | 'closed' (switch off) | 'pay' | 'req' | 'link' (no GA link). Locked-card text: BRAND.lockedWhy.
```

---

## 3. Rules for the AI (follow strictly)

### 3.1 Scope
1. Only write the user's **own two files** (A: `Apply.html`, `ApplyApi.gs` · B: `Home.html`, `HomeApi.gs`, and the payment view of `Steps.html` / `StepsApi.gs`, all shared with Keene). Never output edits to shared files (§1). If a shared change is truly needed, add a labeled **"Ask Keene"** note with the exact function wanted; never duplicate shared code into the user's file.
2. Don't build what the portal deliberately doesn't do: **no admin pages** (the core team uses the Sheet), **no emails** (only the report form), **no code that changes Status/Requirements/Payment** except the payment upload marking Payment SUBMITTED. Uploads exist only for proof of payment (`steps_uploadProof`). A new `?page=` route needs Keene's OK and a line in Code.gs `PAGES` + this file.
3. Reuse §4 helpers; don't re-implement validation, lookups, Form links, status or unlock logic, and don't invent helpers that aren't listed. Need one? Put it in the user's `.gs` with the page prefix and a trailing `_` (e.g. `apply_isIdTaken_()`).
4. Plain HTML/CSS/vanilla JS + Apps Script. No frameworks, no CDNs, no `fetch` to other sites.

### 3.2 Security (non-negotiable)
1. **Any public server function (no trailing `_`) can be called by any visitor with any arguments.** Public = only what the page calls, prefixed by page (`apply_`, `home_`, `game_`, `steps_`). Everything else ends in `_`.
2. Identify the user with `requireApplicant_()` / `currentEmail_()`. **Never** accept an email, ApplicantID or row number from the page to decide whose data to read or change.
3. **Validate on the server** even if the page did (`validateApplication_`); whitelist fields, ignore unknown keys. Every Sheet write goes through `safeCell_()` (blocks `=IMPORTXML(...)` etc.; `updateApplicant_()` already does).
4. **Return only what the page needs.** Never `Notes`, `ReviewedBy`, other applicants, the Admins list, or a Form link `progress_()` says is locked. Sensitive data never in template scriptlets; load it with `google.script.run` from a guarded function.
5. In the browser, insert user text with **`textContent`**; if you must build HTML, escape with `esc()` (§6.2). No personal data in `console.log`. Respect **RA 10173**: applicants see only their own data.

### 3.3 Data integrity
1. Every write happens inside a script lock, and you **re-read inside it** before deciding anything:
   ```js
   const lock = LockService.getScriptLock();
   lock.waitLock(20000);
   try { /* re-read, check, write */ } finally { lock.releaseLock(); }
   ```
2. `updateApplicant_()` and `nextApplicantId_()` expect you to hold the lock.
3. Read the Sheet in bulk (`getValues()` once), never cell by cell.

### 3.4 Must-haves on every page (1:1 with the hub)

Shared pieces are **included, never copied or redrawn**, so when Keene changes I.R.I.S., the loader or the top bar, every page updates. Confirm each item in your answer.

**A full page (Apply)**, all shown in the §6.2 skeleton:
1. `<head>`: `<base target="_top">`, `<?!= include_('Styles') ?>`, `<?!= brand_css_() ?>`. No other fonts; colors only from CSS variables.
2. `<body data-loader-wait>`; first line `<?!= include_('Loader') ?>`; second line `<?!= includeOptional_('Mascot', { BRAND: BRAND, page: page }) ?>` (**I.R.I.S.**; pass `page` as-is so I.R.I.S. says this page's hello line).
3. Inside `.wrap`, first: `<?!= includeTemplate_('PageTop', { BRAND: BRAND, baseUrl: baseUrl }) ?>` (logo, back to the hub, **Sign out**). At 900px and under it's one row: logo, Hub and a **Menu** button that opens the rest (`.top-menu`, wired in Styles.html, which also fires `top:menu`). Home's own top bar uses the same button.
4. `const BRAND = <?!= brand_json_() ?>;`. Never hard-code text that exists in `BRAND`.
5. The `call()` wrapper unchanged: its failure path fires `portal:error` so **I.R.I.S. reacts to server errors**. Any raw `google.script.run` failure handler must fire it too.
6. `Loader.hide()` on success **and** on error.
7. States: **loading, not signed in, wrong account, locked/not allowed yet, empty, error with retry, success.** Not signed in → **Sign in** button; wrong account → **Switch account** button (§7.3).
8. I.R.I.S. reacts to the page's big moments via the guarded `kuya()` helper (§7.2), and the same message is also on the page.
9. Buttons disable while working (no double submits). Keyboard and screen-reader friendly.
10. Nothing fixed in the bottom-right corner (I.R.I.S.'s spot). Responsive per §8 at every width; this is a hard requirement, not polish.

### 3.5 Output format (every answer)
1. **Complete files**, never snippets or "…rest unchanged…": both files, each in its own code block with the filename above.
2. **How to install:** which file, paste, save, reload `/dev?page=apply` (or plain `/dev` for Home).
3. **Edge cases handled:** map to §10 and the page's list in §9; say what's not handled and why.
4. **Must-haves:** confirm each §3.4 item.
5. **Responsive check** (§8.4): one line per width (320, 360, 390, 768, 1024, 1440) and confirm every §8 rule. If one fails, fix the code first; don't just report it.
6. **How to test** (§11): which rows to fake, what they should see.
7. Style: 2-space indent, `const`/`let`, short functions, comments explain *why*; match `Utils.gs` / `Home.html`. If the request is ambiguous, state your assumption in one line and go ahead.

---

## 4. Shared helpers (already exist; just call them)

Functions ending in `_` are server-only. Public (browser-callable) functions: `home_getContext`, `apply_getForm` / `apply_saveDraft` / `apply_discardDraft` / `apply_lookupMember`, `game_getInit` / `game_saveProgress` / `game_submitFinal` / `game_getSounds`, `steps_get` / `steps_uploadProof`, `preleads_getForm` / `preleads_submit`, `log_client`, `report_issue`, `maintenance_daily` (refuses unless run by its trigger or the owner), `doGet`, plus the core team's `menu_…` / `onOpen` / `onEdit` and the owner-only `setup_…` / `report_authorize` / `steps_authorizeDrive` (never call those from a page). Page templates use `include_()` / `includeTemplate_()` / `includeOptional_()` / `brand_css_()` / `brand_json_()` (private: scriptlets can call them, the browser can't). `brand_json_()` swaps `BRAND.report.to` for the public ContactEmail, so the report inbox never reaches a page.

| Helper | Returns / does |
|---|---|
| **Constants** | `SHEET` (tab names: `APPLICANTS, SETTINGS, ADMINS, LISTS, REQUIREMENTS, ACTIVITY, DRAFTS`), `COLS` (the Applicants columns the portal needs; find them with `col_(name)`, never by position), `TRACK_COLS` (`['Status','Requirements','Payment']`), `STATUSES`, `REQUIREMENT_STATES`, `PAYMENT_STATES`, `RULES` (Apply field rules: `{ stage, required, requiredIfFreshman, requiredMsg, pattern, list, options, min, max, idMin, idMax, rangeMsg, phone, minLen, maxLen, multiline, msg }`; the page's `fieldError()` mirrors `validateApplication_()` from the same rules, so add new fields here, not as one-off checks), `BRAND` (copy, colors, `statusCopy`, `messages`, `buttons`, `modules`, `mascot`) |
| `getSettings_()` / `getSetting_(key)` | Settings as `{ Key: value }` (cached per execution; values may be `Date`, number, boolean, `''`) / one value |
| `isTrue_(v)` · `parseDate_(v)` | `true` for `true`/`"TRUE"` · `Date` or `null` (text like `2026-10-24 23:59` read as Manila time) |
| `setting_(key)` | a Settings value with its type applied (bool / date / int / text); a blank cell gives the default in `SETTINGS_SCHEMA` (Utils.gs), which also lists every key with its help text. Use it instead of `getSetting_` for anything new |
| `ensureTab_(name, headers, opts)` / `headerIndex_(head, names)` / `writeSetting_(key, value)` / `withScriptLock_(ms, fn)` | the shared helpers: make a tab once with a styled header; find a column by any of several header names; write one Settings value; run `fn` under the script lock |
| `validateFields_(input, rules)` | the checker behind `validateApplication_` and Pre-LEADS (`preleadsRules_()`, which reuses `RULES` with its own messages) |
| `statusMoveError_` / `trackChangeError_` / `shouldConfirm_` / `shouldUnconfirm_` | the change rules shared by the LEADS menu and hand edits. A CONFIRMED camper whose Payment or Requirements moves back drops to ACCEPTED (logged) |
| `isOpen_()` · `stepOpen_(key)` · `gaLink_()` | applications open (switch **and** deadline) · a Settings step switch (`PaymentOpen`, `RequirementsOpen`, `RoomBookingOpen`) is TRUE · the 1st GA calendar link or `''` |
| `cols_()` · `col_(name)` | the Applicants header row as it is now · 0-based position of a header (throws if missing) |
| `formLink_(link, applicantId)` | a Google Form link (from the Requirements tab) with `APP-0000` swapped for the applicant's ID, or `''`. **Only after `progress_()` says that step is unlocked.** |
| `currentEmail_()` | logged-in email (lowercase) or `''` (not signed in / Google hides it) |
| `isAllowedDomain_(email)` · `isAdmin_(email)` | domain in AllowedEmailDomains · email in Admins |
| `requireAdmin_()` · `requireApplicant_()` | admin email or throws `'Admins only.'` · `{ row, data }` or throws (`'Sign in…'` / `'You have not applied yet.'`) |
| `ownerOnly_()` | throws unless run from the editor by the owner |
| `getApplicantByEmail_(email)` · `getApplicantById_(id)` | `{ row, data }` or `null`; `data` keyed by `COLS`, Dates already ISO strings |
| `toObject_(rowValues, cols?)` | row array → object (Dates → ISO) |
| `nextApplicantId_()` | next ID (random step of 1–9 from the highest, at least `ApplicantIdStart`). **Inside a lock.** |
| `updateApplicant_(row, { Field: value })` | writes through `safeCell_`, sets `LastUpdated`. **Inside a lock.** Throws on unknown column. |
| `safeCell_(v)` | prefixes `'` to text starting with `= + - @` |
| `textCell_(v)` | for Applicants cells: prefixes `'` to every non-empty string so Sheets keeps it as text (mobile numbers keep their 0, IDs/blocks/referral codes never turn into numbers or dates). Used by `apply_submit_` and `updateApplicant_`, which writes **only the given cells** (never the whole row). |
| `validateApplication_(input, 'apply')` | `{ ok, errors: { Field: msg }, clean: { Field: value } }`. Trims, strips control chars, collapses spaces (not essays), checks pattern/list/range/length; `YearLevel` → number. Does **not** check IDNumber uniqueness. |
| `formRules_()` | `{ rules: RULES, isOpen }`, sent by `apply_getForm` so the page shows the same messages as the server |
| `logChange_(id, action, from, to, by)` | writes a CHANGE row to Activity (`by` defaults to current email or `'system'`). Member A uses it once: `logChange_(id, 'status', '', 'SUBMITTED', 'system')`. |
| `traced_(event, page, fn, summarize?)` | **Wrap every public server function in it** (see `apply_submit` / `home_getContext`): logs OK + ms, `{ ok:false }` as WARN, and throws as ERROR with the stack, to the Activity tab. Pattern: `function x_get() { return traced_('x_get', 'x', x_get_, r => 'short summary'); }` with the real code in `x_get_()`. |
| `activity_(event, details, { level, page, ms })` | one row in the **Activity** tab (`When | Level | Who | Page | Event | Details | ms`); level `INFO`/`WARN`/`ERROR`. Never throws. **Never log essays, ID numbers, phone numbers or other private answers**, just IDs, statuses and field names. |
| `log_client(evt)` *(public)* | Styles.html calls it for browser errors (max 5 per page load). Don't call it yourself. |
| `setStatus_` / `setStatusLocked_` / `setTrack_` | the core team only (LEADS menu). **Not for your code.** |
| `progress_(dataOrNull)` | unlock states (§2.4). The only source of truth. |
| `home_getContext()` *(public)* | `{ email, signedIn, allowedDomain, isOpen, deadline, campStart, contact, isAdmin, event:{name,dates,venue}, applicant:{id,firstName,status,requirements,payment}\|null, progress, sheetUrl }`. Each step's page is `baseUrl + '?page=pay'` (`reqs`, `ga`, `room`). |
| `steps_get(page)` · `steps_uploadProof(file)` *(public, StepsApi.gs)* | the Steps page's data for `pay`/`reqs`/`ga`/`room` (content only once unlocked) · saves the proof of payment, links it in `PaymentProof`, sets Payment SUBMITTED |

**In templates and pages**
- Template variables: `BRAND`, `baseUrl` (the `/exec` or `/dev` URL, pinned to the school domain by `portalUrl_()`: `https://script.google.com/a/macros/student.ateneo.edu/s/<id>/exec`), `notice`, `page`. Always build links from `baseUrl`, never from `ScriptApp.getService().getUrl()`: the plain `/macros/s/...` link shows Google's "file not found" page to anyone signed in to several Google accounts.
- `includeOptional_(name, vars)`: like `includeTemplate` but returns `''` if the file is missing or throws, so an optional piece can't break the page (Home uses it for I.R.I.S.).
- **Hub events:** after `home_getContext()` returns, Home fires `document` event **`hub:context`** (`detail` = that object) and sets `window.HUB = { type: 'context', detail }`. On failure: **`hub:error`** (`detail.message`).
- **Loader:** `Loader.show('Sending…')` / `Loader.hide()`. With `data-loader-wait` on `<body>` it stays up until you call `hide()`; auto-hides after 20s as a last resort. It also shows automatically on clicks to other portal pages.
- **I.R.I.S.:** `window.Iris.say([face, text], ms?)`, `window.Iris.error()`, and the `portal:error` event (§7.2). Always guard with `if (window.Iris)`.

---

## 5. Apps Script gotchas (these break silently)

1. **Trailing `_` = invisible to the page.** `google.script.run.foo_()` fails silently.
2. **`google.script.run` is async and returns nothing**: use the `call()` wrapper (§6.2). One chain = one call. Failure handlers fire `portal:error` (I.R.I.S. reacts) **and** show your own message: I.R.I.S. is extra, not the error UI.
3. **Can cross page↔server:** strings, numbers, booleans, `null`, plain arrays/objects. **Never a `Date`** (one Date can make the whole result `null`). Row helpers already convert; **Settings values don't**: `parseDate_(x) ? parseDate_(x).toISOString() : null`. No functions, no `undefined` in arrays, no class instances.
4. **Thrown errors** reach the failure handler as `err.message`: throw friendly text (`throw new Error('Applications are closed.')`), not stack traces.
5. **Scriptlets run even inside HTML comments.** Never write a scriptlet tag in a comment.
6. `<?= x ?>` escapes (safe for text). `<?!= x ?>` prints raw: only for `include_`, `brand_css_`, `brand_json_`, the templates in §3.4. Never for user data.
7. **The page is in an iframe.** Links need `target="_top"` (the `<base>` tag does it); build them as `baseUrl + '?page=apply'`. **No `href="#x"` jumps** (reloads the portal); use a button + `el.scrollIntoView()`. Google Form links: `target="_blank" rel="noopener"`.
8. **Server has no `setTimeout`, `fetch`, `URL`, `FormData`** (use `Utilities.sleep`, `UrlFetchApp`). They're fine in the browser.
9. Calls take ~0.5–2s (6-minute cap): **load everything in one call.**
10. Uploads → always a link to the Google Form, never our code.
11. `IDNumber` and `Mobile` are text columns: pass **strings** (`'09171234567'`), never `Number(...)`.
12. Script timezone is Asia/Manila; on the client format with `{ timeZone: 'Asia/Manila' }`.
13. `currentEmail_()` can be `''` (not signed in, or non-Ateneo account): treat as not signed in.
14. `/dev` = latest saved code (editors). `/exec` = last **deployed** version; Keene redeploys.
15. **Sheet validation also checks script writes**: a bad value makes `setValues`/`appendRow` throw the rule's help text (e.g. `Exception: 11 digits starting with 09`). Validate first; `IDNumber`/`Email` must be unique.
16. `localStorage` is per-browser: unsent drafts at most (wrapped in try/catch), never the source of truth.

---

## 6. Starter code

### 6.1 Server file (`ApplyApi.gs`)

```js
/**
 * ApplyApi.gs  (server code for Apply.html; public functions start with apply_)
 * Every public function: identify the user from the login, never from arguments.
 */

/** Everything the Apply page needs to draw itself, in one call. */
function apply_getForm() {
  const email = currentEmail_();
  const found = email ? getApplicantByEmail_(email) : null;
  const deadline = parseDate_(getSetting_('Deadline'));
  const rules = formRules_();
  return {
    signedIn: !!email,
    email: email,
    allowedDomain: email ? isAllowedDomain_(email) : false,
    isOpen: rules.isOpen,
    deadline: deadline ? deadline.toISOString() : null,   // never return a Date object
    alreadyApplied: found ? { id: found.data.ApplicantID, status: found.data.Status } : null,
    rules: rules.rules,
    lists: rules.lists
  };
}

// apply_submit(form): see the steps in §9.1.
```

**Return shapes:** validation problems → **return** `{ ok: false, errors: { Field: 'message' } }`; success → `{ ok: true, ...data }`; anything else (not allowed, closed, not signed in, unexpected) → **throw** `new Error('friendly message')`.

### 6.2 Page skeleton (Apply)

```html
<!DOCTYPE html>
<html lang="en">
<head>
<base target="_top">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?!= include_('Styles') ?>
<?!= brand_css_() ?>
<style>
  /* page-only styles; reuse Styles.html classes first */
  .state{display:none}
  .state.show{display:block}
</style>
</head>
<body data-loader-wait>
<?!= include_('Loader') ?>
<?!= includeOptional_('Mascot', { BRAND: BRAND, page: page }) ?>
<div class="wrap">
  <?!= includeTemplate_('PageTop', { BRAND: BRAND, baseUrl: baseUrl }) ?>

  <section class="page-head">
    <p class="eyebrow">01 · Apply</p>
    <h1>Apply to LEADS</h1>
  </section>

  <!-- exactly one of these is visible at a time -->
  <div class="card state show" id="loading" role="status" aria-live="polite">Loading…</div>
  <div class="card state" id="error" role="alert">
    <p id="errorMsg"></p>
    <button class="btn ghost" type="button" id="retry">Try again</button>
  </div>
  <div class="state" id="content"><!-- your page --></div>
</div>

<script>
  const BRAND = <?!= brand_json_() ?>;
  const BASE = <?!= JSON.stringify(String(baseUrl)) ?>;   // safe: our own URL
  const $ = id => document.getElementById(id);

  /** google.script.run as a Promise: await call('apply_getForm'). A failure also makes I.R.I.S. react. */
  function call(fn, ...args) {
    return new Promise((resolve, reject) =>
      google.script.run.withSuccessHandler(resolve).withFailureHandler(err => {
        document.dispatchEvent(new CustomEvent('portal:error', { detail: err }));
        reject(err);
      })[fn](...args));
  }
  /** For the rare time you must build HTML from text. Prefer textContent. */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

  /** Account links (same as the hub's): Sign in / Switch account buttons (§7.3). */
  const ACCOUNT = {
    out: 'https://accounts.google.com/Logout?continue=' + encodeURIComponent('https://appengine.google.com/_ah/logout?continue=' + BASE),
    choose: 'https://accounts.google.com/AccountChooser?continue=' + encodeURIComponent(BASE)
  };
  /** I.R.I.S., the mascot (§7.2). Guarded: I.R.I.S. can be hidden or turned off. */
  const kuya = (face, text) => { try { if (window.Iris) window.Iris.say([face, text]); } catch (e) { /* never break the page */ } };

  function show(id) {
    ['loading', 'error', 'content'].forEach(x => $(x).classList.toggle('show', x === id));
    if (id !== 'loading') Loader.hide();   // first load done (data or error)
  }
  function fail(err) { $('errorMsg').textContent = (err && err.message) || String(err); show('error'); }

  async function load() {
    show('loading');
    try { render(await call('apply_getForm')); show('content'); }
    catch (err) { fail(err); }
  }
  function render(data) { /* build with textContent, never innerHTML with user data */ }

  $('retry').addEventListener('click', load);
  load();
</script>
</body>
</html>
```

### 6.3 Submitting safely (no double submits)

```js
async function onSubmit(e) {
  e.preventDefault();
  const btn = $('submitBtn');
  if (btn.disabled) return;
  btn.disabled = true; btn.textContent = 'Sending…';
  clearErrors();
  try {
    const res = await call('apply_submit', readForm());   // plain object, not the <form> element
    if (!res.ok) { showErrors(res.errors); kuya('thinking', "A few fields need a look. They're marked in red."); return; }
    showSuccess(res);
    kuya('excited', 'Sent! Your ID is ' + res.id + '.');
  } catch (err) {
    showFormError(err.message);                           // I.R.I.S. already reacted through call()
  } finally {
    btn.disabled = false; btn.textContent = 'Submit';
  }
}
```

## 7. Look, I.R.I.S., accessibility

### 7.1 Look and classes
- A surveillance case file on a dark CRT. Near-black background (`--night`), files in `--night-2`, **square corners everywhere** (`--radius` is 0), 1.5px borders, hairline grids. Palette is only black, white `--text`, grey `--muted`, warning-tape yellow `--glow` (main button, labels, countdown), CRT blue `--blue` (button shadows, glow) and alarm red `--danger` (errors, REC dot, "FEAR //" lines). `--sky` is a lighter blue only for links.
- Type: **Anton** (condensed grotesque) for uppercase headlines, **JetBrains Mono** for labels, buttons and data (uppercase, letter-spaced), **Inter** for body text. Buttons are mono uppercase with a hard blue offset shadow.
- Analog horror is already laid over every page by Styles.html: moving grain, scanlines, a rolling VHS tracking band and a dark vignette. Don't add your own. Put class `rgb` on **one** big headline per page for the red/blue tape misregistration. The "signal interrupted" cutaways and whispering tagline are Home only. **Jump scares are allowed** (owner's decision, Oct 2026; currently the Game reveal and Home cutaways), but never while someone is typing or choosing an answer (not on Apply's fields, not mid-question in the Game), never strobing (one flash at most), and always skipped in CRT-off mode and for reduced motion. Use bracket/slash labels sparingly (`FILE 01 // APPLY`, `[ CASE FILE ]`). Never gore or Halloween (§2.1).
- **CSS variables:** `--night` (bg), `--night-2` (card), `--text`, `--muted`, `--sky` (links/eyebrows), `--glow` (yellow), `--blue`, `--pink`, `--danger`, `--ok`, `--line` (borders), `--radius`; fonts `--display`, `--body`, `--mono`, `--kicker` (one short mono label like "Case file 26/27", never body text). I.R.I.S.'s emotion colors are in `BRAND.mascot.colors` on the client.
- **Classes (Styles.html):** `.wrap` (container), `.page-head` (+ `.eyebrow`, `h1`, `p`), `.card`, `.btn` (yellow) / `.btn.ghost` (outline; `aria-disabled="true"` or `disabled` greys out), `.pill` + `.ok`/`.warn`/`.wait`/`.dim`, `.field-error`, `.mono`, `.eyebrow`. `.notice`/`.notice.warn` live in Home; copy the rule if needed.
- **Retro layer (Oct 2026, end of Styles.html):** the portal is a 90s OS left in a basement. `.btn` / `.btn.ghost` are bevelled 90s buttons (VT323, `--os`) that push in on click; `.card` is a dark bevelled window with a cut corner and a misregistered blue ghost outline; `.top` is a grey taskbar; dialogs get a grey frame and a navy title bar; fields are sunken (`border:2px inset`). Opt-in pieces: `.winbar` (title bar, first child of a `.card`; set `--py/--px` if the card's padding isn't 20px/22px), `.torn` (zigzag bottom edge), `.cut` / `.glitch-corner` (broken outlines), `.scrap` (taped paper note, `--r` = tilt), `.tape-strip`, `.stamp-ink`, `.redbar` (decorative redaction bar), and `.reye` (photo-like monochrome eye; markup `<span class="reye"><span class="reye-ball"><i></i></span></span>`, pupil follows `--px/--py`). Fonts: `--os` (VT323) for OS chrome, `--type` (Special Elite) for paper. **Tilt and overlap decoration, never inputs, answer choices or submit buttons**, and never put `.torn`/`.cut` (masks/clips) on a card that holds a dropdown. Home: stacked CRT TVs with eyes + a "You are being watched" poster, tilted windows, FAQ as manila case folders (fields, redaction bars, stamp, clipped photo), testimonials as torn printouts.
- **Brand-book templates in code (Oct 2026):** **Broadcast Card** = `.bcast` (inline; `.bcast.strip` for a one-line banner) or `Broadcast.show({ top, big, sub, btn })` for a full-screen one with a button (Styles.html). Used for Home's one-time ACCEPTED / CONFIRMED announcement (once per status per browser), the "closes today" strip, Apply's closed state and the idle card. **Negative + Findings** = Home's camper transcripts (inverted silhouette, tap to develop, typed FINDING from `fear`). **Case File** = Apply's `.intake` paper sheet in a manila folder: typed header fields that fill from the form, and a photo corner that resolves with progress (`--res` 0 to 1 on `#intake`); fields on the paper are white sunken boxes. **Margin notes** = I.R.I.S.'s comments also written in red pen (`--hand`, Reenie Beanie) under the field, plus "Hesitated N seconds here." and "Rewrote this twice."; decorative (`aria-hidden`). **Live Feed** = Game's `.mstatus` bars (MISSION STATUS / CAPTURE TIME / STREAMS / SUBJECT), driven by `paintStatus()`.
- **Badge colors:** CONFIRMED/ACCEPTED/APPROVED/VERIFIED `.ok` · REJECTED/RETURNED/WITHDRAWN `.warn` · SUBMITTED/UNDER REVIEW/WAITLISTED/PARTIAL `.wait` · NONE/locked `.dim`.
- **Copy:** `BRAND.statusCopy[status]` for status sentences. Fear theme in headings and empty states; errors plain: what happened + what to do. Follow the voice in §7.5.
- **No** searchlight or watching-eye background effects on your page (Home only). I.R.I.S. already watches every page.
- **Loading:** the Loader covers first load and page changes. For a slow action you may `Loader.show('Sending your application…')` and `Loader.hide()` in `finally`; quick actions use inline button text ("Saving…"). Always hide on error too.

### 7.2 I.R.I.S., the mascot (shared, `Mascot.html`)

I.R.I.S. is a **pocket CRT television** with rabbit-ear antennas (redesigned Oct 2026; it replaced a wall-mounted camera that looked wrong when dragged around, since a TV stands on its own anywhere). Its screen shows a real-looking eye that **follows the pointer**, and the whole set leans a few degrees toward you. A power **LED** shows the face's colour (`BRAND.mascot.colors`) and an on-screen display shows a REC dot and a word: REC, NOTED, MATCH, ALERT, IDLE, SAVED, CLEARED, READING. The antennas carry the mood too (perk up when excited, droop when sad or off). **Hover it and the screen shows your own silhouette** (the mirror: the observer is you). It idles every ~7s, alternating a body move (the eye scans the room, antennas re-tune, tilt, shiver, bump, sink out of view and climb back, turn side-on) with a screen effect (glitch, static, stare, red panic, rolling picture, colour bars, channel change, one flash, mirror). Apply's power-on intro starts it `off` (dark screen) and switching it on plays a CRT warm-up line. It can be dragged anywhere (spot remembered per browser), hidden for the session ("Hide I.R.I.S."; a small 90s button brings it back), and says each page's hello line from `BRAND.mascot.hello[page]`. Its messages appear in a small 90s window titled "I.R.I.S. // TRANSMISSION". On server errors the LED goes red, it shakes and says `BRAND.mascot.error` ("SIGNAL LOST…"), then rests on the sad face (antennas drooped, screen dimmed, LED grey).

**Voice:** the brand book's (§7.5): deadpan, clinical, second person, study vocabulary ("recorded", "noted", "your file"), quiet and specific, always ending on an invitation. No exclamation marks or emoji.

**On phones and tablets (860px and under, or a phone on its side)** the line is one small strip beside the TV. If it would cover something people press or need to read, I.R.I.S. keeps it and shows a red light instead: tap to hear it. Scrolling down leans the TV and the sound button off the edge; scrolling up brings them back. `Iris.say()` does all of this, so pages don't have to.

| Face | LED + screen + antennas | Use for |
|---|---|---|
| `nervous` | red LED blinking, REC (default) | neutral, waiting, "take your time" |
| `happy` | green, NOTED, eye smiles, antennas up a little | saved, recorded, friendly hello |
| `excited` | yellow, MATCH, pupil wide, picture zooms, antennas up | big moments: application filed, accepted |
| `scared` | red fast blink, ALERT, pinpoint pupil, red veins, picture jitters, shake | errors, deadline panic |
| `sad` | grey, IDLE, lid half down, screen dims, antennas droop | rejected, withdrawn, after an error |
| `wink` | white, SAVED, eye half shut | small playful lines |
| `love` | amber (the one warm light), CLEARED, warm screen | confirmed, thank-yous |
| `thinking` | blue, READING, a bright band rolls down the screen | "check this", validation, sign-in needed |

```js
window.Iris.say(['excited', 'Sent! Your ID is APP-0042.'], 9000);   // [face, text], ms optional (default 7s)
window.Iris.error();                                                  // red + shake + BRAND.mascot.error, then sad
document.dispatchEvent(new CustomEvent('portal:error'));              // same as error(); call() already does it
```

**Rules**
1. **Always guard** (`if (window.Iris)`, or the `kuya()` helper): I.R.I.S. can be hidden, off (`BRAND.mascot.show = false`) or fail to load; the page must work without it.
2. **Never redraw, copy, restyle or move I.R.I.S.**; never style `.kuya*` classes or `#kuya*` ids. Keep the bottom-right corner free; the body already has bottom padding for it.
3. **I.R.I.S. is extra, not the UI**: everything it says must also be on the page.
4. **Big moments only.** Apply: submit success (`excited`), validation errors (`thinking`), closed (`sad`), already applied (`happy`). Home: status changes and the referral card only. Server errors are automatic.
5. Lines: one or two short sentences, first person, watchful and a little ominous but on the applicant's side ("File received. You are now on record."), plain text, no gore.
6. New face, color or shared line → it's Brand.gs: ask Keene.

### 7.3 Sign in / sign out / switch account
PageTop always has **Sign out**. "Not signed in" state → **Sign in** button (`ACCOUNT.choose`, Google's account picker). "Wrong account" → **Switch account** (`ACCOUNT.out`). Both are plain links (`<a class="btn" href="…" target="_top">`), never `window.open`. Sign out signs out of **every** Google account in that browser; say so in a `title` or small note.

### 7.4 Forms and accessibility
- **Home extras for non-applicants:** an FAQ of "classified files" (`BRAND.faq`, `{fee} {dates} {venue}` filled from Settings; `todo: true` answers only show to admins) and past-camper quotes (`BRAND.testimonials`; `sample: true` shows a SAMPLE stamp). Both hide once the person has a file (`body.applied`). Confirmed campers' countdown switches to camp start (Settings › `CampStart`, else the first date in `EventDates`).
- **Dropdowns are themed** (`CustomSelect` in Styles.html): every `<select>` on every page is replaced by a styled button + listbox on load, with the real select kept underneath for the value and validation. Use plain `<select>` in your markup; setting `el.value` from code updates the themed one too. Don't style native selects yourself.
- **Report an issue** (`ReportIssue` in Styles.html, `report_issue` in ReportApi.gs, copy in `BRAND.report`): a red "Report an issue" button is added to every page's top bar and footer automatically (any `[data-report]` element opens it too). The form asks for the category, what happened, what they were doing, steps, when, how bad and a reply email (+ optional screenshot). It attaches the page, browser, screen, in-app browser, recent page errors, their account, applicant ID/status and last Activity rows, then emails a themed case file to Settings › `IssueEmail` (or `BRAND.report.to`, which stays on the server). Max 3 reports per person per 10 minutes. The owner must run `report_authorize` once so Google allows sending email.
- **Wording: say "core team", never "the core team"**, in anything applicants see. The footer reads "Portal issues? …".
- **Autofill from MemData** (ApplyApi.gs `apply_memberFor_`): the `MemData` tab (MEA member sign-ups) fills empty Apply fields. Matched ONLY by the signed-in email (Student Email / Email Address), never by ID alone, so nobody can pull someone else's details by guessing IDs. The ID Number is question 1; changing it re-runs the lookup among rows tied to the same email and refills anything autofilled that wasn't edited. Prefilled fields get a yellow edge until edited. Assume every applicant is in MemData, but never block someone who isn't. Autofilled: ID, name, nickname, course, year level, mobile, Block and MBTI (header "MBTI", else column AB; cleaned to the 4 letters). Only the email columns are compared, never other cells.
- **Wrong-account pop-up** (`SignInHelp` in Styles.html, copy in `BRAND.signInHelp`): opens once per session on Home/Apply when the visitor isn't signed in or is on a non-Ateneo account; a "Trouble signing in?" link reopens it. It gives the school-pinned portal link (`baseUrl`) plus private-window and sign-out steps.
- **I.R.I.S. judges your answers on Apply** (`judge` in Apply.html, lines in `BRAND.mascot.judge`): it comments after a pause or when you leave a field, at most once every 7s, and calls out invalid IDs/mobiles, short or very long essays, "leadership" clichés, big deletions and long idles. Validation errors use `judge.force()`. Comments are extra; the page's own error messages stay the source of truth.
  - **Every question has a reaction.** `judge` entries come in three shapes: a list of `[face, text]` lines (random pick, `{v}` = their answer), e.g. `FullName`, `Block`, `PastOrgs`; an object keyed by answer, e.g. `YearLevel {1,4,other}`, `FirstOvernight {Yes,No}`, `OffsiteAvailability {Yes,No}`, `DataConsent {Y,N}`; and `MBTI {I,E,other}`, keyed by the type's first letter. Each field/answer is commented on once. Each of the 5 essays has its own line, said once the answer reaches 50–700 characters (otherwise the shared `essayShort` / `essayLong`).
  - **Progress check** every 40s: `slow` ("So Bea, you've put in only your name so far…"), `halfway`, `allDone`. Field names in those lines come from `LABEL` in Apply.html, so **a new question needs a `LABEL` entry and a `judge` line** in Brand.gs.
  - The ID/mobile call-outs use `fieldError()`, so I.R.I.S. never disagrees with the form (and never says the ID range out loud).
- **Page transitions** (Loader.html, Dec 22 2026) are places, not a spinner: one canvas printed with the hub's halftone, in five scenes. `tv` (a set in a dark room changing channels, and the page comes on inside it: the hub, for accepted people), `door` (the observation room's door, with somebody behind the glass, swings open onto the page: payment and requirements), `lift` (a hotel lift with somebody reflected in the doors: the front desk), `drawer` (a filing drawer: forms, slow actions, the results reveal) and `cams` (a wall of cameras looking for you: Threat assessment, and the hub for everybody else). `tv` and `cams` share the same camera pictures (`pictures`). A page picks its own with `data-scene` on `<body>` (`hub`, `lift`, `cams`, `door`; none = `drawer`); links pick by where they go (`PLACES` / `WAY`). The scene closes over the page in 0.46 s and opens in about 1 s, and taps go through while it opens. A page that takes more than 6.5 s (`TEST`) gets the brand book's blue broadcast card ("This is a test"), except over a message like "Filing your proof". The words are real text, never on the canvas. `localStorage leads-camper` (set by Home) is how the loader knows to show the TV before the server has answered; it holds nothing about the person. Reduced motion and CRT off get one still picture and a short fade.
- **Apply opens with a wake-up intro** (Apply.html, `initIrisWakeSequence`): the form is hidden behind a black stage with I.R.I.S. centred and switched off (`data-mood="off"`); clicking it (or the prompt button, which gets focus) turns it on, it docks bottom-left and the form fades in. Skipped once seen this session (`sessionStorage leads-iris-awake`), when I.R.I.S. is hidden, and for reduced motion / CRT off. On Apply, I.R.I.S. can't be dragged and types its lines out. The top-bar toggle reads **CRT on / CRT off** (`BRAND.horror.lightsOn/lightsOff`).
- **Apply looks like an official form under observation.** Number every question with `<span class="q-num">Q.04 / 09</span>` above its label. Show progress with the shared CCTV-timeline bar: `<div class="tape-progress" data-label="04 / 09"><span style="--p:44%"></span></div>` (update `--p` and `data-label` as fields get filled). I.R.I.S. reacts once when the fear essay passes 50 characters: `kuya('happy', "Noted. That one's going in your file.")`.
- **Redacted words** are **off** (`BRAND.hero.redact: []`); don't add black-bar redactions to any page. The `.redact` class stays in Styles only so it can be switched back on. The **Lights on/off** toggle (`data-lights` buttons; PageTop already has one) is shared. Respect `document.documentElement.classList.contains('calm')`: in lights-on mode, add no motion of your own.
- Every input has a visible `<label for>` above it. `autocomplete` (`name`, `nickname`, `tel`), `maxlength`, live counters on essays ("120 / 1000, need 50+"). Errors next to the field (`aria-describedby`) **and** a summary at the top; focus and scroll to the first error.
- Inputs on dark: use the `.field` CSS in §8.3 (readable dropdown options too).
- Loading text `role="status"`, errors `role="alert"`, actions are `<button>`, navigation is `<a>`. Color is never the only signal (pills have text). `prefers-reduced-motion` is already handled by Styles.

### 7.5 Tone and voice (from the LEADS brand book)

**Concept.** "I Can See You / Do You See Yourself?" Three readings of Oversight: surveillance (being watched, boxed in), error (fear of failing), leadership (agency). Method: reflection through case study; every applicant is a subject who ends up reading their own file. Through-line: *Fear gets your attention. The mirror keeps it.* Message: *You were never being hunted; you were being asked to look.*

**Personality.** Deadpan, clinical, observant, intimate. LEADS speaks in the second person, like a study that knows you a little too well, and it **always ends on an invitation, never a threat**.

**Do**
- Speak to "you" directly, in short declarative sentences ("I have your file. You're on record now. Please remain seated."). Each one is a whole sentence with contractions: a subject and a verb. **No strings of clipped readouts** ("Preference recorded. Noted.") and no made-up system jargon as filler: Keene reads both as AI (Dec 2026, the whole site was reworded for this). Don't fix a clipped line by joining it with "and" or "so" either; that loses the deadpan. Labels, stamps, buttons and one-second cards stay short.
- Don't fall into one sentence shape either: "[fact], so [instruction]" and "I've written it down" were both overused.
- I.R.I.S. picks some replies at random without reading the answer (`judge` in Brand.gs), so a line there can't assume what the person wrote.
- **Leave as supplied:** RecSec's project description, consent text, questions and FAQ; LeProg's last-day question; the Game's quiz; the REJECTED message; the brand book's own lines.
- Borrow study and case-file vocabulary: subject, file, finding, protocol, observation, debrief, intake, clearance, self-report, cohort. Real study words, not invented ones ("chronology tier").
- Save the reveal for the last line. Keep it quiet and specific (a time, a number, a detail they just did).
- Let the scare be visual and timed (jump scares are allowed, §7.1); let the words stay calm.

**Don't**
- Gore, blood, injury or body horror.
- An eye inside a triangle/pyramid (reads as the Illuminati symbol; not allowed). For "watching" icons use a CCTV camera, a plain eye, a REC dot or a monitor.
- Jokes at the expense of the unsettling mood.
- Over-explain the fear.
- End a line, screen or flow on a threat. A scary beat is followed by an invitation (e.g. "FOUND YOU." then "Now look closer.").
- Shout: no exclamation marks, no emoji. All caps only for labels, stamps and broadcast cards.

**Sample lines.** "We have been watching. Please remain seated." / "Subject 000, your file is ready." / "Who are you when you're not performing?" / "You were never being hunted. You were being asked to look."

**Where the voice bends.** Instructions, form labels, errors and anything legal (consent, RA 10173) stay **clear first, creepy second**: plain words, what happened, what to do. The voice lives in headings, empty states, I.R.I.S., the Game, cutaways and stamps.

**Visual language (same book).** Elements: eyes, CCTV, signage ("YOUR ACTIONS ARE BEING MONITORED"), subject tags and numbers, REC + timestamp + detection boxes, manila folders and intake forms, negative portraits with notes, mask and mirror. Layout templates: **Case File** (folder/intake form, photo corner, stamped fields, handwritten notes), **Live Feed** (monitor frame, REC, timestamp, status bar "MISSION STATUS: IN PROGRESS"), **System Dialog** (retro OS windows), **Broadcast Card** (solid blue field, bold centered caps, simple icon), **Negative + Findings** (inverted portrait with a typed note). Photo phases: **Surveillance** (high, wide, cold, grain, dither, timestamp), **Reveal** (eye-level, close, into a mirror, cleaner, a warm note allowed), **Negatives** (inverted portrait paired with a typed finding).

---

## 8. Responsiveness (strict, every page)

Most applicants are on phones, often on slow data, from a group-chat link. Every rule here must pass; check before answering.

### 8.1 Apps Script specifics
- The viewport tag is set by `Code.gs`; a `<meta name="viewport">` in your HTML does nothing (the page is in Google's iframe). Don't remove Code.gs's.
- The iframe fills the window: `vw`, `dvh` and media queries work, but never assume a fixed height. Google may show a banner at the top ("created by another user"): don't pin things to `top:0`.

### 8.2 Widths, breakpoints, rules

**Test at** 320 (small Android, split screen) · **360** (main target) · 390–430 (iPhones) · 768 (tablet) · 1024 (laptop) · 1440+ (desktop; content must not stretch), plus **landscape phone** (740×360), **200% zoom** and Android **large font**.

**Breakpoints, mobile-first** (base CSS = phones; add with `min-width`, never patch desktop down): `560px` (big phones: 2 columns where useful) · `860px` (side-by-side layouts) · `1080px` (content stops growing; `.wrap` max 1080px). Only add another query if these can't solve it, and say why.

**Layout**
1. **No horizontal scroll** at any width ≥ 320: `document.documentElement.scrollWidth === innerWidth`.
2. No fixed widths on containers: `width:100%` + `max-width`, `min()`, `clamp()`, `%`, `fr`, `minmax()`. Fixed px only for small things (icons, a 44px button).
3. Content inside `.wrap` (max 1080px, 20px side padding). Paragraphs/essays `max-width:40em`.
4. Rows of cards/buttons: flex with `flex-wrap:wrap`, or grid `repeat(auto-fit, minmax(min(100%, 260px), 1fr))`.
5. Every flex/grid child holding text gets `min-width:0`. Long strings (emails, links, IDs, essays) get `overflow-wrap:anywhere`. Test with `a.very.long.name.with.dots@student.ateneo.edu`.
6. Images/SVG: `max-width:100%; height:auto`.
7. Never fix the height of text containers (`min-height`; full-screen = `100vh` fallback then `100dvh`).
8. Big headings and section padding use `clamp()`; body text ≥ 1rem, small labels ≥ 12px, line-height ≥ 1.4; `rem`/`em` sizes; never disable zoom.

**Touch and input**

9. Tap targets ≥ 44×44px with ≥ 8px between them.
10. Inputs/selects/textareas `font-size:16px`+ (or iPhones zoom in).
11. Right keyboard: ID `inputmode="numeric" pattern="[0-9]*"`; mobile `type="tel" inputmode="tel"`.
12. Nothing hover-only; hover effects inside `@media (hover:hover)`.
13. After an error, `scrollIntoView({ block: 'center' })` + focus the first bad field. Never a `position:fixed` submit bar.

**Components**

14. Main buttons full-width on phones, side by side from 560px; labels never wrap to 3 lines.
15. Forms: one column on phones; two only from 860px for short related fields (Course + Year level); labels above inputs.
16. Modals (if any): full-screen on phones, scroll inside, 44px close button; centered with `max-height:90dvh; overflow:auto` on larger screens; lock background scroll.
17. **No tables**: cards and lists. Pills sit in a wrapping row.
18. **No fixed/sticky elements of your own** if avoidable. I.R.I.S. is fixed bottom-right (~68–88px): keep that corner free, never cover inputs, don't override the body's bottom padding. Anything stuck to an edge adds `padding-bottom: max(16px, env(safe-area-inset-bottom))`.
19. Performance: one server call to load, loader shown instantly, no big images or extra fonts (inline SVG only), never call the server per keystroke.

**Instant fails:** fixed px width on a container/form/card · `white-space:nowrap` on user text · `position:absolute` for page layout · `height:100vh` on growing content · `overflow:hidden` on `html`/`body` to hide sideways scroll · separate mobile and desktop copies of content · fonts < 12px or inputs < 16px · tables · mouse-only interactions.

### 8.3 Starter CSS (copy into your `<style>`)

```css
/* fields */
.field{display:flex;flex-direction:column;gap:6px;margin:0 0 16px;min-width:0}
.field label{font-weight:700}
.field input,.field select,.field textarea{
  width:100%;font:inherit;font-size:16px;            /* 16px = no iPhone zoom */
  color:var(--text);background:rgba(7,18,43,.7);
  border:1.5px solid var(--line);border-radius:12px;padding:.75em .9em;min-height:44px}
.field textarea{min-height:9em;resize:vertical}
.field :focus-visible{outline:3px solid var(--sky);outline-offset:2px}
.form-grid{display:grid;gap:0 16px;grid-template-columns:1fr}
@media (min-width:860px){.form-grid{grid-template-columns:1fr 1fr}.form-grid .full{grid-column:1/-1}}

/* card lists that reflow on their own */
.cards{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}

/* button rows */
.actions{display:flex;flex-wrap:wrap;gap:12px}
.actions .btn{width:100%;justify-content:center;min-height:44px}
@media (min-width:560px){.actions .btn{width:auto}}

/* long words never break the layout */
.wrap,.card{min-width:0;overflow-wrap:anywhere}
p{max-width:40em}

/* hover only where hover exists */
@media (hover:hover){.btn:hover{transform:translate(-2px,-2px)}}
```

### 8.4 The responsive check (AI must report it)
At 320, 360, 390, 768, 1024, 1440: (1) no sideways scroll (name the widest element and why it fits); (2) columns/stacking at each width; (3) all tap targets ≥ 44px, inputs 16px; (4) long email / 60-char name / 1000-char essay wrap; (5) modals full-screen on phones; (6) landscape 740×360: nothing hidden behind fixed elements (including I.R.I.S.); (7) 200% zoom usable.

Console snippet to find what's too wide:
```js
[...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1)
  .forEach(el => console.log(el, Math.round(el.getBoundingClientRect().width) + 'px'));
console.log('page', document.documentElement.scrollWidth, 'vs screen', innerWidth);
```

---

## 9. Specs

### 9.1 Apply (`Apply.html` + `ApplyApi.gs`), Member A

**Server**
```
apply_getForm()    → { signedIn, email, allowedDomain, isOpen, deadline (ISO|null), alreadyApplied: {id,status}|null, rules, lists, contact, eventDates, draft, member }
apply_submit(form) → { ok:false, errors } | { ok:true, id }
```
`apply_submit` **must**, in order:
1. `email = currentEmail_()`; blank → throw "Sign in with your Ateneo account first."
2. `!isAllowedDomain_(email)` → throw "Use your Ateneo account to apply."
3. `v = validateApplication_(form, 'apply')` (covers phone cleanup, ID range, Block-for-first-years, consent, Yes/No choices); `!v.ok` → return `{ ok:false, errors: v.errors }`. Build the row from `v.clean`, never raw input.
4. Take the lock. **Inside it:** `!isOpen_()` → throw "Applications just closed." · `getApplicantByEmail_(email)` → throw "You already applied." · same `IDNumber` on another row → return `{ ok:false, errors:{ IDNumber:'That ID number already has an application. Message a core team member if this is wrong.' } }` · `id = nextApplicantId_()` · build the row in **`COLS` order** (every column; `ReviewedBy`/`Notes` blank; `Timestamp`/`LastUpdated` = `new Date()`; `Email` = login; `SUBMITTED`/`NONE`/`NONE`; `IDNumber`/`Mobile` as strings; everything through `safeCell_`) · `sheet_(SHEET.APPLICANTS).appendRow(row)` · `logChange_(id, 'status', '', 'SUBMITTED', 'system')`.
5. Return `{ ok:true, id }`.

**Page must**
- **16 questions** (`FIELDS` in Apply.html, progress tape shows `NN / 16`): DataConsent (Y/N; must be Y), IDNumber, FullName, Nickname, Course (free text, autofilled from MemData), YearLevel (select 1–5), Block, Mobile, MBTI (select of 16), PastOrgs, FirstOvernight (Yes/No), OffsiteAvailability (Yes/No, shows `eventDates`), then **4 essays**: WhyParticipant, FirstImpression, TakesLeadership, FearLeadership (50–1000 chars each).
- **Applying is two steps.** Apply's button ("Proceed to Threat Assessment") does **not** submit: it checks the form, saves it as the account's draft (`apply_saveDraft`) and only if that save returns `ok` opens `?page=game`. The Game page (`Game.html` / `GameApi.gs`, 3 timed CCTV rooms of choices, then a random "monster" reveal: Sir Kerish 60%, Sir Chums 30%, Sir Aly 10%) submits at the end with `game_submitFinal(answers)` = saved draft + `GameAnswers` → `apply_submit_()`. The game sends people back to Apply if they have no draft, and to the hub if they already applied. If the final submit returns field errors, they're handed to Apply via `sessionStorage['leads-apply-errors']` and shown on the form.
- **Never put `//` inside a backtick string** in page JS (e.g. `` `CAM ${n} // ROOM` ``). Apps Script's comment stripper can treat it as a comment and cut the line, which kills the whole script with "Unexpected token". Use normal quotes and `+`. Page JS errors show up in the `Activity` tab as `client_js_error`.
- **Redirects after a server call can be blocked** (Google only allows leaving the frame right after a click), so `go(url, label, msg)` in Apply/Game tries `window.open(url, '_top')` and then shows a themed card with a real `target="_top"` link.
- **Leaving a page from script:** use `window.open(url, '_top')` (or a link with `target="_top"`). `location.href = …` inside the Apps Script frame just shows a blank page. No `alert()`; use the themed notice / I.R.I.S.
- **The reveal (owner allows jump scares, Oct 2026)** runs full screen in `#theater` (Game.html, `reveal()`): (1) "All feeds clear" while a low beating drone fades in; (2) CAM 03 REVERSED fills the screen: the subject's breathing silhouette tagged with their own Nickname (`game_getInit().nickname`), the caption types "This camera is pointed at you.", two photo-like eyes open in the silhouette and follow the pointer, then it lurches closer three times with screen tears as the drone bends up; (3) the drone cuts dead, black, a barely visible "behind you"; (4) the jump scare (face punch-in, "FOUND YOU", one flash, thud/screech/static, phone buzz); (5) "The one watching you" / "was you.", the subject as a negative tagged OBSERVER, "Who are you when you're not performing?" and an "Open your file" button (auto after 24s). Then the **debrief** (`#state-reveal`, `playDebrief()`): the observer's photo with eyes that follow you and a split-second flicker to *your* negative every few seconds, a paper case sheet that types itself (subject, observer, threat, status, the findings from `LEAN`), the observer's line in red pen and an OBSERVED stamp. Sound only exists because the last answer was a click. CRT-off / reduced motion skip to the debrief with everything shown at once. Faces are CSS stand-ins (`faceHTML()`) until real photos are added; never hot-link placeholder sites.
- **Unsettling eyes on Home** (CSS classes on `.reye`, Home.html): `bloodshot`, `dilated`, `wide` (pinpoint pupil), `twitch` (tics + double blinks), `late` (follows a beat too slowly), `noblink`, `weep` (dark tear track), `wrong` (the poster eye looks away until it snaps onto you every few seconds, `.caught`), and a rare `void-flash` (an eye goes black for a moment, from the creep engine). Only some eyes get them so the normal ones feel worse.
- **Home observation protocol** (Home.html, after the creep engine): OBSERVATION.LOG window in the hero types back what the subject does (sections reached, hovering Start 3 times without clicking, files opened, staring at the poster, idling, leaving/returning); built in the browser, never sent anywhere. Shy eyes (TV eyes shut when pointed at, then stare). Idle 45s → blue broadcast card "SUBJECT INACTIVE / We will wait.", snaps back on movement. Returning to the tab after 5s+ → "subject reacquired": the page VHS-rewinds with a timecode of the time away, a reticle locks on the cursor, eyes stare, CAM 03 shows "REPLAY · Ns AGO"; after 20s+ away, 30% chance of a face flash with a thud (sound only after an earlier click). CRT-off / reduced motion keep only the log. `window.Obs.log(text)` adds a line.
- **Home creep engine** (Home.html, copy in `BRAND.horror.creep`): every 10-22s one random moment (90s MESSAGE.EXE alert in a corner, a TV losing signal or showing a word, an eye that stops following and stares, the poster/hub heading changing for 2.6s), plus the tab title calling them back when they leave. Off in CRT-off mode; never the bottom-right corner; decorative only.
  - **No email field**: show "Applying as juan@…". Examples use `.ex-tag` (one line) / `.ex-box` (multi-line).
- **How an answer gets saved, end to end:**
  1. While typing: every change saves to localStorage at once; the account copy (all 18 fields, plus `GameAnswers` from the Game page) syncs to the hidden `Drafts` tab via `apply_saveDraft` after a 6s pause, at most every 45s, only if something changed, and immediately when the tab is hidden. This keeps server load low when many people apply at once.
  - **Load test (Oct 22 2026, waves of parallel `home_getContext` calls from one signed-in browser on /dev):** before the fix, 30 at once left 7 calls stuck ~300s: every call and page view appended an Activity row, and Sheet reads queued behind the appends. Fixes: routine successful reads log to Executions, not the tab (`ROUTINE_EVENTS`, Activity.gs); each person's Applicants row is cached 60s (`getApplicantByEmail_`, cleared by `updateApplicant_`, submit and `onEdit`); each page's first data comes embedded in the page (`pageBoot_` in Code.gs → `window.__BOOT` → `runServer`), saving a round trip per page load; drafts sync at most every 45s. After: 60 at once all OK in 3.2s; 100 at once 96 OK first try (4 clean "Too many simultaneous invocations: Spreadsheets", which `runServer` retries); with retries 100/100 in 5.9s and 150/150 (median 7s, worst 10.9s). Caveat: one account, so most calls hit the cache; a crowd of new visitors each does one Sheet read on their first load.
  - **Member autofill (MemData):** searched only in its email columns and cached an hour per person (`apply_memberFor_`; an edit to MemData clears those rows' people). It was 1.3–1.7 s of every Apply and Pre-LEADS load; now ~0.2 s (Pre-LEADS) and ~0.45 s (Apply, which also reads the draft).
  - **Capacity (load-tested Oct 2026):** the web app runs as the owner, so Apps Script's ~30 simultaneous executions are shared by everyone. Measured call times (Activity tab): home_getContext ~2.3s, apply_getForm ~2.6s, submit ~4.4s. Defences: every page calls the server through `runServer()` (Styles.html), which retries "too busy"/timeout/lock errors 3 times with growing random waits and only then fires `portal:error`; `game_submitFinal` is idempotent (an existing file returns ok + its ID, so retries and double taps are safe); Settings/Lists/Admins are cached 2 min (`cachedTab_`, cleared by onEdit); applicant and MemData lookups use TextFinder instead of reading whole tabs; routine Activity rows are skipped after 40 per minute (WARN/ERROR always kept). A discrete-event simulation with the measured times showed 100 people arriving within 10s: old code ~40 people hit errors, new code 0-2 (only initial page loads, which Google serves and nobody can retry from the page). Only submits and someone's first draft save take the script lock.
  2. On submit: the page runs `validateClientForm()` → `fieldError()` per field (same `RULES` as the server). Mobile is normalized to `09…` on blur.
  3. Server (called by `game_submitFinal`): `apply_submit_` → `validateApplication_()` → row built from `v.clean` in `COLS` order → `ensureApplicantHeaders_()` → `appendRow` → `logChange_` → draft deleted.
  4. **Adding a question** = add it to `RULES` (Utils.gs), `COLS` (append at the **end**), `FIELDS` + the HTML field (Apply.html), and a `judge` line + `LABEL`. The submitted row and the draft field list are built from `RULES`, so they need no change. Miss `COLS` and the answer is silently dropped.
- Selects from `lists` (never hard-coded). Deadline in Manila time. Client checks use the same `rules` and `rule.msg`; live essay counters.
- Success (on the Game page, after the reveal): show the ApplicantID + a button back to the hub.
- I.R.I.S.: `excited` on success (with the ID), `thinking` on validation errors, `sad` when closed, `happy` when already applied (each also shown on the page).
- Not signed in → **Sign in** button; non-Ateneo account → **Switch account** button.

**Edge cases**
- Not signed in / non-Ateneo → no form, clear message, account button, link to the hub.
- Already applied → no form; their ID/status + link to the hub.
- Closed (switch off or deadline passed) → no form; "Applications are closed" + contact.
- Deadline passes **while typing** → server refuses; show it and **keep their text** so they can copy it.
- Double click / two tabs → one row only (lock + email check).
- Duplicate IDNumber → field error, not a crash.
- Names with ñ, accents, `O'Neil`, hyphens → accepted; emojis/numbers in names → rejected with the rule message.
- Essays: line breaks and emojis OK; exactly 50 and 1000 chars accepted, 49/1001 rejected; count like the server (`.trim().length`).
- Mobile typed `0917 123 4567` / `+639171234567` / `9171234567` → normalized to `09171234567` (page on blur, server in `validateApplication_`).
- Leading/trailing spaces trimmed; text starting `= + - @` stored safely (server).
- Network error / timeout → error state, values kept, retry.
- Drafts: saved per account in the `Drafts` tab (localStorage fallback, try/catch); the newer copy wins; deleted after success.
- First year (ID `26…` or Year 1) with no Block → field error; everyone else may leave it blank.
- ID outside 200000–280000 → "Invalid ID number." (no range shown, on the page or by I.R.I.S.).
- Consent "No" → can't submit; I.R.I.S. explains why.
- MemData MBTI like `INTJ-A` → autofilled as `INTJ`; anything unrecognisable → left blank.

### 9.0b Status emails (`StatusReport.gs`)
- **Daily report**, 8 AM Manila (`status_dailyReport`, installed by `setup_statusReport` / `setup_all`) to Settings › `StatusReportEmail` (comma-separated list; default brigadokeene@gmail.com, lawrence.ng@student.ateneo.edu): new applications and Pre-LEADS sign-ups in the last 24 h, decisions so far, newly flagged applications, server errors and browser errors grouped by message, issue reports, slow calls. `status_sendNow` (editor) sends one immediately. **No email on a day when nothing happened** (`statusHappened_`, Dec 17 2026): it goes out only for something new in the last 24 h, or when the decision / payment / PNF + D&U totals moved since the last morning (Script Property `statusTotals`); otherwise Activity gets a "skipped" row.
- **Messages from upper batches:** the report counts new rows in the `UpperBatchMessages` tab of the "LEADS letters" Sheet (portal Script Property `LETTERS_SHEET_ID`, since Dec 21 2026; without it, the old tab in the portal sheet) and lists who wrote (headers it reads: `Timestamp`, `Name`, `Batch`; never the message text). No tab yet = the section is left out. The public message page that fills it is a separate piece of work.
- **Alert** as soon as the same error (same event + first line, digits ignored) happens 3 times in a Manila day, or 3 issue reports come in: one email per problem per day and at most 8 alerts a day (`noteIssue_`, counters in CacheService, no lock, so it never slows a submit; fake browser errors can't burn the email quota). The trigger-only functions check the trigger ID is really one of the project's.

### 9.0 Results reveal: two acts (`docs/results/` → portal → `docs/reveal/`, all GitHub Pages + Home.html `maybeReveal`)
- **Style (Nov 2 2026, second rebuild):** analog horror like the portal, not the party video's bright red: a near-black field, oxblood only at the frame edges, hand-drawn lines in dried red or chalk white that "boil" (redrawn 10 times a second), recorded on worn VHS (tracking band, tape tears, row jitter, grain, a CRT collapse). Bright brand red appears only on the LEADS eye's iris and the ACCEPTED stamp; the tone is cold until the stamp, then warms. All drawn in one 2D canvas per page by the shared `docs/reveal/ink.js` (no libraries). Reduced motion: no boil, tape tears, shake or scare.
- **Act 1, `docs/results/` (the link in the acceptance email, "Tape found"):** public, so it never states a result. Gate → *Play tape* (sound on) → ~10.4 s: a tape label, a CCTV corridor ("Nothing in the hall."), a small eye at the far end that is closer after every blink ("Look again."), it fills the frame and the CRT collapses, then the LEADS eye surfaces in oxblood ("A file under your name.") → the door: *Open your file* (→ `…/exec?reveal=1`, with the loader), the in-app-browser warning and "Can't open it?" account help. `?at=5.6` freezes a frame.
- **Act 2, `docs/reveal/` (inside the portal, "The file"):** Settings › `RevealUrl` (default `https://koala3353.github.io/leads-applicant-portal/reveal/`; `off` disables). ~10.4 s: a folder under one swinging lamp ("One file left on the desk."), the photo corner holds the eye and it looks up, the lamp cuts out for the one scare (a single frame, skipped for reduced motion), the photo is now a mirror ("That one is you."), the form types itself, the ACCEPTED stamp → the Broadcast Card ("You're in, <first name>." under "SUBJECT <file no.>" / "The rest of your file is inside. Come read it."; opened on its own it reads REVIEWED / "Your file."). The form is personal too: FILE <file no.> in its header and their first name typed as SUBJECT (from the hub's init message; on localhost the page also accepts a test init from itself). Skip / Esc jump to the card; Esc on the card closes. `?at=8.7` freezes a frame.
- **Nov 13 2026 changes (before the Nov 14 release):** Act 2 opens on a one-tap gate ("Your file is ready." / *Open your file*), because a phone only plays sound after a tap on that page; while it waits it sends `leads-reveal-replay` every 30 s so Home's 45 s safety timer never closes it. Upright phones get a bigger card (94% of the width, higher on the screen) and a bigger Act 1 tape label and LEADS eye. The stamp is a moment: the camera eases in on it after it lands, a harder shake, and a held beat (card at 9.6 s, film ends at 11.0 s). Their own eye-scan photo (Applicants › EyePhoto, Drive thumbnail via `home_revealEye`, sent as `{ type: 'leads-reveal-eye', src }`) replaces the drawn mirror at "That one is you." when it arrives in time; otherwise the drawn mirror stays. Arriving at the portal from the results email (`?reveal=1`), Loader.html opens on the manila "file" transition with "A file under your name" and tape lines instead of a random one.
- **Nov 13 2026, round 2:** the email's tape link carries the case file code (`results/?f=HO0112`, shown on the tape label as "case file HO0112", never the result); Act 1 prefetches Act 2's sound; the end card shows "N days until Kasile Hills" (Home sends `camp: ctx.campStart` in the init); one short vibration on the stamp (Android); the film tells the hub `leads-reveal-finished` / `leads-reveal-skip` / `leads-reveal-replay {started}` and Home logs `reveal_finished / reveal_skipped / reveal_replayed / reveal_opened` in Activity (`home_revealEvent`); "Open your file" scrolls to and outlines the payment card while payment is still due; accepted applicants get a "▶ Replay your tape" link above the cards (`?reveal=1`). The core team can watch the film exactly as one applicant will with `…/exec?reveal=1&as=APP-2447` (`home_revealPreview`: admins only, their name, file number and eye photo; nothing recorded).
- **Nov 14 2026, the photocopied look for Acts 1 and 2:** same timings and sound, new pictures per the brand book, through `docs/reveal/xerox.js` (shared): halftone plates (`docs/results/plates/tape.png` a printed VHS cassette, `ward.png` a hospital corridor; `docs/reveal/plates/desk.png` a sheet on a desk, credits in each `plates/CREDITS.md`) and the portal home page eye (`.reye`) painted in canvas (`reye`, `softEye`, with a blink). Act 1: the eye opens in the corridor's far doorway and is closer each cut, then fills the frame and the pupil swallows it; the LEADS eye stays. Act 2: a printed manila cover opens on the intake form printed onto the desk sheet under a swinging pool of lamplight; the photo corner eye opens and looks up; the scare is the watching eye; the mirror is their eye-scan photo in black and white; ACCEPTED is inked into the paper.
- **Act 3, `docs/receipt/` ("The Site", PART 1 OF 2, Nov 13 2026; replaced "The receipt"):** ~21 s, once, after an accepted applicant's FIRST proof-of-payment upload (Steps.html `playReceipt`; later uploads keep the EVIDENCE FILED overlay; not in CRT-off/calm mode, falls back to that overlay if the film is blocked or slow). A teaser for the onsite camp; Part 2 ("The Room") comes with room booking, which opens in January 2027. **Look, per the brand book: photocopied, not photographed:** every shot is a two-tone halftone print (`plates/*.png`, made from Unsplash-licence photos) with hand-inked red brush marks that boil (brackets, circles, a handwritten note), VT323 REC/timestamp OSD with the viewer's real clock, scanlines on screen moments, the portal's retro window, the blue broadcast card. Gate: "A transmission for {nick}." / **Answer** (unlocks sound). Story: a call, someone breathing, PAYMENT RECEIVED / SUBJECT #### CLEARED FOR TRANSFER, hang-up; CAM 01-03 the road to Kasile Hills, a figure in the fog getting closer (red PERSON brackets, "who is that?"), the streetlight dies, NO SIGNAL; CAM 04 the dorm corridor, lights come on toward you, DOOR_ACCESS.EXE retypes ROOM 207 UNASSIGNED as their **surname**, three knocks, DOOR 207 OPEN, lights die; one second of silence; ONE beat of their eye-scan photo in negative halftone with the red dot (skipped for reduced motion); a TRANSFER ORDER printed on a desk sheet (name, file no., amount, KASILE HILLS, camp date), CLEARED stamped, red note "We found your room."; card "THE SITE." + days until Kasile Hills. Sound: `audio/site.mp3` (`site_calm.mp3` for reduced motion), mixed from 14 CC0 Freesound recordings, see `audio/CREDITS.md`. Messages: `leads-receipt-init {id, nick, surname, camp, amount, time}` (surname from FullName "Surname, First", camp = `campStart_`; both via `steps_get`), `leads-reveal-eye`, back `leads-receipt-ready/alive/finished/skip/done`. `?at=15.05` freezes a frame.
- **Sound:** real recordings only, one pre-mixed file per act in `docs/reveal/audio/` (`act1.mp3`, `act2.mp3`, `act2_calm.mp3` for reduced motion, ~170 KB each, -16 to -19 LUFS), started in sync with the film clock by `filmAudio()` in ink.js (turning sound on mid-film starts at the right offset; Skip fades it). 23 Freesound recordings, all CC0 (VCR clunks, room tone, fluorescent hum, lamp chain, heartbeat, bowed metal, a door slam for the scare, typewriter, a pitched-down gavel for the stamp, a low cello tail); list in `docs/reveal/audio/CREDITS.md`. The downloaded originals are not in the repo. Act 1's sound starts with the *Play tape* tap; Act 2's when the hub's sound is on (falls back to Sound OFF if the browser blocks it). A missing file just means a silent film.
- `.claspignore` keeps `docs/` out of Apps Script. Edit in git, push, and Pages redeploys in about a minute; no Apps Script deploy needed (except for Home.html changes).
- **When Act 2 plays:** on the hub, once, full screen, for anyone the portal shows as ACCEPTED or CONFIRMED (so only after Settings › `ResultsReleased`) whose `RevealSeen` is blank; it's marked as soon as it starts. `?reveal=1` (what Act 1 links to) replays it. The core team can preview it on /dev with `?reveal=1` (nothing is recorded). The hub waits up to 12 s for the film to say `leads-reveal-ready` (fonts loaded), then shows it; a safety timer closes it after 45 s, reset on each `leads-reveal-replay`.
- **Results emails (sent by the core team, not the portal):** ACCEPTED gets the email plus the Act 1 link `https://koala3353.github.io/leads-applicant-portal/results/`. Not accepted gets the email with **no link**, and there is no film for them (the hub only plays it for ACCEPTED/CONFIRMED).
- **Privacy:** neither page says anyone's result by itself (Act 2 opened directly stamps REVIEWED). The hub sends the ID, nickname, stamp and sound setting by `postMessage` to the film's origin only, and the film only accepts it from `*-script.googleusercontent.com`; nothing personal goes in a URL. Captions are typed for the eye, and screen readers get each line once from a hidden live region.

### 9.0b The door page and the form's sound
- **Share `https://koala3353.github.io/leads-applicant-portal/go/`, not the `/exec` link.** Google blocks sign-in inside Messenger / Instagram / Facebook in-app browsers, so the portal link shows a blank page there. The door page (`docs/go/index.html`, static, no sign-in) always loads, spots in-app browsers (Android: an "Open in Chrome" button; iPhone: "⋯ → Open in Safari" steps; both: copy link), reminds people to use their Ateneo account, then sends them to the portal. The bare Pages address (`…/leads-applicant-portal/`) forwards to `go/`. `?ref=CODE` and `?page=pay` pass through. Personal Gmail visitors still reach the portal itself (deployment access is "Anyone with a Google account") and get its wrong-account help.
- **Several Google accounts in one browser** (personal + Ateneo, or two Ateneo accounts): Google may open the portal with the browser's *first* account and show "Sorry, unable to open the file at this time". Neither Google's account chooser nor `/macros/u/N/` links fix it (both tested Oct 23 2026, removed from the door page). What works: a private window signed in to the Ateneo account only, another browser, or signing out of the other accounts. The door page's "More than one account?" card says exactly that.
- **Room Call and several accounts:** the game page never uses a Google account; the personal link says who is playing, so any account (or none) works. The invite email's one button is that link, so it's safe from any inbox. Sign-in only starts at the front desk (`?page=rooms`): the page names the account it was opened with before a key is handed over, has a "That's the wrong account" pop-up (`SignInHelp` with `BRAND.rooms.help`), and an account without an application can't use a key up. *Send Room Call invites* names the sending account and stops if Google is running it as a non-school one.
- **One link forever:** `https://script.google.com/a/macros/student.ateneo.edu/s/AKfycbwoL5I-i10w25U-nNqAlwfVEDF0NuQhWEHZq_EqMu9t3pszFNH72FuXhYXAH1TH2Fk/exec`. Always the `/a/macros/student.ateneo.edu/` form (it makes Google use the school account; `portalUrl_()` builds it). Never share the plain `/macros/s/...` form. Publish only with *Deploy > Manage deployments > Edit (that deployment) > New version*. Never *New deployment*: it makes a new `/exec` link, and this one is hard-coded in `docs/go`, `docs/results`, `docs/reveal`, posts and emails.
- **GitHub Pages only hosts static files** (the door, the results pages and films, the PA audio). The portal, the Sheet and sign-in run on Apps Script; Pages can't replace it.
- **Apply sound:** `Ambience.start('form')` (dread stings, creaks, swells) plus only two PA announcements, `Ambience.announce('p1')` when the form opens and `'p5'` when it reaches 100% (kept rare on purpose). Each plays once, after a chime, while sound is on (the Sound chip; same `leads-sound` setting as the hub). The audio is `docs/pa/*.mp3` from GitHub Pages, script in `docs/pa/lines.json`, rebuilt by `docs/pa/make.sh pFZP5JQG7iQjIQuC4Bku` (ElevenLabs, Lily). New key: `~/.claude/skills/motion-reel/scripts/set-key.sh`.

### 9.0c Write to them (`docs/write/` + `write-api/`, Dec 17 2026)
- **What:** a public page where **anyone, LEADS or not**, can leave a message for this year's participants. No sign-in. Live at `https://koala3353.github.io/leads-applicant-portal/write/` once pushed. Gate, film (19 s, Skip or Esc), one question at a time, review, filed. Frame: a spy recruiting a stranger, "We have a job for you". Never assume the visitor has been through LEADS (Keene, Dec 17 2026); `Batch` is just "Have you been through LEADS yourself?" and can hold `Not from LEADS` or `Knows a participant`.
- **Questions:** only in `docs/write/questions.js`. A new key also needs a line in `RULES` and `HEAD` (at the END) in `write-api/Code.gs`.
- **`write-api/` is a SEPARATE Apps Script project**, not the portal: only a `doPost`, runs as the owner, open to anyone (tested Dec 17 2026: Ateneo's Workspace allows it). `.claspignore` keeps it out of the portal. Push from inside the folder (`cd write-api && clasp push`). Publish by editing its own deployment, so its /exec link in `app.js` stays the same. The Sheet ID is in its Script Property `SHEET_ID`, never in code (this repo is public). First time: run `setup_tab` in its editor.
- **Saves to** (since Dec 21 2026) its own Sheet, "LEADS letters" in Keene's Ateneo Drive (ID in the save API's `SHEET_ID`, made by `move_to_own_sheet`), tab `UpperBatchMessages`. The old tab in the portal Sheet stopped getting letters then, and the daily report reads the new Sheet through the portal's Script Property `LETTERS_SHEET_ID`. Before that: the portal Sheet's `UpperBatchMessages` tab (headers in `HEAD`, new ones only ever added at the END, and `setup_tab` adds missing ones; the daily report reads Timestamp, Name, Batch). Status starts NEW; the core team sets APPROVED or HIDDEN. Nothing is shown to participants automatically, and the API can't read messages back.
- **Safety:** everything is checked again on the server, stored as plain text (no formulas), honeypot, 20 a minute and 300 a day for everyone together (Apps Script can't see IPs), script lock, one ID per message so a retry never adds a second row. Names of participants are never shown or suggested.
- **Test locally:** `node write-api/test/mock.js` (API checks) and `node write-api/test/mock.js serve` (page on localhost:8932 with a pretend Sheet).
- **Voice here:** full, conversational sentences with contractions, as a handler talking to somebody they just recruited (Keene, Dec 17 2026: short clipped lines "sound so AI"). Consent text stays plain. No circle or target badges on the poster's hat.
- **Film:** one camera move, no cuts; what happens when is in the comment at the top of `docs/write/film/film.js`. Captions and the corner labels are drawn by the page from `film/cues.js`, so **rewording them needs no new render**. Words on the poster and the order are in the picture: edit `film.js`, then `bash docs/write/film/build.sh` (about 3 min; writes `film/out/`: tall, wide, and `-calm` versions for reduced motion, which are still pictures dissolving, with no scares). Preview a frame: `write/film/?at=12.5`. Music and sound are `sound.py`, all made in code: a score in A minor where every scene has its own instruments and part (.634 s a beat so the lights and the shutter land on it). No single tones and nothing that repeats. `bash docs/write/film/build.sh music` swaps the music without redrawing the pictures. `room.m4a` loops quietly under the form and `home.m4a` plays when a letter is delivered. Pictures from Flagg's 1917 poster (public domain, `docs/write/plates/CREDITS.md`).
- **Form extras:** `note` in `questions.js` is the handler's red pen on the next page, `starters` are tappable first lines. After sending, `film/end.js` plays (7.5 s, drawn live so it shows their own words): the page pulls back off their letter, it is folded, sealed and stamped, the man in the hat carries it down the hall and shuts the door, and the closing words come up in the dark. A tap or Esc skips it; reduced motion goes straight to the words. Preview: `write/film/?scene=end&at=4.4`. No share button and no "26/27" on the page (Keene, Dec 17 2026). **Participants read the messages towards the end of LEADS** (Keene, Dec 17 2026), so no copy may say they get them before it starts. A saved draft skips the film.
- **Letter form (Dec 21 2026, asked for by the core team):** For (participant's name or nickname), Salutation, Message (the body: 250 words and 1600 characters at most, both checked on the server), Name (sender, core team only), Signoff, Photos (optional, up to 3), Consent. Advice, Batch, SignAs and Email are no longer asked; their columns stay in the Sheet, blank, because the daily report reads Name and Batch by header. Salutation and Signoff suggestions are built from the names the writer typed (a function in `starters`).
- **Photos:** shrunk in the browser to 1280 px JPEG (about 600 KB at most), which also drops location data, kept on the device under `leads-write-photos` until sent. The server checks they are JPEGs (3 at most, 1.5 MB each), saves them as `<file no>-1.jpg` in the Drive folder whose ID is in Script Property `PHOTO_FOLDER` (made by `setup_tab`, private to the owner) and puts the links in the `Photos` column. A retry finds the files it already made. Needs the `drive` scope.
- **Timer and rank:** starts when they first press play on the film (`leads-write-clock` in localStorage: start time and visit count), keeps running while the page is closed, and the server counts the seconds when the letter lands (under 20 s or over 60 days is not counted). `Seconds` and `Visits` columns. The page gets back only its own rank and the total (`rank`, `of`), never anyone's letter. "Write another" and "Watch the film again" start a new clock.
- **Bad data:** the film loads while they read the gate (not with data saver on); 6 s frozen or 12 s of stutter in total goes straight to the form, and so does a missing film.

### 9.0d Room Call (`docs/room-call/` + `room-call-api/`) and the front desk (`Rooms.html` + `RoomsApi.gs`), Dec 22 2026
- **What:** a live bingo game for accepted people, with rooms 1 to 100 (20 to a column). The `WINNER_COUNT` keys go to whoever circles a whole **key** first (10 rooms plus the middle; Settings › `PATTERN`, KEY / CROSS / FRAME). A key is an 8-character code, and a code gets one person into room signups (`?page=rooms`) before `OPEN_ALL_AT`. World: a hotel at night that answers to **Oversight**, the office that keeps the record of who's been called and changes it when it suits them (from the brand book's two meanings of the word; the nod to *1984* is in our own words, never lines or names from the novel). Your room phone rings, I.R.I.S. reads out rooms, and you circle them on floor plans with a red pencil. A code is a key on a motel tag, and the portal page is the front desk. Columns are L-E-A-D-S instead of B-I-N-G-O.
- **One key or three:** calling in a finished key opens a choice (`#choice`). *Take my key* gives one code and ends their game. *Stay for three* puts that plan **under watch** (nobody can redact it or move its rows), and circling the other 14 rooms wins three codes, two of them for friends. Until then they hold nothing: they can go back to one key at any time while there are some left, and if the keys run out first they leave with nothing. With three or fewer keys left the choice isn't offered. The lobby explains all this before the game. Friends must be accepted too, or the desk won't take the code.
- **`room-call-api/` is a SEPARATE Apps Script project** bound to the "LEADS room call" Sheet in Keene's Ateneo Drive. `Code.gs` is the public service (`doPost` only), `Deal.gs` the Room Call menu, `Invite.gs` the invite email. `.claspignore` keeps it out of the portal. Script Properties: `SHEET_ID` (set by `setup_sheet`), `PORTAL_SHEET_ID`, `TRACKER_SHEET_ID` (the Participant Tracker with `[01] AddReq Tracker`, not the application tracker in Settings › `TrackerSheet`). The portal and the other Sheets are only read. In the portal, Script Property `ROOM_CALL_SHEET_ID` turns the desk and Home's card on. Without it the desk says it isn't set up, and Home shows no card.
- **Order of work:** fill in Settings › Make tokens › Deal cards › Send me a test invite › Send Room Call invites. Make tokens can run again for anybody accepted later. Cards are dealt once and never change. "Check the setup" lists what's missing.
- **The page never knows a number early.** The whole night sits in Script Property `GAME_L` / `GAME_R` and each poll returns only what has happened. The page repeats the last four rooms and no more (Keene, Dec 22 2026), but rooms come up again. The one exception is somebody whose line went down: see the next points.
- **When the line goes down** (Dec 23 2026):
  - *Only theirs:* the page keeps dialling by itself, also from "Nobody's picking up" (every 8 to 16 seconds, at random, so 100 phones don't all come back at once). Once it's through, `#gap` lists the rooms that were called meanwhile and that they still need, and marks them "Called" on the plans. They circle them themselves. It only shows when one of those rooms is no longer among the last four, and never to somebody who just wasn't paying attention.
  - *Everybody's:* if no phone gets through for 30 seconds during a game (`STOP` in Code.gs), the clock counts as stopped from 5 seconds after the last answer until 30 seconds after the first new one, and the calling carries on from the same room. It never does this when nobody was playing, for a gap of more than 30 minutes, or more than 12 times a night. Longer than 30 minutes: use the menu.
- **Pausing by hand:** Room Call menu › *Pause the game* (the calling stops 20 seconds later) and *Carry on with the game* (it starts again after 30). While it's paused people keep their circles, and a finished key can still be called in. The pauses sit in the game's `holds` (`[[from, to], …]`, `to` = 0 while it's still paused), and all the timing goes by `played_` in Code.gs and `played` in rules.js: **the two must say the same**. Settings › `PAUSED` is filled in by itself, in minutes, so the portal's Home card knows the game ends later.
- **"7 others are one room away"** (`#near`, `close_` in Code.gs): how many *other* players lack exactly one room of the shape, by what's been called and not by what they circled. It's counted once a turn, leaves out people with a key, people under watch and people who aren't there, and only the number leaves the service. It goes red when that many people could take all the keys that are left.
- **The night is a list of turns** (`calls`), one every `CALL_INTERVAL` seconds, `MAX_CALLS` turns at most. `night_` in Code.gs draws it, tuned by `NIGHT`:

| Turn | On the page | What it does |
|---|---|---|
| `17` / `[17,52]` / `[4,5,6]` | a room, or two or three at once | circle them |
| `"W"` | Oversight's cart is coming | a warning before a redaction, no room |
| `"C3"` | A redaction | row 3 (counted from 0) is blacked out on every plan, and its rooms must be called again |
| `"O16"` | An oversight | that square's door is open for everybody until its row is redacted |
| `"T"` | Two feeds | the next four turns are pairs |
| `"N"` | A report | somebody tells on a neighbour: the next turn is three rooms in a row |
| `"U17"` | A correction | room 17 was never called, so its circle goes until it comes up again |
| `"S03"` | A reassignment | rows 0 and 3 trade places, and circles move with them |
| `"B"` | A lost signal | the last four rooms can't be seen for four turns, but they're still read out |
| `"M"` | Clearance | everybody gets one pass for any one room, once a night |
| `"L"` | Curfew | pairs until the end, and nothing is taken away any more |

  What counts as called is `holds_` in Code.gs and `holds` in `docs/room-call/rules.js`: **the two must say the same**, and so must `PATTERNS` and `SHAPES` (mock.js compares them).
- **About 47 minutes** is 450 turns of 8 seconds with 80 keys and 96 players (8 games in 10 take 37 to 52, never more than 60), and the first key goes after about 16. Changed the number of keys, the shape or the speed? Run `node night.js 96 80 450 8 KEY` in `room-call-api/test` first: it plays 200 games with the real server code and prints how long they last.
- **A plan that was finished when a redaction, correction or reassignment reached it can still be called in for a few seconds** (`GRACE` in Code.gs, 10 s; the page shows it for `SPARE`, 8.5 s). Phones hear about a turn 2 to 5 seconds late, so without it people would lose a key they had.
- **Cards dealt before Dec 22 2026 have numbers up to 75.** *Deal cards* spots them and offers to print new ones (`redeal_` in Deal.gs): same people, same number of cards, new numbers. It refuses once the game has started.
- **"Your bill"** (`#bill` in the page) comes right after the phone is picked up: how many floor plans (cards) this person gets, their own add req points and referrals, and how the top / middle / last third works. `open` sends those numbers as `score`, only the player's own, and polls never do. `score.top` is their "Top X%" (`top_` in Code.gs): everybody they're tied with counts, and the lower 40% never gets it, not even hidden in the answer. It shows only before the game. **Nobody plays without having seen how it works:** the practice line (`?practice`) opens a version of this page that only explains, then the how-to, then the round; whoever picks up after the game has begun gets the how-to first, with a button into the game (`intro` in app.js). It's remembered on the phone (`leads-room-read`), so a reload goes straight back in. If the rule in `rank_` (Deal.gs) changes, change the words in `bill()` (app.js) and `#lift` (index.html) too.
- **Every claim is checked on the server** against that player's own card and what's been called. A wrong one costs 3 seconds there. After three false claims each one costs a minute. **Three warnings:** on the page a wrong tap, or calling in too early, locks every plan for 20 seconds (`SLIP` in app.js); after three (`WARNINGS`) every one costs three minutes (`LONG`). Without that, tapping every room without listening finished a key by minute 45 in 24 to 34% of simulated games (people who listen: about 50%); with it, 12 to 15%, and guessing makes a listener slower instead of faster. A room that was called in the last four and then taken back costs the 20 seconds but isn't a warning. The page sends its count (`w`) with every request and `slips_` in Code.gs keeps the highest one, so a second phone doesn't start over. Practice locks for a minute instead of three. Winners are decided under the script lock, with a `SpreadsheetApp.flush()` before the re-read. **Never drop that flush**, here or at the desk: without it two people can win or use the same code.
- **Google's limit is 30 requests at once per account, and the portal and the game share it.** Polls are 4 to 5 s apart at random and answered from the cache.
- **Rehearsal** (`REHEARSAL` = `ON`): the menu works on the `(rehearsal)` tabs, the players are the core team (portal Admins tab), turns come every 5 seconds (300 of them, 25 minutes), and `?page=rooms` shows the core team the rehearsal. Participants notice nothing.
- **Home's first screen** says what's next (`renderGo`, `renderNext`, `BRAND.roomCall.next`). The one button, in this order: pick up (the game is on), pay or send requirements, see my room, book your room, go to the front desk (the game is over), open my line (from 24 hours before), follow the path. The strip under it counts down to the game, or says signups are open while they still owe something. It changes by itself when the game starts and the desk opens. `roomCall.mine` = `{ room, bed }` from the room board's `roomsboard_mine_()` (`ROOMS_HANDOVER.md`), null until that exists.
- **Home's card:** `roomCall` in `home_getContext_` (`rooms_homeCard_` in RoomsApi.gs) and `renderRoomCall`. Accepted people with a game link see it once results are out. In a `?viewas=` preview it opens a practice round, never that person's own link. Copy: `BRAND.roomCall`, and `BRAND.rooms` for the desk.
- **When 120 people come at once** the game and the portal share Google's 30 slots. What keeps it quick: `shared_` (Utils.gs) keeps one copy of Settings, Admins, the batch counts and the game links for everybody, and one request at a time refreshes it; the 5-minute trigger looks for changes without the lock, and from 45 minutes before the game (and before signups open) it skips the tidying and puts every accepted person's row in the cache (`rooms_rush_`, `rooms_warm_`); pages turned away by Google ask again up to six times. `node rush.js 120` plays that night: everybody in the game, everybody opening the portal, and 20 winners at the desk. `DROP=1` makes Google forget its cache halfway.
- **Test locally:** `cd room-call-api/test`, then `node mock.js` (the game), `node gate.js` (the desk and the Home card, with 100 people at once), `node load.js` (200 phones), `node night.js` (how long a game lasts), `node mock.js serve` (all the pages on localhost:8933, the list of links at `/dev`; `/dev?nocards=1` then `/dev/deal` hands out the cards while somebody waits; open a link, then `/dev/jump?to=C&in=5` brings the first redacted row in 5 seconds, or any other letter from the table or a turn number; `/dev/next?turns=S03,B` makes those the next turns, and with `&t=<token>` `K` calls that player's whole key and `F` the rest of the plan; `/dev/win?k=3` lets three other people get a key; `/dev/down?v=1` kills the server and `v=0` brings it back; `/dev/pause` and `/dev/carry` are the two menu items; `/dev/close?n=7` pretends seven others are one room away). `node load.js 120 8 40 "0:60,12:180"` plays a night with 120 phones and two outages (minute:seconds).
- **When somebody gets a key** (`rack` in app.js): the count drops, a key falls off the rack, somebody runs past the camera with it, and it's stamped across the picture. It says how many went, never who. The heartbeat and the red edges (`heat`) go up with the keys that are gone and with how close you are. Reduced motion keeps the count and the stamp, without the running, tearing or flashing.
- **The phone's bell** is worked out in `docs/room-call/bell.js` (no sound file) and follows the same clock as the picture (`RING` in corridor.js). Browsers block sound until somebody taps the page, so it rings right away where that's allowed, and otherwise at the first tap or key (the line under the button says "Tap anywhere to hear it ring"). If *Pick up* is that first tap, it rings for about a second before the phone is lifted. It stays quiet when the sound is off or the tab is hidden.
- **The door** (`#door`, `Door` in corridor.js) is the page's loading screen and the reason the ring is heard: a walk down the hall to 2627 while things load, the phone muffled behind it, then *Open the door*. That tap is the one browsers need before they allow sound, so the phone is ringing the moment the room appears. If sound is already allowed, or they've turned it off, the door opens by itself.
- **Loudness** (Dec 22 2026, Keene asked for louder): lobby about -16 LUFS, game -18, the ring -13, the hub's camp song -18 to -21, all behind a limiter. Apply and Threat assessment stay much quieter on purpose: RecSec asked for that in October.
- **Music** is made in code by `docs/room-call/sound/make.py` (our own tune: a slow, worn-out ballad with a wordless voice). The loop lengths are repeated in `LOOPS` in sound.js. The hallway picture is `docs/write/film/hall.jpg`.

### 9.1b Referrals (`Referrals.gs`, shared)

- **Purpose:** referrals earn an advantage at camp, and the core team uses them to **separate friend groups**.
- **Code:** every applicant gets one when they submit (shown on the Game "file received" screen and in the hub's REFERRALS.EXE card, with copy/share). Link form: `.../exec?ref=CODE`. Home remembers the code in `localStorage['leads-ref']` and passes it to Apply, where it pre-fills the optional "Referral code" field (it's outside `FIELDS`, so it doesn't count toward the progress tape; it is in the draft).
- **Picker on Apply** (`RefPick` in Apply.html → `apply_referralSearch` → `referralSearch_`): type 2+ letters, pick a code that exists, or pick *N/A*. The server returns at most 6 codes that START with what was typed (codes only, never names), 40 searches per person per 10 min, from a code list cached 60s. A typed code that never matched blocks submit with "Pick the code from the list, or choose N/A", unless the lookup was offline or rate-limited: then it goes through and the server's `checkReferral_` decides. Repeated queries reuse the last answer.
- **Checks on submit** (`checkReferral_`, inside the submit lock): the code must exist, can't be your own, and its owner can't be WITHDRAWN. Bad codes come back as a `ReferredBy` field error. Valid → `ReferredBy` + `ReferrerID` saved, an Activity `referral` row written. Only the core team can change it after (by editing the Sheet).
- **Counting:** a referral counts once the referred person **applies** (not WITHDRAWN). `referralInfo_` counts with a TextFinder on `ReferrerID`. Referrers see **counts only, never names** (RA 10173).
- **Closed applications:** the card says the count is final and hides the share buttons; the server already refuses all submits when closed.
- **Referrals tab (core team):** LEADS menu › *Rebuild Referrals tab* (`referrals_setupTab`). Live formulas over Applicants: ReferrerID, name, code, who invited *them*, how many they brought in, and the list of people they referred (name, ID, status). Safe to rebuild any time; never type in it.
- **Copy** lives in `BRAND.referral`.

### 9.2 Home, the hub (`Home.html` + `HomeApi.gs`), Member B, shared with Keene

The Dashboard files were removed (Oct 2026): everything an applicant sees about their own file lives directly in Home. Edit `Home.html` / `HomeApi.gs`; Keene edits them too, so **`git pull` + `clasp pull` before every session** and commit often (AGENTS.md).

- **Data:** one call, `home_getContext()` → `{ email, signedIn, allowedDomain, isOpen, deadline, campStart, contact, isAdmin, event, applicant:{id,firstName,status,requirements,payment}|null, progress, referral:{code,link,counts,open}|null, sheetUrl }`. Add fields there (in `home_getContext_`) rather than adding a second call; keep it cheap (TextFinder lookups, no full-sheet reads per visitor).
- **What each person sees:** guest / wrong account → sign-in help only · signed in, not applied → apply button, FAQ, testimonials · applied → status card (`BRAND.statusCopy`), the step cards (locked steps say why: `progress[step].why` → `BRAND.lockedWhy`), the referral card · CONFIRMED → camp countdown.
- **Next action** comes from `progress` (`nextMove()`), never re-derived. Each step's content stays on its own page (Steps.html); Home only links.
- **Don't break:** `hub:context` / `hub:error` events (the report button reads them), `data-base` / `data-ref` on `<body>`, the I.R.I.S. include, `Loader.hide()` on success and error, the bottom-right corner (I.R.I.S.).
- **Payment page** (`?page=pay`, also Member B): `steps_get('pay')` gives the details, QR codes (Settings › `PaymentQRCodes`, Drive files) and deadline once Payment is unlocked; `steps_uploadProof(file)` saves the proof to the Drive folder in Settings › `PaymentFolder`, writes the link to `PaymentProof` and sets Payment SUBMITTED. Steps.html also runs `reqs`, `ga` and `room`: keep payment changes inside the `pay` view and its functions so the other steps keep working, and test all four views on /dev before pushing. Copy lives in `BRAND.steps` (Brand.gs is shared: ask Keene).
- **Edge cases:** deadlines blank/passed (never "Invalid Date"), long names/emails wrap, one column on phones (§8), no `//` inside backtick strings (§5).
- **Results phase (Nov 14 2026), all gated on Settings › `ResultsReleased` (`ctx.resultsReleased`; the hero tagline/lede and poster are also switched server-side by `homeReleased_()` so there is no flicker):** hero tagline/blurb, poster line and the main button for people without a file come from `BRAND.hero.released` (no file = a red "Applications are closed / See you next year." stamp instead of a dead button; guests get "Sign in to read your file"); `BRAND.tickerResults` is mixed into the ticker; the referral card is hidden for everyone (`referral` is null). **Countdown** = each person's next date (`releasedMilestones` in Home.html, dates in `ctx.deadlines`): accepted → payment (`PaymentDeadline`) until proof is in → PNF/D&U (`RequirementsDeadline`) until submitted → 1st GA (`GADate`) → room booking opens (`RoomBookingOpens`) → camp; waitlisted → `WaitlistReplyBy`, with `WaitlistPaymentBy` only as NEXT IN LINE, then "On the waitlist"; no file / guests → camp; rejected / withdrawn → "File closed", no clock. A blank date is skipped; a date more than 2 h past is never shown. Events (GA, rooms, camp) and a requirements deadline that isn't open to them yet are calm (no alarms). **Accepted:** a thin `#dueStrip` above the cards (`BRAND.dueStrip`): payment due → proof received, for verification → PNF and D&U due → gone; locked GA/Rooms cards say "Date to be announced" / the `GADate`, "Opens in January. Part 2 of The Site plays here." (`lockedWhy.ga_*`, `room_*`). **Waitlisted:** the status card adds "Reply to the results email by {WaitlistReplyBy}…" and a Reply button (mailto Settings › `ContactEmail`, prefilled subject + body with their ID, `BRAND.waitlist`); all four step cards say "Opens if a slot frees up" (payment adds "You would pay by {WaitlistPaymentBy}"). **Rejected / withdrawn:** `body.file-closed` hides the pay/req/GA/room cards, the referral card, the fee line and the later SUBJECT_STATUS rows; the path ends at "Not selected"; `statusCopy.REJECTED` follows the rejection email (no promise to keep the file). The FAQ is off for everyone (`BRAND.faq.show: false`).
- **Tracker autofill (Tracker.gs, Nov 14 2026):** a proof upload also writes [05] Amount Paid (`fee_().now`) and Date Paid (upload time) when blank; an "I dropped this off" tick writes [04] Date Received (cleared on an untick unless Verified). `trackerFill_` runs after every 5-minute sync (and LEADS › Sync) and fills only EMPTY cells, one at a time: [05] Verification Status = No Payment, Rate = Regular / Scholar (Applicants › FinAidScholar), Amount Paid + Date Paid once a proof is in; [04] a Verified tick also ticks PNF / DNU, and a ticked box gets its Date Received. In the sheet: [05] B:K rows extended to 141 and [04] B:D to 139 (waitlist promotions), [05] Unpaid counts blanks too, Total Outstanding = unpaid × ₱4,000 (₱3,600 Scholar), [04] Total Applicants counts names.
- **Daily report after release (StatusReport.gs, Nov 14 2026):** once `ResultsReleased` is ticked the 8 AM email reports payment (proofs in 24 h from the proof-received emails, verified / to verify / rejected / not sent, deadline and days left), PNF + D&U, the payment emails (and any NOT SENT verified emails), the results film (RevealSeen), the waitlist; errors and issue reports stay. Subject: "N new proofs, X of Y paid".
- **Payment film renamed "Payment Cleared"** (docs/receipt; was "The Site", no more "Part 1 of 2"). End card: "Your room is being prepared. Room booking opens in January. Stay tuned." The Rooms card on Home: "Opens in January. Stay tuned."
- **One payment email (Nov 14 2026):** only the proof-received email goes out (on upload). The "payment verified / confirmed" email is OFF (`PAYMAIL_SEND_VERIFIED_ = false` in PaymentMail.gs; its HTML, PaymentVerifiedMail.html, is kept). If a payment is wrong the core team messages the person. Test emails (`payMail_test`, results `sendTestEmails`) go straight to the runner, Kristen and Lawrence; never judge dark mode from a forwarded copy.
- **Proof-received email until the forms exist (Nov 14 2026):** while Settings › `PNFLink` or `DULink` is blank, the email only says the proof is in and will be verified, then "stay tuned" for the PNF + D&U submission details. Once both links are filled it becomes the full version (forms + next steps). No code change needed; the switch is the two Settings cells.
- **Last Day on Earth (LeProg, Nov 14 2026):** the payment form (`?page=pay`) asks "who are the upperclassmen you would spend your last day with?" (required, section 02, copy in Brand.gs › `steps.pay.lastDay`). Saved with the emergency contact to Applicants › `LastDayUpperclassmen` (column added automatically the first time). Shown on the "Your Details" card; editable with "Update details".
- **OHS clearance (Nov 15 2026):** section 03 of the payment form (required with every payment submission): "Do you have an existing OHS Clearance dated 6 months before LEADS Offsite? i.e. an OHS Checkup anytime after July 31, 2026" (`OHS_AFTER_` in StepsApi.gs, also named in Brand.gs › `steps.pay.ohs`). **Yes** → date of the checkup (after the cutoff) + a photo or PDF (8 MB, 5 a day), sent first by `steps_uploadOhs` to the Drive folder in Settings › `OHSFolder` (made on the first upload, "<EventName> - OHS Clearance"; share it with the core team); Applicants › `OHSClearance` = Drive link, `OHSClearanceDate` = date. **No** → "the core team will provide further details and updates". The answer is Applicants › `OHSAnswer` (YES / NO), saved with the emergency contact. People who sent their proof before the question existed get the form reopened with a nudge until they answer.
- **ContactEmail may hold several addresses** (comma, semicolon or space separated): `contactEmails_()` in Utils.gs splits them for reply-to and the waitlist mailto.
- **Requirements open once proof is in (Nov 14 2026):** `progress_` unlocks FILE 03 when Payment is SUBMITTED or VERIFIED (still behind Settings › `RequirementsOpen`); CONFIRMED still needs VERIFIED. The proof-received email (PaymentMail.gs) no longer says "wait for verification": it lists the PNF and D&U with the drop-off reminders and links to `?page=reqs`; the core team texts anyone whose payment has a problem. No notarization line in it.
- **Core team preview: `?viewas=APP-2447`** (or their login email, or `NOFILE` / `GUEST`) renders Home as that person will see it once `ResultsReleased` and `PaymentOpen` are ticked (`home_viewAs` in HomeApi.gs: admins only; the two switches are flipped in memory for that one call, never in the Sheet; no reveal, no referral, no Broadcast pop-ups, nothing written for the applicant). A red bar at the top says it's a preview. Use it on the editor's test deployment before release.
- **The story (Dec 28 2026). Everything an accepted person sees is one place and one night; new pages and copy must fit it.**
  1. *Your file.* I.R.I.S. read it, and that's why you were let in. You're a subject with a number.
  2. *Why a room.* They're staying for three days and two nights, so everybody needs one.
  3. *The path (Home).* Five stops between you and your room, a camera over each: the five steps.
  4. *The building.* It's drawn as an old hotel, but **nothing people see ever says "hotel"** (Keene, Dec 28 2026: it sounds awkward): say "the building", "the front desk" or "the lobby". The path ends at it: a sign on the roof that says LEADS, a hundred rooms, one yellow window that's theirs. It isn't on any map. Everything about rooms happens in this one building.
  5. *I.R.I.S. is the television with an eye on the front desk.* The same I.R.I.S. who read their file and has been on every page. No second character. The hotel's network is down and every lock runs on it, so I.R.I.S. can't open a room yet and asks for their help. They take a number and have a seat.
  6. *Room Call is the job.* On game night the lines come back one room at a time, and I.R.I.S. reads out each number over the phone. They connect those rooms on their floor plan (tap = plug it in, cables join neighbours). A connected key gets them a key, and a whole connected plan gets three. (That's why it's bingo, and why it has 100 numbers.) Say "connect", never "circle". I.R.I.S. answers to Oversight, who cut lines and change the record during the game.
  7. *The front desk (`?page=rooms`).* The same lobby, with the network back up. They bring the key back and pick their room before the desk opens to everybody. The same television is on the counter and says I.R.I.S.'s lines there (`BRAND.rooms.iris`), and the corner one hides while it's in view. The door page shows the hotel's front doors for `/go/?page=rooms`.
  8. *The Offsite* is when they move in.
  Never threaten, and every line has to make sense to somebody who only wants to know what to do next.
- **The walk (Dec 2026), Home for ACCEPTED / CONFIRMED only** (`isCamper(ctx)`, `body.camper`, `#nw`): they're told "You're almost there" and scrolling walks them. The story is the brand book's observation room, not camping: never name or picture the venue as the goal. Gate (subject number, name, nights left, ONE button from `renderGo`, one due line from `renderDueStrip`) > five sheets by the path (`renderSteps` moves `#mods` in; stamped = done, bright = next, blacked out = locked) > a hotel that isn't on any map > through its open doors you already see the lobby: a wall of monitors (one per accepted person from `ctx.cohort`, theirs in yellow) with the front desk in front of it, chairs, and locked rooms down both sides (`#nwIn`) > up to that desk (`#nwRoom`): I.R.I.S., the television on it, says to take a number (their subject number, `takeNumber`) and have a seat, and the Room Call phone is beside it (`renderRoomCall`; rings while the game is on, heard only if the sound is on). The big monitor replays their own walk. After the desk: their case file (`renderDossier`) > one plain last line (`#nwEnd`). (Dec 28 2026: the mirror and "You were never being hunted" were cut: the core team found them confusing. Don't bring that line back on the portal.) Everybody else keeps the old layout: anything new for accepted people goes under `.nw` or `body.camper`.
  - **The second visit is shorter:** once somebody has walked past the stops, localStorage `leads-walked` holds their applicant ID and the next visit gets `#nw.short`: every stop but the next one folds to a line (`.fold`, tap to open) and the gaps close up. *Take the long way again* brings the whole walk back for that visit. Decided once per page load, so nothing moves under a finger.
  - **Picture:** `NightWorld` draws it (one fixed canvas, ink and paper dots, everything in metres: the path to `HOTEL`, the room from `DOOR`), `Night` moves it (scroll, flashlight, Look closer, one power cut a visit when only the eyes stay lit, sessionStorage `leads-nw-cut`). There are more eyes the further they walk. Sky and fog follow Manila time. CRT off / reduced motion = still pictures, no flashlight, no power cut. It rests while the tab is hidden. The lobby is one room (`lobby()`), drawn the same from outside the doors and inside, so there's never a cut. The television and phone are real elements (`#nwSet`) that Night places on the drawn desk every frame; at the end of the walk the desk lands on the empty `#rcSpot` beside the words and scrolls with them.
  - **People and eyes:** cut out of `NightArt.html` once, when the walk opens (`cutUp`). The people are 3D models made for this page, never a photo of anybody. Eyes are layers (ball, iris, lids) that look at the flashlight and blink. **Nobody's face can ever be made out:** `hide()` blurs it, and every few seconds the tape slips (strips, a red and a blue ghost). Reduced motion keeps one still, blurred frame.
  - **The tape:** how they scrolled (where they stopped, whether they turned back) is kept in memory on their own page for the replay (`record`, `develop`, `playback`). It's never saved and never sent. Keep it that way.
  - **Nights left** come only from `campNights(ctx)` (Manila calendar days). Fewer nights = the person on the camera stands nearer; on the last night their tag shows the applicant's own name.
  - **Colours:** yellow is only ever what's theirs (their subject number, their screen, the number on their ticket). Blue is what's switched on (buttons, signs, screens), red is recording, stamps and warnings, and the rest is ink and paper.
  - **Sound:** `Ambience.start('camp')` + `walk(0..1)` (wind and insects by the trees, the song near the hotel), `ring()`, `cut()`, `hum(0..1)` (the monitors), `sfx('on' | 'off' | 'stamp')`. **Copy:** `BRAND.nightWatch`, `campFeed`, `roomCall.sign`, `dossier`, `dueStrip`.

## 10. Edge-case checklist (go through it; say which apply and how)

- **Who:** not signed in (`''`) · wrong/non-Ateneo account · signed in but not applied · core team member who also applied · someone calling your public functions from the console with wrong/missing/malicious arguments (`null`, `{}`, huge strings, other people's IDs, `=FORMULA`).
- **When:** closed / deadline passed / reopened · state changed between page load and click · Settings blank, text instead of a date, number stored as text.
- **What:** every Status, Requirements and Payment value · each step switch on and off · an empty Requirements tab, blank PaymentDetails/QR codes, no GA link · long text, line breaks, emojis, ñ/accents, extra spaces · leading-zero numbers stay strings.
- **Shared pieces (§3.4):** Styles/brand_css, Loader, I.R.I.S., PageTop exactly as §6.2 · `call()` fires `portal:error`; `Loader.hide()` on success and error · I.R.I.S. reacts to success and validation errors, guarded, with the same message on the page · Sign in / Switch account buttons · bottom-right corner free · no Halloween visuals or wording.
- **Layout:** every §8 rule at every test width (report per §8.4).
- **How:** loading state within 100ms, never blank · server error → readable message + retry, nothing half-saved · double click / two tabs → no duplicates · slow or dropped connection while submitting · keyboard-only and screen reader · no `Date` from the server; "undefined", "null", "NaN", "Invalid Date" never on screen · user text via `textContent` · no personal data in `console.log`.

---

## 11. Testing

You can't make fake Google accounts, so **fake states with your own row**:
1. Apply once with your account on `/dev` (or, until Apply works, add a row by hand in `Applicants` with **your** email, a unique `APP-9xxx` ID, `Notes` = `TEST - delete`).
2. Change your row's `Status` / `Requirements` / `Payment` and reload (tick Settings › `ResultsReleased` to see decisions; the hub caches your row for up to a minute unless the change went through the portal or a hand edit). You must be in `Admins` (non-core team member edits are undone on purpose), or ask Keene to use the LEADS menu. Illegal jumps (SUBMITTED → CONFIRMED) are blocked: follow §2.4.
3. Flip Settings: `ApplicationsOpen`, clear `Deadline`, flip `PaymentOpen` / `RequirementsOpen` / `RoomBookingOpen`, clear `GACalendarLink`. **Put them back after.**
4. Not signed in: open `/dev` signed into a personal Gmail only (you may get a Google error page since `/dev` needs edit access; test the real path on `/exec` after Keene deploys).
5. Officer vs not: add/remove your email in `Admins`.
6. I.R.I.S.: check the hello line, a success/validation reaction, and an error (temporarily throw in your server function). Click "Hide I.R.I.S." and confirm the page still works, then open a new tab to get it back.
7. Phone: open `/dev` in mobile Chrome/Safari with your Ateneo account; portrait and landscape; type in every field; tap the Form buttons.
8. Laptop: Inspect → device toolbar (Ctrl/Cmd+Shift+M) → Responsive → 320, 360, 390, 768, 1024, 1440; scroll sideways at each; run the §8.4 snippet; try 200% zoom.
9. **Clean up:** delete your TEST row and test Form responses (its Activity CHANGE rows stay).

Server-only: `function test_mine() { console.log(JSON.stringify(home_getContext(), null, 2)); }` → Run → read the log → delete it.

---

## 12. Troubleshooting

**First stop: the Sheet's Activity tab.** Filter `Level` = ERROR, or `Who` = the person's email. Server errors there include the stack (file and line); browser errors show as `client_js_error`.

| You see | Fix |
|---|---|
| Button does nothing when calling the server | Function ends in `_`, is misspelled, or its file isn't saved |
| Success handler gets `null` | You returned a `Date` (often from Settings): convert to ISO |
| `Script function not found: doGet` | Saved with errors, or Code.gs edited: fix red marks, don't touch Code.gs |
| `?page=apply` shows the hub | `Apply.html` missing or misnamed |
| `No HTML file named PageTop` | Shared file missing: ask Keene |
| Page shows raw `<?= ?>` | Used `include()` on a file with scriptlets: use `includeTemplate_()` |
| Infinite loading / "Maximum call stack" | A scriptlet tag inside an HTML comment |
| Loader stuck (vanishes after 20s) | `data-loader-wait` without `Loader.hide()`, often missing in the error path |
| `Loader is not defined` | `include_('Loader')` missing or not first in `<body>` |
| I.R.I.S. missing | Mascot include missing, or "Hide I.R.I.S." was clicked (open a new tab) |
| `I.R.I.S. is not defined` / page breaks when I.R.I.S. is hidden | Use the guarded `kuya()` helper |
| I.R.I.S. covers my button | Something is in the bottom-right corner: move it |
| I.R.I.S. doesn't react to errors | A raw `google.script.run` without `portal:error`: use `call()` |
| Wrong email / "unable to open the file" | Several Google accounts: **Sign out**, then sign in with only the Ateneo account |
| `Exception: You do not have permission…` | Run any function from the editor once and Allow |
| My Status/Requirements/Payment edit was undone | Not in Admins, or illegal move: add yourself / follow §2.4 / use the LEADS menu |
| No LEADS menu | Reload the Sheet tab |
| "Link coming soon" on a Form button | Form URL blank or not a Google Forms link in Settings |
| `You have not applied yet.` | No row with your email: add a TEST row (§11) |
| `Status can't be X.` | Not one of the statuses in `STATUSES` (check the spelling) |
| `Exception:` + a short rule (e.g. `6 digits, and only once in this column`) | Sheet validation rejected the write: validate and check uniqueness first |
| Sideways scroll on phones | Run the §8.4 snippet; fix that element (`min-width:0`, `overflow-wrap:anywhere`, `minmax(min(100%,260px),1fr)`) |
| iPhone zooms into fields | Input font under 16px |
| Bottom button behind keyboard/iPhone bar | No fixed submit bar; `100dvh`; `env(safe-area-inset-bottom)` |
| Heading one word per line on phones | Use `clamp()` |
| Mobile shows `9171234567` | Written as a number: write strings |
| Links open in a tiny frame / do nothing | Missing `target="_top"` or not using `baseUrl` |
| "Sorry, unable to open the file" / file not found | Several Google accounts signed in and the link isn't the `/a/macros/student.ateneo.edu/` one. Share only that link; inside the portal use `baseUrl`. |
| Works on `/dev`, not `/exec` | Ask Keene to redeploy |
| `Service invoked too many times` / slow | Reading cells in a loop: one `getValues()` |

---

## 13. Prompts (fill in, paste after this file)

**Build my page**
> I'm Member **[A/B]**. I own **[Apply.html + ApplyApi.gs / Home.html + HomeApi.gs + the payment view of Steps.html + StepsApi.gs (shared with Keene)]**. Using the context file above, build both files completely, following §3 (including every §3.4 must-have: Loader, I.R.I.S., PageTop, `call()`, account buttons), my spec in §9 and the §10 checklist. Current files: [paste]. Give full files, install steps, edge cases handled, the must-haves, the §8.4 responsive check, and a test plan.

**Fix a bug**
> I'm Member **[X]** on **[file]**. Expected: **[…]**. Actual: **[…]**. Error from Console/Executions: **[exact text]**. Files: [paste]. Explain the cause in 2–3 sentences and give the full fixed files. Don't touch shared files.

**Add a feature**
> Add **[feature]** to my page. Stay in my two files, reuse §4 helpers, keep existing behavior, keep the §3.4 must-haves, and list new edge cases.

**Review before I hand it in**
> Review my files against §3 (rules, security, must-haves), §5 (gotchas), §8 (responsiveness) and §10 (edge cases). List problems as severity, where, why, fix, then give the corrected full files.

**Make it responsive**
> Audit my page against §8 at 320, 360, 390, 768, 1024, 1440, landscape phone and 200% zoom. List every broken rule (number, element, why), then give the full fixed files and the §8.4 check.

**I'm stuck and new**
> Explain this code line by line in simple words, then tell me the exact next step to get it working on my `/dev` link: [paste].

## Logging and autosave notes (Oct 23 2026)
- **Activity tab:** submits, uploads, reports, every WARN / ERROR / CHANGE are always written, even in a rush (only verbose routine rows are capped at 40/min). Hand edits logged as CHANGE: Status / Requirements / Payment (bulk pastes: one row per applicant with the new value), MessageToApplicant (also pasted blocks), **every Settings value** (e.g. `setting ResultsReleased: FALSE → TRUE by …`) and the Admins tab. Draft saves and referral searches go to Executions (routine) unless `ActivityVerbose` is ticked; a failed one still gets a row.
- **Hidden decisions** also hide Payment, Requirements and PaymentProof (they read NONE) until `ResultsReleased`.
- **Apply autosave strip** (`#saveBar`): sticky at the top of the form, shows *saved on this device / saving / saved to your account · time / offline*, with a **Save now** button (forces a sync, at most one every 4 s).

## RecSec doc sync (Oct 23 2026)
- Apply follows the RecSec masterdoc (Reg Content tab): "What is LEADS?" (BRAND.hero.lede, also the hub) + the doc's consent wording; name as *Last name, First name*; essays say "3 to 5 sentences"; new **Environment** question (pick any, saved `A; B`; *No particular preference* stands alone). *First impression* (deleted in the doc) and *First overnight* (team decision) left the form; their columns stay for old rows.
- Game: after the passcode, **EYE SCAN REQUIRED** (`game_uploadEye`): a photo saved as `EYE_<ID>` in Settings › `EyeFolder` (made on the first upload), linked in the draft (server-side only) and then Applicants › `EyePhoto`. Filing is refused without it. The file screen shows the fee (Settings › `RegistrationFee` (total, default 4200) and `FeeLater` (default 200, for possible notarization; the rest is paid once accepted); `PrimerLink` optional). Feeds are stamped CHECKED; ● SESSION RECORDING shows during the search.
- Referrals: points = people who applied with your code + 1 if you used someone's code. The hub card shows points, the benefits, and the **first names** of who used your code (never their status).
- Status: any status can be set from any other; CONFIRMED still needs APPROVED + VERIFIED.

## Sound (Oct 23 2026)
- `Ambience.html` (shared): the background score, generated with Web Audio (no music files to license or host). Hub: drone, slow minor chords, music box; starts at the first tap (browsers need one), **Sound on/off** chip bottom-left, remembered per browser, paused while the results film plays. Game: drone, chords, heartbeat + creaks that get faster each room, silent before the knock, the quieter hub score after the passcode; the Game's mute button stops it.
- The knock and jumpscare are still the Drive MP3s (`GAME_SOUNDS` in GameApi.gs); the Executions log shows `knock ok, scare ok` when they load.

## Launch hardening (Oct 24 2026)
- Submit lock reads only ApplicantID, Email, IDNumber, ReferralCode, Status, ReferrerID (`apply_lockRows_`), not the whole tab; the ID-conflict log row is written after the lock.
- A new applicant's first Drafts row uses the document lock, not the script lock, so it never queues behind submits. `bump_`: shared counters use the document lock and let a request through when merely busy (soft caps); a person's own counter uses their user lock.
- Hub referral names/counts come from a 60 s cached map (`referralMap_`), cleared when someone files with a code.
- Accepting someone whose payment and requirements are already done (menu / review panel) auto-confirms, like a hand edit. Un-ticking consent also trashes the eye-scan photo.
- Pages: sound starts on click / touchend / key press (a touch's pointerdown doesn't unlock audio on phones); THE LEADS UP checks step 2 with the final rules and jumps back to the step holding an error; eye scan accepts `image/*` so iPhones send a JPEG.
- First-visit lookups: MemData has a cached email -> row index (`apply_memIndex_`, 1 h, cleared by an edit in MemData) and Drafts a 10-min one (`apply_draftIndex_`), plus a 5-min "no draft yet" marker per person. Load test (Oct 24, /dev, owner-only page): 0 failures; 100 simultaneous first visits ~4.6 s median, 150 ~4.2 s (max 7.2 s); 100 hub loads 1.6 s; 100 Apply loads 2.1 s; 30 submits at the same instant all filed (worst wait ~35 s with retries).
- `docs/go`: tapping Enter shows an "Opening your file" screen (staged messages, Try again after 25 s) while Google loads the portal. Dec 28 2026: the page is the observation room door from Loader.html, drawn on a canvas in its own script (if it fails, the page still works). Inside Messenger and the like the sign says NO ENTRY and the way out comes first; the account fixes are folded under "If Google won't open it" (`#fix` opens them). `?page=rooms`, `pay` and `reqs` change the button's words.

## Confirmation emails (Oct 24 2026)
- `ConfirmMail.gs`: after a LEADS submit (`apply_submit_`) and a THE LEADS UP registration (`preleads_submit_`), the person gets their answers by email (not the Game, not the eye scan). Two looks from the brand book's layouts, on purpose unlike the email blast: LEADS = **Case File / intake record** (white paper, dotted frames, ruled answer grid, red RECEIVED stamp, typed finding); THE LEADS UP = **Broadcast Card** (solid #000ff0 field, THIS IS NOT A TEST / SEAT RESERVED, white transcript, yellow button). Brand palette only, no images. Sent after the lock; a failure is a WARN `confirm_mail` row and never blocks the submit. Reply-to = Settings › ContactEmail; sender name = Settings › EventName.
- The LEADS email also points to the OPTIONAL requirements in the LEADS Facebook group (not required; they boost the chances of acceptance) (`LEADS_FB_GROUP_` in ConfirmMail.gs).
- Test: run `confirm_testEmails()` from the editor (owner only): sends both to you with sample answers.

## Recent behaviour notes (Oct 2026)

- **Game:** tapping an answer files it (no "Lock in" step); only open-text questions keep a Submit button. The screen darkens as each question's timer runs out (`#vignette`). There is no 2-minute search clock any more. The jumpscare plays the scare file at 30% volume (the noise layer carries it).
- **Watchlist rank** (`BRAND.rank`, `watchRank()` in Home.html + Game.html): a made-up rank (#3 to #97) picked from the Applicant ID, so it's the same everywhere. Decorative only; it means nothing about the application.
- **Home once applied** (`body.applied`): the pitch (tagline, lede), observation log, TV wall and the status card's Decision/Payment/Requirements row are hidden; the signal-light card carries that status. The referral count only shows once it's 1 or more.
- **No red-pen notes:** Apply's margin notes and Home's "pick carefully" scrap were removed; the Game debrief line is plain typed text.
- **Copy for these lives in Brand.gs:** `countdown.steps / alarms / pills`, `trackLabels` (never show raw NONE/PARTIAL), `signal`, `rank`, `preleadsBanner` (hidden after its `until` date and for confirmed campers).

## Security and privacy rules (Oct 2026 audit)

- **Never reveal why an ID or referral code can't be used.** Apply and Pre-LEADS give one message for "belongs to another member" and "already used", and the referral check says "unknown" for withdrawn owners too. Failed attempts are limited to 6 per account per hour (`bump_`), so nobody can probe who applied.
- **Rate limits go through `bump_(key, max, ttl)`** (Activity.gs): check-and-add under a short lock (the per-person lock for keys with an email, the script lock for shared ones), so parallel calls can't slip past. Used by uploads (5/day), reports (3 per 10 min per person, 150/day signed in, 30/day signed out, no screenshots from signed-out people) and `log_client`.
- **Referral counts:** the hub gets only how many applied with your code, never their statuses.
- **Drafts** are only stored once DataConsent is Y; unticking deletes them. `maintenance_daily` blanks drafts untouched for 30 days and deletes routine Activity rows older than 60 days (CHANGE rows are kept). Install it once: run `setup_dailyMaintenance` from the editor (it asks for the trigger permission).
- **Page views are logged without the email** (`who` = visitor); server calls still log the account so problems can be traced.
- **Pre-LEADS** has Settings `PreLeadsOpen`, `PreLeadsDeadline` (default Nov 5, 2026, 5 PM), `PreLeadsDate`, `PreLeadsTime`, `PreLeadsVenue`; rows are written by header name; it uses the same MemData ID ownership check as Apply.
- **Proof-of-payment folder:** only a folder the script owner owns is ever reused. Share it with the core team only, never "anyone with the link".

