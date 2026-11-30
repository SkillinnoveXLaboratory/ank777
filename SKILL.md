# MatkaInfoDemo implementation contract

## Product boundary

This project is a **simulated-points demonstration**. It must never accept, hold,
transfer, withdraw, deposit, price, or exchange real money. Points have no cash
value and may only be granted or adjusted by the administrator for demonstration.

## Workspace layout

- `MatkaInfoDemo/` — Expo mobile client.
- `admin_panel/` — browser-based administrator console.
- `Server/` — Node.js/Express/MongoDB API.
- `.env` — deployment-only configuration; never commit this file.

## User features

- Phone-number registration/login with a hashed password and JWT session.
- Read active markets, their open/close times, declared results, and result history.
- View a simulated-points balance and immutable point ledger.
- Submit a practice entry before a market closes. Entry types: Open Ank, Close Ank,
  Jodi, Open Patti, Close Patti. Every entry has an explicit simulated-point cost.
- View submitted entries and whether they are pending, lost, or won.
- No client may set a balance, result, win status, or market availability.

## Admin workflow

1. Sign in at the admin panel with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`.
2. Create or edit a market with name, open time, close time, status, and point rules.
3. Review active-entry analytics by market/type/value. Analytics are aggregate only;
   no result controls use individual user entry data.
4. Review users, their balance, and the immutable ledger. Any point adjustment must
   include an admin note and creates a ledger entry.
5. Publish an `openPanna-jodi-closePanna` result after the cycle. The API validates
   it, locks the cycle, evaluates entries once, credits simulated wins once, and
   writes all result/ledger records atomically.
6. A published result cannot be silently changed. Corrections require an audited
   server-side process in a future version.

## Server invariants

- Validate all input server-side and use MongoDB transactions for balance-changing
  operations.
- Deduct entry points and write its ledger record in the same transaction.
- Result publication is idempotent per market/date and may not overwrite a result.
- Block entries outside the configured market window, inactive markets, invalid
  values, and insufficient balances.
- Use bcrypt password hashes, signed JWTs, protected admin routes, CORS allow-list,
  rate limiting, and environment-only secrets.

## Verification required before handoff

- Parse/lint server and browser client source.
- Run API smoke tests for register/login, market creation, points adjustment, entry
  validation, result publishing, duplicate publish rejection, and analytics.
- Run Expo lint and a non-interactive Expo export/bundle check where supported.
- Confirm no real-money language, payment endpoints, or secret values are committed.
