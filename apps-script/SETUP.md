# GRTC Booking 2.0 — setup (about 30–45 minutes)

Already set up? Day-to-day use, settings, deploying and troubleshooting are in **RUNBOOK.md**.

Do all of this signed in as **david@goldenratiotechnicalcollective.com**.
Nothing here goes in GitHub except the public web app URL.

## 1. Create the script (10 min)
1. Go to https://script.google.com → **New project**. Name it `GRTC Booking`.
2. Delete the sample code. Create these files with the **+** next to Files and paste each from this folder:
   - `Code.gs` (Script) · `Emails.gs` (Script) · `Admin` (HTML — name it exactly `Admin`)
3. Project Settings (gear) → tick **Show "appsscript.json" manifest file**. Open it and paste `appsscript.json`.
4. Services (**+** next to Services) → add **Google Calendar API** (it may already be listed from the manifest).

## 2. Settings (5 min)
Project Settings → **Script Properties** → add:

| Property | Value |
|---|---|
| `CALENDAR_ID` | `primary` (or the ID of a dedicated GRTC calendar: Google Calendar → Settings → that calendar → Calendar ID) |
| `BASE_ADDRESS` | Where drive times start from, e.g. your street address (kept private here) |
| `REPLY_TO` | `david@grtc.io` |

Optional, any time later: `FROM_ALIAS` (only if `david@grtc.io` is set up as a "Send mail as" alias in Gmail),
`TURNSTILE_SECRET` (Cloudflare bot check), `HUBSPOT_TOKEN` + `FEATURE_HUBSPOT=on`, `FEATURE_CONTACTS=on`.
Every number in `DEFAULTS` at the top of `Code.gs` (zones, fees, windows, notice, hold times) can be overridden the same way.

## 3. Run setup once (3 min)
1. In the editor, choose the function **setup** → **Run**.
2. Approve the permission prompts (Calendar, Sheets, Gmail send, Maps, external requests). Google shows "unverified app" for your own scripts: **Advanced → Go to GRTC Booking**.
3. The log shows a link to the new **GRTC Bookings** Sheet. Timers are created (every 15 min + 7 AM summary).

## 4. Deploy twice (5 min)
**Public (customers):** Deploy → New deployment → type **Web app** →
Execute as **Me** · Who has access **Anyone** → Deploy → copy the URL.
- Script Properties: `PUBLIC_URL` = that URL.
- Send me the URL (it goes in `config.js` as `bookingApi`).

**Admin (only you):** Deploy → New deployment → **Web app** →
Execute as **Me** · Who has access **Only myself** → Deploy → copy the URL.
- Script Properties: `ADMIN_URL` = that URL. (Never put this one in GitHub.)

When you change code later: Deploy → Manage deployments → edit each → Version: **New version**.

## 5. Test (15 min)
1. Open `PUBLIC_URL?action=ping` → should show `{"ok":true,...}`.
2. After `bookingApi` is set and merged, book on the site:
   - a **video** visit with a personal email → instant confirmation + Meet link + invite.
   - an **in-person** visit near you → confirm from email → approval email arrives → open approval page → Accept with a note → confirmation email; a ☎ confirmation call appears on your calendar → mark **Spoke**.
   - a **West Chester** address → $50 fee card; Next stays locked until the box is ticked.
3. Delete test rows from the Sheet (and test events) when done.

## How it decides things
- **In person:** weekdays, start times 10:00 / 11:30 / 1:00 (30-min visit + private 15-min wrap-up and drive blocks), max 3 a day, 48 h notice (48–60 h flagged "call first").
- **Zones** (drive time): ≤30 min free · 30–45 $50 · 45–60 $75 · over 60 → plan together (call or video).
- **Video/phone:** instant, ≥4 h notice, inside business hours.
- **Requests:** email confirmation (30 min) → you approve within 4 business hours → hold lasts 6 business hours, always ending ≥30 h before the visit → confirmation call auto-booked after you accept.
- **One free assessment per 6 months:** same email or phone → "Welcome back" with paid options. Same business name / company email domain → flagged to you, never blocked. Same address **and** unit → "We've been here before" on the page. Neighbours in other suites are unaffected.
- **Block days off:** add an all-day event on the GRTC calendar with **BLACKOUT** or **GRTC OFF** in the title.
- **Admin list:** `ADMIN_URL?page=list` shows every upcoming booking.

## Placeholders to swap later
Venmo/Square labels (`Emails.gs` → `payChips_`, `book/book.js` → `payChips`), cancellation policy text, Turnstile keys.
