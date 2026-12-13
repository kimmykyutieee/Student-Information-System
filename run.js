#!/usr/bin/env node
// One command for everything:  npm start
// Installs what is missing, seeds the demo database once, then runs the API, the web portal and the
// Expo mobile server together. Ctrl+C stops all of them.
//   npm run web      API + web only
//   npm run mobile   API + mobile only
//   npm run reset-db delete the database (demo data is created again on the next start)
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const dir = (d) => path.join(ROOT, d);
const args = new Set(process.argv.slice(2));
const WIN = process.platform === 'win32';
const API_PORT = Number(process.env.PORT) || 3000;
const color = { api: '\x1b[36m', web: '\x1b[35m', run: '\x1b[33m' };
const say = (tag, msg) => console.log(`${color[tag] || ''}[${tag}]\x1b[0m ${msg}`);

// ---------- checks ----------
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 13)) {
  console.error(`Node 22.13 or newer is needed (you have ${process.versions.node}). Get it from https://nodejs.org`);
  process.exit(1);
}

if (args.has('--reset')) {
  for (const f of ['sis.db', 'sis.db-shm', 'sis.db-wal']) fs.rmSync(path.join(dir('api'), f), { force: true });
  say('run', 'Database deleted. Run "npm start" to create fresh demo data.');
  process.exit(0);
}

const wantWeb = !args.has('--no-web');
const wantMobile = !args.has('--no-mobile');

// ---------- install + seed ----------
function npm(cwd, ...a) {
  const r = spawnSync(WIN ? 'npm.cmd' : 'npm', a, { cwd, stdio: 'inherit', shell: WIN });
  if (r.status !== 0) { console.error(`"npm ${a.join(' ')}" failed in ${path.basename(cwd)}/`); process.exit(1); }
}
const parts = ['api', ...(wantWeb ? ['web'] : []), ...(wantMobile ? ['mobile'] : [])];
for (const p of parts) {
  const lock = path.join(dir(p), 'node_modules', '.package-lock.json');
  const pkg = path.join(dir(p), 'package.json');
  if (!fs.existsSync(lock) || fs.statSync(pkg).mtimeMs > fs.statSync(lock).mtimeMs) {
    say('run', `Installing ${p}/ packages (first run only)…`);
    npm(dir(p), 'install', '--no-audit', '--no-fund');
  }
}
if (!fs.existsSync(path.join(dir('api'), 'sis.db'))) {
  say('run', 'Creating demo data…');
  npm(dir('api'), 'run', 'seed');
}

// ---------- the computer's Wi-Fi / LAN address (for the phone) ----------
function lanIp() {
  const all = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal);
  const pick = all.find((i) => /^192\.168\./.test(i.address)) || all.find((i) => /^10\./.test(i.address)) || all.find((i) => /^172\.(1[6-9]|2\d|3[01])\./.test(i.address)) || all[0];
  return pick?.address;
}
const IP = process.env.SIS_HOST_IP || lanIp();

// ---------- run ----------
const children = [];
let stopping = false;
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children) { try { c.kill(WIN ? undefined : 'SIGTERM'); } catch { /* already gone */ } }
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

function run(tag, cwd, cmdArgs, { env = {}, inherit = false } = {}) {
  const c = spawn(process.execPath, cmdArgs, { cwd, env: { ...process.env, ...env }, stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
  if (!inherit) {
    const pipe = (stream, out) => {
      let buf = '';
      stream.on('data', (d) => {
        buf += d;
        const lines = buf.split(/\r?\n/); buf = lines.pop();
        for (const l of lines) if (l.trim()) out.write(`${color[tag]}[${tag}]\x1b[0m ${l}\n`);
      });
    };
    pipe(c.stdout, process.stdout); pipe(c.stderr, process.stderr);
  }
  c.on('exit', (code) => { if (!stopping) { say('run', `${tag} stopped (code ${code}). Stopping everything.`); stopAll(code || 1); } });
  children.push(c);
  return c;
}

const waitForApi = () => new Promise((resolve, reject) => {
  const until = Date.now() + 20000;
  const tryOnce = () => {
    http.get(`http://127.0.0.1:${API_PORT}/api/me`, (r) => { r.resume(); resolve(); })
      .on('error', () => (Date.now() > until ? reject(new Error('API did not start')) : setTimeout(tryOnce, 300)));
  };
  tryOnce();
});

// Stop early with a clear message if another program (often an old API window) already uses a port.
const portFree = (port) => new Promise((resolve) => {
  const s = net.createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true)));
  s.listen(port, '0.0.0.0');
});
for (const [port, what] of [[API_PORT, 'API'], ...(wantWeb ? [[5173, 'web portal']] : []), ...(wantMobile ? [[8081, 'Expo']] : [])]) {
  if (!(await portFree(port))) {
    console.error(`\nPort ${port} (${what}) is already in use, probably by an older copy still running in another window.
Close that window, or stop it:
  ${WIN ? `netstat -ano | findstr :${port}      then   taskkill /PID <last number> /F` : `lsof -i :${port}      then   kill <PID>`}
Then run "npm start" again.\n`);
    process.exit(1);
  }
}

run('api', dir('api'), ['--no-warnings', 'server.js'], { env: { PORT: String(API_PORT) } });
try { await waitForApi(); } catch (e) { say('run', `${e.message}. Is port ${API_PORT} already in use?`); stopAll(1); }
if (stopping) await new Promise(() => {});

if (wantWeb) run('web', dir('web'), [path.join(dir('web'), 'node_modules', 'vite', 'bin', 'vite.js'), '--host', '--strictPort']);

console.log(`
\x1b[1m Student Information System is running\x1b[0m
  API         http://localhost:${API_PORT}${wantWeb ? `
  Web portal  http://localhost:5173${IP ? `   (other devices: http://${IP}:5173)` : ''}` : ''}${wantMobile ? `
  Mobile      scan the QR code below with Expo Go (phone on the same Wi-Fi as this computer)` : ''}

  Logins   admin / Admin#2026   staff01 / Staff#2026   maria01 / Maria#2026
  Stop     Ctrl+C
`);

if (wantMobile) {
  run('mobile', dir('mobile'), [path.join(dir('mobile'), 'node_modules', 'expo', 'bin', 'cli'), 'start'], {
    inherit: true, // keeps the QR code and Expo's keyboard shortcuts
    env: IP ? { REACT_NATIVE_PACKAGER_HOSTNAME: IP } : {}, // the app then finds the API at http://IP:3000 automatically
  });
}
