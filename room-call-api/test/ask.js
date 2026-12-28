/** node ask.js [folder]: "Ask the core team": the two emails, and that the receipt can't be used to email strangers. With a folder, also saves both emails there to look at. */
const assert = require('assert'), fs = require('fs'), path = require('path'), { world, mail, id } = require('./setup'), { portal } = require('./portal');
let n = 0; const check = (name, fn) => { try { fn(); n++; console.log('  ok  ' + name); } catch (e) { console.log('FAIL  ' + name + '\n' + (e && e.stack || e)); process.exitCode = 1; } };
const desk = o => { const w = world(6), p = portal(w.B, o); w.B.cache = {}; return Object.assign(w, p); };
const Q = { question: 'Can I <b>still</b> change my contact?\nI put the wrong number & need $& fixed.', topic: 'Payment', contact: mail(2), page: 'pay' };
const safe = h => {   // EMAIL_DARK_MODE.md
  assert.deepEqual([...new Set(h.match(/background-color:[^;}"]+/g))].sort(), ['background-color:#a32620', 'background-color:#b83029 !important']); assert(!/bgcolor/i.test(h)); assert(/light only/.test(h)); assert(/gmail-fix[^]*<\/div>\s*<\/body>/.test(h)); assert(Buffer.byteLength(h) < 100000); assert(!/undefined|\[object|NaN/.test(h));
};
check('the core team gets the question, and the person who asked gets a receipt', () => {
  const w = desk(), r = w.as(mail(2), 'ask_question', Q); assert.equal(r.ok, true); assert.equal(r.copy, mail(2)); assert.equal(w.B.mails.length, 2);
  const [team, copy] = w.B.mails; assert.equal(team.to, 'contact@example.edu'); assert.equal(team.replyTo, mail(2)); assert.equal(copy.to, mail(2)); assert.equal(copy.replyTo, 'contact@example.edu');
  for (const m of [team, copy]) { safe(m.html); assert(m.html.includes('Can I &lt;b&gt;still&lt;/b&gt; change my contact?<br>I put the wrong number &amp; need $&amp; fixed.')); assert(m.text.includes(Q.question)); assert(m.html.includes(r.id) && m.text.includes(r.id)); assert(m.html.includes('Payment')); }
  assert(team.html.includes(id(2))); assert(team.html.includes('mailto:player2@student.example.edu?subject=Re%3A')); assert(!/isn.t verified|typed this reply/.test(team.html));
  assert(!copy.html.includes('ACCEPTED')); assert(!/!/.test(copy.text.replace(Q.question, ''))); assert(!/officer/i.test(copy.html));
  if (process.argv[2]) { fs.writeFileSync(path.join(process.argv[2], 'mail-team.html'), team.html); fs.writeFileSync(path.join(process.argv[2], 'mail-copy.html'), copy.html); }
});
check('the receipt never goes to an address somebody typed in', () => {
  const w = desk(); let r = w.as(mail(2), 'ask_question', Object.assign({}, Q, { contact: 'stranger@elsewhere.com' })); assert.equal(r.copy, mail(2)); assert(!w.B.mails.some(m => m.to === 'stranger@elsewhere.com')); assert.equal(w.B.mails[0].replyTo, 'stranger@elsewhere.com'); assert(/They typed this reply address in/.test(w.B.mails[0].html));
  w.B.mails.length = 0; r = w.as('', 'ask_question', Object.assign({}, Q, { contact: 'stranger@elsewhere.com' })); assert.deepEqual([r.ok, r.copy, w.B.mails.length], [true, '', 1]); assert.equal(w.B.mails[0].to, 'contact@example.edu'); assert(/weren.t signed in/.test(w.B.mails[0].html));
});
check('a receipt that fails, or a nearly used-up mail quota, never loses the question', () => {
  const w = desk(), real = w.B.do.bind(w.B); w.B.do = (p, op, x) => { if (op === 'mail' && x[0].to === mail(2)) throw new Error('bounced'); return real(p, op, x); };
  let r = w.as(mail(2), 'ask_question', Q); assert.deepEqual([r.ok, r.copy, w.B.mails.length], [true, '', 1]); assert(w.log().some(x => x.Level === 'WARN' && /ask_receipt/.test(x.Event)));
  const v = desk(); v.env.quota = 50; r = v.as(mail(2), 'ask_question', Q); assert.deepEqual([r.ok, r.copy, v.B.mails.length], [true, '', 1]);
});
check('made-up topics, empty questions, bad addresses, people without a file, and the limit of five', () => {
  const w = desk(); w.as(mail(1), 'ask_question', Object.assign({}, Q, { topic: '<img src=x>' })); assert(!w.B.mails.some(m => /img src=x/.test(m.html + m.text)));
  assert.equal(w.as(mail(1), 'ask_question', { question: '  a ', contact: mail(1) }).reason, 'empty'); assert.equal(w.as(mail(1), 'ask_question', { question: 'A real question', contact: 'nope' }).reason, 'contact');
  w.B.mails.length = 0; assert.equal(w.as('nobody@student.example.edu', 'ask_question', { question: 'x'.repeat(5000) }).ok, true); w.B.mails.forEach(m => safe(m.html)); assert(w.B.mails[1].html.includes('We have your question.'));
  const g = Array.from({ length: 6 }, () => w.as(mail(3), 'ask_question', Q)); assert.deepEqual(g.map(x => x.ok), [true, true, true, true, true, false]); assert.equal(g[5].reason, 'rate');
});
console.log(process.exitCode ? 'something failed' : n + ' checks passed');
