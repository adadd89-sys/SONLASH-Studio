# Cloudflare deployment checklist

## Current architecture

- Cloudflare Worker serves the API and the built React Mini App.
- Cloudflare D1 stores users, services, appointments, reviews and settings.
- Photo uploads are intentionally postponed. R2 is not required for the current release; the later media plan is to store Telegram file references through a private Telegram channel.

## One-time setup

1. Create a D1 database named `sonlash-db`.
2. Confirm its database ID is configured in `apps/worker/wrangler.toml`.
3. Configure Worker secrets (never commit these values):
   - `TELEGRAM_BOT_TOKEN`
   - `MASTER_TELEGRAM_IDS` (comma-separated numeric Telegram IDs for both administrators; keep `MASTER_TELEGRAM_ID` as an optional first-admin compatibility setting)
   - `WEBAPP_URL`
   - `TELEGRAM_WEBHOOK_SECRET`
4. Apply the database schema with `npm run db:migrate:remote`.
5. Build and deploy with `npm run build` and `npm run deploy -w @sonlash/worker`.
6. Set the Telegram bot webhook to the deployed Worker URL plus `/telegram/webhook`, with the same `secret_token` as `TELEGRAM_WEBHOOK_SECRET`.
7. Configure the bot's Mini App URL to the deployed Worker URL.

## Before first production launch

- The D1 schema must be applied to the remote `sonlash-db` database before the API can serve bookings.
- Configure the four Worker secrets listed above. `MASTER_TELEGRAM_IDS` must contain the numeric Telegram IDs of both administrators, separated by commas. The legacy `MASTER_TELEGRAM_ID` is still accepted.
- The Worker cron is already configured for every five minutes; it is used for appointment reminders.
- No Cloudflare R2 bucket or payment card is needed for the current release.

## Local development

1. Install Node.js 20+ and npm.
2. Run `npm install`.
3. Copy `apps/worker/.dev.vars.example` to `apps/worker/.dev.vars` and fill local values.
4. Run `npm run db:migrate:local`.
5. Run `npm run dev` for the frontend and `npm run dev:worker` for the Worker.

## Current implementation notes

- Telegram `initData` is validated on the server before private appointment data is returned or a booking is created.
- The API enforces the configured working hours and date exceptions when creating an appointment.
- The booking UI uses live services and server-generated availability slots.
- Clients can list, cancel and reschedule their own pending/confirmed appointments.
- The master can confirm, cancel and complete appointments; the master calendar and client list use database records.
- The master can edit all seven days of working hours and edit service names, descriptions, prices, durations and active state.
- Confirmed appointments receive an idempotent Telegram reminder scheduled for 24 hours before the visit (or as soon as possible when confirmed less than 24 hours ahead). The Worker cron checks the notification queue every five minutes.
- Clients can submit one review after a completed appointment; the master can publish or reject pending reviews.
- Portfolio management and media uploads are not yet active.
- Photo upload/storage is not active yet; do not create an R2 bucket or add billing for this stage.

Never place bot tokens or Telegram secrets in frontend variables (`VITE_*`).
