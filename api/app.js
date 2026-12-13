// The SIS API. Every rule that matters is enforced here on the server, never only in the UI.
import express from 'express';
import * as S from './security.js';
import { createBackup, listBackups, restoreBackup } from './backup.js';

const GRADE_OK = (g) => g === null || (typeof g === 'number' && g >= 1 && g <= 5 && Math.round(g * 4) === g * 4);
const clean = (v, max = 100) => String(v ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, max);
const USERNAME_RE = /^[A-Za-z0-9_]{4,20}$/;
const NAME_RE = /^[A-Za-zÑñ][A-Za-zÑñ .'-]{0,59}$/;
const TERM_RE = /^\d{4}-\d{4} (1st|2nd|Summer)$/; // e.g. "2026-2027 1st"
const PHONE_RE = /^(\+639|09)\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEXES = ['', 'Male', 'Female'];
const STATUSES = ['Active', 'Inactive', 'On leave', 'Graduated', 'Dropped'];
const remarkOf = (g) => (g === null || g === undefined ? 'No grade' : g <= 3 ? 'Passed' : g >= 5 ? 'Failed' : 'Conditional');
// CSV cells: quote, and stop spreadsheet formula injection (=, +, -, @ at the start).
const csvCell = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (m) => new HttpError(400, m);

// Intrusion detection: patterns that look like SQL injection or script injection.
// The app is safe against them anyway (parameterized SQL); this only raises an alert.
const SUSPICIOUS = /(\bunion\b[\s\S]*\bselect\b|'\s*or\s*'|\bor\s+\d+\s*=\s*\d+|--|\/\*|;\s*(drop|delete|insert|update|alter)\b|<\s*script|\bsleep\s*\()/i;
const SKIP_SCAN = new Set(['password', 'current', 'next']); // passwords may contain anything

export function createApp(db, { ipMaxFails = 10, ipWindowMs = 10 * 60 * 1000, ipBlockMs = 15 * 60 * 1000 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.disable('x-powered-by');
  app.use((req, res, next) => { // security headers; API answers are never cached (they hold personal data)
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' });
    next();
  });
  app.use(express.json({ limit: '50kb' }));
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    next();
  });

  // ---------- intrusion alert: suspicious input + brute force from one device ----------
  const ipOf = (req) => (req.ip || req.socket?.remoteAddress || 'unknown').replace(/^::ffff:/, '');
  app.use((req, res, next) => {
    const fields = { ...(req.query || {}), ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    for (const [k, v] of Object.entries(fields)) {
      if (!SKIP_SCAN.has(k) && typeof v === 'string' && SUSPICIOUS.test(v)) {
        S.logAudit(db, `ip:${ipOf(req)}`, 'INTRUSION_ALERT', `suspicious input in "${k}" on ${req.method} ${req.path}: ${v.slice(0, 80)}`, 'alert');
        break;
      }
    }
    next();
  });
  const ipFails = new Map(); // ip -> { times: [...], blockedUntil }
  const ipBlocked = (ip) => (ipFails.get(ip)?.blockedUntil || 0) > Date.now();
  const ipFailed = (ip) => {
    const now = Date.now();
    const rec = ipFails.get(ip) || { times: [], blockedUntil: 0 };
    rec.times = rec.times.filter((t) => now - t < ipWindowMs).concat(now);
    if (rec.times.length >= ipMaxFails) {
      rec.blockedUntil = now + ipBlockMs; rec.times = [];
      S.logAudit(db, `ip:${ip}`, 'INTRUSION_ALERT', `possible brute-force attack: ${ipMaxFails} failed logins from ${ip}; device blocked ${ipBlockMs / 60000} min`, 'alert');
    }
    ipFails.set(ip, rec);
  };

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
  const only = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      S.logAudit(db, req.user.username, 'ACCESS_DENIED', `${req.method} ${req.originalUrl.split('?')[0]} needs ${roles.join(' or ')} (is ${req.user.role})`, 'alert');
      return next(new HttpError(403, 'Access denied.'));
    }
    next();
  };

  const studentOf = (userId) => db.prepare('SELECT * FROM students WHERE user_id = ?').get(userId);
  const studentDto = (s) => s && ({
    id: s.id, studentNo: s.student_no, firstName: s.first_name, middleName: s.middle_name || '', lastName: s.last_name,
    course: s.course, yearLevel: s.year_level, status: s.status || 'Active', sex: s.sex || '', birthdate: s.birthdate || '',
    email: S.decryptText(s.email), contactNo: S.decryptText(s.contact_no), address: S.decryptText(s.address),
    guardianName: s.guardian_name || '', guardianContact: S.decryptText(s.guardian_contact),
  });
  // Validates the profile fields shared by "add student", "edit student" and "edit my profile".
  // `cur` is the current DTO (for partial updates). `self` limits what a student can change.
  function profileFrom(b, cur = {}, self = false) {
    const pick = (k, max) => clean(b[k] ?? cur[k] ?? '', max);
    const f = {
      email: pick('email', 100), contactNo: pick('contactNo', 13).replace(/[\s-]/g, ''), address: pick('address', 200),
      guardianName: pick('guardianName', 60), guardianContact: pick('guardianContact', 13).replace(/[\s-]/g, ''),
    };
    if (f.email && !EMAIL_RE.test(f.email)) throw bad('Email looks invalid.');
    if (f.contactNo && !PHONE_RE.test(f.contactNo)) throw bad('Contact number must look like 09171234567.');
    if (f.guardianContact && !PHONE_RE.test(f.guardianContact)) throw bad('Guardian contact must look like 09171234567.');
    if (f.guardianName && !NAME_RE.test(f.guardianName)) throw bad('Enter a valid guardian name.');
    if (self) return f;
    Object.assign(f, {
      firstName: pick('firstName', 60), middleName: pick('middleName', 60), lastName: pick('lastName', 60), course: pick('course', 60).toUpperCase(),
      yearLevel: Number(b.yearLevel ?? cur.yearLevel), sex: pick('sex', 10), birthdate: pick('birthdate', 10), status: pick('status', 12) || 'Active',
    });
    if (!NAME_RE.test(f.firstName) || !NAME_RE.test(f.lastName) || (f.middleName && !NAME_RE.test(f.middleName))) throw bad('Enter a valid first, middle and last name.');
    if (!/^[A-Z0-9 -]{2,20}$/.test(f.course)) throw bad('Course/program is required, e.g. BSIT.');
    if (!Number.isInteger(f.yearLevel) || f.yearLevel < 1 || f.yearLevel > 6) throw bad('Year level must be 1 to 6.');
    if (!SEXES.includes(f.sex)) throw bad('Sex must be Male or Female.');
    if (!STATUSES.includes(f.status)) throw bad('Invalid status.');
    if (f.birthdate) {
      const d = new Date(f.birthdate + 'T00:00:00Z');
      const age = (Date.now() - d) / 31557600000;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.birthdate) || Number.isNaN(+d) || age < 10 || age > 100) throw bad('Enter a valid birthdate.');
    }
    return f;
  }
  const profileSql = (f) => [f.email, f.contactNo, f.address, f.guardianName, f.guardianContact].map((v, i) => (i === 3 ? v : S.encryptText(v)));
  function gradeSummary(rows) {
    rows = rows.map((r) => ({ ...r, remark: remarkOf(r.grade) }));
    const graded = rows.filter((r) => r.grade !== null);
    const units = graded.reduce((n, r) => n + r.units, 0);
    const gwa = units ? graded.reduce((n, r) => n + r.grade * r.units, 0) / units : null;
    const earned = graded.filter((r) => r.grade <= 3).reduce((n, r) => n + r.units, 0);
    return { enrollments: rows, gwa: gwa === null ? null : Math.round(gwa * 1000) / 1000, unitsEarned: earned };
  }
  const enrollmentRows = (studentId) => db.prepare(
    `SELECT e.id, e.term, e.grade, s.code, s.title, s.units
       FROM enrollments e JOIN subjects s ON s.id = e.subject_id
      WHERE e.student_id = ? ORDER BY e.term, s.code`).all(studentId);

  // ---------- login (hashed passwords, lockout, audit) ----------
  app.post('/api/login', wrap((req, res) => {
    const username = clean(req.body?.username, 40);
    const password = String(req.body?.password ?? '');
    if (!username || !password) throw bad('Enter your username and password.');
    const ip = ipOf(req);
    if (ipBlocked(ip)) {
      S.logAudit(db, username, 'LOGIN_BLOCKED_IP', `blocked device ${ip}`, 'warn');
      throw new HttpError(429, 'Too many failed logins from this device. Try again later.');
    }

    const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!row) {
      S.verifyPassword(password, 'scrypt$00$00'); // keep timing similar for unknown users
      S.logAudit(db, username, 'LOGIN_FAILED', `unknown username from ${ip}`, 'warn');
      ipFailed(ip);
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
      ipFailed(ip);
      if (attempts >= S.MAX_ATTEMPTS) {
        db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(attempts, now + S.LOCK_MS, row.id);
        S.logAudit(db, row.username, 'ACCOUNT_LOCKED', `locked after ${attempts} failed logins`, 'alert');
        throw new HttpError(423, 'Too many failed attempts. Account locked for 15 minutes.');
      }
      db.prepare('UPDATE users SET failed_attempts = ? WHERE id = ?').run(attempts, row.id);
      S.logAudit(db, row.username, 'LOGIN_FAILED', `attempt ${attempts} of ${S.MAX_ATTEMPTS} from ${ip}`, attempts >= 3 ? 'alert' : 'warn');
      throw new HttpError(401, 'Invalid username or password.');
    }
    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(row.id);
    S.logAudit(db, row.username, 'LOGIN_SUCCESS', `role=${row.role}`);
    res.json({ token: S.signToken(row), user: { id: row.id, username: row.username, role: row.role } });
  }));

  app.get('/api/me', auth, wrap((req, res) => {
    res.json({ user: req.user, student: studentDto(studentOf(req.user.id)) || null });
  }));

  app.post('/api/logout', auth, wrap((req, res) => {
    S.logAudit(db, req.user.username, 'LOGOUT', '');
    res.json({ ok: true });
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

  app.get('/api/announcements', auth, wrap((req, res) => {
    res.json(db.prepare('SELECT id, title, body, author, created_at AS createdAt FROM announcements ORDER BY id DESC LIMIT 20').all());
  }));

  // ---------- student portal: a student can only ever see their OWN records ----------
  // There is no student id in these URLs: the student is found from the logged-in account.
  const student = express.Router();
  student.use(auth, only('student'));
  student.get('/enrollments', wrap((req, res) => {
    const me = studentOf(req.user.id);
    if (!me) throw new HttpError(404, 'No student record is linked to this account.');
    res.json({ student: studentDto(me), ...gradeSummary(enrollmentRows(me.id)) });
  }));
  // The student's own account activity (sign-ins, profile and password changes), newest first.
  student.get('/activity', wrap((req, res) => {
    res.json(db.prepare('SELECT id, ts, action, details, severity FROM audit_log WHERE actor = ? ORDER BY id DESC LIMIT 50').all(req.user.username));
  }));
  student.put('/profile', wrap((req, res) => {
    const me = studentOf(req.user.id);
    if (!me) throw new HttpError(404, 'No student record is linked to this account.');
    const f = profileFrom(req.body || {}, studentDto(me), true);
    db.prepare('UPDATE students SET email=?, contact_no=?, address=?, guardian_name=?, guardian_contact=? WHERE id=?').run(...profileSql(f), me.id);
    S.logAudit(db, req.user.username, 'PROFILE_UPDATED', me.student_no);
    res.json({ ok: true });
  }));
  app.use('/api/student', student);

  // ---------- admin + staff portal ----------
  // Staff (registrar): view students, enroll, encode grades, unlock students.
  // Admin only: create/edit/delete students, reset passwords, subjects, staff accounts, audit log, alerts, backups.
  const admin = express.Router();
  admin.use(auth, only('admin', 'staff'));
  const A = only('admin');

  const listStudents = (query) => {
    const q = `%${clean(query.q, 40)}%`;
    const where = ['(s.student_no LIKE ? OR s.first_name LIKE ? OR s.last_name LIKE ? OR u.username LIKE ?)'];
    const args = [q, q, q, q];
    if (query.course) { where.push('s.course = ?'); args.push(clean(query.course, 20)); }
    if (query.year) { where.push('s.year_level = ?'); args.push(Number(query.year)); }
    if (query.status) { where.push('s.status = ?'); args.push(clean(query.status, 12)); }
    return db.prepare(`SELECT s.*, u.username, u.locked_until FROM students s JOIN users u ON u.id = s.user_id
      WHERE ${where.join(' AND ')} ORDER BY s.last_name, s.first_name LIMIT 1000`).all(...args)
      .map((r) => ({ ...studentDto(r), username: r.username, locked: r.locked_until > Date.now() }));
  };
  admin.get('/students', wrap((req, res) => res.json(listStudents(req.query))));
  admin.get('/students.csv', A, wrap((req, res) => {
    const rows = listStudents(req.query);
    const cols = [['studentNo', 'Student No.'], ['lastName', 'Last name'], ['firstName', 'First name'], ['middleName', 'Middle name'], ['course', 'Course'],
      ['yearLevel', 'Year'], ['status', 'Status'], ['sex', 'Sex'], ['birthdate', 'Birthdate'], ['email', 'Email'], ['contactNo', 'Contact no.']];
    const csv = [cols.map((c) => csvCell(c[1])).join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c[0]])).join(','))].join('\r\n');
    S.logAudit(db, req.user.username, 'DATA_EXPORTED', `student list CSV (${rows.length} rows)`, 'warn');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="students.csv"' }).send('\uFEFF' + csv);
  }));
  admin.get('/meta', wrap((req, res) => {
    res.json({
      courses: db.prepare('SELECT DISTINCT course FROM students ORDER BY course').all().map((r) => r.course),
      terms: db.prepare('SELECT DISTINCT term FROM enrollments ORDER BY term DESC').all().map((r) => r.term),
      statuses: STATUSES,
    });
  }));

  admin.post('/students', A, wrap((req, res) => {
    const b = req.body || {};
    const username = clean(b.username, 20);
    if (!USERNAME_RE.test(username)) throw bad('Username must be 4-20 letters, numbers or underscores.');
    const f = profileFrom(b);
    const problems = S.passwordProblems(b.password, username);
    if (problems.length) throw bad('Password needs: ' + problems.join('; ') + '.');
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new HttpError(409, 'That username is taken.');

    const yr = new Date().getFullYear();
    const last = db.prepare("SELECT MAX(CAST(substr(student_no, 6) AS INTEGER)) AS n FROM students WHERE student_no LIKE ?").get(`${yr}-%`).n || 0;
    const studentNo = `${yr}-${String(last + 1).padStart(5, '0')}`;
    let id;
    db.exec('BEGIN');
    try {
      const u = db.prepare('INSERT INTO users (username, password_hash, role, created_at) VALUES (?,?,?,?)')
        .run(username, S.hashPassword(b.password), 'student', Date.now());
      id = Number(db.prepare(`INSERT INTO students (user_id, student_no, first_name, middle_name, last_name, course, year_level, sex, birthdate, status,
          email, contact_no, address, guardian_name, guardian_contact) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(u.lastInsertRowid, studentNo, f.firstName, f.middleName, f.lastName, f.course, f.yearLevel, f.sex, f.birthdate, f.status, ...profileSql(f)).lastInsertRowid);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    S.logAudit(db, req.user.username, 'STUDENT_CREATED', `${studentNo} @${username}`);
    res.status(201).json({ id, studentNo });
  }));

  admin.put('/students/:id', A, wrap((req, res) => {
    const id = Number(req.params.id);
    const cur = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!cur) throw new HttpError(404, 'Student not found.');
    const f = profileFrom(req.body || {}, studentDto(cur));
    db.prepare(`UPDATE students SET first_name=?, middle_name=?, last_name=?, course=?, year_level=?, sex=?, birthdate=?, status=?,
        email=?, contact_no=?, address=?, guardian_name=?, guardian_contact=? WHERE id=?`)
      .run(f.firstName, f.middleName, f.lastName, f.course, f.yearLevel, f.sex, f.birthdate, f.status, ...profileSql(f), id);
    S.logAudit(db, req.user.username, 'STUDENT_UPDATED', cur.student_no);
    res.json({ ok: true });
  }));

  admin.delete('/students/:id', A, wrap((req, res) => {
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

  admin.post('/students/:id/reset-password', A, wrap((req, res) => {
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
  admin.post('/subjects', A, wrap((req, res) => {
    const code = clean(req.body?.code, 20), title = clean(req.body?.title, 100), units = Number(req.body?.units);
    if (!/^[A-Za-z0-9 -]{2,20}$/.test(code)) throw bad('Subject code must be 2-20 letters, numbers, spaces or dashes.');
    if (title.length < 2) throw bad('Title is required.');
    if (!Number.isInteger(units) || units < 1 || units > 6) throw bad('Units must be 1 to 6.');
    if (db.prepare('SELECT 1 FROM subjects WHERE code = ?').get(code)) throw new HttpError(409, 'That subject code exists.');
    const r = db.prepare('INSERT INTO subjects (code, title, units) VALUES (?,?,?)').run(code, title, units);
    S.logAudit(db, req.user.username, 'SUBJECT_CREATED', code);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));
  admin.delete('/subjects/:id', A, wrap((req, res) => {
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
    const acct = db.prepare('SELECT username FROM users WHERE id = ?').get(s.user_id);
    res.json({ student: { ...studentDto(s), username: acct?.username }, ...gradeSummary(enrollmentRows(s.id)) });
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

  admin.get('/audit', A, wrap((req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
    const alertsOnly = req.query.alerts === '1';
    res.json(db.prepare(`SELECT id, ts, actor, action, details, severity FROM audit_log ${alertsOnly ? "WHERE severity = 'alert'" : ''} ORDER BY id DESC LIMIT ?`).all(limit));
  }));
  admin.get('/audit/verify', A, wrap((req, res) => res.json(S.verifyAuditChain(db))));

  // ---------- dashboard ----------
  admin.get('/dashboard', wrap((req, res) => {
    const one = (sql, ...a) => db.prepare(sql).get(...a).n;
    const term = db.prepare('SELECT term FROM enrollments ORDER BY term DESC LIMIT 1').get()?.term || null;
    res.json({
      term,
      students: one('SELECT COUNT(*) AS n FROM students'),
      active: one("SELECT COUNT(*) AS n FROM students WHERE status = 'Active'"),
      subjects: one('SELECT COUNT(*) AS n FROM subjects'),
      enrollments: term ? one('SELECT COUNT(*) AS n FROM enrollments WHERE term = ?', term) : 0,
      pendingGrades: term ? one('SELECT COUNT(*) AS n FROM enrollments WHERE term = ? AND grade IS NULL', term) : 0,
      staff: one("SELECT COUNT(*) AS n FROM users WHERE role = 'staff'"),
      byCourse: db.prepare('SELECT course AS label, COUNT(*) AS n FROM students GROUP BY course ORDER BY n DESC').all(),
      byYear: db.prepare('SELECT year_level AS label, COUNT(*) AS n FROM students GROUP BY year_level ORDER BY year_level').all(),
      alerts24h: req.user.role === 'admin' ? one("SELECT COUNT(*) AS n FROM audit_log WHERE severity = 'alert' AND ts > ?", Date.now() - 86400000) : null,
      recent: req.user.role === 'admin' ? db.prepare('SELECT id, ts, actor, action, details, severity FROM audit_log ORDER BY id DESC LIMIT 6').all() : [],
    });
  }));

  // ---------- classes: per subject and term, for class lists and grade encoding ----------
  admin.get('/classes', wrap((req, res) => {
    const term = clean(req.query.term, 20);
    res.json(db.prepare(`SELECT sub.id AS subjectId, sub.code, sub.title, sub.units, e.term, COUNT(*) AS enrolled, COUNT(e.grade) AS graded
      FROM enrollments e JOIN subjects sub ON sub.id = e.subject_id ${term ? 'WHERE e.term = ?' : ''}
      GROUP BY sub.id, e.term ORDER BY e.term DESC, sub.code`).all(...(term ? [term] : [])));
  }));
  admin.get('/classes/:subjectId', wrap((req, res) => {
    const term = clean(req.query.term, 20);
    if (!TERM_RE.test(term)) throw bad('Choose a term.');
    const sub = db.prepare('SELECT id, code, title, units FROM subjects WHERE id = ?').get(Number(req.params.subjectId));
    if (!sub) throw new HttpError(404, 'Subject not found.');
    const rows = db.prepare(`SELECT e.id AS enrollmentId, e.grade, s.id AS studentId, s.student_no AS studentNo, s.first_name AS firstName, s.last_name AS lastName,
      s.course, s.year_level AS yearLevel FROM enrollments e JOIN students s ON s.id = e.student_id
      WHERE e.subject_id = ? AND e.term = ? ORDER BY s.last_name, s.first_name`).all(sub.id, term);
    res.json({ subject: sub, term, students: rows.map((r) => ({ ...r, remark: remarkOf(r.grade) })) });
  }));
  admin.put('/classes/:subjectId/grades', wrap((req, res) => {
    const term = clean(req.body?.term, 20);
    const list = Array.isArray(req.body?.grades) ? req.body.grades.slice(0, 500) : [];
    const sub = db.prepare('SELECT * FROM subjects WHERE id = ?').get(Number(req.params.subjectId));
    if (!sub) throw new HttpError(404, 'Subject not found.');
    const find = db.prepare('SELECT e.id, e.grade, s.student_no FROM enrollments e JOIN students s ON s.id = e.student_id WHERE e.id = ? AND e.subject_id = ? AND e.term = ?');
    const changes = list.map((x) => {
      const g = x.grade === '' || x.grade === null ? null : Number(x.grade);
      if (!GRADE_OK(g)) throw bad('Grades must be 1.0 to 5.0 in steps of 0.25, or empty.');
      const e = find.get(Number(x.enrollmentId), sub.id, term);
      if (!e) throw bad('A student in the list is not in this class.');
      return { e, g };
    }).filter(({ e, g }) => e.grade !== g);
    db.exec('BEGIN');
    try {
      for (const { e, g } of changes) {
        db.prepare('UPDATE enrollments SET grade = ? WHERE id = ?').run(g, e.id);
        S.logAudit(db, req.user.username, 'GRADE_CHANGED', `${e.student_no} ${sub.code}: ${e.grade ?? 'none'} -> ${g ?? 'none'}`, 'warn');
      }
      db.exec('COMMIT');
    } catch (err) { db.exec('ROLLBACK'); throw err; }
    res.json({ ok: true, changed: changes.length });
  }));

  // ---------- announcements (everyone reads, admin posts) ----------
  admin.post('/announcements', A, wrap((req, res) => {
    const title = clean(req.body?.title, 120), body = String(req.body?.body ?? '').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').trim().slice(0, 2000);
    if (title.length < 3 || body.length < 3) throw bad('Enter a title and a message.');
    const r = db.prepare('INSERT INTO announcements (title, body, author, created_at) VALUES (?,?,?,?)').run(title, body, req.user.username, Date.now());
    S.logAudit(db, req.user.username, 'ANNOUNCEMENT_POSTED', title);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));
  admin.delete('/announcements/:id', A, wrap((req, res) => {
    const a = db.prepare('SELECT * FROM announcements WHERE id = ?').get(Number(req.params.id));
    if (!a) throw new HttpError(404, 'Announcement not found.');
    db.prepare('DELETE FROM announcements WHERE id = ?').run(a.id);
    S.logAudit(db, req.user.username, 'ANNOUNCEMENT_DELETED', a.title, 'warn');
    res.json({ ok: true });
  }));

  // ---------- intrusion alerts summary (admin dashboard banner) ----------
  admin.get('/alerts', A, wrap((req, res) => {
    const since = Math.max(Number(req.query.since) || 0, Date.now() - 24 * 60 * 60 * 1000);
    const count = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE severity = 'alert' AND ts > ?").get(since).n;
    const latest = db.prepare("SELECT id, ts, actor, action, details FROM audit_log WHERE severity = 'alert' AND ts > ? ORDER BY id DESC LIMIT 5").all(since);
    res.json({ count, latest });
  }));

  // ---------- staff accounts (admin only) ----------
  admin.get('/staff', A, wrap((req, res) => {
    const rows = db.prepare("SELECT id, username, locked_until, created_at FROM users WHERE role = 'staff' ORDER BY username").all();
    res.json(rows.map((r) => ({ id: r.id, username: r.username, locked: r.locked_until > Date.now(), createdAt: r.created_at })));
  }));
  admin.post('/staff', A, wrap((req, res) => {
    const username = clean(req.body?.username, 20);
    if (!USERNAME_RE.test(username)) throw bad('Username must be 4-20 letters, numbers or underscores.');
    const problems = S.passwordProblems(req.body?.password, username);
    if (problems.length) throw bad('Password needs: ' + problems.join('; ') + '.');
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new HttpError(409, 'That username is taken.');
    const r = db.prepare("INSERT INTO users (username, password_hash, role, created_at) VALUES (?,?,'staff',?)").run(username, S.hashPassword(req.body.password), Date.now());
    S.logAudit(db, req.user.username, 'STAFF_CREATED', `@${username}`);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));
  const staffRow = (id) => {
    const u = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'staff'").get(Number(id));
    if (!u) throw new HttpError(404, 'Staff account not found.');
    return u;
  };
  admin.delete('/staff/:id', A, wrap((req, res) => {
    const u = staffRow(req.params.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    S.logAudit(db, req.user.username, 'STAFF_DELETED', `@${u.username}`, 'warn');
    res.json({ ok: true });
  }));
  admin.post('/staff/:id/unlock', A, wrap((req, res) => {
    const u = staffRow(req.params.id);
    db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(u.id);
    S.logAudit(db, req.user.username, 'USER_UNLOCKED', `@${u.username}`);
    res.json({ ok: true });
  }));

  // ---------- backup and restore (admin only, AES-encrypted files) ----------
  admin.get('/backups', A, wrap((req, res) => res.json(listBackups())));
  admin.post('/backups', A, wrap((req, res) => {
    const name = createBackup(db);
    S.logAudit(db, req.user.username, 'BACKUP_CREATED', name);
    res.status(201).json({ name });
  }));
  admin.post('/backups/:name/restore', A, wrap((req, res) => {
    const problem = restoreBackup(db, req.params.name);
    if (problem) {
      S.logAudit(db, req.user.username, 'BACKUP_RESTORE_FAILED', `${clean(req.params.name, 60)}: ${problem}`, 'alert');
      throw bad(problem);
    }
    S.logAudit(db, req.user.username, 'BACKUP_RESTORED', req.params.name, 'warn');
    res.json({ ok: true });
  }));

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
