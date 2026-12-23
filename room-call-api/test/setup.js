/** A made-up portal Sheet, tracker and room call Sheet, for the tests. No real applicant is in here. */
const path = require('path'), { Backend, load } = require('./google');
const API = ['Code.gs', 'Deal.gs', 'Invite.gs'].map(f => path.join(__dirname, '..', f)), pad = n => String(n).padStart(4, '0');
const T0 = Date.UTC(2027, 0, 15, 11, 0);   // Friday, Jan 15 2027, 7:00 PM Manila; the game is at 8
const mnl = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const mail = i => 'player' + i + '@student.example.edu', id = i => 'APP-' + pad(i);

/** n accepted people (every fourth one CONFIRMED) and a few who aren't, with add req points and referrals. */
function world(n = 30, o = {}) {
  const B = new Backend({ now: T0, scale: o.scale });
  const people = Array.from({ length: n }, (_, i) => [id(i + 1), mail(i + 1), 'Dela Cruz, Test ' + (i + 1), i % 5 ? 'Test' + (i + 1) : '', i % 4 ? 'ACCEPTED' : 'CONFIRMED', (o.by && o.by[i]) || '']);
  const others = [['APP-9001', 'no1@x.edu', 'No, One', '', 'REJECTED', id(1)], ['APP-9002', 'no2@x.edu', 'No, Two', '', 'WAITLISTED', id(1)], ['APP-9003', 'no3@x.edu', 'No, Three', '', 'WITHDRAWN', id(1)], ['APP-9004', 'no4@x.edu', 'No, Four', '', 'UNDER REVIEW', id(2)]];
  B.tab('PORTAL', 'Applicants', [['ApplicantID', 'Email', 'FullName', 'Nickname', 'Status', 'ReferrerID'], ...people, ...others]);
  B.tab('PORTAL', 'Admins', [['Email', 'Name'], ...Array.from({ length: 9 }, (_, i) => ['core' + (i + 1) + '@student.example.edu', 'Core ' + (i + 1)])]);
  B.tab('PORTAL', 'Settings', [['Key', 'Value'], ['ContactEmail', 'contact@example.edu, other@example.edu']]);
  const pts = i => o.points ? o.points[i] : (i * 7) % 24;
  B.tab('TRACK', '[01] AddReq Tracker', [...Array.from({ length: 8 }, () => ['', 'some title']), ['', 'Applicant ID', 'Full Name', 'Nickname', 'Task/s Finished', 'Task Difficulty', 'Points', '', 'Rank', 'Applicant ID', 'Points'],
    ...people.slice(0, n - (o.missing || 0)).map((p, i) => ['', p[0], p[2], p[3], '', '', pts(i) == null ? '' : pts(i), '', i + 1, 'APP-0001', 999])]);
  B.book('ROOM', 'LEADS room call'); B.props.room = { PORTAL_SHEET_ID: 'PORTAL', TRACKER_SHEET_ID: 'TRACK' };
  const said = [], env = { email: 'owner@student.example.edu', active: 'ROOM', now: () => B.now(), ui: (t, x, b) => { said.push(t + '\n' + x); return b === 'YES_NO' ? (env.yes === false ? 'NO' : 'YES') : 'OK'; } };
  const call = (op, a) => B.do('room', op, a), app = load(API, call, env);
  const run = fn => { app.begin(); try { return app.ctx[fn](); } finally { app.end(); } };
  const post = o => { app.begin(); try { return JSON.parse(app.ctx.doPost({ postData: { contents: typeof o === 'string' ? o : JSON.stringify(o) } })); } finally { app.end(); } };
  const set = (k, v) => { const t = B.tab('ROOM', 'Settings'), r = t.rows.find(x => x[0] === k); r[1] = v; B.cache = Object.fromEntries(Object.entries(B.cache).filter(([c]) => !c.startsWith('room/g') && !c.startsWith('portal/rooms:'))); };
  const keep = () => Object.keys(B.cache).filter(k => /^room\/(b[LR]|p[kr]\w{27})\.0$/.test(k)).forEach(k => { const c = B.cache[k]; c.v = c.v.replace(/"at":\d+/, '"at":' + B.now()); c.until = B.now() + 216e5; });   // everybody who was there kept asking the whole time
  run('setup_sheet');
  const read = name => B.read('ROOM', name), players = (tag = '') => read('Players' + tag);
  return { B, app, env, said, run, post, set, read, players, token: i => players().find(p => p.ApplicantID === id(i)).Token, go: ms => { B.base = ms; keep(); }, tick: ms => { B.base += ms; keep(); }, dark: ms => { B.base = ms; },   // dark = the same jump, but nobody could reach the game in between
     scheduled(at = T0 + 3600000) { set('GAME_START', mnl(at)); set('OPEN_ALL_AT', mnl(at + 86400000)); return at; } };
}
module.exports = { world, mnl, mail, id, T0, API };
