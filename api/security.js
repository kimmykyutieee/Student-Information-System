// Password hashing (scrypt + random salt), password rules, tokens, AES encryption, audit log.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const MAX_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60 * 1000;
const TOKEN_TTL = '2h';

// Without SIS_JWT_SECRET a random secret is made at startup (everyone is logged out on restart).
const SECRET = process.env.SIS_JWT_SECRET || crypto.randomBytes(32).toString('hex');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const dk = crypto.scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('hex')}$${dk.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  try {
    const [algo, saltHex, hashHex] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const expected = Buffer.from(hashHex, 'hex');
    const dk = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
    return crypto.timingSafeEqual(dk, expected);
  } catch {
    return false;
  }
}

export function passwordProblems(password, username = '') {
  const pw = String(password || '');
  const u = String(username).toLowerCase();
  const p = [];
  if (pw.length < 8) p.push('at least 8 characters');
  if (!/[A-Z]/.test(pw)) p.push('an uppercase letter');
  if (!/[a-z]/.test(pw)) p.push('a lowercase letter');
  if (!/[0-9]/.test(pw)) p.push('a number');
  if (!/[^A-Za-z0-9\s]/.test(pw)) p.push('a symbol');
  if (/\s/.test(pw)) p.push('no spaces');
  if (u.length >= 3 && pw.toLowerCase().includes(u)) p.push('not contain the username');
  return p;
}

// ---------- AES-256-GCM encryption for sensitive data at rest ----------
// Key comes from SIS_DATA_KEY (64 hex chars). Otherwise one is created once in api/data.key.
// Losing the key means encrypted emails and backups cannot be read.
function loadKey() {
  const env = process.env.SIS_DATA_KEY;
  if (env && /^[0-9a-fA-F]{64}$/.test(env)) return Buffer.from(env, 'hex');
  const file = process.env.SIS_KEY_FILE || path.join(HERE, 'data.key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex');
}
const DATA_KEY = loadKey();

export function encryptBuffer(buf) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', DATA_KEY, iv);
  const enc = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]); // [12 iv][16 tag][data]
}
export function decryptBuffer(buf) {
  const d = crypto.createDecipheriv('aes-256-gcm', DATA_KEY, buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]); // throws if the data was altered
}
// Text fields are stored as "enc:<base64>". Empty stays empty.
export const encryptText = (t) => (t ? 'enc:' + encryptBuffer(Buffer.from(String(t), 'utf8')).toString('base64') : '');
export function decryptText(v) {
  if (!v || !String(v).startsWith('enc:')) return v || '';
  try { return decryptBuffer(Buffer.from(String(v).slice(4), 'base64')).toString('utf8'); } catch { return '[unreadable]'; }
}

export const signToken = (user) => jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: TOKEN_TTL });
export const readToken = (t) => jwt.verify(t, SECRET);

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Tamper-evident audit log: every row stores the hash of the previous row.
export function logAudit(db, actor, action, details = '', severity = 'info') {
  const last = db.prepare('SELECT entry_hash FROM audit_log ORDER BY id DESC LIMIT 1').get();
  const prev = last ? last.entry_hash : 'GENESIS';
  const ts = Date.now();
  const d = String(details).slice(0, 300);
  const hash = sha256([prev, ts, actor, action, d, severity].join('|'));
  db.prepare('INSERT INTO audit_log (ts, actor, action, details, severity, prev_hash, entry_hash) VALUES (?,?,?,?,?,?,?)')
    .run(ts, String(actor), action, d, severity, prev, hash);
}

export function verifyAuditChain(db) {
  let prev = 'GENESIS';
  const rows = db.prepare('SELECT * FROM audit_log ORDER BY id').all();
  for (const r of rows) {
    const expected = sha256([prev, r.ts, r.actor, r.action, r.details, r.severity].join('|'));
    if (r.prev_hash !== prev || r.entry_hash !== expected) return { ok: false, badId: r.id, count: rows.length };
    prev = r.entry_hash;
  }
  return { ok: true, count: rows.length };
}
