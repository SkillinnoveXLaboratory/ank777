# MatkaInfoDemo — simulated-points platform

This workspace contains a mobile Expo client, an administrator dashboard, and a
Node.js/MongoDB API. It is **simulated-points only**: no payments, deposits,
withdrawals, or real-money value are implemented.

## Components

- `MatkaInfoDemo/` — Expo mobile client.
- `admin_panel/` — Vite administrator console.
- `Server/` — Express + MongoDB API.

## Local start

1. Copy `.env.example` to `.env`, set a MongoDB Atlas URI, a long `JWT_SECRET`,
   and unique admin credentials. Do not commit `.env`.
2. In `Server`, run `npm install` then `npm run dev`.
3. In `admin_panel`, run `npm install` then `npm run dev`.
4. For a physical phone, copy `MatkaInfoDemo/.env.example` to `.env` and set
   `EXPO_PUBLIC_API_URL` to your computer's LAN IP, then run `npm start`.

MongoDB Atlas must allow-list the server's public IP under Network Access.
