/* The questions, in order. This list is the only thing to edit to add, remove or reword one; the page builds itself from it.
   A NEW key also needs a line in RULES and HEAD in write-api/Code.gs (the server checks everything again).
   type: line | long | choice | check.   A choice option with `ask` opens a text field, and what they type becomes the answer.
   keep: true = stays filled in for "Write another". */
export const QUESTIONS = [
  { key: 'Name', type: 'line', label: 'Who\'s reporting in?', hint: 'Your name, or whatever people called you back in LEADS.', max: 60, required: true, auto: 'name', keep: true, empty: 'We need a name or nickname here.', short: 'Name' },
  { key: 'Batch', type: 'line', label: 'Which LEADS batch did you serve with?', hint: 'The batch or the year is fine, like 22/23.', max: 40, required: true, keep: true, empty: 'Tell us your batch or the year you joined.', short: 'Batch' },
  { key: 'For', type: 'choice', label: 'Who are you trying to reach?', required: true, empty: 'Pick who this is going to.', short: 'For',
    options: [{ value: 'The whole batch', label: 'The whole batch' }, { label: 'One person', ask: 'Type their name', max: 80, empty: 'Type the name of the person you\'re writing to.' }] },
  { key: 'Message', type: 'long', label: 'What do you want them to hear from you?', hint: 'Write it the way you\'d say it if they were sitting in front of you. It can be as short as you like.', max: 1000, required: true, empty: 'Your message is still empty.', short: 'Message' },
  { key: 'Advice', type: 'long', rows: 4, label: 'Any intel you wish someone had given you before LEADS?', hint: 'One piece of advice is plenty, and you can skip this if nothing comes to mind.', max: 500, short: 'Advice' },
  { key: 'SignAs', type: 'choice', label: 'Do you want your name on it?', hint: 'If you stay undercover, participants won\'t see who wrote it. The core team still will.', required: true, empty: 'Pick how you want this signed.', short: 'Signed',
    options: [{ value: 'NAME', label: 'Yes, show my name' }, { value: 'ANONYMOUS', label: 'Keep me undercover (anonymous to participants)' }] },
  { key: 'Email', type: 'line', input: 'email', label: 'Where can we reach you if something comes up?', hint: 'Your email. We\'d only write if we had a question about your message, and you can leave this blank.', max: 120, auto: 'email', keep: true,
    test: /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/, wrong: 'That email doesn\'t look right. Check it for typos, or leave it blank.', short: 'Email' },
  { key: 'Consent', type: 'check', label: 'Do we have your permission to pass this on?', required: true, empty: 'We can\'t pass your message on unless you tick the box.', short: 'Consent',
    text: 'I agree that the LEADS core team may store what I wrote here and share my message and advice with LEADS 26/27 participants, signed the way I chose.',
    hint: 'Your email is never shared with participants. To have your message corrected or deleted, contact the core team (Data Privacy Act of 2012, RA 10173).' }
];
