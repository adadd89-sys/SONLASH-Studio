# SONLASH Studio

Telegram Mini App for a private lash artist.

## Stack

- Frontend: React + TypeScript + Vite
- Backend: Cloudflare Workers + TypeScript
- Bot: grammY (webhook)
- Database: Cloudflare D1
- Media: deferred; later planned through Telegram file references (no R2 billing required for the current stage)

## Current status

The branded client and master interfaces are implemented. The Worker provides Telegram `initData` authentication, live service and availability APIs, booking creation with overlap and working-hours validation, appointment confirmation/cancellation/rescheduling/completion, master schedule and service management, review submission/moderation, and queued Telegram reminders. The master dashboard, weekly calendar, client list and settings are connected to D1-backed APIs.

Production activation still requires applying the D1 schema, configuring Telegram Worker secrets, setting the bot webhook and deploying the Worker. Portfolio management and media uploads remain future work. Photo uploads are intentionally postponed; R2 is not required.

## Local setup

1. Install Node.js 20+ and npm.
2. Run `npm install`.
3. Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and fill local values.
4. Run `npm run db:migrate:local`.
5. Run `npm run dev` and `npm run dev:worker`.

Never commit bot tokens, `.dev.vars`, `.env`, or Telegram initData.

See `docs/DEPLOYMENT.md` before deploying.
