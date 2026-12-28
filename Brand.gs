/**
 * Brand.gs  —  EVERYTHING that makes this portal "LEADS" lives here.
 *
 * To port the portal to another org/project:
 *   1. Copy the whole Apps Script project (or every .gs/.html file).
 *   2. Edit ONLY this file: names, copy, colors, fonts, effects.
 *   3. In the Sheet: Settings (event, deadlines, domains, contact, step switches), Requirements (one row per
 *      Google Form), Admins (core team emails). No other code changes needed.
 *
 * Rules:
 *   - Plain text only in copy fields (no HTML). It's escaped before showing.
 *   - Colors are any CSS color. Keep text readable on `bg` and `card`.
 *   - Fonts must exist on Google Fonts; update `googleFontsUrl` to match.
 *   - Keys in `statusCopy` must match STATUSES in Utils.gs. `modules` are the hub's cards (Home.html).
 */
/**
 * Who people can contact about portal problems (Home footer, Apply "closed" page, a few messages).
 * The live list is the Sheet: Settings > PortalContacts, one person per line as "Name | email" (Alt+Enter for a new
 * line inside the cell). This list is only the fallback for when that cell is blank or has no valid email.
 */
const PORTAL_CONTACTS = [
  { name: 'Keene Brigado', email: 'keene.xander.brigado@student.ateneo.edu' },
  { name: 'Kristen Chua', email: 'kristen.mikayla.chua@student.ateneo.edu' },
  { name: 'Lawrence Ng', email: 'lawrence.ng@student.ateneo.edu' }
];

/** Settings > PortalContacts parsed into [{ name, email }] (max 8), or PORTAL_CONTACTS if it is blank or unusable. */
function portalContacts_() {
  let raw = '';
  try { raw = String(getSetting_('PortalContacts') || ''); } catch (e) { raw = ''; }
  const out = [];
  raw.split(/[\n\r;]+/).forEach(function (line) {
    const m = line.match(/[^\s|,;<>()"']+@[^\s|,;<>()"']+\.[A-Za-z]{2,}/);
    if (!m || out.length >= 8) return;
    const name = line.replace(m[0], '').replace(/[|<>()\-\u2013\u2014:,]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    out.push({ name: name || m[0], email: m[0] });
  });
  return out.length ? out : PORTAL_CONTACTS;
}
/** "Keene Brigado (a@x), Kristen Chua (b@x) or Lawrence Ng (c@x)" for one-line messages. */
function contactsInline_(list) {
  list = (list || PORTAL_CONTACTS).map(function (c) { return c.name + ' (' + c.email + ')'; });
  return list.length > 1 ? list.slice(0, -1).join(', ') + ' or ' + list[list.length - 1] : list.join('');
}
function signInContactLine_(list) { return 'Still not working? Contact ' + contactsInline_(list) + ' and tell them what you see.'; }
function loadErrorLine_(list) {
  return "Something went wrong. The portal couldn't load your file. Reload the page. If it happens again, contact " + contactsInline_(list) + '.';
}

const BRAND = {
  /* ---------- identity ---------- */
  // Title: Eyes on LEADS. Theme: being watched, then seeing yourself.
  // Fears: being watched, feeling boxed in, failing. Mood: a surveillance case file, 1984-style.
  org: 'LEADS',
  contacts: PORTAL_CONTACTS,
  parentOrg: 'MEA',
  portalName: 'EYES ON LEADS',            // browser tab title
  logoText: 'Eyes on ',
  logoAccent: 'LEADS',                    // colored part after the logo

  /* ---------- home page copy ---------- */
  hero: {
    eyebrow: 'MEA leadership camp',       // shown as "<event> · <eyebrow> · applications open"
    kicker: 'Case file 26/27',            // yellow tape label above the headline
    headline: 'Eyes on LEADS',
    tagline: 'Someone is already watching. Apply anyway.',
    hint: 'About 10 minutes: the form, then a short assessment. One application per person. We will know if you try twice.',   // under the main button, before applying
    redact: [],                            // words in the lede shown as black bars until hovered or tapped (empty = off)
    // the project description (RecSec, Oct 2026): also shown at the top of the Apply form as "What is LEADS?"
    lede: "LEADS is MEA's flagship offsite leadership formation camp. Three days. Two nights. Away from the city. " +
          "Out of your comfort zone. People will watch you make the call and watch you grow. You'll let them watch.",
    poster: 'Act natural. Apply anyway.',  // the small line on the TV-wall poster
    // once Settings › ResultsReleased is ticked (Home.html swaps these in; nothing changes before)
    released: {
      tagline: 'The files are open.',
      blurb: 'Results are out. Sign in with your Ateneo account to read yours.',                // guests
      blurbNoFile: 'Results are out. There is no file under this account. If you applied with another one, switch to it.',   // signed in, no file
      poster: 'Results are in. Check your file.',
      closedBtn: 'Applications are closed',   // in place of the main button for people without a file
      closedNote: 'See you next year.'
    }
  },
  buttons: {
    apply: 'Start your application',
    applySignIn: 'Sign in to apply',          // the main button for guests
    signInResults: 'Sign in to read your file',   // the main button for guests once results are out
    applyWrongAccount: 'Switch to your Ateneo account',   // signed in, but not with an Ateneo account
    applyClosed: 'Applications are closed',
    status: 'Check my status',
    applied: 'You already applied',
    upload: 'Send requirements',
    pay: 'Send proof of payment',
    room: 'Book your room',
    admin: 'Open the Sheet',
    menu: 'Menu', closeMenu: 'Close',     // the top bar on phones
    signOut: 'Sign out',                  // signs out of Google in this browser, then back to the portal
    signIn: 'Sign in',
    switchAccount: 'Switch account'
  },
  countdown: {
    title: 'Time left to decide',
    closed: 'Applications are closed',
    closedText: 'The application window has ended.',
    tba: 'Deadline to be announced.',
    campLabel: 'Camp: ',                 // + the date. Camp start = Settings › CampStart, else the first date in EventDates
    campStarted: 'Camp is in session',
    campStartedText: 'You are on site. Look up.',
    // Home's deadline queue (Home.html): the nearest open step gets the big clock, the next one shows under it
    steps: {
      apply: { title: 'Time left to decide', kicker: '01 · APPLICATION' },
      pay:   { title: 'Proof of payment due', kicker: '02 · PAYMENT' },
      reqs:  { title: 'Requirements due', kicker: '03 · REQUIREMENTS' },
      camp:  { title: 'Camp starts in', kicker: 'CAMP', label: 'Camp: ', now: 'Camp is in session' },
      // results phase (Settings › ResultsReleased): each person's next date on their own timeline. Dates: Settings
      // GADate, RoomBookingOpens, WaitlistReplyBy, WaitlistPaymentBy (blank = skipped)
      ga:    { title: '1st General Assembly in', kicker: '04 · 1ST GA', label: '1st GA: ', now: 'The 1st GA is on' },
      room:  { title: 'Room booking opens in', kicker: '05 · ROOMS', label: 'Opens: ', now: 'Room booking is open' },
      waitReply: { title: 'Reply to stay on the waitlist', kicker: 'WAITLIST · REPLY' },
      waitPay:   { title: 'Payment due if a slot opens', kicker: 'IF A SLOT OPENS · PAY' }
    },
    resultsPill: 'results are out',     // the clock's pill for people without a file, after release
    acceptedPill: 'accepted',           // the camp countdown's pill for ACCEPTED (CONFIRMED keeps "confirmed camper")
    lockedPill: 'opens after payment',  // requirements deadline shown before their proof of payment is in
    waitlistTitle: 'On the waitlist',   // waitlisted, after the reply deadline
    waitlistText: 'If a slot opens, the core team emails you. You would pay by {date}.',
    waitlistTextNoDate: 'If a slot opens, the core team emails you.',
    deadline: 'Deadline: ',
    due: 'Due ',
    on: 'On ',                          // NEXT IN LINE for an event (1st GA, rooms, camp) instead of "Due"
    passed: 'Passed',
    stepClosed: ': deadline passed',    // a payment/requirements deadline went by (uploads still work, so not "closed")
    allClear: 'All steps cleared',
    allClearText: 'Your file is complete. Wait for the camp briefing.',
    confirmed: 'confirmed camper',
    reviewTitle: 'File under review',
    reviewText: "No deadline for you right now. We'll tell you when it's your move.",
    actionTitle: 'Your move',            // a step is open for them but has no deadline set
    actionText: 'No deadline set yet. Next: {step}.',
    waitingTitle: 'Proof received',      // they sent something; the core team is checking it
    waitingText: 'Waiting on the core team. Nothing to do yet.',
    applyOpen: 'applications open',
    applyClosedPill: 'applications closed',
    loading: 'loading',
    endedTitle: 'File closed',
    endedText: 'Observation concluded.',
    // I.R.I.S. as a deadline gets close ({step} = the step's title)
    alarms: {
      t72: ['thinking', '{step}: three days left.'],
      t48: ['thinking', '{step}: two days left. Just saying.'],
      t24: ['scared', '{step}: less than a day left.'],
      t12: ['scared', '{step}: under twelve hours. I am watching the clock with you.'],
      t3:  ['scared', '{step}: under three hours. Now would be good.']
    },
    pills: { t72: 'closing soon', t48: '48h left', t24: 'under 24h', t12: 'final hours', t3: 'under 3h', closed: 'overdue' }
  },

  // Words people see for the Sheet's track values (never show the raw NONE / PARTIAL)
  trackLabels: {
    payment: { NONE: 'not sent yet', SUBMITTED: 'being checked', VERIFIED: 'verified', REJECTED: 'needs a new proof' },
    requirements: { NONE: 'not sent yet', PARTIAL: 'partly sent', SUBMITTED: 'being checked', RETURNED: 'needs fixing', APPROVED: 'approved' }
  },

  // Watchlist rank: a made-up rank picked from the Applicant ID (same on every visit). Decorative only:
  // it never means anything about the application, so don't use it for decisions. {n} = the rank.
  rank: { line: 'Watchlist rank: #{n}', min: 3, max: 97 },

  // SUBJECT_STATUS.EXE signal lights on Home (progress_ states → words)
  signal: { done: 'done', action: 'your move', open: 'open', waiting: 'in review', locked: 'locked', stopped: 'closed' },
  // labels for the progress path + SUBJECT_STATUS.EXE rows (the same words in both places)
  path: { apply: 'Applied', review: 'Accepted', payment: 'Payment', requirements: 'Requirements', confirmed: 'Confirmed',
          waitlisted: 'Waitlisted', rejected: 'Not selected', withdrawn: 'Withdrawn' },
  door: 'Access granted. Book your room →',   // SUBJECT_STATUS.EXE, once room booking opens for a confirmed camper

  // Home: the "closes today" strip, and the one-time full-screen cards when the status changes. {id} = Applicant ID
  broadcast: {
    closingTop: 'This is a test of your timing',
    closingToday: 'Applications close today, ',   // + the time
    ACCEPTED: { top: 'This is not a test', big: 'Access granted', sub: 'Subject {id}, your file is ready. Next: pay, then send your requirements.', btn: 'Open my file' },
    CONFIRMED: { top: 'Broadcast', big: "You're in", sub: 'Camp confirmed. Please remain seated until then.', btn: 'Continue' }
  },

  // Pre-LEADS banner on Home. Hidden after `until` (Manila time) and for confirmed campers. Set show: false to hide it.
  preleadsBanner: {
    show: true,
    until: '2026-11-05T17:00:00+08:00',
    top: 'SPECIAL TRANSMISSION',
    title: 'THE LEADS UP // Nov 5',
    sub: '5:00–7:30 PM, Faura AVR',         // fallback: Settings › PreLeadsTime + PreLeadsVenue show instead when filled in
    link: 'Open the THE LEADS UP file →',
    popup: 'Registration is open until the file closes. Come see what it is about.',   // the once-a-day pop-up on Home (blank = no pop-up)
    later: 'Later'
  },

  /* ---------- Home extras for people who haven't applied yet (hidden once they have a file) ---------- */
  // FAQ: {dates} {venue} {contact} are filled from Settings. If a value a line needs is blank, `fallback` shows instead.
  // todo: true = the core team still has to write the answer; only admins see it (marked TODO) until then.
  faq: {
    show: false,   // the FAQ case files on Home (Nov 14 2026: hidden; applications are closed). true = show them again
    eyebrow: 'FAQ',
    title: 'Classified files',
    note: 'Open a file. We already read it.',
    venueFallback: 'Kasile Hills Nature Resort',
    items: [   // RecSec doc, App Portal Comments (Oct 2026)
      { q: 'Who can join LEADS? Do I need prior leadership experience to apply?', a: 'LEADS is open to all MEAns, regardless of batch, course, or experience. No prior leadership experience is needed. As long as you want to grow and develop your leadership, you can apply!' },
      { q: 'I attended LEADS before. Can I still apply as a participant?', a: 'Anyone who has previously participated in LEADS will not be able to join as a participant this year.' },
      { q: 'LEADS Offsite is over the weekend. Will I have time to work on my requirements there?', a: 'While it is possible to work on requirements during designated free times, we encourage participants to finish their requirements beforehand to minimize distractions and maximize immersion.' },
      { q: 'What if I have a late Friday class or Saturday class?', a: "We will be coordinating with your professors in the 2nd semester to make sure that you don't have to worry about cutting class to attend LEADS. For those with late Friday classes, there will be a late car that can accommodate you to bring you to the offsite event." },
      { q: 'Can I edit my application after I submit it?', a: "Not from the portal. If something's wrong, message any of the following people: {contacts}." }
    ]
  },
  // Quotes from past campers. sample: true = a placeholder: only the core team sees it (with a SAMPLE stamp), so
  // made-up quotes never reach applicants. Replace with real ones (with the camper's permission) and delete `sample`.
  // finding = the line under the quote (blank: "Fear of <fear>. Faced it anyway.")
  testimonials: {
    eyebrow: 'Intercepted transcripts',
    title: 'They applied too',
    findingLabel: 'FINDING: ',
    fallbackFinding: 'Came back changed.',
    tape: 'Transcript // ',
    develop: 'Develop the negative',
    items: [   // placeholders written for this portal, not real quotes yet: swap in real ones, then delete `sample`
      { quote: "I volunteered to lead our group's presentation mostly so I'd stop dreading it. My voice shook the whole time. Nobody cared. I'd do it again.", who: 'Camper', meta: 'LEADS 2025', fear: 'Public speaking', sample: true },
      { quote: "I spent the first night trying to say the right thing. By day two I gave up on that, and that's when people actually started talking to me.", who: 'Camper', meta: 'LEADS 2025', fear: 'Being judged', sample: true },
      { quote: 'When it was my turn to decide, the whole group went quiet. I picked wrong, we fixed it together, and honestly that was the best part of camp.', who: 'Camper', meta: 'LEADS 2025', fear: 'Making the call', sample: true }
    ]
  },
  ticker: [                               // warning-tape strip: [BIG WORD, small note]
    ['SOMEONE IS WATCHING', "it's just us"],
    ['SCOPOPHOBIA', 'fear of being stared at'],
    ['ATYCHIPHOBIA', 'fear of failing'],
    ['CLAUSTROPHOBIA', 'fear of being boxed in'],
    ['GLOSSOPHOBIA', 'fear of public speaking'],
    ['EYES ON LEADS', 'and on you'],
    ['DECIDOPHOBIA', 'fear of making the call'],
    ['I.R.I.S. IS WATCHING', 'say hi'],
    ['YOU BLINKED', "we didn't"],
    ['THE THIRD CAMERA', 'is not empty'],
    ['LAST SEEN', 'just now'],
    ['DO NOT TURN AROUND', 'it is fine. probably.']
  ],

  // added to the ticker once Settings › ResultsReleased is ticked
  tickerResults: [
    ['FILES OPENED', 'read yours'],
    ['RESULTS ARE IN', 'check your file'],
    ['OBSERVATION CONCLUDED', 'for now']
  ],

  /* ---------- the hub: one card per step, in order ---------- */
  hub: {
    sealed: 'Sealed',   // the tape across a locked step's evidence bag
    eyebrow: 'Your file // live',
    noteLabel: 'Note from the core team',   // above Applicants › MessageToApplicant on the status card
    title: 'What we have on you.',
    guestNote: 'Sign in with your Ateneo account to see your file.',
    noFileNote: 'No file on you yet. Start one above.',
    noFileReleased: 'No file under this account. Applications for this year are closed.',   // once results are out
    checking: 'Checking who you are…',
    signedIn: 'Signed in as ',
    signedOut: 'Not signed in',
    signOutTitle: 'Signs you out of Google in this browser, then back here to sign in with your Ateneo account.',
    applyOpen: 'Open now.',
    adminPreview: 'Core team view. Still locked for applicants.',   // a card only an Admins-tab account can open (progressFor_ in Utils.gs)
    applyDone: 'Filed. Your application is on record.',
    closedNote: 'This file is closed. There is nothing left to do here.',   // REJECTED / WITHDRAWN, once results are out
    previewBar: 'Core team preview // {id} // after results // read-only',    // ?viewas=… (home_viewAs)
    previewSample: ' // sample {status} {n} of {of}',                          // ?viewas=ACCEPTED (.2, .3 …): a sample person with that result
    // the core team's VIEW AS panel on Home (bottom left): look at Home as one person, or as a sample of each result
    viewAs: { title: 'VIEW AS', placeholder: 'APP-1234 or email', go: 'View', exit: 'Exit preview', prev: 'Prev', next: 'Next',
              chips: [['ACCEPTED', 'Accepted'], ['WAITLISTED', 'Waitlisted'], ['REJECTED', 'Rejected'], ['NOFILE', 'No file'], ['GUEST', 'Signed out']] },
    wrongAccount: 'Use your Ateneo account.',
    open: 'Open', view: 'View', start: 'Start',
    hi: 'Hi {name}. '
  },
  modules: {
    apply:   { n: '01', title: 'Apply',            fix: 'Register your information and perform an assessment. Max 10 mins.' },
    pay:     { n: '02', title: 'Confirm slot',     fix: "Once accepted, pay what you're due. Upload your proof, and move on to making it to the offsite event." },
    req:     { n: '03', title: 'Requirements',     fix: "Ready your documents and submit onsite. Let us know if you've submitted here." },
    ga:      { n: '04', title: '1st General Assembly', fix: 'Your first LEADS gathering. Attendance is required. How many are watching?' },
    room:    { n: '05', title: 'Room booking',     fix: 'Choose where you sleep, and choose wisely who you sleep with.' },
    sheet:   { n: '00', title: 'Core team',        fix: 'Decide, verify payments and tick PNF / DNU in the Participant Application Tracker: the portal follows it within a minute. Notes to applicants still go in the Sheet (LEADS → Open review panel).' }
  },
  /* ---------- FinAid discount: Apply's FinAid Scholar box, Settings › FinAidDiscount, fee_() in Utils.gs ---------- */
  // Shown on the Game fee note, the payment page and the confirmation email, only to applicants who ticked the box.
  // {now} = what they pay once accepted, {was} = that amount without the discount, {off} = the discount (numbers only, no ₱)
  finAid: {
    line: 'FinAid scholar: you pay ₱{now} instead of ₱{was} (₱{off} off).',
    verify: 'The core team will verify your FinAid status. If it can\'t be verified, the full fee applies.'
  },

  /* ---------- Steps.html: the pages after acceptance (?page=pay | reqs | ga | room) ---------- */
  steps: {
    qrMissing: 'QR unavailable right now. Message the core team for the payment details.',
    pay:  { n: '02', file: 'PAYMENT.EXE', title: 'Proof of payment',
            lead: 'Scan a code, pay the fee, then upload your proof. The core team checks it and marks it VERIFIED.',
            how: 'How to pay', qrTitle: 'Scan to pay', upTitle: 'Upload your proof',
            upHint: 'A screenshot or photo of the receipt that shows the amount, the date and the reference number. PNG, JPG or PDF, up to 8 MB.',
            // OHS clearance upload (Nov 15 2026): its own card on the payment page; saved to Settings › OHSFolder, link in Applicants › OHSClearance
            // the cutoff date itself is OHS_AFTER_ in StepsApi.gs: change both together
            ohs: { title: '03 // OHS Clearance',
                   question: 'Do you have an existing OHS Clearance dated 6 months before LEADS Offsite?',
                   lead: 'i.e. Have you had an OHS Checkup anytime after July 31, 2026?',
                   yes: 'Yes, I have one', no: "No, I don't have one",
                   yesLead: 'Upload a soft copy of that clearance.',
                   noNote: 'Noted. The core team will provide further details and updates about it.',
                   dateLabel: 'Date of your OHS checkup (on the clearance)', hint: 'A clear photo, screenshot or scan of the whole clearance. PNG, JPG or PDF, up to 8 MB.',
                   tooOld: 'That checkup is on or before July 31, 2026, so it does not count here. If you have no checkup after that date, choose No.',
                   choose: 'Choose Yes or No.', needFile: 'Attach your OHS clearance, or choose No.',
                   onFile: 'On file. Issued ', onFileTail: '. Attach a new file only to replace it.',
                   sumNo: 'None yet. Details to follow.',
                   nudge: 'One more thing: answer the OHS clearance question (section 03), then press Update details.' },
            // LeProg's question (Nov 14 2026), asked with the emergency contact; saved to Applicants › LastDayUpperclassmen
            lastDay: { title: '02 // Last Day on Earth',
                       lead: 'I.R.I.S. is taking over, and tomorrow is your last day on Earth.',
                       question: 'If you could plan out your perfect last day, who are the upperclassmen you would spend it with?',
                       hint: "Drop their first name and last name. Yes, it can be more than 1. No, they don't have to be in ME.",
                       tag: "After all, all eyes aren't just on you. They're on them, too.",
                       label: 'Upperclassmen (first and last names)', placeholder: 'e.g. Juan Dela Cruz, Maria Santos',
                       summary: 'Last day with', error: 'Name at least one upperclassman (first and last name).' },
            states: { NONE: 'No proof on file yet.', SUBMITTED: 'Proof received. Your requirements are open now. Upload again only if you sent the wrong file.',
                      VERIFIED: 'Verified. Your payment is on record. Requirements are next.', REJECTED: 'Your proof was not accepted. Check the details and upload a new one.' },
            sent: 'Proof received. It is in your file now.',
            // the amount slip on top of "How to pay" (numbers from fee_ in Utils.gs; {later} = pesos, no ₱)
            dueK: 'Amount due',
            track: ['Pay the fee', 'Send your proof', 'Verified'],   // the three tags above the cards
            // after a proof goes in: the receipt drops into the case folder, RECEIVED is stamped, then what happens next
            filed: { title: 'Evidence filed.', stamp: 'Received', exhibit: 'Exhibit 02 // proof of payment', tab: 'Case file',
                     log: 'Proof logged to {id} at {time}',
                     next: 'Your requirements are open now: get your PNF and D&U done. If anything is off with your payment, the core team will text you.',
                     button: 'Back to my file' } },
    reqs: { n: '03', file: 'REQUIREMENTS.EXE', title: 'Requirements',
            lead: 'Fill in every form below. Each one says what it needs. The core team marks your file APPROVED once everything is in.',
            empty: 'The forms are not posted yet. Check back here.',
            // Requirements tab rows with Link = onsite: handed in on paper; the applicant ticks the box once dropped off
            onsite: { box: 'I dropped this off onsite', saved: 'Saved. The core team will check the paper.', unsaved: 'Not saved. Try again.' },
            states: { NONE: 'Nothing received yet.', PARTIAL: 'Some of your forms are in. Finish the rest.', SUBMITTED: 'Everything is in. The core team is checking it.',
                      RETURNED: 'Something needs fixing. Check your email, then send it again.', APPROVED: 'Approved. Your requirements are complete.' } },
    ga:   { n: '04', file: 'ASSEMBLY.EXE', title: '1st GA',
            lead: 'Your first general assembly with the other campers. Attendance is noted.',
            button: 'Add to Google Calendar', noLink: 'Calendar link posted soon' },
    room: { n: '05', file: 'ROOMS.EXE', title: 'Room booking',
            lead: 'Where you will sleep at camp.',
            placeholder: 'Room booking is being set up. The core team will post the details here.' },
    locked: 'Access denied',
    guest: 'Sign in with your Ateneo account to open this file.',
    noFile: 'You have not applied yet. Start your application from the hub.',
    stopped: 'This file is closed.'
  },
  stateLabels: {                           // pill text on each hub card
    open: 'open', locked: 'locked', waiting: 'in review', action: 'your move', done: 'done', stopped: 'closed'
  },
  lockedWhy: {                             // shown on locked cards: lockedWhy[card + '_' + reason] first, then lockedWhy[reason]
    apply: 'Applications are closed.',
    accept: "Opens once you're accepted.",
    closed: 'Not open yet. Check back here.',
    pay: 'Opens once you send your proof of payment.',
    req: 'Opens once your requirements are approved.',
    link: 'Date not set yet. Check back here.',
    gaOpen: 'Date is set. Add it to your calendar.',
    roomOpen: 'Open now.',
    // results phase: locked cards say when they open ({date} from Settings)
    ga_tba: 'Date to be announced.',
    ga_date: '{date}. Calendar link soon.',              // Settings › GADate
    room_jan: 'Opens in January. Stay tuned.',
    room_date: 'Opens {date}. Stay tuned.',   // Settings › RoomBookingOpens
    room_desk: 'The front desk opens for everybody on {date}. A key from Room Call gets you in before that.',   // room call Sheet › OPEN_ALL_AT
    waitlist_pay: 'Opens if a slot frees up. You would pay by {date}.',   // Settings › WaitlistPaymentBy
    waitlist: 'Opens if a slot frees up.'
  },
  // results phase: the status card becomes the subject's case file; one typed FINDING under the stamp (none = no line)
  caseFile: {
    finding: { ACCEPTED: 'Cleared for transfer to Kasile Hills.', CONFIRMED: 'Cleared. Expected on site.',
               WAITLISTED: 'On hold. The file stays open.', WITHDRAWN: 'Withdrawn by the subject.' },
    findingLabel: 'Finding',
    exhibit: 'Exhibit A // CAM 03',
    next: { pay: 'Confirm my slot', form: 'Finish my form', ohs: 'Answer the OHS question', reqs: 'Send my requirements' }   // the big button: their first open step
  },
  // CAM 05 on Home (accepted people): the tag on whoever is on the camera. "Look closer" shows one found line, in turn.
  campFeed: {
    cam: 'REC // CAM 05', one: '1 PERSON', none: '0 PERSONS', look: 'Look closer at the person on the camera',
    found: ['There\'s nobody there. We left the light on for you, though.', 'There\'s nobody there. Your bed is already made.', 'There\'s nobody there now, and the door is open.']
  },
  /* ---------- the walk: all of Home for accepted people (#nw in Home.html). They're told they're almost there, they walk past
     five stops and more and more eyes, and what they reach is a cabin full of monitors that were on them the whole way. It ends
     at their own reflection, never on a threat.
     Each time line is [big, the words after it] and follows their name, so read them together: "Mika, you're almost there and
     there are 38 nights left." {n} = nights left on Manila's calendar. ---------- */
  nightWatch: {
    down: 'Keep walking', you: 'You', subject: 'SUBJECT {n}',
    status: { ACCEPTED: 'Accepted', CONFIRMED: 'Confirmed' },
    nights: ['You\'re almost there', 'and there are {n} nights left.'], last: ['You\'re almost there', 'and there\'s only one night left.'], today: ['You\'re almost there', 'because it\'s tonight.'],
    here: ['You\'re here', 'so try to get some sleep. We\'ll keep watch.'], over: ['You left', 'and we kept all the tapes.'], tba: ['You\'re almost there', 'and the dates will show up here once they\'re set.'],
    walk: 'Follow the path',
    path: 'Stay on the path',
    // under the heading: how many of the five stops are cleared (0 to 5)
    lit: ['There are five stops on the way, with a camera over each one. You haven\'t cleared any of them yet.', 'There are five stops on the way, with a camera over each one. You\'ve cleared the first.', 'There are five stops on the way, with a camera over each one. You\'ve cleared two.',
          'There are five stops on the way, with a camera over each one. You\'ve cleared three.', 'There are five stops on the way, with a camera over each one. You only have one left to clear.', 'You\'ve cleared all five stops. The cameras are still on, but that\'s just habit.'],
    stop: 'Stop {n} of 5', stamp: { on: 'Cleared', wait: 'Received' },
    why: { apply: 'We read all of it. That\'s how you got this far.', payIn: 'We checked your payment and it\'s in.', paySent: 'We have your proof and we\'re checking it now.',
           reqSent: 'We have your PNF and D&U and we\'re checking them now.', reqIn: 'Your PNF and D&U are approved.' },
    view: { apply: 'Read my application', pay: 'See my payment', req: 'See my requirements', ga: 'See the details', room: 'See my room' },
    more: 'What is this?', less: 'Put it away',
    // once they've walked it: every stop but the next one is a single line, and the path is shorter
    fold: { stop: 'Stop {n}', opens: 'Opens {date}', on: '{date}', later: 'Not open yet' }, long: 'Take the long way again',
    near: ['You\'re almost there', 'We know, we said that already. There\'s a cabin up ahead that isn\'t on any of our maps, and somebody left the door open.'],
    wall: 'We saw you coming',
    // what the big monitor noticed about their walk. Worked out on their own screen and never saved. {place} = one of phone, cabin, stop, trees
    tape: {
      cam: 'CAM 0{n}', over: 'END OF TAPE',
      took: 'It took you {time} to get here.', stopped: 'You stopped {place} for {time}, and we\'d love to know what you were looking at.',
      once: 'You turned back once, and then you kept going.', back: 'You turned back {n} times, and you still kept going.', never: 'You didn\'t turn around once.',
      still: 'We have the whole walk on tape.', fast: 'You came through so quickly that the tape is mostly a blur.',
      phone: 'by the phone', cabin: 'outside the cabin', stop: 'at stop {n}', trees: 'between the trees',
      second: 'one second', seconds: '{n} seconds', minute: 'one minute', minutes: '{n} minutes', and: ' and '
    },
    lights: 'There\'s one screen in here for each of the {n} people who got in, and the yellow one is yours.', counts: 'So far {paid} of you have paid, and {reqs} have sent the PNF and D&U.',
    allPaid: 'All of you have paid, and {reqs} of you have sent the PNF and D&U.', allIn: 'All of you have paid and sent the PNF and D&U, so we\'re just waiting for the day.',
    light: 'The yellow screen is yours. It\'s been on since we read your file.',
    glass: 'Do you see yourself?',
    end: 'You were never being hunted. You were being asked to look.',
    cut: 'The power went out for a second. One of you moved.',
    // what the flashlight (their pointer or finger) finds, in the order of HIDDEN in Home.html
    count: '{n} of {of} found.', foundAll: 'That\'s all seven. You know this path better than we do now.',
    found: ['Somebody put up a sign telling you to smile. You\'re on camera, so you may as well.', 'So this is CAM 05. It turns a little whenever you do.', 'Somebody carved the days into this tree, and then they stopped.',
            'That\'s a muddy handprint, about the same size as yours.', 'There are more people out here than the camera counted.', 'Somebody left their slippers beside the path, very neatly.', 'Your name is already over the door.']
  },
  /* ---------- the front desk, ?page=rooms (Rooms.html, RoomsApi.gs). {when} = Manila date and time ---------- */
  rooms: {
    file: 'FRONT_DESK.EXE', eyebrow: 'Room signups', title: 'The front desk',
    lead: 'This is where you pick your room for the Offsite. A few people get in early with a key from Room Call, and the desk opens to everybody after that.',
    codeTitle: 'Got a key?', codeText: 'Type the code from your key tag and hand it over. It only works once, so use it yourself.',
    codeLabel: 'The 8 characters on your key tag', hand: 'Hand it over', handing: 'Checking the book',
    waitTitle: 'No key?', waitText: 'You don\'t need one if you can wait. The desk opens to everybody on {when}.', waitTba: 'You don\'t need one if you can wait. The core team hasn\'t set the opening time yet, and it will show up here when they do.',
    short: 'A code has 8 characters, and this one is missing some.',
    unknown: 'That code isn\'t one of ours. Check it against your key tag and try again.',
    busy: 'There\'s a line at the desk. Your code is fine, so hand it over again in a moment.',
    slow: 'That\'s a lot of codes in a row. Give it ten minutes, then try again.',
    real: 'You\'re core team without a participant\'s file, so I didn\'t use up a real code. Turn REHEARSAL on in the room call Sheet to test this.',
    // several Google accounts in one browser: say which one this is before the key goes to it. help = the words that change in BRAND.signInHelp's pop-up
    as: 'You\'re signed in as {email}. Once you hand your key over, it only works for that account.', asLocked: 'You\'re signed in as {email}.', notMe: 'That\'s the wrong account', which: 'Help me sign in',
    help: { title: 'Which account is this?', linkLabel: 'Open the front desk with your school account', lead: 'The front desk only knows the Ateneo account you applied with. If you\'re signed in to several, Google sometimes picks another one. Keep hold of your key until you\'re back on the right account.' },
    cheatTitle: 'We\'ve had an eye on you.', cheatText: 'Somebody had already used that key by the time you handed it over. Maybe a friend passed it along and meant well, so there are no hard feelings. You\'ll still get a room, just a little after everybody else.',
    cheatWhen: 'Your turn comes on {when}.', cheatTba: 'Your new time will show up here once the core team sets it.', cheatHelp: 'If you think the desk got this wrong, message the core team and they\'ll look at the tape.',
    inTitle: { code: 'That\'s your key. Come on in.', open: 'The desk is open. Come on in.', late: 'There you are. Come on in.' },
    boardError: 'You\'re in, but the room board didn\'t load. Your spot is safe, so try again in a moment.',
    opening: 'It\'s time. Somebody is coming to the desk.',
    nofile: 'There\'s no application under this account. If you applied with your Ateneo account, come back with that one.',
    noteligible: 'Room signups are for participants, once results are out. If you\'ve been accepted and you still see this, message the core team.',
    closed: 'The front desk isn\'t set up yet. Come back in a few days.',
    peek: 'Core team: you\'re seeing what somebody without a key sees.', peekRehearsal: 'Rehearsal: this is the practice desk, with practice codes and times. Participants can\'t see it.', peekBoard: 'Look at the board anyway', peekIn: 'Core team: you\'re only looking, so nothing you do here is saved.',
    iris: { code: ['nervous', 'If you have a key, I would use it soon.'], cheat: ['wink', 'I saw that. I am not angry. I am only taking notes.'], in: ['happy', 'You are in. I have already checked under the beds.'], unknown: ['thinking', 'I looked twice. That key is not in the book.'] }
  },
  // Home's Room Call card: the bingo game that wins a key (renderRoomCall in Home.html). {when} = Manila date and time
  roomCall: {
    sign: 'Please remain seated',   // on the wall above the phone
    k: 'Room Call', soon: 'Your room phone rings on {when}.', tba: 'Your room phone is going to ring.', live: 'Your room phone is ringing.', over: 'The calls are over.', open: 'Room signups are open.',
    text: 'It\'s a live game. Circle the rooms that make up a key before the keys run out, and you get into room signups before everybody else. The link is yours alone.',
    textTba: 'It\'s a live game, and winning it gets you into room signups before everybody else. The time will show up here once it\'s set.',
    textLive: 'Pick up before the keys run out. If you\'re late you can still join.', textOver: 'If you won a key, take it to the front desk. Everybody else gets in on {when}.', textOverTba: 'If you won a key, take it to the front desk. Everybody else gets in a little later.', textOpen: 'You don\'t need a key anymore, so go and pick your room.', textMine: 'It\'s in the book. You can see it at the front desk whenever you like.',
    go: 'Open my line', goLive: 'Pick up', desk: 'Go to the front desk', have: 'I already have a code', sample: 'Preview: this opens a practice round, never their real link.',
    // the first screen of Home: what's next (renderNext). {left} = the countdown, {room} and {bed} come from the room board
    next: { soon: 'Your room phone rings in {left}.', over: 'If you won a key, take it to the front desk.', open: 'Room signups are open, so go and pick your room.',
            mine: 'You\'re in {room}, {bed}.', mineOnly: 'You\'re in {room}.', see: 'See my room',
            left: { days: '{n} days', day: 'one day', hours: '{n} hours', hour: 'one hour', minutes: '{n} minutes', minute: 'one minute', seconds: '{n} seconds', second: 'one second', and: ' and ' } }
  },

  /* ---------- Home, accepted people: the steps' three parts and the case file on the desk (campMoves, renderDossier in Home.html) ---------- */
  dossier: {
    tab: 'SUBJECT', briefTitle: 'Your case file', tba: 'To be announced', tally: 'There\'s one scratch for every night you have left.',
    subject: 'Subject', status: 'Status', when: 'Offsite', where: 'Where', stay: 'Stay', stayV: '3 days, 2 nights', covers: 'Covered', coversV: 'Accommodations, transportation, food and activities',
    finding: 'Finding', findingV: 'The subject knows we\'re watching and came anyway. We\'d like to see what they notice next.', hand: 'keep looking',
    items: {
      pay:   { t: 'Pay the fee and send your proof', done: 'We have it, and it\'s verified', wait: 'We have it and we\'re checking it', todo: 'Due {date}', todoNoDate: 'You can do this now' },
      form:  { t: 'Emergency contact and your last-day answer', done: 'It\'s in your file', todo: 'This goes in with your payment' },
      ohs:   { t: 'OHS clearance question', yes: 'It\'s in your file', no: 'We\'ll send you the details', todo: 'This one still needs an answer' },
      reqs:  { t: 'PNF and D&U' }
    }
  },

  // accepted people: the one line under the big button ({date} = Manila date and time)
  dueStrip: {
    pay: 'Your payment is due {date}.',
    payLate: 'Your payment was due {date}. If you still need to send it, message the core team.',
    payNoDate: 'Payment is open, so you can send your proof any time.',
    payClosed: 'Payment isn\'t open yet, so there\'s nothing you need to do.',
    payRejected: 'We couldn\'t accept your proof of payment. Please send a new one by {date}.',
    payRejectedNoDate: 'We couldn\'t accept your proof of payment. Please send a new one.',
    form: 'Your payment is in, and the form still has a question or two for you.',
    reqs: 'Your PNF and D&U are due {date}.',
    reqsLate: 'Your PNF and D&U were due {date}. If you still need to send them, message the core team.',
    reqsNoDate: 'Your PNF and D&U are next.',
    noneGa: 'You don\'t owe us anything right now. The 1st General Assembly is on {date}.',
    none: 'You don\'t owe us anything right now.'
  },
  // WAITLISTED status card, once results are out: reply by Settings › WaitlistReplyBy (to Settings › ContactEmail)
  waitlist: {
    reply: 'To keep your place, reply to the results email by {date}.',
    replyClosed: 'The reply window closed on {date}. If a slot opens, the core team emails you.',
    button: 'Reply by email',
    subject: 'Joining the LEADS 2627 waitlist ({id})',
    body: 'Yes, I would like to be included in the waitlist for LEADS 2627.\n\nName: {name}\nApplicant ID: {id}'
  },

  statusCopy: {
    'SUBMITTED':    'We got your application. Someone from the core team will read it soon.',
    'UNDER REVIEW': 'The core team is reading your file. Nothing to do yet. We will tell you when it is your move.',
    'WAITLISTED':   "You're on the waitlist. It does not guarantee a slot, but slots do open.",
    'ACCEPTED':     "You're accepted. We saw something in your file. Now show us what you do with it.",   // the steps are on the cards and the countdown; don't repeat them here
    'REJECTED':     "We're sorry. After a full assessment of this cycle's applicants, we cannot offer you a slot for LEADS 2627. Capacity is limited, and we could not accommodate everyone. Thank you for trusting us with your reflection.",   // the clock already says File closed / Observation concluded
    'CONFIRMED':    "You're in. See you at camp.",
    'WITHDRAWN':    'You withdrew. Your file is closed. Message the core team if you have questions.'
  },
  // themed pop-up for people stuck on the wrong Google account (Home + Apply). {url} = the portal link pinned to the school account
  signInHelp: {
    title: 'Access denied // wrong account',
    lead: "The portal can't see your Ateneo account. This usually happens when you're signed in to several Google accounts and Google picks the wrong one.",
    linkLabel: 'Open the portal with your school account',
    steps: [
      'Use the link above. It tells Google to use your student.ateneo.edu account.',
      'Still stuck? Open a private or incognito window (Ctrl+Shift+N, or Cmd+Shift+N on a Mac), paste the link, and sign in with only your Ateneo account.',
      'Or sign out of every Google account, then sign in with your Ateneo account first.',
      'On your phone? Open the link in your browser, not inside Messenger or Instagram.'
    ],
    contact: signInContactLine_(),
    close: 'Got it',
    trigger: 'Trouble signing in?'
  },

  // confirmation before "Sign out" / "Switch account" (Google signs you out of EVERY account in that browser)
  signOutConfirm: {
    title: 'Sign out of everything?',
    lead: "Signing out here signs you out of every Google account in this browser: Gmail, Drive, Classroom, all of them. You'll have to sign back in to each one.",
    tip: "Just on the wrong account? You don't need to sign out. The guide shows a link that opens the portal with your Ateneo account.",
    confirm: 'Sign out anyway',
    help: 'Fix my account instead',
    cancel: 'Cancel'
  },

  // "Report an issue" (every page: footer + top bar). Sends a case-file email to Settings > IssueEmail
  // (falls back to `to` below). Everything technical (page, browser, errors, account, status) is collected automatically.
  report: {
    to: 'keene.xander.brigado@student.ateneo.edu',
    button: 'Report an issue',
    title: 'Report an issue',
    lead: "Something broken, stuck or confusing? Tell us what happened. We also attach the technical details (page, browser, account, recent errors) automatically, so you don't have to.",
    categories: [
      "I can't sign in / it says I'm on the wrong account",
      'My details are wrong or the autofill is off',
      "The form won't submit or keeps showing errors",
      'My status or progress looks wrong',
      'A page is broken, blank or looks wrong',
      'A link or button does nothing',
      'Something else'
    ],
    labels: {
      category: 'What kind of problem is it?',
      what: 'What happened?',
      whatHint: 'Describe what you saw. Copy any error message word for word.',
      doing: 'What were you trying to do?',
      doingHint: 'e.g. "Submitting my application", "Opening the payment form".',
      steps: 'Steps to make it happen again (optional)',
      stepsHint: 'e.g. 1. Open Apply  2. Change my ID  3. Click Submit',
      when: 'When did it happen?',
      blocking: 'How bad is it?',
      contact: 'Where can we reach you?',
      contactHint: 'We reply here. Your Ateneo email is fine.',
      shot: 'Screenshot (optional)',
      shotHint: 'Big images are shrunk automatically.'
    },
    whenOptions: ['Just now', 'Earlier today', 'Yesterday or before', 'It happens every time'],
    blockingOptions: ["I can't continue at all", "I can continue but something's wrong", "Just a small thing"],
    send: 'Send report',
    cancel: 'Cancel',
    sending: 'Sending…',
    sent: "Report sent. Case {id}. We'll reply to {email} if we need anything else.",
    failed: "That didn't send. Try again, or contact {to} directly.",
    tooMany: "You've sent a few reports already. Give it a few minutes, or contact {to} directly.",
    // pop-up when the page hits an error (once per page load): asks before opening the report form
    errorTitle: 'Signal lost // something broke',
    errorLead: "Something went wrong on this page. Want to send a report to the core team? We'll include the error details so you don't have to explain the technical part.",
    errorYes: 'Yes, report it',
    errorNo: 'Not now'
  },

  // "Ask the core team" (every page: top bar + footer, next to Report an issue). Emails Settings › ContactEmail at once
  // (ReportApi.gs › ask_question); a reply goes straight back to the person who asked.
  ask: {
    button: 'Ask the core team',
    title: 'Ask the core team',
    lead: 'Type your question. It goes straight to the core team, and we reply to your email.',
    question: 'Your question',
    questionHint: 'One question is fine. More detail helps us answer faster.',
    contact: 'Where can we reply?',
    contactHint: 'Your Ateneo email is fine.',
    send: 'Send question',
    cancel: 'Cancel',
    sending: 'Sending…',
    sent: 'Sent. The core team has your question. We will reply to {email}.',
    doneStamp: 'Received',
    doneTitle: 'Question sent',
    doneText: 'The core team has it. We will reply to {email}.',
    doneRef: 'Ref no. {id}',
    another: 'Ask another',
    close: 'Close',
    failed: "That didn't send. Try again, or message the core team directly.",
    tooMany: "You've sent a few questions already. Give it a few minutes, or message the core team directly."
  },

  messages: {
    notSignedIn: "We can't see your Google account. Sign in with your Ateneo email, then reload this page.",
    wrongDomain: "Switch to your Ateneo account to apply. You're signed in as ",
    loadError: loadErrorLine_(),
    comingSoon: 'That page is still being built. Check back soon.'
  },
  /* ---------- referrals (Referrals.gs, Home card, Apply field) ---------- */
  referral: {
    label: 'Referral code',
    tag: '[WHO SENT YOU?]',
    hint: 'Optional. Type out the Name/Code of the person that referred you and pick it from the list. The applicant with the most referrals will get a ₱500 discount.',
    placeholder: 'Type 3+ letters, e.g. BEA',
    minLetters: 3,                          // suggestions only after this many letters (Referrals.gs REF_MIN_LETTERS)
    none: 'N/A: nobody referred me',
    noneChosen: 'No referral. That is fine.',
    found: 'Code {code} is on file.',
    notFound: "That code isn't on file. Pick one from the list, or choose N/A.",
    pick: 'Pick the code from the list, or choose N/A.',
    typeMore: 'Keep typing: 3 letters or more.',
    noMatch: 'No code starts with that. Check the spelling with whoever sent you.',
    slow: 'Too many searches. Wait a few minutes, or choose N/A.',
    offline: "Couldn't check codes right now. Try again in a moment.",
    prefilled: 'Filled in from the link you opened. Clear it if that\'s wrong.',
    unknown: "We couldn't find that referral code. Check it with whoever sent it, or leave it blank.",
    self: "That's your own code. Leave it blank, or use the code of whoever told you to apply.",
    inactive: "That referral code isn't active anymore. Leave it blank, or use someone else's.",
    cardTitle: 'REFERRALS.EXE',
    cardLead: 'Know someone who should be watched too? Send them your link, or tell them to type your code in the referral field of the form.',
    pointsLabel: 'Referral points',
    perks: [   // the benefits, for both sides of a referral
      'Each person who applies with your code: 1 point for you, the moment they apply. They don\'t need to be accepted.',
      'Applying with someone else\'s code: 1 point for you as well. They get theirs too.',
      'More points means an earlier pick at room booking, and other advantages at the camp itself.'
    ],
    usedTheirs: 'You applied with {code}\'s code: 1 point.',
    namesLabel: 'Used your code',
    noNames: 'Nobody has used your code yet. Send the link to whoever should be watched next.',
    copy: 'Copy my link',
    copied: 'Link copied',
    share: 'Share',
    shareText: 'Apply to LEADS with my code {code}: {link}',
    applied: 'applied with your code',
    closed: "Applications are closed, so your code can't bring anyone new in. Your count is final.",
    gameDone: 'Your referral code is {code}. Every person who applies with it earns you a point toward room booking and other advantages at camp. Send it to whoever should apply next.'
  },

  footer: {
    contactTitle: 'Portal issues? Contact any of the following people:',   // above the list in PORTAL_CONTACTS
    contact: 'Portal issues? Contact any of the following people:',
    contactEmail: 'Portal issues? Contact any of the following people:',
    privacy: 'We only use your info for LEADS, and only core team can see it (RA 10173).'
  },

  /* ---------- the mascot (Mascot.html): I.R.I.S., the little CRT with one eye, bottom-right corner ---------- */
  // I.R.I.S. = Inspection, Reconnaissance & Identification System. The portal's watcher (kindly, mostly).
  mascot: {
    show: true,
    name: 'I.R.I.S.',
    fullName: 'Inspection, Reconnaissance & Identification System',
    // I.R.I.S. is a pocket CRT television with an eye on its screen (Mascot.html). Voice = the brand book: deadpan, clinical, observant, intimate.
    // Second person, short declarative sentences, study vocabulary (file, subject, recorded, noted, observe).
    // Quiet and specific; every line ends on an invitation, never a threat. No exclamation marks, no emoji.
    // Errors and instructions stay plain: what happened, what to do.
    // Every line is [face, text]. Faces: 'nervous' 'happy' 'excited' 'sad' 'scared' 'wink' 'love' 'thinking'.
    colors: {                              // the status LED for each face (the on-screen word comes from Mascot.html)
      nervous:  '#FF2A2A',                 // REC: the default, steady watching
      scared:   '#FF2A2A',                 // ALERT (blinks fast)
      happy:    '#3DFF6E',                 // NOTED
      excited:  '#FFFF00',                 // MATCH
      sad:      '#6A6A6A',                 // IDLE (the head droops)
      wink:     '#EAEAEA',                 // SAVED
      love:     '#FFB347',                 // CLEARED: the one warm light (brand book: reveal phase)
      thinking: '#4D7CFF'                  // READING (the focus ring turns)
    },
    pageFace: {                            // resting face on each page (key = ?page= value)
      home: 'nervous',
      apply: 'thinking',
      game: 'nervous',
      pay: 'thinking', reqs: 'thinking', ga: 'happy', room: 'nervous', rooms: 'nervous'
    },
    hello: {                               // first line on each page
      home:  ['nervous', 'Camera 01 is on. You are being observed. Please continue as normal.'],
      apply: ['thinking', 'This is your intake file. Answer honestly. I am only taking notes.'],
      game:  ['nervous', 'Three feeds. Something is in one of them. Choose a camera when you are ready.'],
      pay:   ['thinking', 'Scan the code. Pay. Upload the proof. I will keep a copy in your file.'],
      reqs:  ['thinking', 'These are the forms we need from you. Fill in each one. Take your time. I will wait.'],
      ga:    ['happy', 'Your first assembly. Put it on your calendar. We will be counting heads.'],
      room:  ['nervous', 'Rooms are being arranged. You will not be sleeping alone.'],
      rooms: ['nervous', 'This is the front desk. Every key that crosses it goes in my book.']
    },
    locked: ['thinking', 'This door is still locked. I have already tried the handle for you.'],   // a step that isn't open yet (Steps.html)
    guest: ['thinking', "I can't see who you are. Sign in with your Ateneo account and I can find your file."],
    admin: ['wink', 'Core team detected. The Sheet is in the top bar.'],
    status: {                              // shown on Home once the applicant's status loads; the face stays after
      'SUBMITTED':    ['happy',    'File received. You are on record now. Please remain seated.'],
      'UNDER REVIEW': ['thinking', "Your file is open on someone's desk. Nothing to do yet. Breathe."],
      'WAITLISTED':   ['thinking', 'Waitlisted. Your file stays open. So does the door.'],
      'ACCEPTED':     ['excited',  'Subject cleared. Your file is ready.'],
      'REJECTED':     ['sad',      'Not this time. Take care of yourself out there.'],   // no promise to keep the file (the rejection email)
      'CONFIRMED':    ['love',     'Confirmed. We have been watching. We will see you at camp.'],
      'WITHDRAWN':    ['sad',      'You withdrew. Your file is closed. Message the core team if you have questions.']
    },
    tips: [                                // a random one each time someone taps I.R.I.S.
      ['nervous',  'When something breaks, my light turns red. Then I go back to watching.'],
      ['thinking', 'Write the fear essay as if no one is reading. Someone will. That is the point.'],
      ['nervous',  'The countdown is real. I watch it so you can stop watching it.'],
      ['thinking', "Use your Ateneo account. Otherwise I can't see you, and neither can your file."],
      ['happy',    'The essays do not need to be impressive. They need to be yours.'],
      ['wink',     'Everyone who applies is nervous. I have the footage.'],
      ['thinking', "Who are you when you're not performing? Take your time with that one."]
    ],
    back: ['nervous', 'You left for a while. Your file waited. Continue when you are ready.'],   // after leaving the tab
    error: ['scared', 'SIGNAL LOST. Something broke on our side. Reload the page. If it happens again, message the core team.'],
    // Apply page: I.R.I.S. records what you write and comments (also in red pen in the margin). One line at a time,
    // at most every ~7s, only after you pause or leave a field. Never blocks anything. {v} = what they typed.
    judge: {
      FullName:       [['thinking', 'Full name recorded. Subject identified.'], ['happy', 'Name on file. This is officially yours now.']],
      Nickname:       [['wink', '{v}. That is what we will call you at camp.'], ['thinking', '{v}. Noted for the name tag.']],
      IDNumber:       [['thinking', 'ID number recorded. Cross-referencing.']],
      IDNumberBad:    ['scared', "That ID doesn't look right. It should be exactly six digits."],
      Course:         [['thinking', '{v}. Added to your file.']],
      YearLevel:      { '1': ['excited', 'First year, applying early. That is worth noting.'], '4': ['thinking', 'Fourth year. One last camp. Noted.'], other: ['thinking', 'Year {v}. Noted.'] },
      Mobile:         [['thinking', 'Number recorded. It is only used for camp.']],
      MobileBad:      ['scared', 'That number looks off. It should be 11 digits starting with 09.'],
      Block:          [['thinking', 'Block {v}. Recorded.']],
      MBTI:           { I: ['thinking', '{v}. You notice more than you say. So do I.'],
                        E: ['happy', '{v}. You fill rooms. Camp has room.'],
                        other: ['thinking', '{v}. Filed under personality.'] },
      PastOrgs:       [['thinking', 'History recorded. Experience is a finding, not a requirement.'], ['happy', 'You have done this before. It shows.']],
      OffsiteAvailability: { Yes: ['happy', 'Available on camp dates. Your spot is held.'], No: ['thinking', 'Noted. If you are accepted, we will arrange something with you.'] },
      DataConsent:    { Y: ['happy', 'Consent recorded. Your file is used for LEADS and nothing else.'], N: ['scared', 'Without consent there is no file. Saying yes is required to apply.'] },
      // essays: said once each, when the answer reaches a decent length
      WhyParticipant:  [['thinking', 'Reason recorded. It sounds like you.'], ['happy', 'That is a real reason. It is going in your file.']],
      Environment:     [['thinking', 'Preference recorded. We will set the room up accordingly.'], ['happy', 'Noted. We will make space for that.']],
      TakesLeadership: [['thinking', 'Example recorded. You have done this before.'], ['happy', 'Specific. That is rare. Noted.']],
      FearLeadership:  [['sad', 'Thank you for writing that down. It stays in your file, and with us.'], ['thinking', 'Naming it is the hard part. Camp is for the rest.']],
      essayShort:     ['thinking', "At least 50 characters. Take your time. I'll wait."],
      essayOk:        [['thinking', 'Recording. Go on.'], ['happy', 'Noted. That one is going in your file.']],
      essayLong:      ['thinking', 'You are giving us a lot. We are reading all of it.'],
      cliche:         ['wink', 'Everyone writes "leadership". Write the thing only you would say.'],
      deleted:        ['thinking', 'You deleted that. It was a start. Try again.'],
      idle:           ['nervous', 'Still here. Take your time. The file stays open.'],
      errors:         ['scared', 'A few fields need a look. They are marked in red.'],
      // progress check every ~40s. {name} = their nickname/first name (or "you"), {done} = what they've filled in so far
      slow:           [['thinking', '{name}, {done} so far. No rush. I am still here.'], ['nervous', '{name}, {done}, and the camera is still running. Take the time you need.']],
      halfway:        ['happy', 'Halfway, {name}. The file is taking shape.'],
      allDone:        ['excited', 'Every field is filled. Read it once more. Then we observe.'],
      prefilled:      ['thinking', 'I pulled your details from the member list. Check them before you continue.']
    },
    afterError: 'sad',                     // resting face after an error (so I.R.I.S. doesn't stay red forever)
    hideLabel: 'Hide I.R.I.S.'
  },

  /* ---------- look ---------- */
  colors: {
    bg: '#0A0A0A',        // page background (a switched-off CRT)
    bgGlow: '#0010E0',    // CRT blue glow at the top
    card: '#141414',      // case files
    text: '#EAEAEA',
    muted: '#8C8C8C',     // photocopy grey
    primary: '#0010E0',   // button shadows (blue)
    soft: '#7A86FF',      // links on black (a readable blue)
    accent: '#FFFF00',    // warning-tape yellow: main button, labels, countdown
    accent2: '#E00000',   // red accents
    danger: '#FF2A2A',    // alarms, errors, the REC dot
    ok: '#EAEAEA',        // done = white
    fearText: '#FF2A2A',  // "FEAR //" line on cards
    fixText: '#EAEAEA'
  },
  fonts: {
    title: "'JetBrains Mono', ui-monospace, monospace",                 // the brand book's title font: the logo and page titles
    display: "'Anton', 'Archivo Narrow', 'Arial Narrow', sans-serif",   // condensed grotesque headlines
    kicker: "'JetBrains Mono', ui-monospace, monospace",                // the case-file label
    body: "'Inter', 'Arimo', system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
    os: "'VT323', 'Lucida Console', monospace",                         // 90s OS chrome: buttons, title bars, taskbar
    type: "'Special Elite', 'Courier New', monospace",                  // typewriter: case folders, stamps, scraps
    hand: "'Reenie Beanie', 'Comic Sans MS', cursive",                    // red-pen handwriting: margin notes on Apply
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;700&family=JetBrains+Mono:wght@400;700;800&family=Special+Elite&family=VT323&display=swap'
  },
  effects: {
    eyes: true,           // eyes in the background follow the pointer (Home); they stare harder when you stop moving
    searchlight: true,    // faint yellow light follows the pointer (Home)
    shiver: true,         // the case-file label glitches now and then
    interrupts: true      // Home: rare "signal interrupted" cutaways + the tagline briefly changes (off for reduced motion)
  },

  /* ---------- analog horror (Home): short, unsettling, never threatening or gory ---------- */
  horror: {
    lightsOn: 'CRT on',   // toggle label while the effects are on; clicking turns off grain, VHS band, flicker and cutaways (remembered per browser)
    lightsOff: 'CRT off', // label while the effects are off
    every: [28, 55],      // seconds between disturbances (random in this range)
    // full-screen static cutaway, about a second, so keep each one short. {name} = their first name (lines with it are
    // skipped for guests). The label above it reads "FEED INTERRUPTED // CAM 0X" (a random camera) and the time below.
    interrupts: [
      'YOU HESITATED.',
      'WE SAW THAT.',
      'STILL THERE, {name}?',
      "DON'T WORRY. WE'RE TAKING NOTES.",
      'OBSERVATION ONGOING.',
      'CAM 02 HAS A BETTER ANGLE.',
      'WE KNOW YOU\'RE NERVOUS, {name}.',
      'YOU CAN LOOK AWAY. WE WON\'T.',
      'WHY DID YOU STOP SCROLLING?',
      'THE LIGHTS ARE ON IN CAM 03.',
      'TURN AROUND, {name}. SLOWLY.'
    ],
    whispers: [           // the red tagline swaps to one of these for about 3 seconds
      'Everyone hesitates the first time.',
      'The deadline is watching too.',
      "Go on. Nobody's grading this part.",
      'You read that line twice.',
      "You're not the only one reading this.",
      "Don't scroll too fast. It follows.",
      "You've been on this page longer than you think.",
      'Something moved on CAM 02.'
    ],
    // random creepy moments on Home (every 10-22s, one at a time, off in CRT-off mode). {name} = first name; lines with it
    // are skipped for guests. All decorative: nothing here is real tracking, and nothing is gory.
    creep: {
      every: [10, 22],
      popups: [                // a little 90s alert window in a corner (never the bottom-right, that's I.R.I.S.)
        'CAM 02 has a better angle of you.',
        'A file was opened. It might be yours.',
        'There is someone else on CAM 04.',
        'Do you hear that too?',
        'We saved your spot, {name}.',
        'Movement detected near your door.',
        'Please stay where you are.',
        'You looked away. We noticed.'
      ],
      tabTitles: ['come back.', 'we can still see you', '(1) new message: turn around', 'where did you go, {name}?'],
      back: ['You were gone {s} seconds. We waited.', 'Welcome back. Nothing happened while you were gone. Probably.'],
      poster: ['WE SEE YOU', 'DO NOT LOOK BEHIND YOU', 'HELLO, {name}', 'STAY STILL'],
      hub: ['We have your file.', 'We kept a copy.', 'Your file has been opened.'],
      screens: ['I SEE YOU', 'BEHIND YOU', 'WAKE UP', 'CH 00', 'HELLO']   // static TVs briefly show one of these
    }
  }
};

/** CSS variables built from BRAND.colors / BRAND.fonts. Pages print it with <?!= brand_css_() ?> (private: scriptlets only) */
function brand_css_() {
  const c = BRAND.colors, f = BRAND.fonts;
  const clean = v => String(v).replace(/[<>{};]/g, '');
  const vars = {
    '--night': c.bg, '--night-glow': c.bgGlow, '--night-2': c.card, '--text': c.text, '--muted': c.muted,
    '--blue': c.primary, '--sky': c.soft, '--glow': c.accent, '--pink': c.accent2, '--danger': c.danger,
    '--ok': c.ok, '--fear-text': c.fearText, '--fix-text': c.fixText,
    '--display': f.display, '--title': f.title || f.display, '--kicker': f.kicker, '--body': f.body, '--mono': f.mono,
    '--os': f.os || f.mono, '--type': f.type || f.mono, '--hand': f.hand || f.type || f.mono
  };
  const body = Object.keys(vars).map(k => k + ':' + clean(vars[k])).join(';');
  const boot = typeof PAGE_BOOT_ !== 'undefined' && PAGE_BOOT_ ?   // the page's first data, fetched in doGet (Code.gs pageBoot_)
    '<script>window.__BOOT=' + JSON.stringify(PAGE_BOOT_).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + ';</script>' : '';
  return '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
         '<link rel="stylesheet" href="' + encodeURI(f.googleFontsUrl).replace(/"/g, '') + '">' +
         '<style>:root{' + body + '}</style>' + boot;
}

/** BRAND.mascot as JSON for Mascot.html (safe inside a <script> tag). Private: only scriptlets call it. */
function mascotJson_() {
  return JSON.stringify(BRAND.mascot || {}).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

/**
 * BRAND as JSON that's safe to drop inside a <script> tag. The report inbox (report.to) stays on the server:
 * pages get the public ContactEmail instead, for the "email us" fallback when a report can't be sent.
 */
function brand_json_() {
  let contact = '';
  try { contact = String(getSetting_('ContactEmail') || '').trim(); } catch (e) { /* Settings missing */ }
  const list = portalContacts_();   // Settings > PortalContacts, else the list at the top of this file
  const people = list.map(function (c) { return c.name + ' (' + c.email + ')'; }).join(', ');
  // FAQ answers can say {contacts}: filled with the same Settings > PortalContacts list as the footer
  const faq = Object.assign({}, BRAND.faq, { items: (BRAND.faq.items || []).map(function (it) {
    return Object.assign({}, it, { a: String(it.a).replace(/\{contacts\}/g, contactsInline_(list)) });
  }) });
  const out = Object.assign({}, BRAND, {
    contacts: list,
    faq: faq,
    report: Object.assign({}, BRAND.report, { to: people || contact }),
    signInHelp: Object.assign({}, BRAND.signInHelp, { contact: signInContactLine_(list) }),
    messages: Object.assign({}, BRAND.messages, { loadError: loadErrorLine_(list) })
  });
  return JSON.stringify(out).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}