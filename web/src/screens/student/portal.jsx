// The student portal: top bar, sidebar, dashboard tiles, calendar, profile with activity feeds, COR.
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.js';
import { SCHOOL_NAME, FOOTER_NAME, VERSION } from '../../constants/school.js';
import { useRoute, go, Loading, Table, Badge, PageHead, SchoolLogo, statusTone, fmtDate, fmtTime, fmtGrade, Icon, Clock, Tile, Calendar } from '../../components/common/ui.jsx';
import { useMyRecords, Grades, StudentInfo, ChangePassword, Announcements } from './student.jsx';

export const initials = (s) => `${s.firstName[0] || ''}${s.lastName[0] || ''}`.toUpperCase();
const upperName = (s) => `${s.lastName}, ${s.firstName}${s.middleName ? ` ${s.middleName[0]}` : ''}`.toUpperCase();

/* ---------- shell ---------- */
const TITLES = { dashboard: 'Dashboard', subjects: 'Subjects Enrolled', grades: 'Grades', announcements: 'Announcements', cor: 'Certificate of Registration', report: 'Report of Grades', profile: 'My Profile' };

export function StudentShell({ me, onLogout }) {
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

/* ---------- dashboard ---------- */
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
      <div className="welcome"><span>Welcome back,</span> <b>{s ? s.firstName : me.user.username}</b></div>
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

/* ---------- profile (left card + tabs) ---------- */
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
    <div className="profileGrid">
      <aside className="pCard profileCard">
        <div className="bigAvatar" aria-hidden="true">{s ? initials(s) : '?'}</div>
        <h2 className="profName">{s ? upperName(s) : me.user.username}</h2>
        <p className="profNo">{s?.studentNo}</p>
        <p className="profRole">STUDENT {s && <Badge tone={statusTone(s.status)}>{s.status}</Badge>}</p>
        <nav className="profMenu" aria-label="Profile">
          {PROFILE_TABS.map(([k, label, icon]) => <a key={k} href={`#/profile/${k}`} className={active === k ? 'on' : ''} aria-current={active === k ? 'page' : undefined}><Icon n={icon} size={16} />{label}</a>)}
        </nav>
      </aside>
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
          <button className="searchBtn">🔍 Search</button>
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setApplied(''); }} placeholder="Filter your activity" aria-label="Filter your activity" />
        </form>
        <Table rows={shown} empty="No activity yet." cols={[
          { key: 'id', label: 'Trans #' },
          { key: 'ts', label: 'Date/Time', render: (r) => fmtTime(r.ts) },
          { key: 'a', label: 'Activities', render: (r) => {
            const f = FEED[r.action] || [r.action, 'System'];
            return <><span className="tag tagCyan">{f[0]}</span> <span className="tag tagYellow">{f[1]}</span> {f[2] || r.details}</>;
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
