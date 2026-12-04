# Cloudflare deployment checklist

1. Create a D1 database named `sonlash-db`.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` in `apps/worker/wrangler.toml`.
3. Create an R2 bucket named `sonlash-media`.
4. Set Worker secrets: `TELEGRAM_BOT_TOKEN`, `MASTER_TELEGRAM_ID`, `WEBAPP_URL`, `TELEGRAM_WEBHOOK_SECRET`.
5. Build the frontend: `npm run build -w @sonlash/web`.
6. Apply schema: `npm run db:migrate:remote`.
7. Deploy: `npm run deploy -w @sonlash/worker`.
8. Set Telegram webhook using `setWebhook` with the Worker URL and `secret_token`.

Never place bot tokens or Telegram secrets in frontend variables (`VITE_*`).
