# SONLASH Studio

Telegram Mini App for a private lash artist.

## Stack

- Frontend: React + TypeScript + Vite
- Backend: Cloudflare Workers + TypeScript
- Bot: grammY (webhook)
- Database: Cloudflare D1
- Media: compressed JPEG images in Cloudflare D1 (no R2 required)

## Current status

The branded client and master interfaces are implemented. The Worker provides Telegram `initData` authentication, live service and availability APIs, booking creation with overlap and working-hours validation, appointment confirmation/cancellation/rescheduling/completion, master schedule and service management, review submission/moderation, and queued Telegram reminders. The master dashboard, weekly calendar, client list and settings are connected to D1-backed APIs.

Production activation still requires applying the D1 schema, configuring Telegram Worker secrets, setting the bot webhook and deploying the Worker. Masters can publish, replace and remove photos in Настройки → Фотографии. Slots cover the splash screen, home banner, individual services and 12 portfolio items. Published photos and captions are public. Use only photos cleared for publication. The browser converts images up to 25 MB to JPEG (up to 1440 px, 512 KiB) and strips metadata. The first gallery read creates studio_photos on existing D1 installations. Replacement and deletion invalidate the old URL. Browser caches may retain an image for five minutes.

## Local setup

1. Install Node.js 20+ and npm.
2. Run `npm install`.
3. Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and fill local values.
4. Run `npm run db:migrate:local`.
5. Run `npm run dev` and `npm run dev:worker`.

Never commit bot tokens, `.dev.vars`, `.env`, or Telegram initData.

See `docs/DEPLOYMENT.md` before deploying.
