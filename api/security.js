// Password hashing (scrypt + random salt), password rules, tokens, audit log.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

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
