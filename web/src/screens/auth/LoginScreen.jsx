import React, { useState } from 'react';
import { api, setToken } from '../../services/api.js';
import { SCHOOL } from '../../components/common/ui.jsx';
const REMEMBER_KEY = 'sis_remember_user';
const readRemembered = () => {
  try {
    return localStorage.getItem(REMEMBER_KEY) || '';
  } catch {
    return '';
  }
};
const svg = {
  viewBox: '0 0 24 24',
  width: 18,
  height: 18,
  'aria-hidden': true,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
};
const IconUser = () => <svg {...svg}><circle cx="12" cy="8" r="4" fill="currentColor" stroke="none" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" fill="currentColor" stroke="none" /></svg>;
const IconLock = () => <svg {...svg}><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" stroke="none" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
const IconEye = ({
  off
}) => <svg {...svg}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{off && <path d="M3 3l18 18" />}</svg>;
const IconEnter = () => <svg {...svg} width="20" height="20"><circle cx="12" cy="12" r="9" /><path d="M8 12h8M13 8.5 16.5 12 13 15.5" /></svg>;
export default function LoginScreen({
  onDone
}) {
  const remembered = readRemembered();
  const [username, setU] = useState(remembered);
  const [password, setP] = useState('');
  const [remember, setRemember] = useState(!!remembered);
  const [show, setShow] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [logoOk, setLogoOk] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api('POST', '/login', {
        username,
        password
      });
      try {
        remember ? localStorage.setItem(REMEMBER_KEY, username) : localStorage.removeItem(REMEMBER_KEY);
      } catch {}
      setToken(r.token);
      onDone(await api('GET', '/me'));
    } catch (err) {
      setError(err.message);
      setP('');
    } finally {
      setBusy(false);
    }
  };
  return <div className="signin" style={{
    backgroundImage: 'url(/login-bg.jpg), linear-gradient(160deg, #0b3c49 0%, #1b6a73 55%, #c9971c 140%)'
  }}>
      {logoOk ? <img className="signinLogo" src="/logo.png" alt={SCHOOL} onError={() => setLogoOk(false)} /> : <span className="logo big" aria-hidden="true">SIS</span>}
      <form onSubmit={submit} className="signinCard">
        <h1>Login to your account</h1>
        <div className="signinField">
          <span className="signinIcon"><IconUser /></span>
          <input value={username} onChange={e => setU(e.target.value)} autoComplete="username" autoFocus={!remembered} maxLength={20} placeholder="Username" aria-label="Username" />
        </div>
        <div className="signinField">
          <span className="signinIcon"><IconLock /></span>
          <input type={show ? 'text' : 'password'} value={password} onChange={e => setP(e.target.value)} autoComplete="current-password" autoFocus={!!remembered} maxLength={64} placeholder="Password" aria-label="Password" />
          <button type="button" className="signinEye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}><IconEye off={!show} /></button>
        </div>
        {error && <p className="signinError" role="alert">{error}</p>}
        <div className="signinRow">
          <label className="signinCheck"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember Me</label>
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
    </div>;
}
