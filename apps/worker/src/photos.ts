const maxBytes = 512 * 1024;
const schema = `CREATE TABLE IF NOT EXISTS studio_photos (
  slot TEXT PRIMARY KEY, version TEXT UNIQUE NOT NULL, caption TEXT NOT NULL,
  jpeg BLOB NOT NULL CHECK(length(jpeg) BETWEEN 1 AND 524288)
)`;

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

async function list(db: D1Database) {
  const result = await db.prepare('SELECT slot, version, caption FROM studio_photos ORDER BY slot').all();
  return reply({ photos: result.results });
}

export async function readPhotos(url: URL, db: D1Database) {
  if (url.pathname === '/api/photos') {
    try { return await list(db); }
    catch (error) {
      // Existing installations predate the photo table. Initialize it once, without re-seeding D1.
      if (!String(error).includes('no such table: studio_photos')) throw error;
      await db.prepare(schema).run();
      return list(db);
    }
  }
  const version = url.pathname.slice('/api/photos/'.length);
  if (!/^[a-f0-9-]{36}$/.test(version)) return new Response(null, {status:404});
  const row = await db.prepare('SELECT jpeg FROM studio_photos WHERE version = ?')
    .bind(version).first<{jpeg: number[] | ArrayBuffer}>();
  if (!row) return new Response(null, {status:404});
  return new Response(new Uint8Array(row.jpeg), {headers:{
    'content-type':'image/jpeg', 'x-content-type-options':'nosniff',
    'cache-control':'private, max-age=300', 'content-security-policy':"default-src 'none'"
  }});
}

export async function writePhoto(request: Request, db: D1Database) {
  const query = new URL(request.url).searchParams;
  const slot = query.get('slot') ?? '';
  const caption = (query.get('caption') || '').trim();
  const version = query.get('version');
  const service = slot.match(/^service:([a-zA-Z0-9_-]{1,80})$/);
  if (!service && !/^(studio|splash|work:(0[1-9]|1[0-2]))$/.test(slot)) {
    return reply({error:'Неизвестный раздел.'},400);
  }
  if (caption.length > 80) return reply({error:'Подпись длиннее 80 символов.'},400);
  const conflict = () => reply({error:'Фото уже изменилось. Обнови список и повтори.'},409);
  if (request.method === 'DELETE') {
    const deleted = await db.prepare('DELETE FROM studio_photos WHERE slot=? AND version=?').bind(slot,version).run();
    return deleted.meta.changes ? reply({ok:true}) : conflict();
  }
  if (service && !await db.prepare('SELECT id FROM services WHERE id=?').bind(service[1]).first()) {
    return reply({error:'Услуга не найдена.'},404);
  }
  if (request.headers.get('content-type') !== 'image/jpeg') return reply({error:'Нужен JPEG.'},415);
  const size = Number(request.headers.get('content-length'));
  if (!size || size > maxBytes) return reply({error:'Не удалось загрузить фото до 512 КБ.'},413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > maxBytes || bytes.length < 32 || bytes[0] !== 255 || bytes[1] !== 216 ||
      bytes[2] !== 255 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) {
    return reply({error:'Повреждённое изображение.'},415);
  }
  const next = crypto.randomUUID();
  const result = version
    ? await db.prepare('UPDATE studio_photos SET jpeg=?, caption=?, version=? WHERE slot=? AND version=?')
      .bind(bytes.buffer,caption,next,slot,version).run()
    : await db.prepare('INSERT OR IGNORE INTO studio_photos (slot,version,caption,jpeg) VALUES (?,?,?,?)')
      .bind(slot,next,caption,bytes.buffer).run();
  return result.meta.changes ? reply({slot,caption,version:next}) : conflict();
}
