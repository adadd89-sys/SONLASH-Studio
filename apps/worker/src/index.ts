import { readPhotos, writePhoto } from './photos';
import type { Env } from './env';
import { createBot } from './telegram';
import { validateTelegramInitData } from './telegram-auth';

type AuthUser = { id: number; first_name?: string; last_name?: string; username?: string };
type DbUser = { id: number; telegram_id: number; role: 'client' | 'master'; first_name: string | null; username: string | null };
type Service = { id: string; name: string; description: string | null; price_minor: number; currency: string; duration_minutes: number };

type AvailabilitySlot = { time: string; startsAt: string };
function localDateTimeToUtc(date: string, time: string, timeZone: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(guess)).map(part => [part.type, part.value]));
    const represented = Date.UTC(Number(parts.year), Number(parts.month)-1, Number(parts.day), Number(parts.hour), Number(parts.minute));
    guess += target - represented;
  }
  return new Date(guess).toISOString();
}
function addCalendarDays(date: string, amount: number): string {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function isMasterTelegramId(id: number | string, env: Env): boolean {
  const allowed = [env.MASTER_TELEGRAM_ID, ...(env.MASTER_TELEGRAM_IDS || '').split(',')]
    .filter((value): value is string => typeof value === 'string')
    .map(value => value.trim())
    .filter(Boolean);
  return allowed.includes(String(id));
}

async function authenticate(request: Request, env: Env): Promise<DbUser | null> {
  const initData = request.headers.get('x-telegram-init-data');
  if (!initData) return null;
  const telegramUser = await validateTelegramInitData(initData, env.TELEGRAM_BOT_TOKEN);
  if (!telegramUser) return null;
  const role = isMasterTelegramId(telegramUser.id, env) ? 'master' : 'client';
  await env.DB.prepare(`
    INSERT INTO users (telegram_id, username, first_name, last_name, role)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(telegram_id) DO UPDATE SET
      username = excluded.username,
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      role = excluded.role,
      updated_at = unixepoch()
  `).bind(telegramUser.id, telegramUser.username ?? null, telegramUser.first_name ?? null, telegramUser.last_name ?? null, role).run();
  return env.DB.prepare('SELECT id, telegram_id, role, first_name, username FROM users WHERE telegram_id = ?')
    .bind(telegramUser.id).first<DbUser>();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return json({ ok: true, service: 'SONLASH Studio API', environment: env.APP_ENV });
    }

    if (request.method === 'GET' && (url.pathname === '/api/photos' || url.pathname.startsWith('/api/photos/'))) {
      return readPhotos(url, env.DB);
    }
    if (url.pathname === '/api/admin/photos' && ['PUT', 'DELETE'].includes(request.method)) {
      const user = await authenticate(request, env);
      if (user?.role !== 'master') return json({error:'Открой приложение в Telegram под аккаунтом мастера.'},403);
      return writePhoto(request, env.DB);
    }

    if (url.pathname === '/api/services' && request.method === 'GET') {
      const result = await env.DB.prepare(
        'SELECT id, name, description, price_minor, currency, duration_minutes FROM services WHERE is_active = 1 ORDER BY sort_order, name',
      ).all<Service>();
      return json({ services: result.results });
    }

    if (url.pathname === '/api/availability' && request.method === 'GET') {
      const serviceId = url.searchParams.get('serviceId') || '';
      const from = url.searchParams.get('from') || '';
      const days = Math.min(62, Math.max(1, Number(url.searchParams.get('days') || 42)));
      const parsedFrom = new Date(from + 'T12:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !Number.isInteger(days) ||
          !Number.isFinite(parsedFrom.getTime()) || parsedFrom.toISOString().slice(0, 10) !== from) {
        return json({ error:'from must be a valid YYYY-MM-DD date and days must be an integer' }, 400);
      }
      const service = await env.DB.prepare('SELECT id, duration_minutes FROM services WHERE id = ? AND is_active = 1')
        .bind(serviceId).first<{ id:string; duration_minutes:number }>();
      if (!service) return json({ error:'Service not found' }, 404);
      const timezone = env.MASTER_TIMEZONE || 'Europe/Moscow';
      const until = addCalendarDays(from, days);
      const rangeStart = localDateTimeToUtc(from, '00:00', timezone);
      const rangeEnd = localDateTimeToUtc(until, '00:00', timezone);
      const [hoursResult, exceptionsResult, busyResult] = await Promise.all([
        env.DB.prepare('SELECT weekday, start_time, end_time, is_working FROM working_hours').all<{weekday:number;start_time:string;end_time:string;is_working:number}>(),
        env.DB.prepare('SELECT exception_date, is_day_off, start_time, end_time FROM schedule_exceptions WHERE exception_date >= ? AND exception_date < ?')
          .bind(from, until).all<{exception_date:string;is_day_off:number;start_time:string|null;end_time:string|null}>(),
        env.DB.prepare("SELECT starts_at, ends_at FROM appointments WHERE status IN ('pending','confirmed') AND starts_at < ? AND ends_at > ?")
          .bind(rangeEnd, rangeStart).all<{starts_at:string;ends_at:string}>(),
      ]);
      const hoursByDay = new Map(hoursResult.results.map(item => [item.weekday, item]));
      const exceptionsByDate = new Map(exceptionsResult.results.map(item => [item.exception_date, item]));
      const busy = busyResult.results;
      const duration = service.duration_minutes;
      const now = Date.now() + 5 * 60_000;
      const result: {date:string;available:boolean;slots:AvailabilitySlot[]}[] = [];
      for (let offset=0; offset<days; offset++) {
        const date = addCalendarDays(from, offset);
        const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
        const exception = exceptionsByDate.get(date);
        const dayHours = exception ? (exception.is_day_off ? null : {start_time:exception.start_time,end_time:exception.end_time,is_working:1}) : hoursByDay.get(weekday);
        const slots: AvailabilitySlot[] = [];
        if (dayHours?.is_working && dayHours.start_time && dayHours.end_time) {
          const [openHour,openMinute] = dayHours.start_time.split(':').map(Number);
          const [closeHour,closeMinute] = dayHours.end_time.split(':').map(Number);
          const opening=openHour*60+openMinute, closing=closeHour*60+closeMinute;
          for(let minute=opening; minute+duration<=closing; minute+=30) {
            const time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
            const startsAt=localDateTimeToUtc(date,time,timezone);
            const startMs=new Date(startsAt).getTime(), endMs=startMs+duration*60_000;
            if(startMs<now) continue;
            const overlaps=busy.some(item=>new Date(item.starts_at).getTime()<endMs && new Date(item.ends_at).getTime()>startMs);
            if(!overlaps) slots.push({time,startsAt});
          }
        }
        result.push({date,available:slots.length>0,slots});
      }
      return json({timezone,serviceId,days:result});
    }

    if (url.pathname === '/api/auth/telegram' && request.method === 'POST') {
      const body = await request.json().catch(() => null) as { initData?: string } | null;
      if (!body?.initData) return json({ error: 'initData is required' }, 400);
      const user = await validateTelegramInitData(body.initData, env.TELEGRAM_BOT_TOKEN);
      if (!user) return json({ error: 'Invalid or expired Telegram initData' }, 401);
      const role = isMasterTelegramId(user.id, env) ? 'master' : 'client';
      await env.DB.prepare(`
        INSERT INTO users (telegram_id, username, first_name, last_name, role)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(telegram_id) DO UPDATE SET
          username = excluded.username,
          first_name = excluded.first_name,
          last_name = excluded.last_name,
          role = excluded.role,
          updated_at = unixepoch()
      `).bind(user.id, user.username ?? null, user.first_name ?? null, user.last_name ?? null, role).run();
      return json({ ok: true, user: { ...user, role } });
    }

    if (url.pathname === '/api/reviews' && request.method === 'GET') {
      const result=await env.DB.prepare(`
        SELECT r.id,r.rating,r.comment,r.created_at,u.first_name,s.name AS service_name
        FROM reviews r JOIN users u ON u.id=r.user_id
        JOIN appointments a ON a.id=r.appointment_id JOIN services s ON s.id=a.service_id
        WHERE r.status='published' ORDER BY r.created_at DESC LIMIT 100
      `).all();
      return json({reviews:result.results});
    }

    if (url.pathname === '/api/reviews' && request.method === 'POST') {
      const user=await authenticate(request,env);
      if(!user)return json({error:'Unauthorized'},401);
      if(user.role==='master')return json({error:'Master accounts cannot submit client reviews'},403);
      const body=await request.json().catch(()=>null) as {appointmentId?:string;rating?:number;comment?:string}|null;
      if(!body?.appointmentId||typeof body.rating!=='number'||!Number.isInteger(body.rating)||body.rating<1||body.rating>5||typeof body.comment!=='string'||body.comment.length>1000)
        return json({error:'appointmentId, rating (1–5) and comment are required'},400);
      const appointment=await env.DB.prepare("SELECT id FROM appointments WHERE id=? AND user_id=? AND status='completed'")
        .bind(body.appointmentId,user.id).first<{id:string}>();
      if(!appointment)return json({error:'A review is available only after a completed appointment'},409);
      try {
        const id=crypto.randomUUID();
        await env.DB.prepare("INSERT INTO reviews (id,appointment_id,user_id,rating,comment,status) VALUES (?,?,?,?,?,'pending')")
          .bind(id,appointment.id,user.id,body.rating,body.comment.trim()||null).run();
        return json({ok:true,id,status:'pending'},201);
      } catch {
        return json({error:'A review for this appointment has already been submitted'},409);
      }
    }

    if (url.pathname === '/api/admin/overview' && request.method === 'GET') {
      const user = await authenticate(request, env);
      if (user?.role !== 'master') return json({error:'Forbidden'},403);
      const zone = env.MASTER_TIMEZONE || 'Europe/Moscow';
      const date = new Intl.DateTimeFormat('sv-SE', {timeZone:zone}).format(new Date());
      const midnight = (day:string) => localDateTimeToUtc(day,'00:00',zone);
      const first = date.slice(0,7) + '-01';
      const next = addCalendarDays(first,32).slice(0,7) + '-01';
      const [summary, schedule] = await env.DB.batch<Record<string, unknown>>([
        env.DB.prepare(`SELECT
          (SELECT COUNT(*) FROM reviews WHERE status='pending') AS moderation,
          (SELECT COUNT(*) FROM appointments WHERE status='pending') AS pending,
          (SELECT COALESCE(SUM(price_minor_snapshot),0) FROM appointments
           WHERE status='completed' AND starts_at>=? AND starts_at<?) AS revenue`)
          .bind(midnight(first),midnight(next)),
        env.DB.prepare(`SELECT a.id, a.starts_at, a.status, a.duration_minutes_snapshot, a.price_minor_snapshot,
          a.phone_snapshot, a.comment, u.first_name, s.name AS service_name
          FROM appointments a JOIN users u ON u.id=a.user_id JOIN services s ON s.id=a.service_id
          WHERE (a.starts_at>=? AND a.starts_at<? AND a.status IN ('confirmed','completed','pending'))
          OR a.id IN (SELECT id FROM appointments WHERE status='pending' ORDER BY starts_at LIMIT 50)
          ORDER BY a.starts_at`).bind(midnight(date),midnight(addCalendarDays(date,1)))
      ]);
      return json({date,...summary.results[0],items:schedule.results});
    }

    if (url.pathname === '/api/admin/reviews' && request.method === 'GET') {
      const user=await authenticate(request,env);
      if(!user||user.role!=='master')return json({error:'Forbidden'},403);
      const result=await env.DB.prepare(`
        SELECT r.id,r.rating,r.comment,r.status,r.created_at,u.first_name,s.name AS service_name
        FROM reviews r JOIN users u ON u.id=r.user_id
        JOIN appointments a ON a.id=r.appointment_id JOIN services s ON s.id=a.service_id
        ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 200
      `).all();
      return json({reviews:result.results});
    }

    const reviewModeration=url.pathname.match(/^\/api\/admin\/reviews\/([a-f0-9-]+)\/moderate$/i);
    if(reviewModeration&&request.method==='POST'){
      const user=await authenticate(request,env);
      if(!user||user.role!=='master')return json({error:'Forbidden'},403);
      const body=await request.json().catch(()=>null) as {status?:string}|null;
      if(!body||!['published','rejected'].includes(body.status??''))return json({error:'status must be published or rejected'},400);
      const result=await env.DB.prepare("UPDATE reviews SET status=?,moderated_at=unixepoch() WHERE id=? AND status='pending'")
        .bind(body.status,reviewModeration[1]).run();
      if(!result.meta.changes)return json({error:'Pending review not found'},404);
      return json({ok:true,status:body.status});
    }

    if (url.pathname === '/api/admin/working-hours' && request.method === 'GET') {
      const user = await authenticate(request, env);
      if (!user || user.role !== 'master') return json({ error: 'Forbidden' }, 403);
      const result = await env.DB.prepare('SELECT weekday, start_time, end_time, is_working FROM working_hours ORDER BY weekday')
        .all<{weekday:number;start_time:string;end_time:string;is_working:number}>();
      return json({ workingHours: result.results });
    }

    if (url.pathname === '/api/admin/working-hours' && request.method === 'PUT') {
      const user = await authenticate(request, env);
      if (!user || user.role !== 'master') return json({ error: 'Forbidden' }, 403);
      const body = await request.json().catch(() => null) as { days?: {weekday:number;startTime:string;endTime:string;isWorking:boolean}[] } | null;
      if (!Array.isArray(body?.days) || body.days.length !== 7) return json({ error: 'Exactly seven working-day entries are required' }, 400);
      const seen = new Set<number>();
      for (const day of body.days) {
        if (!day || !Number.isInteger(day.weekday) || day.weekday < 0 || day.weekday > 6 || seen.has(day.weekday) ||
            typeof day.isWorking !== 'boolean' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(day.startTime) ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(day.endTime) || (day.isWorking && day.startTime >= day.endTime)) {
          return json({ error: 'Invalid working-hours entry' }, 400);
        }
        seen.add(day.weekday);
      }
      await env.DB.batch(body.days.map(day => env.DB.prepare(`
        INSERT INTO working_hours (weekday,start_time,end_time,is_working) VALUES (?,?,?,?)
        ON CONFLICT(weekday) DO UPDATE SET start_time=excluded.start_time,end_time=excluded.end_time,is_working=excluded.is_working
      `).bind(day.weekday,day.startTime,day.endTime,day.isWorking?1:0)));
      return json({ ok:true });
    }

    if (url.pathname === '/api/admin/appointments' && request.method === 'GET') {
      const user = await authenticate(request, env);
      if (!user || user.role !== 'master') return json({ error: 'Forbidden' }, 403);
      const from = url.searchParams.get('from') || '';
      const to = url.searchParams.get('to') || '';
      const fromDate=new Date(from+'T12:00:00Z'), toDate=new Date(to+'T12:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || !Number.isFinite(fromDate.getTime()) || !Number.isFinite(toDate.getTime()) || fromDate.toISOString().slice(0,10)!==from || toDate.toISOString().slice(0,10)!==to || from > to) {
        return json({ error: 'Valid from and to dates are required' }, 400);
      }
      const start = localDateTimeToUtc(from,'00:00',env.MASTER_TIMEZONE || 'Europe/Moscow');
      const end = localDateTimeToUtc(addCalendarDays(to,1),'00:00',env.MASTER_TIMEZONE || 'Europe/Moscow');
      const status = url.searchParams.get('status');
      const allowed = ['pending','confirmed','cancelled','completed','no_show'];
      if (status && !allowed.includes(status)) return json({error:'Invalid status filter'},400);
      const query = status
        ? env.DB.prepare(`SELECT a.id,a.starts_at,a.ends_at,a.status,a.price_minor_snapshot,a.duration_minutes_snapshot,a.phone_snapshot,a.comment,s.name AS service_name,u.first_name,u.username FROM appointments a JOIN services s ON s.id=a.service_id JOIN users u ON u.id=a.user_id WHERE a.starts_at >= ? AND a.starts_at < ? AND a.status = ? ORDER BY a.starts_at LIMIT 300`).bind(start,end,status)
        : env.DB.prepare(`SELECT a.id,a.starts_at,a.ends_at,a.status,a.price_minor_snapshot,a.duration_minutes_snapshot,a.phone_snapshot,a.comment,s.name AS service_name,u.first_name,u.username FROM appointments a JOIN services s ON s.id=a.service_id JOIN users u ON u.id=a.user_id WHERE a.starts_at >= ? AND a.starts_at < ? ORDER BY a.starts_at LIMIT 300`).bind(start,end);
      const result = await query.all();
      return json({appointments:result.results});
    }

    if (url.pathname === '/api/admin/services' && request.method === 'GET') {
      const user = await authenticate(request, env);
      if (!user || user.role !== 'master') return json({error:'Forbidden'},403);
      const result = await env.DB.prepare('SELECT id,name,description,price_minor,currency,duration_minutes,is_active FROM services ORDER BY sort_order,name')
        .all<{id:string;name:string;description:string|null;price_minor:number;currency:string;duration_minutes:number;is_active:number}>();
      return json({services:result.results});
    }

    if (url.pathname === '/api/admin/services' && request.method === 'PUT') {
      const user = await authenticate(request, env);
      if (!user || user.role !== 'master') return json({ error: 'Forbidden' }, 403);
      const body = await request.json().catch(() => null) as { services?: {id:string;name:string;description:string;priceMinor:number;durationMinutes:number;isActive:boolean}[] } | null;
      if (!Array.isArray(body?.services) || body.services.length > 30) return json({error:'Invalid services list'},400);
      for (const service of body.services) {
        if (!service || !service.id || typeof service.name !== 'string' || !service.name.trim() || service.name.length > 80 ||
            typeof service.description !== 'string' || service.description.length > 500 ||
            !Number.isInteger(service.priceMinor) || service.priceMinor < 0 || service.priceMinor > 100000000 ||
            !Number.isInteger(service.durationMinutes) || service.durationMinutes < 15 || service.durationMinutes > 600 ||
            typeof service.isActive !== 'boolean') return json({error:'Invalid service entry'},400);
      }
      await env.DB.batch(body.services.map((service,index)=>env.DB.prepare(`
        UPDATE services SET name=?,description=?,price_minor=?,duration_minutes=?,is_active=?,sort_order=?,updated_at=unixepoch() WHERE id=?
      `).bind(service.name.trim(),service.description.trim(),service.priceMinor,service.durationMinutes,service.isActive?1:0,index,service.id)));
      return json({ok:true});
    }

    if (url.pathname === '/api/appointments' && request.method === 'GET') {
      const user = await authenticate(request, env);
      if (!user) return json({ error: 'Unauthorized' }, 401);
      const query = user.role === 'master'
        ? env.DB.prepare(`SELECT a.id, a.starts_at, a.ends_at, a.status, a.price_minor_snapshot, a.currency_snapshot, a.duration_minutes_snapshot, a.comment, a.phone_snapshot, s.name AS service_name, u.first_name, u.username FROM appointments a JOIN services s ON s.id = a.service_id JOIN users u ON u.id = a.user_id ORDER BY a.starts_at DESC LIMIT 100`)
        : env.DB.prepare(`SELECT a.id, a.starts_at, a.ends_at, a.status, a.price_minor_snapshot, a.currency_snapshot, a.duration_minutes_snapshot, a.comment, s.name AS service_name FROM appointments a JOIN services s ON s.id = a.service_id WHERE a.user_id = ? ORDER BY a.starts_at DESC LIMIT 100`).bind(user.id);
      const result = await query.all();
      return json({ appointments: result.results });
    }

    if (url.pathname === '/api/appointments' && request.method === 'POST') {
      const user = await authenticate(request, env);
      if (!user) return json({ error: 'Unauthorized' }, 401);
      if (user.role === 'master') return json({ error: 'Master accounts cannot create client bookings' }, 403);
      const body = await request.json().catch(() => null) as {
        serviceId?: string; startsAt?: string; phone?: string; comment?: string;
      } | null;
      if (!body?.serviceId || !body.startsAt) return json({ error: 'serviceId and startsAt are required' }, 400);
      if (typeof body.phone !== 'string' || body.phone.length > 40 || body.phone.trim().length === 0 || body.phone.replace(/\D/g, '').length < 7 || body.phone.replace(/\D/g, '').length > 15) return json({ error: 'A valid phone number is required to book an appointment' }, 400);
      if (typeof body.comment !== 'undefined' && (typeof body.comment !== 'string' || body.comment.length > 1000)) return json({ error: 'Invalid comment' }, 400);
      const start = new Date(body.startsAt);
      if (!Number.isFinite(start.getTime()) || !/[zZ]|[+-]\d\d:\d\d$/.test(body.startsAt)) {
        return json({ error: 'startsAt must be an ISO date-time with timezone' }, 400);
      }
      if (start.getTime() < Date.now() + 5 * 60 * 1000) return json({ error: 'Please choose a future time' }, 400);
      const service = await env.DB.prepare(
        'SELECT id, name, description, price_minor, currency, duration_minutes FROM services WHERE id = ? AND is_active = 1',
      ).bind(body.serviceId).first<Service>();
      if (!service) return json({ error: 'Service not found' }, 404);
      const end = new Date(start.getTime() + service.duration_minutes * 60_000);
      const startsAt = start.toISOString();
      const endsAt = end.toISOString();
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: env.MASTER_TIMEZONE || 'Europe/Moscow',
        year: 'numeric', month: '2-digit', day: '2-digit',
        weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      });
      const localParts = Object.fromEntries(formatter.formatToParts(start).map(part => [part.type, part.value]));
      const endParts = Object.fromEntries(formatter.formatToParts(end).map(part => [part.type, part.value]));
      const localDate = `${localParts.year}-${localParts.month}-${localParts.day}`;
      const localStart = `${localParts.hour}:${localParts.minute}`;
      const localEnd = `${endParts.hour}:${endParts.minute}`;
      const endDate = `${endParts.year}-${endParts.month}-${endParts.day}`;
      if (endDate !== localDate) return json({ error: 'The service must fit within one working day' }, 400);
      const weekday = new Date(localDate + 'T12:00:00Z').getUTCDay();
      const exception = await env.DB.prepare(
        'SELECT is_day_off, start_time, end_time FROM schedule_exceptions WHERE exception_date = ?',
      ).bind(localDate).first<{ is_day_off: number; start_time: string | null; end_time: string | null }>();
      if (exception?.is_day_off) return json({ error: 'The studio is closed on this date' }, 409);
      const hours = exception
        ? { is_working: 1, start_time: exception.start_time, end_time: exception.end_time }
        : await env.DB.prepare('SELECT is_working, start_time, end_time FROM working_hours WHERE weekday = ?')
          .bind(weekday).first<{ is_working: number; start_time: string; end_time: string }>();
      if (!hours || !hours.is_working || !hours.start_time || !hours.end_time ||
          localStart < hours.start_time || localEnd > hours.end_time) {
        return json({ error: 'The selected time is outside the studio working hours' }, 409);
      }
      const openingMinutes = Number(hours.start_time.slice(0, 2)) * 60 + Number(hours.start_time.slice(3, 5));
      const selectedMinutes = Number(localStart.slice(0, 2)) * 60 + Number(localStart.slice(3, 5));
      if (start.getUTCSeconds() !== 0 || start.getUTCMilliseconds() !== 0 || (selectedMinutes - openingMinutes) % 30 !== 0) {
        return json({ error: 'Please choose one of the available 30-minute slots' }, 409);
      }
      const id = crypto.randomUUID();
      // Keep the overlap check inside the INSERT so two simultaneous requests cannot book the same slot.
      const inserted = await env.DB.prepare(`
        INSERT INTO appointments
          (id, user_id, service_id, starts_at, ends_at, status, price_minor_snapshot, currency_snapshot, duration_minutes_snapshot, phone_snapshot, comment)
        SELECT ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?
        WHERE NOT EXISTS (
          SELECT 1 FROM appointments
          WHERE status IN ('pending', 'confirmed') AND starts_at < ? AND ends_at > ?
        )
      `).bind(id, user.id, service.id, startsAt, endsAt, service.price_minor, service.currency, service.duration_minutes, body.phone.trim(), body.comment?.trim() || null, endsAt, startsAt).run();
      if (!inserted.meta.changes) return json({ error: 'This time is no longer available' }, 409);
      return json({ ok: true, appointment: { id, startsAt, endsAt, status: 'pending', serviceName: service.name, priceMinor: service.price_minor, currency: service.currency, durationMinutes: service.duration_minutes } }, 201);
    }

    const appointmentAction = url.pathname.match(/^\/api\/appointments\/([a-f0-9-]+)\/(confirm|cancel|reschedule|complete)$/i);
    if (appointmentAction && request.method === 'POST') {
      const user = await authenticate(request, env);
      if (!user) return json({ error: 'Unauthorized' }, 401);
      const [, appointmentId, action] = appointmentAction;
      const appointment = await env.DB.prepare(
        'SELECT id, user_id, service_id, starts_at, ends_at, status FROM appointments WHERE id = ?',
      ).bind(appointmentId).first<{id:string;user_id:number;service_id:string;starts_at:string;ends_at:string;status:string}>();
      if (!appointment) return json({ error: 'Appointment not found' }, 404);
      const isMaster = user.role === 'master';
      if (!isMaster && appointment.user_id !== user.id) return json({ error: 'Forbidden' }, 403);

      if (action === 'confirm') {
        if (!isMaster) return json({ error: 'Only the master can confirm appointments' }, 403);
        if (appointment.status !== 'pending') return json({ error: 'Only pending appointments can be confirmed' }, 409);
        const result = await env.DB.prepare("UPDATE appointments SET status = 'confirmed', updated_at = unixepoch() WHERE id = ? AND status = 'pending'")
          .bind(appointmentId).run();
        if (!result.meta.changes) return json({ error: 'Appointment status has changed' }, 409);
        const reminder = await env.DB.prepare('SELECT user_id, starts_at FROM appointments WHERE id = ?').bind(appointmentId).first<{user_id:number;starts_at:string}>();
        if (reminder) {
          const scheduledAt = Math.max(Math.floor(Date.now()/1000), Math.floor(new Date(reminder.starts_at).getTime()/1000)-86400);
          await env.DB.prepare(`INSERT OR IGNORE INTO notifications (id,user_id,appointment_id,kind,scheduled_at,status,idempotency_key) VALUES (?,?,?,'appointment_reminder',?,'queued',?)`)
            .bind(crypto.randomUUID(),reminder.user_id,appointmentId,scheduledAt,'appointment-reminder:'+appointmentId).run();
        }
        return json({ ok: true, status: 'confirmed' });
      }

      if (action === 'cancel') {
        if (!['pending','confirmed'].includes(appointment.status)) return json({ error: 'This appointment cannot be cancelled' }, 409);
        const result = await env.DB.prepare("UPDATE appointments SET status = 'cancelled', updated_at = unixepoch() WHERE id = ? AND status IN ('pending','confirmed')")
          .bind(appointmentId).run();
        if (!result.meta.changes) return json({ error: 'Appointment status has changed' }, 409);
        await env.DB.prepare("UPDATE notifications SET status='skipped' WHERE appointment_id=? AND kind='appointment_reminder' AND status='queued'").bind(appointmentId).run();
        return json({ ok: true, status: 'cancelled' });
      }

      if (action === 'complete') {
        if (!isMaster) return json({error:'Only the master can complete appointments'},403);
        if (appointment.status !== 'confirmed') return json({error:'Only confirmed appointments can be completed'},409);
        const result=await env.DB.prepare("UPDATE appointments SET status='completed',completed_at=unixepoch(),updated_at=unixepoch() WHERE id=? AND status='confirmed'").bind(appointmentId).run();
        if(!result.meta.changes)return json({error:'Appointment status has changed'},409);
        return json({ok:true,status:'completed'});
      }

      const body = await request.json().catch(() => null) as { startsAt?: string } | null;
      if (!body?.startsAt || !/[zZ]|[+-]\d\d:\d\d$/.test(body.startsAt)) return json({ error: 'startsAt must include a timezone' }, 400);
      if (!['pending','confirmed'].includes(appointment.status)) return json({ error: 'This appointment cannot be rescheduled' }, 409);
      const start = new Date(body.startsAt);
      if (!Number.isFinite(start.getTime()) || start.getTime() < Date.now() + 5 * 60_000) return json({ error: 'Choose a future time' }, 400);
      const service = await env.DB.prepare('SELECT duration_minutes FROM services WHERE id = ?').bind(appointment.service_id).first<{duration_minutes:number}>();
      if (!service) return json({ error: 'Service not found' }, 404);
      const end = new Date(start.getTime() + service.duration_minutes * 60_000);
      const timezone = env.MASTER_TIMEZONE || 'Europe/Moscow';
      const formatter = new Intl.DateTimeFormat('en-GB', {timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
      const parts = Object.fromEntries(formatter.formatToParts(start).map(part=>[part.type,part.value]));
      const endParts = Object.fromEntries(formatter.formatToParts(end).map(part=>[part.type,part.value]));
      const date = `${parts.year}-${parts.month}-${parts.day}`;
      const endDate = `${endParts.year}-${endParts.month}-${endParts.day}`;
      const startTime = `${parts.hour}:${parts.minute}`;
      const endTime = `${endParts.hour}:${endParts.minute}`;
      if (date !== endDate || start.getUTCSeconds() || start.getUTCMilliseconds()) return json({error:'Invalid appointment time'},400);
      const exception = await env.DB.prepare('SELECT is_day_off,start_time,end_time FROM schedule_exceptions WHERE exception_date = ?').bind(date)
        .first<{is_day_off:number;start_time:string|null;end_time:string|null}>();
      if (exception?.is_day_off) return json({error:'Studio is closed on this date'},409);
      const weekday = new Date(date+'T12:00:00Z').getUTCDay();
      const hours = exception
        ? {is_working:1,start_time:exception.start_time,end_time:exception.end_time}
        : await env.DB.prepare('SELECT is_working,start_time,end_time FROM working_hours WHERE weekday = ?').bind(weekday)
          .first<{is_working:number;start_time:string;end_time:string}>();
      if (!hours?.is_working || !hours.start_time || !hours.end_time || startTime < hours.start_time || endTime > hours.end_time) return json({error:'Outside working hours'},409);
      const openMinute = Number(hours.start_time.slice(0,2))*60+Number(hours.start_time.slice(3,5));
      const slotMinute = Number(startTime.slice(0,2))*60+Number(startTime.slice(3,5));
      if ((slotMinute-openMinute)%30 !== 0) return json({error:'Choose a 30-minute slot'},409);
      const startsAt = start.toISOString(), endsAt = end.toISOString();
      const update = await env.DB.prepare(`
        UPDATE appointments SET starts_at = ?, ends_at = ?, updated_at = unixepoch()
        WHERE id = ? AND status IN ('pending','confirmed')
          AND NOT EXISTS (SELECT 1 FROM appointments other WHERE other.id != ? AND other.status IN ('pending','confirmed') AND other.starts_at < ? AND other.ends_at > ?)
      `).bind(startsAt,endsAt,appointmentId,appointmentId,endsAt,startsAt).run();
      if (!update.meta.changes) return json({error:'Selected time is no longer available'},409);
      if (appointment.status === 'confirmed') {
        const scheduledAt=Math.max(Math.floor(Date.now()/1000),Math.floor(start.getTime()/1000)-86400);
        await env.DB.prepare("UPDATE notifications SET scheduled_at=?,status='queued',sent_at=NULL,error=NULL WHERE appointment_id=? AND kind='appointment_reminder' AND status IN ('queued','sent')")
          .bind(scheduledAt,appointmentId).run();
        await env.DB.prepare(`INSERT OR IGNORE INTO notifications (id,user_id,appointment_id,kind,scheduled_at,status,idempotency_key) SELECT ?,user_id,id,'appointment_reminder',?,'queued',? FROM appointments WHERE id=?`)
          .bind(crypto.randomUUID(),scheduledAt,'appointment-reminder:'+appointmentId,appointmentId).run();
      }
      return json({ok:true,startsAt,endsAt,status:appointment.status});
    }

    if (url.pathname === '/telegram/setup') {
      const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
      })[char] || char);
      const page = (message = '', details = '') => new Response(`<!doctype html>
<html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Диагностика Telegram — SONLASH Studio</title>
<body style="font:16px system-ui;max-width:520px;margin:36px auto;padding:0 20px;color:#29232a">
<h2>Подключение и диагностика Telegram</h2>
<p>Вставь значение <b>TELEGRAM_WEBHOOK_SECRET</b>, сохранённое в Cloudflare. Токен бота сюда вводить не нужно.</p>
<form method="post">
<input name="secret" type="password" autocomplete="off" required minlength="32" placeholder="Webhook secret" style="box-sizing:border-box;width:100%;padding:14px;border:1px solid #ccc;border-radius:10px">
<button style="margin-top:12px;padding:13px 18px;border:0;border-radius:10px;background:#222;color:white">Проверить подключение</button>
</form>
<p role="status" style="white-space:pre-wrap;overflow-wrap:anywhere">${message}</p>
${details}
</body></html>`, {headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
      if (request.method === 'GET') return page();
      if (request.method === 'POST') {
        const form = await request.formData();
        const supplied = String(form.get('secret') || '');
        if (!supplied || supplied !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('Неверный webhook secret', {status:401,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
        if (!env.TELEGRAM_BOT_TOKEN) return page('Ошибка: в Worker не задан TELEGRAM_BOT_TOKEN.');
        const api = 'https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/';
        const callTelegram = async (method: string, body?: unknown) => {
          const response = await fetch(api + method, body === undefined ? {} : {
            method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)
          });
          return await response.json() as {ok?:boolean;description?:string;result?:any};
        };
        try {
          const me = await callTelegram('getMe');
          if (!me.ok || !me.result) return page('Telegram API не смог определить бота: ' + escapeHtml(me.description || 'неизвестная ошибка'));
          const webhookUrl = new URL('/telegram/webhook', env.WEBAPP_URL).toString();
          const set = await callTelegram('setWebhook', {
            url:webhookUrl, secret_token:env.TELEGRAM_WEBHOOK_SECRET, allowed_updates:['message']
          });
          const info = await callTelegram('getWebhookInfo');
          if (!info.ok || !info.result) return page('Бот найден, но Telegram не вернул состояние webhook: ' + escapeHtml(info.description || 'неизвестная ошибка'));
          const hook = info.result;
          const rows = [
            ['Бот', '@' + (me.result.username || 'username не задан')],
            ['Webhook URL', hook.url || 'не установлен'],
            ['Ожидают обработки', String(hook.pending_update_count ?? 0)],
            ['Последняя ошибка Telegram', hook.last_error_message || 'нет'],
            ['Время последней ошибки', hook.last_error_date ? new Date(hook.last_error_date * 1000).toLocaleString('ru-RU', {timeZone:env.MASTER_TIMEZONE || 'Europe/Moscow'}) : 'нет'],
            ['Разрешённые события', Array.isArray(hook.allowed_updates) ? hook.allowed_updates.join(', ') : 'по умолчанию']
          ];
          const details = '<section style="margin-top:22px;padding:16px;border:1px solid #ddd;border-radius:12px"><h3>Результат проверки</h3><dl>' +
            rows.map(([label,value]) => '<dt style="font-weight:600;margin-top:12px">' + escapeHtml(label) + '</dt><dd style="margin:3px 0;overflow-wrap:anywhere">' + escapeHtml(value) + '</dd>').join('') +
            '</dl></section>';
          const success = set.ok && hook.url === webhookUrl;
          const status = success
            ? 'Webhook зарегистрирован. Проверка выполнена.'
            : 'Есть проблема при регистрации webhook: ' + escapeHtml(set.description || 'адрес webhook не совпадает с ожидаемым.');
          return page(status, details);
        } catch (error) {
          return page('Не удалось выполнить диагностику: ' + escapeHtml(error instanceof Error ? error.message : 'неизвестная ошибка'));
        }
      }
      return new Response('Method not allowed',{status:405,headers:{allow:'GET, POST'}});
    }

    if (url.pathname === '/telegram/webhook' && request.method === 'POST') {
      const secret = request.headers.get('x-telegram-bot-api-secret-token');
      if (!secret || secret !== env.TELEGRAM_WEBHOOK_SECRET) return json({ error: 'Unauthorized' }, 401);
      let updateId: number | undefined;
      try {
        const bot = createBot(env);
        await bot.init();
        type TelegramUpdate = Parameters<typeof bot.handleUpdate>[0];
        const update = await request.json() as TelegramUpdate;
        updateId = update.update_id;
        await bot.handleUpdate(update);
        return json({ ok: true });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : '';
        console.error('SONLASH Telegram webhook failed', { updateId, detail, stack });
        // Notify both configured studio administrators without exposing bot credentials.
        const adminIds = [...new Set([...(env.MASTER_TELEGRAM_IDS || '').split(','), env.MASTER_TELEGRAM_ID || '']
          .map(value => value.trim()).filter(value => /^\d+$/.test(value)))];
        const diagnostic = [
          '⚠️ SONLASH: ошибка обработки сообщения Telegram.',
          'Update ID: ' + (updateId ?? 'не определён'),
          'Ошибка: ' + detail.slice(0, 1200),
          stack ? 'Подробности: ' + stack.split('\n').slice(0, 5).join('\\n').slice(0, 1200) : ''
        ].filter(Boolean).join('\\n\\n');
        await Promise.all(adminIds.map(async chatId => {
          try {
            const response = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ chat_id: Number(chatId), text: diagnostic })
            });
            if (!response.ok) console.error('SONLASH webhook diagnostic notification failed', response.status);
          } catch (notifyError) {
            console.error('SONLASH webhook diagnostic notification failed', notifyError);
          }
        }));
        // Acknowledge the update after alerting admins to prevent Telegram retry storms.
        return json({ ok: true, diagnostic: 'reported' });
      }
    }

    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
    return env.ASSETS.fetch(request);
  },

  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext) {
    const due = await env.DB.prepare(`
      SELECT n.id,n.appointment_id,u.telegram_id,u.first_name,a.starts_at,s.name AS service_name
      FROM notifications n
      JOIN users u ON u.id=n.user_id
      JOIN appointments a ON a.id=n.appointment_id
      JOIN services s ON s.id=a.service_id
      WHERE n.status='queued' AND n.scheduled_at<=unixepoch()
        AND n.kind='appointment_reminder' AND a.status='confirmed'
      ORDER BY n.scheduled_at LIMIT 50
    `).all<{id:string;appointment_id:string;telegram_id:number;first_name:string|null;starts_at:string;service_name:string}>();
    for (const item of due.results) {
      try {
        const when = new Intl.DateTimeFormat('ru-RU',{timeZone:env.MASTER_TIMEZONE||'Europe/Moscow',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(new Date(item.starts_at));
        const greeting = item.first_name ? item.first_name+', ' : '';
        const response = await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{
          method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({chat_id:item.telegram_id,text:greeting+'напоминаем о вашей записи в SONLASH Studio. ✨\n\nУслуга: '+item.service_name+'\nВремя: '+when})
        });
        if (!response.ok) throw new Error('Telegram API returned '+response.status);
        await env.DB.prepare("UPDATE notifications SET status='sent',sent_at=unixepoch(),error=NULL WHERE id=? AND status='queued'").bind(item.id).run();
      } catch(error) {
        const message=error instanceof Error?error.message:'Unknown Telegram delivery error';
        await env.DB.prepare("UPDATE notifications SET status='failed',error=? WHERE id=? AND status='queued'").bind(message.slice(0,500),item.id).run();
      }
    }
  },
};
