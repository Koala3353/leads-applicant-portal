/**
 * Code.gs  (integrator owns this file)
 * The project's entry point and the ONLY doGet. Opens a page based on ?page= in the link.
 *
 * The portal's pages:
 *   .../exec               -> Home.html   the hub (Home.html + HomeApi.gs: Member B, shared with Keene). Status, steps, referrals.
 *   .../exec?page=apply    -> Apply.html  the application form (Member A), then ?page=game (Game.html) submits it
 *   .../exec?page=pay | reqs | ga -> Steps.html (StepsApi.gs): proof of payment, requirements, 1st GA. Each is locked
 *                             until its Settings switch is on (see progress_ in Utils.gs).
 *   .../exec?page=rooms    -> Rooms.html  step 05, the front desk (RoomsApi.gs): a Room Call code gets you into room signups early.
 *                             Old links to ?page=room come here too.
 *                             What's behind it is RoomsBoard.html + RoomsBoardApi.gs.
 * The core team: the Sheet (AdminMenu.gs).
 *
 * FILE NAMES: Apps Script won't let a .gs and an .html share a name (Home.gs + Home.html = error),
 * so server code is HomeApi.gs, ApplyApi.gs, GameApi.gs, StepsApi.gs.
 * Shared: Code.gs (this), Utils.gs, Activity.gs, ReportApi.gs, Brand.gs, Referrals.gs, Setup.gs, AdminMenu.gs, Styles.html, PageTop.html, Loader.html, Mascot.html.
 * Any other ?page= value shows Home.
 */
const PAGES = {
  home:  'Home',
  apply: 'Apply',
  game:  'Game',    // Section 2 mini-game; submits the application at the end
  preleads:    'PreLeads',   // Pre-LEADS page (PreLeads.html + PreLeadsServer.gs)
  'pre-leads': 'PreLeads',
  pay:   'Steps',   // 02 proof of payment
  reqs:  'Steps',   // 03 requirements
  ga:    'Steps',   // 04 1st GA
  rooms: 'Rooms'    // 05 the front desk: room signups, early with a Room Call code (RoomsApi.gs, ROOMS_HANDOVER.md)
};

function doGet(e) {
  const asked = String((e && e.parameter && e.parameter.page) || 'home').toLowerCase(), key = asked === 'room' ? 'rooms' : asked;
  const file = PAGES[key] || 'Home', t0 = Date.now();
  let notice = '';

  let template;
  try {
    template = HtmlService.createTemplateFromFile(file);
  } catch (err) {
    // page not built yet -> show Home with a "coming soon" note
    template = HtmlService.createTemplateFromFile('Home');
    notice = BRAND.messages.comingSoon;
  }
  // Everything a page's scriptlets can use. Pass it in; don't rely on globals inside templates.
  template.BRAND = BRAND;
  template.notice = notice;
  template.page = key;
  template.baseUrl = portalUrl_();
  template.ref = normalizeReferral_(e && e.parameter && e.parameter.ref);   // ...exec?ref=BEA (Referrals.gs); '' if none
  template.revealAsked = !!(e && e.parameter && e.parameter.reveal === '1');   // ...exec?reveal=1: the results email (Home plays the reveal)
  template.revealAs = String((e && e.parameter && e.parameter.as) || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);   // ...&as=APP-2447: core team only (checked on the server)
  template.viewAs = String((e && e.parameter && e.parameter.viewas) || '').replace(/[^A-Za-z0-9.@_-]/g, '').slice(0, 80);   // ...?viewas=APP-2447, an email, NOFILE or GUEST: Home after results, as that applicant; core team only (home_viewAs)
  activity_('page_view', notice ? 'unknown page, showed Home' : '', { page: key, anon: true });   // no email on page views
  const t1 = Date.now();
  PAGE_BOOT_ = notice ? null : pageBoot_(key);   // printed into the page by brand_css_() (Brand.gs)
  const t2 = Date.now(), out = template.evaluate()
    .setTitle(BRAND.portalName)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  console.log('built ' + key + ': template ' + (t1 - t0) + ' ms, data ' + (t2 - t1) + ' ms, page ' + (Date.now() - t2) + ' ms');   // Executions: where a slow page spent its time
  return out;
}

/**
 * Page speed: every page used to load, THEN ask the server for its data (a second round trip, often 1.5 to 3 s on a
 * phone). Now doGet runs that first call itself and the result is printed into the page as window.__BOOT;
 * runServer (Styles.html) answers the page's first matching call from it instantly. Later calls (refresh, retry)
 * go to the server as before. If the call fails here, the page simply makes it itself.
 */
let PAGE_BOOT_ = null;
const BOOT_CALLS = {
  home: ['home_getContext'], apply: ['apply_getForm'], game: ['game_getInit'], preleads: ['preleads_getForm'], 'pre-leads': ['preleads_getForm'],
  pay: ['steps_get', 'pay'], reqs: ['steps_get', 'reqs'], ga: ['steps_get', 'ga'],
  rooms: ['rooms_get']
};
function pageBoot_(key) {
  const c = BOOT_CALLS[key];
  if (!c) return null;
  try {
    const args = c.slice(1);
    return { fn: c[0], args: args, data: globalThis[c[0]].apply(null, args) };
  } catch (e) { return null; }
}

/**
 * The portal's own link, pinned to the school domain:
 *   https://script.google.com/a/macros/student.ateneo.edu/s/<id>/exec
 * With several Google accounts signed in, the plain /macros/s/... link opens with the browser's
 * default (often personal) account and Google shows "file not found". The /a/macros/<domain>/ form
 * makes Google use the school account instead. Domain = first AllowedEmailDomains entry.
 */
function portalUrl_() {
  const url = ScriptApp.getService().getUrl() || '';
  let domain = 'student.ateneo.edu';
  try { domain = allowedDomains_()[0] || domain; } catch (e) { /* Settings missing: use the default */ }
  const m = url.match(/\/s\/([^/]+)\/(exec|dev)/);
  return m ? 'https://script.google.com/a/macros/' + domain + '/s/' + m[1] + '/' + m[2] : url;
}

/** Lets any page pull in shared files: <?!= include_('Styles') ?> */
function include_(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/**
 * Like include(), but for a shared piece that needs scriptlets (e.g. PageTop).
 * Usage in a page: <?!= includeTemplate_('PageTop', { BRAND: BRAND, baseUrl: baseUrl, title: 'Apply' }) ?>
 */
function includeTemplate_(name, vars) {
  const t = HtmlService.createTemplateFromFile(name);
  Object.keys(vars || {}).forEach(k => { t[k] = vars[k]; });
  return t.evaluate().getContent();
}

/**
 * For optional pieces inside a page (e.g. I.R.I.S., Mascot.html). Returns '' when the file
 * doesn't exist or its template throws, so one broken widget can never take down the hub.
 * Private (trailing _): scriptlets can call it, the browser can't.
 */
function includeOptional_(name, vars) {
  try {
    return includeTemplate_(name, vars);
  } catch (err) {
    console.error('includeOptional_(' + name + ') skipped: ' + (err && err.message));
    return '';
  }
}
