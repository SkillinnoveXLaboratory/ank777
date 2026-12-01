# Ank777 — implementation contract (v2)

## Product boundary

Ank777 is an **information-only results app**: market timings, published results,
historical Jodi/Panna charts, number statistics, notifications and support.

It must never contain a wallet, points, balances, bids, games, entries, payouts,
deposits, withdrawals, UPI/payment links, or per-number "how much is on each number"
analytics. Statistics describe published results only and never predict outcomes.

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
rounded logo badge. Home matches the reference: hamburger + app name + bell with
unread badge, scrolling red announcement, two Starline/Jackpot pill buttons,
WhatsApp/phone row, market cards (name, `***-**-***` result, open/close time,
status pill, orange play button → chart).

**Navigation:** side drawer (`components/Drawer.js`) + 5-tab bottom bar
(`components/BottomBar.js`): Charts · Stats · Home (raised centre) · Alerts · Support.

| Route | Screen |
|---|---|
| `/` | Splash → `/home` or `/login` |
| `/login` | Mobile + password, Forgot password, Login with OTP, Register, Contact support |
| `/register` → `/otp` | Name, mobile, password → OTP → account created |
| `/forgot` → `/otp` → `/reset` | Password reset via OTP |
| `/help` | Public contacts + FAQ (before login) |
| `/home` | Markets with live status/result, auto-refresh 60 s, pull to refresh, banners |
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

1. `cd Server && npm test` — 17 unit + API tests on an in-memory MongoDB (auth/OTP, publishing,
   scheduling, corrections, charts, stats, import, slots, settings, tickets, user disable, markets).
2. `cd admin_panel && npm run build`.
3. `cd MatkaInfoDemo && npx expo lint && npx expo export --platform android` (and `--platform web`).
4. Click through: register with OTP → home → market → charts → stats → alerts → support;
   in admin publish open/close and confirm the app updates; edit settings and confirm the app updates.
5. Confirm no wallet/points/bid/payment code or wording exists and no secrets are committed.
