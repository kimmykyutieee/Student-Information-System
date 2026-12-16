import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sis-test-'));
process.env.SIS_KEY_FILE = path.join(TMP, 'data.key');
process.env.SIS_BACKUP_DIR = path.join(TMP, 'backups');
const {
  openDb
} = await import('../db.js');
const {
  createApp
} = await import('../app.js');
const S = await import('../security.js');
let server, base, db;
const call = async (method, path, {
  token,
  body
} = {}) => {
  const r = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? {
        Authorization: `Bearer ${token}`
      } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return {
    status: r.status,
    body: await r.json().catch(() => ({}))
  };
};
const login = async (u, p) => await call('POST', '/api/login', {
  body: {
    username: u,
    password: p
  }
});
before(async () => {
  db = openDb(':memory:');
  const mk = (u, p, role) => Number(db.prepare('INSERT INTO users (username,password_hash,role,created_at) VALUES (?,?,?,?)').run(u, S.hashPassword(p), role, Date.now()).lastInsertRowid);
  mk('admin', 'Admin#2026', 'admin');
  mk('staff01', 'Staff#2026', 'staff');
  const stu = (u, p, no, f, l) => Number(db.prepare('INSERT INTO students (user_id,student_no,first_name,last_name,course,year_level,email) VALUES (?,?,?,?,?,?,?)').run(mk(u, p, 'student'), no, f, l, 'BSIT', 3, S.encryptText(`${u}@example.com`)).lastInsertRowid);
  const maria = stu('maria01', 'Maria#2026', '2026-00001', 'Maria', 'Santos');
  const juan = stu('juan02', 'Juan#2026x', '2026-00002', 'Juan', 'Cruz');
  const sub = Number(db.prepare("INSERT INTO subjects (code,title,units) VALUES ('IT311','IAS',3)").run().lastInsertRowid);
  const sub2 = Number(db.prepare("INSERT INTO subjects (code,title,units) VALUES ('IT312','SI',1)").run().lastInsertRowid);
  db.prepare("INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)").run(maria, sub, '2026-2027 1st', 1.0);
  db.prepare("INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)").run(maria, sub2, '2026-2027 1st', 2.0);
  db.prepare("INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)").run(juan, sub, '2026-2027 1st', 5.0);
  server = createApp(db, {
    ipMaxFails: 1000
  }).listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  fs.rmSync(TMP, {
    recursive: true,
    force: true
  });
});
test('passwords are stored salted and hashed', () => {
  const rows = db.prepare('SELECT password_hash FROM users').all();
  assert.ok(rows.every(r => r.password_hash.startsWith('scrypt$')));
  assert.notEqual(rows[0].password_hash.split('$')[1], rows[1].password_hash.split('$')[1]);
  assert.ok(!JSON.stringify(rows).includes('Maria#2026'));
});
test('login works, wrong password and unknown user are rejected', async () => {
  assert.equal((await login('maria01', 'Maria#2026')).status, 200);
  assert.equal((await login('MARIA01', 'Maria#2026')).status, 200);
  assert.equal((await login('maria01', 'nope')).status, 401);
  assert.equal((await login('ghost', 'Whatever#1')).status, 401);
});
test('protected routes need a valid token', async () => {
  assert.equal((await call('GET', '/api/me')).status, 401);
  assert.equal((await call('GET', '/api/me', {
    token: 'garbage'
  })).status, 401);
});
test('a student sees only their own records and GWA is unit-weighted', async () => {
  const t = (await login('maria01', 'Maria#2026')).body.token;
  const r = await call('GET', '/api/student/enrollments', {
    token: t
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.student.studentNo, '2026-00001');
  assert.equal(r.body.enrollments.length, 2);
  assert.ok(r.body.enrollments.every(e => e.code !== undefined));
  assert.equal(r.body.gwa, 1.25);
  const j = (await login('juan02', 'Juan#2026x')).body.token;
  const jr = await call('GET', '/api/student/enrollments', {
    token: j
  });
  assert.equal(jr.body.student.studentNo, '2026-00002');
  assert.equal(jr.body.enrollments.length, 1);
  assert.equal(jr.body.enrollments[0].grade, 5);
});
test('students are blocked from every admin endpoint', async () => {
  const t = (await login('maria01', 'Maria#2026')).body.token;
  for (const [m, p, b] of [['GET', '/api/admin/students'], ['GET', '/api/admin/audit'], ['GET', '/api/admin/subjects'], ['PUT', '/api/admin/enrollments/1/grade', {
    grade: 1
  }], ['DELETE', '/api/admin/students/2'], ['POST', '/api/admin/students/2/reset-password', {
    password: 'Hack#12345'
  }]]) {
    assert.equal((await call(m, p, {
      token: t,
      body: b
    })).status, 403, `${m} ${p}`);
  }
  assert.equal(db.prepare("SELECT grade FROM enrollments WHERE id = 1").get().grade, 1.0);
  const admin = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('GET', '/api/student/enrollments', {
    token: admin
  })).status, 403);
});
test('admin creates a student with rule-checked password and validated input', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  const ok = {
    username: 'pedro04',
    password: 'Pedro#2026x',
    firstName: 'Pedro',
    lastName: 'Lim',
    course: 'BSIT',
    yearLevel: 1,
    email: 'p@x.com'
  };
  assert.equal((await call('POST', '/api/admin/students', {
    token: t,
    body: {
      ...ok,
      password: 'weak'
    }
  })).status, 400);
  assert.equal((await call('POST', '/api/admin/students', {
    token: t,
    body: {
      ...ok,
      username: "x'; DROP TABLE users;--"
    }
  })).status, 400);
  assert.equal((await call('POST', '/api/admin/students', {
    token: t,
    body: {
      ...ok,
      yearLevel: 9
    }
  })).status, 400);
  const created = await call('POST', '/api/admin/students', {
    token: t,
    body: ok
  });
  assert.equal(created.status, 201);
  assert.match(created.body.studentNo, /^\d{4}-\d{5}$/);
  assert.equal((await call('POST', '/api/admin/students', {
    token: t,
    body: ok
  })).status, 409);
  assert.equal((await login('pedro04', 'Pedro#2026x')).status, 200);
});
test('SQL injection in search and login does not break anything', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  const r = await call('GET', "/api/admin/students?q=' OR '1'='1", {
    token: t
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 0);
  assert.equal((await login("' OR '1'='1", 'x')).status, 401);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM users').get().n >= 3);
  assert.ok(db.prepare("SELECT 1 FROM audit_log WHERE action = 'INTRUSION_ALERT'").get(), 'injection attempt raised an alert');
});
test('grade changes are validated and logged with old and new value', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('PUT', '/api/admin/enrollments/1/grade', {
    token: t,
    body: {
      grade: 7
    }
  })).status, 400);
  assert.equal((await call('PUT', '/api/admin/enrollments/1/grade', {
    token: t,
    body: {
      grade: 1.3
    }
  })).status, 400);
  assert.equal((await call('PUT', '/api/admin/enrollments/1/grade', {
    token: t,
    body: {
      grade: 1.5
    }
  })).status, 200);
  const log = (await call('GET', '/api/admin/audit?limit=5', {
    token: t
  })).body;
  assert.ok(log.some(l => l.action === 'GRADE_CHANGED' && l.details.includes('1 -> 1.5') && l.actor === 'admin'));
});
test('enrollment rules: duplicate and bad term are rejected', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('POST', '/api/admin/enrollments', {
    token: t,
    body: {
      studentId: 1,
      subjectId: 1,
      term: '2026-2027 1st'
    }
  })).status, 409);
  assert.equal((await call('POST', '/api/admin/enrollments', {
    token: t,
    body: {
      studentId: 1,
      subjectId: 1,
      term: 'next year'
    }
  })).status, 400);
  assert.equal((await call('POST', '/api/admin/enrollments', {
    token: t,
    body: {
      studentId: 2,
      subjectId: 2,
      term: '2026-2027 1st'
    }
  })).status, 201);
});
test('account locks after 5 failures, blocks the right password, admin can unlock', async () => {
  for (let i = 0; i < 4; i++) assert.equal((await login('juan02', 'bad')).status, 401);
  assert.equal((await login('juan02', 'bad')).status, 423);
  assert.equal((await login('juan02', 'Juan#2026x')).status, 423);
  const t = (await login('admin', 'Admin#2026')).body.token;
  assert.equal((await call('POST', '/api/admin/students/2/unlock', {
    token: t
  })).status, 200);
  assert.equal((await login('juan02', 'Juan#2026x')).status, 200);
});
test('password change needs the current password and enforces the rules', async () => {
  const t = (await login('maria01', 'Maria#2026')).body.token;
  assert.equal((await call('POST', '/api/me/password', {
    token: t,
    body: {
      current: 'wrong',
      next: 'Newpass#2026'
    }
  })).status, 401);
  assert.equal((await call('POST', '/api/me/password', {
    token: t,
    body: {
      current: 'Maria#2026',
      next: 'short'
    }
  })).status, 400);
  assert.equal((await call('POST', '/api/me/password', {
    token: t,
    body: {
      current: 'Maria#2026',
      next: 'Newpass#2026'
    }
  })).status, 200);
  assert.equal((await login('maria01', 'Maria#2026')).status, 401);
  assert.equal((await login('maria01', 'Newpass#2026')).status, 200);
});
test('staff role: can encode grades and enroll, blocked from admin-only actions', async () => {
  const t = (await login('staff01', 'Staff#2026')).body.token;
  assert.equal((await call('GET', '/api/me', {
    token: t
  })).body.user.role, 'staff');
  assert.equal((await call('GET', '/api/admin/students', {
    token: t
  })).status, 200);
  assert.equal((await call('PUT', '/api/admin/enrollments/2/grade', {
    token: t,
    body: {
      grade: 1.75
    }
  })).status, 200);
  for (const [m, p, b] of [['GET', '/api/admin/audit'], ['GET', '/api/admin/backups'], ['POST', '/api/admin/backups'], ['GET', '/api/admin/staff'], ['DELETE', '/api/admin/students/1'], ['POST', '/api/admin/students/1/reset-password', {
    password: 'Hack#12345'
  }], ['POST', '/api/admin/subjects', {
    code: 'X1',
    title: 'X',
    units: 1
  }]]) {
    assert.equal((await call(m, p, {
      token: t,
      body: b
    })).status, 403, `${m} ${p}`);
  }
  const a = (await login('admin', 'Admin#2026')).body.token;
  const made = await call('POST', '/api/admin/staff', {
    token: a,
    body: {
      username: 'reg_ana',
      password: 'Regis#2026'
    }
  });
  assert.equal(made.status, 201);
  assert.equal((await login('reg_ana', 'Regis#2026')).status, 200);
  assert.ok((await call('GET', '/api/admin/staff', {
    token: a
  })).body.some(x => x.username === 'reg_ana'));
});
test('emails are AES-256-GCM encrypted in the database and readable through the API', async () => {
  const raw = db.prepare('SELECT email FROM students WHERE student_no = ?').get('2026-00001').email;
  assert.match(raw, /^enc:/);
  assert.ok(!raw.includes('maria01'));
  const t = (await login('admin', 'Admin#2026')).body.token;
  const r = await call('GET', '/api/admin/students/1/enrollments', {
    token: t
  });
  assert.equal(r.body.student.email, 'maria01@example.com');
  assert.notEqual(S.encryptText('same'), S.encryptText('same'));
});
test('backup is encrypted, restore brings data back, tampered backup is refused', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  const made = await call('POST', '/api/admin/backups', {
    token: t
  });
  assert.equal(made.status, 201);
  const file = path.join(process.env.SIS_BACKUP_DIR, made.body.name);
  assert.ok(!fs.readFileSync(file).includes(Buffer.from('SQLite format')), 'backup file is not plain SQLite');
  const before = db.prepare('SELECT grade FROM enrollments WHERE id = 1').get().grade;
  db.prepare('UPDATE enrollments SET grade = 5 WHERE id = 1').run();
  assert.equal((await call('POST', `/api/admin/backups/${made.body.name}/restore`, {
    token: t
  })).status, 200);
  assert.equal(db.prepare('SELECT grade FROM enrollments WHERE id = 1').get().grade, before);
  assert.ok((await call('GET', '/api/admin/backups', {
    token: t
  })).body.some(b => b.name === made.body.name));
  const bytes = fs.readFileSync(file);
  bytes[40] ^= 0xff;
  fs.writeFileSync(file, bytes);
  assert.equal((await call('POST', `/api/admin/backups/${made.body.name}/restore`, {
    token: t
  })).status, 400);
  assert.equal((await call('POST', '/api/admin/backups/..%2Fsis.db/restore', {
    token: t
  })).status, 400);
  assert.equal((await call('GET', '/api/admin/audit/verify', {
    token: t
  })).body.ok, true);
});
test('intrusion alert: brute force from one device is blocked and reported', async () => {
  const strict = createApp(db, {
    ipMaxFails: 3
  }).listen(0);
  const url = `http://127.0.0.1:${strict.address().port}/api/login`;
  const post = (u, p) => fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      username: u,
      password: p
    })
  });
  try {
    for (const u of ['nobody1', 'nobody2', 'nobody3']) assert.equal((await post(u, 'x')).status, 401);
    assert.equal((await post('admin', 'Admin#2026')).status, 429);
  } finally {
    strict.close();
  }
  const t = (await login('admin', 'Admin#2026')).body.token;
  const alerts = (await call('GET', '/api/admin/alerts', {
    token: t
  })).body;
  assert.ok(alerts.count > 0);
  assert.ok(alerts.latest.some(a => a.action === 'INTRUSION_ALERT' && a.details.includes('brute-force')));
});
test('student profile: full fields, encrypted contact data, student edits only own contact info', async () => {
  const a = (await login('admin', 'Admin#2026')).body.token;
  const made = await call('POST', '/api/admin/students', {
    token: a,
    body: {
      username: 'liza05',
      password: 'Liza#20261',
      firstName: 'Liza',
      middleName: 'May',
      lastName: 'Soberano',
      course: 'bsit',
      yearLevel: 1,
      sex: 'Female',
      birthdate: '2007-01-04',
      contactNo: '0917 555 1234',
      address: 'Carmen, CDO',
      guardianName: 'Ramon Soberano',
      guardianContact: '09181234567'
    }
  });
  assert.equal(made.status, 201);
  const raw = db.prepare('SELECT course, contact_no, address, guardian_contact FROM students WHERE id = ?').get(made.body.id);
  assert.equal(raw.course, 'BSIT');
  for (const k of ['contact_no', 'address', 'guardian_contact']) assert.match(raw[k], /^enc:/);
  for (const bad of [{
    contactNo: '12345'
  }, {
    birthdate: '2030-01-01'
  }, {
    sex: 'X'
  }, {
    status: 'Expelled'
  }, {
    guardianName: '<b>x</b>'
  }]) {
    assert.equal((await call('PUT', `/api/admin/students/${made.body.id}`, {
      token: a,
      body: bad
    })).status, 400, JSON.stringify(bad));
  }
  const t = (await login('liza05', 'Liza#20261')).body.token;
  assert.equal((await call('PUT', '/api/student/profile', {
    token: t,
    body: {
      address: 'Lapasan, CDO',
      course: 'BSCS',
      lastName: 'Hacked'
    }
  })).status, 200);
  const me = (await call('GET', '/api/student/enrollments', {
    token: t
  })).body.student;
  assert.equal(me.address, 'Lapasan, CDO');
  assert.equal(me.course, 'BSIT');
  assert.equal(me.lastName, 'Soberano');
  assert.equal(me.contactNo, '09175551234');
});
test('classes: class list and bulk grade encoding, only for that class', async () => {
  const t = (await login('staff01', 'Staff#2026')).body.token;
  const classes = (await call('GET', '/api/admin/classes', {
    token: t
  })).body;
  assert.ok(classes.length > 0);
  const {
    subjectId,
    term
  } = classes[0];
  const cl = (await call('GET', `/api/admin/classes/${subjectId}?term=${encodeURIComponent(term)}`, {
    token: t
  })).body;
  const id = cl.students[0].enrollmentId;
  const ok = await call('PUT', `/api/admin/classes/${subjectId}/grades`, {
    token: t,
    body: {
      term,
      grades: [{
        enrollmentId: id,
        grade: 2.5
      }]
    }
  });
  assert.equal(ok.status, 200);
  assert.equal(db.prepare('SELECT grade FROM enrollments WHERE id = ?').get(id).grade, 2.5);
  const other = db.prepare('SELECT id FROM enrollments WHERE subject_id <> ? LIMIT 1').get(subjectId).id;
  assert.equal((await call('PUT', `/api/admin/classes/${subjectId}/grades`, {
    token: t,
    body: {
      term,
      grades: [{
        enrollmentId: other,
        grade: 1
      }]
    }
  })).status, 400);
  assert.equal((await call('PUT', `/api/admin/classes/${subjectId}/grades`, {
    token: t,
    body: {
      term,
      grades: [{
        enrollmentId: id,
        grade: 9
      }]
    }
  })).status, 400);
});
test('dashboard, announcements and CSV export with formula-injection protection', async () => {
  const a = (await login('admin', 'Admin#2026')).body.token;
  const d = (await call('GET', '/api/admin/dashboard', {
    token: a
  })).body;
  assert.ok(d.students >= 3 && Array.isArray(d.byCourse));
  assert.equal((await call('POST', '/api/admin/announcements', {
    token: a,
    body: {
      title: 'Exam week',
      body: 'Finals start Monday.'
    }
  })).status, 201);
  const s = (await login('maria01', 'Newpass#2026')).body.token;
  assert.ok((await call('GET', '/api/announcements', {
    token: s
  })).body.some(x => x.title === 'Exam week'));
  assert.equal((await call('POST', '/api/admin/announcements', {
    token: s,
    body: {
      title: 'x',
      body: 'y'
    }
  })).status, 403);
  db.prepare("UPDATE students SET first_name = '=HYPERLINK(1)' WHERE id = 3").run();
  const r = await fetch(`${base}/api/admin/students.csv`, {
    headers: {
      Authorization: `Bearer ${a}`
    }
  });
  const csv = await r.text();
  assert.ok(csv.includes(`"'=HYPERLINK(1)"`));
  const st = (await login('staff01', 'Staff#2026')).body.token;
  assert.equal((await fetch(`${base}/api/admin/students.csv`, {
    headers: {
      Authorization: `Bearer ${st}`
    }
  })).status, 403);
});
test('security headers are set and the server does not advertise Express', async () => {
  const r = await fetch(`${base}/api/me`);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('x-powered-by'), null);
});
test('student sees only their own account activity', async () => {
  const m = (await login('maria01', 'Newpass#2026')).body.token;
  const mine = (await call('GET', '/api/student/activity', {
    token: m
  })).body;
  assert.ok(mine.length > 0 && mine.some(r => r.action === 'LOGIN_SUCCESS'));
  const own = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE actor = 'maria01'").get().n;
  assert.equal(mine.length, Math.min(own, 50));
  assert.equal((await call('GET', '/api/student/activity', {
    token: (await login('admin', 'Admin#2026')).body.token
  })).status, 403);
});
test('deleted accounts lose access immediately and audit chain detects tampering', async () => {
  const t = (await login('admin', 'Admin#2026')).body.token;
  const pt = (await login('pedro04', 'Pedro#2026x')).body.token;
  const list = (await call('GET', '/api/admin/students?q=pedro', {
    token: t
  })).body;
  assert.equal((await call('DELETE', `/api/admin/students/${list[0].id}`, {
    token: t
  })).status, 200);
  assert.equal((await call('GET', '/api/me', {
    token: pt
  })).status, 401);
  assert.equal((await call('GET', '/api/admin/audit/verify', {
    token: t
  })).body.ok, true);
  db.prepare("UPDATE audit_log SET details = 'edited' WHERE id = 3").run();
  assert.equal((await call('GET', '/api/admin/audit/verify', {
    token: t
  })).body.ok, false);
});
