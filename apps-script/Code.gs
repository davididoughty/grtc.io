/**
 * GRTC Booking 2.0 — Google Apps Script backend
 *
 * One project, two deployments of the same code:
 *   1. PUBLIC  — Execute as: Me · Who has access: Anyone            (the booking page calls this)
 *   2. ADMIN   — Execute as: Me · Who has access: Only myself       (your approval page)
 *
 * Admin pages also check that the signed-in user is OWNER_EMAIL, so they never
 * work from the public deployment even if someone finds the URL.
 *
 * Settings live in Project Settings → Script Properties (never in GitHub). See SETUP.md.
 */

// ---------------------------------------------------------------- settings
var DEFAULTS = {
  CALENDAR_ID: 'primary',
  BASE_ADDRESS: 'South Coventry Township, PA 19465',
  SITE_URL: 'https://goldenratiotechnicalcollective.com',
  BOOK_URL: 'https://goldenratiotechnicalcollective.com/book/',
  BUSINESS_PHONE: '(267) 279-9298',
  BUSINESS_SMS: '+12672799298',
  REPLY_TO: 'david@grtc.io',
  FREE_MAX_MIN: '30', ZONE2_MAX_MIN: '45', ZONE3_MAX_MIN: '60',
  FEE_ZONE2: '50', FEE_ZONE3: '75',
  SITE_WINDOWS: '10:00,11:30,13:00',
  CANCEL_POLICY: 'Changes and cancellations: you can reschedule or cancel free of charge up to 24 hours before your visit using the link in this email. Inside 24 hours, please call or text so we can adjust. A travel fee you\'ve agreed to is collected only if the visit happens.',
  REVIEW_URL: 'https://g.page/r/CUO_9Y0AWIebEAI/review',
  SAFETY_GRACE_MIN: '45', SAFETY_ESCALATE_MIN: '15', SAFETY_CONTACT: '',
  SELF_SERVE_HOURS: '24',
  SITE_VISIT_MIN: '30', ASSESS_MIN: '120', ASSESS_PRICE: '300', SITE_WRAP_MIN: '15', TRAVEL_PAD_MIN: '10', TRAVEL_DEFAULT_MIN: '30',
  SITE_MAX_PER_DAY: '3',
  SITE_NOTICE_HOURS: '48', CALL_FIRST_HOURS: '60',
  REMOTE_NOTICE_HOURS: '4',
  HORIZON_DAYS: '14',
  RESPONSE_BUSINESS_HOURS: '4', HOLD_BUSINESS_HOURS: '6', LOCK_HOURS_BEFORE: '30',
  EMAIL_CONFIRM_MINUTES: '30',
  FREE_PERIOD_DAYS: '183',
  PRIORITY_FEE: '75', PRIORITY_MIN_HOURS: '4', PRIORITY_HOLD_HOURS: '2', NEXT_SITE_GAP_MIN: '120', MILEAGE_SUMMARY: 'on', FEATURE_PRIORITY: 'on',
  FEATURE_FEES: 'on', FEATURE_CALL_GATE: 'on', FEATURE_ELIGIBILITY: 'on',
  FEATURE_SEEN_BEFORE: 'on', FEATURE_SUMMARY: 'on', FEATURE_CONTACTS: 'off', FEATURE_HUBSPOT: 'off'
};
// Business hours, minutes from midnight, by weekday (0 = Sunday)
var HOURS = { 0: [600, 960], 1: [540, 1140], 2: [540, 1140], 3: [540, 1140], 4: [540, 1140], 5: [540, 1140], 6: [660, 1020] };

function prop(k) {
  var v = PropertiesService.getScriptProperties().getProperty(k);
  return (v === null || v === '') ? (DEFAULTS[k] !== undefined ? DEFAULTS[k] : '') : v;
}
function num(k) { return Number(prop(k)); }
function on(k) { return String(prop(k)).toLowerCase() === 'on'; }
function owner() { return prop('OWNER_EMAIL') || Session.getEffectiveUser().getEmail(); }
function tz() { return Session.getScriptTimeZone() || 'America/New_York'; }
function fmt(d, p) { return Utilities.formatDate(d, tz(), p); }

// ---------------------------------------------------------------- entry points
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.page) return adminPage_(p);
    switch (p.action) {
      case 'slots': return json_(apiSlots_(p));
      case 'zone': return json_(apiZone_(p));
      case 'elig': return json_(apiElig_(p));
      case 'confirm': return confirmEmail_(p);
      case 'pick': return pickSlot_(p);
      case 'manage': return managePage_(p);
      case 'cancel': return selfCancel_(p);
      case 'move': return selfMove_(p);
      case 'ping': return json_({ ok: true, time: new Date().toISOString() });
      default: return json_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    console.error(err); alertOwner_('doGet ' + (p.action || p.page), err);
    return ['confirm', 'pick', 'manage', 'cancel', 'move'].indexOf(p.action) > -1
      ? page_('Something went wrong', 'Please call or text ' + prop('BUSINESS_PHONE') + ' and we\'ll sort it out.')
      : json_({ ok: false, error: 'server_error' });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'request') return json_(apiRequest_(body));
    return json_({ ok: false, error: 'unknown_action' });
  } catch (err) {
    console.error(err); alertOwner_('doPost', err);
    return json_({ ok: false, error: 'server_error' });
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------------------------------------------------------------- one-time setup
/** Run once from the editor: creates the booking log Sheet and the timers. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SHEET_ID')) {
    var ss = SpreadsheetApp.create('GRTC Bookings (do not edit headers)');
    var sh = ss.getSheets()[0];
    sh.setName('Bookings');
    sh.getRange(1, 1, 1, COLS.length).setValues([COLS]).setFontWeight('bold');
    sh.setFrozenRows(1);
    ss.insertSheet('Blocklist').getRange(1, 1, 1, 3).setValues([['value', 'reason', 'added']]);
    props.setProperty('SHEET_ID', ss.getId());
  }
  if (!props.getProperty('OWNER_EMAIL')) props.setProperty('OWNER_EMAIL', Session.getEffectiveUser().getEmail());
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('morningSummary').timeBased().atHour(7).everyDays(1).inTimezone(tz()).create();
  Logger.log('Setup done. Sheet: https://docs.google.com/spreadsheets/d/' + props.getProperty('SHEET_ID'));
}

// ---------------------------------------------------------------- data store (Sheet)
var COLS = ['id', 'token', 'createdAt', 'updatedAt', 'status', 'type', 'start', 'end', 'windowLabel', 'prefs',
  'name', 'email', 'phone', 'contactPref', 'org', 'orgType', 'role', 'approverSelf', 'approverName', 'approverRole',
  'approverContact', 'approverOnSite', 'returning', 'address', 'unit', 'locationName', 'verifiedAddress',
  'driveMin', 'zone', 'fee', 'feeAgreedAt', 'parking', 'equipLoc', 'equipAccess', 'isp', 'accountHolder',
  'notes', 'topics', 'newOwner', 'callFirst', 'flags', 'holdEnd', 'eventId', 'callEventId', 'customerNote',
  'privateNote', 'callOutcome', 'remind24', 'remind2', 'meetUrl', 'source', 'onMyWayAt', 'arrivedAt', 'doneAt', 'wrapUp', 'leaveBy', 'travelCheck2', 'travelCheck1', 'safetyExtendMin', 'safetyPingAt', 'safetyAlertAt', 'arrivedGeo', 'plan', 'priorityFee', 'visitKind', 'homeLegAt', 'homeLegTo', 'homeDriveMin', 'homeMiles', 'returnFee'];

var SHEET_CACHE_ = null, ROWS_CACHE_ = null;
var TEXT_COLS = ['id', 'token', 'windowLabel', 'name', 'email', 'phone', 'unit', 'address', 'verifiedAddress', 'org', 'locationName', 'isp', 'accountHolder', 'parking', 'notes', 'customerNote', 'privateNote', 'callOutcome', 'wrapUp'];
function sheet_() {
  if (SHEET_CACHE_) return SHEET_CACHE_;
  var sh = SpreadsheetApp.openById(prop('SHEET_ID')).getSheetByName('Bookings');
  if (sh.getLastColumn() < COLS.length) sh.getRange(1, 1, 1, COLS.length).setValues([COLS]).setFontWeight('bold'); // new columns over time
  if (prop('TEXT_COLS_V') !== '2') try { // keep Sheets from turning times, phones and suite numbers into dates/numbers
    TEXT_COLS.forEach(function (c) { var j = COLS.indexOf(c); if (j > -1) sh.getRange(1, j + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
    PropertiesService.getScriptProperties().setProperty('TEXT_COLS_V', '2');
  } catch (e) { console.warn('text formats', e); }
  return (SHEET_CACHE_ = sh);
}
function rows_() {
  if (ROWS_CACHE_) return ROWS_CACHE_;
  var v = sheet_().getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) {
    var o = { _row: i + 1 };
    COLS.forEach(function (c, j) { o[c] = v[i][j]; });
    out.push(o);
  }
  return (ROWS_CACHE_ = out);
}
function find_(id) { return rows_().filter(function (r) { return r.id === id; })[0] || null; }
function insert_(o) {
  o.createdAt = o.updatedAt = new Date();
  var sh = sheet_();
  sh.appendRow(COLS.map(function (c) { return o[c] === undefined ? '' : o[c]; }));
  o._row = sh.getLastRow();
  if (ROWS_CACHE_) ROWS_CACHE_.push(o);
  return o;
}
function save_(o, changes) {
  Object.keys(changes).forEach(function (k) { o[k] = changes[k]; });
  o.updatedAt = new Date();
  sheet_().getRange(o._row, 1, 1, COLS.length).setValues([COLS.map(function (c) { return o[c] === undefined ? '' : o[c]; })]);
  return o;
}
function blocked_(email, phone) {
  var sh = SpreadsheetApp.openById(prop('SHEET_ID')).getSheetByName('Blocklist');
  var vals = sh.getDataRange().getValues().slice(1).map(function (r) { return String(r[0]).toLowerCase(); });
  return vals.indexOf(String(email).toLowerCase()) > -1 || (phone && vals.indexOf(normPhone_(phone)) > -1);
}

// ---------------------------------------------------------------- helpers
function uid_() { return 'TC-' + Utilities.getUuid().slice(0, 8).toUpperCase(); }
function token_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }
function normPhone_(p) { return String(p || '').replace(/\D/g, '').slice(-10); }
function normText_(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function normUnit_(s) { return normText_(s).replace(/^(suite|ste|unit|apt|apartment|#)/, ''); }
function esc_(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clip_(s, n) { return String(s || '').slice(0, n || 300); }
function dayStart_(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function at_(day, minutes) { var x = dayStart_(day); x.setMinutes(minutes); return x; }
function mins_(d) { return d.getHours() * 60 + d.getMinutes(); }
function timeLabel_(d) { return fmt(d, 'h:mm a'); }
function dayLabel_(d) { return fmt(d, 'EEE, MMM d'); }
function windowLabel_(start) { return timeLabel_(start); } // appointment time shown to customers (travel is internal)
function siteEnd_(start) { return new Date(new Date(start).getTime() + num('SITE_VISIT_MIN') * 60000); }
var GENERIC_DOMAINS = ['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com', 'comcast.net', 'verizon.net', 'live.com', 'msn.com', 'me.com', 'proton.me', 'protonmail.com'];

function addBusinessHours_(start, hours) {
  var left = hours * 60, t = new Date(start);
  for (var guard = 0; guard < 30; guard++) {
    var h = HOURS[t.getDay()], m = mins_(t);
    if (m < h[0]) { t = at_(t, h[0]); m = h[0]; }
    if (m >= h[1]) { t = at_(new Date(dayStart_(t).getTime() + 86400000), 0); continue; }
    var room = h[1] - m;
    if (room >= left) return new Date(t.getTime() + left * 60000);
    left -= room;
    t = at_(new Date(dayStart_(t).getTime() + 86400000), 0);
  }
  return t;
}
function inHours_(start, lenMin) {
  var h = HOURS[start.getDay()], m = mins_(start);
  return m >= h[0] && m + lenMin <= h[1];
}

// ---------------------------------------------------------------- calendar
function cal_() { return CalendarApp.getCalendarById(prop('CALENDAR_ID')) || CalendarApp.getDefaultCalendar(); }
function busyList_(from, to) {
  return cal_().getEvents(from, to).filter(function (ev) {
    if (ev.isAllDayEvent()) return /BLACKOUT|GRTC OFF|HOLIDAY/i.test(ev.getTitle());
    return ev.getTransparency ? String(ev.getTransparency()) !== 'TRANSPARENT' : true;
  }).map(function (ev) {
    return { s: ev.isAllDayEvent() ? dayStart_(ev.getAllDayStartDate()) : ev.getStartTime(), e: ev.isAllDayEvent() ? ev.getAllDayEndDate() : ev.getEndTime(), title: ev.getTitle(), travel: /^(🚗|📝)/.test(ev.getTitle()), driveBack: /^🚗 Drive back/.test(ev.getTitle()) };
  });
}
function clash_(busy, s, e, padMin) {
  var p = (padMin || 0) * 60000;
  return busy.some(function (b) { return s.getTime() - p < b.e.getTime() && e.getTime() + p > b.s.getTime(); });
}
function siteCountOn_(busy, day) {
  var d0 = dayStart_(day).getTime();
  return busy.filter(function (b) { return dayStart_(b.s).getTime() === d0 && /Tech Check · On-site|\[HOLD/.test(b.title); }).length;
}

// ---------------------------------------------------------------- slots
function computeSlots_(type, driveMin, lenMin) {
  var now = new Date(), horizon = num('HORIZON_DAYS');
  var from = dayStart_(now), to = new Date(from.getTime() + (horizon + 1) * 86400000);
  var busy = busyList_(from, to), days = [];
  // Site visits: David's own drive there and back must be free too. Other visits' travel blocks are
  // ignored here (he drives site-to-site instead), but every other calendar event counts.
  var siteBusy = busy.filter(function (b) { return !b.travel; });
  var travel = (Number(driveMin) > 0 ? Number(driveMin) : num('TRAVEL_DEFAULT_MIN')) + num('TRAVEL_PAD_MIN');
  // Phone calls can be taken on the drive back, once the post-visit wrap-up is done. Video can't.
  var callBusy = busy.filter(function (b) { return !b.driveBack; });
  var site = type === 'site', call = type === 'call';
  var windows = prop('SITE_WINDOWS').split(',').map(function (s) { var p = s.trim().split(':'); return Number(p[0]) * 60 + Number(p[1] || 0); });
  for (var i = 0; i <= horizon; i++) {
    var day = new Date(from.getTime() + i * 86400000), wd = day.getDay(), slots = [], note = '';
    if (site) {
      if (wd === 0 || wd === 6) { note = 'weekend'; }
      else if (siteCountOn_(busy, day) >= num('SITE_MAX_PER_DAY')) { note = 'full'; }
      else windows.forEach(function (m) {
        var s = at_(day, m), e = lenMin ? new Date(s.getTime() + lenMin * 60000) : siteEnd_(s);
        var lead = (s - now) / 3600000, pri = lead < num('SITE_NOTICE_HOURS');
        // Short-notice times stay bookable as Priority visits (clearly marked, fee agreed up front).
        // Priority only close to home (no travel fee): farther short-notice visits start with a call.
        if (pri && (!on('FEATURE_PRIORITY') || lead < num('PRIORITY_MIN_HOURS') || !(Number(driveMin) > 0 && Number(driveMin) <= num('FREE_MAX_MIN')))) return;
        if (clash_(siteBusy, new Date(s.getTime() - travel * 60000), new Date(e.getTime() + (num('SITE_WRAP_MIN') + travel) * 60000), 0)) return;
        slots.push({ start: s.toISOString(), label: windowLabel_(s), callFirst: lead < num('CALL_FIRST_HOURS'), priority: pri });
      });
      if (!slots.length && !note) {
        var anySoon = windows.some(function (m) { return (at_(day, m) - now) / 3600000 < num('SITE_NOTICE_HOURS'); });
        note = anySoon ? 'soon' : 'full';
      }
    } else {
      var len = call ? 15 : 30, h = HOURS[wd];
      for (var m = h[0]; m + len <= h[1]; m += (call ? 15 : 30)) {
        var s2 = at_(day, m), e2 = new Date(s2.getTime() + len * 60000);
        if ((s2 - now) / 3600000 < num('REMOTE_NOTICE_HOURS')) continue;
        if (clash_(call ? callBusy : busy, s2, e2, call ? 0 : 15)) continue;
        slots.push({ start: s2.toISOString(), label: timeLabel_(s2) });
      }
      if (!slots.length) note = 'full';
    }
    days.push({ date: fmt(day, 'yyyy-MM-dd'), dow: fmt(day, 'EEE').toUpperCase(), num: Number(fmt(day, 'd')), label: dayLabel_(day), slots: slots, note: note });
  }
  return days;
}
function apiSlots_(p) {
  var type = ['site', 'video', 'call'].indexOf(p.type) > -1 ? p.type : 'video';
  var drive = type === 'site' ? Math.max(0, Math.min(120, Math.round(Number(p.minutes) || 0))) : 0;
  var len = type === 'site' && p.plan === 'assessment' ? num('ASSESS_MIN') : 0;
  var cache = CacheService.getScriptCache(), key = 'slots:' + type + ':' + drive + (len ? ':a' : ''), hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var res = { ok: true, type: type, days: computeSlots_(type, drive, len), updated: new Date().toISOString() };
  cache.put(key, JSON.stringify(res), 120);
  return res;
}
function slotStillOpen_(type, startIso, driveMin, lenMin) {
  CacheService.getScriptCache().remove('slots:' + type + ':' + Math.round(Number(driveMin) || 0));
  if (lenMin) CacheService.getScriptCache().remove('slots:' + type + ':' + Math.round(Number(driveMin) || 0) + ':a');
  return computeSlots_(type, driveMin, lenMin).some(function (d) { return d.slots.some(function (s) { return s.start === startIso; }); });
}

// ---------------------------------------------------------------- address + zones
function geocode_(address) {
  var cache = CacheService.getScriptCache(), key = 'geo:' + normText_(address).slice(0, 200), hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var g = Maps.newGeocoder().setRegion('us').geocode(address), out = { ok: false };
  if (g.status === 'OK' && g.results.length) {
    var r = g.results[0], types = r.types || [];
    var precise = !r.partial_match && (types.indexOf('street_address') > -1 || types.indexOf('premise') > -1 || types.indexOf('subpremise') > -1);
    var town = '';
    (r.address_components || []).forEach(function (c) { if (c.types.indexOf('locality') > -1) town = c.long_name; });
    var mins = null;
    try {
      var d = Maps.newDirectionFinder().setOrigin(prop('BASE_ADDRESS')).setDestination(r.formatted_address).setMode(Maps.DirectionFinder.Mode.DRIVING).getDirections();
      if (d.routes && d.routes.length) mins = Math.round(d.routes[0].legs[0].duration.value / 60);
    } catch (e) { console.warn('directions failed', e); }
    out = { ok: true, verified: precise, formatted: r.formatted_address, town: town, minutes: mins };
  }
  cache.put(key, JSON.stringify(out), 21600);
  return out;
}
function zoneFor_(minutes) {
  if (minutes === null || minutes === undefined) return { zone: 4, fee: 0 };
  if (!on('FEATURE_FEES')) return { zone: minutes <= num('ZONE3_MAX_MIN') ? 1 : 4, fee: 0 };
  if (minutes <= num('FREE_MAX_MIN')) return { zone: 1, fee: 0 };
  if (minutes <= num('ZONE2_MAX_MIN')) return { zone: 2, fee: num('FEE_ZONE2') };
  if (minutes <= num('ZONE3_MAX_MIN')) return { zone: 3, fee: num('FEE_ZONE3') };
  return { zone: 4, fee: 0 };
}
function servedStatuses_() { return ['REQUESTED', 'CONFIRMED', 'VERIFIED', 'BOOKED', 'COMPLETED']; }
function seenBefore_(formatted, unit) {
  var a = normText_(formatted), u = normUnit_(unit);
  return rows_().some(function (r) {
    return servedStatuses_().indexOf(r.status) > -1 && normText_(r.verifiedAddress) === a && normUnit_(r.unit) === u;
  });
}
function apiZone_(p) {
  var address = clip_(p.address, 200), unit = clip_(p.unit, 40);
  if (address.length < 6) return { ok: false, error: 'address_required' };
  var rl = CacheService.getScriptCache(), k = 'zrl:' + normText_(address).slice(0, 60), n = Number(rl.get(k) || 0);
  if (n > 20) return { ok: false, error: 'slow_down' };
  rl.put(k, String(n + 1), 3600);
  var g = geocode_(address);
  if (!g.ok) return { ok: true, verified: false };
  var z = zoneFor_(g.minutes);
  return {
    ok: true, verified: g.verified, formatted: g.formatted, town: g.town, minutes: g.minutes, zone: z.zone, fee: z.fee,
    seenBefore: on('FEATURE_SEEN_BEFORE') && g.verified ? seenBefore_(g.formatted, unit) : false
  };
}

// ---------------------------------------------------------------- request intake
function verifyTurnstile_(tokenStr) {
  var secret = prop('TURNSTILE_SECRET');
  if (!secret) return true;
  if (!tokenStr) return false;
  var r = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'post', payload: { secret: secret, response: tokenStr }, muteHttpExceptions: true });
  try { return JSON.parse(r.getContentText()).success === true; } catch (e) { return false; }
}

function apiRequest_(b) {
  // --- bot and abuse checks (quietly succeed-looking for bots)
  if (b.website) return { ok: true, result: 'checkInbox', email: '' };
  if (Number(b.elapsed || 0) < 8000) return { ok: false, error: 'too_fast' };
  if (!verifyTurnstile_(b.turnstile)) return { ok: false, error: 'verify_failed' };
  var type = ['site', 'video', 'call'].indexOf(b.type) > -1 ? b.type : null;
  var email = clip_(b.email, 120).trim().toLowerCase(), name = clip_(b.name, 80).trim(), phone = clip_(b.phone, 30).trim();
  if (!type || !name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !b.start) return { ok: false, error: 'missing_fields' };
  if (type !== 'video' && normPhone_(phone).length < 10) return { ok: false, error: 'phone_required' };
  if (blocked_(email, phone)) return { ok: false, error: 'call_us' };
  var cache = CacheService.getScriptCache(), rk = 'rl:' + email, cnt = Number(cache.get(rk) || 0);
  if (cnt >= 3) return { ok: false, error: 'slow_down' };
  cache.put(rk, String(cnt + 1), 3600);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var all = rows_(), now = new Date();
    // --- eligibility: one free assessment per business/household per period
    var since = new Date(now.getTime() - num('FREE_PERIOD_DAYS') * 86400000);
    var mine = all.filter(function (r) { return r.email === email || (phone && normPhone_(r.phone) === normPhone_(phone)); });
    var recent = mine.filter(function (r) { return servedStatuses_().indexOf(r.status) > -1 && new Date(r.createdAt) > since; });
    var returning = mine.some(function (r) { return ['VERIFIED', 'BOOKED', 'COMPLETED'].indexOf(r.status) > -1; });
    var paid = type === 'site' && b.plan === 'assessment';
    if (on('FEATURE_ELIGIBILITY') && recent.length && !b.newOwner && !paid) {
      var last = recent.sort(function (x, y) { return new Date(y.createdAt) - new Date(x.createdAt); })[0];
      var next = new Date(new Date(last.createdAt).getTime() + num('FREE_PERIOD_DAYS') * 86400000);
      insert_({ id: uid_(), token: token_(), status: 'REPEAT_BLOCKED', type: type, name: name, email: email, phone: phone, org: clip_(b.org, 100), source: clip_(b.source, 40) });
      welcomeBackOnce_({ name: name, email: email }, last, next);
      return { ok: true, result: 'repeat', email: email };
    }
    // --- flags for David (never auto-blocks: neighbours in other suites stay eligible)
    var flags = [];
    var dom = email.split('@')[1];
    all.forEach(function (r) {
      if (r.email === email || servedStatuses_().indexOf(r.status) < 0 || new Date(r.createdAt) < since) return;
      if (b.org && normText_(r.org) && normText_(r.org) === normText_(b.org)) flags.push('Same business name as ' + r.id);
      else if (GENERIC_DOMAINS.indexOf(dom) < 0 && String(r.email).split('@')[1] === dom) flags.push('Same company email domain as ' + r.id);
    });
    if (b.newOwner) flags.push('Customer says they are a new owner/new to this location');

    var start = new Date(b.start);
    var gPre = type === 'site' ? geocode_(clip_(b.address, 200)) : null;
    if (isNaN(start) || !slotStillOpen_(type, b.start, gPre && gPre.minutes, paid ? num('ASSESS_MIN') : 0)) return { ok: false, error: 'slot_taken' };

    var o = {
      id: uid_(), token: token_(), type: type, start: start, name: name, email: email, phone: phone,
      contactPref: clip_(b.contactPref, 20), org: clip_(b.org, 100), orgType: clip_(b.orgType, 20), role: clip_(b.role, 40),
      approverSelf: b.approverSelf === false ? 'no' : 'yes', approverName: clip_(b.approverName, 80), approverRole: clip_(b.approverRole, 40),
      approverContact: clip_(b.approverContact, 80), approverOnSite: clip_(b.approverOnSite, 20), returning: returning ? 'yes' : 'no',
      topics: clip_((b.topics || []).join(', '), 300), notes: clip_(b.notes, 800), newOwner: b.newOwner ? 'yes' : '',
      flags: flags.join(' | '), source: clip_(b.source, 40), plan: paid ? 'assessment' : ''
    };

    if (type === 'site') {
      var g = geocode_(clip_(b.address, 200));
      if (!g.ok || !g.verified) return { ok: false, error: 'address_unverified' };
      var z = zoneFor_(g.minutes);
      if (z.zone === 4) return { ok: false, error: 'plan_together' };
      if (z.fee && !b.feeAgreed) return { ok: false, error: 'fee_not_agreed' };
      var lead = (start - now) / 3600000;
      if (lead < num('SITE_NOTICE_HOURS')) {
        if (z.fee) return { ok: false, error: 'call_us' };
        if (!b.priorityAgreed) return { ok: false, error: 'priority_not_agreed' };
        o.priorityFee = num('PRIORITY_FEE');
        o.flags = [o.flags, 'PRIORITY visit: customer agreed to +$' + o.priorityFee].filter(String).join(' | ');
      }
      o.end = paid ? new Date(start.getTime() + num('ASSESS_MIN') * 60000) : siteEnd_(start);
      o.windowLabel = windowLabel_(start);
      o.address = clip_(b.address, 200); o.unit = clip_(b.unit, 40); o.locationName = clip_(b.locationName, 80);
      o.verifiedAddress = g.formatted; o.driveMin = g.minutes; o.zone = z.zone; o.fee = z.fee;
      o.feeAgreedAt = z.fee ? now : '';
      o.prefs = JSON.stringify((b.prefs || []).slice(0, 2));
      o.parking = clip_(b.parking, 200); o.equipLoc = clip_(b.equipLoc, 60); o.equipAccess = clip_(b.equipAccess, 60);
      o.isp = clip_(b.isp, 40); o.accountHolder = clip_(b.accountHolder, 40);
      o.callFirst = lead < num('CALL_FIRST_HOURS') ? 'yes' : '';
      if (seenBefore_(g.formatted, o.unit)) o.flags = [o.flags, 'Address + unit assessed before'].filter(String).join(' | ');
      var ev = cal_().createEvent('[HOLD · unconfirmed] Tech Check · ' + name + ' · ' + (g.town || ''), start, o.end, { description: 'Waiting for the customer to confirm their email. Booking ' + o.id, location: g.formatted });
      o.eventId = ev.getId();
      if (returning) {
        o.status = 'REQUESTED';
        o.holdEnd = holdEndFor_(now, start, !!o.priorityFee);
        ev.setTitle('[HOLD] Tech Check · ' + name + ' · ' + (g.town || ''));
        insert_(o); syncTravel_(o);
        sendRequestReceived_(o); sendApprovalRequest_(o); syncContact_(o);
        return { ok: true, result: 'requested', id: o.id, email: email };
      }
      o.status = 'PENDING_EMAIL';
      insert_(o);
      sendConfirmEmail_(o);
      return { ok: true, result: 'checkInbox', email: email };
    }

    // --- video / phone: confirmed instantly
    var len = type === 'call' ? 15 : 30;
    o.end = new Date(start.getTime() + len * 60000);
    o.status = 'BOOKED';
    var created = createRemoteEvent_(o);
    o.eventId = created.id; o.meetUrl = created.meet || '';
    insert_(o);
    sendBooked_(o);
    syncContact_(o);
    return { ok: true, result: 'booked', id: o.id, when: dayLabel_(start) + ' · ' + timeLabel_(start), meet: o.meetUrl, email: email };
  } finally {
    lock.releaseLock();
  }
}

// Early, private eligibility check while the customer types their email. The page only learns
// "returning or not"; dates and details go to that inbox (at most one email per address per day).
function recentFor_(email, phone) {
  var since = new Date(Date.now() - num('FREE_PERIOD_DAYS') * 86400000);
  return rows_().filter(function (r) {
    var me = r.email === email || (phone && normPhone_(phone).length === 10 && normPhone_(r.phone) === normPhone_(phone));
    return me && servedStatuses_().indexOf(r.status) > -1 && new Date(r.createdAt) > since;
  }).sort(function (x, y) { return new Date(y.createdAt) - new Date(x.createdAt); });
}
function welcomeBackOnce_(person, last, next) {
  var cache = CacheService.getScriptCache(), k = 'wb:' + String(person.email).toLowerCase();
  if (cache.get(k)) return false;
  cache.put(k, '1', 21600); // max cache life is 6 h; Script Properties back it up for the full day
  var props = PropertiesService.getScriptProperties(), pk = 'WB_' + String(person.email).toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 80), today = fmt(new Date(), 'yyyy-MM-dd');
  if (props.getProperty(pk) === today) return false;
  props.setProperty(pk, today);
  sendWelcomeBack_(person, last, next);
  return true;
}
function apiElig_(p) {
  var email = clip_(p.email, 120).trim().toLowerCase();
  if (!on('FEATURE_ELIGIBILITY') || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: true, returning: false };
  var cache = CacheService.getScriptCache(), rk = 'el:' + email, cnt = Number(cache.get(rk) || 0);
  if (cnt >= 6) return { ok: true, returning: false };
  cache.put(rk, String(cnt + 1), 3600);
  var recent = recentFor_(email, clip_(p.phone, 30));
  if (!recent.length) return { ok: true, returning: false };
  var next = new Date(new Date(recent[0].createdAt).getTime() + num('FREE_PERIOD_DAYS') * 86400000);
  welcomeBackOnce_({ name: clip_(p.name, 80) || 'there', email: email }, recent[0], next);
  return { ok: true, returning: true };
}

function holdEndFor_(from, start, priority) {
  // Priority requests skip the usual queue: if David hasn't confirmed within 2 hours, the customer is offered regular times.
  var a = priority ? new Date(new Date(from).getTime() + num('PRIORITY_HOLD_HOURS') * 3600000) : addBusinessHours_(from, num('HOLD_BUSINESS_HOURS'));
  var b = new Date(new Date(start).getTime() - num('LOCK_HOURS_BEFORE') * 3600000);
  return a < b ? a : b;
}

function createRemoteEvent_(o) {
  var title = (o.type === 'call' ? 'Tech Check · Phone · ' : 'Tech Check · Video · ') + o.name + (o.org ? ' · ' + o.org : '');
  var desc = bookingDescription_(o);
  if (o.type === 'video' && typeof Calendar !== 'undefined') {
    try {
      var ev = Calendar.Events.insert({
        summary: title, description: desc,
        start: { dateTime: new Date(o.start).toISOString() }, end: { dateTime: new Date(o.end).toISOString() },
        attendees: [{ email: o.email }],
        conferenceData: { createRequest: { requestId: o.id, conferenceSolutionKey: { type: 'hangoutsMeet' } } }
      }, prop('CALENDAR_ID'), { conferenceDataVersion: 1, sendUpdates: 'all' });
      return { id: ev.id + '@google.com', meet: ev.hangoutLink || '' };
    } catch (e) { console.warn('Meet creation failed, falling back', e); }
  }
  var ev2 = cal_().createEvent(title, new Date(o.start), new Date(o.end), { description: desc, guests: o.email, sendInvites: true });
  if (o.type === 'call') stripMeet_(ev2.getId()); // Calendar auto-adds Meet to events with guests; a phone call shouldn't have one
  return { id: ev2.getId(), meet: '' };
}

function bookingDescription_(o) {
  var L = [];
  L.push('PASS        ' + o.id);
  if (o.plan === 'assessment') L.push('SERVICE     Architect Checkup · about ' + Math.round(num('ASSESS_MIN') / 60) + ' hrs · $' + num('ASSESS_PRICE') + ' (paid, outside the free-visit rule)');
  if (o.type === 'site') {
    L.push('APPOINTMENT ' + dayLabel_(new Date(o.start)) + ' · ' + timeLabel_(new Date(o.start)));
    L.push('ADDRESS     ✓ ' + o.verifiedAddress + (o.unit ? ' · ' + o.unit : ''));
    L.push('ZONE / FEE  ' + (o.fee ? '$' + o.fee + ' travel fee agreed ' + fmt(new Date(o.feeAgreedAt), 'MMM d h:mm a') : 'Home area · no travel fee'));
    if (o.parking) L.push('GETTING IN  ' + o.parking);
    if (o.equipLoc) L.push('EQUIPMENT   ' + o.equipLoc + (o.equipAccess ? ' · ' + o.equipAccess : ''));
    if (o.isp) L.push('ISP         ' + o.isp + (o.accountHolder ? ' · holder: ' + o.accountHolder : ''));
  }
  if (o.org) L.push('SITE        ' + o.org + (o.locationName ? ' · ' + o.locationName : ''));
  L.push('APPROVER    ' + (o.approverSelf === 'no' ? (o.approverName + ' (' + (o.approverRole || '') + ') · on site: ' + (o.approverOnSite || '?')) : o.name + ' can approve'));
  if (o.topics) L.push('LOOKING AT  ' + o.topics);
  if (o.notes) L.push('NOTES       ' + o.notes);
  L.push('CONTACT     ' + o.name + ' · ' + (o.phone || '') + ' · ' + o.email);
  return L.join('\n');
}

// ---------------------------------------------------------------- email confirmation (public link)
function confirmEmail_(p) {
  var o = find_(p.id);
  if (!o || o.token !== p.t) return page_('Link not recognised', 'This confirmation link isn\'t valid. Please book again or call/text us.');
  if (['PENDING_EMAIL', 'EXPIRED_UNCONFIRMED'].indexOf(o.status) < 0) return page_('Already confirmed', 'Thanks, ' + esc_(o.name) + '. Your request is with David.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var now = new Date(), start = new Date(o.start);
    var expired = o.status === 'EXPIRED_UNCONFIRMED' || now - new Date(o.createdAt) > num('EMAIL_CONFIRM_MINUTES') * 60000;
    var ev = o.eventId ? cal_().getEventById(o.eventId) : null;
    if (expired) {
      if (ev) { try { ev.deleteEvent(); } catch (e) { } }
      removeTravel_(o);
      if (!slotStillOpen_('site', new Date(o.start).toISOString(), o.driveMin)) {
        save_(o, { status: 'EXPIRED_UNCONFIRMED' });
        return page_('That time has filled', 'Sorry, ' + esc_(o.name) + '. The time you picked was taken while we waited. <a href="' + esc_(prop('BOOK_URL')) + '">Pick another time</a> or call or text ' + esc_(prop('BUSINESS_PHONE')) + '.');
      }
      ev = cal_().createEvent('[HOLD] Tech Check · ' + o.name, start, new Date(o.end), { location: o.verifiedAddress });
    }
    if (ev) { ev.setTitle('[HOLD] Tech Check · ' + o.name + ' · ' + (o.verifiedAddress.split(',')[1] || '').trim()); ev.setDescription(bookingDescription_(o) + '\n\nSTATUS      Requested · awaiting your approval'); }
    save_(o, { status: 'REQUESTED', eventId: ev ? ev.getId() : '', holdEnd: holdEndFor_(now, start, !!Number(o.priorityFee)) });
    syncTravel_(o);
  } finally { lock.releaseLock(); }
  sendRequestReceived_(o); sendApprovalRequest_(o); syncContact_(o);
  return page_('Request confirmed', 'Thanks, ' + esc_(o.name) + '. Your request is with David. He confirms in-person visits personally, usually within a few business hours, then gives you a quick call to go over the details.');
}

// Customer picks one of the times David suggested
function pickSlot_(p) {
  var o = find_(p.id);
  if (!o || o.token !== p.t) return page_('Link not recognised', 'Please book again or call/text us.');
  if (['OPTIONS_SENT', 'EXPIRED'].indexOf(o.status) < 0) return page_('Already handled', 'This request has already been updated. Check your email for the latest.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (!slotStillOpen_('site', p.start, o.driveMin)) return page_('That time just filled', 'Sorry about that. <a href="' + esc_(prop('BOOK_URL')) + '">See open times</a> or call/text us.');
    var start = new Date(p.start), end = o.plan === 'assessment' ? new Date(start.getTime() + num('ASSESS_MIN') * 60000) : siteEnd_(start);
    var ev = cal_().createEvent('[HOLD] Tech Check · ' + o.name, start, end, { location: o.verifiedAddress, description: bookingDescription_(o) });
    save_(o, { start: start, end: end, windowLabel: windowLabel_(start), eventId: ev.getId(), status: 'REQUESTED', holdEnd: holdEndFor_(new Date(), start) });
    syncTravel_(o);
  } finally { lock.releaseLock(); }
  sendApprovalRequest_(o);
  return page_('Got it', 'Thanks, ' + esc_(o.name) + '. ' + dayLabel_(new Date(o.start)) + ', ' + timeLabel_(new Date(o.start)) + ' is held for you. David will confirm shortly.');
}

// ---------------------------------------------------------------- admin (signed-in owner only)
function isOwner_() {
  var u = Session.getActiveUser().getEmail();
  return u && u.toLowerCase() === owner().toLowerCase();
}
function adminPage_(p) {
  if (!isOwner_()) return page_('Sign in required', 'This page is only available to GRTC when signed in.');
  var t = HtmlService.createTemplateFromFile('Admin');
  t.view = p.page === 'list' ? 'list' : 'approve';
  t.booking = p.id ? publicView_(find_(p.id)) : null;
  t.list = t.view === 'list' ? upcoming_() : [];
  t.adminUrl = ScriptApp.getService().getUrl();
  return t.evaluate().setTitle('GRTC · Approvals').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function publicView_(o) {
  if (!o) return null;
  var v = {}; COLS.forEach(function (c) { v[c] = o[c] instanceof Date ? o[c].toISOString() : o[c]; });
  v.when = o.start ? dayLabel_(new Date(o.start)) + ' · ' + timeLabel_(new Date(o.start)) : '';
  v.holdEndLabel = o.holdEnd ? fmt(new Date(o.holdEnd), 'EEE h:mm a') : '';
  v.expired = o.status === 'EXPIRED';
  v.hoursAway = o.start ? Math.round((new Date(o.start) - new Date()) / 3600000) : null;
  v.stillOpen = (o.status === 'EXPIRED' && o.type === 'site') ? slotStillOpen_('site', new Date(o.start).toISOString(), o.driveMin) : null;
  v.prefsList = o.prefs ? JSON.parse(o.prefs).map(function (s) { return dayLabel_(new Date(s)) + ' · ' + windowLabel_(new Date(s)); }) : [];
  return v;
}
function upcoming_() {
  var now = new Date();
  return rows_().filter(function (r) { return r.start && new Date(r.start) > new Date(now.getTime() - 86400000) && ['REQUESTED', 'CONFIRMED', 'VERIFIED', 'BOOKED', 'EXPIRED'].indexOf(r.status) > -1; })
    .sort(function (a, b) { return new Date(a.start) - new Date(b.start); })
    .map(function (r) { return { id: r.id, status: r.status, type: r.type, name: r.name, org: r.org, when: dayLabel_(new Date(r.start)) + ' · ' + (r.type === 'site' ? timeLabel_(new Date(r.start)) : timeLabel_(new Date(r.start))) }; });
}
function guard_() { if (!isOwner_()) throw new Error('Not authorised'); }

function adminAccept(id, customerNote, privateNote, waiveFee) {
  guard_();
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  var o;
  try {
    o = find_(id);
    if (!o) throw new Error('Not found');
    var start = new Date(o.start), now = new Date(), courtesy = false;
    if (o.status === 'EXPIRED') {
      if ((start - now) / 3600000 < 24) return { ok: false, msg: 'Inside 24 hours: call the customer to arrange a priority visit instead.' };
      if (!slotStillOpen_('site', start.toISOString(), o.driveMin)) return { ok: false, msg: 'That time has been taken since. Use Suggest times.' };
      courtesy = true;
    } else if (o.status !== 'REQUESTED') return { ok: false, msg: 'This request is ' + o.status + '.' };
    var ev = o.eventId ? cal_().getEventById(o.eventId) : null;
    if (!ev) ev = cal_().createEvent('Tech Check', start, new Date(o.end));
    var town = (o.verifiedAddress.split(',')[1] || '').trim();
    ev.setTitle((o.plan === 'assessment' ? 'Architect Checkup ($' + num('ASSESS_PRICE') + ') · ' : 'Tech Check · On-site · ') + o.name + ' · ' + town);
    ev.setLocation(o.verifiedAddress + (o.unit ? ', ' + o.unit : ''));
    var originalFee = Number(o.fee) || 0, fee = waiveFee ? 0 : o.fee;
    var changes = { customerNote: clip_(customerNote, 300), privateNote: clip_(privateNote, 500), fee: fee };
    var gate = on('FEATURE_CALL_GATE') && o.returning !== 'yes';
    changes.status = gate ? 'CONFIRMED' : 'VERIFIED';
    save_(o, changes);
    ev.setDescription(bookingDescription_(o) + '\nSTATUS      ' + (gate ? 'Confirmed · NOT VERIFIED (confirmation call pending)' : 'Confirmed · verified'));
    addAttendee_(ev, o.email); stripMeet_(ev.getId());
    syncTravel_(o);
    if (gate) scheduleConfirmationCall_(o);
    sendConfirmed_(o, { courtesy: courtesy, waived: !!waiveFee && originalFee > 0 });
  } finally { lock.releaseLock(); }
  return { ok: true, msg: 'Confirmed. ' + o.name + ' has been emailed.' };
}

function adminSuggest(id, note) {
  guard_();
  var o = find_(id); if (!o) throw new Error('Not found');
  removeEvent_(o.eventId); removeTravel_(o);
  var options = [];
  computeSlots_('site', o.driveMin).forEach(function (d) { d.slots.forEach(function (s) { if (options.length < 3 && s.start !== new Date(o.start).toISOString()) options.push(s.start); }); });
  save_(o, { status: 'OPTIONS_SENT', eventId: '' });
  sendOptions_(o, options, clip_(note, 300), false);
  return { ok: true, msg: 'Other times sent to ' + o.name + '.' };
}

function adminOfferRemote(id, note) {
  guard_();
  var o = find_(id); if (!o) throw new Error('Not found');
  removeEvent_(o.eventId); removeEvent_(o.callEventId); removeTravel_(o);
  save_(o, { status: 'DECLINED', eventId: '', callEventId: '' });
  sendOfferRemote_(o, clip_(note, 300));
  return { ok: true, msg: 'Video/phone offer sent to ' + o.name + '.' };
}

function adminCallOutcome(id, outcome, block) {
  guard_();
  var o = find_(id); if (!o) throw new Error('Not found');
  if (outcome === 'spoke') {
    save_(o, { callOutcome: 'Spoke ' + fmt(new Date(), 'MMM d h:mm a'), status: o.status === 'CONFIRMED' ? 'VERIFIED' : o.status });
    removeEvent_(o.callEventId);
    var ev = o.eventId ? cal_().getEventById(o.eventId) : null;
    if (ev) ev.setDescription(ev.getDescription().replace(/STATUS .*$/m, 'STATUS      Confirmed · verified by call ' + fmt(new Date(), 'MMM d')));
    return { ok: true, msg: 'Marked verified.' };
  }
  if (outcome === 'noanswer') {
    save_(o, { callOutcome: 'No answer ' + fmt(new Date(), 'MMM d h:mm a') });
    sendMissedCall_(o);
    return { ok: true, msg: 'No-answer email sent.' };
  }
  if (outcome === 'off') {
    if (block) {
      var sh = SpreadsheetApp.openById(prop('SHEET_ID')).getSheetByName('Blocklist');
      sh.appendRow([o.email, 'flagged on call ' + o.id, new Date()]);
      if (o.phone) sh.appendRow([normPhone_(o.phone), 'flagged on call ' + o.id, new Date()]);
    }
    return adminOfferRemote(id, '');
  }
  throw new Error('Unknown outcome');
}

function addAttendee_(ev, email) {
  try {
    if (typeof Calendar !== 'undefined') {
      var id = ev.getId().replace(/@google\.com$/, '');
      Calendar.Events.patch({ attendees: [{ email: email }] }, prop('CALENDAR_ID'), id, { sendUpdates: 'all' });
      return;
    }
  } catch (e) { console.warn('advanced patch failed, using addGuest', e); }
  try { ev.addGuest(email); } catch (e2) { }
}

// ---------------------------------------------------------------- travel blocks (David only)
// Two private, busy events around each in-person visit: the drive there (Google Maps estimate for that
// arrival time, plus a parking/walk-in buffer) and the drive back. No guests, so customers never see them,
// and because they are busy they stop video/phone bookings landing while David is on the road.
function floor5_(d) { var x = new Date(d); x.setSeconds(0, 0); x.setMinutes(x.getMinutes() - x.getMinutes() % 5); return x; }
function ceil5_(d) { var x = new Date(d); x.setSeconds(0, 0); var m = x.getMinutes() % 5; if (m) x.setMinutes(x.getMinutes() + 5 - m); return x; }
// Where David drives from: the previous in-person visit that day, else the base address.
function travelOrigin_(o) {
  var start = new Date(o.start), d0 = dayStart_(start).getTime(), prev = null;
  try {
    rows_().forEach(function (r) {
      if (r.id === o.id || r.type !== 'site' || ['CONFIRMED', 'VERIFIED'].indexOf(r.status) < 0 || !r.end) return;
      var e = new Date(r.end);
      if (dayStart_(e).getTime() === d0 && e <= start && (!prev || e > new Date(prev.end))) prev = r;
    });
  } catch (e) { }
  return prev ? prev.verifiedAddress : prop('BASE_ADDRESS');
}
// Drive minutes using Google's traffic model for the expected departure time (or now, if that has passed).
function travelMinutes_(o) {
  var mins = Number(o.driveMin) || num('TRAVEL_DEFAULT_MIN');
  try {
    var start = new Date(o.start), now = new Date();
    if (start > now) {
      var depart = new Date(start.getTime() - (mins + num('TRAVEL_PAD_MIN')) * 60000);
      if (depart < now) depart = now;
      var d = Maps.newDirectionFinder().setOrigin(travelOrigin_(o)).setDestination(o.verifiedAddress)
        .setMode(Maps.DirectionFinder.Mode.DRIVING).setDepart(depart).getDirections();
      var leg = d.routes && d.routes.length ? d.routes[0].legs[0] : null;
      if (leg) mins = Math.round(((leg.duration_in_traffic || leg.duration).value) / 60);
    }
  } catch (e) { console.warn('travel estimate failed, using saved drive time', e); }
  return mins;
}
function leaveByFor_(o, drive) { return floor5_(new Date(new Date(o.start).getTime() - (drive + num('TRAVEL_PAD_MIN')) * 60000)); }

// Re-check the drive 2 h and 1 h before the visit; move David's private "Leave by" block if it changed.
function recheckTravel_(o, which) {
  var drive = travelMinutes_(o), leave = leaveByFor_(o, drive), start = new Date(o.start);
  var old = o.leaveBy ? new Date(o.leaveBy) : null, changes = {};
  changes[which] = new Date();
  if (!old || +old !== +leave) {
    changes.leaveBy = leave;
    try {
      cal_().getEvents(new Date(start.getTime() - 6 * 3600000), start, { search: o.id }).forEach(function (ev) {
        if (!/^🚗 Leave by/.test(ev.getTitle()) || ev.getTitle().indexOf(o.id) < 0) return;
        ev.setTime(leave, start);
        ev.setTitle(ev.getTitle().replace(/^🚗 Leave by [^·]+·/, '🚗 Leave by ' + timeLabel_(leave) + ' ·'));
        ev.setDescription(String(ev.getDescription()).replace(/LEAVE BY .*$/m, 'LEAVE BY    ' + timeLabel_(leave) + ' (rechecked ' + fmt(new Date(), 'h:mm a') + ', ' + drive + ' min drive)'));
      });
    } catch (e) { console.warn('recheckTravel_', e); }
    if (old && (old - leave) / 60000 >= 5) {
      mail_(owner(), 'Leave earlier: ' + timeLabel_(leave) + ' for ' + o.name, emailShell_('Leave by ' + timeLabel_(leave) + '.',
        '<p>Traffic to ' + esc_(o.verifiedAddress) + ' now looks like about ' + drive + ' minutes. Your private "Leave by" moved from ' + esc_(timeLabel_(old)) + ' to <b>' + esc_(timeLabel_(leave)) + '</b> for the ' + esc_(timeLabel_(start)) + ' visit.</p><p><a href="' + adminLink_(o.id) + '">Visit page</a></p>', false));
    }
  }
  save_(o, changes);
}

function removeTravel_(o) {
  if (!o || !o.id) return;
  var base = o.start ? new Date(o.start).getTime() : Date.now();
  var from = new Date(Math.min(base, Date.now()) - 2 * 86400000), to = new Date(Math.max(base, Date.now()) + (num('HORIZON_DAYS') + 30) * 86400000);
  try {
    cal_().getEvents(from, to, { search: o.id }).forEach(function (ev) {
      if (/^(🚗|📝)/.test(ev.getTitle()) && ev.getTitle().indexOf(o.id) > -1) ev.deleteEvent();
    });
  } catch (e) { console.warn('removeTravel_', e); }
}
function syncTravel_(o) {
  if (!o || o.type !== 'site' || !o.start) return;
  removeTravel_(o);
  if (['PENDING_EMAIL', 'REQUESTED', 'CONFIRMED', 'VERIFIED'].indexOf(o.status) < 0) return;
  try {
    var start = new Date(o.start), end = o.end ? new Date(o.end) : siteEnd_(start);
    var drive = travelMinutes_(o), pad = num('TRAVEL_PAD_MIN');
    var wrap = num('SITE_WRAP_MIN'), wrapEnd = new Date(end.getTime() + wrap * 60000);
    var leave = leaveByFor_(o, drive), back = ceil5_(new Date(wrapEnd.getTime() + drive * 60000));
    var town = (String(o.verifiedAddress).split(',')[1] || '').trim();
    var tentative = o.status === 'CONFIRMED' || o.status === 'VERIFIED' ? '' : ' (hold)';
    var info = 'Auto travel block for ' + o.name + ' · ' + o.id + '\nAppointment ' + timeLabel_(start) + ' at ' + o.verifiedAddress + (o.unit ? ', ' + o.unit : '') +
      '\nDrive estimate ' + drive + ' min (Google Maps, for this arrival time) + ' + pad + ' min parking/walk-in.\nLEAVE BY    ' + timeLabel_(leave) +
      (o.parking ? '\nGETTING IN  ' + o.parking : '') + (o.privateNote ? '\nPRIVATE     ' + o.privateNote : '') +
      '\n\nPrivate to you. The customer never sees travel time.';
    var go = cal_().createEvent('🚗 Leave by ' + timeLabel_(leave) + ' · drive to ' + town + tentative + ' · ' + o.id, leave, start, { description: info, location: o.verifiedAddress });
    var wr = wrap > 0 ? cal_().createEvent('📝 Wrap-up · notes + recap email' + tentative + ' · ' + o.id, end, wrapEnd, { description: 'Buffer after the ' + Math.round((end - start) / 60000) + '-minute visit: finish up, then tap Done to send the recap.\n\n' + info }) : null;
    var ret = cal_().createEvent('🚗 Drive back from ' + town + tentative + ' · ' + o.id, wrapEnd, back, { description: 'Phone calls can still be booked during this drive. Video can\'t.\n\n' + info });
    [go, wr, ret].filter(Boolean).forEach(function (ev) {
      try { ev.setVisibility(CalendarApp.Visibility.PRIVATE); } catch (e) { }
      try { ev.setColor(CalendarApp.EventColor.GRAY); } catch (e) { }
      try { ev.removeAllReminders(); } catch (e) { }
    });
    try { go.addPopupReminder(15); } catch (e) { }
    try { save_(o, { leaveBy: leave }); } catch (e) { }
  } catch (e) { console.warn('syncTravel_', e); }
}

// ---------------------------------------------------------------- drive home (logged when a visit ends)
// Where David goes next: the next in-person visit that day if it starts within NEXT_SITE_GAP_MIN, else home.
function nextVisitAfter_(o, from) {
  var d0 = dayStart_(from).getTime(), gap = num('NEXT_SITE_GAP_MIN') * 60000, best = null;
  rows_().forEach(function (r) {
    if (r.id === o.id || r.type !== 'site' || ['CONFIRMED', 'VERIFIED'].indexOf(r.status) < 0 || !r.start) return;
    var s = new Date(r.start);
    if (dayStart_(s).getTime() !== d0 || s < from || s - from > gap) return;
    if (!best || s < new Date(best.start)) best = r;
  });
  return best;
}
function closeOfBusiness_(d) { return at_(d, HOURS[d.getDay()][1]); }
function logDriveHome_(o, leaveAt) {
  if (!o || o.type !== 'site' || o.homeLegAt) return null;
  var next = nextVisitAfter_(o, leaveAt), dest = next ? next.verifiedAddress : prop('BASE_ADDRESS');
  var minutes = Number(o.driveMin) || num('TRAVEL_DEFAULT_MIN'), miles = '';
  try {
    var f = Maps.newDirectionFinder().setOrigin(o.verifiedAddress).setDestination(dest).setMode(Maps.DirectionFinder.Mode.DRIVING);
    if (leaveAt > new Date()) f.setDepart(leaveAt);
    var d = f.getDirections(), leg = d.routes && d.routes.length ? d.routes[0].legs[0] : null;
    if (leg) { minutes = Math.round(((leg.duration_in_traffic || leg.duration).value) / 60); miles = Math.round(leg.distance.value / 160.934) / 10; }
  } catch (e) { console.warn('drive home estimate failed, using drive out', e); }
  // After-hours return: a priority or emergency visit that ends after close of business, wherever David heads next.
  var urgent = Number(o.priorityFee) > 0 || /priority|emergency/i.test(o.visitKind || '');
  var returnFee = urgent && leaveAt > closeOfBusiness_(leaveAt) ? (Number(o.fee) || 0) : 0;
  var to = next ? 'next:' + next.id : 'home';
  save_(o, { homeLegAt: leaveAt, homeLegTo: to, homeDriveMin: minutes, homeMiles: miles, returnFee: returnFee });
  try {
    var town = (String(o.verifiedAddress).split(',')[1] || '').trim();
    var ev = cal_().createEvent('🚗 Logged: ' + (next ? 'to next visit' : 'drive home') + ' from ' + town + ' · ' + minutes + ' min' + (miles !== '' ? ' · ' + miles + ' mi' : '') + ' · ' + o.id,
      leaveAt, new Date(leaveAt.getTime() + minutes * 60000),
      { description: 'Logged when the visit ended (Google Maps estimate for this departure).\nFROM  ' + o.verifiedAddress + '\nTO    ' + (next ? 'your next visit' : 'home') + (returnFee ? '\nAFTER-HOURS RETURN  $' + returnFee + ' (same as travel out)' : '') + '\n\nPrivate to you.' });
    try { ev.setVisibility(CalendarApp.Visibility.PRIVATE); ev.setColor(CalendarApp.EventColor.GRAY); ev.removeAllReminders(); } catch (e) { }
  } catch (e) { console.warn('drive log event', e); }
  return { to: next ? 'next' : 'home', minutes: minutes, miles: miles === '' ? '?' : miles, returnFee: returnFee };
}
// First of each month: mileage summary for the previous month (for taxes).
function mileageSummary_(now) {
  var m0 = new Date(now.getFullYear(), now.getMonth() - 1, 1), m1 = new Date(now.getFullYear(), now.getMonth(), 1);
  var rows = rows_().filter(function (r) { return r.type === 'site' && r.homeLegAt && new Date(r.homeLegAt) >= m0 && new Date(r.homeLegAt) < m1; });
  var out = 0, back = 0, fees = 0;
  rows.forEach(function (r) { back += Number(r.homeMiles) || 0; fees += Number(r.returnFee) || 0; });
  var html = '<p>' + rows.length + ' in-person visit' + (rows.length === 1 ? '' : 's') + ' in ' + fmt(m0, 'MMMM yyyy') + '.</p>' +
    '<p><b>Logged return legs:</b> ' + Math.round(back * 10) / 10 + ' miles. Drives out are about the same, so roughly ' + Math.round(back * 2) + ' miles in total.</p>' +
    '<p><b>After-hours return fees charged:</b> $' + fees + '</p>' +
    '<table cellpadding="6" style="border-collapse:collapse;font-size:13px">' + rows.map(function (r) {
      return '<tr><td>' + esc_(fmt(new Date(r.homeLegAt), 'MMM d')) + '</td><td>' + esc_(r.name) + '</td><td>' + esc_(r.homeMiles) + ' mi</td><td>' + esc_(r.homeDriveMin) + ' min</td><td>' + (r.homeLegTo === 'home' ? 'home' : 'next visit') + '</td></tr>';
    }).join('') + '</table><p style="color:#666;font-size:12px">From Google Maps estimates logged when each visit ended. Keep your own odometer log if your tax preparer asks for one.</p>';
  mail_(owner(), 'Mileage summary · ' + fmt(m0, 'MMMM yyyy'), emailShell_('Mileage for ' + fmt(m0, 'MMMM'), html, false));
}

// ---------------------------------------------------------------- visit day (David's three taps)
function visitGuard_(id) {
  guard_();
  var o = find_(id); if (!o) throw new Error('Not found');
  if (o.type !== 'site') throw new Error('Visit-day steps are for in-person visits.');
  if (['CONFIRMED', 'VERIFIED', 'COMPLETED'].indexOf(o.status) < 0) throw new Error('This visit is ' + o.status + '.');
  return o;
}
function adminOnMyWay(id) {
  var o = visitGuard_(id);
  if (o.onMyWayAt) return { ok: true, msg: 'Already sent at ' + fmt(new Date(o.onMyWayAt), 'h:mm a') + '.' };
  save_(o, { onMyWayAt: new Date() });
  sendOnMyWay_(o);
  return { ok: true, msg: 'On my way sent to ' + o.name + '.' };
}
function adminArrived(id, when, geo) {
  var o = visitGuard_(id), at = new Date();
  if (when) { // "HH:MM" correction for today's visit, e.g. you forgot to tap or walked into an emergency
    var m = String(when).match(/^(\d{1,2}):(\d{2})$/);
    if (m) { at = new Date(new Date(o.start)); at.setHours(+m[1], +m[2], 0, 0); }
  }
  var geoNote = '';
  if (geo && isFinite(geo.lat) && isFinite(geo.lng)) {
    try {
      var r = Maps.newGeocoder().geocode(o.verifiedAddress).results[0].geometry.location;
      var mi = haversineMi_(geo.lat, geo.lng, r.lat, r.lng);
      geoNote = mi < 0.25 ? 'GPS: on site' : 'GPS: ' + mi.toFixed(1) + ' mi from site';
    } catch (e) { geoNote = 'GPS: captured'; }
  }
  save_(o, { arrivedAt: at, arrivedGeo: geoNote, safetyPingAt: '', safetyAlertAt: '' });
  return { ok: true, msg: 'Arrival logged at ' + fmt(at, 'h:mm a') + (geoNote ? ' · ' + geoNote : '') + '. Safety check-in due by ' + fmt(safetyDue_(o), 'h:mm a') + '.' };
}
function adminExtend(id, mins) {
  var o = visitGuard_(id), add = Math.max(5, Math.min(240, Number(mins) || 30));
  save_(o, { safetyExtendMin: (Number(o.safetyExtendMin) || 0) + add, safetyPingAt: '', safetyAlertAt: '' });
  return { ok: true, msg: 'Extended ' + add + ' min. Safety check-in now due by ' + fmt(safetyDue_(o), 'h:mm a') + '.' };
}
function haversineMi_(a1, o1, a2, o2) {
  var R = 3958.8, t = Math.PI / 180, dA = (a2 - a1) * t, dO = (o2 - o1) * t;
  var x = Math.sin(dA / 2) * Math.sin(dA / 2) + Math.cos(a1 * t) * Math.cos(a2 * t) * Math.sin(dO / 2) * Math.sin(dO / 2);
  return 2 * R * Math.asin(Math.sqrt(x));
}
// Safety: after you tap Arrived, if Done isn't tapped by the visit's end + grace (+ any extensions),
// you get a check-in email; if still nothing after SAFETY_ESCALATE_MIN, SAFETY_CONTACT is alerted.
function safetyDue_(o) { return new Date(new Date(o.end).getTime() + (num('SAFETY_GRACE_MIN') + (Number(o.safetyExtendMin) || 0)) * 60000); }
function safetyCheck_(o, now) {
  var due = safetyDue_(o);
  if (now < due) return;
  if (!o.safetyPingAt) {
    mail_(owner(), '⏱ Still at ' + o.name + '? Check in', emailShell_('Quick safety check-in', '<p>You arrived at ' + esc_(o.verifiedAddress) + ' at ' + esc_(fmt(new Date(o.arrivedAt), 'h:mm a')) + ' and haven\'t tapped Done.</p><p>Open the visit page and tap <b>Done</b> or <b>Extend</b>.' + (prop('SAFETY_CONTACT') ? ' If nothing happens in ' + num('SAFETY_ESCALATE_MIN') + ' minutes, your safety contact will be notified.' : '') + '</p>' + btn_('Open visit page', adminLink_(o.id)), false));
    save_(o, { safetyPingAt: now });
  } else if (!o.safetyAlertAt && prop('SAFETY_CONTACT') && now - new Date(o.safetyPingAt) >= num('SAFETY_ESCALATE_MIN') * 60000) {
    var to = prop('SAFETY_CONTACT');
    mail_(to, 'Safety check: David hasn\'t checked out of a visit', emailShell_('David hasn\'t checked out', '<p>This is an automatic safety message from GRTC\'s booking system.</p><p>David arrived at <b>' + esc_(o.verifiedAddress) + (o.unit ? ', ' + esc_(o.unit) : '') + '</b> at ' + esc_(fmt(new Date(o.arrivedAt), 'h:mm a')) + ' for a visit with ' + esc_(o.name) + (o.org ? ' (' + esc_(o.org) + ')' : '') + (o.phone ? ', phone ' + esc_(o.phone) : '') + '. He was due to check out by ' + esc_(fmt(due, 'h:mm a')) + ' and hasn\'t responded to a check-in.</p><p>Please try calling him. If you can\'t reach him, consider contacting the customer or local authorities.</p>', false));
    save_(o, { safetyAlertAt: now });
    mail_(owner(), 'Safety contact notified · ' + o.name, emailShell_('Your safety contact was notified', '<p>' + esc_(to) + ' was emailed because the visit with ' + esc_(o.name) + ' wasn\'t checked out. Tap Done or Extend on the <a href="' + adminLink_(o.id) + '">visit page</a> and let them know you\'re OK.</p>', false));
  }
}
function adminDone(id, wrapUp, sendRecap) {
  var o = visitGuard_(id);
  if (o.doneAt) return { ok: true, msg: 'Already completed at ' + fmt(new Date(o.doneAt), 'h:mm a') + '.' };
  var lines = String(wrapUp || '').split(/\n+/).map(function (l) { return l.replace(/^[\s•\-*]+/, '').trim(); }).filter(String).slice(0, 8);
  save_(o, { doneAt: new Date(), arrivedAt: o.arrivedAt || '', wrapUp: clip_(lines.join('\n'), 1500), status: 'COMPLETED' });
  var leg = o.type === 'site' ? logDriveHome_(o, new Date()) : null;
  var ev = o.eventId ? cal_().getEventById(o.eventId) : null;
  if (ev) { try { ev.setDescription(ev.getDescription().replace(/STATUS .*$/m, 'STATUS      Completed ' + fmt(new Date(), 'MMM d h:mm a'))); } catch (e) { } }
  if (sendRecap !== false && lines.length) sendWrapUp_(o, lines);
  return { ok: true, msg: 'Visit completed' + (sendRecap !== false && lines.length ? ' and recap sent to ' + o.name : '') + '.' +
    (leg ? ' Drive ' + (leg.to === 'home' ? 'home' : 'to your next visit') + ' logged: ' + leg.minutes + ' min, ' + leg.miles + ' mi' + (leg.returnFee ? ', after-hours return $' + leg.returnFee : '') + '.' : '') };
}

// ---------------------------------------------------------------- owner override + test cleanup
// David can book anything: any type, day, time, length or place. No notice, hours, zone, fee, daily-cap or
// 6-month rules. Still adds his private travel blocks for in-person visits.
function adminBookAnything(f) {
  guard_();
  f = f || {};
  var type = ['site', 'video', 'call'].indexOf(f.type) > -1 ? f.type : 'call';
  var start = new Date(f.start);
  if (isNaN(start)) throw new Error('Pick a date and time.');
  var len = Math.max(5, Math.min(600, Number(f.minutes) || (type === 'site' ? num('SITE_VISIT_MIN') : type === 'call' ? 15 : 30)));
  var name = clip_(f.name, 80).trim() || 'GRTC appointment', email = clip_(f.email, 120).trim().toLowerCase(), invite = !!f.invite && /@/.test(email);
  var o = {
    id: uid_(), token: token_(), type: type, start: start, end: new Date(start.getTime() + len * 60000), name: name, email: email,
    phone: clip_(f.phone, 30), org: clip_(f.org, 100), notes: clip_(f.notes, 800), source: 'owner', returning: 'yes',
    flags: 'Booked by David (override)', windowLabel: windowLabel_(start), status: type === 'site' ? 'VERIFIED' : 'BOOKED', callOutcome: 'Owner booking',
    visitKind: ['priority', 'emergency'].indexOf(f.kind) > -1 ? f.kind : ''
  };
  if (o.visitKind) o.flags += ' | ' + o.visitKind.toUpperCase() + ' visit';
  var clashes = busyList_(new Date(start.getTime() - 3 * 3600000), new Date(o.end.getTime() + 3 * 3600000)).filter(function (b) { return !b.travel && start < b.e && o.end > b.s; });
  if (type === 'site') {
    var g = f.address ? geocode_(clip_(f.address, 200)) : { ok: false };
    o.address = clip_(f.address, 200); o.verifiedAddress = g.ok ? g.formatted : o.address; o.driveMin = g.ok ? g.minutes : '';
    o.zone = g.ok ? zoneFor_(g.minutes).zone : ''; o.fee = Number(f.fee) || 0; o.feeAgreedAt = o.fee ? new Date() : '';
    var town = (String(o.verifiedAddress).split(',')[1] || '').trim();
    var ev = cal_().createEvent('Tech Check · On-site · ' + name + (town ? ' · ' + town : ''), start, o.end, { location: o.verifiedAddress, description: bookingDescription_(o) + '\nSTATUS      Booked by David' });
    o.eventId = ev.getId();
    if (invite) { addAttendee_(ev, email); stripMeet_(ev.getId()); }
    insert_(o); syncTravel_(o);
    if (invite) sendConfirmed_(o, {});
  } else {
    if (invite) { var c = createRemoteEvent_(o); o.eventId = c.id; o.meetUrl = c.meet || ''; }
    else { var ev2 = cal_().createEvent((type === 'call' ? 'Tech Check · Phone · ' : 'Tech Check · Video · ') + name, start, o.end, { description: bookingDescription_(o) }); o.eventId = ev2.getId(); }
    insert_(o);
    if (invite) sendBooked_(o);
  }
  CacheService.getScriptCache().remove('slots:' + type + ':0');
  return { ok: true, msg: 'Booked: ' + name + ' · ' + dayLabel_(start) + ' ' + timeLabel_(start) + (invite ? ' · invite sent' : ' · no invite') +
    (clashes.length ? ' · Heads up: overlaps ' + clashes.map(function (b) { return '"' + b.title + '"'; }).slice(0, 2).join(', ') : ''), id: o.id };
}
// Test bookings use plus-addresses on the GRTC domain, e.g. david+test1@...; this clears them all.
function isTestEmail_(email) {
  var dom = String(owner()).split('@')[1];
  return new RegExp('^[^@+]+\\+test[^@]*@' + dom.replace(/\./g, '\\.') + '$', 'i').test(String(email));
}
function adminClearTests() {
  guard_();
  var n = 0;
  rows_().forEach(function (o) {
    if (!isTestEmail_(o.email) || o.status === 'TEST_CLEARED') return;
    removeEvent_(o.eventId); removeEvent_(o.callEventId); removeTravel_(o);
    save_(o, { status: 'TEST_CLEARED', eventId: '', callEventId: '' }); n++;
  });
  ['site', 'video', 'call'].forEach(function (t) { CacheService.getScriptCache().remove('slots:' + t + ':0'); });
  return { ok: true, msg: n + ' test booking(s) cleared from the calendar and log.' };
}

function stripMeet_(eventId) {
  if (!eventId || typeof Calendar === 'undefined') return;
  try {
    var id = String(eventId).replace(/@google\.com$/, ''), cid = prop('CALENDAR_ID');
    var ev = Calendar.Events.get(cid, id);
    if (ev && ev.conferenceData) Calendar.Events.patch({ conferenceData: null, hangoutLink: null }, cid, id, { conferenceDataVersion: 1, sendUpdates: 'none' });
  } catch (e) { console.warn('stripMeet_', e); }
}

// ---------------------------------------------------------------- monitoring
// Emails David when something breaks (at most once an hour per kind of error).
function alertOwner_(where, err) {
  try {
    var msg = String(err && err.message || err), key = 'alert:' + String(where + msg).replace(/[^A-Za-z0-9]/g, '').slice(0, 200), c = CacheService.getScriptCache();
    if (c.get(key)) return;
    c.put(key, '1', 3600);
    mail_(owner(), '⚠ Booking system error: ' + where, emailShell_('Something went wrong', '<p><b>' + esc_(where) + '</b></p><pre style="white-space:pre-wrap;font-size:12px">' + esc_(msg + '\n' + (err && err.stack || '')) + '</pre><p>Apps Script → Executions shows the full log.</p>', false));
  } catch (e) { console.error('alertOwner_ failed', e); }
}
function ensureTriggers_() {
  try {
    var have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
    if (have.indexOf('dailyCheck') < 0) ScriptApp.newTrigger('dailyCheck').timeBased().atHour(6).everyDays(1).inTimezone(tz()).create();
  } catch (e) { console.warn('ensureTriggers_', e); }
}
/** 6 AM: calls the live public booking link like a customer would. Emails David only if something fails. */
function dailyCheck() {
  var fails = [], url = prop('PUBLIC_URL');
  function check(label, fn) { try { var r = fn(); if (r !== true) fails.push(label + ': ' + r); } catch (e) { fails.push(label + ': ' + e.message); } }
  check('Public link answers', function () { var r = UrlFetchApp.fetch(url + '?action=ping', { muteHttpExceptions: true }); return r.getResponseCode() === 200 && /"ok":true/.test(r.getContentText()) ? true : 'HTTP ' + r.getResponseCode(); });
  ['video', 'call', 'site'].forEach(function (t) {
    check('Open ' + t + ' times', function () { var j = JSON.parse(UrlFetchApp.fetch(url + '?action=slots&type=' + t, { muteHttpExceptions: true }).getContentText()); var n = j.days ? j.days.filter(function (d) { return d.slots.length; }).length : 0; return n > 0 ? true : 'no open days in the next 2 weeks'; });
  });
  check('Address lookup', function () { return geocode_(prop('BASE_ADDRESS')).ok ? true : 'geocoder failed'; });
  check('Calendar access', function () { cal_().getEvents(new Date(), new Date(Date.now() + 3600000)); return true; });
  check('Bookings sheet', function () { return sheet_().getLastColumn() >= COLS.length ? true : 'columns missing'; });
  if (fails.length) mail_(owner(), '⚠ Booking check failed (' + fails.length + ')', emailShell_('Your booking page needs a look', '<ul>' + fails.map(function (f) { return '<li>' + esc_(f) + '</li>'; }).join('') + '</ul><p>Customers may not be able to book until this is fixed.</p>', false));
  return fails;
}

// ---------------------------------------------------------------- customer self-service (reschedule / cancel)
function manageLink_(o) { return publicLink_({ action: 'manage', id: o.id, t: o.token }); }
function manageable_(p) {
  var o = find_(p.id);
  if (!o || o.token !== p.t) return { err: page_('Link not recognised', 'Please call or text ' + esc_(prop('BUSINESS_PHONE')) + ' and we\'ll help.') };
  if (['REQUESTED', 'CONFIRMED', 'VERIFIED', 'BOOKED'].indexOf(o.status) < 0) return { err: page_('Nothing to change', 'This booking is no longer active. <a href="' + esc_(prop('BOOK_URL')) + '">Book a new time</a>.') };
  var hours = (new Date(o.start) - new Date()) / 3600000;
  if (hours < num('SELF_SERVE_HOURS')) return { err: page_('Let\'s talk', 'Your visit is less than ' + num('SELF_SERVE_HOURS') + ' hours away, so please call or text ' + esc_(prop('BUSINESS_PHONE')) + ' and David will sort it out with you.') };
  return { o: o };
}
function managePage_(p) {
  var m = manageable_(p); if (m.err) return m.err;
  var o = m.o, opts = [];
  computeSlots_(o.type, o.driveMin).forEach(function (d) { d.slots.forEach(function (s) { if (opts.length < 6 && s.start !== new Date(o.start).toISOString()) opts.push(s.start); }); });
  var link = function (s) { return '<a href="' + esc_(publicLink_({ action: 'move', id: o.id, t: o.token, start: s })) + '" style="display:block;margin:6px 0;padding:12px;border:1px solid #d6d8d2;border-radius:12px;color:#182521;text-decoration:none;font-weight:600">' + esc_(dayLabel_(new Date(s)) + ' · ' + timeLabel_(new Date(s))) + '</a>'; };
  return page_('Your Tech Check', 'Booked for <b>' + esc_(dayLabel_(new Date(o.start)) + ' at ' + timeLabel_(new Date(o.start))) + '</b>.<br><br>Pick a new time:' + opts.map(link).join('') +
    (o.type === 'site' ? '<small style="display:block;color:#62706b">David confirms in-person changes personally.</small>' : '') +
    '<br><a href="' + esc_(publicLink_({ action: 'cancel', id: o.id, t: o.token })) + '" style="color:#8a3b2e">Cancel my visit</a>');
}
function selfCancel_(p) {
  var m = manageable_(p); if (m.err) return m.err;
  var o = m.o;
  if (p.sure !== 'yes') return page_('Cancel your visit?', esc_(dayLabel_(new Date(o.start)) + ' at ' + timeLabel_(new Date(o.start))) + '<br><br><a href="' + esc_(publicLink_({ action: 'cancel', id: o.id, t: o.token, sure: 'yes' })) + '" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#8a3b2e;color:#fff;text-decoration:none;font-weight:600">Yes, cancel it</a>');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { removeEvent_(o.eventId); removeEvent_(o.callEventId); removeTravel_(o); save_(o, { status: 'CANCELLED', eventId: '', callEventId: '' }); } finally { lock.releaseLock(); }
  mail_(owner(), 'Cancelled by customer · ' + o.name + ' · ' + dayLabel_(new Date(o.start)), emailShell_('A customer cancelled', '<p>' + esc_(o.name) + ' cancelled their ' + esc_(o.type) + ' visit for ' + esc_(dayLabel_(new Date(o.start)) + ' at ' + timeLabel_(new Date(o.start))) + '. The calendar has been cleared.</p>', false));
  return page_('Cancelled', 'Your visit is cancelled. Whenever you\'re ready, <a href="' + esc_(prop('BOOK_URL')) + '">book a new time</a>.');
}
function selfMove_(p) {
  var m = manageable_(p); if (m.err) return m.err;
  var o = m.o, start = new Date(p.start);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (isNaN(start) || !slotStillOpen_(o.type, start.toISOString(), o.driveMin)) return page_('That time just filled', '<a href="' + esc_(manageLink_(o)) + '">See other times</a>.');
    var len = new Date(o.end) - new Date(o.start), end = new Date(start.getTime() + len);
    if (o.type === 'site') {
      removeEvent_(o.eventId); removeEvent_(o.callEventId); removeTravel_(o);
      var ev = cal_().createEvent('[HOLD] Tech Check · ' + o.name + ' (moved)', start, end, { location: o.verifiedAddress, description: bookingDescription_(o) });
      save_(o, { start: start, end: end, windowLabel: windowLabel_(start), eventId: ev.getId(), callEventId: '', status: 'REQUESTED', holdEnd: holdEndFor_(new Date(), start), remind24: '', remind2: '', leaveBy: '', travelCheck2: '', travelCheck1: '' });
      syncTravel_(o);
      sendApprovalRequest_(o);
    } else {
      var e2 = o.eventId ? cal_().getEventById(o.eventId) : null;
      if (e2) e2.setTime(start, end);
      save_(o, { start: start, end: end, remind24: '', remind2: '' });
      sendBooked_(o);
    }
  } finally { lock.releaseLock(); }
  return page_(o.type === 'site' ? 'Request sent' : 'Moved', o.type === 'site' ? 'David will confirm ' + esc_(dayLabel_(start) + ' at ' + timeLabel_(start)) + ' personally, usually within a few business hours.' : 'You\'re now booked for ' + esc_(dayLabel_(start) + ' at ' + timeLabel_(start)) + '. An updated confirmation is on its way.');
}

// ---------------------------------------------------------------- reschedule a whole day (David is out)
function adminClearDay(dateStr, note) {
  guard_();
  var day = new Date(dateStr + 'T12:00:00'); if (isNaN(day)) throw new Error('Pick a date.');
  var d0 = dayStart_(day).getTime(), n = 0;
  cal_().createAllDayEvent('GRTC OFF', dayStart_(day));
  rows_().forEach(function (o) {
    if (!o.start || dayStart_(new Date(o.start)).getTime() !== d0) return;
    if (['REQUESTED', 'CONFIRMED', 'VERIFIED', 'BOOKED', 'PENDING_EMAIL'].indexOf(o.status) < 0) return;
    removeEvent_(o.eventId); removeEvent_(o.callEventId); removeTravel_(o);
    var options = [];
    computeSlots_(o.type, o.driveMin).forEach(function (d) { d.slots.forEach(function (s) { if (options.length < 3) options.push(s.start); }); });
    save_(o, { status: o.type === 'site' ? 'OPTIONS_SENT' : 'CANCELLED', eventId: '', callEventId: '' });
    if (o.type === 'site') sendOptions_(o, options, clip_(note, 300) || 'Something came up on our side and David needs to move your visit. We\'re sorry for the change.', false);
    else sendDayCleared_(o, clip_(note, 300));
    n++;
  });
  ['site', 'video', 'call'].forEach(function (t) { CacheService.getScriptCache().remove('slots:' + t + ':0'); });
  return { ok: true, msg: n + ' booking(s) moved off ' + dayLabel_(day) + '. The day is blocked on your calendar (GRTC OFF).' };
}

function removeEvent_(eventId) {
  if (!eventId) return;
  try { var ev = cal_().getEventById(eventId); if (ev) ev.deleteEvent(); } catch (e) { console.warn(e); }
}

// Books the 15-min confirmation call on David's calendar after he accepts.
function scheduleConfirmationCall_(o) {
  var now = new Date(), visit = new Date(o.start);
  var limitA = addBusinessHours_(now, 10); // within one business day
  var limitB = new Date(visit.getTime() - 24 * 3600000);
  var limit = limitA < limitB ? limitA : limitB;
  var t = new Date(Math.ceil((now.getTime() + 30 * 60000) / (15 * 60000)) * 15 * 60000);
  var busy = busyList_(now, new Date(limit.getTime() + 3600000));
  while (t.getTime() + 15 * 60000 <= limit.getTime()) {
    if (!inHours_(t, 15)) {
      var h = HOURS[t.getDay()];
      t = mins_(t) < h[0] ? at_(t, h[0]) : at_(new Date(dayStart_(t).getTime() + 86400000), HOURS[new Date(dayStart_(t).getTime() + 86400000).getDay()][0]);
      continue;
    }
    var e = new Date(t.getTime() + 15 * 60000);
    if (!clash_(busy, t, e, 5)) {
      var ev = cal_().createEvent('☎ Confirmation call · ' + o.name + (o.org ? ' · ' + o.org : ''), t, e, {
        description: 'CALL        ' + o.phone + ' · prefers ' + (o.contactPref || 'call') + '\n' + bookingDescription_(o) +
          '\nCHECK       Name · address/suite · who is on site · room access · what they need\nOPEN        ' + adminLink_(o.id)
      });
      save_(o, { callEventId: ev.getId() });
      return true;
    }
    t = new Date(t.getTime() + 15 * 60000);
  }
  mail_(owner(), 'Schedule a confirmation call · ' + o.name, emailShell_('No open slot for the confirmation call', '<p>' + esc_(o.name) + ' (' + esc_(o.phone) + ') needs a quick call before ' + esc_(dayLabel_(visit)) + '. Your calendar had no free 15 minutes in time, so please fit it in.</p><p><a href="' + adminLink_(o.id) + '">Open approval page</a></p>', false));
  return false;
}
function adminLink_(id) { return (prop('ADMIN_URL') || ScriptApp.getService().getUrl()) + '?page=approve&id=' + encodeURIComponent(id); }
function publicLink_(params) {
  var q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  return prop('PUBLIC_URL') + '?' + q;
}

// ---------------------------------------------------------------- timers
/** Every 15 minutes: expiries, fallbacks and reminders. */
function tick() {
  var now = new Date(), lock = LockService.getScriptLock();
  ensureTriggers_();
  if (!lock.tryLock(10000)) return;
  try {
    var mk = fmt(now, 'yyyy-MM-dd').slice(0, 7), sp = PropertiesService.getScriptProperties();
    if (on('MILEAGE_SUMMARY') && now.getDate() === 1 && now.getHours() >= 7 && sp.getProperty('MILEAGE_SENT') !== mk) { sp.setProperty('MILEAGE_SENT', mk); mileageSummary_(now); }
  } catch (e) { console.warn('mileage summary', e); }
  try {
    rows_().forEach(function (o) {
      var start = o.start ? new Date(o.start) : null;
      // Forgot to tap Done? Log the drive from the scheduled end (plus any safety-check extension) 2 hours later.
      if (o.type === 'site' && ['CONFIRMED', 'VERIFIED'].indexOf(o.status) > -1 && !o.homeLegAt && o.end) {
        var endAt = new Date(new Date(o.end).getTime() + (num('SITE_WRAP_MIN') + (Number(o.safetyExtendMin) || 0)) * 60000);
        if (now - endAt > 2 * 3600000) try { logDriveHome_(o, endAt); } catch (e) { console.warn('auto drive log', e); }
      }
      if (o.status === 'PENDING_EMAIL' && now - new Date(o.createdAt) > num('EMAIL_CONFIRM_MINUTES') * 60000) {
        removeEvent_(o.eventId); removeTravel_(o); save_(o, { status: 'EXPIRED_UNCONFIRMED', eventId: '' });
      } else if (o.status === 'REQUESTED' && o.holdEnd && now > new Date(o.holdEnd)) {
        removeEvent_(o.eventId); removeTravel_(o);
        var options = [];
        computeSlots_('site', o.driveMin).forEach(function (d) { d.slots.forEach(function (s) { if (!s.priority && options.length < 3) options.push(s.start); }); });
        save_(o, { status: 'EXPIRED', eventId: '' });
        sendOptions_(o, options, '', true);
        mail_(owner(), 'Hold expired · ' + o.name, emailShell_('A request expired', '<p>' + esc_(o.name) + '\'s request for ' + esc_(dayLabel_(start)) + ' wasn\'t answered in time. They\'ve been sent other options. You can still courtesy-confirm it from the <a href="' + adminLink_(o.id) + '">approval page</a> if the time is free.</p>', false));
      } else if (['CONFIRMED', 'VERIFIED', 'BOOKED'].indexOf(o.status) > -1 && start && start > now) {
        var h = (start - now) / 3600000;
        if (o.type === 'site' && !o.travelCheck2 && h <= 2.1 && h > 1.1) recheckTravel_(o, 'travelCheck2');
        else if (o.type === 'site' && !o.travelCheck1 && h <= 1.1 && h > 0.25) recheckTravel_(o, 'travelCheck1');
        if (!o.remind24 && h <= 24 && h > 3) { sendReminder_(o, 24); save_(o, { remind24: now }); }
        else if (!o.remind2 && h <= 2.25 && h > 0) { sendReminder_(o, 2); save_(o, { remind2: now }); }
      } else if (o.type === 'site' && ['CONFIRMED', 'VERIFIED'].indexOf(o.status) > -1 && o.arrivedAt && !o.doneAt && start && now - start < 10 * 3600000) {
        safetyCheck_(o, now);
      } else if (['CONFIRMED', 'VERIFIED', 'BOOKED'].indexOf(o.status) > -1 && start && now - start > 3 * 3600000) {
        save_(o, { status: 'COMPLETED' });
      }
    });
  } finally { lock.releaseLock(); }
}

/** 7 AM daily summary to David. */
function morningSummary() {
  if (!on('FEATURE_SUMMARY')) return;
  var now = new Date(), end = new Date(dayStart_(now).getTime() + 86400000);
  var todayAll = cal_().getEvents(dayStart_(now), end).filter(function (ev) { return /Tech Check|Confirmation call|^🚗/.test(ev.getTitle()); });
  var today = todayAll.filter(function (ev) { return !/^🚗/.test(ev.getTitle()); });
  var all = rows_();
  var waiting = all.filter(function (r) { return r.status === 'REQUESTED'; });
  var unverified = all.filter(function (r) { return r.status === 'CONFIRMED' && new Date(r.start) > now; });
  var unconfirmedEmails = all.filter(function (r) { return r.status === 'EXPIRED_UNCONFIRMED' && now - new Date(r.updatedAt) < 86400000; }).length;
  var li = function (arr, f) { return arr.length ? '<ul>' + arr.map(f).join('') + '</ul>' : '<p style="color:#62706b">None.</p>'; };
  var body = '<h3>Today</h3>' + li(todayAll, function (ev) { return '<li><b>' + esc_(fmt(ev.getStartTime(), 'h:mm a')) + '</b> · ' + esc_(ev.getTitle()) + '</li>'; }) +
    (function () { var v = all.filter(function (r) { return r.type === 'site' && ['CONFIRMED', 'VERIFIED'].indexOf(r.status) > -1 && r.start && dayStart_(new Date(r.start)).getTime() === dayStart_(now).getTime(); });
      return v.length ? '<h3>Visit-day buttons</h3>' + li(v, function (r) { return '<li><a href="' + adminLink_(r.id) + '">' + esc_(fmt(new Date(r.start), 'h:mm a')) + ' · ' + esc_(r.name) + '</a> · On my way / Arrived / Done</li>'; }) : ''; })() +
    '<h3>Waiting on you</h3>' + li(waiting, function (r) { return '<li><a href="' + adminLink_(r.id) + '">' + esc_(r.name) + '</a> · ' + esc_(dayLabel_(new Date(r.start))) + (r.flags ? ' · ⚑ ' + esc_(r.flags) : '') + '</li>'; }) +
    '<h3>Confirmed but not yet verified by call</h3>' + li(unverified, function (r) { return '<li><a href="' + adminLink_(r.id) + '">' + esc_(r.name) + '</a> · ' + esc_(dayLabel_(new Date(r.start))) + ' · ' + esc_(r.phone) + '</li>'; }) +
    (unconfirmedEmails ? '<p style="color:#62706b">' + unconfirmedEmails + ' request(s) expired because the email was never confirmed.</p>' : '') +
    '<p><a href="' + (prop('ADMIN_URL') || ScriptApp.getService().getUrl()) + '?page=list">All upcoming bookings</a></p>';
  mail_(owner(), 'Today: ' + today.length + ' on the calendar · ' + waiting.length + ' waiting', emailShell_('Good morning, David.', body, false));
}

// ---------------------------------------------------------------- contacts + HubSpot (feature-flagged)
function syncContact_(o) {
  if (on('FEATURE_CONTACTS') && typeof People !== 'undefined') {
    try {
      var found = People.People.searchContacts({ query: o.email, readMask: 'emailAddresses' });
      if (!found.results || !found.results.length) {
        People.People.createContact({
          names: [{ givenName: o.name }], emailAddresses: [{ value: o.email }],
          phoneNumbers: o.phone ? [{ value: o.phone }] : [], organizations: o.org ? [{ name: o.org }] : [],
          biographies: [{ value: 'GRTC booking ' + o.id }]
        });
      }
    } catch (e) { console.warn('contacts sync failed', e); }
  }
  var token = prop('HUBSPOT_TOKEN');
  if (on('FEATURE_HUBSPOT') && token) {
    var parts = o.name.split(' '), props = { email: o.email, firstname: parts[0], lastname: parts.slice(1).join(' '), phone: o.phone || '', company: o.org || '' };
    var hdr = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    var r = UrlFetchApp.fetch('https://api.hubapi.com/crm/v3/objects/contacts/' + encodeURIComponent(o.email) + '?idProperty=email', { method: 'patch', headers: hdr, payload: JSON.stringify({ properties: props }), muteHttpExceptions: true });
    if (r.getResponseCode() === 404) UrlFetchApp.fetch('https://api.hubapi.com/crm/v3/objects/contacts', { method: 'post', headers: hdr, payload: JSON.stringify({ properties: props }), muteHttpExceptions: true });
  }
}

// ---------------------------------------------------------------- simple pages
function page_(title, html) {
  var logo = prop('SITE_URL') + '/assets/logo-mark.png';
  return HtmlService.createHtmlOutput(
    '<!doctype html><base target="_top"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc_(title) + ' · GRTC</title>' +
    '<body style="margin:0;background:#f8f7f3;font:16px/1.6 Inter,-apple-system,Segoe UI,sans-serif;color:#182521;display:grid;place-items:center;min-height:100vh;padding:24px">' +
    '<main style="max-width:480px;background:#fff;border:1px solid rgba(24,37,33,.1);border-radius:20px;padding:32px;text-align:center">' +
    '<img src="' + logo + '" alt="GRTC" width="44" style="display:block;margin:0 auto 12px"><h1 style="font-size:24px;letter-spacing:-.02em;margin:0 0 10px">' + esc_(title) + '</h1>' +
    '<p style="margin:0 0 18px;color:#4d5c55">' + html + '</p><a href="' + esc_(prop('SITE_URL')) + '" style="color:#1c4536;font-weight:600">Back to GRTC</a></main></body>'
  ).setTitle(title + ' · GRTC');
}

function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }
