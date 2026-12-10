import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import * as S from '../security.js';

let server, base, db;
const call = async (method, path, { token, body } = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const login = async (u, p) => (await call('POST', '/api/login', { body: { username: u, password: p } }));

before(async () => {
  db = openDb(':memory:');
  const mk = (u, p, role) => Number(db.prepare('INSERT INTO users (username,password_hash,role,created_at) VALUES (?,?,?,?)').run(u, S.hashPassword(p), role, Date.now()).lastInsertRowid);
  mk('admin', 'Admin#2026', 'admin');
  const stu = (u, p, no, f, l) => Number(db.prepare('INSERT INTO students (user_id,student_no,first_name,last_name,course,year_level) VALUES (?,?,?,?,?,?)').run(mk(u, p, 'student'), no, f, l, 'BSIT', 3).lastInsertRowid);
  const maria = stu('maria01', 'Maria#2026', '2026-00001', 'Maria', 'Santos');
  const juan = stu('juan02', 'Juan#2026x', '2026-00002', 'Juan', 'Cruz');
  const sub = Number(db.prepare("INSERT INTO subjects (code,title,units) VALUES ('IT311','IAS',3)").run().lastInsertRowid);
  const sub2 = Number(db.prepare("INSERT INTO subjects (code,title,units) VALUES ('IT312','SI',1)").run().lastInsertRowid);
  db.prepare("INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)").run(maria, sub, '2026-2027 1st', 1.0);
  db.prepare("INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)").run(maria, sub2, '2026-2027 1st', 2.0);
  db.prepare("INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)").run(juan, sub, '2026-2027 1st', 5.0);
  server = createApp(db).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('passwords are stored salted and hashed', () => {
  const rows = db.prepare('SELECT password_hash FROM users').all();
  assert.ok(rows.every((r) => r.password_hash.startsWith('scrypt$')));
  assert.notEqual(rows[0].password_hash.split('$')[1], rows[1].password_hash.split('$')[1]);
  assert.ok(!JSON.stringify(rows).includes('Maria#2026'));
});

test('login works, wrong password and unknown user are rejected', async () => {
  assert.equal((await login('maria01', 'Maria#2026')).status, 200);
  assert.equal((await login('MARIA01', 'Maria#2026')).status, 200); // case-insensitive username
  assert.equal((await login('maria01', 'nope')).status, 401);
  assert.equal((await login('ghost', 'Whatever#1')).status, 401);
});

test('protected routes need a valid token', async () => {
  assert.equal((await call('GET', '/api/me')).status, 401);
  assert.equal((await call('GET', '/api/me', { token: 'garbage' })).status, 401);
});

test('a student sees only their own records and GWA is unit-weighted', async () => {
  const t = (await login('maria01', 'Maria#2026')).body.token;
  const r = await call('GET', '/api/student/enrollments', { token: t });
  assert.equal(r.status, 200);
  assert.equal(r.body.student.studentNo, '2026-00001');
  assert.equal(r.body.enrollments.length, 2);
  assert.ok(r.body.enrollments.every((e) => e.code !== undefined));
  assert.equal(r.body.gwa, 1.25); // (1.0*3 + 2.0*1) / 4
  const j = (await login('juan02', 'Juan#2026x')).body.token;
  const jr = await call('GET', '/api/student/enrollments', { token: j });
  assert.equal(jr.body.student.studentNo, '2026-00002');
  assert.equal(jr.body.enrollments.length, 1);
  assert.equal(jr.body.enrollments[0].grade, 5);
});

test('students are blocked from every admin endpoint', async () => {
  const t = (await login('maria01', 'Maria#2026')).body.token;
  for (const [m, p, b] of [['GET', '/api/admin/students'], ['GET', '/api/admin/audit'], ['GET', '/api/admin/subjects'],
    ['PUT', '/api/admin/enrollments/1/grade', { grade: 1 }], ['DELETE', '/api/admin/students/2'], ['POST', '/api/admin/students/2/reset-password', { password: 'Hack#12345' }]]) {
    assert.equal((await call(m, p, { token: t, body: b })).status, 403, `${m} ${p}`);
  }
  assert.equal(db.prepare("SELECT grade FROM enrollments WHERE id = 1").get().grade, 1.0); // untouched
  const admin = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('GET', '/api/student/enrollments', { token: admin })).status, 403); // admin is not a student
});

test('admin creates a student with rule-checked password and validated input', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  const ok = { username: 'pedro04', password: 'Pedro#2026x', firstName: 'Pedro', lastName: 'Lim', course: 'BSIT', yearLevel: 1, email: 'p@x.com' };
  assert.equal((await call('POST', '/api/admin/students', { token: t, body: { ...ok, password: 'weak' } })).status, 400);
  assert.equal((await call('POST', '/api/admin/students', { token: t, body: { ...ok, username: "x'; DROP TABLE users;--" } })).status, 400);
  assert.equal((await call('POST', '/api/admin/students', { token: t, body: { ...ok, yearLevel: 9 } })).status, 400);
  const created = await call('POST', '/api/admin/students', { token: t, body: ok });
  assert.equal(created.status, 201);
  assert.match(created.body.studentNo, /^\d{4}-\d{5}$/);
  assert.equal((await call('POST', '/api/admin/students', { token: t, body: ok })).status, 409);
  assert.equal((await login('pedro04', 'Pedro#2026x')).status, 200);
});

test('SQL injection in search and login does not break anything', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  const r = await call('GET', "/api/admin/students?q=' OR '1'='1", { token: t });
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 0);
  assert.equal((await login("' OR '1'='1", 'x')).status, 401);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM users').get().n >= 3);
});

test('grade changes are validated and logged with old and new value', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('PUT', '/api/admin/enrollments/1/grade', { token: t, body: { grade: 7 } })).status, 400);
  assert.equal((await call('PUT', '/api/admin/enrollments/1/grade', { token: t, body: { grade: 1.3 } })).status, 400);
  assert.equal((await call('PUT', '/api/admin/enrollments/1/grade', { token: t, body: { grade: 1.5 } })).status, 200);
  const log = (await call('GET', '/api/admin/audit?limit=5', { token: t })).body;
  assert.ok(log.some((l) => l.action === 'GRADE_CHANGED' && l.details.includes('1 -> 1.5') && l.actor === 'admin'));
});

test('enrollment rules: duplicate and bad term are rejected', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('POST', '/api/admin/enrollments', { token: t, body: { studentId: 1, subjectId: 1, term: '2026-2027 1st' } })).status, 409);
  assert.equal((await call('POST', '/api/admin/enrollments', { token: t, body: { studentId: 1, subjectId: 1, term: 'next year' } })).status, 400);
  assert.equal((await call('POST', '/api/admin/enrollments', { token: t, body: { studentId: 2, subjectId: 2, term: '2026-2027 1st' } })).status, 201);
});

test('account locks after 5 failures, blocks the right password, admin can unlock', async () => {
  for (let i = 0; i < 4; i++) assert.equal((await login('juan02', 'bad')).status, 401);
  assert.equal((await login('juan02', 'bad')).status, 423);
  assert.equal((await login('juan02', 'Juan#2026x')).status, 423);
  const t = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('POST', '/api/admin/students/2/unlock', { token: t })).status, 200);
  assert.equal((await login('juan02', 'Juan#2026x')).status, 200);
});

test('password change needs the current password and enforces the rules', async () => {
  const t = (await login('maria01', 'Maria#2026')).body.token;
  assert.equal((await call('POST', '/api/me/password', { token: t, body: { current: 'wrong', next: 'Newpass#2026' } })).status, 401);
  assert.equal((await call('POST', '/api/me/password', { token: t, body: { current: 'Maria#2026', next: 'short' } })).status, 400);
  assert.equal((await call('POST', '/api/me/password', { token: t, body: { current: 'Maria#2026', next: 'Newpass#2026' } })).status, 200);
  assert.equal((await login('maria01', 'Maria#2026')).status, 401);
  assert.equal((await login('maria01', 'Newpass#2026')).status, 200);
});

test('deleted accounts lose access immediately and audit chain detects tampering', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  const pt = (await login('pedro04', 'Pedro#2026x')).body.token;
  const list = (await call('GET', '/api/admin/students?q=pedro', { token: t })).body;
  assert.equal((await call('DELETE', `/api/admin/students/${list[0].id}`, { token: t })).status, 200);
  assert.equal((await call('GET', '/api/me', { token: pt })).status, 401);
  assert.equal((await call('GET', '/api/admin/audit/verify', { token: t })).body.ok, true);
  db.prepare("UPDATE audit_log SET details = 'edited' WHERE id = 3").run();
  assert.equal((await call('GET', '/api/admin/audit/verify', { token: t })).body.ok, false);
});
