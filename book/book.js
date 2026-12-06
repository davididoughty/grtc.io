/* GRTC Booking 2.0 — front end. Talks to the Apps Script web app set in config.js (bookingApi). */
(function () {
  'use strict';
  var C = window.GRTC_CONFIG || {};
  var API = C.bookingApi || '';
  var app = document.getElementById('bk-app');
  var live = document.getElementById('bk-live');
  if (!app) return;

  var ICON = {
    wifi: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1c4536" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16.1a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/></svg>',
    screen: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1c4536" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    phone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1c4536" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1f7a45" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };
  var TYPES = {
    site: { title: 'On-site walk-through', desc: 'Wi-Fi, network, POS and equipment. Weekdays, 10 AM–2 PM.', meta: '30 MIN · IN PERSON · DAVID CONFIRMS', icon: ICON.wifi },
    video: { title: 'Video visit', desc: 'Your website, Google listing, or anything you can show on screen.', meta: '30 MIN · GOOGLE MEET · INSTANT', icon: ICON.screen },
    call: { title: 'Phone call', desc: 'A quick conversation about what you need. David calls you.', meta: '15 MIN · BY PHONE · INSTANT', icon: ICON.phone },
    assess: { title: 'Architect Checkup', desc: 'About 2 hours on site, plus written documentation: an inventory of your systems and a prioritized plan. $300, paid at the visit.', meta: '2 HRS · IN PERSON · $300 · DAVID CONFIRMS', icon: ICON.check, paid: true }
  };
  function typeKey() { return S.type === 'site' && S.plan === 'assessment' ? 'assess' : S.type; }
  function tTitle() { return TYPES[typeKey()].title; }
  var TOPICS = {
    site: ['Wi-Fi & coverage', 'Network gear & cabling', 'POS & payments', 'Smart home & Alexa', 'Cameras & security', 'Internet or phone contract'],
    remote: ['Website', 'Google Business listing', 'Email & domain', 'Online booking & forms', 'Social profiles', 'Something else']
  };
  var PRIVACY = 'Your information is used only by GRTC to schedule and complete your service. We never sell or share it. GRTC may send you occasional offers; every offer email includes a way to opt out.';
  var ELIG = 'One free assessment per business or household every 6 months. A phone call, video visit or in-person site walk each counts as an assessment. New owners of a location are always welcome. Repairs and setup are quoted first.';
  var WELCOME = '<p class="bk-welcome"><b>New to GRTC?</b> Your first Tech Check is on us. <b>Returning?</b> You get another free one every six months, or book a paid visit any time.</p>';
  var PRI_FEE = Number(C.priorityFee || 75);

  var params = new URLSearchParams(location.search);
  var S = {
    step: 'type', type: params.get('plan') === 'assessment' ? 'site' : (TYPES[params.get('type')] && params.get('type') !== 'assess' ? params.get('type') : ''), plan: params.get('plan') === 'assessment' ? 'assessment' : '', t0: Date.now(),
    address: '', unit: '', zone: null, zoneErr: '', seen: '', newOwner: false, feeAgreed: false, priAgreed: false, elig: null, eligFor: '',
    days: null, dayIdx: 0, slotsErr: '', start: '', prefs: [],
    name: '', email: '', phone: '', contactPref: 'Text', orgType: 'A business', org: '', returning: 'First time', role: 'Owner',
    approverSelf: 'Yes', approverName: '', approverRole: '', approverContact: '', approverOnSite: 'Not sure',
    locationName: '', parking: '', equipLoc: '', equipAccess: '', isp: '', accountHolder: '', notes: '', topics: [],
    website: '', busy: false, err: '', result: null, source: params.get('src') || ''
  };

  // ------------------------------------------------------------ utils
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function get(q) {
    return fetch(API + '?' + new URLSearchParams(q).toString(), { method: 'GET' }).then(function (r) { return r.json(); });
  }
  function post(body) {
    // text/plain avoids a CORS preflight, which Apps Script can't answer
    return fetch(API, { method: 'POST', body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }
  function isSite() { return S.type === 'site'; }
  function steps() { return isSite() ? ['type', 'where', 'time', 'about', 'site', 'review'] : ['type', 'time', 'about', 'review']; }
  function go(step) { S.step = step; S.err = ''; render(); window.scrollTo({ top: document.getElementById('main').offsetTop - 70, behavior: 'smooth' }); }
  function next() { var st = steps(), i = st.indexOf(S.step); if (i < st.length - 1) go(st[i + 1]); }
  function back() { var st = steps(), i = st.indexOf(S.step); if (i > 0) go(st[i - 1]); }
  function chips(label, key, items, multi) {
    var on = function (v) { return multi ? S[key].indexOf(v) > -1 : S[key] === v; };
    return '<div class="bk-chips" role="group" aria-label="' + esc(label) + '"><span>' + esc(label) + '</span><div>' +
      items.map(function (v) { return '<button type="button" class="bk-chip" data-chip="' + key + '" data-multi="' + (multi ? 1 : 0) + '" data-val="' + esc(v) + '" aria-pressed="' + on(v) + '">' + (multi ? (on(v) ? '✓ ' : '+ ') : '') + esc(v) + '</button>'; }).join('') + '</div></div>';
  }
  function field(label, key, opts) {
    opts = opts || {};
    var id = 'f-' + key, attrs = ' id="' + id + '" data-field="' + key + '"' + (opts.type ? ' type="' + opts.type + '"' : '') + (opts.ac ? ' autocomplete="' + opts.ac + '"' : '') + (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') + (opts.req ? ' required aria-required="true"' : '') + ' maxlength="' + (opts.max || 120) + '"';
    var input = opts.area ? '<textarea' + attrs + '>' + esc(S[key]) + '</textarea>' : '<input' + attrs + ' value="' + esc(S[key]) + '">';
    return '<label class="bk-field" for="' + id + '">' + esc(label) + input + '</label>';
  }
  function payChips() { return '<span class="bk-pay">Pay with <b>Venmo</b><b>Square</b> more options coming</span>'; }
  function tech(line2) {
    return '<div class="bk-tech"><img src="../assets/david-headshot.jpg" alt="David Doughty"><span><b>David Doughty</b>' + esc(line2 || 'Founder, GRTC · your technician') + '</span></div>';
  }
  function contactButtons(includeSocial) {
    var tel = C.phoneTel || '+12672799298';
    var h = '<div class="bk-actions"><a class="btn" href="tel:' + tel + '">Call ' + esc(C.phoneDisplay || '') + '</a><a class="btn alt" href="sms:' + tel + '">Text David</a><a class="btn alt" href="mailto:' + esc(C.recipientEmail || 'david@grtc.io') + '">Email</a></div>';
    if (includeSocial) h += '<div class="bk-actions"><a class="btn alt" href="' + esc(C.facebookUrl) + '" target="_blank" rel="noopener">Facebook message</a><a class="btn alt" href="' + esc(C.instagramUrl) + '" target="_blank" rel="noopener">Instagram DM</a></div>';
    return h;
  }
  function fallback(reason) {
    return '<div class="bk-card"><h2>Let\'s get you booked.</h2><p>' + esc(reason || 'Online booking is being updated.') + ' You can still pick a time on our current scheduler, or reach David directly.</p>' +
      '<div class="bk-actions"><a class="btn" href="' + esc(C.fallbackBookingUrl) + '" rel="noopener">Open the booking calendar ↗</a></div>' + contactButtons(false) + '</div>';
  }
  function selectedSlot() {
    if (!S.days) return null;
    for (var i = 0; i < S.days.length; i++) for (var j = 0; j < S.days[i].slots.length; j++) if (S.days[i].slots[j].start === S.start) return { day: S.days[i], slot: S.days[i].slots[j] };
    return null;
  }
  function chosenStarts() { return isSite() && S.zone && S.zone.fee ? S.prefs : (S.start ? [S.start] : []); }
  function slotByStart(iso) { for (var i = 0; i < (S.days || []).length; i++) for (var j = 0; j < S.days[i].slots.length; j++) if (S.days[i].slots[j].start === iso) return S.days[i].slots[j]; return null; }
  function anyPriority() { return chosenStarts().some(function (iso) { var x = slotByStart(iso); return x && x.priority; }); }
  function nextRegular() {
    for (var i = 0; i < (S.days || []).length; i++) for (var j = 0; j < S.days[i].slots.length; j++) if (!S.days[i].slots[j].priority) return { iso: S.days[i].slots[j].start, label: S.days[i].label + ' · ' + S.days[i].slots[j].label, day: i };
    return null;
  }
  function whenText() { var x = selectedSlot(); return x ? x.day.label + ' · ' + x.slot.label : 'Choose a time'; }

  // ------------------------------------------------------------ steps
  function viewType() {
    return '<div class="bk-card"><h2>How would you like to meet?</h2><p>The first three are free, with no obligation. Want a deeper look? Book the $300 Architect Checkup.</p>' + WELCOME + '<div class="bk-opts">' +
      Object.keys(TYPES).map(function (k) {
        var t = TYPES[k];
        return '<button type="button" class="bk-opt" data-type="' + k + '" aria-pressed="' + (typeKey() === k) + '"><span class="ic">' + t.icon + '</span><span><strong>' + t.title + '</strong><small>' + t.desc + '</small><em>' + t.meta + '</em></span></button>';
      }).join('') + '</div><p class="bk-fine">' + ELIG + '</p></div>';
  }

  function viewWhere() {
    var z = S.zone, h = '<div class="bk-card"><h2>Where are we headed?</h2><p>We verify your address so David arrives at the right door.</p>' +
      '<div class="bk-grid">' + field('Service address', 'address', { ac: 'street-address', ph: '123 Main St, Phoenixville, PA', req: true, max: 200 }) + field('Suite or unit (if any)', 'unit', { max: 40 }) + '</div>' +
      '<div class="bk-actions"><button type="button" class="btn" data-act="checkAddress"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? 'Checking…' : 'Check address') + '</button></div>';
    if (S.zoneErr) h += '<p class="bk-err">' + esc(S.zoneErr) + '</p>';
    if (z && z.verified && z.seenBefore && S.seen === '') {
      h += '<div class="bk-result bk-warm"><strong>We\'ve been here before.</strong><span>We\'ve previously assessed this location, or talked with someone about it. Are you aware of that?</span>' +
        '<div class="bk-actions"><button type="button" class="btn" data-seen="yes">Yes, I know about it</button><button type="button" class="btn alt" data-seen="no">No, this is new to me</button></div>' +
        '<p class="bk-fine">Details from earlier conversations stay confidential and are only discussed with the people involved.</p></div>';
    } else if (z && z.seenBefore && S.seen === 'yes') {
      h += '<div class="bk-result"><strong>Let\'s pick up where we left off.</strong><span>Since we\'ve worked on this location before, the quickest path is straight to David.</span>' + tech('Founder, GRTC · usually replies the same business day') + contactButtons(true) + '</div>';
    } else if (z && z.seenBefore && S.seen === 'no' && !S.newOwner) {
      h += '<div class="bk-result"><strong>Thanks for letting us know.</strong><span>David may have helpful context about this location. Reach out and he\'ll take it from there. Earlier conversations stay confidential.</span>' + contactButtons(true) +
        '<div class="bk-result bk-warm"><strong>New owner or new to this location?</strong><span>You\'re welcome to your own free assessment. Continue and we\'ll note it for David.</span><div class="bk-actions"><button type="button" class="btn" data-act="newOwner">Continue as the new owner</button></div></div></div>';
    } else if (z && z.verified) {
      h += '<div class="bk-result"><span class="bk-ok">' + ICON.check + 'Verified · ' + esc(z.formatted) + '</span>';
      if (z.zone === 1) h += '<span>About ' + esc(z.minutes) + ' min from GRTC · <b style="color:#1f7a45">No travel fee</b></span>';
      else if (z.zone === 2 || z.zone === 3) {
        h += '<div class="bk-result bk-warm"><div class="bk-fee"><strong>Happy to come to you</strong><strong>$' + esc(z.fee) + '</strong></div>' +
          '<span>Travel fee for visits ' + (z.zone === 2 ? '30–45' : '45–60') + ' minutes away. The Tech Check itself stays free; the fee is paid at the visit. You\'ll pick your preferred times and David will call to lock in the one that fits his route.</span>' + payChips() +
          '<label class="bk-check"><input type="checkbox" data-act="fee"' + (S.feeAgreed ? ' checked' : '') + '>I agree to the $' + esc(z.fee) + ' travel fee for this visit.</label></div>' +
          '<span>Prefer free? Same care, no fee:</span><div class="bk-actions"><button type="button" class="btn" data-type="video">Free video visit</button><button type="button" class="btn alt" data-type="call">Free phone call</button></div>';
      } else {
        h += '<div class="bk-result bk-warm"><strong>Let\'s plan this one together.</strong><span>For visits like yours, we start with a short conversation so David arrives with exactly what you need, and nothing gets missed.</span>' +
          '<div class="bk-actions"><button type="button" class="btn" data-type="call">15-minute planning call</button><button type="button" class="btn alt" data-type="video">Video visit on Google Meet</button></div></div>';
      }
      h += '</div>';
    } else if (z && !z.verified) {
      h += '<p class="bk-err">We couldn\'t verify that address. Check the street number and town, then try again.</p>';
    }
    return h + '</div>';
  }

  function viewTime() {
    var h = '<div class="bk-card"><h2>' + (isSite() ? (S.zone && S.zone.fee ? 'Your preferred times' : 'Choose a time') : 'Pick a time') + '</h2>' +
      '<p>' + (isSite() ? (S.zone && S.zone.fee ? 'Pick up to two. David will call to lock in the best one for his route.' : 'In-person visits run weekday late mornings, so David arrives unhurried. Eastern time.') : (S.type === 'call' ? '15 minutes. David calls you at the time you pick. Eastern time.' : '30 minutes on Google Meet. Your link comes with the invite. Eastern time.')) + '</p>';
    if (S.slotsErr) return h + '</div>' + fallback(S.slotsErr);
    if (!S.days) return h + '<p class="bk-loading">Checking David\'s calendar…</p></div>';
    var d = S.days[S.dayIdx];
    h += '<div class="bk-days" role="group" aria-label="Day">' + S.days.map(function (x, i) {
      var sub = x.slots.length ? (x.slots.every(function (s) { return s.priority; }) ? 'PRIORITY*' : x.slots.some(function (s) { return s.callFirst; }) ? 'CALL FIRST' : x.slots.length + ' OPEN') : (x.note === 'weekend' ? 'VIDEO/PHONE' : x.note === 'soon' ? 'BY PHONE' : 'FULL');
      return '<button type="button" class="bk-day" data-day="' + i + '" aria-pressed="' + (i === S.dayIdx) + '"><b>' + esc(x.dow) + '</b><strong>' + esc(x.num) + '</strong><small>' + sub + '</small></button>';
    }).join('') + '</div>';
    if (d.slots.length) {
      h += '<div class="bk-slots" role="group" aria-label="Time">' + d.slots.map(function (s) {
        var on = isSite() && S.zone && S.zone.fee ? S.prefs.indexOf(s.start) > -1 : S.start === s.start;
        return '<button type="button" class="bk-slot' + (s.priority ? ' bk-pri' : '') + '" data-slot="' + esc(s.start) + '" aria-pressed="' + on + '"' + (s.priority ? ' aria-describedby="bk-pri-key"' : '') + '>' + esc(s.label) + (s.priority ? '<small>Priority*</small>' : '') + '</button>';
      }).join('') + '</div>';
      if (d.slots.some(function (s) { return s.priority; })) h += '<p class="bk-legend" id="bk-pri-key">*Priority: a short-notice visit that David confirms. <a href="../pricing.html#scheduling">See how it works</a></p>';
    } else if (isSite() && d.note === 'weekend') {
      h += '<p class="bk-note">In-person visits run on weekdays. Weekends are open for video and phone visits.</p>';
    } else if (isSite() && d.note === 'soon') {
      h += '<p class="bk-note">No in-person times are left this soon. Need someone today? Call or text and we\'ll see what we can do.</p>' + contactButtons(false);
    } else {
      h += '<p class="bk-note">This day is full. Try another day.</p>';
    }
    if (anyPriority()) {
      var nr = nextRegular();
      h += '<div class="bk-result bk-warm"><div class="bk-fee"><strong>Priority visit</strong><strong>+$' + PRI_FEE + '</strong></div>' +
        '<span>A short-notice visit, inside our usual 48 hours. David confirms by phone, and the fee is paid at the visit. The Tech Check itself stays the same.</span>' +
        (nr ? '<span>Prefer the next regular opening? <b>' + esc(nr.label) + '</b></span><div class="bk-actions"><button type="button" class="btn alt" data-act="regular">Switch to ' + esc(nr.label) + '</button></div>' : '') +
        '<label class="bk-check"><input type="checkbox" data-act="pri"' + (S.priAgreed ? ' checked' : '') + '>I agree to the $' + PRI_FEE + ' priority fee for this visit.</label></div>';
    }
    var sel = selectedSlot();
    if (sel && sel.slot.callFirst && !sel.slot.priority) h += '<p class="bk-note">This visit is less than 60 hours away, so David will give you a quick call to confirm it, so we don\'t miss you.</p>';
    return h + '</div>';
  }

  function eligCard() {
    if (!(S.elig === 'returning' && !S.plan && !S.newOwner)) return '';
    return '<div class="bk-result bk-warm" role="status"><strong>Welcome back! It looks like we may have connected before.</strong>' +
        '<span>Let\'s find the best way to help. Book the $300 Architect Checkup now, or call or text David and he\'ll set up the right visit for you. We\'ve also sent a short note to your inbox with your options.</span>' +
        '<div class="bk-actions"><button type="button" class="btn" data-act="toCheckup">Book the Architect Checkup</button></div>' + contactButtons(false) +
        '<p class="bk-fine">Booking for a different business, or new to this location? <button type="button" class="bk-link" data-act="eligNew">Continue here</button></p></div>';
    }

  function viewAbout() {
    var h = '<div class="bk-card"><h2>About you</h2><p>So David knows who he\'s meeting and how to reach you.</p><div class="bk-grid">' +
      field('Your name', 'name', { ac: 'name', req: true, max: 80 }) + field('Email', 'email', { type: 'email', ac: 'email', req: true }) +
      field('Mobile' + (S.type === 'video' ? ' (optional)' : ''), 'phone', { type: 'tel', ac: 'tel', req: S.type !== 'video', max: 30 }) + '</div>' + eligCard() +
      chips('Best way to reach you', 'contactPref', ['Call', 'Text', 'Email']) +
      chips('This visit is for', 'orgType', ['A business', 'A home']) +
      (S.orgType === 'A business' ? field('Business or organization name', 'org', { ac: 'organization', max: 100 }) : '') +
      chips('Worked with GRTC before?', 'returning', ['First time', 'Yes, returning']) +
      (S.orgType === 'A business' ? chips('Your role', 'role', ['Owner', 'Manager', 'Staff / other']) : '') +
      chips('Can you approve work on the day?', 'approverSelf', ['Yes', 'Someone else will']);
    if (S.approverSelf === 'Someone else will') {
      h += '<div class="bk-reveal"><div class="bk-grid">' + field('Who will approve work?', 'approverName', { max: 80 }) + field('Their role', 'approverRole', { max: 40 }) + field('Their phone or email', 'approverContact', { max: 80 }) + '</div>' +
        chips('Will they be on site the day of?', 'approverOnSite', ['Yes', 'No', 'Not sure']) +
        '<p class="bk-note">We\'ll confirm this again on our quick call. It doesn\'t affect your booking. If work is needed on the spot, we\'ll need their OK before starting.</p></div>';
    }
    h += chips('Anything on your mind? (optional)', 'topics', isSite() ? TOPICS.site : TOPICS.remote, true);
    if (!isSite()) h += field('Anything else David should know? (optional)', 'notes', { area: true, max: 800 });
    return h + '<p class="bk-fine">' + PRIVACY + '</p></div>';
  }

  function viewSite() {
    var building = /building|landlord/i.test(S.equipAccess);
    return '<div class="bk-card"><h2>Site and access</h2><p>A few quick questions so the visit runs smoothly.</p>' +
      (S.zone ? '<div class="bk-result"><span class="bk-ok">' + ICON.check + esc((S.org ? S.org + ' · ' : '') + S.zone.formatted + (S.unit ? ', ' + S.unit : '')) + '</span></div>' : '') +
      '<div class="bk-grid">' + field('Location name (if you have more than one)', 'locationName', { max: 80 }) + field('Parking and entrance', 'parking', { ph: 'Lot behind the building, side door', max: 200 }) + '</div>' +
      chips('Where is your internet equipment?', 'equipLoc', ['Back office', 'Shared telecom room', 'Basement', 'Not sure']) +
      chips('Is that space shared or locked?', 'equipAccess', ['Ours alone', 'Shared, we have a key', 'Building or landlord controls it', 'Not sure']) +
      (building ? '<p class="bk-note">If building management controls that room, they may need to let David in or give the OK. He\'ll confirm this with you before the visit.</p>' : '') +
      chips('Internet provider', 'isp', ['Xfinity', 'Verizon', 'Other', 'Not sure']) +
      chips('Who holds that account?', 'accountHolder', ['Me', 'Someone else', 'Not sure']) +
      field('Anything else David should know? (optional)', 'notes', { area: true, ph: 'Pets, ladders or attic access, alarm, hours someone is there…', max: 800 }) +
      '<p class="bk-fine">Please don\'t share door codes, alarm codes or passwords here. David will ask in person if needed.</p></div>';
  }

  function viewReview() {
    var rows = [['TYPE', tTitle()], ['WHEN', isSite() && S.prefs.length > 1 ? S.prefs.map(function (p) { return labelFor(p); }).join(' or ') : whenText()]];
    if (isSite()) {
      rows.push(['WHERE', '✓ ' + S.zone.formatted + (S.unit ? ', ' + S.unit : '')]);
      if (S.equipLoc) rows.push(['ACCESS', [S.equipLoc, S.equipAccess].filter(Boolean).join(' · ')]);
      rows.push(['TRAVEL FEE', S.zone.fee ? '$' + S.zone.fee + ' · agreed' : 'None · home area']);
      if (anyPriority()) rows.push(['PRIORITY', 'Short-notice visit · +$' + PRI_FEE + ' · agreed']);
    }
    if (S.topics.length) rows.push(['LOOKING AT', S.topics.join(', ')]);
    rows.push(['CONTACT', [S.name, S.org, S.phone, S.email].filter(Boolean).join(' · ')]);
    var h = '<div class="bk-card"><h2>Look right?</h2><p>' + (isSite() ? 'David personally confirms every in-person visit so he arrives prepared.' : 'Video and phone visits are confirmed instantly.') + '</p>' +
      '<dl class="bk-sum">' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + (isSite() ? '<dt>PAYMENT</dt><dd>' + payChips() + '</dd>' : '') + '</dl>' +
      '<label class="bk-hp" aria-hidden="true">Website<input tabindex="-1" autocomplete="off" data-field="website"></label>' +
      (C.turnstileSiteKey ? '<div class="cf-turnstile" data-sitekey="' + esc(C.turnstileSiteKey) + '"></div>' : '') +
      '<p class="bk-fine">Free to cancel or reschedule up to 24 hours before. ' + ELIG + '</p>';
    if (S.err) h += '<p class="bk-err" role="alert">' + esc(S.err) + '</p>';
    return h + '</div>';
  }
  function labelFor(iso) {
    for (var i = 0; i < (S.days || []).length; i++) for (var j = 0; j < S.days[i].slots.length; j++) if (S.days[i].slots[j].start === iso) return S.days[i].label + ' · ' + S.days[i].slots[j].label;
    return '';
  }

  function viewResult() {
    var r = S.result, first = esc(S.name.split(' ')[0]);
    if (r.result === 'checkInbox') {
      return '<div class="bk-card"><h2>One last step.</h2><p>We confirm every new request by email. It keeps scheduling secure for you and for us, and makes sure every visit reaches a real person.</p>' +
        '<div class="bk-result"><strong>We sent a link to ' + esc(r.email) + '</strong><span>Tap <b>Confirm my request</b> in that email. Your time is held for 30 minutes.</span></div>' +
        '<ol class="bk-time"><li class="done"><div><b>Requested</b><span>Just now</span></div></li><li class="now"><div><b>Confirm your email</b><span>One tap from your inbox</span></div></li><li><div><b>Confirmed by David</b><span>Usually within a few business hours</span></div></li><li><div><b>Quick call with David</b><span>Within one business day, usually sooner</span></div></li></ol>' +
        '<p class="bk-fine">Can\'t find it? Check spam or promotions, or call/text us.</p></div>';
    }
    if (r.result === 'requested') {
      return '<div class="bk-card"><h2>Welcome back, ' + first + '.</h2><p>Your request is with David. He\'ll confirm personally, usually within a few business hours.</p>' + tech() + '</div>';
    }
    if (r.result === 'booked') {
      return '<div class="bk-pass"><span class="tag">● CONFIRMED · ' + esc(r.id) + '</span><strong>' + esc(r.when) + '</strong><span>' + esc(tTitle()) + (S.type === 'call' ? ' · David calls you' : ' · Google Meet') + '</span></div>' +
        '<div class="bk-card"><h2>You\'re booked, ' + first + '.</h2><p>A confirmation and calendar invite are on the way to ' + esc(r.email) + '.</p>' +
        (r.meet ? '<div class="bk-actions"><a class="btn" href="' + esc(r.meet) + '" target="_blank" rel="noopener">Join Google Meet</a></div>' : '') + tech() + '</div>';
    }
    if (r.result === 'repeat') {
      return '<div class="bk-card"><h2>Welcome back, ' + first + '. Great to see you again.</h2><p>It looks like we may have connected before. We\'ve sent a short note to ' + esc(r.email) + ' with your options, including the $300 Architect Checkup you can book right away.</p><p>Have a special situation? Call or text David directly. He\'s glad to talk it through.</p>' + contactButtons(false) + tech() + '</div>';
    }
    return fallback();
  }

  // ------------------------------------------------------------ bar + render
  function canNext() {
    switch (S.step) {
      case 'type': return !!S.type;
      case 'where': var z = S.zone; return !!(z && z.verified && (z.zone === 1 || ((z.zone === 2 || z.zone === 3) && S.feeAgreed)) && (!z.seenBefore || S.newOwner));
      case 'time': return (isSite() && S.zone && S.zone.fee ? S.prefs.length > 0 : !!S.start) && (!anyPriority() || S.priAgreed);
      case 'about': return !(S.elig === 'returning' && !S.plan && !S.newOwner) && S.name.trim().length > 1 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(S.email) && (S.type === 'video' || S.phone.replace(/\D/g, '').length >= 10) && (S.approverSelf === 'Yes' || S.approverName.trim().length > 1);
      case 'site': return true;
      case 'review': return !S.busy;
    }
    return false;
  }
  function barText() {
    if (S.step === 'type') return S.type ? [S.plan ? '● $300 · PAID' : '● FREE', tTitle()] : ['● FREE · NO OBLIGATION', 'Pick how to meet'];
    if (S.step === 'where') return ['● ' + (S.zone && S.zone.fee ? '$' + S.zone.fee + ' TRAVEL FEE' : 'IN PERSON'), S.zone && S.zone.verified ? S.zone.formatted : 'Enter your address'];
    if (S.step === 'review') return ['● ' + (isSite() ? 'DAVID CONFIRMS' : 'INSTANT'), whenText()];
    return ['● ' + tTitle().toUpperCase(), isSite() && S.prefs.length ? S.prefs.map(labelFor).join(' / ') : whenText()];
  }
  function bar() {
    var st = steps(), i = st.indexOf(S.step), t = barText();
    var label = S.step === 'review' ? (S.busy ? 'Sending…' : isSite() ? 'Send request' : 'Confirm booking') : 'Next';
    return '<div class="bk-bar">' + (i > 0 ? '<button type="button" class="bk-back" data-act="back" aria-label="Back">←</button>' : '') +
      '<span class="sumline"><small>' + esc(t[0]) + '</small><strong>' + esc(t[1]) + '</strong></span>' +
      '<button type="button" class="bk-next" data-act="next"' + (canNext() ? '' : ' disabled') + '>' + label + '</button></div>';
  }
  function progress() {
    var st = steps(), i = st.indexOf(S.step);
    return '<div class="bk-progress" aria-hidden="true">' + st.map(function (_, j) { return '<span class="' + (j <= i ? 'on' : '') + '"></span>'; }).join('') + '</div><p class="bk-step">STEP ' + (i + 1) + ' OF ' + st.length + '</p>';
  }
  function render() {
    if (!API) { if (C.fallbackBookingUrl && !params.has('preview')) { location.replace(C.fallbackBookingUrl); } app.innerHTML = fallback('Our new booking page is almost ready.'); return; }
    if (S.result) { app.innerHTML = viewResult(); return; }
    var v = { type: viewType, where: viewWhere, time: viewTime, about: viewAbout, site: viewSite, review: viewReview }[S.step]();
    app.innerHTML = progress() + v + bar();
    if (S.step === 'review' && C.turnstileSiteKey) loadTurnstile();
  }
  function refreshBar() { var b = app.querySelector('.bk-bar'); if (b) b.outerHTML = bar(); }

  // ------------------------------------------------------------ data
  function loadSlots() {
    S.days = null; S.slotsErr = '';
    get({ action: 'slots', type: S.type, plan: S.plan, minutes: isSite() && S.zone ? S.zone.minutes : '' }).then(function (r) {
      if (!r.ok) throw new Error(r.error);
      S.days = r.days;
      var first = r.days.findIndex(function (d) { return d.slots.length; });
      S.dayIdx = first > -1 ? first : 0;
      if (S.step === 'time') render();
    }).catch(function () { S.slotsErr = 'We couldn\'t load open times just now.'; if (S.step === 'time') render(); });
  }
  function checkAddress() {
    if (S.address.trim().length < 6) { S.zoneErr = 'Please enter your street address and town.'; render(); return; }
    S.busy = true; S.zoneErr = ''; S.zone = null; S.seen = ''; S.feeAgreed = false; S.newOwner = false; render();
    get({ action: 'zone', address: S.address, unit: S.unit }).then(function (r) {
      S.busy = false;
      if (!r.ok) { S.zoneErr = r.error === 'slow_down' ? 'Too many tries. Please wait a few minutes.' : 'We couldn\'t check that address. Please try again.'; }
      else S.zone = r;
      render();
    }).catch(function () { S.busy = false; S.zoneErr = 'We couldn\'t reach the address checker. Please try again, or call/text us.'; render(); });
  }
  var ERR = {
    slot_taken: 'That time was just taken. Please pick another.', address_unverified: 'We couldn\'t verify the address. Please check it.',
    plan_together: 'This address is best planned together. Please book a phone or video visit.', fee_not_agreed: 'Please agree to the travel fee to continue.',
    call_us: 'Please call or text us to book.', slow_down: 'Too many requests. Please try again later or call/text us.',
    priority_not_agreed: 'Please agree to the priority fee, or pick a regular time.',
    verify_failed: 'We couldn\'t verify the form. Please refresh and try again.', phone_required: 'Please add a mobile number.', missing_fields: 'Please complete the required fields.'
  };
  function submit() {
    var wait = 8500 - (Date.now() - S.t0);
    if (wait > 0) { S.busy = true; render(); setTimeout(function () { S.busy = false; submit(); }, wait); return; }
    S.busy = true; S.err = ''; render();
    var ts = document.querySelector('[name="cf-turnstile-response"]');
    var body = {
      action: 'request', type: S.type, plan: S.plan, start: isSite() && S.prefs.length ? S.prefs[0] : S.start, prefs: S.prefs,
      address: S.zone ? S.zone.formatted : '', unit: S.unit, feeAgreed: S.feeAgreed, priorityAgreed: anyPriority() && S.priAgreed, newOwner: S.newOwner,
      name: S.name, email: S.email, phone: S.phone, contactPref: S.contactPref, orgType: S.orgType, org: S.orgType === 'A business' ? S.org : '',
      role: S.role, approverSelf: S.approverSelf === 'Yes', approverName: S.approverName, approverRole: S.approverRole, approverContact: S.approverContact,
      approverOnSite: S.approverOnSite, returning: S.returning, locationName: S.locationName, parking: S.parking, equipLoc: S.equipLoc,
      equipAccess: S.equipAccess, isp: S.isp, accountHolder: S.accountHolder, notes: S.notes, topics: S.topics,
      website: S.website, elapsed: Date.now() - S.t0, turnstile: ts ? ts.value : '', source: S.source
    };
    post(body).then(function (r) {
      S.busy = false;
      if (r.ok) { S.result = r; render(); window.scrollTo({ top: document.getElementById('main').offsetTop - 70, behavior: 'smooth' }); return; }
      S.err = ERR[r.error] || 'Something went wrong. Please try again, or call/text us.';
      if (r.error === 'slot_taken') { S.start = ''; S.prefs = []; loadSlots(); go('time'); S.err = ERR.slot_taken; return; }
      render();
    }).catch(function () { S.busy = false; S.err = 'We couldn\'t send that. Please try again, or call/text us.'; render(); });
  }
  var tsLoaded = false;
  function loadTurnstile() {
    if (tsLoaded) { if (window.turnstile) window.turnstile.render('.cf-turnstile'); return; }
    tsLoaded = true;
    var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; s.async = true; document.head.appendChild(s);
  }

  // ------------------------------------------------------------ events
  app.addEventListener('click', function (e) {
    var t = e.target.closest('button, input[type=checkbox]');
    if (!t) return;
    if (t.dataset.type) {
      var prev = typeKey(), k = t.dataset.type;
      S.type = k === 'assess' ? 'site' : k; S.plan = k === 'assess' ? 'assessment' : '';
      if (prev !== typeKey()) { S.start = ''; S.prefs = []; S.topics = []; loadSlots(); }
      if (S.step !== 'type') { go('time'); return; }
      render(); return;
    }
    if (t.dataset.seen) { S.seen = t.dataset.seen; render(); return; }
    if (t.dataset.day) { S.dayIdx = Number(t.dataset.day); render(); return; }
    if (t.dataset.slot) {
      var v = t.dataset.slot; S.priAgreed = false;
      if (isSite() && S.zone && S.zone.fee) {
        var i = S.prefs.indexOf(v);
        if (i > -1) S.prefs.splice(i, 1); else if (S.prefs.length < 2) S.prefs.push(v); else S.prefs = [S.prefs[1], v];
        S.start = S.prefs[0] || '';
      } else S.start = v;
      render(); return;
    }
    if (t.dataset.chip) {
      var k = t.dataset.chip, val = t.dataset.val;
      if (t.dataset.multi === '1') { var j = S[k].indexOf(val); if (j > -1) S[k].splice(j, 1); else S[k].push(val); }
      else S[k] = val;
      render(); return;
    }
    switch (t.dataset.act) {
      case 'checkAddress': checkAddress(); break;
      case 'fee': S.feeAgreed = t.checked; refreshBar(); break;
      case 'pri': S.priAgreed = t.checked; refreshBar(); break;
      case 'regular': var nr = nextRegular(); if (nr) { if (isSite() && S.zone && S.zone.fee) { S.prefs = [nr.iso]; } S.start = nr.iso; S.dayIdx = nr.day; S.priAgreed = false; } render(); break;
      case 'toCheckup': S.type = 'site'; S.plan = 'assessment'; S.start = ''; S.prefs = []; S.priAgreed = false; loadSlots(); go(S.zone && S.zone.verified ? 'time' : 'where'); break;
      case 'eligNew': S.newOwner = true; render(); break;
      case 'newOwner': S.newOwner = true; render(); break;
      case 'back': back(); break;
      case 'next':
        if (!canNext()) return;
        if (S.step === 'review') { submit(); return; }
        if (S.step === 'type' && !S.days) loadSlots();
        next(); break;
    }
  });
  app.addEventListener('input', function (e) {
    var k = e.target.dataset && e.target.dataset.field;
    if (!k) return;
    S[k] = e.target.value;
    if (k === 'address' || k === 'unit') { if (S.zone) { S.zone = null; S.feeAgreed = false; S.seen = ''; } }
    if (k === 'email') queueElig();
    refreshBar();
  });
  app.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.dataset && (e.target.dataset.field === 'address' || e.target.dataset.field === 'unit')) { e.preventDefault(); checkAddress(); }
  });

  // Private check while they type their email: the page only learns "returning or not".
  var eligTimer = null;
  function queueElig() {
    clearTimeout(eligTimer);
    var em = S.email.trim().toLowerCase();
    if (S.plan || S.newOwner || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(em) || em === S.eligFor) return;
    eligTimer = setTimeout(function () {
      S.eligFor = em;
      get({ action: 'elig', email: em, name: S.name, phone: S.phone }).then(function (r) {
        if (S.email.trim().toLowerCase() !== em) return;
        var was = S.elig; S.elig = r && r.ok && r.returning ? 'returning' : 'clear';
        if (was !== S.elig && S.step === 'about') { var a = document.activeElement, id = a && a.id, pos = a && a.selectionStart; render(); var f = id && document.getElementById(id); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch (x) { } } }
        else refreshBar();
      }).catch(function () { });
    }, 700);
  }

  // ------------------------------------------------------------ boot
  if (API) {
    var firstTwo = function (r) {
      var out = [];
      (r && r.ok ? r.days : []).forEach(function (d) { d.slots.forEach(function (x) { if (!x.priority && out.length < 2) out.push(d.label.replace(/,.*$/, '') + ' ' + x.label); }); });
      return out;
    };
    Promise.all([get({ action: 'slots', type: 'site' }), get({ action: 'slots', type: 'site', plan: 'assessment' })]).then(function (rs) {
      var reg = firstTwo(rs[0]), chk = firstTwo(rs[1]);
      if (!live || !reg.length) return;
      live.innerHTML = '<span class="bk-open"><i aria-hidden="true"></i><span>Next openings</span> <strong>' + esc(reg.join(' · ')) + '</strong></span>' +
        (chk.length ? '<span class="bk-open gold"><i aria-hidden="true"></i><span>Architect Checkup · $300</span> <strong>' + esc(chk[0]) + '</strong></span>' : '') +
        '<span class="bk-sooner">Need it sooner? Priority times are marked when you pick a time.</span>';
      live.hidden = false;
    }).catch(function () { });
    if (S.type) loadSlots();
  }
  render();
})();
