// The SIS API. Every rule that matters is enforced here on the server, never only in the UI.
import express from 'express';
import * as S from './security.js';

const GRADE_OK = (g) => g === null || (typeof g === 'number' && g >= 1 && g <= 5 && Math.round(g * 4) === g * 4);
const clean = (v, max = 100) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max);
const USERNAME_RE = /^[A-Za-z0-9_]{4,20}$/;
const NAME_RE = /^[A-Za-zÑñ][A-Za-zÑñ .'-]{0,59}$/;
const TERM_RE = /^\d{4}-\d{4} (1st|2nd|Summer)$/; // e.g. "2026-2027 1st"

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (m) => new HttpError(400, m);

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    next();
  });

  const wrap = (fn) => (req, res, next) => { try { fn(req, res, next); } catch (e) { next(e); } };

  // ---------- auth middleware: re-reads the user from the DB on every request ----------
  const auth = wrap((req, res, next) => {
    const m = /^Bearer (.+)$/.exec(req.get('Authorization') || '');
    if (!m) throw new HttpError(401, 'Please log in.');
    let claims;
    try { claims = S.readToken(m[1]); } catch { throw new HttpError(401, 'Session expired. Please log in again.'); }
    const user = db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(claims.sub);
    if (!user) throw new HttpError(401, 'Account no longer exists.');
    req.user = user; // role comes from the database, not from the token
    next();
  });
  const only = (role) => (req, res, next) => {
    if (req.user.role !== role) {
      S.logAudit(db, req.user.username, 'ACCESS_DENIED', `${req.method} ${req.path} needs ${role}`, 'alert');
      return next(new HttpError(403, 'Access denied.'));
    }
    next();
  };

  const studentOf = (userId) => db.prepare('SELECT * FROM students WHERE user_id = ?').get(userId);
  const studentDto = (s) => s && ({ id: s.id, studentNo: s.student_no, firstName: s.first_name, lastName: s.last_name, course: s.course, yearLevel: s.year_level, email: s.email });
  const enrollmentRows = (studentId) => db.prepare(
    `SELECT e.id, e.term, e.grade, s.code, s.title, s.units
       FROM enrollments e JOIN subjects s ON s.id = e.subject_id
      WHERE e.student_id = ? ORDER BY e.term, s.code`).all(studentId);

  // ---------- login (hashed passwords, lockout, audit) ----------
  app.post('/api/login', wrap((req, res) => {
    const username = clean(req.body?.username, 40);
    const password = String(req.body?.password ?? '');
    if (!username || !password) throw bad('Enter your username and password.');

    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!row) {
      S.verifyPassword(password, 'scrypt$00$00'); // keep timing similar for unknown users
      S.logAudit(db, username, 'LOGIN_FAILED', 'unknown username', 'warn');
      throw new HttpError(401, 'Invalid username or password.');
    }
    const now = Date.now();
    if (row.locked_until > now) {
      S.logAudit(db, row.username, 'LOGIN_BLOCKED', 'attempt while locked', 'warn');
      const mins = Math.ceil((row.locked_until - now) / 60000);
      throw new HttpError(423, `Account locked. Try again in ${mins} minute(s) or ask an admin.`);
    }
    if (row.locked_until && row.locked_until <= now) {
      db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(row.id);
      row.failed_attempts = 0;
    }
    if (!S.verifyPassword(password, row.password_hash)) {
      const attempts = row.failed_attempts + 1;
      if (attempts >= S.MAX_ATTEMPTS) {
        db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(attempts, now + S.LOCK_MS, row.id);
        S.logAudit(db, row.username, 'ACCOUNT_LOCKED', `locked after ${attempts} failed logins`, 'alert');
        throw new HttpError(423, 'Too many failed attempts. Account locked for 15 minutes.');
      }
      db.prepare('UPDATE users SET failed_attempts = ? WHERE id = ?').run(attempts, row.id);
      S.logAudit(db, row.username, 'LOGIN_FAILED', `attempt ${attempts} of ${S.MAX_ATTEMPTS}`, attempts >= 3 ? 'alert' : 'warn');
      throw new HttpError(401, `Invalid username or password. ${S.MAX_ATTEMPTS - attempts} attempt(s) left.`);
    }
    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(row.id);
    S.logAudit(db, row.username, 'LOGIN_SUCCESS', `role=${row.role}`);
    res.json({ token: S.signToken(row), user: { id: row.id, username: row.username, role: row.role } });
  }));

  app.get('/api/me', auth, wrap((req, res) => {
    res.json({ user: req.user, student: studentDto(studentOf(req.user.id)) || null });
  }));

  app.post('/api/me/password', auth, wrap((req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!S.verifyPassword(String(req.body?.current ?? ''), row.password_hash)) throw new HttpError(401, 'Current password is wrong.');
    const next = String(req.body?.next ?? '');
    const problems = S.passwordProblems(next, row.username);
    if (problems.length) throw bad('New password needs: ' + problems.join('; ') + '.');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(S.hashPassword(next), row.id);
    S.logAudit(db, row.username, 'PASSWORD_CHANGED', '');
    res.json({ ok: true });
  }));

  // ---------- student portal: a student can only ever see their OWN records ----------
  // There is no student id in these URLs: the student is found from the logged-in account.
  const student = express.Router();
  student.use(auth, only('student'));
  student.get('/enrollments', wrap((req, res) => {
    const me = studentOf(req.user.id);
    if (!me) throw new HttpError(404, 'No student record is linked to this account.');
    const rows = enrollmentRows(me.id);
    const graded = rows.filter((r) => r.grade !== null);
    const units = graded.reduce((n, r) => n + r.units, 0);
    const gwa = units ? graded.reduce((n, r) => n + r.grade * r.units, 0) / units : null;
    res.json({ student: studentDto(me), enrollments: rows, gwa: gwa === null ? null : Math.round(gwa * 1000) / 1000 });
  }));
  app.use('/api/student', student);

  // ---------- admin portal ----------
  const admin = express.Router();
  admin.use(auth, only('admin'));

  admin.get('/students', wrap((req, res) => {
    const q = `%${clean(req.query.q, 40)}%`;
    const rows = db.prepare(
      `SELECT s.*, u.username, u.locked_until FROM students s JOIN users u ON u.id = s.user_id
        WHERE s.student_no LIKE ? OR s.first_name LIKE ? OR s.last_name LIKE ? OR u.username LIKE ?
        ORDER BY s.last_name, s.first_name LIMIT 200`).all(q, q, q, q);
    res.json(rows.map((r) => ({ ...studentDto(r), username: r.username, locked: r.locked_until > Date.now() })));
  }));

  admin.post('/students', wrap((req, res) => {
    const b = req.body || {};
    const username = clean(b.username, 20), first = clean(b.firstName, 60), last = clean(b.lastName, 60);
    const course = clean(b.course, 60), email = clean(b.email, 100), year = Number(b.yearLevel);
    if (!USERNAME_RE.test(username)) throw bad('Username must be 4-20 letters, numbers or underscores.');
    if (!NAME_RE.test(first) || !NAME_RE.test(last)) throw bad('Enter a valid first and last name.');
    if (!course) throw bad('Course is required.');
    if (!Number.isInteger(year) || year < 1 || year > 6) throw bad('Year level must be 1 to 6.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email looks invalid.');
    const problems = S.passwordProblems(b.password, username);
    if (problems.length) throw bad('Password needs: ' + problems.join('; ') + '.');
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new HttpError(409, 'That username is taken.');

    const yr = new Date().getFullYear();
    const n = db.prepare('SELECT COUNT(*) AS n FROM students').get().n + 1;
    const studentNo = `${yr}-${String(n).padStart(5, '0')}`;
    let id;
    db.exec('BEGIN');
    try {
      const u = db.prepare('INSERT INTO users (username, password_hash, role, created_at) VALUES (?,?,?,?)')
        .run(username, S.hashPassword(b.password), 'student', Date.now());
      id = Number(db.prepare('INSERT INTO students (user_id, student_no, first_name, last_name, course, year_level, email) VALUES (?,?,?,?,?,?,?)')
        .run(u.lastInsertRowid, studentNo, first, last, course, year, email).lastInsertRowid);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    S.logAudit(db, req.user.username, 'STUDENT_CREATED', `${studentNo} @${username}`);
    res.status(201).json({ id, studentNo });
  }));

  admin.put('/students/:id', wrap((req, res) => {
    const id = Number(req.params.id);
    const cur = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!cur) throw new HttpError(404, 'Student not found.');
    const b = req.body || {};
    const first = clean(b.firstName ?? cur.first_name, 60), last = clean(b.lastName ?? cur.last_name, 60);
    const course = clean(b.course ?? cur.course, 60), email = clean(b.email ?? cur.email, 100);
    const year = Number(b.yearLevel ?? cur.year_level);
    if (!NAME_RE.test(first) || !NAME_RE.test(last)) throw bad('Enter a valid first and last name.');
    if (!course) throw bad('Course is required.');
    if (!Number.isInteger(year) || year < 1 || year > 6) throw bad('Year level must be 1 to 6.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Email looks invalid.');
    db.prepare('UPDATE students SET first_name=?, last_name=?, course=?, year_level=?, email=? WHERE id=?').run(first, last, course, year, email, id);
    S.logAudit(db, req.user.username, 'STUDENT_UPDATED', cur.student_no);
    res.json({ ok: true });
  }));

  admin.delete('/students/:id', wrap((req, res) => {
    const cur = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(req.params.id));
    if (!cur) throw new HttpError(404, 'Student not found.');
    db.prepare('DELETE FROM users WHERE id = ?').run(cur.user_id); // cascades to the student and enrollments
    S.logAudit(db, req.user.username, 'STUDENT_DELETED', cur.student_no, 'warn');
    res.json({ ok: true });
  }));

  admin.post('/students/:id/unlock', wrap((req, res) => {
    const cur = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(req.params.id));
    if (!cur) throw new HttpError(404, 'Student not found.');
    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(cur.user_id);
    S.logAudit(db, req.user.username, 'USER_UNLOCKED', cur.student_no);
    res.json({ ok: true });
  }));

  admin.post('/students/:id/reset-password', wrap((req, res) => {
    const cur = db.prepare('SELECT s.student_no, u.id AS uid, u.username FROM students s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(Number(req.params.id));
    if (!cur) throw new HttpError(404, 'Student not found.');
    const problems = S.passwordProblems(req.body?.password, cur.username);
    if (problems.length) throw bad('Password needs: ' + problems.join('; ') + '.');
    db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = 0 WHERE id = ?').run(S.hashPassword(req.body.password), cur.uid);
    S.logAudit(db, req.user.username, 'PASSWORD_RESET', cur.student_no, 'warn');
    res.json({ ok: true });
  }));

  admin.get('/subjects', wrap((req, res) => {
    res.json(db.prepare('SELECT id, code, title, units FROM subjects ORDER BY code').all());
  }));
  admin.post('/subjects', wrap((req, res) => {
    const code = clean(req.body?.code, 20), title = clean(req.body?.title, 100), units = Number(req.body?.units);
    if (!/^[A-Za-z0-9 -]{2,20}$/.test(code)) throw bad('Subject code must be 2-20 letters, numbers, spaces or dashes.');
    if (title.length < 2) throw bad('Title is required.');
    if (!Number.isInteger(units) || units < 1 || units > 6) throw bad('Units must be 1 to 6.');
    if (db.prepare('SELECT 1 FROM subjects WHERE code = ?').get(code)) throw new HttpError(409, 'That subject code exists.');
    const r = db.prepare('INSERT INTO subjects (code, title, units) VALUES (?,?,?)').run(code, title, units);
    S.logAudit(db, req.user.username, 'SUBJECT_CREATED', code);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));
  admin.delete('/subjects/:id', wrap((req, res) => {
    const cur = db.prepare('SELECT * FROM subjects WHERE id = ?').get(Number(req.params.id));
    if (!cur) throw new HttpError(404, 'Subject not found.');
    if (db.prepare('SELECT 1 FROM enrollments WHERE subject_id = ?').get(cur.id)) throw new HttpError(409, 'Students are enrolled in this subject.');
    db.prepare('DELETE FROM subjects WHERE id = ?').run(cur.id);
    S.logAudit(db, req.user.username, 'SUBJECT_DELETED', cur.code, 'warn');
    res.json({ ok: true });
  }));

  admin.get('/students/:id/enrollments', wrap((req, res) => {
    const s = db.prepare('SELECT * FROM students WHERE id = ?').get(Number(req.params.id));
    if (!s) throw new HttpError(404, 'Student not found.');
    res.json({ student: studentDto(s), enrollments: enrollmentRows(s.id) });
  }));
  admin.post('/enrollments', wrap((req, res) => {
    const studentId = Number(req.body?.studentId), subjectId = Number(req.body?.subjectId), term = clean(req.body?.term, 20);
    if (!TERM_RE.test(term)) throw bad('Term must look like "2026-2027 1st" (1st, 2nd or Summer).');
    const s = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId);
    const sub = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId);
    if (!s || !sub) throw new HttpError(404, 'Student or subject not found.');
    try {
      const r = db.prepare('INSERT INTO enrollments (student_id, subject_id, term) VALUES (?,?,?)').run(studentId, subjectId, term);
      S.logAudit(db, req.user.username, 'ENROLLED', `${s.student_no} in ${sub.code} (${term})`);
      res.status(201).json({ id: Number(r.lastInsertRowid) });
    } catch (e) {
      if (/UNIQUE/.test(e.message)) throw new HttpError(409, 'Already enrolled in that subject for that term.');
      throw e;
    }
  }));
  admin.delete('/enrollments/:id', wrap((req, res) => {
    const e = db.prepare('SELECT e.id, s.student_no, sub.code FROM enrollments e JOIN students s ON s.id=e.student_id JOIN subjects sub ON sub.id=e.subject_id WHERE e.id = ?').get(Number(req.params.id));
    if (!e) throw new HttpError(404, 'Enrollment not found.');
    db.prepare('DELETE FROM enrollments WHERE id = ?').run(e.id);
    S.logAudit(db, req.user.username, 'UNENROLLED', `${e.student_no} from ${e.code}`, 'warn');
    res.json({ ok: true });
  }));
  admin.put('/enrollments/:id/grade', wrap((req, res) => {
    const g = req.body?.grade === '' ? null : req.body?.grade;
    if (!GRADE_OK(g === undefined ? NaN : g)) throw bad('Grade must be 1.0 to 5.0 in steps of 0.25, or empty to clear.');
    const e = db.prepare('SELECT e.id, e.grade, s.student_no, sub.code FROM enrollments e JOIN students s ON s.id=e.student_id JOIN subjects sub ON sub.id=e.subject_id WHERE e.id = ?').get(Number(req.params.id));
    if (!e) throw new HttpError(404, 'Enrollment not found.');
    db.prepare('UPDATE enrollments SET grade = ? WHERE id = ?').run(g, e.id);
    S.logAudit(db, req.user.username, 'GRADE_CHANGED', `${e.student_no} ${e.code}: ${e.grade ?? 'none'} -> ${g ?? 'none'}`, 'warn');
    res.json({ ok: true });
  }));

  admin.get('/audit', wrap((req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const alertsOnly = req.query.alerts === '1';
    res.json(db.prepare(`SELECT id, ts, actor, action, details, severity FROM audit_log ${alertsOnly ? "WHERE severity = 'alert'" : ''} ORDER BY id DESC LIMIT ?`).all(limit));
  }));
  admin.get('/audit/verify', wrap((req, res) => res.json(S.verifyAuditChain(db))));
  app.use('/api/admin', admin);

  app.use('/api', (req, res, next) => next(new HttpError(404, 'Not found.')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  });
  return app;
}
