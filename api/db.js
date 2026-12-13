// SQLite database (built into Node 22.13+, no native build needed).
import { DatabaseSync } from 'node:sqlite';
import { encryptText } from './security.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','staff','student')),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  student_no TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  course TEXT NOT NULL,
  year_level INTEGER NOT NULL CHECK (year_level BETWEEN 1 AND 6),
  email TEXT NOT NULL DEFAULT ''   -- AES-256-GCM ciphertext (enc:...)
);
CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  title TEXT NOT NULL,
  units INTEGER NOT NULL CHECK (units BETWEEN 1 AND 6)
);
CREATE TABLE IF NOT EXISTS enrollments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  term TEXT NOT NULL,
  grade REAL,
  UNIQUE (student_id, subject_id, term)
);
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  author TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'info',
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL
);
`;

export const USERS_SQL = SCHEMA.match(/CREATE TABLE IF NOT EXISTS users \([\s\S]*?\n\);/)[0];

// Upgrades a database made by an older version: adds the staff role and encrypts old plaintext emails.
function migrate(db) {
  const users = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'users'").get();
  if (users && !users.sql.includes("'staff'")) {
    db.exec('PRAGMA foreign_keys = OFF; BEGIN;');
    db.exec(USERS_SQL.replace('IF NOT EXISTS users', 'users_new'));
    db.exec('INSERT INTO users_new SELECT * FROM users; DROP TABLE users; ALTER TABLE users_new RENAME TO users; COMMIT; PRAGMA foreign_keys = ON;');
  }
  // Student profile fields added in v2. Sensitive ones (contact, address, guardian contact) are AES-encrypted.
  const have = new Set(db.prepare('PRAGMA table_info(students)').all().map((c) => c.name));
  for (const [col, def] of [['middle_name', "TEXT NOT NULL DEFAULT ''"], ['sex', "TEXT NOT NULL DEFAULT ''"], ['birthdate', "TEXT NOT NULL DEFAULT ''"],
    ['contact_no', "TEXT NOT NULL DEFAULT ''"], ['address', "TEXT NOT NULL DEFAULT ''"], ['guardian_name', "TEXT NOT NULL DEFAULT ''"],
    ['guardian_contact', "TEXT NOT NULL DEFAULT ''"], ['status', "TEXT NOT NULL DEFAULT 'Active'"]]) {
    if (!have.has(col)) db.exec(`ALTER TABLE students ADD COLUMN ${col} ${def}`);
  }
  const plain = db.prepare("SELECT id, email FROM students WHERE email <> '' AND email NOT LIKE 'enc:%'").all();
  for (const r of plain) db.prepare('UPDATE students SET email = ? WHERE id = ?').run(encryptText(r.email), r.id);
}

export function openDb(path = process.env.SIS_DB || 'sis.db') {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}
