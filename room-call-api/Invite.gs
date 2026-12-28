/**
 * Invite.gs: the Room Call invite. One email per player with their own link and the game time.
 * Same family as the payment emails (PaymentMailHtml.gs in the portal; the rules are in EMAIL_DARK_MODE.md): every surface
 * is a hosted picture, never a background colour, except the red stamp button; every text colour is a class that dark mode
 * gets told again; the gmail-fix block comes last.
 */
const MAIL_IMG = {   // the shared tiles (EMAIL_DARK_MODE.md). The invite's own pictures are in docs/mail/room
  grain: 'https://i.imgur.com/02P7pBN.png', rec: 'https://i.imgur.com/n5qzW3m.gif', bar: 'https://i.imgur.com/ZplW8Fl.png', edge: 'https://i.imgur.com/64X5i55.png', grey: 'https://i.imgur.com/BkStD1h.png',
  outer: 'https://i.imgur.com/V8jQqbw.png', panel: 'https://i.imgur.com/ZtlO7pz.png', paper: 'https://i.imgur.com/LZ8xRXB.png', yellow: 'https://i.imgur.com/uZqf0CR.png'
};
const MAIL = { from: 'I.R.I.S. // LEADS 2627', minutes: 4.5 };   // Google stops a run at 6 minutes

/** To whoever clicks it, and nobody else. Uses their own link if they're a player, otherwise the practice round. */
function send_test_invite() {
  menu_('Send me a test invite', (mode, s) => {
    const to = email_(Session.getEffectiveUser().getEmail()); if (!to) return 'Google didn\'t say which account you are using, so nothing was sent.';
    const g = game_(mode), mine = rows_(tab_('Players', mode)).find(r => email_(r.Email) === to && String(r.Cards).trim() !== '0');
    const v = invite_({ Token: mine ? mine.Token : '', ApplicantID: mine ? mine.ApplicantID : 'APP-0000' }, 'Agent', g);
    mail_(to, '[TEST] ' + v.subject, v);
    return 'Sent to ' + to + '. ' + (mine ? 'The link in it is your own.' : 'You aren\'t a player, so its link opens the practice round.') + (s.GAME_START || mode === 'R' ? '' : ' GAME_START is empty, so the email says the time is coming.');
  });
}

/** Everybody with a link and cards who hasn't been sent one. Safe to run again: InviteSentAt is filled in as each one goes. */
function send_invites() {
  menu_('Send Room Call invites', mode => {
    const g = game_(mode); if (!g || !g.start) return 'Fill in ' + (mode === 'R' ? 'REHEARSAL_START' : 'GAME_START') + ' in Settings first. The invite says when the game is.';
    if (g.start < Date.now()) return 'The game time in Settings has passed, so nothing was sent.';
    const sh = tab_('Players', mode), head = head_(sh), col = head.indexOf('InviteSentAt') + 1, tok = head.indexOf('Token') + 1; if (!col) return 'The Players tab has no InviteSentAt column. Run setup_sheet.';
    const all = rows_(sh).filter(r => TOKEN.test(String(r.Token).trim()) && email_(r.Email)), due = all.filter(r => Number(r.Cards) > 0 && !r.InviteSentAt), none = all.filter(r => String(r.Cards).trim() === '').length;
    if (!due.length) return none ? 'Nobody to send to: ' + plural_(none, 'player') + ' still need cards. Run Deal cards.' : 'Everybody has their invite already.';
    // several Google accounts in one browser: Google can run this as another one than the Sheet seems to be open in
    const from = email_(Session.getEffectiveUser().getEmail()), at = e => e.split('@')[1] || '';
    if (!from || !due.some(r => at(email_(r.Email)) === at(from))) return 'Google is running this as ' + (from || 'an account it won\'t name') + ', which isn\'t a school account, so nothing was sent. Open the Sheet in a window where only your Ateneo account is signed in.';
    const quota = MailApp.getRemainingDailyQuota(), now = Math.min(due.length, quota);
    if (!now) return 'Google\'s email limit for today is used up. Try again tomorrow.';
    if (!ask_('Send Room Call invites' + (mode === 'R' ? ' (rehearsal, core team only)' : ''), 'This emails ' + plural_(now, 'player') + ' now, from ' + from + '. The game time in it is ' + when_text_(g.start) + '.' +
      (now < due.length ? '\n\n' + plural_(due.length - now, 'more player') + ' will have to wait: that is all Google lets you send today.' : '') + (none ? '\n\n' + plural_(none, 'player') + ' without cards will be skipped.' : '') + '\n\nSend them?')) return null;
    const nick = {}; if (mode === 'L') applicants_().forEach(a => { nick[id_(a.id)] = a.nick; });
    const began = Date.now(), failed = []; let sent = 0;
    for (const r of due.slice(0, now)) {
      if (Date.now() - began > MAIL.minutes * 60000) break;
      const cell = sh.getRange(r._row, col);
      if (String(sh.getRange(r._row, tok).getValue()).trim() !== String(r.Token).trim()) return 'Somebody moved the rows while this was running. ' + plural_(sent, 'invite') + ' went out. Run it again for the rest.';
      cell.setValue(new Date()); SpreadsheetApp.flush();   // marked first: a stop halfway can never send anybody two
      try { const v = invite_(r, nick[id_(r.ApplicantID)] || 'Agent', g); mail_(email_(r.Email), v.subject, v); sent++; }
      catch (err) { cell.setValue(''); failed.push(String(r.ApplicantID)); console.error('invite to ' + r.ApplicantID + ': ' + err); if (failed.length > 4 && !sent) break; }
    }
    return [plural_(sent, 'invite') + ' sent.', failed.length ? 'These didn\'t go out, and will be tried again next time: ' + failed.join(', ') + '.' : '', sent + failed.length < due.length ? 'Run it again for the remaining ' + (due.length - sent - failed.length) + '.' : ''];
  });
}

function mail_(to, subject, v) {
  const opts = { name: MAIL.from, htmlBody: v.html }, reply = replyTo_(); if (reply) opts.replyTo = reply;
  MailApp.sendEmail(to, subject, v.text, opts);
}
/** Replies go where the portal's own emails send them: its Settings › ContactEmail (the first one). */
function replyTo_() {
  if (replyTo_.memo != null) return replyTo_.memo;
  let out = '';
  try { const sh = other_('PORTAL_SHEET_ID').getSheetByName('Settings'), r = sh.getRange(1, 1, sh.getLastRow(), 2).getValues().find(x => String(x[0]).trim() === 'ContactEmail'); out = (String(r && r[1]).match(/[^\s,;<>]+@[^\s,;<>]+\.[A-Za-z]{2,}/) || [''])[0]; } catch (err) { out = ''; }
  return (replyTo_.memo = out);
}

/** The email for one player: { subject, text, html }. Room Call is the job I.R.I.S. gives them before they can have a room (CONTEXT.md, "The story"). */
function invite_(r, nick, g) {
  const t = String(r.Token).trim(), link = PAGE_URL + (t ? '?t=' + t : '?practice=1'), start = g && g.start ? g.start : 0, f = p => Utilities.formatDate(new Date(start), 'Asia/Manila', p);
  const name = String(nick).trim().split(/\s+/)[0].slice(0, 24) || 'Agent', mins = g ? Math.max(5, Math.round(g.every * g.max / 60 / 5) * 5) : 45, keys = g ? g.winners : 20, shape = { KEY: 'key', CROSS: 'cross', FRAME: 'frame' }[g && g.shape] || 'key';
  const v = { name: name, id: String(r.ApplicantID).trim(), link: link, start: start, day: start ? f('EEEE, MMMM d') : 'Soon', hour: start ? f('h:mm a') : 'To be announced', long: start ? 'On ' + f('EEEE') + ' at ' + f('h:mm a') : 'One of these nights',
    mins: mins >= 60 ? 'An hour at most.' : 'About ' + mins + ' minutes at most.', keys: keys, shape: shape,
    subject: start ? 'Room Call: your phone rings ' + f('EEEE') + ' at ' + f('h:mm a') : 'Room Call: your phone is about to ring', preheader: 'I have a room for you, but every lock in the building is down. I need your help.' };
  v.say = [v.long + ', the lines start coming back, one room at a time. I\'ll read out each number over the phone, and you connect it.', 'Help me finish and you pick your room before everybody else.'];
  v.steps = [['I call a room.', 'If it\'s on one of your floor plans, tap it to connect it.'], ['Connect the whole ' + shape + '.', 'Those are the shaded rooms on each plan.'], ['Call it in.', 'You get a key, which is a code that gets you into room signups early.']];
  v.count = 'There are ' + keys + ' keys. I hang up when the last one is gone.';
  v.notes = [['One key or three', 'When you call it in, you can take your key and go. Or you can stay and connect the rest of that plan for three keys, one for you and two for your friends. If the keys run out while you\'re still working on it, you leave with nothing.'],
    ['Don\'t guess', 'If you tap a room I haven\'t called, your plans lock for 20 seconds, and that\'s a warning. After three warnings, every wrong tap locks them for three minutes. I don\'t stop calling while you wait.'],
    ['Oversight has this floor', 'Now and then they redact a whole row, and those rooms have to be called again. Rooms come up more than once, so don\'t panic if you miss one.']];
  v.facts = [['Where', 'On your phone. You don\'t have to sign in to play.'], ['How long', v.mins], ['Come early', 'There\'s a practice round while you wait. If you\'re late, you can still play what\'s left.'], ['If you win', 'The front desk asks you to sign in. Use the Ateneo account you applied with.']];
  v.yours = 'This link is yours alone. It opens your floor plans and nobody else\'s, so please don\'t pass it around.';
  v.text = 'The locks are down, ' + name + '.\n\nI have a room for you, but I can\'t open it. The network is down, and every lock in the building runs on it. I need your help to get it back up.\n\n' + v.say.join(' ') + '\n\nYOUR PHONE RINGS\n' + (start ? v.day + ' at ' + v.hour : v.hour) + '\n\nYour line: ' + link + '\n' + v.yours + '\n\nHOW IT WORKS\n' +
    v.steps.map((x, i) => (i + 1) + '. ' + x.join(' ')).join('\n') + '\n' + v.count + '\n\n' + v.notes.map(x => x[0].toUpperCase() + '\n' + x[1]).join('\n\n') + '\n\n' + v.facts.map(x => x[0] + ': ' + x[1]).join('\n') + '\n\nWe have been watching. Now pick up the phone.\nI.R.I.S., from the front desk';
  v.html = inviteHtml_(v);
  return v;
}

function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/** The building at night, I.R.I.S. on the front desk, the time, the button, then how it works. Pictures: docs/mail/room (GitHub Pages), so they have to be on main before an email goes out. */
function inviteHtml_(v) {
  const C = { text: '#d8d8d3', muted: '#85858a', head: '#f0efe9', red: '#ff3038', ink: '#211f19', line: '#3a3a3f', rule: '#a8a08a', rust: '#a32620', outer: '#0c0c0e' }, ART = PAGE_URL.replace(/room-call\/$/, 'mail/room/');
  const MONO = "'JetBrains Mono', Menlo, Consolas, 'SF Mono', monospace", TYPE = "'Special Elite', 'Courier New', Courier, monospace", OS = "'VT323', 'Lucida Console', Monaco, Consolas, monospace", BIG = "Anton, Impact, 'HelveticaNeue-CondensedBlack', 'Arial Narrow', sans-serif";
  const sw = k => "background-image:url('" + MAIL_IMG[k] + "');background-repeat:repeat;", ID = esc_(v.id), T = '<table role="presentation" cellpadding="0" cellspacing="0" border="0"', W = T + ' width="100%"', q = t => esc_(t).replace(/'/g, '&rsquo;');
  const img = (file, w, h, alt, css) => '<img src="' + ART + file + '" width="' + w + '" height="' + h + '" alt="' + alt + '" style="display:block;border:0;outline:none;height:auto;' + (css || '') + '">';
  const row = (html, top, more) => '<tr><td class="pad" style="padding:' + top + 'px 30px ' + (more || 0) + 'px 30px;">' + html + '</td></tr>';
  const p = (t, cls, color, css) => '<p class="' + cls + '" style="margin:0;font-family:' + TYPE + ';font-size:16px;line-height:25px;color:' + color + ';' + (css || '') + '">' + t + '</p>';
  const label = (t, cls, color) => '<div class="' + cls + '" style="font-family:' + MONO + ';font-size:11px;line-height:17px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:' + color + ';">' + t + '</div>';
  const big = (t, cls, color, size, line, css) => '<div class="' + cls + '" style="font-family:' + BIG + ';font-size:' + size + 'px;line-height:' + line + 'px;font-weight:normal;letter-spacing:0.5px;text-transform:uppercase;color:' + color + ';' + (css || '') + '">' + t + '</div>';
  const button = W + '><tr><td align="center" style="padding:0;"><a href="' + esc_(v.link) + '" target="_blank" class="btn-link" style="display:block;text-decoration:none;">' +
    W + ' class="btn-fill" style="width:100%;background-color:' + C.rust + ';border:2px solid #571210;border-radius:3px;box-shadow:0 4px 0 #571210;"><tr><td style="padding:4px;">' + W + ' style="width:100%;border:1px dashed #f0c9b6;border-radius:2px;"><tr>' +
    '<td align="center" class="btn-t" style="padding:14px 14px;font-family:' + MONO + ';font-size:16px;line-height:22px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#fff4e0;"><span class="t-btn" style="color:#fff4e0;">Open my line&nbsp;&nbsp;&#8594;</span></td></tr></table></td></tr></table></a></td></tr></table>';
  const winBtns = T + ' align="right"><tr>' + ['_', '&#9633;', '&times;'].map(x => '<td width="18" height="16" align="center" valign="middle" style="width:18px;height:16px;' + sw('grey') + 'border-top:2px solid #ffffff;border-left:2px solid #ffffff;border-bottom:2px solid #5a5a5a;border-right:2px solid #5a5a5a;font-family:' + MONO + ';font-size:11px;line-height:12px;font-weight:bold;color:#000000;">' + x + '</td>').join('<td width="3" style="width:3px;font-size:0;line-height:0;">&nbsp;</td>') + '</tr></table>';

  const desk = W + '><tr><td class="tv" width="158" valign="top" style="width:158px;padding:0 20px 0 0;">' + img('tv.gif', 158, 147, 'I.R.I.S., a television with an eye on it', 'width:158px;max-width:100%;') + '</td><td valign="middle" style="vertical-align:middle;">' +
    label('I.R.I.S. // The front desk', 't-red', C.red) + v.say.map((t, i) => p(q(t), i ? 't-head' : 't-text', i ? C.head : C.text, 'padding-top:8px;' + (i ? 'font-weight:bold;' : ''))).join('') + '</td></tr></table>';
  const time = W + ' style="' + sw('yellow') + '"><tr><td align="center" style="padding:14px 14px 15px 14px;">' + label('Your phone rings', 't-yellow', '#111100') + big(esc_(v.start ? v.day : v.hour), 't-yellow when', '#111100', 34, 40, 'padding-top:3px;') + (v.start ? big(esc_(v.hour), 't-yellow when', '#111100', 34, 40) : '') + '</td></tr></table>';
  const step = (x, i) => '<tr><td width="34" valign="top" class="t-rust" style="width:34px;padding:' + (i ? 14 : 0) + 'px 0 0 0;font-family:' + BIG + ';font-size:28px;line-height:30px;color:' + C.rust + ';">' + (i + 1) + '</td><td valign="top" style="padding:' + (i ? 14 : 0) + 'px 0 0 0;">' + p('<strong class="t-paper" style="color:' + C.ink + ';">' + q(x[0]) + '</strong> ' + q(x[1]), 't-paper', C.ink, 'font-size:15px;line-height:22px;') + '</td></tr>';
  const line = '<div style="height:20px;font-size:0;line-height:0;border-bottom:2px dashed ' + C.rule + ';">&nbsp;</div><div style="height:18px;font-size:0;line-height:0;">&nbsp;</div>';
  const how = big('How it works', 't-rust', C.rust, 28, 34, 'padding-bottom:14px;') + W + '><tr><td class="stack plan" width="236" valign="top" style="width:236px;padding:0 22px 0 0;">' + img('plan-' + v.shape + '.png', 236, 250, 'A floor plan. The rooms that make up the ' + v.shape + ' are joined with blue cable.', 'width:236px;max-width:100%;') + '</td><td class="stack" valign="top" style="vertical-align:top;">' + W + '>' + v.steps.map(step).join('') + '</table></td></tr></table>' +
    W + ' style="margin:20px 0 0 0;"><tr><td class="t-rust" style="border-left:4px solid ' + C.rust + ';padding:2px 0 2px 14px;font-family:' + TYPE + ';font-size:17px;line-height:25px;font-weight:bold;color:' + C.rust + ';">' + q(v.count) + '</td></tr></table>' + line +
    v.notes.map((x, i) => '<div style="padding:' + (i ? 16 : 0) + 'px 0 0 0;">' + label(q(x[0]), 't-rust', C.rust) + p(q(x[1]), 't-paper', C.ink, 'padding-top:3px;font-size:15px;line-height:23px;') + '</div>').join('');
  const paper = W + ' style="' + sw('paper') + '"><tr><td style="' + sw('edge') + 'height:7px;font-size:0;line-height:0;">&nbsp;</td></tr><tr><td class="memo-pad" style="padding:22px 24px 26px 24px;">' + how + '</td></tr></table>';
  const facts = W + ' style="border-top:1px solid ' + C.line + ';">' + v.facts.map(x => '<tr><td class="t-muted fact" valign="top" width="112" style="width:112px;padding:11px 10px 10px 0;font-family:' + MONO + ';font-size:11px;line-height:20px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:' + C.muted + ';border-bottom:1px solid ' + C.line + ';">' + q(x[0]) + '</td>' +
    '<td class="t-text" valign="top" style="padding:10px 0;font-family:' + TYPE + ';font-size:15px;line-height:22px;color:' + C.text + ';border-bottom:1px solid ' + C.line + ';">' + q(x[1]) + '</td></tr>').join('') + '</table>';

  const again = pre => [['text', C.text], ['head', C.head], ['muted', C.muted], ['red', C.red], ['paper', C.ink], ['yellow', '#111100'], ['rust', C.rust], ['btn', '#fff4e0']].map(c => pre + '.t-' + c[0] + ' { color:' + c[1] + ' !important; }').join(' ');
  return '<!DOCTYPE html>\n<html lang="en" xmlns="http://www.w3.org/1999/xhtml">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="X-UA-Compatible" content="IE=edge">\n' +
'<meta name="x-apple-disable-message-reformatting">\n<meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">\n<meta name="color-scheme" content="light only">\n<meta name="supported-color-schemes" content="light">\n<title>' + esc_(v.subject) + '</title>\n' +
'<link href="https://fonts.googleapis.com/css2?family=Anton&family=JetBrains+Mono:wght@400;700;800&family=Special+Elite&family=VT323&display=swap" rel="stylesheet">\n<style>\n' +
':root { color-scheme: light only; supported-color-schemes: light; }\nhtml, body { background-image:url(\'' + MAIL_IMG.outer + '\'); }\nbody, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }\ntable, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }\ntable { border-collapse:separate; border-spacing:0; }\nimg { border:0; outline:none; text-decoration:none; }\na { text-decoration:none; }\nu + .body .gmail-fix { display:none; }\n' +
'a.btn-link:hover table.btn-fill { background-color:#b83029 !important; }\n@media (prefers-color-scheme: dark) { ' + again('') + ' }\n' + again('[data-ogsc] ') + '\n' +
'@media only screen and (max-width:480px) { .stack { display:block !important; width:auto !important; } .plan { padding:0 0 20px 0 !important; } .plan img { width:100% !important; max-width:280px !important; margin:0 auto !important; } .container { width:100% !important; } .pad, .top-pad { padding-left:16px !important; padding-right:16px !important; } .memo-pad { padding-left:18px !important; padding-right:18px !important; } .tv { width:104px !important; padding-right:14px !important; vertical-align:top !important; } .h1 { font-size:36px !important; line-height:42px !important; } .when { font-size:28px !important; line-height:34px !important; } .fact { width:84px !important; } .btn-t { font-size:15px !important; letter-spacing:1px !important; } .frame-pad { padding-left:6px !important; padding-right:6px !important; } .mobile-hide { display:none !important; } .rec-bar { font-size:9px !important; letter-spacing:1px !important; } }\n' +
'</style>\n</head>\n<body class="body" style="margin:0;padding:0;' + sw('outer') + '">\n' +
'<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:' + C.outer + ';">' + q(v.preheader) + ' &zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>\n' +
W + ' style="' + sw('outer') + '"><tr><td align="center" class="frame-pad" style="padding:20px 10px 30px 10px;' + sw('outer') + '">\n' +
T + ' class="container" width="600" style="width:600px;max-width:600px;' + sw('grain') + 'border-top:2px solid #707070;border-left:2px solid #707070;border-bottom:2px solid #000000;border-right:2px solid #000000;">\n' +
'<tr><td style="background-image:url(\'' + MAIL_IMG.bar + '\');background-repeat:no-repeat;background-size:100% 100%;padding:3px 4px 3px 8px;">' + W + '><tr><td valign="middle" style="font-family:' + OS + ';font-size:13px;line-height:21px;letter-spacing:1px;color:#ffffff;text-transform:uppercase;white-space:nowrap;">&#9673;&nbsp; EYES ON LEADS<span class="mobile-hide"> // ROOM_CALL.EXE</span></td><td align="right" valign="middle" style="width:66px;white-space:nowrap;">' + winBtns + '</td></tr></table></td></tr>\n' +
'<tr><td class="pad rec-bar" style="padding:8px 30px;' + sw('outer') + 'font-family:' + MONO + ';font-size:10px;line-height:17px;letter-spacing:2px;text-transform:uppercase;"><img src="' + MAIL_IMG.rec + '" width="14" height="14" alt="&#9679;" style="display:inline-block;vertical-align:middle;border:0;width:14px;height:14px;"> <span class="t-red" style="color:' + C.red + ';font-weight:bold;">REC</span> <span class="t-muted" style="color:' + C.muted + ';">&nbsp;CAM 05 // THE BUILDING // FILE ' + ID + '</span></td></tr>\n' +
'<tr><td style="font-size:0;line-height:0;">' + img('building.gif', 596, 381, 'The building at the end of the path at night. The sign on the roof says LEADS, and one window is lit in yellow.', 'width:100%;max-width:596px;') + '</td></tr>\n' +
row('<div class="h1 t-head" style="font-family:' + BIG + ';font-size:46px;line-height:52px;text-transform:uppercase;color:' + C.head + ';">The locks are down, ' + esc_(v.name) + '.</div>' + p('I have a room for you, but I can&rsquo;t open it. The network is down, and every lock in the building runs on it. I need your help to get it back up.', 't-text', C.text, 'padding-top:10px;font-size:17px;line-height:26px;'), 26) + '\n' +
row(desk, 24) + '\n' + row(time, 26) + '\n' + row(button, 18) + '\n' + row(p(q(v.yours), 't-muted', C.muted, 'font-size:14px;line-height:21px;'), 16) + '\n' + row(paper, 28) + '\n' + row(facts, 28) + '\n' +
row(big('We have been watching.', 't-head', C.head, 30, 37) + big('Now pick up the phone.', 't-red', C.red, 30, 37) + '<div style="height:16px;font-size:0;line-height:0;">&nbsp;</div>' + button, 28, 30) + '\n' +
'<tr><td class="pad" style="padding:12px 30px;' + sw('panel') + 'border-top:1px solid ' + C.line + ';font-family:' + MONO + ';font-size:10px;line-height:16px;letter-spacing:1px;color:' + C.muted + ';"><span class="t-muted" style="color:' + C.muted + ';">Questions? Reply to this email.<br><br>EYES ON LEADS &middot; A LEADERSHIP DEVELOPMENT PROJECT OF MEA &middot; CASE FILE 26/27 &middot; I.R.I.S. IS WATCHING</span></td></tr>\n</table>\n</td></tr></table>\n' +
'<div class="gmail-fix" style="display:none;white-space:nowrap;font:15px courier;line-height:0;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</div>\n</body>\n</html>';
}
