export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  ASSETS: Fetcher;
  TELEGRAM_BOT_TOKEN: string;
  MASTER_TELEGRAM_ID: string;
  WEBAPP_URL: string;
  TELEGRAM_WEBHOOK_SECRET: string;
  MASTER_TIMEZONE: string;
  APP_ENV: string;
}
