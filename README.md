# Ank777 — Results & Information App

Market timings, published results, Jodi/Panna charts, number statistics, notifications,
support and optional games with free simulated points. Demo points have no cash value.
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
   (http://localhost:5173). Add that URL to `CORS_ORIGINS`.
3. **Mobile app** — `cd MatkaInfoDemo`, copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`
   (Android emulator: `http://10.0.2.2:4000/api`; phone: your computer's LAN IP), then `npm start`.

## Deploy

- **API (Render etc.)**: root `Server`, build `npm install`, start `npm start`, set the `.env` keys
  as environment variables. Run `npm run seed` once against the production database.
- **Admin**: `npm run build` with `VITE_API_URL=https://your-api/api`, host `admin_panel/dist`.
- **App**: `npx eas-cli@latest build` (push notifications need an EAS project ID).

## Upgrading an existing database

The practice feature uses new collections and starts wallets at zero. Previous game
balances are left untouched. MongoDB must run as a replica set (MongoDB Atlas works).
In the admin console, grant free points in **Users** and enable **Practice games** on
the markets you want. See `SKILL.md` for result publication and refunds.
