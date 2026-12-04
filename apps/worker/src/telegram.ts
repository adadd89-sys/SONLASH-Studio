import { Bot, InlineKeyboard } from 'grammy';
import type { Env } from './env';

export function createBot(env: Env) {
  const bot = new Bot(env.TELEGRAM_BOT_TOKEN);
  bot.command('start', async (ctx) => {
    const keyboard = new InlineKeyboard().webApp('Открыть SONLASH Studio', env.WEBAPP_URL);
    await ctx.reply('Добро пожаловать в SONLASH Studio 💗\\n\\nЗдесь можно посмотреть услуги и записаться к мастеру.', { reply_markup: keyboard });
  });
  bot.command('id', async (ctx) => {
    const sender = ctx.from;
    if (!sender) return;
    await ctx.reply(`Ваш Telegram ID: ${sender.id}`);
  });
  bot.command('help', async (ctx) => { await ctx.reply('Для записи нажмите кнопку «Открыть SONLASH Studio».'); });
  return bot;
}