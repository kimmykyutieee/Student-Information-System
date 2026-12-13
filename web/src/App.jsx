import React, { useEffect, useState } from 'react';
import { api, setToken, hasToken } from './api.js';
import { SCHOOL, ROLE_LABEL, useRoute, go, Loading } from './ui.jsx';
import * as M from './pages/manage.jsx';
import * as P from './pages/student.jsx';

// Pages each role can open. The server enforces the same rules; this only builds the menu.
const MENU = {
  admin: [['dashboard', 'Dashboard', '▦'], ['students', 'Students', '👥'], ['classes', 'Classes & grades', '✎'], ['subjects', 'Subjects', '📚'],
    ['announcements', 'Announcements', '📣'], ['staff', 'Staff accounts', '🪪'], ['audit', 'Audit log', '🛡'], ['backup', 'Backup & restore', '💾']],
  staff: [['dashboard', 'Dashboard', '▦'], ['students', 'Students', '👥'], ['classes', 'Classes & grades', '✎'], ['announcements', 'Announcements', '📣']],
  student: [['dashboard', 'Dashboard', '▦'], ['grades', 'My grades', '✎'], ['profile', 'My profile', '👤']],
};

export default function App() {
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(hasToken());
  useEffect(() => {
    if (!hasToken()) return;
    api('GET', '/me').then(setMe).catch(() => setToken(null)).finally(() => setChecking(false));
  }, []);
  useEffect(() => { // any 401 (expired session) sends you back to sign in
    const out = () => { setToken(null); setMe(null); };
    window.addEventListener('sis:unauthorized', out);
    return () => window.removeEventListener('sis:unauthorized', out);
  }, []);
  const logout = async () => { try { await api('POST', '/logout'); } catch { /* ignore */ } setToken(null); setMe(null); go(''); };
  if (checking) return <div className="center"><Loading /></div>;
  if (!me) return <Login onDone={(m) => { setMe(m); go('dashboard'); }} />;
  return <Shell me={me} onLogout={logout} />;
}

const REMEMBER_KEY = 'sis_remember_user';
const readRemembered = () => { try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch { return ''; } };
const svg = { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const IconUser = () => <svg {...svg}><circle cx="12" cy="8" r="4" fill="currentColor" stroke="none" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" fill="currentColor" stroke="none" /></svg>;
const IconLock = () => <svg {...svg}><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" stroke="none" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
const IconEye = ({ off }) => <svg {...svg}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{off && <path d="M3 3l18 18" />}</svg>;
const IconEnter = () => <svg {...svg} width="20" height="20"><circle cx="12" cy="12" r="9" /><path d="M8 12h8M13 8.5 16.5 12 13 15.5" /></svg>;

// Sign-in page. To use your school's look, save a campus photo as web/public/login-bg.jpg and the logo as web/public/logo.png.
function Login({ onDone }) {
  const remembered = readRemembered();
  const [username, setU] = useState(remembered);
  const [password, setP] = useState('');
  const [remember, setRemember] = useState(!!remembered);
  const [show, setShow] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [logoOk, setLogoOk] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const r = await api('POST', '/login', { username, password });
      try { remember ? localStorage.setItem(REMEMBER_KEY, username) : localStorage.removeItem(REMEMBER_KEY); } catch { /* storage blocked */ }
      setToken(r.token);
      onDone(await api('GET', '/me'));
    } catch (err) { setError(err.message); setP(''); } finally { setBusy(false); }
  };
  return (
    <div className="signin" style={{ backgroundImage: 'url(/login-bg.jpg), linear-gradient(160deg, #0b3c49 0%, #1b6a73 55%, #c9971c 140%)' }}>
      {logoOk
        ? <img className="signinLogo" src="/logo.png" alt={SCHOOL} onError={() => setLogoOk(false)} />
        : <span className="logo big" aria-hidden="true">SIS</span>}
      <form onSubmit={submit} className="signinCard">
        <h1>Login to your account</h1>
        <div className="signinField">
          <span className="signinIcon"><IconUser /></span>
          <input value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" autoFocus={!remembered} maxLength={20} placeholder="Username" aria-label="Username" />
        </div>
        <div className="signinField">
          <span className="signinIcon"><IconLock /></span>
          <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setP(e.target.value)} autoComplete="current-password" autoFocus={!!remembered} maxLength={64} placeholder="Password" aria-label="Password" />
          <button type="button" className="signinEye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><IconEye off={!show} /></button>
        </div>
        {error && <p className="signinError" role="alert">{error}</p>}
        <div className="signinRow">
          <label className="signinCheck"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember Me</label>
          <button className="signinBtn" disabled={busy || !username || !password}>{busy ? 'Signing in…' : <>Login <IconEnter /></>}</button>
        </div>
        <h2>Forgot your password ?</h2>
        <p>no worries, <button type="button" className="linkBtn" onClick={() => setShowReset(!showReset)} aria-expanded={showReset}>click here</button> to reset your password.</p>
        {showReset && <p className="signinHelp" role="status">Passwords are reset by the registrar. Visit the registrar’s office or ask your administrator, and bring your student ID. You will get a temporary password to change after you sign in.</p>}
        <hr />
      </form>
      <div className="signinFoot">
        <label>Choose Language <select aria-label="Language" defaultValue="en"><option value="en">English</option></select></label>
        <span>Powered by : {SCHOOL}</span>
      </div>
    </div>
  );
}

function Shell({ me, onLogout }) {
  const route = useRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = me.user.role;
  const items = MENU[role] || [];
  const page = items.some(([k]) => k === route[0]) ? route[0] : 'dashboard';
  useEffect(() => setMenuOpen(false), [route.join('/')]);
  const name = me.student ? `${me.student.firstName} ${me.student.lastName}` : me.user.username;
  return (
    <div className={menuOpen ? 'app menuOpen' : 'app'}>
      <header className="topbar noPrint">
        <button className="menuBtn" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
        <a className="brand" href="#/dashboard"><span className="logo small" aria-hidden="true">SIS</span><span>{SCHOOL}</span></a>
        <div className="userBox">
          <span className="userName">{name}<small>{ROLE_LABEL[role]}</small></span>
          <button className="ghost small" onClick={onLogout}>Log out</button>
        </div>
      </header>
      <nav className="sidebar noPrint" aria-label="Main">
        {items.map(([k, label, icon]) => (
          <a key={k} href={`#/${k}`} className={page === k ? 'on' : ''} aria-current={page === k ? 'page' : undefined}>
            <span className="navIcon" aria-hidden="true">{icon}</span>{label}
          </a>
        ))}
        <button className="ghost navLogout" onClick={onLogout}>Log out</button>
      </nav>
      <div className="scrim noPrint" onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <main className="content">
        {role === 'admin' && <M.AlertBanner />}
        {role === 'student' ? <StudentPages page={page} me={me} /> : <ManagePages page={page} sub={route.slice(1)} role={role} />}
      </main>
    </div>
  );
}

function StudentPages({ page, me }) {
  if (page === 'grades') return <P.Grades />;
  if (page === 'profile') return <P.Profile />;
  return <P.Dashboard me={me} />;
}

function ManagePages({ page, sub, role }) {
  const isAdmin = role === 'admin';
  switch (page) {
    case 'students':
      if (sub[0] === 'new' && isAdmin) return <M.StudentForm />;
      if (sub[0] && sub[1] === 'edit' && isAdmin) return <M.StudentForm id={sub[0]} />;
      if (sub[0]) return <M.StudentDetail id={sub[0]} isAdmin={isAdmin} />;
      return <M.Students isAdmin={isAdmin} />;
    case 'classes': return sub[0] ? <M.ClassList subjectId={sub[0]} term={sub[1]} /> : <M.Classes />;
    case 'subjects': return <M.Subjects />;
    case 'announcements': return <M.Announcements isAdmin={isAdmin} />;
    case 'staff': return <M.Staff />;
    case 'audit': return <M.Audit alertsOnly={sub[0] === 'alerts'} />;
    case 'backup': return <M.Backup />;
    default: return <M.Dashboard isAdmin={isAdmin} />;
  }
}
