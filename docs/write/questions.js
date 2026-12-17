/* The questions, in order. This list is the only thing to edit to add, remove or reword one; the page builds itself from it.
   A NEW key also needs a line in RULES and HEAD in write-api/Code.gs (the server checks everything again).
   type: line | long | choice | check.   A choice option with `ask` opens a text field, and what they type becomes the answer.
   keep: true = stays filled in for "Write another".   starters = tappable first lines for a blank page.
   note = what the handler scribbles on the next page (text, or a function of the answer; '' = nothing). Never repeat back a name.
   Anyone can be sent this page, so never assume they have been through LEADS. The message comes first, while the film is fresh. */
export const QUESTIONS = [
  { key: 'For', type: 'choice', label: 'Who are you trying to reach?', required: true, empty: 'Pick who this is going to.', short: 'For',
    note: v => v === 'The whole batch' ? 'all of them, then. good.' : 'we know where to find them.',
    options: [{ value: 'The whole batch', label: 'The whole batch' }, { label: 'One person in the batch', ask: 'Type their name', max: 80, empty: 'Type the name of the person you\'re writing to.' }] },
  { key: 'Message', type: 'long', label: 'What do you want them to hear from you?', hint: 'Write it the way you\'d say it if they were sitting in front of you. It can be as short as you like.', max: 1000, required: true, empty: 'Your message is still empty.', short: 'Message',
    starters: ['I know you\'re nervous, but ', 'When it gets hard, remember ', 'I\'m proud of you because ', 'Nobody told me this, so I\'m telling you: '], note: 'they\'ll want to keep this one.' },
  { key: 'Advice', type: 'long', rows: 4, label: 'Any advice for when it gets hard?', hint: 'One piece of advice is plenty, and you can skip this if nothing comes to mind.', max: 500, short: 'Advice' },
  { key: 'Name', type: 'line', label: 'And who should we say sent you?', hint: 'Your name or nickname. You can hide it from them in a moment.', max: 60, required: true, auto: 'name', keep: true, empty: 'We need a name or nickname here.', short: 'Name' },
  { key: 'SignAs', type: 'choice', label: 'Do you want them to see your name?', hint: 'If you stay undercover, participants won\'t see who wrote it. The core team still will.', required: true, empty: 'Pick how you want this signed.', short: 'Signed',
    note: v => v === 'ANONYMOUS' ? 'then we never saw you.' : '',
    options: [{ value: 'NAME', label: 'Yes, show my name' }, { value: 'ANONYMOUS', label: 'Keep me undercover (anonymous to participants)' }] },
  { key: 'Batch', type: 'choice', label: 'Have you been through LEADS yourself?', hint: 'It\'s fine if you haven\'t. This just tells the core team who they\'re hearing from.', required: true, keep: true, empty: 'Pick the one that fits best.', short: 'LEADS',
    options: [{ value: 'Not from LEADS', label: 'No, I haven\'t' }, { value: 'Knows a participant', label: 'No, but I know someone in this batch' }, { label: 'Yes, I was in a batch', ask: 'Which batch or year, like 22/23', max: 40, empty: 'Tell us your batch or the year you joined.' }] },
  { key: 'Email', type: 'line', input: 'email', label: 'Where can we reach you if something comes up?', hint: 'Your email. We\'d only write if we had a question about your message, and you can leave this blank.', max: 120, auto: 'email', keep: true,
    test: /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/, wrong: 'That email doesn\'t look right. Check it for typos, or leave it blank.', short: 'Email' },
  { key: 'Consent', type: 'check', label: 'Do we have your permission to pass this on?', required: true, empty: 'We can\'t pass your message on unless you tick the box.', short: 'Consent',
    text: 'I agree that the LEADS core team may store what I wrote here and share my message and advice with LEADS 26/27 participants, signed the way I chose.',
    hint: 'Your email is never shared with participants. To have your message corrected or deleted, contact the core team (Data Privacy Act of 2012, RA 10173).' }
];
