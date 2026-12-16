import React, { useEffect, useState } from 'react';
import { api, setToken, hasToken } from './api.js';
import { SCHOOL, go, Loading } from './ui.jsx';
import { StudentShell } from './pages/portal.jsx';
import { AdminShell } from './pages/admin.jsx';

export default function App() {
  const [me, setMe] = useState(null);
  const [checking, setChecking] = useState(hasToken());
  const [theme, setTheme] = useState(() => {
    try { const saved = localStorage.getItem('sis_theme'); if (saved === 'light' || saved === 'dark') return saved; } catch { /* storage unavailable */ }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('sis_theme', theme); } catch { /* storage unavailable */ } }, [theme]);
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
  if (!me) return <Login theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} onDone={(m) => { setMe(m); go('dashboard'); }} />;
  if (me.user.role === 'student') return <StudentShell me={me} onLogout={logout} theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />;
  return <AdminShell me={me} onLogout={logout} theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />;
}

const REMEMBER_KEY = 'sis_remember_user';
const readRemembered = () => { try { return localStorage.getItem(REMEMBER_KEY) || ''; } catch { return ''; } };
const svg = { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const IconUser = () => <svg {...svg}><circle cx="12" cy="8" r="4" fill="currentColor" stroke="none" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" fill="currentColor" stroke="none" /></svg>;
const IconLock = () => <svg {...svg}><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" stroke="none" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
const IconEye = ({ off }) => <svg {...svg}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{off && <path d="M3 3l18 18" />}</svg>;
const IconEnter = () => <svg {...svg} width="20" height="20"><circle cx="12" cy="12" r="9" /><path d="M8 12h8M13 8.5 16.5 12 13 15.5" /></svg>;

// Sign-in page. To use your school's look, save a campus photo as web/public/login-bg.jpg and the logo as web/public/logo.png.
function Login({ onDone, theme, onToggleTheme }) {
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
    <div className="signin">
      <button className="themeSwitch signinThemeSwitch" type="button" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}><span aria-hidden="true">{theme === 'dark' ? '☀' : '◐'}</span><span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span></button>
      <section className="signinLayout">
        <aside className="signinBrandPanel">
          {logoOk
            ? <img className="signinLogo" src="/logo.png" alt={SCHOOL} onError={() => setLogoOk(false)} />
            : <span className="logo big" aria-hidden="true">SIS</span>}
          <p>Student Information System</p>
        </aside>
        <div className="signinFormPanel">
          <header className="signinSimpleHeading"><span>Student portal</span><h1>Sign in</h1><p>Use your school account to continue.</p></header>
          <form onSubmit={submit} className="signinCard">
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
            <label className="signinCheck"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me</label>
            <button className="signinBtn" disabled={busy || !username || !password}>{busy ? 'Signing in…' : <>Sign in <IconEnter /></>}</button>
          </div>
          <div className="signinReset"><h2>Forgot your password?</h2><p><button type="button" className="linkBtn" onClick={() => setShowReset(!showReset)} aria-expanded={showReset}>{showReset ? 'Hide reset help' : 'Get reset help'}</button></p></div>
          {showReset && <p className="signinHelp" role="status">Passwords are reset by the registrar. Visit the registrar’s office or ask your administrator, and bring your student ID. You will get a temporary password to change after you sign in.</p>}
          </form>
        </div>
      </section>
    </div>
  );
}
