# Student Information System (SIS)

A secure, responsive student information system for schools: students see their grades and keep their contact details up to date, registrar staff enroll students and encode grades, and administrators manage everything. One backend, two clients: a **web portal** (works on desktop, tablet and phone) and a **mobile app** (Expo / React Native).

Built for **IT311 Information Assurance and Security** (Secure Mini System).

```
api/      Node.js + Express + SQLite   all business and security rules live here
web/      React + Vite                 responsive web portal
          src/pages/portal.jsx         student portal shell and pages
          src/pages/admin.jsx          admin / staff portal shell and menu
          src/pages/manage.jsx         management pages (dashboard, students, grades, audit, backup...)
mobile/   Expo / React Native          mobile app (students, staff, admin)
run.js    one-command launcher
```

## Run everything with one command (Node 22.13 or newer)

```bash
npm start
```

This installs missing packages, creates demo data the first time, then starts the **API** (port 3000), the **web portal** (http://localhost:5173) and the **Expo mobile server**. Scan the QR code with **Expo Go** (phone on the same Wi-Fi as the computer). The app finds the API by itself. Ctrl+C stops everything.

| Command | What it does |
|---|---|
| `npm start` | API + web + mobile |
| `npm run web` | API + web only |
| `npm run mobile` | API + mobile only |
| `npm test` | 20 automated API and security tests |
| `npm run reset-db` | delete the database; fresh demo data on the next start |

**Demo logins** (12 demo students are created):

| Role | Username | Password |
|---|---|---|
| Administrator | `admin` | `Admin#2026` |
| Registrar staff | `staff01` | `Staff#2026` |
| Student | `maria01` | `Maria#2026` |
| Student | `juan02` / `ana03` | `Juan#2026x` / `Ana#2026xx` |

Phone cannot connect? Allow Node through the firewall (Windows asks once: tick *Private networks*). With several network adapters (VPN, VirtualBox) pick the right one: `SIS_HOST_IP=192.168.1.20 npm start` (PowerShell: `$env:SIS_HOST_IP="192.168.1.20"; npm start`). A port already in use means an older copy is still running; the launcher prints how to stop it.

## What the system does

The **student portal** has its own layout: navy top bar with user menu, side menu, a tile dashboard (notifications, subjects, grades, COR, report card, activity feeds, announcements, account settings, help), a calendar that marks days with announcements, a notice board, and a profile page with the student's own activity feed. Staff and administrators get a management portal with the same look: navy top bar with a user menu, a grouped side menu (Records, Security), breadcrumbs, a footer with clock, and a tile dashboard with statistics, quick-link tiles (students, classes, subjects, announcements, staff, audit log, backup), the announcement calendar, a notice board, charts and recent activity. Staff see only the tiles and menu items their role allows.

| Module | Student | Staff | Admin |
|---|---|---|---|
| Dashboard (statistics, charts, recent activity) | tiles, GWA, calendar, notice board | ✔ | ✔ + security alerts |
| Certificate of Registration, Report of Grades (printable / PDF) | ✔ | | |
| Own activity feed (sign-ins, profile and password changes) | ✔ | | |
| Student records: profile, course, year, status, contact, guardian | view / edit own contact details | view | add, edit, delete, export CSV |
| Enrollment (subject + term) | | ✔ | ✔ |
| Grades: per student or per class with bulk encoding, remarks (Passed / Failed / Conditional), GWA, units earned | view, print report | ✔ | ✔ |
| Class lists (printable) | | ✔ | ✔ |
| Subjects catalog | | view | manage |
| Announcements | read | read | post, delete |
| Staff accounts | | | create, delete, unlock |
| Account unlock, password reset | change own password | unlock students | reset passwords |
| Audit log, integrity check, security alerts | | | ✔ |
| Backup and restore | | | ✔ |

Both web portals adapts to every screen size: a sidebar on desktop, a slide-in menu on tablets and phones, and tables that become cards on small screens. Grade reports and class lists print cleanly (browser Print → Save as PDF).

## Security features (PIT requirements)

| # | Feature | How it is done | Where |
|---|---|---|---|
| 1 | Secure login | scrypt hash with a random salt per user (`scrypt$salt$hash`), constant-time compare | `api/security.js` |
| 2 | Password rules and lockout | 8+ characters with upper, lower, number, symbol, not containing the username; 5 wrong tries lock the account for 15 minutes | `api/security.js`, `api/app.js` |
| 3 | Roles | Administrator, Staff, Student; checked on the server for every request, role re-read from the database each time | `api/app.js` (`only(...)`) |
| 4 | Audit log | who, what, when, old and new grade; every entry is hash-chained to the previous one so tampering is detected | `api/security.js`, Audit log page |
| 5 | Intrusion alert | blocks a device after 10 failed logins in 10 minutes; flags SQL / script injection attempts, lockouts, access-denied attempts; live alert banner for the admin on web and mobile | `api/app.js` |
| 6 | Encryption (AES) | AES-256-GCM for email, mobile number, address and guardian contact in the database, and for every backup file | `api/security.js` |
| 7 | Backup and restore | encrypted full backups; restore checks integrity first, keeps the audit log, and refuses altered files | `api/backup.js` |
| 8 | Input validation and SQL injection protection | every query is parameterized; all input validated on the server (names, phone, email, dates, grades, terms); CSV export neutralizes spreadsheet formulas | `api/app.js` |

Also: JWT sessions that end when the tab or app closes, security headers (no-sniff, no-framing, no-store caching), request size limits, generic login errors (no username guessing), and the password hash is never sent to any client.

**Keys.** The AES key is created once in `api/data.key` (not committed to Git). Keep a copy: without it encrypted data and backups cannot be read. On a real server set `SIS_DATA_KEY` (64 hex characters) and `SIS_JWT_SECRET`.

**Showing the evidence** (open `api/sis.db` in DB Browser for SQLite): `users.password_hash` shows `scrypt$…`; `students.email`, `contact_no`, `address` show `enc:…`; `audit_log` shows the hash chain; `api/backups/*.bak` is unreadable without the key.

## Database

`users` (login, role, lockout) · `students` (profile, linked to a user) · `subjects` · `enrollments` (student + subject + term + grade, unique per term) · `announcements` · `audit_log` (hash chain). An older `sis.db` is upgraded automatically when the API starts.

Grades use the Philippine scale: 1.00 highest, 3.00 lowest passing, 5.00 failed, in steps of 0.25 (plus 4.00 conditional). GWA is weighted by units.

## Tests

`npm test` runs 20 tests: hashing and salt, password rules, lockout, roles and access control, SQL injection attempts, audit chain tamper detection, AES at rest, backup and restore (including a tampered backup), intrusion blocking, student profile validation, class grade encoding, CSV export safety, security headers.

## Your school's look on the login page and top bar

The web login shows a full-screen photo, your logo and a dark sign-in card. Save two files and refresh; nothing else to change:

- `web/public/login-bg.jpg` : campus photo (about 1920×1080)
- `web/public/logo.png` : logo with a transparent background (about 500 px wide)

The same logo appears in the top bar of the student and admin/staff portals. Set the school name and footer text in `web/src/school.js`. Without the files the pages show a colored background and an "SIS" badge. "Remember Me" saves only the username on that computer, never the password.

## Before real use

Serve over HTTPS, set `SIS_JWT_SECRET` and `SIS_DATA_KEY`, change all demo passwords (or `npm run reset-db` and create real accounts), and back up `api/data.key` separately from the database.
