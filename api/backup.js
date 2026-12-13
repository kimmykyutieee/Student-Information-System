// Backup and restore. Each backup is a full copy of the database, encrypted with AES-256-GCM.
// The audit log is never overwritten by a restore, so evidence of what happened is kept.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { encryptBuffer, decryptBuffer } from './security.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BACKUP_DIR = process.env.SIS_BACKUP_DIR || path.join(HERE, 'backups');
const NAME_RE = /^sis-\d{8}-\d{6}-\d{3}\.bak$/; // only names we created, so no path tricks

// Restore order matters because of foreign keys. Columns are matched by name, so older backups still restore.
const TABLES = ['users', 'subjects', 'students', 'enrollments', 'announcements'];
const tmpFile = () => path.join(os.tmpdir(), `sis-${crypto.randomBytes(6).toString('hex')}.db`);

export function createBackup(db) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const tmp = tmpFile();
  try {
    db.prepare('VACUUM INTO ?').run(tmp);
    const d = new Date();
    const p = (n, w = 2) => String(n).padStart(w, '0');
    const name = `sis-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}.bak`;
    fs.writeFileSync(path.join(BACKUP_DIR, name), encryptBuffer(fs.readFileSync(tmp)), { mode: 0o600 });
    return name;
  } finally { fs.rmSync(tmp, { force: true }); }
}

export function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR).filter((n) => NAME_RE.test(n)).map((name) => {
    const st = fs.statSync(path.join(BACKUP_DIR, name));
    return { name, size: st.size, createdAt: st.mtimeMs };
  }).sort((a, b) => b.createdAt - a.createdAt);
}

// Returns null on success, or a message explaining why the restore was refused.
export function restoreBackup(db, name) {
  if (!NAME_RE.test(String(name))) return 'Invalid backup name.';
  const file = path.join(BACKUP_DIR, name);
  if (!fs.existsSync(file)) return 'Backup not found.';
  let plain;
  try { plain = decryptBuffer(fs.readFileSync(file)); } catch { return 'Backup failed its integrity check (wrong key or the file was altered).'; }
  const tmp = tmpFile();
  fs.writeFileSync(tmp, plain);
  try {
    const check = new DatabaseSync(tmp, { readOnly: true });
    const ok = TABLES.slice(0, 4).every((t) => check.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t));
    check.close();
    if (!ok) return 'Backup is not a valid SIS database.';
    db.prepare('ATTACH DATABASE ? AS bk').run(tmp);
    try {
      db.exec('BEGIN');
      try {
        for (const t of [...TABLES].reverse()) db.exec(`DELETE FROM main.${t}`);
        for (const t of TABLES) {
          const theirs = new Set(db.prepare(`PRAGMA bk.table_info(${t})`).all().map((c) => c.name));
          const cols = db.prepare(`PRAGMA main.table_info(${t})`).all().map((c) => c.name).filter((c) => theirs.has(c)).join(', ');
          if (cols) db.exec(`INSERT INTO main.${t} (${cols}) SELECT ${cols} FROM bk.${t}`);
        }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    } finally { db.exec('DETACH DATABASE bk'); }
    return null;
  } finally { fs.rmSync(tmp, { force: true }); }
}
