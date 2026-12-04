# SONLASH Studio

Telegram Mini App for a private lash artist.

## Stack
- Frontend: React + TypeScript + Vite
- Backend: Cloudflare Workers + TypeScript
- Bot: grammY (webhook)
- Database: Cloudflare D1
- Media: Cloudflare R2

## Status
Starter scaffold. The live booking flow, admin panel, reminders, reviews and statistics are not implemented yet.

## Local setup
1. Install Node.js 20+ and npm.
2. Run `npm install`.
3. Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and fill local values.
4. Configure D1 and R2 in `apps/worker/wrangler.toml`.
5. Run `npm run dev`.

Never commit bot tokens, `.dev.vars`, `.env`, or Telegram initData.

See `docs/DEPLOYMENT.md` before deploying.
