# SONLASH Studio

Telegram Mini App for a private lash artist.

## Stack

- Frontend: React + TypeScript + Vite
- Backend: Cloudflare Workers + TypeScript
- Bot: grammY (webhook)
- Database: Cloudflare D1
- Media: deferred; later planned through Telegram file references (no R2 billing required for the current stage)

## Current status

The branded client and master interfaces are implemented. The Worker provides Telegram `initData` authentication, service listing, appointment listing and appointment creation with overlap and working-hours validation. The booking screen is connected to these endpoints.

The remaining production work includes deployment and D1 migration, live availability slots, appointment cancellation/rescheduling, reminders, review moderation, portfolio management and master-side data screens. Photo uploads are intentionally postponed.

## Local setup

1. Install Node.js 20+ and npm.
2. Run `npm install`.
3. Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and fill local values.
4. Run `npm run db:migrate:local`.
5. Run `npm run dev` and `npm run dev:worker`.

Never commit bot tokens, `.dev.vars`, `.env`, or Telegram initData.

See `docs/DEPLOYMENT.md` before deploying.
