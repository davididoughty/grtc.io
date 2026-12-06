/**
 * GRTC Booking 2.0 — branded emails.
 * Email-safe HTML: tables, inline styles, no external CSS. Sent from the account that owns the script.
 */

var BRAND = { ink: '#182521', forest: '#1c4536', gold: '#b59553', goldText: '#8a6d32', muted: '#62706b', pale: '#f8f7f3', night: '#0f1f19', line: '#d9c79e' };
var PRIVACY = 'Your information is used only by GRTC to schedule and complete your service. We never sell or share it. GRTC may send you occasional offers; every offer email includes a way to opt out.';

function mail_(to, subject, html, ics) {
  var opts = { htmlBody: html, name: 'David at GRTC', replyTo: prop('REPLY_TO') };
  if (prop('FROM_ALIAS')) opts.from = prop('FROM_ALIAS');
  if (ics) opts.attachments = [Utilities.newBlob(ics, 'text/calendar', 'grtc-tech-check.ics')];
  GmailApp.sendEmail(to, subject, htmlToText_(html), opts);
}

// Real plain-text version of each email (helps deliverability and screen readers).
function htmlToText_(html) {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, function (m, href, label) { label = label.replace(/<[^>]+>/g, '').trim(); href = href.replace(/&amp;/g, '&'); return /^(mailto|tel|sms):/.test(href) || !label ? label + ' (' + href.replace(/^(mailto|tel|sms):/, '') + ')' : label + ': ' + href; })
    .replace(/<(br|\/p|\/h1|\/h2|\/tr|\/li|\/div)[^>]*>/gi, '\n').replace(/<li[^>]*>/gi, '• ').replace(/<td[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
}

function btn_(label, href, primary) {
  var bg = primary === false ? '#ffffff' : BRAND.forest, fg = primary === false ? BRAND.forest : '#ffffff', bd = primary === false ? BRAND.line : BRAND.forest;
  return '<a href="' + esc_(href) + '" style="display:inline-block;margin:4px 8px 4px 0;padding:12px 22px;border-radius:999px;background:' + bg + ';color:' + fg + ';border:1px solid ' + bd + ';font-weight:600;font-size:14px;text-decoration:none">' + esc_(label) + '</a>';
}
function kv_(rows) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0">' + rows.filter(function (r) { return r[1]; }).map(function (r) {
    return '<tr><td style="padding:8px 12px 8px 0;border-top:1px solid #eee;font:600 11px/1.4 monospace;letter-spacing:.08em;color:' + BRAND.muted + ';width:110px;vertical-align:top">' + esc_(r[0]) + '</td><td style="padding:8px 0;border-top:1px solid #eee;font-size:14px;line-height:1.5">' + r[1] + '</td></tr>';
  }).join('') + '</table>';
}
function passCard_(o, label, color) {
  var when = o.type === 'site' ? dayLabel_(new Date(o.start)) + ' · ' + timeLabel_(new Date(o.start)) : dayLabel_(new Date(o.start)) + ' · ' + timeLabel_(new Date(o.start));
  var what = o.type === 'site' ? 'On-site walk-through · ' + esc_(o.verifiedAddress) + (o.unit ? ', ' + esc_(o.unit) : '') : (o.type === 'video' ? 'Video visit on Google Meet' : 'Phone call · David calls you');
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:' + BRAND.night + ';border-radius:14px;margin:12px 0"><tr><td style="padding:20px 22px;color:#fff">' +
    '<div style="font:600 11px monospace;letter-spacing:.12em;color:' + (color || '#3fbf6f') + '">● ' + esc_(label) + ' · ' + esc_(o.id) + '</div>' +
    '<div style="font-size:22px;font-weight:600;letter-spacing:-.02em;margin:8px 0 6px">' + esc_(when) + '</div>' +
    '<div style="font-size:13px;color:#b9c6bf">' + what + ' · Complimentary</div></td></tr></table>';
}
function techCard_() {
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0;background:' + BRAND.pale + ';border-radius:14px;width:100%"><tr><td style="padding:14px;width:64px"><img src="' + esc_(prop('SITE_URL')) + '/assets/david-headshot.jpg" width="56" height="56" alt="David Doughty" style="border-radius:50%;border:2px solid ' + BRAND.gold + ';display:block"></td>' +
    '<td style="padding:14px 14px 14px 0;font-size:14px;line-height:1.5"><b>David Doughty</b><br><span style="color:' + BRAND.muted + '">Founder, GRTC · your technician<br>Over two decades in technology · Chester County, PA</span></td></tr></table>';
}
function payChips_() {
  var pill = function (t) { return '<span style="display:inline-block;padding:2px 10px;border:1px solid #d6d8d2;border-radius:999px;font-size:12px;font-weight:600;color:#4d5c55;margin-right:6px">' + t + '</span>'; };
  return pill('Venmo') + pill('Square') + '<span style="font-size:12px;color:' + BRAND.muted + '">more options coming</span>';
}
function emailShell_(title, inner, customer) {
  var foot = customer === false ? 'GRTC booking system · sent to you only' :
    'Golden Ratio Technical Collective · Chester County, PA · ' + esc_(prop('BUSINESS_PHONE')) + ' · ' + esc_(prop('REPLY_TO')) + '<br>' + PRIVACY;
  return '<!doctype html><html><body style="margin:0;background:#eceae3;font-family:Inter,-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:' + BRAND.ink + '">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:18px;overflow:hidden;border:1px solid rgba(24,37,33,.08)">' +
    '<tr><td style="padding:20px 28px;border-bottom:1px solid #eee"><img src="' + esc_(prop('SITE_URL')) + '/assets/logo-mark.png" width="28" alt="GRTC" style="vertical-align:middle"> <b style="vertical-align:middle;font-size:16px">GRTC</b><span style="float:right;font:600 10px monospace;letter-spacing:.1em;color:' + BRAND.goldText + ';line-height:28px">TECH CHECK</span></td></tr>' +
    '<tr><td style="padding:28px">' + '<h1 style="margin:0 0 14px;font-size:24px;line-height:1.2;letter-spacing:-.02em">' + esc_(title) + '</h1>' + inner + '</td></tr>' +
    '<tr><td style="padding:16px 28px;background:' + BRAND.pale + ';font-size:11px;line-height:1.6;color:' + BRAND.muted + '">' + foot + '</td></tr>' +
    '</table></td></tr></table></body></html>';
}
function p_(t) { return '<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#4d5c55">' + t + '</p>'; }
function small_(t) { return '<p style="margin:14px 0 0;font-size:12px;line-height:1.6;color:' + BRAND.muted + '">' + t + '</p>'; }
function first_(name) { return esc_(String(name).split(' ')[0]); }
function textLink_() { return 'sms:' + prop('BUSINESS_SMS'); }
function telLink_() { return 'tel:' + prop('BUSINESS_SMS'); }

function ics_(o) {
  var f = function (d) { return Utilities.formatDate(new Date(d), 'UTC', "yyyyMMdd'T'HHmmss'Z'"); };
  var loc = o.type === 'site' ? (o.verifiedAddress + (o.unit ? ', ' + o.unit : '')) : (o.meetUrl || 'Phone call');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GRTC//Tech Check//EN', 'BEGIN:VEVENT', 'UID:' + o.id + '@grtc.io', 'DTSTAMP:' + f(new Date()),
    'DTSTART:' + f(o.start), 'DTEND:' + f(o.end), 'SUMMARY:GRTC Tech Check', 'LOCATION:' + String(loc).replace(/,/g, '\\,'),
    'DESCRIPTION:Pass ' + o.id + '. Questions? Reply to the confirmation email.', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

// -------------------------------------------------------------- customer emails
function sendConfirmEmail_(o) {
  var link = publicLink_({ action: 'confirm', id: o.id, t: o.token });
  mail_(o.email, 'Confirm your Tech Check request', emailShell_('Is this you, ' + first_(o.name) + '?',
    p_('To keep scheduling secure for you and for us, we confirm every new request by email. Tap below and it goes straight to David.') +
    p_('Your time (<b>' + esc_(dayLabel_(new Date(o.start))) + ', ' + esc_(timeLabel_(new Date(o.start))) + '</b>) is held for ' + num('EMAIL_CONFIRM_MINUTES') + ' minutes.') +
    btn_('Confirm my request', link) + small_('Didn\'t request this? Ignore this email and nothing will be booked.')));
}

function sendRequestReceived_(o) {
  var soon = o.callFirst === 'yes';
  mail_(o.email, 'We\'ve got your request: ' + dayLabel_(new Date(o.start)) + ', ' + timeLabel_(new Date(o.start)), emailShell_('Thanks, ' + first_(o.name) + '. Your time is held.',
    p_('David personally confirms every in-person visit, usually within a few business hours. ' + (soon ? 'Because your visit is coming up soon, he\'ll give you a quick call to confirm it, so we don\'t miss you.' : 'Then he\'ll give you a quick call to go over the details, within one business day, usually sooner.')) +
    passCard_(o, 'REQUESTED', '#d4b678') +
    kv_([['SERVICE', o.plan === 'assessment' ? 'Architect Checkup · about ' + Math.round(num('ASSESS_MIN') / 60) + ' hours · $' + num('ASSESS_PRICE') + ' · written documentation included' : 'Free Tech Check'], ['TRAVEL FEE', o.fee ? '$' + esc_(o.fee) + ' · agreed ' + esc_(fmt(new Date(o.feeAgreedAt), 'MMM d, h:mm a')) : 'None · home area'], ['PRIORITY', o.priorityFee ? 'Short-notice visit · +$' + esc_(o.priorityFee) + ' · agreed · paid at the visit' : ''], ['PAYMENT', o.fee ? payChips_() : '']]) +
    techCard_() + btn_('Prefer video or phone instead?', prop('BOOK_URL') + '?type=video', false)));
}

function sendBooked_(o) {
  var isVideo = o.type === 'video';
  mail_(o.email, 'You\'re booked: ' + dayLabel_(new Date(o.start)) + ' at ' + timeLabel_(new Date(o.start)), emailShell_('You\'re booked, ' + first_(o.name) + '.',
    p_(isVideo ? 'Your video visit is confirmed. Join from any device; no account needed.' : 'Your phone call is confirmed. David will call you at ' + esc_(o.phone) + '.') +
    passCard_(o, 'CONFIRMED') + (isVideo && o.meetUrl ? btn_('Join Google Meet', o.meetUrl) : '') +
    btn_('Reschedule or cancel', manageLink_(o), false) + techCard_() +
    small_(esc_(prop('CANCEL_POLICY')) + ' One free assessment per business or household every 6 months. A phone call, video visit or in-person site walk each counts as an assessment.'), true), ics_(o));
}

function sendConfirmed_(o, opt) {
  opt = opt || {};
  var intro = opt.courtesy
    ? 'Good news. Although your request window had passed, your original time was still open, and David has confirmed it. We\'re glad we can still be there for you.'
    : 'David has confirmed your visit.' + (on('FEATURE_CALL_GATE') && o.returning !== 'yes' ? ' He\'ll give you a quick call to go over the details, within one business day, usually sooner.' : '');
  var feeRow = opt.waived ? 'Waived · see you then' : (o.fee ? '$' + esc_(o.fee) + ' · agreed ' + esc_(fmt(new Date(o.feeAgreedAt), 'MMM d, h:mm a')) + ' · paid at the visit' : 'None · home area');
  mail_(o.email, 'Confirmed by David: ' + dayLabel_(new Date(o.start)) + ' at ' + timeLabel_(new Date(o.start)), emailShell_('You\'re on the calendar, ' + first_(o.name) + '.',
    p_(intro) + (o.customerNote ? '<div style="padding:14px 16px;border-radius:12px;background:' + BRAND.pale + ';font-style:italic;margin:0 0 12px">"' + esc_(o.customerNote) + '"</div>' : '') +
    passCard_(o, 'CONFIRMED BY DAVID') +
    kv_([['SERVICE', o.plan === 'assessment' ? 'Architect Checkup · $' + num('ASSESS_PRICE') + ' · paid at the visit' : 'Free Tech Check'], ['ACCESS', esc_([o.equipLoc, o.equipAccess].filter(String).join(' · '))], ['TRAVEL FEE', feeRow], ['PRIORITY', o.priorityFee ? 'Short-notice visit · +$' + esc_(o.priorityFee) + ' · paid at the visit' : ''], ['PAYMENT', payChips_()]]) +
    '<p style="margin:16px 0 8px;font-size:12px;font-weight:700;letter-spacing:.14em;color:' + BRAND.goldText + '">TO MAKE THE MOST OF A QUICK VISIT</p>' +
    '<ul style="margin:0 0 12px;padding-left:18px;font-size:14px;line-height:1.6"><li>Know where your modem and router are.</li><li>Have your internet provider\'s name handy (and the account holder, if that\'s someone else).</li><li>Have the person who usually handles your technology there, or reachable by phone.</li></ul>' +
    btn_('Reschedule or cancel', manageLink_(o)) + btn_('Text David', textLink_(), false) + techCard_() +
    small_(esc_(prop('CANCEL_POLICY')))), ics_(o));
}

function sendOptions_(o, options, note, auto) {
  var links = options.map(function (s) {
    return '<a href="' + esc_(publicLink_({ action: 'pick', id: o.id, t: o.token, start: s })) + '" style="display:block;margin:6px 0;padding:14px 16px;border:1px solid #d6d8d2;border-radius:12px;color:' + BRAND.ink + ';text-decoration:none;font-weight:600">' + esc_(dayLabel_(new Date(s)) + ' · ' + windowLabel_(new Date(s))) + ' <span style="float:right;font:600 10px monospace;color:' + BRAND.muted + '">TAP TO PICK</span></a>';
  }).join('');
  mail_(o.email, 'Let\'s find a time that works, ' + String(o.name).split(' ')[0], emailShell_(auto ? 'Let\'s find a time that works.' : 'Here are a few good options.',
    p_((note ? esc_(note) + ' ' : '') + 'We\'d rather adjust now than keep you waiting. Your details are saved, so any choice below takes one tap.') + links +
    '<p style="margin:14px 0 6px;font-size:14px">Prefer not to wait for a visit?</p>' + btn_('Book a free video visit', prop('BOOK_URL') + '?type=video') + btn_('Call or text us', textLink_(), false) + techCard_()));
}

function sendOfferRemote_(o, note) {
  mail_(o.email, 'A better way to start, ' + String(o.name).split(' ')[0], emailShell_('Let\'s start with a video or phone visit.',
    p_((note ? esc_(note) + ' ' : '') + 'For this one, David would like to begin with a free video visit or a quick phone call, so he can get you the right help as quickly as possible. Both can be booked instantly.') +
    btn_('Book a video visit', prop('BOOK_URL') + '?type=video') + btn_('Book a phone call', prop('BOOK_URL') + '?type=call', false) + techCard_()));
}

function sendMissedCall_(o) {
  mail_(o.email, 'Sorry we missed you, ' + String(o.name).split(' ')[0], emailShell_('Sorry we missed you.',
    p_('David called to confirm a few details before your visit on ' + esc_(dayLabel_(new Date(o.start))) + '. Reply with a good time for a 5-minute call, or call or text us whenever suits you.') +
    btn_('Reply with a good time', 'mailto:' + prop('REPLY_TO') + '?subject=' + encodeURIComponent('Good time to call · ' + o.id)) + btn_('Call or text us', textLink_(), false)));
}

function sendOnMyWay_(o) {
  mail_(o.email, 'David is on his way', emailShell_('David is on his way, ' + first_(o.name) + '.',
    p_('He\'s headed to ' + esc_(o.verifiedAddress) + (o.unit ? ', ' + esc_(o.unit) : '') + ' for your ' + esc_(timeLabel_(new Date(o.start))) + ' visit.') +
    (o.parking ? p_('He has your note: <i>' + esc_(o.parking) + '</i>') : '') +
    btn_('Text David', textLink_()) + techCard_()));
}
function sendWrapUp_(o, lines) {
  var fee = Number(o.fee) || 0;
  mail_(o.email, 'Your visit recap from GRTC', emailShell_('Thanks for having me, ' + first_(o.name) + '.',
    p_('Here\'s a quick recap of today\'s walk-through' + (o.org ? ' at ' + esc_(o.org) : '') + '.') +
    '<ul style="margin:0 0 14px;padding-left:18px;font-size:15px;line-height:1.7">' + lines.map(function (l) { return '<li>' + esc_(l) + '</li>'; }).join('') + '</ul>' +
    (fee || Number(o.priorityFee) || Number(o.returnFee) ? kv_([['TRAVEL FEE', fee ? '$' + esc_(fee) + ' · as agreed' : ''], ['PRIORITY', Number(o.priorityFee) ? '$' + esc_(o.priorityFee) + ' · short-notice visit, as agreed' : ''], ['RETURN TRAVEL', Number(o.returnFee) ? '$' + esc_(o.returnFee) + ' · after-hours return, same as travel to your site' : ''], ['PAYMENT', payChips_()]]) : '') +
    p_('Want help putting any of this in place? Just reply to this email and we\'ll set up next steps.') +
    btn_('Reply to David', 'mailto:' + prop('REPLY_TO') + '?subject=' + encodeURIComponent('Next steps · ' + o.id)) + techCard_() +
    p_('If today was helpful, a quick Google review would mean a lot. It\'s how neighbors find us.') + btn_('Leave a review', prop('REVIEW_URL'), false) +
    small_('Need it in writing? A full written assessment is available as a paid service. Just ask.')));
}

function sendDayCleared_(o, note) {
  mail_(o.email, 'We need to move your ' + (o.type === 'call' ? 'call' : 'video visit'), emailShell_('Sorry, ' + first_(o.name) + '. We need to move your time.',
    p_((note ? esc_(note) + ' ' : 'Something came up on our side, and David can\'t make ' + esc_(dayLabel_(new Date(o.start)) + ' at ' + timeLabel_(new Date(o.start))) + '. ') + 'Your booking has been released. Pick any open time and it\'s confirmed instantly.') +
    btn_('Pick a new time', prop('BOOK_URL') + '?type=' + o.type) + btn_('Text David', textLink_(), false) + techCard_()));
}

function sendReminder_(o, hours) {
  var unverified = o.status === 'CONFIRMED';
  var title = hours === 24 ? 'See you tomorrow, ' + first_(o.name) + '.' : 'See you at ' + timeLabel_(new Date(o.start)) + '.';
  var body = passCard_(o, hours === 24 ? 'TOMORROW' : 'TODAY');
  if (unverified) body += p_('<b>One quick thing:</b> we still need a short call to confirm details before your visit. Please reply or text us with a good time.');
  if (hours === 24 && o.type === 'site') body += p_('Gate code, parking or a side door? Just reply to this email.');
  if (o.type === 'video' && o.meetUrl) body += btn_('Join Google Meet', o.meetUrl);
  body += (hours === 24 ? btn_('Reschedule or cancel', manageLink_(o), false) : btn_('Text David', textLink_(), false)) + techCard_();
  var subj = hours === 24 ? 'Tomorrow: your GRTC Tech Check' : 'Today: your GRTC Tech Check';
  mail_(o.email, subj, emailShell_(title, body));
}

function sendWelcomeBack_(person, last, nextDate) {
  var first = String(person.name).split(' ')[0];
  mail_(person.email, 'So good to hear from you again, ' + first, emailShell_('Welcome back, ' + esc_(first) + '.',
    p_('Thanks for coming back to GRTC. It means a lot. Your complimentary Tech Check on <b>' + esc_(fmt(new Date(last.start || last.createdAt), 'MMMM d')) + '</b> covers the current 6-month window (phone, video and on-site visits all share one), so your next complimentary visit opens <b>' + esc_(fmt(nextDate, 'MMMM d')) + '</b>.') +
    p_('We\'d still love to help you now. Here are two easy ways to get going:') +
    kv_([['SERVICE VISIT', '$125/hr · quoted and approved before any work starts'], ['ARCHITECT CHECKUP', 'Our Business Technology Assessment · about 2 hours on site · $300 · includes written documentation and a prioritized plan · ' + '<a href="' + esc_(prop('BOOK_URL')) + '?plan=assessment">book it online</a>']]) +
    p_('Happy to wait? <a href="' + esc_(prop('BOOK_URL')) + '">Book your next complimentary Tech Check</a> for any time from <b>' + esc_(fmt(nextDate, 'MMMM d')) + '</b> on.') +
    p_('Something unusual going on, like a move, an outage or a big change to your setup? Just call or text David. He\'s happy to talk it through and find what makes sense for you.') +
    btn_('Call David', telLink_()) + btn_('Text David', textLink_(), false) + btn_('Reply by email', 'mailto:' + prop('REPLY_TO') + '?subject=' + encodeURIComponent('Booking with GRTC'), false) + techCard_()));
}

// -------------------------------------------------------------- emails to David
function sendApprovalRequest_(o) {
  var rows = [
    ['WHEN', esc_(dayLabel_(new Date(o.start))) + ' · ' + esc_(timeLabel_(new Date(o.start))) + (o.callFirst === 'yes' ? ' · <b>48–60 h out: call to confirm</b>' : '')],
    ['PREFERRED', o.prefs && JSON.parse(o.prefs).length > 1 ? esc_(JSON.parse(o.prefs).map(function (s) { return dayLabel_(new Date(s)) + ' ' + windowLabel_(new Date(s)); }).join(' / ')) : ''],
    ['ADDRESS', '✓ ' + esc_(o.verifiedAddress) + (o.unit ? ', ' + esc_(o.unit) : '')],
    ['ZONE', 'About ' + esc_(o.driveMin) + ' min · ' + (o.fee ? '$' + esc_(o.fee) + ' fee agreed' : 'no travel fee')],
    ['PRIORITY', o.priorityFee ? '<b>Short-notice visit · +$' + esc_(o.priorityFee) + ' agreed</b>' : ''],
    ['SITE', esc_([o.org, o.locationName, o.role].filter(String).join(' · '))],
    ['APPROVER', o.approverSelf === 'no' ? esc_(o.approverName + ' (' + o.approverRole + ') · on site: ' + o.approverOnSite + ' · ' + o.approverContact) : esc_(o.name) + ' can approve'],
    ['ACCESS', esc_([o.parking, o.equipLoc, o.equipAccess].filter(String).join(' · '))],
    ['ISP', esc_([o.isp, o.accountHolder && 'holder: ' + o.accountHolder].filter(String).join(' · '))],
    ['LOOKING AT', esc_(o.topics)], ['NOTES', esc_(o.notes)],
    ['CONTACT', esc_(o.phone + ' · ' + o.email + ' · prefers ' + (o.contactPref || '—'))],
    ['FLAGS', o.flags ? '⚑ ' + esc_(o.flags) : (o.returning === 'yes' ? 'Returning customer' : 'First-time · email confirmed')],
    ['HOLD ENDS', esc_(fmt(new Date(o.holdEnd), 'EEE h:mm a'))]
  ];
  mail_(owner(), (Number(o.priorityFee) ? 'PRIORITY request (call now) · ' : 'New in-person request · ') + o.name + ' · ' + fmt(new Date(o.start), 'EEE h:mm a'),
    emailShell_(o.name + ' · ' + dayLabel_(new Date(o.start)), kv_(rows) + btn_('Open approval page', adminLink_(o.id)) + btn_('Call ' + o.name.split(' ')[0], 'tel:' + normPhone_(o.phone), false) +
      small_('Opens your signed-in approval page: accept, notes, suggest other times or offer video. The confirmation call is added to your calendar after you accept.'), false));
}
