PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_id INTEGER NOT NULL UNIQUE, username TEXT, first_name TEXT, last_name TEXT, phone TEXT, role TEXT NOT NULL DEFAULT 'client' CHECK (role IN ('client','master')), created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE TABLE IF NOT EXISTS services (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, price_minor INTEGER NOT NULL CHECK (price_minor >= 0), currency TEXT NOT NULL DEFAULT 'RUB', duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0), is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)), sort_order INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE TABLE IF NOT EXISTS working_hours (id INTEGER PRIMARY KEY AUTOINCREMENT, weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), start_time TEXT NOT NULL, end_time TEXT NOT NULL, is_working INTEGER NOT NULL DEFAULT 1 CHECK (is_working IN (0,1)), UNIQUE (weekday));
CREATE TABLE IF NOT EXISTS schedule_exceptions (id TEXT PRIMARY KEY, exception_date TEXT NOT NULL UNIQUE, is_day_off INTEGER NOT NULL DEFAULT 1 CHECK (is_day_off IN (0,1)), start_time TEXT, end_time TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS appointments (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), service_id TEXT NOT NULL REFERENCES services(id), starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled','completed','no_show')), price_minor_snapshot INTEGER NOT NULL, currency_snapshot TEXT NOT NULL DEFAULT 'RUB', duration_minutes_snapshot INTEGER NOT NULL, phone_snapshot TEXT, comment TEXT, cancel_reason TEXT, completed_at INTEGER, created_at INTEGER NOT NULL DEFAULT (unixepoch()), updated_at INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE INDEX IF NOT EXISTS idx_appointments_start_status ON appointments(starts_at, status);
CREATE INDEX IF NOT EXISTS idx_appointments_user_created ON appointments(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS appointment_photos (id TEXT PRIMARY KEY, appointment_id TEXT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE, object_key TEXT NOT NULL, content_type TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE TABLE IF NOT EXISTS reviews (id TEXT PRIMARY KEY, appointment_id TEXT NOT NULL UNIQUE REFERENCES appointments(id), user_id INTEGER NOT NULL REFERENCES users(id), rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), comment TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected')), created_at INTEGER NOT NULL DEFAULT (unixepoch()), moderated_at INTEGER);
CREATE TABLE IF NOT EXISTS portfolio (id TEXT PRIMARY KEY, title TEXT, description TEXT, object_key TEXT NOT NULL, category TEXT, sort_order INTEGER NOT NULL DEFAULT 0, is_published INTEGER NOT NULL DEFAULT 1 CHECK (is_published IN (0,1)), created_at INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), appointment_id TEXT REFERENCES appointments(id), kind TEXT NOT NULL, scheduled_at INTEGER NOT NULL, sent_at INTEGER, status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed','skipped')), error TEXT, idempotency_key TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL DEFAULT (unixepoch()));
CREATE INDEX IF NOT EXISTS idx_notifications_due ON notifications(status, scheduled_at);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT (unixepoch()));

INSERT OR IGNORE INTO services (id, name, description, price_minor, currency, duration_minutes, sort_order) VALUES
  ('classic', 'Классика', 'Естественный выразительный взгляд', 250000, 'RUB', 90, 1),
  ('2d', 'Объём 2D', 'Мягкий объём и воздушность', 290000, 'RUB', 105, 2),
  ('3d', 'Объём 3D', 'Более яркий и насыщенный эффект', 330000, 'RUB', 120, 3),
  ('wet', 'Мокрый эффект', 'Текстурные выразительные лучики', 310000, 'RUB', 105, 4),
  ('remove', 'Снятие', 'Бережное снятие без повреждений', 50000, 'RUB', 30, 5);

INSERT OR IGNORE INTO working_hours (weekday, start_time, end_time, is_working) VALUES
  (0, '10:00', '19:00', 0),
  (1, '10:00', '19:00', 1),
  (2, '10:00', '19:00', 1),
  (3, '10:00', '19:00', 1),
  (4, '10:00', '19:00', 1),
  (5, '10:00', '19:00', 1),
  (6, '10:00', '19:00', 1);

CREATE TABLE IF NOT EXISTS studio_photos (
  slot TEXT PRIMARY KEY, version TEXT UNIQUE NOT NULL, caption TEXT NOT NULL,
  jpeg BLOB NOT NULL CHECK(length(jpeg) BETWEEN 1 AND 524288)
);
