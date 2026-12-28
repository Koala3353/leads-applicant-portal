/** The portal's own .gs files on top of the same made-up Sheets, for the gate's tests and for looking at its pages. */
const fs = require('fs'), path = require('path'), { load } = require('./google'), ROOT = process.env.PORTAL_DIR || path.join(__dirname, '../..');   // PORTAL_DIR = another copy of the portal, to compare
const FILES = fs.readdirSync(ROOT).filter(f => f.endsWith('.gs')).sort().map(f => path.join(ROOT, f));

/** B = a world's Backend. as(email, fn, ...args) is one request from that person, the way google.script.run would make it. */
function portal(B, o = {}) {
  B.props.portal = Object.assign({ ROOM_CALL_SHEET_ID: 'ROOM' }, o.props);
  B.tab('PORTAL', 'Settings', [['Key', 'Value'], ['ContactEmail', 'contact@example.edu'], ['AllowedEmailDomains', 'student.example.edu'], ['TrackerSheet', 'off'], ['RevealUrl', 'off'], ['ResultsReleased', true], ['EventDates', 'January 29 to 31, 2027'], ['EventVenue', 'Somewhere quiet'], ['EventName', 'LEADS 2627'], ...(o.settings || [])]);
  B.tab('PORTAL', 'Activity', [['When', 'Level', 'Who', 'Page', 'Event', 'Details', 'ms']]);
  B.tab('PORTAL', 'Requirements', [['Form', 'Link', 'What to do', 'Due']]);
  const env = { email: '', owner: 'owner@example.com', active: 'PORTAL', now: () => B.now() }, app = load(FILES, (op, a) => B.do('portal', op, a), env, { console: { log() {}, warn() {}, error: o.loud ? console.error : () => {} } });
  const as = (email, fn, ...args) => { env.email = email; app.begin(); try { const v = app.ctx[fn](...args); return v === undefined ? v : JSON.parse(JSON.stringify(v)); } finally { app.end(); } };
  const page = (email, query) => { env.email = email; app.begin(); try { return app.ctx.doGet({ parameter: query }).getContent(); } finally { app.end(); } };
  return { as, page, app, env, log: () => B.read('PORTAL', 'Activity') };
}
module.exports = { portal, FILES };
