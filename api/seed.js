// Creates demo data. Run once: npm run seed
import { openDb } from './db.js';
import * as S from './security.js';

const db = openDb();
if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) { console.log('Database already has data. Delete sis.db to reseed.'); process.exit(0); }

const addUser = (u, p, role) => Number(db.prepare('INSERT INTO users (username,password_hash,role,created_at) VALUES (?,?,?,?)').run(u, S.hashPassword(p), role, Date.now()).lastInsertRowid);
addUser('admin', 'Admin#2026', 'admin');
addUser('staff01', 'Staff#2026', 'staff');
const people = [
  ['maria01', 'Maria#2026', 'Maria', 'Santos', 'BSIT', 3],
  ['juan02', 'Juan#2026x', 'Juan', 'Dela Cruz', 'BSIT', 3],
  ['ana03', 'Ana#2026xx', 'Ana', 'Reyes', 'BSCS', 2],
];
const sids = people.map(([u, p, f, l, c, y], i) => Number(db.prepare('INSERT INTO students (user_id,student_no,first_name,last_name,course,year_level,email) VALUES (?,?,?,?,?,?,?)')
  .run(addUser(u, p, 'student'), `2026-${String(i + 1).padStart(5, '0')}`, f, l, c, y, S.encryptText(`${u}@example.com`)).lastInsertRowid));
const subs = [['IT311', 'Information Assurance and Security', 3], ['IT312', 'Systems Integration', 3], ['IT313', 'Mobile Development', 3], ['PE3', 'Physical Education 3', 2]]
  .map(([c, t, u]) => Number(db.prepare('INSERT INTO subjects (code,title,units) VALUES (?,?,?)').run(c, t, u).lastInsertRowid));
const grades = [[1.25, 1.5, 1.75, 1.0], [2.0, 2.25, null, 1.5], [1.5, 1.25, 2.0, 1.75]];
sids.forEach((sid, i) => subs.forEach((sub, j) => db.prepare('INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)').run(sid, sub, '2026-2027 1st', grades[i][j])));
S.logAudit(db, 'system', 'SEED', 'demo data created');
console.log('Seeded. Admin: admin / Admin#2026   Staff: staff01 / Staff#2026   Student: maria01 / Maria#2026');
