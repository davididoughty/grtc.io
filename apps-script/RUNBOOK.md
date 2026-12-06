# GRTC Booking — Runbook

How the booking system works, how to run it day to day, and how to change it safely.
Setup from scratch is in `SETUP.md`. This file is for everything after that.

## 1. The moving parts

| Piece | Where it lives | What it does |
|---|---|---|
| Booking page | GitHub Pages: `book/` (`book.js`, `book.css`) + `config.js` | What customers click through. Talks to the public web app. |
| Backend | Apps Script project **GRTC Booking** (`Code.gs`, `Emails.gs`, `Admin.html`, `appsscript.json`) | Slots, zones, holds, approvals, emails, reminders, travel blocks. Source of truth is this repo's `apps-script/` folder. |
| Public web app | Deployment "PUBLIC (booking page)", access **Anyone** | URL is in `config.js` → `bookingApi`. Only exposes booking actions. |
| Admin web app | Deployment "ADMIN (only me)", access **Only myself** + owner check | Your dashboard. URL is in Script Properties `ADMIN_URL` only (never in GitHub). |
| Bookings log | Google Sheet **GRTC Bookings** (`SHEET_ID`) | One row per booking. Tab **Blocklist** for people who can't book in person. |
| Calendar | `CALENDAR_ID` (GRTC primary) | Visits, holds, private 🚗/📝 blocks, ☎ confirmation calls. Anything busy here blocks booking. |
| Timers | `tick` every 15 min · `morningSummary` 7 AM · `dailyCheck` 6 AM | Expiries, reminders, traffic re-checks · your summary · live health check. |

## 2. Daily use

- **7 AM summary email**: today's visits (with leave-by times and visit-day links), requests waiting on you, unverified visits.
- **Dashboard** (`ADMIN_URL?page=list`, bookmark it): upcoming bookings, *Book anything*, *Out for a day*, *Clear test bookings*.
- **New in-person request** email → Open approval page → Accept (note to customer / private note / waive fee) or Suggest times or Offer video/phone.
- **Confirmation call** appears on your calendar after you accept → call → *Spoke · looks good* / *No answer* / *Something's off*.
- **Visit day** (approval page of that booking): *On my way* (emails customer) → *Arrived* (logs time) → *Done · send recap* (type 3–5 lines; customer gets recap + review link).
- **Book anything (no rules)**: any type, day, time, length, place. Use it for exceptions, grace for returning customers, or anything off-hours.
- **Out for a day**: pick the date → every booking that day is released, customers are emailed new options, the day is blocked (all-day `GRTC OFF`).
- **Block time off**: add an all-day event with `BLACKOUT`, `GRTC OFF` or `HOLIDAY` in the title, or any normal busy event.
- **Customers change their own bookings** with the *Reschedule or cancel* link in their emails, up to `SELF_SERVE_HOURS` (24 h) before. In-person moves come back to you for approval; video/phone moves are instant. You get an email when someone cancels.

## 3. Booking statuses

```
In person:  PENDING_EMAIL ─confirm link─▶ REQUESTED ─you accept─▶ CONFIRMED ─call "Spoke"─▶ VERIFIED ─visit─▶ COMPLETED
                 │ 30 min, no click            │ hold ends                 │ (returning customers skip the call)
                 ▼                             ▼                           
          EXPIRED_UNCONFIRMED            EXPIRED (options sent; courtesy-confirm possible ≥24 h out)
          (link still works if the       REQUESTED ─suggest─▶ OPTIONS_SENT ─customer picks─▶ REQUESTED
           time is still free)           REQUESTED/CONFIRMED ─offer remote / something's off─▶ DECLINED
Video/phone: BOOKED ─after the time─▶ COMPLETED
Other:      REPEAT_BLOCKED (inside 6-month window) · CANCELLED (customer, day cleared, or by hand) · TEST_CLEARED
```
Only REQUESTED, CONFIRMED, VERIFIED, BOOKED and COMPLETED count toward the one-free-per-6-months rule.

## 4. Sheet columns (Bookings tab)

| Column | Meaning |
|---|---|
| id, token | Booking ID (TC-XXXXXXXX) and secret for the customer's links. Never share the token. |
| createdAt, updatedAt, status, type | When, current state (section 3), `site` / `video` / `call`. |
| start, end, windowLabel | Appointment start/end. `windowLabel` is display only; code always formats from `start`. |
| prefs | Up to two preferred times (fee-zone requests). |
| name, email, phone, contactPref, org, orgType, role | The customer. |
| approverSelf, approverName, approverRole, approverContact, approverOnSite | Who can say yes to work. |
| returning, newOwner, flags, callFirst | Returning customer, new-owner exemption, flags for you, inside 60 h. |
| address, unit, locationName, verifiedAddress, driveMin, zone, fee, feeAgreedAt | Where, Maps-verified address, minutes from base, zone 1–4, travel fee and when it was agreed. |
| parking, equipLoc, equipAccess, isp, accountHolder, notes, topics | Site and access details. |
| holdEnd, eventId, callEventId, meetUrl | Hold expiry and calendar links. |
| customerNote, privateNote, callOutcome | Your notes (private note only appears on your private 🚗 block). |
| remind24, remind2, leaveBy, travelCheck2, travelCheck1 | Reminder and traffic re-check bookkeeping. |
| onMyWayAt, arrivedAt, doneAt, wrapUp | Visit-day taps and the recap you sent. |
| source | `owner` for Book-anything, `journey-test` for tests. |

Don't rename or reorder headers. New columns are added on the right automatically.

## 5. Settings (Script Properties)

Required: `CALENDAR_ID`, `BASE_ADDRESS`, `REPLY_TO`, `OWNER_EMAIL`, `SHEET_ID`, `PUBLIC_URL`, `ADMIN_URL`.
Everything else has a default in `DEFAULTS` at the top of `Code.gs`; add a property with the same name to override it, no code change or redeploy needed.

| Property | Default | Controls |
|---|---|---|
| FREE_MAX_MIN / ZONE2_MAX_MIN / ZONE3_MAX_MIN | 30 / 45 / 60 | Drive-time zones |
| FEE_ZONE2 / FEE_ZONE3 | 50 / 75 | Travel fees |
| SITE_WINDOWS | 10:00,11:30,13:00 | In-person start times |
| SITE_VISIT_MIN / SITE_WRAP_MIN | 30 / 15 | Visit length on the invite / private wrap-up after |
| TRAVEL_PAD_MIN / TRAVEL_DEFAULT_MIN | 10 / 30 | Parking buffer / drive guess if Maps fails |
| SITE_MAX_PER_DAY | 3 | In-person cap |
| SITE_NOTICE_HOURS / CALL_FIRST_HOURS / REMOTE_NOTICE_HOURS | 48 / 60 / 4 | Minimum notice |
| HORIZON_DAYS | 14 | How far ahead customers can book |
| HOLD_BUSINESS_HOURS / LOCK_HOURS_BEFORE | 6 / 30 | Request hold length |
| EMAIL_CONFIRM_MINUTES | 30 | First-timer email confirmation window |
| FREE_PERIOD_DAYS | 183 | One free assessment per period |
| SELF_SERVE_HOURS | 24 | Customers can reschedule/cancel online until this many hours before |
| CANCEL_POLICY | (sentence) | Shown in confirmation emails |
| REVIEW_URL | Google search link | "Leave a review" button in recap emails |
| BUSINESS_PHONE / BUSINESS_SMS | (267) 279-9298 | Shown in emails and pages |
| FEATURE_* | see code | Turn features on/off (`on`/`off`) |
| TURNSTILE_SECRET | — | Cloudflare bot check (pair with `turnstileSiteKey` in `config.js`) |
| HUBSPOT_TOKEN + FEATURE_HUBSPOT=on | — | Push contacts to HubSpot |

## 6. Changing code safely

1. Edit in this repo (`apps-script/`), run `node gen/harness.js`-style checks if you have them, commit to a branch, open a PR.
2. Copy the changed files into the Apps Script editor (or let the GitHub Action do it once it's set up) → Save.
3. **Deploy → Manage deployments**. For **each** of the two deployments: select it → ✏️ Edit → Version: **New version** → Deploy. The URLs don't change.
   - Check the selected deployment's ID before deploying: public starts `AKfycbxSz…`, admin `AKfycbwC95…`. The list labels in Google's UI sometimes show "Untitled"; the ID is what matters.
   - Never click **Archive** on the public deployment; that takes the booking page offline.
4. Website changes (`book/`, `config.js`) go live when the PR is merged to `main` (GitHub Pages, ~1 min).

**Roll back:** Manage deployments → select the deployment → Edit → pick the previous **Version** → Deploy. Takes effect immediately.

## 7. When something goes wrong

| Symptom | Check |
|---|---|
| "⚠ Booking check failed" email (6 AM) | It lists what failed. Open `PUBLIC_URL?action=ping`. If that fails, the public deployment is broken or archived. |
| "⚠ Booking system error" email | Apps Script → **Executions** for the full log. At most one email per hour per error. |
| Page says "booking unavailable" / spins | `config.js` `bookingApi` must equal `PUBLIC_URL`. Ping it. |
| No times showing | Calendar too full, notice rules, or all-day `GRTC OFF`. Try `PUBLIC_URL?action=slots&type=video`. |
| Customer says they never got the email | Check spam; search Gmail **Sent** for their address. |
| A time looks like "1899" | A Sheet column formatted as a date. Fixed in code; if it reappears, set that column to Format → Number → Plain text. |
| Need to wipe test bookings | Dashboard → *Clear test bookings* removes anything booked with `you+test…@goldenratiotechnicalcollective.com`. |

## 8. Testing with your own email

Use plus-addresses: `david+test1@goldenratiotechnicalcollective.com`, `david+test2@…`. They arrive in your inbox, count as separate customers, and *Clear test bookings* removes them all (calendar + log) in one click.

## 9. Decisions log

| Date | Decision |
|---|---|
| 2026-12-05 | Apps Script + Sheet + Calendar instead of a paid scheduler: no monthly cost, all data in GRTC's Google account. |
| 2026-12-05 | Customers see one appointment time; travel, wrap-up and leave-by are private calendar blocks. |
| 2026-12-05 | 30-min visit + 15-min private wrap-up; phone calls bookable during the drive back, video not. |
| 2026-12-05 | Traffic re-check 2 h and 1 h before; leave-by rounded down to 5 min; alert if 5+ min earlier. |
| 2026-12-05 | Owner override (Book anything) instead of loosening rules for edge cases. |
| 2026-12-05 | Customer self-service up to 24 h before; inside 24 h → call/text. |

## 10. Automatic deploys (GitHub → Apps Script)

`.github/workflows/deploy-apps-script.yml` pushes `apps-script/` to the script and moves **both** deployments to the new version whenever `main` changes there, then pings the public link. It stays off until you finish this one-time setup:

1. On a computer with Node.js: run `npx @google/clasp@3 login` and approve as david@goldenratiotechnicalcollective.com. This creates `.clasprc.json` in your home folder.
2. GitHub → grtc.io → Settings → Secrets and variables → Actions → **New repository secret**:
   - `CLASPRC_JSON` = the full contents of `.clasprc.json` (a sign-in token: never commit it or paste it anywhere else)
   - `PUBLIC_DEPLOYMENT_ID` = the ID in `PUBLIC_URL` (between `/s/` and `/exec`)
   - `ADMIN_DEPLOYMENT_ID` = the ID in `ADMIN_URL`
3. Same page → **Variables** tab → New variable `CLASP_READY` = `true`.
4. Actions tab → *Deploy booking backend* → **Run workflow** once to test.

To revoke later: myaccount.google.com → Security → Third-party connections → clasp → Remove access.

## 11. Priority and emergency pricing (quote on the call, confirm in writing)

- **Priority** (in person, sooner than 48 hours, regular hours, no-fee area only): flat +$75. Paid work on top is $125/hr.
- **Emergency** (after hours or holidays): $250/hr on site, 1-hour minimum, plus the travel fee for their area ($0, $50 or $75). Phone only, never booked online.
- **After-hours return travel:** if the visit ends after close of business (weekdays 7 PM, Saturday 5 PM, Sunday 4 PM), the trip home is charged at the same rate as the trip out. In the no-fee area both are $0.
- Priority and emergency never stack: inside business hours is Priority, outside is Emergency.

**Written confirmation template (text or email, before you leave):**

> Tonight's emergency visit: $[TOTAL]. That's $250 for the first hour on site, $[TRAVEL] travel to your site and $[TRAVEL] travel home after hours. Any extra time on site is $250 an hour. Reply YES to confirm and I'll head out.

Example: called at 6 PM, an hour away, working 7 to 8 PM: $250 + $75 + $75 = **$400**.
