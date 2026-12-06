// Public website configuration. Do not put private keys here.
window.GRTC_CONFIG = {
  recipientEmail: "david@grtc.io",

  // Booking 2.0 — paste the PUBLIC Apps Script web app URL here (ends in /exec).
  // While this is empty, /book/ shows the fallback (current Google booking page + call/text).
  bookingApi: "https://script.google.com/macros/s/AKfycbxSzRyI8cQz4KDY55iloUocNI6y3FAb7SNjRnM_DCdPyl0xR4e3UFzbpdiQeCVoko7f/exec",

  // The current Google Calendar booking page, kept as a fallback.
  fallbackBookingUrl: "https://goldenratiotechnicalcollective.com/contact.html",

  // Optional Cloudflare Turnstile SITE key (public). The secret goes only in Apps Script.
  turnstileSiteKey: "0x4AAAAAAGhqd3SL7pXaD5U3",

  // Business contact used on the booking page.
  phoneDisplay: "(267) 279-9298",
  phoneTel: "+12672799298",
  facebookUrl: "https://www.facebook.com/people/Golden-Ratio-Technical-Collective/61595945023778/",
  instagramUrl: "https://www.instagram.com/grtc.io/"
};
