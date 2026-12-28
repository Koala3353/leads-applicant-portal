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
function signInContactLine_(list) { return 'If it still isn\'t working, contact ' + contactsInline_(list) + ' and tell them what you see.'; }
function loadErrorLine_(list) {
  return "The portal couldn't load your file. Try reloading the page, and if it happens again, contact " + contactsInline_(list) + '.';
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
    hint: 'It takes about 10 minutes: a form, then a short assessment. You only get one application. We\'ll know if you try twice.',   // under the main button, before applying
    redact: [],                            // words in the lede shown as black bars until hovered or tapped (empty = off)
    // the project description (RecSec, Oct 2026): also shown at the top of the Apply form as "What is LEADS?"
    lede: "LEADS is MEA's flagship offsite leadership formation camp. Three days. Two nights. Away from the city. " +
          "Out of your comfort zone. People will watch you make the call and watch you grow. You'll let them watch.",
    poster: 'Act natural. Apply anyway.',  // the small line on the TV-wall poster
    // once Settings › ResultsReleased is ticked (Home.html swaps these in; nothing changes before)
    released: {
      tagline: 'The files are open.',
      blurb: 'Results are out. Sign in with your Ateneo account to read yours.',                // guests
      blurbNoFile: 'Results are out. There\'s no file under this account. If you applied with a different one, switch to that.',   // signed in, no file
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
    closedText: 'The application window has closed.',
    tba: 'The deadline hasn\'t been announced yet.',
    campLabel: 'Camp: ',                 // + the date. Camp start = Settings › CampStart, else the first date in EventDates
    campStarted: 'Camp is in session',
    campStartedText: 'You\'re on site. Look up.',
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
    waitlistText: 'If a slot opens, the core team will email you. You\'d need to pay by {date}.',
    waitlistTextNoDate: 'If a slot opens, the core team will email you.',
    deadline: 'Deadline: ',
    due: 'Due ',
    on: 'On ',                          // NEXT IN LINE for an event (1st GA, rooms, camp) instead of "Due"
    passed: 'Passed',
    stepClosed: ': deadline passed',    // a payment/requirements deadline went by (uploads still work, so not "closed")
    allClear: 'All steps cleared',
    allClearText: 'Your file is complete. The camp briefing is next.',
    confirmed: 'confirmed camper',
    reviewTitle: 'File under review',
    reviewText: "You don't have a deadline right now. We'll tell you when it's your move.",
    actionTitle: 'Your move',            // a step is open for them but has no deadline set
    actionText: 'Next up is {step}. There\'s no deadline for it yet.',
    waitingTitle: 'Proof received',      // they sent something; the core team is checking it
    waitingText: 'The core team is checking it. You don\'t need to do anything yet.',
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
      t12: ['scared', '{step}: under twelve hours. I\'m watching the clock with you.'],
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
  door: 'You\'re cleared to book your room →',   // SUBJECT_STATUS.EXE, once room booking opens for a confirmed camper

  // Home: the "closes today" strip, and the one-time full-screen cards when the status changes. {id} = Applicant ID
  broadcast: {
    closingTop: 'This is a test of your timing',
    closingToday: 'Applications close today, ',   // + the time
    ACCEPTED: { top: 'This is not a test', big: 'Access granted', sub: 'Subject {id}, your file is ready. Pay first, then send us your requirements.', btn: 'Open my file' },
    CONFIRMED: { top: 'Broadcast', big: "You're in", sub: 'Your place at camp is confirmed. Please remain seated.', btn: 'Continue' }
  },

  // Pre-LEADS banner on Home. Hidden after `until` (Manila time) and for confirmed campers. Set show: false to hide it.
  preleadsBanner: {
    show: true,
    until: '2026-11-05T17:00:00+08:00',
    top: 'SPECIAL TRANSMISSION',
    title: 'THE LEADS UP // Nov 5',
    sub: '5:00–7:30 PM, Faura AVR',         // fallback: Settings › PreLeadsTime + PreLeadsVenue show instead when filled in
    link: 'Open THE LEADS UP file →',
    popup: 'Registration is still open. Come and see what it\'s about.',   // the once-a-day pop-up on Home (blank = no pop-up)
    later: 'Later'
  },

  /* ---------- Home extras for people who haven't applied yet (hidden once they have a file) ---------- */
  // FAQ: {dates} {venue} {contact} are filled from Settings. If a value a line needs is blank, `fallback` shows instead.
  // todo: true = the core team still has to write the answer; only admins see it (marked TODO) until then.
  faq: {
    show: false,   // the FAQ case files on Home (Nov 14 2026: hidden; applications are closed). true = show them again
    eyebrow: 'FAQ',
    title: 'Classified files',
    note: 'Open a file. We\'ve already read them all.',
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
    noFileNote: 'We don\'t have a file on you yet. You can start one above.',
    noFileReleased: 'There\'s no file under this account. Applications are closed for this year.',   // once results are out
    checking: 'Checking who you are…',
    signedIn: 'Signed in as ',
    signedOut: 'Not signed in',
    signOutTitle: 'This signs you out of Google in this browser, then brings you back here to sign in with your Ateneo account.',
    applyOpen: 'Open now.',
    adminPreview: 'Core team view. This is still locked for applicants.',   // a card only an Admins-tab account can open (progressFor_ in Utils.gs)
    applyDone: 'Your application is on file.',
    closedNote: 'This file is closed. There\'s nothing left to do here.',   // REJECTED / WITHDRAWN, once results are out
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
    apply:   { n: '01', title: 'Apply',            fix: 'Fill in a form and take a short assessment. It takes about 10 minutes.' },
    pay:     { n: '02', title: 'Confirm slot',     fix: "Once you're accepted, pay the fee and upload your proof. That's how you confirm your slot for the Offsite." },
    req:     { n: '03', title: 'Requirements',     fix: 'Get your documents ready and hand them in onsite. Tell us here once you\'ve done it.' },
    ga:      { n: '04', title: '1st General Assembly', fix: 'This is your first LEADS gathering. Attendance is required. Count how many of them are watching.' },
    room:    { n: '05', title: 'Room booking',     fix: 'Choose where you sleep, and choose your roommates wisely.' },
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
    qrMissing: 'The QR code isn\'t loading right now. Message the core team for the payment details.',
    pay:  { n: '02', file: 'PAYMENT.EXE', title: 'Proof of payment',
            lead: 'Scan a code, pay the fee, then upload your proof. Once the core team has checked it, you\'ll see VERIFIED here.',
            how: 'How to pay', qrTitle: 'Scan to pay', upTitle: 'Upload your proof',
            upHint: 'A screenshot or photo of the receipt that shows the amount, the date and the reference number. PNG, JPG or PDF, up to 8 MB.',
            // OHS clearance upload (Nov 15 2026): its own card on the payment page; saved to Settings › OHSFolder, link in Applicants › OHSClearance
            // the cutoff date itself is OHS_AFTER_ in StepsApi.gs: change both together
            ohs: { title: '03 // OHS Clearance',
                   question: 'Do you have an existing OHS Clearance dated 6 months before LEADS Offsite?',
                   lead: 'i.e. Have you had an OHS Checkup anytime after July 31, 2026?',
                   yes: 'Yes, I have one', no: "No, I don't have one",
                   yesLead: 'Upload a soft copy of that clearance.',
                   noNote: 'That\'s all right. The core team will let you know what to do about it.',
                   dateLabel: 'Date of your OHS checkup (on the clearance)', hint: 'A clear photo, screenshot or scan of the whole clearance. PNG, JPG or PDF, up to 8 MB.',
                   tooOld: 'That checkup was on or before July 31, 2026, so it doesn\'t count here. If you haven\'t had one since then, choose No.',
                   choose: 'Choose Yes or No.', needFile: 'Attach your OHS clearance, or choose No.',
                   onFile: 'We have it, issued ', onFileTail: '. You only need to attach a new file if you want to replace it.',
                   sumNo: 'None yet. The core team will send details.',
                   nudge: 'There\'s one more thing. Answer the OHS clearance question in section 03, then press Update details.' },
            // LeProg's question (Nov 14 2026), asked with the emergency contact; saved to Applicants › LastDayUpperclassmen
            lastDay: { title: '02 // Last Day on Earth',
                       lead: 'I.R.I.S. is taking over, and tomorrow is your last day on Earth.',
                       question: 'If you could plan out your perfect last day, who are the upperclassmen you would spend it with?',
                       hint: "Drop their first name and last name. Yes, it can be more than 1. No, they don't have to be in ME.",
                       tag: "After all, all eyes aren't just on you. They're on them, too.",
                       label: 'Upperclassmen (first and last names)', placeholder: 'e.g. Juan Dela Cruz, Maria Santos',
                       summary: 'Last day with', error: 'Name at least one upperclassman (first and last name).' },
            states: { NONE: 'We don\'t have your proof yet.', SUBMITTED: 'We have your proof. Your requirements are open now. You only need to upload again if you sent the wrong file.',
                      VERIFIED: 'Your payment is verified. Your requirements are next.', REJECTED: 'We couldn\'t accept your proof. Check the details and upload a new one.' },
            sent: 'We have your proof. It\'s in your file now.',
            // the amount slip on top of "How to pay" (numbers from fee_ in Utils.gs; {later} = pesos, no ₱)
            dueK: 'Amount due',
            track: ['Pay the fee', 'Send your proof', 'Verified'],   // the three tags above the cards
            // after a proof goes in: the receipt drops into the case folder, RECEIVED is stamped, then what happens next
            filed: { title: 'Evidence filed.', stamp: 'Received', exhibit: 'Exhibit 02 // proof of payment', tab: 'Case file',
                     log: 'Proof logged to {id} at {time}',
                     next: 'Your requirements are open now. You can start on your PNF and D&U. If anything\'s off with your payment, the core team will text you.',
                     button: 'Back to my file' } },
    reqs: { n: '03', file: 'REQUIREMENTS.EXE', title: 'Requirements',
            lead: 'Fill in every form below. Each one tells you what it needs. Your file will say APPROVED once the core team has checked everything.',
            empty: 'The forms aren\'t up yet. They\'ll be posted here.',
            // Requirements tab rows with Link = onsite: handed in on paper; the applicant ticks the box once dropped off
            onsite: { box: 'I dropped this off onsite', saved: 'Saved. The core team will check the paper copy.', unsaved: 'That didn\'t save. Try again.' },
            states: { NONE: 'We haven\'t received anything yet.', PARTIAL: 'Some of your forms are in. We still need the rest.', SUBMITTED: 'Everything\'s in. The core team is checking it.',
                      RETURNED: 'Something needs fixing. Check your email to see what it is, then send it again.', APPROVED: 'Your requirements are complete and approved.' } },
    ga:   { n: '04', file: 'ASSEMBLY.EXE', title: '1st GA',
            lead: 'This is your first general assembly with the other campers. We\'ll be noting who comes.',
            button: 'Add to Google Calendar', noLink: 'Calendar link coming soon' },
    room: { n: '05', file: 'ROOMS.EXE', title: 'Room booking',
            lead: 'This is where you\'ll pick your room for camp.',
            placeholder: 'Room booking is still being set up. The details will be here when it\'s ready.' },
    locked: 'Access denied',
    guest: 'Sign in with your Ateneo account to open this file.',
    noFile: 'You haven\'t applied yet. You can start your application from the hub.',
    stopped: 'This file is closed.'
  },
  stateLabels: {                           // pill text on each hub card
    open: 'open', locked: 'locked', waiting: 'in review', action: 'your move', done: 'done', stopped: 'closed'
  },
  lockedWhy: {                             // shown on locked cards: lockedWhy[card + '_' + reason] first, then lockedWhy[reason]
    apply: 'Applications are closed.',
    accept: "Opens once you're accepted.",
    closed: 'This isn\'t open yet.',
    pay: 'Opens once you send your proof of payment.',
    req: 'Opens once your requirements are approved.',
    link: 'The date isn\'t set yet. It\'ll show up here.',
    gaOpen: 'The date\'s set. Add it to your calendar.',
    roomOpen: 'Open now.',
    // results phase: locked cards say when they open ({date} from Settings)
    ga_tba: 'The date hasn\'t been announced yet.',
    ga_date: 'It\'s on {date}. The calendar link will be here soon.',              // Settings › GADate
    room_jan: 'Opens in January.',
    room_date: 'Opens {date}.',   // Settings › RoomBookingOpens
    room_desk: 'The front desk opens for everybody on {date}. A key from Room Call gets you in before that.',   // room call Sheet › OPEN_ALL_AT
    waitlist_pay: 'Opens if a slot frees up. You\'d need to pay by {date}.',   // Settings › WaitlistPaymentBy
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
     five stops and more and more eyes, and they reach a hotel. I.R.I.S. is the television on the front desk, and tells them to take a number and have a seat:
     that's Room Call (BRAND.roomCall). Behind the desk are the monitors that were on them the whole way, and their file.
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
    lit: ['There are five stops between you and your room, with a camera over each one. You haven\'t cleared any of them yet.', 'There are five stops between you and your room, with a camera over each one. You\'ve cleared the first.', 'There are five stops between you and your room, with a camera over each one. You\'ve cleared two.',
          'There are five stops between you and your room, with a camera over each one. You\'ve cleared three.', 'There are five stops between you and your room, with a camera over each one. You only have one left to clear.', 'You\'ve cleared all five stops. The cameras are still on, but that\'s just habit.'],
    stop: 'Stop {n} of 5', stamp: { on: 'Cleared', wait: 'Received' },
    why: { apply: 'We read all of it. That\'s how you got this far.', payIn: 'We checked your payment and it\'s in.', paySent: 'We have your proof and we\'re checking it now.',
           reqSent: 'We have your PNF and D&U and we\'re checking them now.', reqIn: 'Your PNF and D&U are approved.' },
    view: { apply: 'Read my application', pay: 'See my payment', req: 'See my requirements', ga: 'See the details', room: 'See my room' },
    more: 'What is this?', less: 'Put it away',
    // once they've walked it: every stop but the next one is a single line, and the path is shorter
    fold: { stop: 'Stop {n}', opens: 'Opens {date}', on: '{date}', later: 'Not open yet' }, long: 'Take the long way again',
    near: ['You\'re almost there', 'We know, we said that already. This time we mean it. You won\'t find this building on a map. It has a hundred rooms, and one of them is yours.'],
    wall: 'We saw you coming',
    // what the big monitor noticed about their walk. Worked out on their own screen and never saved. {place} = one of hotel, stop, trees
    tape: {
      cam: 'CAM 0{n}', over: 'END OF TAPE',
      took: 'It took you {time} to get here.', stopped: 'You stopped {place} for {time}, and we\'d love to know what you were looking at.',
      once: 'You turned back once, and then you kept going.', back: 'You turned back {n} times, and you still kept going.', never: 'You didn\'t turn around once.',
      still: 'We have the whole walk on tape.', fast: 'You came through so quickly that the tape is mostly a blur.',
      hotel: 'outside the front doors', stop: 'at stop {n}', trees: 'between the trees',
      second: 'one second', seconds: '{n} seconds', minute: 'one minute', minutes: '{n} minutes', and: ' and '
    },
    lights: 'There\'s one screen in here for each of the {n} people who got in, and the yellow one is yours.', counts: 'So far {paid} of you have paid, and {reqs} have sent the PNF and D&U.',
    allPaid: 'All of you have paid, and {reqs} of you have sent the PNF and D&U.', allIn: 'All of you have paid and sent the PNF and D&U, so we\'re just waiting for the day.',
    light: 'The yellow screen is yours. It\'s been on since we read your file.',
    // the very last line, under their file
    bye: { day: 'That\'s your whole file. We\'ll see you on {date}.', today: 'That\'s your whole file. We\'ll see you tonight.', over: 'That\'s your whole file. Thank you for coming.', tba: 'That\'s your whole file. We\'ll see you soon.' },
    cut: 'The power went out for a second. One of you moved.',
    // what the flashlight (their pointer or finger) finds, in the order of HIDDEN in Home.html
    count: '{n} of {of} found.', foundAll: 'That\'s all seven. You know this path better than we do now.',
    found: ['Somebody put up a sign telling you to smile. You\'re on camera, so you may as well.', 'So this is CAM 05. It turns a little whenever you do.', 'Somebody carved the days into this tree, and then they stopped.',
            'That\'s a muddy handprint, about the same size as yours.', 'There are more people out here than the camera counted.', 'Somebody left their slippers beside the path, very neatly.', 'Your name is already over the door.']
  },
  /* ---------- the front desk, ?page=rooms (Rooms.html, RoomsApi.gs). {when} = Manila date and time ---------- */
  rooms: {
    file: 'FRONT_DESK.EXE', eyebrow: 'Room signups', title: 'The front desk',
    lead: 'You\'re back in the lobby. This is where you pick your room for the Offsite. If you helped me reconnect the rooms and won a key, you get in early. The desk opens to everybody after that.',
    codeTitle: 'Got a key?', codeText: 'Type the code from your key tag and hand it over. It only works once, for whoever uses it first.',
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
    iris: { code: ['nervous', 'You\'re back. If you won a key, hand it over and I\'ll get the book. If you didn\'t, have a seat until the desk opens.'], cheat: ['wink', 'I saw that. I\'ve made a small note in your file.'], in: ['happy', 'The book\'s open and the locks are working again. I\'ve already checked under the beds.'], unknown: ['thinking', 'I looked twice. That key isn\'t in the book.'] }
  },
  // Home's Room Call card: the bingo game that wins a key (renderRoomCall in Home.html). {when} = Manila date and time
  roomCall: {
    sign: 'Please remain seated',   // on the wall above the phone
    // what I.R.I.S. says from the front desk, and the roll of numbers
    who: 'I.R.I.S., front desk',
    says: { soon: 'There you are. I have a room for you, but the network is down and every lock in the building runs on it. I need your help to get it back up. Take a number and have a seat.', live: 'That\'s me calling. The lines are coming back up. Pick up the phone.', over: 'The network\'s back up, and I\'ve hung up for the night. If you won a key, bring it to the front desk.', open: 'You don\'t need a number anymore. The front desk is open, so go and pick your room.', mine: 'You\'re already in my book. You can still have a seat.' },
    pull: 'Take a number', number: 'YOUR NUMBER', numberNote: 'It\'s your subject number. Every phone rings at the same time, so nobody\'s ahead of you.',
    k: 'Room Call', soon: 'Your room phone rings on {when}.', tba: 'Your room phone is going to ring.', live: 'Your room phone is ringing.', over: 'The calls are over.', open: 'Room signups are open.',
    text: 'It\'s a live game of bingo. I read out each room as its line comes back, and you connect the ones on your floor plan. Connect a whole key and I\'ll give you one. You pick your room before everybody else. The link is yours alone.',
    textTba: 'It\'s a live game of bingo over the phone. You help me reconnect the rooms. If you win a key, you pick your room before everybody else. The time will show up here once it\'s set.',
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
    reqsLate: 'Your PNF and D&U were due {date}. If you still need to hand them in, message the core team.',
    reqsNoDate: 'Your PNF and D&U are next.',
    noneGa: 'You don\'t owe us anything right now. The 1st General Assembly is on {date}.',
    none: 'You don\'t owe us anything right now.'
  },
  // WAITLISTED status card, once results are out: reply by Settings › WaitlistReplyBy (to Settings › ContactEmail)
  waitlist: {
    reply: 'To keep your place, reply to the results email by {date}.',
    replyClosed: 'Replies closed on {date}. If a slot opens, the core team will email you.',
    button: 'Reply by email',
    subject: 'Joining the LEADS 2627 waitlist ({id})',
    body: 'Yes, I would like to be included in the waitlist for LEADS 2627.\n\nName: {name}\nApplicant ID: {id}'
  },

  statusCopy: {
    'SUBMITTED':    'We got your application. Someone from the core team will read it soon.',
    'UNDER REVIEW': 'The core team is reading your file. There\'s nothing to do yet. We\'ll tell you when it\'s your move.',
    'WAITLISTED':   "You're on the waitlist. That doesn't guarantee you a slot, but they do open up.",
    'ACCEPTED':     'You\'re accepted. We read your whole file. Now we\'d like to meet the person who wrote it.',   // the steps are on the cards and the countdown; don't repeat them here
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
      'If that doesn\'t work, open a private or incognito window (Ctrl+Shift+N, or Cmd+Shift+N on a Mac), paste the link, and sign in with only your Ateneo account.',
      'You can also sign out of every Google account, then sign in with your Ateneo account first.',
      'If you\'re on your phone, open the link in your browser instead of inside Messenger or Instagram.'
    ],
    contact: signInContactLine_(),
    close: 'Got it',
    trigger: 'Trouble signing in?'
  },

  // confirmation before "Sign out" / "Switch account" (Google signs you out of EVERY account in that browser)
  signOutConfirm: {
    title: 'Sign out of everything?',
    lead: "Signing out here signs you out of every Google account in this browser: Gmail, Drive, Classroom, all of them. You'll have to sign back in to each one.",
    tip: "If you're only on the wrong account, you don't need to sign out. The guide has a link that opens the portal with your Ateneo account.",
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
    lead: "If something's broken, stuck or confusing, tell us what happened. We'll attach the technical details (page, browser, account, recent errors) for you.",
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
      contactHint: 'This is where we\'ll reply. Your Ateneo email is fine.',
      shot: 'Screenshot (optional)',
      shotHint: 'Big images are shrunk automatically.'
    },
    whenOptions: ['Just now', 'Earlier today', 'Yesterday or before', 'It happens every time'],
    blockingOptions: ["I can't continue at all", "I can continue but something's wrong", "Just a small thing"],
    send: 'Send report',
    cancel: 'Cancel',
    sending: 'Sending…',
    sent: 'We have your report. It\'s case {id}. We\'ll reply to {email} if we need anything else.',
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
    memoTo: 'To', memoToVal: 'The core team',
    topic: 'It\'s about',
    topics: ['My status', 'Payment', 'Requirements', 'The Offsite', 'Rooms', 'Something else'],   // optional; ask_question only accepts these
    question: 'Your question',
    placeholder: 'Type it here. A person will read it.',
    replyTo: 'We\'ll reply to',
    change: 'Change',
    contact: 'Reply to this email',
    left: '{n} characters left',
    draft: 'We kept what you were typing.',
    send: 'Send question',
    cancel: 'Cancel',
    sending: 'Sending…',
    needQuestion: 'Type your question first.',
    needEmail: 'Add an email we can reply to.',
    doneStamp: 'Received',
    doneTitle: 'We have your question',
    doneText: 'It\'s with the core team now. We\'ll reply to {email}.',
    doneCopy: 'There\'s a copy in your inbox at {email}.',
    doneRef: 'Ref no. {id}',
    another: 'Ask another',
    close: 'Close',
    failed: "That didn't send. Your question is still here. Try again, or message the core team directly.",
    tooMany: "You've sent a few questions already. Give it a few minutes, or message the core team directly.",
    // the receipt that goes to the person who asked (ask_receipt_, ReportApi.gs)
    mail: {
      subject: 'We have your question · {id}',
      preheader: 'It\'s with the core team now. Here\'s your copy.',
      tagline: 'YOUR QUESTION IS ON FILE.',
      hello: 'We have your question, {nick}.', helloNoName: 'We have your question.',
      lead: 'It\'s with the core team now. We\'ll reply to {email}.',
      asked: 'What you asked',
      more: 'If you think of something else, reply to this email. It goes to the core team too.',
      closing: 'Please remain seated.'
    }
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
    noneChosen: 'No referral. That\'s fine.',
    found: 'Code {code} is on file.',
    notFound: "That code isn't on file. Pick one from the list, or choose N/A.",
    pick: 'Pick the code from the list, or choose N/A.',
    typeMore: 'Keep typing: 3 letters or more.',
    noMatch: 'No code starts with that. Check the spelling with whoever sent you.',
    slow: 'That\'s a lot of searches. Wait a few minutes, or choose N/A.',
    offline: "Couldn't check codes right now. Try again in a moment.",
    prefilled: 'Filled in from the link you opened. Clear it if that\'s wrong.',
    unknown: "We couldn't find that referral code. Check it with whoever sent it, or leave it blank.",
    self: "That's your own code. Leave it blank, or use the code of whoever told you to apply.",
    inactive: "That referral code isn't active anymore. Leave it blank, or use someone else's.",
    cardTitle: 'REFERRALS.EXE',
    cardLead: 'If you know somebody else who should be watched, send them your link. They can also type your code in the referral field of the form.',
    pointsLabel: 'Referral points',
    perks: [   // the benefits, for both sides of a referral
      'You get 1 point for each person who applies with your code, as soon as they apply. They don\'t need to be accepted.',
      'You also get 1 point for applying with someone else\'s code. They get theirs too.',
      'More points get you an earlier pick at room booking, and other advantages at camp.'
    ],
    usedTheirs: 'You applied with {code}\'s code. That\'s 1 point.',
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
    privacy: 'We only use your info for LEADS, and only the core team can see it (RA 10173).'
  },

  /* ---------- the mascot (Mascot.html): I.R.I.S., the little CRT with one eye, bottom-right corner ---------- */
  // I.R.I.S. = Inspection, Reconnaissance & Identification System. The portal's watcher (kindly, mostly).
  mascot: {
    show: true,
    name: 'I.R.I.S.',
    fullName: 'Inspection, Reconnaissance & Identification System',
    // I.R.I.S. is a pocket CRT television with an eye on its screen (Mascot.html). Voice = the brand book: deadpan, clinical, observant, intimate.
    // The brand book's voice: deadpan, clinical, observant, intimate. Short declarative sentences to "you", each one whole, with contractions. No clipped readouts ("Preference recorded. Noted.").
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
      home:  ['nervous', 'Camera 01 is on. You\'re being observed. Please continue as normal.'],
      apply: ['thinking', 'This is your intake file. Answer honestly. I\'m only taking notes.'],
      game:  ['nervous', 'There are three feeds. Something is in one of them. Choose a camera when you\'re ready.'],
      pay:   ['thinking', 'Scan the code, pay, and upload your proof. I\'ll keep a copy in your file.'],
      reqs:  ['thinking', 'These are the forms we need from you. Take your time. I\'ll wait.'],
      ga:    ['happy', 'This is your first assembly. Put it on your calendar. We\'ll be counting heads.'],
      room:  ['nervous', 'We\'re still arranging the rooms. You won\'t be alone in yours.'],
      rooms: ['nervous', 'This is the front desk. Every key that crosses it goes in my book.']
    },
    locked: ['thinking', 'This door\'s still locked. I\'ve already tried the handle for you.'],   // a step that isn't open yet (Steps.html)
    guest: ['thinking', "I can't see who you are. Sign in with your Ateneo account and I can find your file."],
    admin: ['wink', 'Core team detected. The Sheet is in the top bar.'],
    status: {                              // shown on Home once the applicant's status loads; the face stays after
      'SUBMITTED':    ['happy',    'I have your file. You\'re on record now. Please remain seated.'],
      'UNDER REVIEW': ['thinking', 'Your file is open on someone\'s desk. There\'s nothing to do yet. Breathe.'],
      'WAITLISTED':   ['thinking', 'You\'re on the waitlist. I\'m keeping your file open on the desk.'],
      'ACCEPTED':     ['excited',  'You\'ve been cleared. Your file is ready.'],
      'REJECTED':     ['sad',      'I\'m sorry it wasn\'t a yes this time. Thank you for letting us read your file.'],   // no promise to keep the file (the rejection email)
      'CONFIRMED':    ['love',     'You\'re confirmed. We\'ve been watching. We\'ll see you at the Offsite.'],
      'WITHDRAWN':    ['sad',      'You withdrew. Your file is closed. Message the core team if you have questions.']
    },
    tips: [                                // a random one each time someone taps I.R.I.S.
      ['nervous',  'When something breaks, my light turns red. Then I go back to watching.'],
      ['thinking', 'Write the fear essay as if nobody will read it. Somebody will.'],
      ['nervous',  'The countdown is real. I\'m watching it for you. You can stop.'],
      ['thinking', "Use your Ateneo account. I can't find your file with any other one."],
      ['happy',    'Your essays don\'t have to impress anybody. They only have to sound like you.'],
      ['wink',     'Everyone who applies is nervous. I have the footage.'],
      ['thinking', "Who are you when you're not performing? Take your time with that one."]
    ],
    back: ['nervous', 'You were gone for a while. I kept your file open. Continue when you\'re ready.'],   // after leaving the tab
    error: ['scared', 'SIGNAL LOST. Something broke on our side. Try reloading the page, and message the core team if it happens again.'],
    // Apply page: I.R.I.S. records what you write and comments (also in red pen in the margin). One line at a time,
    // at most every ~7s, only after you pause or leave a field. Never blocks anything. {v} = what they typed.
    judge: {
      FullName:       [['thinking', 'So that\'s who you are.'], ['happy', 'Your name\'s on the file. It\'s officially yours now.']],
      Nickname:       [['wink', '{v}. We\'ll call you that at camp.'], ['thinking', 'I\'ll put {v} on the name tag.']],
      IDNumber:       [['thinking', 'I have your ID number. I\'m checking it against the list.']],
      IDNumberBad:    ['scared', "That ID doesn't look right. It should be exactly six digits."],
      Course:         [['thinking', '{v}. We\'ve had a few of those through here.']],
      YearLevel:      { '1': ['excited', 'You\'re a first year. You got here early.'], '4': ['thinking', 'You\'re in fourth year. This would be your last one.'], other: ['thinking', 'Year {v}. That\'s in your file.'] },
      Mobile:         [['thinking', 'I have your number. We\'ll only use it for camp.']],
      MobileBad:      ['scared', 'That number looks off. It should be 11 digits starting with 09.'],
      Block:          [['thinking', 'Block {v}. I know where that is.']],
      MBTI:           { I: ['thinking', '{v}. You notice more than you say. So do I.'],
                        E: ['happy', '{v}. You\'re good at filling a room. We have a few at camp.'],
                        other: ['thinking', '{v}. Filed under personality.'] },
      PastOrgs:       [['thinking', 'You didn\'t need experience to apply. I\'ll file it anyway.'], ['happy', 'I\'ve copied that out exactly as you typed it.']],
      OffsiteAvailability: { Yes: ['happy', 'You\'re free on the camp dates. I\'ll let them know.'], No: ['thinking', 'Noted. If you\'re accepted, we\'ll work something out with you.'] },
      DataConsent:    { Y: ['happy', 'Thank you. We\'ll only use your file for LEADS.'], N: ['scared', 'I can\'t open a file without your consent. You need to say yes to apply.'] },
      // essays: said once each, when the answer reaches a decent length
      WhyParticipant:  [['thinking', 'I was wondering why you came. Thank you.'], ['happy', 'I was going to ask you that anyway.']],
      Environment:     [['thinking', 'We\'ll set the room up with that in mind.'], ['happy', 'Noted. We\'ll make space for that.']],
      TakesLeadership: [['thinking', 'Thank you. The core team will want to read that one.'], ['happy', 'I read that one twice. Carry on.']],
      FearLeadership:  [['sad', 'Thank you for writing that down. Only the core team will read it.'], ['thinking', 'That isn\'t an easy one to answer. Thank you for leaving it in.']],
      essayShort:     ['thinking', 'I need at least 50 characters for this one. Take your time. I\'ll wait.'],
      essayOk:        [['thinking', 'I\'m still listening. Go on.'], ['happy', 'That one\'s going in your file.']],
      essayLong:      ['thinking', 'You\'re giving us a lot. We\'ll read all of it.'],
      cliche:         ['wink', 'Everyone writes "leadership" here. Tell me something only you would say.'],
      deleted:        ['thinking', 'You deleted that. It was a start. Try again.'],
      idle:           ['nervous', 'I\'m still here. Take your time. Your file stays open.'],
      errors:         ['scared', 'A few of these need another look. I\'ve marked them in red.'],
      // progress check every ~40s. {name} = their nickname/first name (or "you"), {done} = what they've filled in so far
      slow:           [['thinking', '{name}, {done} so far. There\'s no rush. I\'m still here.'], ['nervous', '{name}, {done}, and the camera\'s still running. Take the time you need.']],
      halfway:        ['happy', 'You\'re halfway, {name}. This is starting to look like a file.'],
      allDone:        ['excited', 'That\'s every field. Read it once more. Then we observe.'],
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
      back: ['You were gone for {s} seconds. We waited.', 'Welcome back. Nothing happened while you were gone. Probably.'],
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
  // the signed-in address, so the question and report forms can fill it in on every page (in a ?viewas= preview the page's
  // own data is the applicant's, and a reply must never go there)
  let me = ''; try { me = currentEmail_() || ''; } catch (e) { /* not signed in */ }
  const mine = '<script>window.__ME=' + JSON.stringify(me).replace(/</g, '\\u003c') + '</' + 'script>';
  const boot = typeof PAGE_BOOT_ !== 'undefined' && PAGE_BOOT_ ?   // the page's first data, fetched in doGet (Code.gs pageBoot_)
    '<script>window.__BOOT=' + JSON.stringify(PAGE_BOOT_).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + ';</script>' : '';
  return '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
         '<link rel="stylesheet" href="' + encodeURI(f.googleFontsUrl).replace(/"/g, '') + '">' +
         '<style>:root{' + body + '}</style>' + mine + boot;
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