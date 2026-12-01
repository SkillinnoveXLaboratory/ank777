# Ank777 — Results & Information App

Information-only app: market timings, published results, Jodi/Panna charts, number
statistics, notifications and support. No wallet, points, betting or payments.
See `SKILL.md` for the full feature list and rules.

| Part | Stack | Folder |
|---|---|---|
| Mobile app | Expo SDK 58 / React Native, Expo Router | `MatkaInfoDemo/` |
| Admin panel | React 19 + Vite | `admin_panel/` |
| API | Node.js, Express, MongoDB | `Server/` |

## Run locally

1. **Server** — copy `.env.example` to `.env` (in this folder) and fill it in. MongoDB Atlas must
   allow your IP under Network Access.
   ```
   cd Server
   npm install
   npm run seed                  # first time: markets + app settings
   npm run seed -- --history 90  # optional: sample history for demos/staging only
   npm run dev                   # http://localhost:4000
   npm test                      # API tests (in-memory MongoDB, no Atlas needed)
   ```
2. **Admin panel** — `cd admin_panel`, copy `.env.example` to `.env`, then `npm install && npm run dev`
   (http://localhost:5174). Add that URL to `CORS_ORIGINS`.
3. **Mobile app** — `cd MatkaInfoDemo`, copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`
   (Android emulator: `http://10.0.2.2:4000/api`; phone: your computer's LAN IP), then `npm start`.

## Deploy

- **API (Render etc.)**: root `Server`, build `npm install`, start `npm start`, set the `.env` keys
  as environment variables. Run `npm run seed` once against the production database.
- **Admin**: `npm run build` with `VITE_API_URL=https://your-api/api`, host `admin_panel/dist`.
- **App**: `npx eas-cli@latest build` (push notifications need an EAS project ID).

## Upgrading an existing v1 database

v2 no longer uses the old `entries` and `ledgers` collections or the `points` / `rules` fields.
They are ignored; after taking a backup you can drop them, e.g. in `mongosh`:
`db.entries.drop(); db.ledgers.drop(); db.users.updateMany({}, {$unset:{points:""}}); db.markets.updateMany({}, {$unset:{rules:""}})`.
Then run `npm run seed` to create the app settings.
