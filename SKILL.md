# Ank777 — implementation contract (v3)

## Dashboard and games refresh

- [x] Dashboard with a compact market list and a direct Play action.
- [x] Separate game picker and entry view, manual numbers and whole-point amounts starting at 10, plus existing number presets.
- [x] Market-specific Jodi and Panel charts, kept accessible from Home and the menu.
- [x] Sidebar Game Rates, editable in Admin → Games. Rates apply to new entries.
- [x] My Bids tabs with pending, passed, failed and refunded results, plus private win notifications.
- [x] Live Guessing filters for market, date, game and session with ranked selections, totals and player details. Incumbent result publishing settles matching entries.
- [x] Keep the wallet and add a Google Pay, PhonePe and Paytm chooser for Android. Other UPI apps use the Android resolver.
- [x] Compile the Android UPI launcher with Gradle (`:ank-upi:compileDebugKotlin`).
- [ ] Verify each app opens and returns on a physical Android device with the new APK.
- [x] Verify with 28 isolated server tests, 3 UPI response tests, app lint, Android and web bundle exports, and an admin production build.
- [x] Verify in a browser with fixture data. Home launches Games, entries below 10 cannot be placed, a 25-point Single Ank entry shows a 2,400-point potential win, and rates, bid history, charts and wallet all open. Admin displays ranked numbers and player details, opens the selected market’s result page, and saves a changed game rate.

Bank withdrawals and external redemption are outside the demo wallet's scope. The screenshots inform navigation and visual hierarchy. Ank777 keeps its own design.

Android package IDs verified against the official store listings. [Google Pay](https://play.google.com/store/apps/details?id=com.google.android.apps.nbu.paisa.user) · [PhonePe](https://play.google.com/store/apps/details?id=com.phonepe.app) · [Paytm](https://play.google.com/store/apps/details?id=net.one97.paytm)

The Android-specific launcher lives in `MatkaInfoDemo/modules/ank-upi`. Named app choices require a rebuilt Android client. The checkout amount and receiving account still come from the server.

## Product boundary

Ank777 publishes results and runs optional practice games. Points are non-transferable
and cannot be withdrawn. The default mode grants free demo points. Public statistics
describe published results only.

The optional Android UPI checkout is disabled by default. Enable
`UPI_MANUAL_TOP_UPS=true` only for a receiving account and use case approved for
this activity. Checkout quotes one point per rupee and disables self-service free
credits while active. The app sends the activity result and any reference it receives.
In Admin > Bank > UPI top-ups, match the actual incoming deposit, enter the received
amount and bank statement reference, and approve. The server records the reviewer
and credits the wallet in one transaction. A reported success appears as pending
points while the order is being reviewed. If the bank deposit is missing, mark it
as No deposit found. Reopen the order if a matching deposit arrives later.
Pending orders remain reviewable after checkout is switched off.

## Bulk games and Odd Even

The market dashboard pairs regular games with their bulk modes. Bulk boards show
the session and points per pick above the number grid, with a running pick count,
total points and Submit at the bottom.

| Bulk game | Valid picks | Settlement |
| --- | --- | --- |
| Single Ank Bulk | 2–10 distinct digits from 0 through 9 | Matches the chosen session’s Ank |
| Jodi Bulk | 2–100 distinct pairs from 00 through 99 | Matches the full result after Close. Entries stop at Open |
| Single Panna Bulk | 2–120 distinct Pannas with three different digits | Exact Panna in the chosen session |
| Double Panna Bulk | 2–90 distinct Pannas with exactly one repeated digit | Exact Panna in the chosen session |
| Triple Panna Bulk | 2–10 distinct Pannas with three equal digits, including 000 | Exact Panna in the chosen session |

Pannas follow the established order with zero last. Players can select several
presets, filter by typing or paste a list. Each selected number uses the entered
demo points and the base game’s saved award rate. The server debits the total in
one transaction, credits only the matching pick and refunds the entire entry if
its round is voided. My Bids shows the picked numbers and Live Guessing reports
points for each number.

Odd Even uses the selected session’s Ank. Zero counts as even. Its default
award is 19 demo points per 10 entered and Admin → Games can change the rate.
SP Motor and DP Motor continue generating Pannas from the selected digit pool.

Sources for [bulk and session rules](https://samarthgamesofficial.com/game-rules),
[Panna and Motor rules](https://sattamatkachart.live/matka-bet-types), and
[Odd Even settlement](https://samarthgamesofficial.com/game-rates).

- [x] Verify bulk input, cutoff rules, one-time debits, matching-pick credits,
  Odd Even settlement, reporting and round refunds in the isolated server suite.
- [x] Verify the two-column game dashboard, all five bulk submissions, session
  changes, running totals, My Bids and Odd Even in a mobile-width browser.
- [x] Run app lint, TypeScript parsing, Android and web bundle exports, and the
  admin production build.

## Simulated points and admin workflow

1. New wallets start at zero. In Practice Wallet, players can add free demo points
   using a preset (300, 500, 1,000 or 10,000) or a custom whole-point amount. The
   wallet records each addition in transaction history. Admins can still adjust
   points with a reason in Users. The app also shows each player's play history.
2. In Markets, enable Practice for the selected market. An earlier close time means
   next day. Each round uses the market's start date and configured service timezone.
   Open, Jodi and Sangam entries stop at Open. Close entries stop at Close. Running days apply
   to the market date. The first entry locks the round's schedule.
   Play availability is shown separately from result timing. Before the Open cutoff, both
   sessions accept entries. After the Close cutoff, the next scheduled round starts at
   local midnight or at the prior round's overnight Close cutoff when that runs later.
3. Tap Play on a market card and select Single Ank (one digit), Jodi (two digits), or
   Single/Double/Triple Panna (three ordered digits with respectively three, two, or
   one distinct digit). Ank and Panna have Open and Close sessions. Enter 10 to 10,000
   whole points per number. Default win rates per 10 points are 960/900/1,500/3,000/9,000
   respectively. Half Sangam combines Open Ank with Close Panna or Open Panna with
   Close Ank for 10,000 points per 10. Full Sangam matches both Pannas for 100,000
   points per 10. Admin can edit rates under Games. Each entry saves its calculated
   award when placed. Fractions from scaling are rounded down to whole points.
   SP Motor builds all Single Pannas from a pool of 3–10 distinct digits. DP Motor
   builds all Double Pannas from a pool of 2–10 distinct digits. Each generated
   Panna uses the entered amount. One match credits the corresponding Single or Double Panna
   award. The app previews all coverage and cost before confirmation.
   In Games, select a game and add, edit, or delete number presets. Both Half Sangam
   formats have their own lists. Numeric games suggest matching presets as players
   type and accept valid custom numbers. Removing a preset hides it from the selector.
   Each market round accepts up to 200 entries so the entire round can be voided
   and refunded in one transaction.
   Starline and Jackpot retain their result displays.
4. Publish Open Panna then Close Panna using Results. Ank is the digit sum modulo
   10 and Jodi is the two anks in order. Practice-enabled markets enforce their cutoff
   before a result becomes public. Scheduled results settle once visible. A transaction
   applies the status, credits, and ledger together. The server retries unsettled entries.
5. Use the admin-only Live Guessing report before or after publishing to see all entries
   and their point totals by game, session, and selection. The report shows unique
   players and entry counts separately. The play screen tells participants that
   administrators can see selections before publication. If a played result
   needs correction, void its entire round with a reason first. The server reverses
   credits, refunds costs, and records an audit trail atomically. A reversal may leave
   a negative balance if credited points were spent. No new entries can use that balance.
6. Verify on an isolated replica set with duplicate and concurrent requests, low
   balance, cutoff boundaries, midnight rollover, scheduled results and voids. Verify
   login, grants, play, results and the white-to-custom startup on a rebuilt APK.
   The installed Android app icon uses `MatkaInfoDemo/assets/app_launch_logo.png`.
   The native launch screen shows the existing Ank777 splash logo on white. The app then renders
   its custom Splash component. The signed APK workflow checks the generated and
   packaged branding resources. Expo Go may display its own icon during launch.

## Workspace layout

| Folder | What it is |
|---|---|
| `MatkaInfoDemo/` | Expo (SDK 58) React Native app — Expo Router, file routes in `src/app/` |
| `admin_panel/` | React 19 + Vite admin console |
| `Server/` | Node.js + Express + MongoDB (Mongoose) API |
| `.env` | Server secrets for local dev — never commit (see `.env.example`) |

No content is hard-coded in the app: app name, announcement, contacts, FAQ, banners,
Starline/Jackpot names + times, about and disclaimer all come from `GET /api/config`
and are edited in Admin → App Settings. Markets and results come from the database.

## Mobile app (MatkaInfoDemo)

**Look:** amber-gold gradient theme (`src/lib/theme.js`), Poppins font, white cards,
rounded logo badge. Home has a compact market list with market name, result, open/close times, and
separate Play and Charts actions. Announcements, support contacts, and special markets
appear when enabled.

**Navigation:** side drawer (`components/Drawer.js`) + 5-tab bottom bar
(`components/BottomBar.js`): Home, My Bids, Charts, Wallet, and Support.

| Route | Screen |
|---|---|
| `/` | Splash → `/home` or `/login` |
| `/login` | Mobile + password, Forgot password, Login with OTP, Register, Contact support |
| `/register` → `/otp` | Name, mobile, password → OTP → account created |
| `/forgot` → `/otp` → `/reset` | Password reset via OTP |
| `/help` | Public contacts + FAQ (before login) |
| `/home` | Markets with live status/result, auto-refresh 60 s, pull to refresh, banners |
| `/play/[id]` | Game picker, Open/Close selection, manual numbers and points, presets |
| `/bids` | Player entries with Pending, Passed, Failed and Refunded tabs |
| `/game-rates` | Current points awards by game for an entry of 10 points |
| `/market/[id]` | Today's result tiles, Jodi/Panna/Stats shortcuts, last 10 results |
| `/charts?m=&t=jodi\|panna` | Weekly chart (8 wk–1 yr), market picker, Jodi search, red-jodi highlight |
| `/stats?m=` | Hot/cold digit, top jodi, digit frequency (all/open/close), top 5 jodi/panna, days since last seen |
| `/notifications` | Feed with filters, unread state, mark all read, tap → market |
| `/support`, `/tickets` | Contacts, FAQ, send request, see admin replies |
| `/slots/starline`, `/slots/jackpot` | Hourly results |
| `/profile`, `/settings`, `/password`, `/about` | Edit profile, notification prefs + push, change password, about/disclaimer |

Session token is stored with `expo-secure-store` (localStorage on web). A 401 signs the
user out. Push uses Expo push tokens (`src/lib/push.js`); it needs an EAS build with a
`projectId` — Expo Go on Android cannot receive remote push.

## Admin panel

Login with `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Pages:

- **Dashboard** — users, active markets, declared/pending results today, open tickets, today's board, activity.
- **Results** — per date: publish open panna, then close panna (ank and jodi auto-computed),
  optional schedule time, edit (sends "result corrected" notice), remove, history + bulk import
  (`YYYY-MM-DD,123-45-678` per line, past dates only, never overwrites).
- **Markets** — add/edit name, times, running days (other days = holiday), order, visibility; delete only without history.
- **Starline & Jackpot** — hourly results (panna / jodi), scheduling.
- **Notifications** — send announcement / market update to all users; history.
- **Users** — search, enable/disable (disabling logs the user out), details + tickets.
- **Support** — reply / close / reopen requests.
- **App Settings** — everything the app displays (see above).
- **Activity Log** — every admin action.

## Server rules

- All times are evaluated in `APP_TIMEZONE` (default `Asia/Kolkata`).
- Panna = 3 digits ascending, 0 counts as 10 (`128`, `190`, `550`); ank = digit sum mod 10; jodi = open ank + close ank.
- Close can only be published after open. Scheduled halves stay hidden until their time;
  a 30 s scheduler sends "result declared" notifications exactly once (atomic claim).
- Past-date publishing/import never sends notifications.
- OTP: 6 digits, 5 min expiry, 30 s resend cooldown, 5 attempts, stored as HMAC.
  Sent via MSG91 when `MSG91_AUTH_KEY` + `MSG91_TEMPLATE_ID` are set; otherwise only
  when `OTP_DEV_MODE=true` (code returned to the app for testing). Never enable dev mode in production.
- Register and reset require a short-lived OTP token. Password reset/change and account
  disable bump `tokenVersion`, which revokes old sessions.
- bcrypt (12 rounds), JWT (user 30 d, admin 8 h), constant-time admin credential check,
  CORS allow-list, global + auth rate limits, validation on every input, errors never leak internals.

## API summary

Public: `GET /api/config`, `/api/markets`, `/api/markets/:id`, `/api/markets/:id/chart?weeks=`,
`/api/markets/:id/stats?days=`, `/api/slots/:kind`.
Auth: `POST /api/auth/otp/send|otp/verify|register|login|reset|admin/login`.
User (Bearer): `GET|PATCH /api/me`, `POST /api/me/password`, `PATCH /api/me/prefs`,
`POST|DELETE /api/me/push-token`, `GET /api/me/notifications`, `POST /api/me/notifications/read`,
`GET|POST /api/me/tickets`.
Admin (Bearer): `/api/admin/dashboard|markets|results|results/history|results/import|slots|notifications|settings|users|tickets|activity`.

## Environment

See `.env.example` (server), `admin_panel/.env.example` (`VITE_API_URL`),
`MatkaInfoDemo/.env.example` (`EXPO_PUBLIC_API_URL`). `CORS_ORIGINS` must list the admin
panel's URL (and the Expo web URL if used).

## Verification before handoff

1. `cd Server && npm test` — unit and API tests on an isolated in-memory MongoDB replica set.
2. `cd admin_panel && npm run build`.
3. `cd MatkaInfoDemo && npx expo lint && npx expo export --platform android` (and `--platform web`).
4. Click through: register with OTP → home → market → charts → stats → alerts → support;
   in admin publish open/close and confirm the app updates; edit settings and confirm the app updates.
5. Confirm points remain non-cash and no secrets are committed.
