// Creates demo data. Run once: npm run seed  (npm start does this automatically the first time)
import { openDb } from './db.js';
import * as S from './security.js';

const db = openDb();
if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) { console.log('Database already has data. Run "npm run reset-db" at the project root to start over.'); process.exit(0); }

const now = Date.now();
const addUser = (u, p, role) => Number(db.prepare('INSERT INTO users (username,password_hash,role,created_at) VALUES (?,?,?,?)').run(u, S.hashPassword(p), role, now).lastInsertRowid);
addUser('admin', 'Admin#2026', 'admin');
addUser('staff01', 'Staff#2026', 'staff');

// username, password, first, middle, last, course, year, sex, birthdate, status
const people = [
  ['maria01', 'Maria#2026', 'Maria', 'Lopez', 'Santos', 'BSIT', 3, 'Female', '2005-03-14', 'Active'],
  ['juan02', 'Juan#2026x', 'Juan', 'Perez', 'Dela Cruz', 'BSIT', 3, 'Male', '2004-11-02', 'Active'],
  ['ana03', 'Ana#2026xx', 'Ana', 'Cruz', 'Reyes', 'BSCS', 2, 'Female', '2006-07-21', 'Active'],
];
const extra = [
  ['Mark', 'Villanueva', 'BSIT', 4, 'Male'], ['Jessa', 'Bautista', 'BSIT', 4, 'Female'], ['Carlo', 'Gonzales', 'BSIT', 2, 'Male'],
  ['Princess', 'Ramos', 'BSIT', 1, 'Female'], ['Kevin', 'Navarro', 'BSCS', 3, 'Male'], ['Angela', 'Torres', 'BSCS', 1, 'Female'],
  ['Joshua', 'Mendoza', 'BSIS', 2, 'Male'], ['Nicole', 'Garcia', 'BSIS', 3, 'Female'], ['Paolo', 'Aquino', 'BSEMC', 2, 'Male'],
];
extra.forEach(([f, l, c, y, sex], i) => people.push([`${f.toLowerCase()}${String(i + 4).padStart(2, '0')}`, `${f}#2026xyz`, f, '', l, c, y, sex, `${2008 - y}-0${(i % 9) + 1}-1${i % 9}`, i === 8 ? 'On leave' : 'Active']));

const insStudent = db.prepare(`INSERT INTO students (user_id,student_no,first_name,middle_name,last_name,course,year_level,sex,birthdate,status,email,contact_no,address,guardian_name,guardian_contact)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const sids = people.map(([u, p, f, m, l, c, y, sex, bd, st], i) => Number(insStudent.run(
  addUser(u, p, 'student'), `2026-${String(i + 1).padStart(5, '0')}`, f, m, l, c, y, sex, bd, st,
  S.encryptText(`${u}@example.com`), S.encryptText(`0917${String(1000000 + i * 13579).slice(0, 7)}`), S.encryptText('Cagayan de Oro City, Misamis Oriental'),
  `Parent of ${f}`.replace(/[^A-Za-z .'-]/g, ''), S.encryptText(`0998${String(2000000 + i * 24680).slice(0, 7)}`),
).lastInsertRowid));

const subs = [['IT311', 'Information Assurance and Security', 3], ['IT312', 'Systems Integration and Architecture', 3], ['IT313', 'Mobile Application Development', 3],
  ['IT314', 'Capstone Project 1', 3], ['GEC8', 'Ethics', 3], ['PE3', 'Physical Activities Towards Health and Fitness 3', 2]]
  .map(([c, t, u]) => Number(db.prepare('INSERT INTO subjects (code,title,units) VALUES (?,?,?)').run(c, t, u).lastInsertRowid));

const enroll = db.prepare('INSERT INTO enrollments (student_id,subject_id,term,grade) VALUES (?,?,?,?)');
const G = [1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5, 2.75, 3.0];
sids.forEach((sid, i) => {
  [0, 1, 4, 5].forEach((j, k) => enroll.run(sid, subs[j], '2025-2026 2nd', G[(i + k * 2) % G.length]));          // last term: all graded
  [0, 1, 2, 3].forEach((j, k) => enroll.run(sid, subs[j], '2026-2027 1st', (i + k) % 3 === 0 ? null : G[(i * 3 + k) % G.length])); // this term: some pending
});
enroll.run(sids[1], subs[2], '2025-2026 2nd', 5.0); // one failed subject for the demo

const ann = db.prepare('INSERT INTO announcements (title, body, author, created_at) VALUES (?,?,?,?)');
ann.run('Final grades encoding', 'Faculty and registrar staff: please encode all 1st semester grades before December 18. Students can view released grades in the portal.', 'admin', now - 86400000);
ann.run('Welcome to the Student Information System', 'Check your profile and update your contact number and address so the registrar can reach you.', 'admin', now);

S.logAudit(db, 'system', 'SEED', `demo data created (${sids.length} students)`);
console.log(`Seeded ${sids.length} students. Admin: admin / Admin#2026   Staff: staff01 / Staff#2026   Student: maria01 / Maria#2026`);
