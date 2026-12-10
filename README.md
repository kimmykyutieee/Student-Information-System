# Student Information System (SIS)

One backend, two apps: a **web portal** and a **mobile app**. Students see their own records; administrators manage everything.

```
api/      Node + Express + SQLite   (all security rules live here)
web/      React + Vite              (web portal)
mobile/   Expo / React Native       (mobile app, same features)
```

## Run everything with one command (Node 22.13 or newer)

```bash
npm start
```

That one command installs any missing packages, creates the demo database the first time, then starts the **API** (port 3000), the **web portal** (http://localhost:5173) and the **Expo mobile server** together. Scan the QR code with **Expo Go** on a phone that is on the same Wi-Fi as the computer. The app finds the API on its own; there is no IP to type. Ctrl+C stops all three.

| Command | What it does |
|---|---|
| `npm start` | API + web + mobile |
| `npm run web` | API + web only |
| `npm run mobile` | API + mobile only |
| `npm test` | 16 API security tests |
| `npm run reset-db` | delete the database; fresh demo data on the next start |

Demo logins: `admin / Admin#2026` (Administrator), `staff01 / Staff#2026` (Staff), `maria01 / Maria#2026`, `juan02 / Juan#2026x`, `ana03 / Ana#2026xx` (Students).

If the phone cannot connect: allow Node through the computer's firewall (Windows asks the first time; click Allow on Private networks). If the computer has several network adapters (VPN, VirtualBox), set the right one: `SIS_HOST_IP=192.168.1.20 npm start` (Windows PowerShell: `$env:SIS_HOST_IP="192.168.1.20"; npm start`).

## Roles

| Role | Can do |
|---|---|
| Administrator | Everything: add / edit / delete students, subjects, staff accounts, reset passwords, unlock accounts, audit log, security alerts, backup and restore |
| Staff (registrar) | View and search students, enroll students, encode grades, unlock student accounts |
| Student | Own profile, subjects by term, grades and GWA; change own password (web) |

The server enforces every rule. Hiding a button is only for convenience; a Staff or Student request to an Admin-only endpoint gets 403 and is logged as an alert.

## Security features (IT311 PIT)

| # | Feature | Where |
|---|---|---|
| 1 | Secure login: scrypt hash with a random salt per user (`users.password_hash` = `scrypt$salt$hash`) | `api/security.js`, `POST /api/login` |
| 2 | Password rules (8+ chars, upper, lower, number, symbol, no username) and lockout after 5 wrong logins for 15 minutes | `api/security.js`, `api/app.js` |
| 3 | Roles: Admin, Staff, Student, checked on the server; role re-read from the database on every request | `api/app.js` (`only(...)`) |
| 4 | Hash-chained audit log (who, what, when, old and new grade); Admin can verify nothing was edited | `api/security.js`, Audit log tab |
| 5 | Intrusion alert: blocks a device after 10 failed logins in 10 minutes, flags SQL-injection / script-injection input, account lockouts and access-denied attempts; alert banner for the Admin (web and mobile) | `api/app.js`, banner on Admin screens |
| 6 | AES-256-GCM encryption of student emails in the database and of every backup file | `api/security.js` (`encryptText`) |
| 7 | Backup and restore: encrypted full backups; restore checks integrity first and never overwrites the audit log | `api/backup.js`, Backup tab |
| 8 | Input validation and SQL injection protection: every query is parameterized, all input checked on the server | `api/app.js` |

The AES key is created once in `api/data.key` (not committed to Git). Keep it safe: without it, emails and backups cannot be read. For a real server set `SIS_DATA_KEY` (64 hex characters) and `SIS_JWT_SECRET` instead.

To show encryption in the database: open `api/sis.db` in DB Browser for SQLite. `users.password_hash` shows `scrypt$...` and `students.email` shows `enc:...`.

## Before using real data

This is a learning project. For real student data: serve over HTTPS, set `SIS_JWT_SECRET` to a long random value, add rate limiting, and review the Data Privacy Act (RA 10173) obligations.

## Ideas to build next

Faculty role (encode grades only for own classes), PDF grade report, CSV import of students, announcements, term enrollment windows, forgot-password flow.
