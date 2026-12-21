/**
 * StatusReport.gs  (integrator owns this file) — the portal reports on itself by email.
 *
 *  1. Daily status report (status_dailyReport, a time trigger at 8 AM Manila; install with setup_statusReport):
 *     new applications, Pre-LEADS registrations, decisions so far, flagged applications (IntegrityFlags), errors,
 *     slow calls, issues people reported, and errors in people's browsers, for the last 24 hours.
 *     Once Settings › ResultsReleased is ticked (Nov 14 2026) it reports the next stages instead of applications:
 *     payment (proofs in the last 24 h, who still has to pay, the deadline), PNF + D&U, the payment emails, the
 *     results film, the waitlist; errors and issue reports stay.
 *     No email on a day when nothing happened (statusHappened_): the Activity tab gets a "skipped" row instead.
 *     Letters from the public message page are counted from tab UpperBatchMessages of the "LEADS letters" Sheet, whose ID is in
 *     Script Property LETTERS_SHEET_ID (since Dec 21 2026; without it, the old tab in this Sheet).
 *  2. Alert as soon as the same problem happens 3 times in one day (noteIssue_, called from activity_ for every
 *     ERROR, even when the Activity tab can't be written, and from report_issue for every user report): one email
 *     per problem per day, at most ALERT_CAP a day, so a crash loop or fake browser errors can't flood the inbox.
 * Recipients: Settings › StatusReportEmail, comma-separated (default brigadokeene@gmail.com, lawrence.ng@student.ateneo.edu). Send a report right now from the editor
 * with status_sendNow. The email lists IDs and counts only: no essays, ID numbers or phone numbers.
 */

const ISSUE_ALERT_AT = 3;   // the same problem this many times in a day = an email right away

// one or more addresses (comma-separated); bad ones are skipped. MailApp takes the comma list as-is.
function statusTo_() {
  return String(setting_('StatusReportEmail') || '').split(/[,;\s]+/)
    .filter(a => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a)).join(',');
}
const manilaDay_ = d => Utilities.formatDate(d || new Date(), 'Asia/Manila', 'yyyyMMdd');

/**
 * Counts one occurrence of a problem today; on the 3rd, emails an alert (once per problem per day, and at most
 * ALERT_CAP alerts a day so nobody can burn the email quota by sending fake browser errors).
 * `kind` groups it (an event name, or 'user_report'); `detail` is what happened. Digits are folded so
 * "row 12" and "row 40" count as the same problem. Counters live in CacheService (6 hours, no lock: this runs on
 * every ERROR and must never make a submit wait). Never throws: logging must never break the portal.
 */
const ALERT_CAP = 8;
function noteIssue_(kind, detail) {
  try {
    const first = String(detail || '').split('\n')[0].replace(/\d+/g, '#').slice(0, 120);
    const sig = kind === 'user_report' ? 'user_report' : kind + ' | ' + first;
    const hash = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, sig)).slice(0, 12);
    const day = manilaDay_(), cache = CacheService.getScriptCache(), key = 'iss:' + day + ':' + hash;
    const n = Number(cache.get(key) || 0) + 1;
    cache.put(key, String(n), 21600);
    if (n !== ISSUE_ALERT_AT) return;
    const sentKey = 'iss:sent:' + day, sent = Number(cache.get(sentKey) || 0);
    if (sent >= ALERT_CAP) return;
    cache.put(sentKey, String(sent + 1), 21600);
    const to = statusTo_();
    if (!to) return;
    const what = kind === 'user_report' ? ISSUE_ALERT_AT + ' issue reports from people today' : 'The same error happened ' + ISSUE_ALERT_AT + ' times today';
    const body = [what + '.', '', 'Problem: ' + sig, 'Latest: ' + String(detail || '').slice(0, 1500), '',
      'Open the Activity tab and filter Level = ERROR (or Event = report_issue) to see each one: ' + sheetUrl_(),
      '', 'You get this once per problem per day (at most ' + ALERT_CAP + ' alerts a day). The daily report has everything else.'].join('\n');
    MailApp.sendEmail({ to: to, subject: '[Eyes on LEADS] ALERT: ' + (kind === 'user_report' ? 'issue reports piling up' : 'repeated error in ' + kind), body: body, name: 'Eyes on LEADS portal' });
  } catch (e) { console.error('noteIssue_: ' + (e && e.message)); }
}

/** The trigger's job (8 AM Manila). From a browser it refuses; the owner can run status_sendNow instead. */
function status_dailyReport(e) {
  // public only because triggers need that; a made-up {triggerUid} from a browser must not pass, so check it's ours
  const ours = e && e.triggerUid && ScriptApp.getProjectTriggers().some(t => t.getUniqueId() === String(e.triggerUid));
  if (!ours) ownerOnly_();
  return statusSend_(true);
}
/** Run from the editor to get the report now, even on a quiet day (checks the email works too). */
function status_sendNow() {
  ownerOnly_();
  return statusSend_();
}

/**
 * True when the day is worth an email: something in the last 24 hours, or totals that moved since the last morning
 * (decisions, payment and PNF/D&U ticks have no timestamp, so they are compared). Slow calls, film replays and
 * deadlines coming closer don't count.
 */
function statusHappened_(r, before, now) {
  const ph = r.phase;
  return !!(r.apps.newCount || r.preleads.newCount || r.messages.newCount || r.errors.total || r.client.total || r.reports.length ||
    ph.proofsNew || ph.verifiedMailsNew || ph.mailFails || (before && before !== now));
}
/** The totals without a timestamp, as one string to compare with the last morning's. */
function statusTotals_(r) {
  const ph = r.phase;
  return JSON.stringify([ph.released, r.apps.total, ph.accepted, ph.confirmed, ph.waitlisted, ph.rejected, ph.pay, ph.reqs, ph.stuck.length]);
}

function statusSend_(daily) {
  const to = statusTo_();
  if (!to) return 'No StatusReportEmail in Settings.';
  const r = statusData_(new Date(Date.now() - 864e5), new Date());
  const props = PropertiesService.getScriptProperties(), totals = statusTotals_(r);
  if (daily && !statusHappened_(r, props.getProperty('statusTotals'), totals)) {
    props.setProperty('statusTotals', totals);
    statusCleanProps_();
    activity_('status_report', 'skipped: nothing happened in the last 24 hours', { page: 'admin' });
    return 'Nothing happened in the last 24 hours, so no email.';
  }
  const html = statusHtml_(r), text = statusText_(r);
  const quiet = !r.errors.total && !r.reports.length && !r.flagged.length;
  const ph = r.phase, pl = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const lead = ph.released
    ? pl(ph.proofsNew, 'new proof') + ', ' + ph.paid + ' of ' + ph.accepted + ' paid' + (ph.reqsDone ? ', ' + ph.reqsDone + ' PNF/D&U done' : '')
    : pl(r.apps.newCount, 'new application') + (r.flagged.length ? ', ' + r.flagged.length + ' flagged' : '');
  MailApp.sendEmail({ to: to, subject: '[Eyes on LEADS] Daily report ' + Utilities.formatDate(new Date(), 'Asia/Manila', 'MMM d') + ': ' +
    lead + (r.messages.newCount ? ', ' + pl(r.messages.newCount, 'new letter') : '') + (r.errors.total ? ', ' + pl(r.errors.total, 'error') : '') + (quiet ? ', no errors' : ''),
    htmlBody: html, body: text, name: 'Eyes on LEADS portal' });
  if (daily) props.setProperty('statusTotals', totals);   // only after the email went out, so a failed send isn't forgotten
  statusCleanProps_();
  activity_('status_report', 'sent to ' + to, { page: 'admin' });
  return 'Daily report sent to ' + to + '.';
}

/** Everything the report says, for the window [from, to). */
function statusData_(from, to) {
  const inWin = d => d instanceof Date && d >= from && d < to;
  const asDate = v => v instanceof Date ? v : (v ? new Date(v) : null);
  const out = { from: from, to: to, apps: { total: 0, newCount: 0, newIds: [], byStatus: {} }, flagged: [], flaggedTotal: 0, preleads: { newCount: 0, total: 0 }, messages: { newCount: 0, total: 0, from: [] },
    errors: { total: 0, groups: [] }, client: { total: 0, groups: [] }, slow: 0, reports: [], alertsToday: 0 };
  // the results phase (after Settings › ResultsReleased): payment, PNF + D&U, emails, the film, the waitlist
  const ph = out.phase = { released: !!setting_('ResultsReleased'), accepted: 0, confirmed: 0, waitlisted: 0, rejected: 0,
    pay: { NONE: 0, SUBMITTED: 0, VERIFIED: 0, REJECTED: 0 }, reqs: { NONE: 0, PARTIAL: 0, SUBMITTED: 0, RETURNED: 0, APPROVED: 0 },
    paid: 0, reqsDone: 0, revealSeen: 0, proofsNew: 0, verifiedMailsNew: 0, mailFails: 0, filmPlays: 0, stuck: [] };
  const due = k => { const d = setting_(k); return d instanceof Date ? d : null; };
  ph.payDue = due('PaymentDeadline'); ph.reqsDue = due('RequirementsDeadline'); ph.waitReply = due('WaitlistReplyBy');

  // Applicants: new rows, decisions so far, flags
  const ap = ss_().getSheetByName(SHEET.APPLICANTS);
  if (ap && ap.getLastRow() > 1) {
    const rows = ap.getRange(2, 1, ap.getLastRow() - 1, cols_().length).getValues();
    rows.forEach(v => {
      const d = toObject_(v);
      if (!String(d.ApplicantID || '').trim()) return;
      out.apps.total++;
      const st = String(d.Status || 'SUBMITTED'); out.apps.byStatus[st] = (out.apps.byStatus[st] || 0) + 1;
      if (st === 'WAITLISTED') ph.waitlisted++;
      if (st === 'REJECTED') ph.rejected++;
      if (st === 'ACCEPTED' || st === 'CONFIRMED') {
        ph.accepted++; if (st === 'CONFIRMED') ph.confirmed++;
        const pay = String(d.Payment || 'NONE'), req = String(d.Requirements || 'NONE');
        if (pay in ph.pay) ph.pay[pay]++;
        if (req in ph.reqs) ph.reqs[req]++;
        if (pay === 'VERIFIED') ph.paid++;
        if (req === 'SUBMITTED' || req === 'APPROVED') ph.reqsDone++;
        if (String(d.RevealSeen || '').trim()) ph.revealSeen++;
        if (/^NOT SENT/.test(String(d.PaymentVerifiedMail || ''))) ph.stuck.push(d.ApplicantID);   // the verified email failed; clear the cell to retry
      }
      const isNew = inWin(asDate(d.Timestamp));
      if (isNew) { out.apps.newCount++; out.apps.newIds.push(d.ApplicantID); }
      if (String(d.IntegrityFlags || '').trim()) {
        out.flaggedTotal++;
        if (isNew) out.flagged.push({ id: d.ApplicantID, flags: String(d.IntegrityFlags).replace(/^FLAG: /, '') });
      }
    });
  }
  // Pre-LEADS registrations
  const pl = ss_().getSheetByName(SHEET.PRELEADS);
  if (pl && pl.getLastRow() > 1) {
    const ts = pl.getRange(2, 1, pl.getLastRow() - 1, 1).getValues();
    ts.forEach(r => { if (r[0]) { out.preleads.total++; if (inWin(asDate(r[0]))) out.preleads.newCount++; } });
  }
  // Messages from upper batches (the public message page writes this tab; no tab yet = nothing to report)
  let um = null; const lid = PropertiesService.getScriptProperties().getProperty('LETTERS_SHEET_ID');
  try { um = (lid ? SpreadsheetApp.openById(lid) : ss_()).getSheetByName('UpperBatchMessages'); } catch (e) { console.error('Letters sheet: ' + (e && e.message)); }
  if (um && um.getLastRow() > 1) {
    const v = um.getDataRange().getValues(), head = v[0].map(x => String(x).trim());
    const at = head.indexOf('Timestamp'), name = head.indexOf('Name'), batch = head.indexOf('Batch');
    if (at >= 0) v.slice(1).forEach(row => {
      if (!row[at]) return;
      out.messages.total++;
      if (!inWin(asDate(row[at]))) return;
      out.messages.newCount++;
      out.messages.from.push((name >= 0 && String(row[name]).trim() || 'No name') + (batch >= 0 && String(row[batch]).trim() ? ' (' + String(row[batch]).trim() + ')' : ''));
    });
  }
  // Activity: errors, browser errors, slow calls, user reports
  const act = ss_().getSheetByName(SHEET.ACTIVITY);
  if (act && act.getLastRow() > 1) {
    const n = Math.min(act.getLastRow() - 1, 6000);   // the newest rows are at the bottom
    const rows = act.getRange(act.getLastRow() - n + 1, 1, n, ACTIVITY_HEAD.length).getValues();
    const err = {}, cli = {};
    rows.forEach(([when, level, who, page, event, details]) => {
      if (!inWin(asDate(when))) return;
      const first = String(details || '').split('\n')[0].slice(0, 140);
      if (level === 'ERROR') {
        const bucket = /^client_/.test(event) ? cli : err, k = event + ' | ' + first.replace(/\d+/g, '#');
        (bucket === cli ? out.client : out.errors).total++;
        bucket[k] = bucket[k] || { event: event, sample: first, page: page, count: 0, people: {} };
        bucket[k].count++; if (who) bucket[k].people[who] = 1;
      } else if (level === 'WARN' && / \(slow\)$/.test(event)) out.slow++;
      if (/^report_issue( \(slow\))?$/.test(event) && /^sent /.test(String(details))) out.reports.push({ when: when, who: who, page: page, id: String(details).slice(5) });
      if (/^payment_mail/.test(event)) {   // PaymentMail.gs: one row per email (and a WARN when one could not go out)
        if (/^received email sent/.test(String(details))) ph.proofsNew++;   // one per proof upload
        else if (/^verified email sent/.test(String(details))) ph.verifiedMailsNew++;
        else if (level === 'WARN') ph.mailFails++;
      }
      if (/^reveal_(finished|skipped|replayed)/.test(event)) ph.filmPlays++;
    });
    const top = o => Object.keys(o).map(k => Object.assign(o[k], { people: Object.keys(o[k].people).length })).sort((a, b) => b.count - a.count).slice(0, 12);
    out.errors.groups = top(err); out.client.groups = top(cli);
  }
  try { out.alertsToday = Number(CacheService.getScriptCache().get('iss:sent:' + manilaDay_()) || 0); } catch (e) { /* fine */ }
  return out;
}

/**
 * The report email's HTML, built the same dark-mode-safe way as the payment emails (PaymentMailHtml.gs, EMAIL_DARK_MODE.md):
 * every surface is an image tile (never background-color, except the red stamp button), every text colour is also a class
 * re-declared for dark mode and Outlook, color-scheme "light only", and the Gmail iOS fix div at the end.
 * Reading order: what needs you today (typed on paper in a folder, with the links) → six numbers → the details → footer.
 */
function statusHtml_(r) {
  const I = PM_IMG_, ph = r.phase, esc = pm_esc_;
  const C = { text: '#d8d8d3', head: '#f0efe9', muted: '#85858a', red: '#ff3038', ok: '#8fd694', paper: '#211f19', ink: '#a32620', yellowText: '#111100', line: '#3a3a3f' };
  const MONO = "'JetBrains Mono', Menlo, Consolas, 'SF Mono', monospace", TYPE = "'Special Elite', 'Courier New', Courier, monospace",
        OS = "'VT323', 'Lucida Console', Monaco, Consolas, monospace", CLOSE = "'Courier Prime', 'Courier New', Courier, monospace";
  const bg = k => "background-image:url('" + I[k] + "');background-repeat:repeat;";
  const pl = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
  const fmt = (d, f) => Utilities.formatDate(d, 'Asia/Manila', f);
  const span = (cls, color, t, bold) => '<span class="' + cls + '" style="color:' + color + ';' + (bold ? 'font-weight:bold;' : '') + '">' + t + '</span>';
  const red = t => span('t-red', C.red, t, true), ok = t => span('t-ok', C.ok, t, true), dim = t => span('t-muted', C.muted, t);
  const bad = n => n ? red(n) : ok(0);   // a count where anything above zero is a problem
  const daysTo = d => d ? Math.ceil((d.getTime() - Date.now()) / 864e5) : -1;
  const lettersId = PropertiesService.getScriptProperties().getProperty('LETTERS_SHEET_ID');
  const lettersUrl = lettersId ? 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(lettersId) + '/edit' : sheetUrl_();

  // ---------- what needs someone today ----------
  const todo = [];
  if (r.errors.total) todo.push([pl(r.errors.total, 'error') + ' on the server', 'The one that came up most: ' + esc(r.errors.groups[0].event) + ', ' + r.errors.groups[0].count + ' times. Open the Activity tab and filter Level to ERROR.']);
  if (r.client.total) todo.push([pl(r.client.total, 'error') + ' in people&rsquo;s browsers', 'Mostly on ' + esc(r.client.groups[0].page || 'one page') + '. The details are further down.']);
  if (r.reports.length) todo.push([pl(r.reports.length, 'issue report') + ' from people', 'Each full report is in the issue inbox.']);
  if (!ph.released && r.flagged.length) todo.push([pl(r.flagged.length, 'new flagged application'), esc(r.flagged.slice(0, 10).map(f => f.id).join(', ')) + '. A flag means read it closely, not that it&rsquo;s proof of anything.']);
  if (ph.released) {
    const unpaid = ph.accepted - ph.paid - ph.pay.SUBMITTED, noReqs = ph.accepted - ph.reqsDone;
    if (ph.pay.SUBMITTED) todo.push([pl(ph.pay.SUBMITTED, 'proof') + ' of payment waiting to be verified', 'Tick them in [05] Payment Tracker; the portal catches up within 5 minutes.']);
    if (ph.stuck.length) todo.push(['The payment-verified email didn&rsquo;t go out for ' + ph.stuck.length, esc(ph.stuck.slice(0, 20).join(', ')) + '. Clear Applicants › PaymentVerifiedMail and it tries again.']);
    if (ph.mailFails) todo.push([pl(ph.mailFails, 'payment email') + ' failed to send', 'The reason is in the Activity tab (Level WARN, event payment_mail).']);
    if (ph.reqs.SUBMITTED) todo.push([ph.reqs.SUBMITTED + ' PNF + D&amp;U dropped off', 'Check them, then tick them in [04] PNF &amp; DNU Tracker.']);
    const pd = daysTo(ph.payDue), rd = daysTo(ph.reqsDue);
    if (pd >= 0 && pd <= 2 && unpaid > 0) todo.push(['The payment deadline is ' + (pd ? 'in ' + pl(pd, 'day') : 'today'), pl(unpaid, 'accepted applicant') + ' still haven&rsquo;t sent a proof.']);
    if (rd >= 0 && rd <= 2 && noReqs > 0) todo.push(['The PNF + D&amp;U deadline is ' + (rd ? 'in ' + pl(rd, 'day') : 'today'), noReqs + ' of ' + ph.accepted + ' haven&rsquo;t dropped theirs off yet.']);
  }
  if (r.messages.newCount) todo.push([pl(r.messages.newCount, 'new letter'), 'Read them in the LEADS letters sheet and mark each one APPROVED or HIDDEN.']);
  const tagline = todo.length ? pl(todo.length, 'thing needs', 'things need') + ' you today.' : 'All quiet. Nothing needs you today.';

  // ---------- building blocks ----------
  const winBtns = '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right"><tr>' + ['_', '&#9633;', '&times;'].map(g =>
    '<td width="18" height="16" align="center" valign="middle" style="width:18px;height:16px;' + bg('bg_grey') + 'border-top:2px solid #ffffff;border-left:2px solid #ffffff;border-bottom:2px solid #5a5a5a;border-right:2px solid #5a5a5a;font-family:' + MONO + ';font-size:11px;line-height:12px;font-weight:bold;color:#000000;">' + g + '</td>').join('<td width="3" style="width:3px;font-size:0;line-height:0;">&nbsp;</td>') + '</tr></table>';
  const p = (html, mb) => '<p class="t-paper" style="margin:0 0 ' + (mb === undefined ? 14 : mb) + 'px 0;font-family:' + TYPE + ';font-size:16px;line-height:24px;color:' + C.paper + ';">' + html + '</p>';
  const item = (i, t) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0;"><tr>' +
    '<td valign="top" class="t-rust" style="width:30px;font-family:' + MONO + ';font-size:15px;line-height:24px;font-weight:bold;color:' + C.ink + ';">' + (i + 1) + '.</td>' +
    '<td valign="top" class="t-paper" style="font-family:' + TYPE + ';font-size:16px;line-height:24px;color:' + C.paper + ';"><strong class="t-paper" style="color:' + C.paper + ';border-bottom:2px solid ' + C.ink + ';">' + t[0] + '</strong><br>' + t[1] + '</td></tr></table>';
  const stamp = (href, label) => '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:6px 0 8px 0;">' +
    '<a href="' + esc(href) + '" target="_blank" style="display:block;text-decoration:none;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#a32620;border:2px solid #571210;border-radius:3px;box-shadow:0 4px 0 #571210;"><tr><td style="padding:4px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border:1px dashed #f0c9b6;border-radius:2px;"><tr><td align="center" class="btn-t" style="padding:12px 10px;font-family:' + MONO + ';font-size:14px;line-height:20px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#fff4e0;">' +
    '<span class="t-btn" style="color:#fff4e0;">' + label + '&nbsp;&nbsp;&#8594;</span></td></tr></table></td></tr></table></a></td></tr></table>';
  const stamp2 = (href, label) => '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:4px 0 2px 0;">' +
    '<a href="' + esc(href) + '" target="_blank" style="display:block;text-decoration:none;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border:2px solid #a32620;border-radius:3px;"><tr>' +
    '<td class="t-rust btn2-t" style="padding:9px 16px 8px 16px;font-family:' + MONO + ';font-size:13px;line-height:18px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#a32620;">' + label + '&nbsp;&nbsp;&#8594;</td></tr></table></a></td></tr></table>';
  const folder = (tab, inner) =>
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="t-paper" style="' + bg('bg_manila') + 'padding:5px 16px 4px 16px;border-top:2px solid #e7d6a6;border-left:2px solid #e7d6a6;border-right:3px solid #a8925a;border-radius:7px 7px 0 0;font-family:' + TYPE + ';font-size:12px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:#2b2418;">' + tab + '</td></tr></table>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="' + bg('bg_manila') + 'border-top:2px solid #e7d6a6;border-left:2px solid #e7d6a6;border-bottom:5px solid #a8925a;border-right:3px solid #a8925a;box-shadow:4px 5px 0 rgba(0,0,0,0.5);"><tr><td class="folder-pad" style="padding:12px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="' + bg('bg_paper') + 'box-shadow:2px 3px 0 rgba(0,0,0,0.3);"><tr><td class="memo-pad" style="padding:22px 22px 20px 22px;">' + inner + '</td></tr></table></td></tr></table>';
  const tile = (n, label, alarm) => '<td class="tile" width="33%" valign="top" style="width:33%;' + bg('bg_panel') + 'border:1px solid ' + C.line + ';padding:12px 10px 10px 12px;">' +
    '<div class="tile-n ' + (alarm ? 't-red' : 't-head') + '" style="font-family:' + MONO + ';font-size:26px;line-height:30px;font-weight:800;color:' + (alarm ? C.red : C.head) + ';">' + n + '</div>' +
    '<div class="t-muted" style="padding-top:4px;font-family:' + MONO + ';font-size:10px;line-height:14px;letter-spacing:1px;text-transform:uppercase;color:' + C.muted + ';">' + label + '</div></td>';
  const tiles = list => '<table role="presentation" width="100%" cellpadding="0" cellspacing="6" border="0">' +
    [list.slice(0, 3), list.slice(3, 6)].map(row => '<tr>' + row.map(t => tile(t[0], t[1], t[2])).join('') + '</tr>').join('') + '</table>';
  const sec = (title, rows, note) => '<tr><td class="pad" style="padding:24px 30px 0 30px;">' +
    '<div class="t-head" style="font-family:' + MONO + ';font-size:12px;line-height:16px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:' + C.head + ';border-left:3px solid ' + C.red + ';padding-left:10px;">' + title + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;border-top:1px dashed ' + C.line + ';">' + rows.map(x =>
      '<tr><td class="t-muted kv-l" valign="top" style="padding:8px 10px 8px 0;width:38%;font-family:' + MONO + ';font-size:11px;line-height:19px;letter-spacing:1px;text-transform:uppercase;color:' + C.muted + ';border-bottom:1px dashed ' + C.line + ';">' + x[0] + '</td>' +
      '<td class="t-text" valign="top" style="padding:8px 0;font-family:' + MONO + ';font-size:13px;line-height:19px;color:' + C.text + ';border-bottom:1px dashed ' + C.line + ';">' + x[1] + '</td></tr>').join('') + '</table>' +
    (note ? '<div class="t-muted" style="padding-top:6px;font-family:' + MONO + ';font-size:11px;line-height:17px;color:' + C.muted + ';">' + note + '</div>' : '') + '</td></tr>';
  const groups = (gs, where, none) => gs.length ? gs.slice(0, 8).map(g => [g.count + '&times; ' + dim('(' + pl(g.people, 'person', 'people') + ')'),
    esc(where(g)) + '<br>' + span('t-muted', C.muted, '<span style="font-size:11px;line-height:16px;">' + esc(g.sample) + '</span>')]) : [['Today', ok(none)]];

  // ---------- the numbers and the details ----------
  const left = ph.accepted - ph.paid - ph.pay.SUBMITTED;
  const nums = ph.released ? [[ph.proofsNew, 'proofs in (24h)'], [ph.paid + '/' + ph.accepted, 'paid, verified'], [ph.reqsDone + '/' + ph.accepted, 'PNF + D&amp;U in'],
      [r.messages.newCount, 'new letters'], [r.errors.total, 'errors', r.errors.total > 0], [r.reports.length, 'issue reports', r.reports.length > 0]]
    : [[r.apps.newCount, 'new applications'], [r.preleads.newCount, 'pre-leads sign-ups'], [r.flagged.length, 'flagged', r.flagged.length > 0],
      [r.messages.newCount, 'new letters'], [r.errors.total, 'errors', r.errors.total > 0], [r.reports.length, 'issue reports', r.reports.length > 0]];
  const details = (ph.released ? [
    sec('Results', [['Accepted', ph.accepted + (ph.confirmed ? ' ' + dim('(' + ph.confirmed + ' confirmed)') : '')], ['Waitlisted', ph.waitlisted + ' ' + dim('reply by ' + esc(statusDue_(ph.waitReply)))], ['Not selected', ph.rejected]]),
    sec('Payment', [['Deadline', esc(statusDue_(ph.payDue))], ['Verified', ph.pay.VERIFIED], ['Proof in, to verify', ph.pay.SUBMITTED], ['Proof rejected', bad(ph.pay.REJECTED)], ['Not sent yet', left]]),
    sec('PNF + D&amp;U', [['Deadline', esc(statusDue_(ph.reqsDue))], ['Approved', ph.reqs.APPROVED], ['Dropped off', ph.reqs.SUBMITTED], ['One of two', ph.reqs.PARTIAL], ['Returned', bad(ph.reqs.RETURNED)], ['Nothing yet', ph.reqs.NONE]],
      'They open once a proof of payment is in.'),
    sec('Emails and the film (24h)', [['Proof received', ph.proofsNew], ['Payment verified', ph.verifiedMailsNew], ['Failed', bad(ph.mailFails)], ['Results film', ph.revealSeen + ' of ' + ph.accepted + ' have watched it ' + dim('(' + pl(ph.filmPlays, 'play') + ' today)')]])
  ] : [
    sec('Applications', [['On file', r.apps.total + ' ' + dim(Object.keys(r.apps.byStatus).map(k => esc(k) + ' ' + r.apps.byStatus[k]).join(' &middot; '))],
      ['New (24h)', r.apps.newIds.length ? esc(r.apps.newIds.slice(0, 40).join(', ')) + (r.apps.newIds.length > 40 ? ' &hellip;' : '') : '0'], ['Pre-LEADS', r.preleads.newCount + ' new ' + dim('(' + r.preleads.total + ' in total)')]]),
    sec('Flagged (new)', r.flagged.length ? r.flagged.map(f => [esc(f.id), esc(f.flags)]) : [['Today', ok('none flagged')]],
      r.flaggedTotal ? r.flaggedTotal + ' flagged in total, in Applicants › IntegrityFlags.' : '')
  ]).concat([
    sec('Letters', [['New (24h)', r.messages.newCount], ['In total', r.messages.total]].concat(r.messages.from.length ? [['From', esc(r.messages.from.slice(0, 30).join(', ')) + (r.messages.from.length > 30 ? ' &hellip;' : '')]] : [])),
    sec('Errors on the server', groups(r.errors.groups, g => g.event, 'none')),
    sec('Errors in people&rsquo;s browsers', groups(r.client.groups, g => g.page || g.event, 'none')),
    sec('Issues people reported', r.reports.length ? r.reports.map(x => [esc(x.id), 'from ' + esc(x.who) + ' on ' + esc(x.page)]) : [['Today', ok('none')]]),
    sec('Speed', [['Over 8 seconds', bad(r.slow)]].concat(r.alertsToday ? [['Repeat alerts', r.alertsToday + ' went out today']] : []))
  ]).join('\n');

  const memo = (todo.length ? p('Good morning. Here&rsquo;s what came in since yesterday, starting with what needs someone:', 16) + todo.map((t, i) => item(i, t)).join('')
      : p('Good morning. Nothing needs anyone today. The numbers below are for the record.', 16)) +
    '<div style="height:6px;font-size:0;line-height:0;">&nbsp;</div>' + stamp(sheetUrl_(), 'Open the portal sheet') + stamp2(lettersUrl, 'Open the letters sheet');
  const when = fmt(r.from, 'MMM d, h:mm a') + ' to ' + fmt(r.to, 'MMM d, h:mm a');
  const day = fmt(r.to, 'EEE, MMM d').toUpperCase(), clock = fmt(r.to, 'HH:mm:ss');
  const pre = tagline + ' ' + nums.map(n => n[0] + ' ' + n[1].replace(/&amp;/g, '&')).join(', ');

  return '<!DOCTYPE html>\n<html lang="en" xmlns="http://www.w3.org/1999/xhtml">\n<head>\n' +
'  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <meta name="x-apple-disable-message-reformatting">\n' +
'  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">\n  <meta name="color-scheme" content="light only">\n  <meta name="supported-color-schemes" content="light">\n' +
'  <title>Eyes on LEADS daily report</title>\n' +
'  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700;800&family=Special+Elite&family=VT323&family=Courier+Prime:wght@400;700&display=swap" rel="stylesheet">\n' +
'  <style>\n    :root { color-scheme: light only; supported-color-schemes: light; }\n' +
"    html, body { background-image:url('" + I.bg_outer + "'); }\n" +
'    body, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }\n    table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }\n    img { border:0; outline:none; text-decoration:none; }\n    a { text-decoration:none; }\n' +
'    u + .body .gmail-fix { display:none; }\n' +
'    @media (prefers-color-scheme: dark) {\n' +
'      .t-text { color:' + C.text + ' !important; } .t-head { color:' + C.head + ' !important; } .t-muted { color:' + C.muted + ' !important; } .t-red { color:' + C.red + ' !important; } .t-ok { color:' + C.ok + ' !important; }\n' +
'      .t-paper { color:' + C.paper + ' !important; } .t-yellow { color:' + C.yellowText + ' !important; } .t-rust { color:' + C.ink + ' !important; } .t-btn { color:#fff4e0 !important; }\n    }\n' +
'    [data-ogsc] .t-text { color:' + C.text + ' !important; } [data-ogsc] .t-head { color:' + C.head + ' !important; } [data-ogsc] .t-muted { color:' + C.muted + ' !important; } [data-ogsc] .t-red { color:' + C.red + ' !important; } [data-ogsc] .t-ok { color:' + C.ok + ' !important; }\n' +
'    [data-ogsc] .t-paper { color:' + C.paper + ' !important; } [data-ogsc] .t-yellow { color:' + C.yellowText + ' !important; } [data-ogsc] .t-rust { color:' + C.ink + ' !important; } [data-ogsc] .t-btn { color:#fff4e0 !important; }\n' +
'    @media only screen and (max-width:480px) {\n' +
'      .container { width:100% !important; } .pad { padding-left:16px !important; padding-right:16px !important; } .frame-pad { padding-left:6px !important; padding-right:6px !important; }\n' +
'      .memo-pad { padding-left:16px !important; padding-right:16px !important; } .folder-pad { padding-left:8px !important; padding-right:8px !important; }\n' +
'      .tile { padding:10px 6px 8px 8px !important; } .tile-n { font-size:21px !important; line-height:26px !important; } .kv-l { width:42% !important; }\n' +
'      .btn-t { font-size:12px !important; letter-spacing:1px !important; } .btn2-t { font-size:12px !important; letter-spacing:1px !important; padding-left:12px !important; padding-right:12px !important; }\n' +
'      .tagline { font-size:13px !important; line-height:19px !important; } .mobile-hide { display:none !important; } .win-title { font-size:13px !important; letter-spacing:0 !important; }\n' +
'      .rec-bar { font-size:9px !important; letter-spacing:1px !important; padding-left:14px !important; padding-right:14px !important; }\n    }\n  </style>\n</head>\n' +
'<body class="body" style="margin:0;padding:0;' + bg('bg_outer') + '">\n' +
'  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;">' + esc(pre) + ' &zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>\n' +
'  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="' + bg('bg_outer') + '"><tr><td align="center" class="frame-pad" style="padding:20px 10px 30px 10px;' + bg('bg_outer') + '">\n' +
'  <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;' + bg('grain') + 'border-top:2px solid #707070;border-left:2px solid #707070;border-bottom:2px solid #000000;border-right:2px solid #000000;">\n' +
    // title bar + REC bar
'    <tr><td style="background-image:url(\'' + I.bar_blue + '\');background-repeat:no-repeat;background-size:100% 100%;padding:3px 4px 3px 8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
'<td class="win-title" valign="middle" style="font-family:' + OS + ';font-size:13px;line-height:21px;letter-spacing:1px;color:#ffffff;text-transform:uppercase;white-space:nowrap;">&#9673;&nbsp; EYES ON LEADS<span class="mobile-hide"> // DAILY REPORT</span></td>' +
'<td align="right" valign="middle" style="width:66px;white-space:nowrap;">' + winBtns + '</td></tr></table></td></tr>\n' +
'    <tr><td class="pad rec-bar" style="padding:8px 26px;' + bg('bg_outer') + 'border-bottom:1px solid ' + C.line + ';font-family:' + MONO + ';font-size:10px;line-height:17px;letter-spacing:2px;text-transform:uppercase;">' +
'<img src="' + I.rec + '" width="14" height="14" alt="&#9679;" style="display:inline-block;vertical-align:middle;border:0;width:14px;height:14px;"> ' + span('t-red', C.red, 'REC', true) + ' ' +
span('t-muted', C.muted, '<span class="mobile-hide">&nbsp; CAM 00 &nbsp;</span> <strong class="t-head" style="color:' + C.head + ';">' + clock + '</strong> &nbsp;//&nbsp; LAST 24 HOURS') + '</td></tr>\n' +
    // headline
'    <tr><td class="pad" style="padding:24px 30px 0 30px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="' + bg('bg_yellow') + 'padding:4px 10px;font-family:' + MONO + ';font-size:12px;line-height:15px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">' +
span('t-yellow', C.yellowText, 'DAILY REPORT // ' + esc(day)) + '</td></tr></table>' +
'<div style="padding-top:12px;font-size:0;line-height:0;"><img src="' + I.title + '" width="534" height="96" alt="EYES ON LEADS" style="display:block;border:0;width:100%;max-width:534px;height:auto;"></div>' +
'<div class="tagline ' + (todo.length ? 't-red' : 't-head') + '" style="padding-top:16px;font-family:' + MONO + ';font-size:15px;line-height:21px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:' + (todo.length ? C.red : C.head) + ';">' + tagline + '</div>' +
'<div class="t-muted" style="padding-top:6px;font-family:' + MONO + ';font-size:11px;line-height:16px;letter-spacing:1px;color:' + C.muted + ';">' + esc(when) + ' (Manila)</div></td></tr>\n' +
    // what needs you, then the numbers, then the details
'    <tr><td class="pad" style="padding:20px 30px 0 30px;">' + folder(todo.length ? 'Needs you today // ' + todo.length : 'Needs you today // 0', memo) + '</td></tr>\n' +
'    <tr><td class="pad" style="padding:22px 24px 0 24px;">' + tiles(nums) + '</td></tr>\n' + details + '\n' +
    // sign-off + footer
'    <tr><td class="pad" style="padding:30px 30px 16px 30px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle">' +
'<div class="t-head" style="font-family:' + CLOSE + ';font-size:19px;line-height:26px;font-weight:bold;text-transform:uppercase;color:' + C.head + ';border-left:5px solid ' + C.red + ';padding-left:14px;">That&rsquo;s the night.<br>' + span('t-red', C.red, 'Same time tomorrow.') + '</div></td>' +
'<td width="96" align="right" valign="middle" style="width:96px;padding-left:10px;font-size:0;line-height:0;"><img src="' + I.peek + '" width="90" height="48" alt="" style="display:block;border:0;width:90px;height:auto;margin:0 0 0 auto;"></td></tr></table></td></tr>\n' +
'    <tr><td class="pad" style="padding:12px 30px;' + bg('bg_panel') + 'border-top:1px solid ' + C.line + ';font-family:' + MONO + ';font-size:10px;line-height:16px;letter-spacing:1px;">' + span('t-muted', C.muted,
'The portal sends this at 8 AM on days when something happened (StatusReport.gs). The full log is in the Activity tab. To change who gets it, edit Settings › StatusReportEmail.') + '</td></tr>\n' +
'  </table>\n  </td></tr></table>\n' +
'  <div class="gmail-fix" style="display:none;white-space:nowrap;font:15px courier;line-height:0;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</div>\n</body>\n</html>';
}

/** "Fri, Nov 20, 11:59 PM (6 days left)" / "passed" / "not set". */
function statusDue_(d) {
  if (!d) return 'not set';
  const days = Math.ceil((d.getTime() - Date.now()) / 864e5);
  return Utilities.formatDate(d, 'Asia/Manila', 'EEE, MMM d, h:mm a') + (days < 0 ? ' (passed)' : days === 0 ? ' (today)' : ' (' + days + ' day' + (days === 1 ? '' : 's') + ' left)');
}

function statusText_(r) {
  const ph = r.phase;
  const head = ph.released ? [
    'Proofs in (24h): ' + ph.proofsNew,
    'Paid (verified): ' + ph.paid + ' of ' + ph.accepted + ' · proof in, to verify: ' + ph.pay.SUBMITTED + ' · rejected: ' + ph.pay.REJECTED + ' · payment deadline ' + statusDue_(ph.payDue),
    'PNF + D&U in: ' + ph.reqsDone + ' of ' + ph.accepted + ' (approved ' + ph.reqs.APPROVED + ') · deadline ' + statusDue_(ph.reqsDue),
    'Payment emails (24h): ' + ph.proofsNew + ' received, ' + ph.verifiedMailsNew + ' verified, ' + ph.mailFails + ' failed',
    'Results film watched: ' + ph.revealSeen + ' of ' + ph.accepted,
    'Waitlisted: ' + ph.waitlisted + ' · reply by ' + statusDue_(ph.waitReply)
  ] : [
    'New applications: ' + r.apps.newCount + ' (' + r.apps.total + ' on file)',
    'Pre-LEADS sign-ups: ' + r.preleads.newCount + ' (' + r.preleads.total + ' total)',
    'Flagged (new): ' + (r.flagged.map(f => f.id + ' ' + f.flags).join('; ') || 'none')
  ];
  return ['Eyes on LEADS daily report', ''].concat(head, [
    'Letters (24h): ' + r.messages.newCount + ' (' + r.messages.total + ' total)' + (r.messages.from.length ? ' from ' + r.messages.from.slice(0, 40).join(', ') : ''),
    'Server errors: ' + r.errors.total + (r.errors.groups.length ? ' — ' + r.errors.groups.map(g => g.count + 'x ' + g.event).join(', ') : ''),
    'Browser errors: ' + r.client.total,
    'Issue reports: ' + r.reports.length,
    'Slow calls: ' + r.slow, '', 'Open the Sheet: ' + sheetUrl_()]).join('\n');
}

/** Drops alert counters an older version kept in Script Properties (they now live in CacheService). */
function statusCleanProps_() {
  try {
    const props = PropertiesService.getScriptProperties();
    props.getKeys().forEach(k => { if (k.indexOf('iss:') === 0) props.deleteProperty(k); });
  } catch (e) { /* fine */ }
}

/** Installs the 8 AM daily report (run once from the editor as the owner; safe to run again). */
function setup_statusReport() {
  ownerOnly_();
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'status_dailyReport').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('status_dailyReport').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Manila').create();
  return 'Daily status report installed (8 AM Manila) to ' + (statusTo_() || '(set Settings › StatusReportEmail)') + '.';
}
