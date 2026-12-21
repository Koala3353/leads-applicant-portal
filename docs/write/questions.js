/* The questions, in order. This list is the only thing to edit to add, remove or reword one; the page builds itself from it.
   A NEW key also needs a line in RULES and HEAD in write-api/Code.gs (the server checks everything again).
   type: line | long | choice | check | file.   keep: true = stays filled in for "Write another".
   starters = tappable suggestions (a list, or a function of the answers so far); full: true shows them whole instead of "...".
   note = what the handler scribbles on the next page (text, or a function of the answer; '' = nothing).
   words = most words allowed (long only). file: max = most photos.
   Anyone can be sent this page, so never assume they have been through LEADS. Participants open the letters towards the
   end of LEADS, so never write as if they get them before it starts. Asked for by the core team, Dec 21 2026. */
const first = s => String(s || '').trim().split(/\s+/)[0] || '';
export const QUESTIONS = [
  { key: 'For', type: 'line', label: 'Who is this letter for?', hint: 'Their name or nickname, the way they\'d recognize it. One person per letter, and you can write to someone else after this one.', max: 80, required: true, empty: 'Tell us who this letter is for, so we know whose hands to put it in.', short: 'For',
    note: 'we know where to find them.' },
  { key: 'Salutation', type: 'line', label: 'How do you want to greet them?', hint: 'This is the first line of your letter, the way you\'d write it by hand, like "Dear Kate,".', max: 80, required: true, empty: 'Every letter needs a first line. Pick one below, or write your own.', short: 'Greeting', full: true,
    starters: a => { const n = first(a.For); return n ? [`Dear ${n},`, `Hi ${n},`, `Hey ${n},`, `To my favorite ${n},`] : ['Dear ,', 'Hi ,']; } },
  { key: 'Message', type: 'long', label: 'Now write them the letter.', hint: 'They\'ll open this towards the end of LEADS, once they\'ve been through most of it. Write it the way you\'d say it in person. It can be as short as you like, up to 250 words.', max: 1600, words: 250, required: true, empty: 'Your letter is still empty.', wordy: 'That\'s over 250 words. Trim it down a little, and keep the part you\'d most want them to remember.', short: 'Letter',
    starters: ['Now that you\'ve made it this far, ', 'Before you go, I want you to know ', 'I\'m proud of you because ', 'Nobody told me this, so I\'m telling you: '], note: 'they\'ll want to keep this one.' },
  { key: 'Name', type: 'line', label: 'And who is it from?', hint: 'Your full name, so the core team knows who wrote it. This stays with them. The name they\'ll see is the one you sign with next.', max: 60, required: true, auto: 'name', keep: true, empty: 'We need your name here. It stays with the core team.', short: 'From' },
  { key: 'Signoff', type: 'line', label: 'How do you want to sign it?', hint: 'This is the last line of your letter, the way they\'ll see it, like "Sincerely, Kate".', max: 80, required: true, empty: 'Sign it off so they know it\'s from you. Pick one below, or write your own.', short: 'Signed', full: true,
    starters: a => { const n = first(a.Name); return n ? [`Sincerely, ${n}`, `Love, ${n}`, `Rooting for you, ${n}`, `Your friend, ${n}`] : ['Sincerely,', 'Love,']; } },
  { key: 'Photos', type: 'file', max: 3, label: 'Do you have any pictures of the two of you?', hint: 'This one is optional. You can add up to 3 photos of you with them, and they\'ll go into a private folder that only the core team can open. We shrink them on your phone before sending, which also strips out where they were taken.', short: 'Photos',
    note: v => v ? 'good. they\'ll like that.' : '', unreadable: 'We couldn\'t open one of those pictures. Try a JPG or PNG instead, or take a screenshot of it and add that.' },
  { key: 'Consent', type: 'check', label: 'Do we have your permission to pass this on?', required: true, empty: 'We can\'t pass your letter on unless you tick the box.', short: 'Consent',
    text: 'I agree that the LEADS core team may store my letter, my name and any photos I added, and give the letter and photos to the person I wrote to towards the end of LEADS.',
    hint: 'Your full name stays with the core team. To have your letter or photos corrected or deleted, contact the core team (Data Privacy Act of 2012, RA 10173).' }
];
