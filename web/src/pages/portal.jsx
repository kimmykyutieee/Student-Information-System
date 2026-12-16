// The student portal: top bar, sidebar, dashboard tiles, calendar, profile with activity feeds, COR.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { SCHOOL_NAME, FOOTER_NAME, VERSION } from '../school.js';
import { useRoute, go, Loading, Table, Badge, PageHead, SchoolLogo, statusTone, fmtDate, fmtTime, fmtGrade } from '../ui.jsx';
import { useMyRecords, Grades, StudentInfo, ChangePassword, Announcements } from './student.jsx';

/* ---------- icons (white glyphs on the colored tiles) ---------- */
const PATHS = {
  grid: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  bell: 'M12 22c1.1 0 2-.9 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4a1.5 1.5 0 0 0-3 0v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z',
  star: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  list: 'M3 5h4v4H3zm6 0h12v4H9zM3 11h4v4H3zm6 0h12v4H9zM3 17h4v4H3zm6 0h12v4H9z',
  mega: 'M4 9c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2h1v4h2v-4h1l5 3V6L8 9H4zm11.5 3c0-1.33-.58-2.53-1.5-3.35v6.69c.92-.81 1.5-2.01 1.5-3.34z',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 7V3.5L18.5 9H13zM8 13h8v1.5H8zm0 3h8v1.5H8z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-3.3 0-8 1.7-8 5v2h16v-2c0-3.3-4.7-5-8-5z',
  gear: 'M19.4 13a7.4 7.4 0 0 0 0-2l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.4a.5.5 0 0 0-.6-.2l-2.5 1a7.3 7.3 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4l-.4 2.6c-.6.2-1.2.6-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.4a.5.5 0 0 0 .1.6L4.6 11a7.4 7.4 0 0 0 0 2l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.4c.1.2.4.3.6.2l2.5-1c.5.4 1.1.7 1.7 1l.4 2.6c0 .2.2.4.5.4h4c.3 0 .5-.2.5-.4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.4a.5.5 0 0 0-.1-.6L19.4 13zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
  history: 'M13 3a9 9 0 0 0-9 9H1l3.9 3.9.1.1L9 12H6a7 7 0 1 1 2 4.9l-1.4 1.4A9 9 0 1 0 13 3zm-1 5v5l4.3 2.5.7-1.2-3.5-2.1V8z',
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 17h-2v-2h2v2zm2.1-7.7-.9.9c-.7.7-1.2 1.3-1.2 2.8h-2v-.5c0-1.1.5-2.1 1.2-2.8l1.2-1.3A2 2 0 1 0 10 9H8a4 4 0 1 1 8 0c0 .9-.4 1.7-.9 2.3z',
  check: 'M19 3h-4.2C14.4 1.8 13.300 1 12 1s-2.400.8-2.800 2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-2 14-4-4 1.400-1.400L10 14.200l6.600-6.600L18 9l-8 8z',
  menu: 'M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z',
  home: 'M12 3 2 12h3v8h5v-6h4v6h5v-8h3z',
  people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  book: 'M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12V4z',
  shield: 'M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
  save: 'M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-10H5V5h10v4z',
  key: 'M12.65 10A6 6 0 1 0 12.65 14H17v4h4v-4h2v-4H12.65zM7 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4z',
  addUser: 'M15 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
  search: 'M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.71.71l.28.27v.79l5 5L21 19.5l-5.5-5.5zM10 14.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z',
};
export const Icon = ({ n, size = 24 }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d={PATHS[n]} /></svg>;

export const initials = (s) => `${s.firstName[0] || ''}${s.lastName[0] || ''}`.toUpperCase();
const upperName = (s) => `${s.lastName}, ${s.firstName}${s.middleName ? ` ${s.middleName[0]}` : ''}`.toUpperCase();

/* ---------- shell ---------- */
const TITLES = { dashboard: 'Dashboard', subjects: 'Subjects Enrolled', grades: 'Grades', announcements: 'Announcements', cor: 'Certificate of Registration', report: 'Report of Grades', profile: 'My Profile' };

export function StudentShell({ me, onLogout, theme, onToggleTheme }) {
  const route = useRoute();
  const wide = () => window.matchMedia('(min-width: 901px)').matches;
  const [navOpen, setNavOpen] = useState(wide);
  const [userMenu, setUserMenu] = useState(false);
  const [group, setGroup] = useState({});
  const page = TITLES[route[0]] ? route[0] : 'dashboard';
  const s = me.student;
  useEffect(() => { if (!wide()) setNavOpen(false); setUserMenu(false); }, [route.join('/')]);
  useEffect(() => {
    if (!userMenu) return undefined;
    const close = (e) => { if (!e.target.closest?.('.pUser')) setUserMenu(false); };
    const esc = (e) => e.key === 'Escape' && setUserMenu(false);
    document.addEventListener('click', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
  }, [userMenu]);
  const inStudent = ['subjects', 'grades', 'announcements'].includes(page);
  const inRequests = ['cor', 'report'].includes(page);
  const open = (k, active) => (k in group ? group[k] : active);
  const toggle = (k, active) => setGroup({ ...group, [k]: !open(k, active) });
  const link = (to, label, on, icon) => (
    <a href={`#/${to}`} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{icon && <Icon n={icon} size={18} />}{label}</a>
  );
  const name = s ? upperName(s) : me.user.username.toUpperCase();
  return (
    <div className={navOpen ? 'portal navOpen' : 'portal'}>
      <header className="pTop noPrint">
        <button className="pMenu" onClick={() => setNavOpen(!navOpen)} aria-label="Toggle menu" aria-expanded={navOpen}><Icon n="menu" /></button>
        <a className="pBrand" href="#/dashboard"><SchoolLogo className="pLogo" /><span>{SCHOOL_NAME}</span></a>
        <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
        <div className="pUser">
          <button className="pUserBtn" onClick={() => setUserMenu(!userMenu)} aria-haspopup="menu" aria-expanded={userMenu}>
            <span className="pAvatar">{s ? initials(s) : '?'}</span><span className="pUserName">{name}</span><span aria-hidden="true">▾</span>
          </button>
          {userMenu && (
            <div className="pDrop" role="menu">
              <a role="menuitem" href="#/profile/overview"><Icon n="user" size={16} /> My Profile</a>
              <button role="menuitem" onClick={onLogout}>⎋ Log Out</button>
            </div>
          )}
        </div>
      </header>
      <aside className="pSide noPrint" aria-label="Main">
        <nav>
          {link('dashboard', 'Dashboard', page === 'dashboard', 'home')}
          <button className={`grp ${inStudent ? 'active' : ''}`} onClick={() => toggle('student', inStudent)} aria-expanded={open('student', inStudent)}><Icon n="user" size={18} />Student<span className="chev">{open('student', inStudent) ? '⌄' : '‹'}</span></button>
          {open('student', inStudent) && <div className="sub">{link('subjects', 'Subjects Enrolled', page === 'subjects')}{link('grades', 'Grades', page === 'grades')}{link('announcements', 'Announcements', page === 'announcements')}</div>}
          <button className={`grp ${inRequests ? 'active' : ''}`} onClick={() => toggle('req', inRequests)} aria-expanded={open('req', inRequests)}><Icon n="doc" size={18} />Requests<span className="chev">{open('req', inRequests) ? '⌄' : '‹'}</span></button>
          {open('req', inRequests) && <div className="sub">{link('cor', 'Certificate of Registration', page === 'cor')}{link('report', 'Report of Grades', page === 'report')}</div>}
          {link('profile/overview', 'My Profile', page === 'profile', 'user')}
          {link('profile/help', 'Help', false, 'help')}
        </nav>
      </aside>
      <div className="pScrim noPrint" onClick={() => setNavOpen(false)} aria-hidden="true" />
      <main className="pMain">
        <nav className="crumbs noPrint" aria-label="Breadcrumb"><a href="#/dashboard"><Icon n="home" size={14} /> Home</a>{page !== 'dashboard' && <><span aria-hidden="true">›</span><span>{TITLES[page]}</span></>}{page === 'dashboard' && <><span aria-hidden="true">›</span><span>Dashboard</span></>}</nav>
        {page === 'dashboard' && <Dashboard me={me} />}
        {page === 'subjects' && <Subjects />}
        {page === 'grades' && <Grades />}
        {page === 'report' && <Grades />}
        {page === 'announcements' && <><PageHead title="Announcements" /><Announcements /></>}
        {page === 'cor' && <COR />}
        {page === 'profile' && <Profile me={me} tab={route[1] || 'overview'} />}
      </main>
      <footer className="pFoot noPrint">
        <span>{new Date().getFullYear()} © {FOOTER_NAME} · ver. {VERSION}</span>
        <span className="pFootRight"><Clock /><label>Choose Language: <select aria-label="Language" defaultValue="en"><option value="en">English</option></select></label></span>
      </footer>
    </div>
  );
}

export function ThemeSwitch({ theme, onToggle }) {
  const next = theme === 'dark' ? 'light' : 'dark';
  return <button className="themeSwitch noPrint" type="button" onClick={onToggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}><span aria-hidden="true">{theme === 'dark' ? '☀' : '◐'}</span><span className="themeSwitchText">{theme === 'dark' ? 'Light' : 'Dark'}</span></button>;
}

export function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  const d = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
  const t = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return <span className="pClock">📅 {d} {t}</span>;
}

/* ---------- dashboard ---------- */
export const Tile = ({ to, tone, icon, label, count, cls = '' }) => (
  <a href={`#/${to}`} className={`tile ${tone} ${cls}`}>
    <span className="tileIcon"><Icon n={icon} size={cls.includes('tall') ? 64 : 56} /></span>
    <span className="tileLabel"><span>{label}</span>{count !== undefined && <b>{count}</b>}</span>
  </a>
);

function Dashboard({ me }) {
  const { data } = useMyRecords();
  const [ann, setAnn] = useState([]);
  useEffect(() => { api('GET', '/announcements').then(setAnn).catch(() => {}); }, []);
  const s = me.student;
  const recent = ann.filter((a) => Date.now() - a.createdAt < 7 * 86400000).length;
  const terms = termsOf(data);
  const marks = new Set(ann.map((a) => new Date(a.createdAt).toDateString()));
  return (
    <>
      <div className="welcome"><div><span className="welcomeEyebrow">STUDENT DASHBOARD</span><h1>Welcome, <b>{s ? s.firstName : me.user.username}</b></h1><p>View your classes, grades, and announcements.</p><a className="welcomeAction" href="#/grades">View grades <span aria-hidden="true">↗</span></a></div><img className="welcomePicture" src="/sticky-note-school.svg" alt="A hand-drawn school, books, pencil, and tree on a pinned sticky note" /></div>
      <div className="dashGrid">
        <div className="tiles">
          <Tile to="announcements" tone="t-slate" icon="bell" label="Notifications" count={recent} cls="tall" />
          <Tile to="subjects" tone="t-red" icon="list" label="Subjects Enrolled" />
          <Tile to="grades" tone="t-cyan" icon="star" label="Grades" />
          <Tile to="cor" tone="t-purple" icon="doc" label="COR" />
          <Tile to="profile/overview" tone="t-green" icon="history" label="Activity Feeds" />
          <Tile to="profile/info" tone="t-yellow" icon="user" label="My Information" />
          <Tile to="announcements" tone="t-salmon" icon="mega" label="Announcement" count={ann.length} />
          <Tile to="report" tone="t-blue" icon="check" label="Request for Report Card" cls="wide" />
          <Tile to="profile/settings" tone="t-orange" icon="gear" label="Account Settings" />
          <Tile to="profile/help" tone="t-teal" icon="help" label="Help" />
        </div>
        <div className="dashSide">
          <div className="banner">
            <span>General Weighted Average : <b>{data ? (data.gwa === null ? '—' : data.gwa.toFixed(2)) : '…'}</b></span>
            <small>{data ? `${data.unitsEarned} units earned · ${terms[0] || 'not enrolled yet'}` : ''}</small>
          </div>
          <Calendar marks={marks} />
          <section className="pCard">
            <h2 className="pCardHead">Notice Board</h2>
            <div className="pCardBody">
              {ann.length === 0 && <p className="muted">No notices.</p>}
              {ann.slice(0, 3).map((a) => <article key={a.id} className="announce"><h3>{a.title}</h3><p className="muted small">{fmtDate(a.createdAt)}</p><p className="preline">{a.body}</p></article>)}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

export function Calendar({ marks }) {
  const [view, setView] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const today = new Date();
  const start = view.getDay();
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const prevDays = new Date(view.getFullYear(), view.getMonth(), 0).getDate();
  const rows = Math.ceil((start + days) / 7);
  const cells = Array.from({ length: rows * 7 }, (_, i) => {
    const n = i - start + 1;
    if (n < 1) return { n: prevDays + n, out: true };
    if (n > days) return { n: n - days, out: true };
    const date = new Date(view.getFullYear(), view.getMonth(), n);
    return { n, date, today: date.toDateString() === today.toDateString(), mark: marks.has(date.toDateString()) };
  });
  const shift = (d) => setView(new Date(view.getFullYear(), view.getMonth() + d, 1));
  return (
    <section className="pCard calendar">
      <div className="calHead">
        <h2>{view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <span className="calBtns">
          <button className="calToday" onClick={() => setView(new Date(today.getFullYear(), today.getMonth(), 1))}>today</button>
          <button aria-label="Previous month" onClick={() => shift(-1)}>◀</button>
          <button aria-label="Next month" onClick={() => shift(1)}>▶</button>
        </span>
      </div>
      <table className="calGrid">
        <thead><tr>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <th key={d}>{d}</th>)}</tr></thead>
        <tbody>{Array.from({ length: rows }, (_, r) => (
          <tr key={r}>{cells.slice(r * 7, r * 7 + 7).map((c, i) => (
            <td key={i} className={`${c.out ? 'out' : ''} ${c.today ? 'today' : ''}`}><span>{c.n}</span>{c.mark && <i className="dot" title="Announcement posted" />}</td>
          ))}</tr>
        ))}</tbody>
      </table>
    </section>
  );
}

/* ---------- subjects enrolled ---------- */
// Newest term first ("2026-2027 1st" sorts after "2025-2026 2nd").
const termsOf = (data) => (data ? [...new Set(data.enrollments.map((e) => e.term))].sort().reverse() : []);
function useTerm(data) {
  const terms = termsOf(data);
  const [term, setTerm] = useState('');
  useEffect(() => { if (!term && terms[0]) setTerm(terms[0]); }, [terms.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return { terms, term, setTerm };
}

function Subjects() {
  const { data, error } = useMyRecords();
  const { terms, term, setTerm } = useTerm(data);
  if (!data) return <Loading error={error} />;
  const rows = data.enrollments.filter((e) => e.term === term);
  const units = rows.reduce((n, r) => n + r.units, 0);
  return (
    <>
      <PageHead title="Subjects Enrolled" sub={term ? `${rows.length} subjects · ${units} units` : 'You are not enrolled yet.'}>
        {terms.length > 0 && <select aria-label="Term" value={term} onChange={(e) => setTerm(e.target.value)}>{terms.map((t) => <option key={t}>{t}</option>)}</select>}
      </PageHead>
      <section className="pCard"><div className="pCardBody">
        <Table rows={rows} empty="No subjects for this term." cols={[
          { key: 'code', label: 'Code', cls: 'm-code' }, { key: 'title', label: 'Subject', cls: 'm-title' }, { key: 'units', label: 'Units', cls: 'num m-units' },
          { key: 'grade', label: 'Grade', cls: 'num m-grade', render: (r) => <b>{fmtGrade(r.grade)}</b> },
        ]} compact />
        {rows.length > 0 && <p className="totalLine">Total units: <b>{units}</b></p>}
      </div></section>
    </>
  );
}

/* ---------- certificate of registration (printable) ---------- */
function COR() {
  const { data, error } = useMyRecords();
  const { terms, term, setTerm } = useTerm(data);
  if (!data) return <Loading error={error} />;
  const s = data.student;
  const rows = data.enrollments.filter((e) => e.term === term);
  const units = rows.reduce((n, r) => n + r.units, 0);
  return (
    <>
      <div className="printOnly printHead"><strong>{SCHOOL_NAME}</strong><span>Certificate of Registration</span><span>{term} · printed {fmtDate(Date.now())}</span></div>
      <PageHead title="Certificate of Registration" sub="Your enrolled subjects for the term. Print it or save it as PDF.">
        {terms.length > 0 && <select aria-label="Term" value={term} onChange={(e) => setTerm(e.target.value)}>{terms.map((t) => <option key={t}>{t}</option>)}</select>}
        <button className="primary" onClick={() => window.print()} disabled={!rows.length}>Print COR</button>
      </PageHead>
      <section className="pCard"><div className="pCardBody">
        <dl className="facts">
          <div><dt>Student no.</dt><dd>{s.studentNo}</dd></div>
          <div><dt>Name</dt><dd>{upperName(s)}</dd></div>
          <div><dt>Course / year</dt><dd>{s.course} {s.yearLevel}</dd></div>
          <div><dt>Term</dt><dd>{term || '—'}</dd></div>
          <div><dt>Status</dt><dd>{s.status}</dd></div>
        </dl>
        <Table rows={rows} empty="You have no subjects for this term." cols={[
          { key: 'code', label: 'Code', cls: 'm-code' }, { key: 'title', label: 'Subject', cls: 'm-title' }, { key: 'units', label: 'Units', cls: 'num m-units' },
        ]} compact />
        {rows.length > 0 && <p className="totalLine">Total units: <b>{units}</b></p>}
        <div className="printOnly"><div className="signLines"><span>Student’s signature</span><span>Registrar</span></div></div>
      </div></section>
    </>
  );
}

/* ---------- student profile ---------- */
const FEED = {
  LOGIN_SUCCESS: ['Log In', 'Authentication', 'Signed in to the portal'], LOGOUT: ['Log Out', 'Authentication', 'Signed out'],
  LOGIN_FAILED: ['Failed Login', 'Authentication'], ACCOUNT_LOCKED: ['Account Locked', 'Authentication'], LOGIN_BLOCKED_IP: ['Login Blocked', 'Authentication'],
  PASSWORD_CHANGED: ['Password Change', 'Account', 'You changed your password'], PROFILE_UPDATED: ['Profile Update', 'Student-Portal'],
  ACCESS_DENIED: ['Access Denied', 'Security'],
};
const PROFILE_TABS = [['overview', 'Overview', 'home'], ['info', 'My Student Information', 'user'], ['settings', 'Account Settings', 'gear'], ['documents', 'Documents', 'doc'], ['help', 'Help', 'help']];

function Profile({ me, tab }) {
  const s = me.student;
  const active = PROFILE_TABS.some(([k]) => k === tab) ? tab : 'overview';
  return (
    <div className="studentProfile">
      <header className="profileHero">
        <div className="profileAvatar" aria-hidden="true">{s ? initials(s) : '?'}</div>
        <div className="profileIdentity"><span className="profileEyebrow">STUDENT PROFILE</span><h1>{s ? upperName(s) : me.user.username}</h1><p>{s?.studentNo || 'Student account'}{s?.course ? ` · ${s.course}, Year ${s.yearLevel}` : ''}</p></div>
        {s && <div className="profileStatus"><span>Account status</span><Badge tone={statusTone(s.status)}>{s.status}</Badge></div>}
      </header>
      <nav className="profileTabs" aria-label="Student profile sections">
        {PROFILE_TABS.map(([k, label, icon]) => <a key={k} href={`#/profile/${k}`} className={active === k ? 'on' : ''} aria-current={active === k ? 'page' : undefined}><Icon n={icon} size={17} /><span>{label}</span></a>)}
      </nav>
      <div className="profileBody">
        {active === 'overview' && <Feeds />}
        {active === 'info' && <StudentInfo />}
        {active === 'settings' && <><section className="pCard"><div className="pCardBody"><h2>Account</h2><dl className="facts"><div><dt>Username</dt><dd>{me.user.username}</dd></div><div><dt>Role</dt><dd>Student</dd></div></dl></div></section><ChangePassword /></>}
        {active === 'documents' && (
          <section className="pCard"><div className="pCardBody">
            <h2>Documents</h2>
            <p className="muted">Printable records. Open one, then use Print and choose “Save as PDF” if you need a file.</p>
            <ul className="docList"><li><a href="#/cor"><Icon n="doc" size={18} /> Certificate of Registration</a></li><li><a href="#/report"><Icon n="check" size={18} /> Report of Grades</a></li></ul>
          </div></section>
        )}
        {active === 'help' && <Help />}
      </div>
    </div>
  );
}

function Feeds() {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  useEffect(() => { api('GET', '/student/activity').then(setRows).catch(() => setRows([])); }, []);
  if (!rows) return <Loading />;
  const shown = rows.filter((r) => `${FEED[r.action]?.[0] || r.action} ${r.details}`.toLowerCase().includes(applied.toLowerCase()));
  return (
    <section className="pCard">
      <div className="feedsHead"><h2>FEEDS</h2><span className="feedsTab">Activities</span></div>
      <div className="pCardBody">
        <form className="feedSearch" onSubmit={(e) => { e.preventDefault(); setApplied(q); }}>
          <button className="searchBtn"><Icon n="search" size={16} />Search</button>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setApplied(''); }} placeholder="Filter your activity" aria-label="Filter your activity" />
        </form>
        <Table rows={shown} empty="No activity yet." cols={[
          { key: 'id', label: 'Trans #' },
          { key: 'ts', label: 'Date/Time', render: (r) => fmtTime(r.ts) },
          { key: 'a', label: 'Activities', render: (r) => {
            const f = FEED[r.action] || [r.action, 'System'];
            return <><span className="tag">{f[0]}</span> <span className="tag">{f[1]}</span> {f[2] || r.details}</>;
          } },
        ]} />
      </div>
    </section>
  );
}

function Help() {
  const qa = [
    ['How do I read my grades?', '1.00 is the highest grade, 3.00 is the lowest passing grade and 5.00 is failed. Your General Weighted Average (GWA) is weighted by units.'],
    ['A grade is blank.', 'The instructor or registrar has not encoded it yet. It will show as soon as it is saved.'],
    ['How do I get my COR or report card?', 'Open Requests in the menu, choose the document, then press Print and pick “Save as PDF” if you need a file.'],
    ['I forgot my password.', 'Visit the registrar’s office with your student ID. They will give you a temporary password. Change it under My Profile → Account Settings.'],
    ['My account is locked.', 'Five wrong passwords lock an account for 15 minutes. Wait, or ask the registrar to unlock it.'],
    ['Something in my record is wrong.', 'Your name, course and year are kept by the registrar. You can update your own contact details under My Student Information.'],
  ];
  return (
    <section className="pCard"><div className="pCardBody">
      <h2>Help</h2>
      {qa.map(([q, a]) => <details key={q} className="faq"><summary>{q}</summary><p>{a}</p></details>)}
    </div></section>
  );
}
