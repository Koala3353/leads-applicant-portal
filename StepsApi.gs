/**
 * StepsApi.gs  (server code for Steps.html: the steps after acceptance. Public functions start with steps_.)
 *
 *   ?page=pay    02 Proof of payment   Settings > PaymentOpen, PaymentDetails, PaymentQRCodes, PaymentDeadline
 *                                      Upload: saved to the Drive folder in Settings > PaymentFolder (made automatically
 *                                      the first time), linked in the applicant's PaymentProof column, Payment -> SUBMITTED.
 *   ?page=reqs   03 Requirements       Settings > RequirementsOpen, RequirementsNote, RequirementsDeadline
 *                                      + the Requirements tab (Form | Link | What to do | Due), one row per Google Form.
 *   ?page=ga     04 1st GA             Settings > GACalendarLink (locked until it's filled in), GADetails
 *   ?page=room   05 Room booking       Settings > RoomBookingOpen, RoomBookingNote (placeholder page for now)
 *
 * Who can open what is decided ONLY by progress_() in Utils.gs. Content (QR codes, form links) is handed out
 * only once that step is unlocked for this person. Never accept an email or ID from the page.
 */

const STEP_KEYS = { pay: 'payment', reqs: 'requirements', ga: 'ga', room: 'room' };
const PROOF_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
const PROOF_MAX_BYTES = 8 * 1024 * 1024;
const PROOF_PER_DAY = 5;   // uploads per applicant per day: a fix-up is fine, filling the owner's Drive isn't
const PROOF_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' };

/** Does the file really start like the type it claims? (the browser's type is only the filename's guess) */
function steps_looksLike_(bytes, type) {
  const b = i => bytes[i] & 255, ascii = (from, len) => String.fromCharCode.apply(null, bytes.slice(from, from + len).map(x => x & 255));
  if (type === 'image/png') return b(0) === 0x89 && ascii(1, 3) === 'PNG';
  if (type === 'image/jpeg') return b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF;
  if (type === 'image/webp') return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP';
  if (type === 'application/pdf') return ascii(0, 5) === '%PDF-';
  if (type === 'image/heic' || type === 'image/heif') return ascii(4, 4) === 'ftyp';
  return false;
}

function steps_get(page) {
  return traced_('steps_get', String(page || ''), () => steps_get_(page), r =>
    r.applicant ? r.applicant.id + ' ' + r.step.state : (r.signedIn ? 'no file' : 'guest'));
}

function steps_get_(page) {
  const key = STEP_KEYS[page] ? page : 'pay';
  const email = currentEmail_();
  const found = email ? getApplicantForPortal_(email) : null;
  // the core team without a file of their own still sees every page, as a stand-in accepted applicant (nothing saves)
  const preview = !found && isAdmin_(email);
  const a = found ? found.data : preview ? { ApplicantID: 'PREVIEW', Nickname: 'Core team', Status: 'ACCEPTED', Payment: 'NONE',
    Requirements: 'NONE', Email: email, MessageToApplicant: 'Core team preview: you have no file of your own, so uploads and ticks here will not save.' } : null;
  const p = progressFor_(a, email);
  const step = p[STEP_KEYS[key]];
  const s = getSettings_();
  const iso = v => { const d = parseDate_(v); return d ? d.toISOString() : null; };

  const out = {
    page: key,
    signedIn: !!email,
    email: email,
    applicant: a ? { id: a.ApplicantID, firstName: String(a.Nickname || a.FullName || '').trim().split(' ')[0], status: a.Status,
      surname: String(a.FullName || '').split(',')[0].trim().slice(0, 30),   // FullName is "Surname, First"; the payment film types it into the door log
      payment: a.Payment || 'NONE', requirements: a.Requirements || 'NONE',
      message: String(a.MessageToApplicant || '').trim().slice(0, 1000) } : null,
    step: { state: step.state, unlocked: !!step.unlocked, why: step.why || '' },
    progress: { payment: p.payment.state, requirements: p.requirements.state, ga: p.ga.state, room: p.room.state },
    contact: String(s.ContactEmail || ''),
    camp: campStart_(s),   // ISO or null: the payment film's "days until Kasile Hills"
    content: null
  };
  if (!a || !step.unlocked && step.state !== 'done') return out;

  if (key === 'pay') {
    out.content = {
      details: String(s.PaymentDetails || ''),
      deadline: iso(s.PaymentDeadline),
      qrs: step.unlocked ? steps_qrCodes_(String(s.PaymentQRCodes || '')) : [],
      proof: String(a.PaymentProof || '') ? true : false,
      fee: fee_(a),   // { now, off, ... }: the page shows the FinAid line only when off > 0
      emergencyContact: steps_getEmergencyContact_(a.ApplicantID, a.Email),
      lastDay: String(a.LastDayUpperclassmen || ''),   // LeProg's question (Brand.gs › steps.pay.lastDay)
      ohs: { answer: String(a.OHSAnswer || ''), onFile: !!String(a.OHSClearance || ''), issued: steps_isoDay_(a.OHSClearanceDate), after: OHS_AFTER_ }   // the link itself stays server-side
    };
  } else if (key === 'reqs') {
    const done = steps_onsiteDone_(a);
    out.content = { note: String(s.RequirementsNote || ''), deadline: iso(s.RequirementsDeadline),
      forms: steps_forms_(a.ApplicantID).map(f => f.onsite ? Object.assign(f, { done: done.indexOf(f.title) >= 0 }) : f) };
  } else if (key === 'ga') {
    out.content = { link: gaLink_(), details: String(s.GADetails || '') };
  } else if (key === 'room') {
    out.content = { note: String(s.RoomBookingNote || '') };
  }
  return out;
}

/** Requirements tab rows whose Link says "onsite": paper requirements dropped off in person (titles). */
function steps_onsiteList_() {
  return steps_forms_('').filter(f => f.onsite).map(f => f.title);
}
function steps_onsiteDone_(a) {
  const own = String(a.OnsiteSubmitted || '').split(';').map(x => x.trim()).filter(Boolean);
  // the tracker's [04] PNF / DNU boxes win when this person has a row there (Tracker.gs)
  return trackerOnsiteDone_(a, steps_onsiteList_(), own) || own;
}

/**
 * The applicant ticks (or unticks) "I dropped off <name> onsite". Only records what they say: the core team still
 * checks the paper and sets Requirements themselves. Saved in Applicants › OnsiteSubmitted as "PNF; DNU" (the Requirements tab titles).
 */
function steps_markOnsite(name, done) {
  return traced_('steps_markOnsite', 'reqs', () => {
    const pv = steps_previewBlock_(); if (pv) return pv;
    const found = requireApplicant_();
    const a = found.data;
    const p = progressFor_(a);
    if (!p.requirements.unlocked && p.requirements.state !== 'done') return { ok: false, error: 'Requirements aren\'t open for you yet.' };
    const list = steps_onsiteList_();
    name = String(name || '').trim();
    if (list.indexOf(name) < 0) return { ok: false, error: 'That requirement isn\'t on the list.' };
    if (!bump_('onsite:' + String(a.Email || '').toLowerCase(), 30, 600)) return { ok: false, error: 'That\'s a lot of changes. Wait a few minutes, then try again.' };
    let marked = [];
    withScriptLock_(15000, () => {
      const now = getApplicantById_(a.ApplicantID);
      if (!now) throw new Error('We couldn\'t find your file. Message the core team.');
      const have = steps_onsiteDone_(now.data).filter(x => x !== name);
      if (done) have.push(name);
      marked = list.filter(x => have.indexOf(x) >= 0);   // keep the Settings order
      updateApplicant_(now.row, { OnsiteSubmitted: marked.join('; ') }, a.ApplicantID);
    });
    trackerOnsite_(a, name, done);   // ticks that person's PNF / DNU box in the tracker's [04] tab (Tracker.gs)
    logChange_(a.ApplicantID, 'onsite', done ? 'not marked' : 'marked', (done ? 'dropped off: ' : 'unmarked: ') + name, 'applicant');
    return { ok: true, done: marked };
  }, r => r.ok ? 'onsite ' + (r.done || []).join('; ') : 'not saved: ' + r.error);
}

/** The Requirements tab: Form | Link | What to do | Due. Rows without a title are skipped. Link = "onsite": a paper
 * requirement dropped off in person (no form; the applicant ticks it on the page, steps_markOnsite). */
function steps_forms_(applicantId) {
  const sh = ss_().getSheetByName(SHEET.REQUIREMENTS);
  if (!sh) return [];
  const rows = cachedTab_(SHEET.REQUIREMENTS);
  const head = rows[0] || [];
  const c = { title: headerIndex_(head, ['form', 'title', 'requirement']), link: headerIndex_(head, ['link', 'url', 'form link']),
    what: headerIndex_(head, ['what to do', 'instructions']), due: headerIndex_(head, ['due', 'deadline']) };
  return rows.slice(1).filter(r => c.title >= 0 && String(r[c.title]).trim()).map(r => {
    const raw = c.link >= 0 ? String(r[c.link]).trim() : '';
    const onsite = /^on-?site$/i.test(raw);
    // an onsite paper form (PNF / DNU) gets its download link from Settings › PNFLink / DULink
    const link = formLink_(raw, applicantId) || (/^https:\/\//.test(raw) ? raw : '') || (onsite ? steps_downloadLink_(r[c.title]) : '');
    const due = c.due >= 0 ? parseDate_(r[c.due]) : null;
    return {
      title: String(r[c.title]).trim(),
      onsite: onsite,
      link: link,
      embed: steps_embedUrl_(link),
      what: c.what >= 0 ? String(r[c.what]).trim() : '',
      due: due ? due.toISOString() : (c.due >= 0 ? String(r[c.due]).trim() : '')
    };
  });
}

/** Settings › PNFLink / DULink for a Requirements row titled "PNF …" / "DNU …" / "D&U …" ('' if blank or not a link). */
function steps_downloadLink_(title) {
  const t = String(title || '').trim();
  const key = /^(pnf\b|parental)/i.test(t) ? 'PNFLink' : /^(dnu\b|d\s*&\s*u\b|declaration)/i.test(t) ? 'DULink' : '';
  const url = key ? String(setting_(key) || '').trim() : '';
  return /^https:\/\//.test(url) ? url : '';
}

/** A Google Form link made embeddable for the preview ('' for anything else). */
function steps_embedUrl_(link) {
  if (!/^https:\/\/docs\.google\.com\/forms\//.test(link)) return '';
  return link + (link.indexOf('?') >= 0 ? '&' : '?') + 'embedded=true';
}

/**
 * Settings > PaymentQRCodes: one QR per line, "Label | link". The link can be a Drive file (shared or not: the
 * script reads it as the owner) or a plain image link. Drive images are sent to the page as data so applicants
 * never need access to the file. Cached for 6 hours.
 */
function steps_qrCodes_(text) {
  return String(text).split(/\n+/).map(line => line.trim()).filter(Boolean).slice(0, 6).map(line => {
    const parts = line.split('|');
    const label = parts.length > 1 ? parts[0].trim() : '';
    const link = (parts.length > 1 ? parts.slice(1).join('|') : parts[0]).trim();
    const id = (link.match(/\/d\/([\w-]{20,})/) || link.match(/[?&]id=([\w-]{20,})/) || [])[1];
    if (!id) return { label: label, src: /^https:\/\//.test(link) ? link : '' };
    const cache = CacheService.getScriptCache(), key = 'qr:' + id;
    let src = cache.get(key);
    if (!src) {
      try {
        const blob = DriveApp.getFileById(id).getBlob();
        src = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
        if (src.length < 95000) cache.put(key, src, 21600);
      } catch (e) {
        activity_('steps_qr', 'Could not read a QR file: ' + (e && e.message), { level: 'WARN', page: 'pay' });
        src = '';   // the page shows "QR unavailable"; never hand out the raw Drive file ID
      }
    }
    return { label: label, src: src };
  }).filter(q => q.src);
}

/**
 * Emergency contact list sheet schema.
 * Dedicated sheet 'EmergencyContacts' collects emergency contacts for camp.
 */
const EMERGENCY_HEADERS = [
  'ApplicantID', 'Timestamp', 'Email', 'FullName',
  'ContactName', 'Relationship', 'ContactMobile', 'LastUpdated'
];

function steps_emergencySheet_() {
  return ensureTab_('EmergencyContacts', EMERGENCY_HEADERS, {
    widths: [120, 160, 220, 200, 200, 150, 150, 160],
    textCols: [1, 7]   // ApplicantID and ContactMobile as text
  });
}

function steps_getEmergencyContact_(applicantId, email) {
  const sh = ss_().getSheetByName('EmergencyContacts');
  if (sh && sh.getLastRow() >= 2) {
    const rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if ((applicantId && String(r[0] || '').trim() === applicantId) ||
          (email && String(r[2] || '').trim().toLowerCase() === String(email).trim().toLowerCase())) {
        return {
          name: String(r[4] || ''),
          relation: String(r[5] || ''),
          mobile: String(r[6] || '')
        };
      }
    }
  }
  // Fallback: check if stored in Applicants tab
  const found = applicantId ? getApplicantById_(applicantId) : (email ? getApplicantByEmail_(email) : null);
  if (found && found.data) {
    const d = found.data;
    const name = d.EmergencyContactName || d.EmergencyName;
    if (name) {
      return {
        name: String(name || ''),
        relation: String(d.EmergencyContactRelation || d.EmergencyRelation || ''),
        mobile: String(d.EmergencyContactMobile || d.EmergencyMobile || '')
      };
    }
  }
  return null;
}

/**
 * Saves/updates emergency contact info. Callable independently or via upload.
 */
function steps_saveEmergencyContact(contact) {
  return traced_('steps_saveEmergencyContact', 'pay', () => steps_saveEmergencyContact_(contact || {}), r => r.ok ? r.id + ' emergency contact saved' : 'not saved: ' + r.error);
}

function steps_saveEmergencyContact_(contact) {
  const pv = steps_previewBlock_(); if (pv) return pv;
  const found = requireApplicant_();
  const a = found.data;
  const p = progressFor_(a);
  if (!p.payment.unlocked && p.payment.state !== 'done' && p.payment.state !== 'waiting') {
    return { ok: false, error: 'Payment and emergency contact aren\'t open for you yet.' };
  }

  const name = String(contact.name || '').trim();
  const relation = String(contact.relation || '').trim();
  const rawMobile = String(contact.mobile || '').trim();
  const mobile = normalizeMobile_(rawMobile);
  const lastDay = String(contact.lastDay || '').replace(/\r\n?/g, '\n').trim();

  if (!name || name.length < 2 || name.length > 80) {
    return { ok: false, error: 'Enter your emergency contact\'s name (2 to 80 characters).' };
  }
  if (!relation || relation.length < 2 || relation.length > 50) {
    return { ok: false, error: 'Tell us how your emergency contact is related to you (e.g. Parent, Guardian, Sibling).' };
  }
  if (!/^09\d{9}$/.test(mobile)) {
    return { ok: false, error: 'Your emergency contact\'s mobile number should be 11 digits and start with 09, like 09171234567.' };
  }

  // OHS clearance (Nov 15 2026): asked with every payment; YES needs a file already uploaded (the page sends it first, steps_uploadOhs)
  const ohsAns = String(contact.ohs || '').trim().toUpperCase();
  if (ohsAns !== 'YES' && ohsAns !== 'NO') return { ok: false, error: 'Answer the OHS clearance question (Yes or No).' };
  if (ohsAns === 'YES' && !String(a.OHSClearance || '')) return { ok: false, error: 'Attach your OHS clearance, or choose No.' };
  if (lastDay.length < 3 || lastDay.length > 1000) {
    return { ok: false, error: 'Name at least one upperclassman for your last day (first and last name, up to 1000 characters).' };
  }

  const clean = { name: name, relation: relation, mobile: mobile };
  withScriptLock_(20000, () => {
    // 1. Update or append row in EmergencyContacts tab
    const sh = steps_emergencySheet_();
    const lastRow = sh.getLastRow();
    let targetRow = -1;
    if (lastRow >= 2) {
      const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues().flat().map(x => String(x).trim());
      const idx = ids.indexOf(a.ApplicantID);
      if (idx >= 0) targetRow = idx + 2;
    }

    const now = new Date();
    if (targetRow > 0) {
      sh.getRange(targetRow, 5, 1, 4).setValues([[clean.name, clean.relation, textCell_(clean.mobile), now]]);
    } else {
      sh.appendRow([a.ApplicantID, now, a.Email, a.FullName, clean.name, clean.relation, textCell_(clean.mobile), now]);
    }

    // 2. Also update Applicants tab if columns exist in the header row
    const cHead = cols_();
    const extra = {};
    if (cHead.indexOf('EmergencyContactName') >= 0) extra.EmergencyContactName = clean.name;
    else if (cHead.indexOf('EmergencyName') >= 0) extra.EmergencyName = clean.name;

    if (cHead.indexOf('EmergencyContactRelation') >= 0) extra.EmergencyContactRelation = clean.relation;
    else if (cHead.indexOf('EmergencyRelation') >= 0) extra.EmergencyRelation = clean.relation;

    if (cHead.indexOf('EmergencyContactMobile') >= 0) extra.EmergencyContactMobile = clean.mobile;
    else if (cHead.indexOf('EmergencyMobile') >= 0) extra.EmergencyMobile = clean.mobile;

    extra.LastDayUpperclassmen = lastDay;
    extra.OHSAnswer = ohsAns;   // LeProg's question; updateApplicant_ adds the column if the sheet doesn't have it yet
    updateApplicant_(found.row, extra, a.ApplicantID);
  });

  trackerEmergency_(a, clean);   // the tracker's [02.1] › Emergency Contact for this person (Tracker.gs)
  // the contact's name and number stay out of the Activity log (CHANGE rows are never trimmed; RA 10173)
  logChange_(a.ApplicantID, 'emergency contact', '', 'saved (in EmergencyContacts)', 'applicant');
  return { ok: true, id: a.ApplicantID, contact: clean, lastDay: lastDay };
}

/**
 * Upload proof of payment. file = { name, type, data (base64, no data: prefix), emergencyContact: { name, relation, mobile } }.
 * Saves emergency contact, saves file in PaymentFolder, links it in PaymentProof, and sets Payment to SUBMITTED.
 */
/* ---------- OHS clearance (Nov 15 2026) ----------
 * Section 03 of the payment form asks "Do you have an OHS clearance dated 6 months before Offsite?" (Applicants › OHSAnswer).
 * On YES the page first sends the file here: file = { name, type, data (base64, no data: prefix), issued: 'yyyy-mm-dd' }.
 * Saved to Settings › OHSFolder; Applicants › OHSClearance gets the Drive link and OHSClearanceDate the date on the clearance.
 * A new upload replaces the link (the older file stays in the folder). Then the proof / details call saves the answer. */
function steps_uploadOhs(file) {
  return traced_('steps_uploadOhs', 'pay', () => steps_uploadOhs_(file || {}), r => r.ok ? r.id + ' OHS clearance uploaded' : 'not uploaded: ' + r.error);
}

/** A sheet date or 'yyyy-mm-dd' text as 'yyyy-mm-dd' (Manila), or '' */
function steps_isoDay_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, 'Asia/Manila', 'yyyy-MM-dd');
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : '';
}

/* The checkup must be AFTER this day: 6 months before LEADS Offsite (Jan 29 to 31, 2027), as the core team worded it on
 * Nov 15 2026 ("Have you had an OHS Checkup anytime after July 31, 2026?"). The page reads it from steps_get; the copy
 * in Brand.gs › steps.pay.ohs names the same date. Function-scoped use only (load order). */
const OHS_AFTER_ = '2026-07-31';

/** '' when the date is a real day after OHS_AFTER_ and not later than today (Manila), else the reason it isn't */
function steps_ohsDateProblem_(issued, now) {
  const m = String(issued || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return 'Enter the date on your OHS clearance.';
  const y = +m[1], mo = +m[2], d = +m[3], day = Date.UTC(y, mo - 1, d);
  if (new Date(day).getUTCDate() !== d) return 'Enter the date on your OHS clearance.';
  const t = Utilities.formatDate(now || new Date(), 'Asia/Manila', 'yyyy-MM-dd').split('-').map(Number);
  const today = Date.UTC(t[0], t[1] - 1, t[2]);
  if (day > today) return 'That date is in the future. Enter the date printed on the clearance.';
  if (String(issued) <= OHS_AFTER_) return BRAND.steps.pay.ohs.tooOld;
  return '';
}

function steps_uploadOhs_(file) {
  const pv = steps_previewBlock_(); if (pv) return pv;
  const found = requireApplicant_();
  const a = found.data;
  const p = progressFor_(a);
  if (!p.payment.unlocked && p.payment.state !== 'done' && p.payment.state !== 'waiting') {
    return { ok: false, error: 'The OHS clearance upload isn\'t open for you yet.' };
  }
  const issued = String(file.issued || '').trim();
  const bad = steps_ohsDateProblem_(issued);
  if (bad) return { ok: false, error: bad };

  const type = String(file.type || '').toLowerCase();
  if (PROOF_TYPES.indexOf(type) < 0) return { ok: false, error: 'Upload a photo (PNG, JPG, WEBP, HEIC) or a PDF.' };
  let bytes;
  try { bytes = Utilities.base64Decode(String(file.data || '')); } catch (e) { return { ok: false, error: 'We couldn\'t read that file. Try again.' }; }
  if (!bytes.length) return { ok: false, error: 'Attach your OHS clearance.' };
  if (bytes.length > PROOF_MAX_BYTES) return { ok: false, error: 'That file is over 8 MB. Send a smaller photo or a screenshot.' };
  if (!steps_looksLike_(bytes, type)) return { ok: false, error: 'That file doesn\'t look like a photo or a PDF.' };
  const dayKey = 'ohs:' + String(a.Email || '').toLowerCase() + ':' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyyMMdd');
  if (!bump_(dayKey, PROOF_PER_DAY, 90000)) return { ok: false, error: 'That\'s enough uploads for today. If the wrong file went in, message the core team.' };

  const ext = PROOF_EXT[type];
  const stamp = Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM-dd HHmm');
  const name = a.ApplicantID + ' ' + String(a.FullName || '').replace(/[^\w .'-]/g, '').slice(0, 60) + ' - OHS clearance (issued ' + issued + ') ' + stamp + '.' + ext;
  const saved = steps_ohsFolder_().createFile(Utilities.newBlob(bytes, type, name));
  saved.setDescription('OHS clearance uploaded by ' + a.Email + ' through the LEADS portal.');
  try {
    withScriptLock_(20000, () => {
      const now = getApplicantById_(a.ApplicantID);
      if (!now) throw new Error('We couldn\'t find your file. Message the core team.');
      updateApplicant_(now.row, { OHSClearance: saved.getUrl(), OHSClearanceDate: issued, OHSAnswer: 'YES' }, a.ApplicantID);
    });
  } catch (err) {
    try { saved.setTrashed(true); } catch (e) { /* best effort: no orphaned medical document in Drive */ }
    throw err;
  }
  logChange_(a.ApplicantID, 'OHS clearance', String(a.OHSClearance || '') ? 'replaced' : '', 'uploaded (issued ' + issued + ')', 'applicant');
  return { ok: true, id: a.ApplicantID, issued: issued };
}

function steps_ohsFolder_() { return steps_driveFolder_('OHSFolder', 'OHS Clearance'); }

/**
 * Closes payment once Settings › PaymentDeadline has passed: switches Settings › PaymentOpen to FALSE (Nov 20 2026, so
 * nobody pays overnight while the core team moves unpaid slots to the waitlist). Runs from the 5-minute tracker trigger
 * (Tracker.gs › tracker_syncTrigger), so it closes within 5 minutes of the deadline. Once per deadline: if the core team
 * ticks PaymentOpen again without changing the deadline, it stays open; set a new PaymentDeadline and it closes after that.
 */
function steps_autoClosePayment_() {
  if (!stepOpen_('PaymentOpen')) return false;
  const dl = parseDate_(getSetting_('PaymentDeadline'));
  if (!dl || Date.now() < dl.getTime()) return false;
  const props = PropertiesService.getScriptProperties(), key = 'paymentAutoClosedFor', stamp = dl.toISOString();
  if (props.getProperty(key) === stamp) return false;   // already closed once for this deadline: a reopen is on purpose
  writeSetting_('PaymentOpen', false);
  props.setProperty(key, stamp);
  activity_('payment_autoclose', 'PaymentOpen switched off: the payment deadline (' +
    Utilities.formatDate(dl, 'Asia/Manila', 'MMM d, h:mm a') + ') passed. Tick it again in Settings to reopen.');
  return true;
}

function steps_uploadProof(file) {
  return traced_('steps_uploadProof', 'pay', () => steps_uploadProof_(file || {}), r => r.ok ? r.id + ' proof uploaded' : 'not uploaded: ' + r.error);
}

/** The core team previewing without a file of their own: a friendly "doesn't save" instead of an ERROR in Activity. */
function steps_previewBlock_() {
  const email = currentEmail_();
  if (!email || !isAdmin_(email) || getApplicantByEmail_(email)) return null;
  return { ok: false, error: 'Core team preview: nothing saves here, because you don\'t have an applicant file of your own.' };
}

function steps_uploadProof_(file) {
  const pv = steps_previewBlock_(); if (pv) return pv;
  const found = requireApplicant_();
  const a = found.data;
  const p = progressFor_(a);
  if (!p.payment.unlocked && p.payment.state !== 'done') return { ok: false, error: p.payment.state === 'done' ? 'Your payment is already verified.' : 'Proof of payment isn\'t open for you yet.' };

  // If emergency contact provided, validate and save it first
  if (file.emergencyContact) {
    const ecRes = steps_saveEmergencyContact_(file.emergencyContact);
    if (!ecRes.ok) return ecRes;
  }

  const rawData = String(file.data || '');
  // If no file data provided but emergency contact was saved and proof already exists, treat as contact update
  if (!rawData && a.PaymentProof) {
    return { ok: true, id: a.ApplicantID, contactOnly: true };
  }

  const type = String(file.type || '').toLowerCase();
  if (PROOF_TYPES.indexOf(type) < 0) return { ok: false, error: 'Upload a photo (PNG, JPG, WEBP, HEIC) or a PDF.' };
  let bytes;
  try { bytes = Utilities.base64Decode(rawData); } catch (e) { return { ok: false, error: 'We couldn\'t read that file. Try again.' }; }
  if (!bytes.length) return { ok: false, error: 'That file is empty.' };
  if (bytes.length > PROOF_MAX_BYTES) return { ok: false, error: 'That file is over 8 MB. Send a smaller photo or a screenshot.' };
  if (!steps_looksLike_(bytes, type)) return { ok: false, error: 'That file doesn\'t look like a photo or a PDF. Send a screenshot of the receipt.' };
  const dayKey = 'proof:' + String(a.Email || '').toLowerCase() + ':' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyyMMdd');
  if (!bump_(dayKey, PROOF_PER_DAY, 90000)) return { ok: false, error: 'That\'s enough uploads for today. If the wrong file went in, message the core team.' };

  const ext = PROOF_EXT[type];   // from the checked type, never from the uploaded filename
  const stamp = Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM-dd HHmm');
  const name = a.ApplicantID + ' ' + String(a.FullName || '').replace(/[^\w .'-]/g, '').slice(0, 60) + ' - proof of payment ' + stamp + '.' + ext;
  const saved = steps_proofFolder_().createFile(Utilities.newBlob(bytes, type, name));
  saved.setDescription('Uploaded by ' + a.Email + ' through the LEADS portal.');

  try {
    withScriptLock_(20000, () => {
      // find the row again: rows may have been sorted or deleted during the (slow) Drive upload
      const now = getApplicantById_(a.ApplicantID);
      if (!now) throw new Error('We couldn\'t find your file. Message the core team.');
      updateApplicant_(now.row, { PaymentProof: saved.getUrl() }, a.ApplicantID);
    });
  } catch (err) {
    // never leave a receipt (personal data) in Drive that no row points to
    try { saved.setTrashed(true); } catch (e) { /* best effort */ }
    throw err;
  }
  trackerProofUploaded_(a, saved.getUrl());   // the tracker's [05] row: proof link + For Verification (Tracker.gs)
  const before = String(a.Payment || 'NONE');
  if (before !== 'SUBMITTED') setTrack_(a.ApplicantID, 'Payment', 'SUBMITTED', 'system');
  else logChange_(a.ApplicantID, 'payment proof', 'replaced', 'new file', 'system');
  payMail_send_(a, 'received');   // "we saw your proof; another email once it's verified" (PaymentMail.gs; never throws)
  return { ok: true, id: a.ApplicantID };
}

/** The Drive folder for proofs: Settings > PaymentFolder (a folder link), or a new "LEADS Proof of Payment" folder saved there. */
function steps_proofFolder_() { return steps_driveFolder_('PaymentFolder', 'Proof of Payment'); }

/** Settings › <key> (a folder link), or a new "<EventName> - <label>" folder owned by the script owner, saved there. */
function steps_driveFolder_(key, label) {
  const link = String(getSetting_(key) || '');
  const id = (link.match(/folders\/([\w-]{20,})/) || link.match(/^([\w-]{25,})$/) || [])[1];
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* gone or no access: make a new one */ } }
  return withScriptLock_(20000, () => {
    clearConfigCache_(); getSettings_.cache = null; cachedTab_.memo = {};   // re-read Settings for real
    const again = (String(getSetting_(key) || '').match(/folders\/([\w-]{20,})/) || [])[1];
    if (again && again !== id) return DriveApp.getFolderById(again);
    // reuse a folder made by an earlier run (e.g. one whose link couldn't be saved) instead of making a second one
    const name = (getSetting_('EventName') || 'LEADS') + ' - ' + label;
    const same = DriveApp.getFoldersByName(name);
    let folder = null;
    // only a folder this script's owner owns: a same-named folder someone shared with us must never receive receipts
    const me = Session.getEffectiveUser().getEmail().toLowerCase();
    while (!folder && same.hasNext()) {
      const f = same.next();
      try { if (!f.isTrashed() && f.getOwner() && f.getOwner().getEmail().toLowerCase() === me) folder = f; } catch (e) { /* skip */ }
    }
    folder = folder || DriveApp.createFolder(name);
    writeSetting_(key, folder.getUrl());
    return folder;
  });
}

/** Run once from the editor (as the owner) so Google asks for the Drive permission the upload needs. */
function steps_authorizeDrive() {
  ownerOnly_();
  const folder = steps_proofFolder_();
  return 'Drive is connected. Proofs of payment go to ' + folder.getUrl() + ' and OHS clearances to ' + steps_ohsFolder_().getUrl();
}
