# Student Information System (SIS)

One backend, two apps: a **web portal** and a **mobile app**. Students see their own records; administrators manage everything.

```
api/      Node + Express + SQLite   (all security rules live here)
web/      React + Vite              (web portal)
mobile/   Expo / React Native       (mobile app, same features)
```

## What each role can do

| Role | Can do |
|---|---|
| Student | See own profile, enrolled subjects by term, grades and GWA; change own password (web) |
| Administrator | Add / edit / delete students, manage subjects, enroll students, encode grades, reset passwords, unlock accounts, view the audit log and verify its integrity |

The mobile admin screens cover students, grades, enrollment, unlock and the audit log. Adding students, managing subjects and resetting passwords are on the web portal.

## Security built in

- Passwords are hashed with **scrypt and a random salt per user**. Plaintext is never stored.
- Password rules (8+ chars, upper, lower, number, symbol) and **lockout after 5 wrong logins for 15 minutes**.
- **The server decides access.** A student's URLs contain no student id, so a student cannot ask for someone else's data. The role is re-read from the database on every request, so deleting an account cuts access immediately.
- Every change is written to a **hash-chained audit log** (who, what, when; grade changes show old and new values). The Admin can verify that nothing was edited.
- All SQL uses parameterized queries. Input is validated on the server.
- Tokens expire after 2 hours.

## Run it (you need Node 22.13 or newer)

Open three terminals.

**1. API**
```bash
cd api
npm install
npm run seed      # demo data, run once
npm start         # http://localhost:3000
```
Demo logins: `admin / Admin#2026` and `maria01 / Maria#2026` (also `juan02 / Juan#2026x`, `ana03 / Ana#2026xx`).

**2. Web** (while the API is running)
```bash
cd web
npm install
npm run dev       # http://localhost:5173
```

**3. Mobile** (phone and computer on the same Wi-Fi)
```bash
cd mobile
npm install
npx expo start    # scan the QR code with Expo Go
```
On the login screen, set **Server address** to your computer's Wi-Fi IP, for example `http://192.168.1.20:3000`. Find it with `ipconfig` (Windows) or `ifconfig` / `ip a` (Mac/Linux). If the phone cannot connect, allow Node through your firewall.

## Tests

```bash
cd api && npm test
```
12 tests start the real API and check hashing, lockout, role blocking, ownership, SQL injection, grade logging and tamper detection.

## Before using real data

This is a learning project. For real student data: serve over HTTPS, set `SIS_JWT_SECRET` to a long random value, add rate limiting, and review the Data Privacy Act (RA 10173) obligations.

## Ideas to build next

Faculty role (encode grades only for own classes), PDF grade report, CSV import of students, announcements, term enrollment windows, forgot-password flow.
