import type { Env } from './env';
import { createBot } from './telegram';
import { validateTelegramInitData } from './telegram-auth';
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/health' && request.method === 'GET') return json({ ok: true, service: 'SONLASH Studio API', environment: env.APP_ENV });
    if (url.pathname === '/api/auth/telegram' && request.method === 'POST') {
      const body = await request.json().catch(() => null) as { initData?: string } | null;
      if (!body?.initData) return json({ error: 'initData is required' }, 400);
      const user = await validateTelegramInitData(body.initData, env.TELEGRAM_BOT_TOKEN);
      if (!user) return json({ error: 'Invalid or expired Telegram initData' }, 401);
      const role = String(user.id) === env.MASTER_TELEGRAM_ID ? 'master' : 'client';
      await env.DB.prepare(`INSERT INTO users (telegram_id, username, first_name, last_name, role) VALUES (?, ?, ?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username, first_name=excluded.first_name, last_name=excluded.last_name, updated_at=unixepoch()`).bind(user.id, user.username ?? null, user.first_name ?? null, user.last_name ?? null, role).run();
      return json({ ok: true, user: { ...user, role } });
    }
    if (url.pathname === '/telegram/webhook' && request.method === 'POST') {
      const secret = request.headers.get('x-telegram-bot-api-secret-token');
      if (!secret || secret !== env.TELEGRAM_WEBHOOK_SECRET) return json({ error: 'Unauthorized' }, 401);
      const bot = createBot(env);
      type TelegramUpdate = Parameters<typeof bot.handleUpdate>[0];
      const update = await request.json() as TelegramUpdate;
      await bot.handleUpdate(update);
      return json({ ok: true });
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
    return env.ASSETS.fetch(request);
  },
  async scheduled(_event: ScheduledEvent, _env: Env, _ctx: ExecutionContext) {
    // Reminder dispatcher will be implemented with idempotent notification jobs.
  },
};