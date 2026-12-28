/**
 * Invite.gs: the Room Call invite. One email per player with their own link and the game time.
 * The HTML is the payment emails' structure (PaymentMailHtml.gs in the portal; the rules are in EMAIL_DARK_MODE.md): every surface
 * is a hosted picture, never a background colour, except the red stamp button; every text colour is a class that dark mode
 * gets told again; the gmail-fix block comes last. Change the look there and here together.
 */
const MAIL_IMG = {
  title: 'https://i.imgur.com/cpAjLSQ.png', grain: 'https://i.imgur.com/02P7pBN.png', rec: 'https://i.imgur.com/n5qzW3m.gif', peek: 'https://i.imgur.com/uhoxnzE.gif',
  bar: 'https://i.imgur.com/ZplW8Fl.png', edge: 'https://i.imgur.com/64X5i55.png', grey: 'https://i.imgur.com/BkStD1h.png', manila: 'https://i.imgur.com/5nzgKEm.png',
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

/** The email for one player: { subject, text, html }. */
function invite_(r, nick, g) {
  const t = String(r.Token).trim(), link = PAGE_URL + (t ? '?t=' + t : '?practice=1'), start = g && g.start ? g.start : 0, f = p => Utilities.formatDate(new Date(start), 'Asia/Manila', p);
  const name = String(nick).trim().split(/\s+/)[0].slice(0, 24) || 'Agent', long = start ? 'On ' + f('EEEE, MMMM d') + ' at ' + f('h:mm a') : 'One of these nights', mins = g ? Math.max(5, Math.round(g.every * g.max / 60 / 5) * 5) : 45, keys = g ? g.winners : 20, long_ = mins >= 60 ? 'An hour at most' : 'About ' + mins + ' minutes at most', shape = { KEY: 'key', CROSS: 'cross', FRAME: 'frame' }[g && g.shape] || 'key';
  const v = { name: name, id: String(r.ApplicantID).trim(), link: link, start: start, when: start ? f('EEE, MMM d') + ' at ' + f('h:mm a') : 'To be announced', long: long, mins: long_, keys: keys, shape: shape,
    subject: start ? 'Room Call: your phone rings ' + f('EEEE') + ' at ' + f('h:mm a') : 'Room Call: your phone is about to ring', preheader: 'Reconnect every room that makes up the ' + shape + ' and you get into room signups early.' };
  v.text = 'Keep your phone close, ' + name + '.\n\nIt\'s I.R.I.S., from the front desk of the hotel at the end of the path. There\'s a room here for everybody, but the hotel\'s network is down and every lock runs on it. I need your help to get it back up.\n\n' + long + ', the lines start coming back, one room at a time, and I\'ll read out each number over the phone. You\'ll have your own floor plans in front of you. Whenever I call a room that\'s on one of them, tap it to connect it.\n\n' +
    'Some of the rooms on each plan are shaded in the shape of a ' + shape + '. Once you\'ve connected all of those, call it in and you get a key, which is a code that lets you into room signups before everybody else. There are ' + keys + ' keys, and the calls stop when the last one is gone.\n\n' +
    'When you call it in, you also get a choice. You can take your key and go, or you can have that floor plan put under watch and keep connecting rooms until the whole thing is full. A full plan gets you three keys, which is one for you and two for your friends. You can change your mind and take one key while there are still some left, but if they run out first, you leave with nothing.\n\n' +
    'Rooms come up more than once, so don\'t panic if you miss one. Do keep an ear out for Oversight, though. Every now and then they redact a whole row, and those rooms have to be called again. A few other things happen on this floor too, and some of them help you.\n\nYour line: ' + link + '\nThat link is yours alone, so please don\'t pass it around.\n\n' +
    'You don\'t have to sign in to play, so it doesn\'t matter which Google account your phone is on. If you win, the front desk will ask you to sign in. Use the Ateneo account you applied with.\n\n' +
    'Come a few minutes early if you can. There\'s a practice round while you wait, and if you\'re late you can still play what\'s left of the game.\n\nWe have been watching. Now pick up the phone.\nI.R.I.S.';
  v.html = inviteHtml_(v);
  return v;
}

function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

function inviteHtml_(v) {
  const C = { text: '#d8d8d3', muted: '#85858a', head: '#f0efe9', red: '#ff3038', ink: '#211f19', line: '#3a3a3f', manilaDk: '#a8925a', rust: '#a32620', outer: '#0c0c0e' };
  const MONO = "'JetBrains Mono', Menlo, Consolas, 'SF Mono', monospace", TYPE = "'Special Elite', 'Courier New', Courier, monospace", CLOSE = "'Courier Prime', 'Courier New', Courier, monospace", OS = "'VT323', 'Lucida Console', Monaco, Consolas, monospace";
  const sw = k => "background-image:url('" + MAIL_IMG[k] + "');background-repeat:repeat;", clock = Utilities.formatDate(new Date(), 'Asia/Manila', 'HH:mm:ss'), ID = esc_(v.id), T = '<table role="presentation" cellpadding="0" cellspacing="0" border="0"', W = T + ' width="100%"';
  const strong = t => '<strong class="t-paper" style="color:' + C.ink + ';">' + t + '</strong>';
  const p = (html, last) => '<p class="t-paper" style="margin:0 0 ' + (last ? 0 : 16) + 'px 0;font-family:' + TYPE + ';font-size:16px;line-height:25px;color:' + C.ink + ';">' + html + '</p>';
  const hl = t => '<span class="t-yellow" style="' + sw('yellow') + 'color:#111100;font-weight:bold;padding:1px 3px;">' + t + '</span>';
  const callout = t => W + ' style="margin:0 0 16px 0;"><tr><td class="t-rust" style="border-left:4px solid ' + C.rust + ';padding:2px 0 2px 14px;font-family:' + TYPE + ';font-size:18px;line-height:27px;font-weight:bold;color:' + C.rust + ';">' + t + '</td></tr></table>';
  const meta = (k, x) => '<div style="font-family:' + MONO + ';font-size:11px;line-height:18px;letter-spacing:1px;text-transform:uppercase;"><span class="t-muted" style="color:' + C.muted + ';">' + k + ':</span> <span class="t-text" style="color:' + C.text + ';">' + x + '</span></div>';
  const kv = rows => W + ' style="margin:0 0 16px 0;border-top:1px dashed ' + C.manilaDk + ';">' + rows.map(r =>
    '<tr><td class="t-paper" valign="top" style="padding:8px 8px 6px 0;width:34%;font-family:' + MONO + ';font-size:11px;line-height:18px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:' + C.ink + ';border-bottom:1px dashed ' + C.manilaDk + ';">' + esc_(r[0]) + '</td>' +
    '<td class="t-paper" valign="top" style="padding:6px 0;font-family:' + TYPE + ';font-size:16px;line-height:22px;color:' + C.ink + ';border-bottom:1px dashed ' + C.manilaDk + ';">' + esc_(r[1]) + '</td></tr>').join('') + '</table>';
  const button = (href, label) => W + '><tr><td align="center" style="padding:10px 0 12px 0;"><a href="' + esc_(href) + '" target="_blank" class="btn-link" style="display:block;text-decoration:none;">' +
    W + ' class="btn-fill" style="width:100%;background-color:' + C.rust + ';border:2px solid #571210;border-radius:3px;box-shadow:0 4px 0 #571210;"><tr><td style="padding:4px;">' + W + ' style="width:100%;border:1px dashed #f0c9b6;border-radius:2px;"><tr>' +
    '<td align="center" class="btn-t" style="padding:13px 14px;font-family:' + MONO + ';font-size:15px;line-height:21px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#fff4e0;"><span class="t-btn" style="color:#fff4e0;">' + label + '&nbsp;&nbsp;&#8594;</span></td></tr></table></td></tr></table></a></td></tr></table>';
  const row = (html, top) => '<tr><td class="pad" style="padding:' + top + 'px 30px 0 30px;">' + html + '</td></tr>';
  const winBtns = T + ' align="right"><tr>' + ['_', '&#9633;', '&times;'].map(x => '<td width="18" height="16" align="center" valign="middle" style="width:18px;height:16px;' + sw('grey') + 'border-top:2px solid #ffffff;border-left:2px solid #ffffff;border-bottom:2px solid #5a5a5a;border-right:2px solid #5a5a5a;font-family:' + MONO + ';font-size:11px;line-height:12px;font-weight:bold;color:#000000;">' + x + '</td>').join('<td width="3" style="width:3px;font-size:0;line-height:0;">&nbsp;</td>') + '</tr></table>';
  const folder = (tab, inner) => T + '><tr><td class="t-paper" style="' + sw('manila') + 'padding:5px 18px 4px 18px;border-top:2px solid #e7d6a6;border-left:2px solid #e7d6a6;border-right:3px solid ' + C.manilaDk + ';border-radius:7px 7px 0 0;font-family:' + TYPE + ';font-size:12px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:#2b2415;">' + tab + '</td></tr></table>' +
    W + ' style="' + sw('manila') + 'border-top:2px solid #e7d6a6;border-left:2px solid #e7d6a6;border-bottom:5px solid ' + C.manilaDk + ';border-right:3px solid ' + C.manilaDk + ';box-shadow:4px 5px 0 rgba(0,0,0,0.5);"><tr><td class="folder-pad" style="padding:12px 12px 16px 12px;">' + W + '><tr><td style="padding:0 10px;">' +
    W + '><tr><td style="' + sw('edge') + 'height:7px;font-size:0;line-height:0;border-top:1px solid #c9bf9f;border-left:1px solid #c9bf9f;border-right:1px solid #c9bf9f;">&nbsp;</td></tr></table></td></tr><tr><td>' +
    W + ' style="' + sw('paper') + 'box-shadow:2px 3px 0 rgba(0,0,0,0.3);"><tr><td class="memo-pad" style="padding:24px 24px 26px 24px;">' + inner + '</td></tr></table></td></tr></table></td></tr></table>';

  const memo = p(strong('Keep your phone close, ' + esc_(v.name) + '.')) +
    p('It&rsquo;s I.R.I.S., from the front desk of the hotel at the end of the path. There&rsquo;s a room here for everybody, but the hotel&rsquo;s network is down and every lock runs on it. I need your help to get it back up.') +
    p(strong(esc_(v.long)) + ', the lines start coming back, one room at a time, and I&rsquo;ll read out each number over the phone. You&rsquo;ll have your own floor plans in front of you. Whenever I call a room that&rsquo;s on one of them, tap it to connect it.') +
    callout('CONNECT THE WHOLE ' + v.shape.toUpperCase() + ' AND YOU GET IN EARLY.') +
    p('Some of the rooms on each plan are shaded in the shape of a ' + v.shape + '. Once you&rsquo;ve connected all of those, call it in and you get a key, which is a code that lets you into room signups before they open to everybody else. There are ' + strong(v.keys + ' keys') + ', and the calls stop when the last one is gone.') +
    p('When you call it in, you also get a choice. You can take your key and go, or you can have that floor plan put under watch and keep connecting rooms until the whole thing is full. A full plan gets you ' + strong('three keys') + ', which is one for you and two for your friends. You can change your mind and take one key while there are still some left, but if they run out first, you leave with nothing.') +
    p('Rooms come up more than once, so don&rsquo;t panic if you miss one. Do keep an ear out for Oversight, though. Every now and then they redact a whole row, and those rooms have to be called again. A few other things happen on this floor too, and some of them help you.') +
    kv([['When', v.when], ['Where', 'On your phone, through the button below'], ['How long', v.mins], ['Bring', 'Your thumbs, and sound if you can']]) +
    p(hl('This link is yours alone.') + ' It opens your floor plans and nobody else&rsquo;s, so please don&rsquo;t pass it around.') +
    p('You don&rsquo;t have to sign in to play, so it doesn&rsquo;t matter which Google account your phone is on. If you win, the front desk will ask you to sign in. Use the ' + strong('Ateneo account you applied with') + '.') +
    button(v.link, 'Open my line') + '<div style="height:10px;font-size:0;line-height:0;">&nbsp;</div>' +
    p('Come a few minutes early if you can. There&rsquo;s a practice round while you wait, and if you&rsquo;re late you can still play what&rsquo;s left of the game.', true);

  const again = pre => [['text', C.text], ['head', C.head], ['muted', C.muted], ['red', C.red], ['paper', C.ink], ['yellow', '#111100'], ['rust', C.rust], ['btn', '#fff4e0']].map(c => pre + '.t-' + c[0] + ' { color:' + c[1] + ' !important; }').join(' ');
  return '<!DOCTYPE html>\n<html lang="en" xmlns="http://www.w3.org/1999/xhtml">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="X-UA-Compatible" content="IE=edge">\n' +
'<meta name="x-apple-disable-message-reformatting">\n<meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">\n<meta name="color-scheme" content="light only">\n<meta name="supported-color-schemes" content="light">\n<title>' + esc_(v.subject) + '</title>\n' +
'<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700;800&family=Special+Elite&family=VT323&family=Courier+Prime:wght@400;700&display=swap" rel="stylesheet">\n<style>\n' +
':root { color-scheme: light only; supported-color-schemes: light; }\nhtml, body { background-image:url(\'' + MAIL_IMG.outer + '\'); }\nbody, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }\ntable, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }\ntable { border-collapse:separate; border-spacing:0; }\nimg { border:0; outline:none; text-decoration:none; }\na { text-decoration:none; }\nu + .body .gmail-fix { display:none; }\n' +
'a.btn-link:hover table.btn-fill { background-color:#b83029 !important; }\n@media (prefers-color-scheme: dark) { ' + again('') + ' }\n' + again('[data-ogsc] ') + '\n' +
'@media only screen and (max-width:480px) { .stack { display:block !important; width:100% !important; } .peek-cell { padding:12px 0 0 0 !important; text-align:left !important; } .peek-cell img { margin:0 !important; } .container { width:100% !important; } .pad, .top-pad { padding-left:16px !important; padding-right:16px !important; } .memo-pad { padding-left:18px !important; padding-right:18px !important; } .h2 { font-size:19px !important; line-height:25px !important; } .tagline { font-size:12px !important; line-height:18px !important; } .folder-pad { padding-left:8px !important; padding-right:8px !important; } .btn-t { font-size:13px !important; line-height:19px !important; letter-spacing:1px !important; padding-left:8px !important; padding-right:8px !important; } .frame-pad { padding-left:6px !important; padding-right:6px !important; } .mobile-hide { display:none !important; } .rec-bar { font-size:9px !important; letter-spacing:1px !important; padding-left:14px !important; padding-right:14px !important; } }\n' +
'</style>\n</head>\n<body class="body" style="margin:0;padding:0;' + sw('outer') + '">\n' +
'<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:' + C.outer + ';">' + esc_(v.preheader) + ' &zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;</div>\n' +
W + ' style="' + sw('outer') + '"><tr><td align="center" class="frame-pad" style="padding:20px 10px 30px 10px;' + sw('outer') + '">\n' +
T + ' class="container" width="600" style="width:600px;max-width:600px;' + sw('grain') + 'border-top:2px solid #707070;border-left:2px solid #707070;border-bottom:2px solid #000000;border-right:2px solid #000000;">\n' +
'<tr><td style="background-image:url(\'' + MAIL_IMG.bar + '\');background-repeat:no-repeat;background-size:100% 100%;padding:3px 4px 3px 8px;">' + W + '><tr><td class="top-pad" valign="middle" style="font-family:' + OS + ';font-size:13px;line-height:21px;letter-spacing:1px;color:#ffffff;text-transform:uppercase;white-space:nowrap;">&#9673;&nbsp; EYES ON LEADS<span class="mobile-hide"> // ROOM_CALL.EXE</span></td><td align="right" valign="middle" style="width:66px;white-space:nowrap;">' + winBtns + '</td></tr></table></td></tr>\n' +
'<tr><td class="pad rec-bar" style="padding:8px 26px;' + sw('outer') + 'border-bottom:1px solid ' + C.line + ';font-family:' + MONO + ';font-size:10px;line-height:17px;letter-spacing:2px;text-transform:uppercase;"><img src="' + MAIL_IMG.rec + '" width="14" height="14" alt="&#9679;" style="display:inline-block;vertical-align:middle;border:0;width:14px;height:14px;"> <span class="t-red" style="color:' + C.red + ';font-weight:bold;">REC</span> <span class="t-muted" style="color:' + C.muted + ';"><span class="mobile-hide">&nbsp;&nbsp; LINE 05 </span>&nbsp;&nbsp;<strong class="t-head" style="color:' + C.head + ';">' + clock + '</strong>&nbsp;&nbsp;//&nbsp;&nbsp;SUBJECT: ' + esc_(v.name.toUpperCase()) + '</span></td></tr>\n' +
'<tr><td class="pad" style="padding:24px 30px 0 30px;">' + T + '><tr><td style="' + sw('yellow') + 'padding:4px 10px;font-family:' + MONO + ';font-size:12px;line-height:15px;font-weight:bold;letter-spacing:2px;color:#111100;text-transform:uppercase;"><span class="t-yellow" style="color:#111100;">CASE FILE // ' + ID + '</span></td></tr></table>' +
'<div style="padding-top:12px;font-size:0;line-height:0;"><img src="' + MAIL_IMG.title + '" width="534" height="96" alt="EYES ON LEADS" style="display:block;border:0;outline:none;width:100%;max-width:100%;height:auto;"></div><div class="tagline t-red" style="padding-top:16px;font-family:' + MONO + ';font-size:14px;line-height:20px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:' + C.red + ';">ROOM CALL. SOMEBODY WILL BE ON THE LINE.</div></td></tr>\n' +
row(W + '><tr><td style="border-left:3px solid ' + C.red + ';padding:1px 0 1px 12px;">' + meta('ID NO', ID) + meta('STATUS', '<strong class="t-red" style="color:' + C.red + ';">LINE RESERVED</strong>') + meta('PICK UP', esc_(v.when)) + '</td></tr></table>', 24) + row(folder('FILE 05 // ROOMS', memo), 16) +
'<tr><td class="pad" style="padding:30px 30px 14px 30px;">' + W + '><tr><td class="stack" valign="middle" style="vertical-align:middle;"><div class="h2 t-head" style="font-family:' + CLOSE + ';font-size:22px;line-height:29px;font-weight:bold;text-transform:uppercase;color:' + C.head + ';border-left:5px solid ' + C.red + ';padding-left:15px;">We have been watching.<br><span class="t-red" style="color:' + C.red + ';">Now pick up the phone.</span></div><div class="t-muted" style="padding:10px 0 0 20px;font-family:' + MONO + ';font-size:12px;line-height:18px;font-weight:bold;letter-spacing:2px;color:' + C.muted + ';text-transform:uppercase;">Observation continues,<br>I.R.I.S.</div></td>' +
'<td class="stack peek-cell" width="100" align="right" valign="middle" style="width:100px;vertical-align:middle;padding-left:12px;font-size:0;line-height:0;"><img src="' + MAIL_IMG.peek + '" width="90" height="48" alt="One last eye" style="display:block;border:0;width:90px;max-width:100%;height:auto;margin:0 0 0 auto;"></td></tr></table></td></tr>\n' +
'<tr><td class="pad" style="padding:12px 30px;' + sw('panel') + 'border-top:1px solid ' + C.line + ';font-family:' + MONO + ';font-size:10px;line-height:16px;letter-spacing:1px;color:' + C.muted + ';"><span class="t-muted" style="color:' + C.muted + ';">Questions? Reply to this email.<br><br>EYES ON LEADS &middot; A LEADERSHIP DEVELOPMENT PROJECT OF MEA &middot; CASE FILE 26/27 &middot; I.R.I.S. IS WATCHING</span></td></tr>\n</table>\n' +
T + ' class="container" width="600" style="width:600px;max-width:600px;"><tr><td align="center" class="t-muted" style="padding:10px 10px 0 10px;font-family:' + MONO + ';font-size:9px;line-height:13px;letter-spacing:1px;color:' + C.muted + ';text-transform:uppercase;">LINE 05 // RECORDING ACTIVE // ' + clock + ' // ' + ID + '</td></tr></table>\n</td></tr></table>\n' +
'<div class="gmail-fix" style="display:none;white-space:nowrap;font:15px courier;line-height:0;">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</div>\n</body>\n</html>';
}
