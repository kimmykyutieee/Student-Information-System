// The administrator / registrar staff portal: same look as the student portal
// (navy top bar, grouped side menu, breadcrumbs, footer) with management pages inside.
import React, { useEffect, useState } from 'react';
import { SCHOOL_NAME, FOOTER_NAME, VERSION } from '../school.js';
import { useRoute, SchoolLogo, ROLE_LABEL } from '../ui.jsx';
import * as M from './manage.jsx';
import { Icon, Clock, ThemeSwitch } from './portal.jsx';

// Side menu per role. An entry with `items` is a collapsible group. The server enforces the same rules; this only builds the menu.
const NAV = {
  admin: [
    { to: 'dashboard', label: 'Dashboard', icon: 'home' },
    { label: 'Records', icon: 'people', items: [['students', 'Students'], ['classes', 'Classes & grades'], ['subjects', 'Subjects']] },
    { to: 'announcements', label: 'Announcements', icon: 'mega' },
    { to: 'staff', label: 'Staff accounts', icon: 'key' },
    { label: 'Security', icon: 'shield', items: [['audit', 'Audit log'], ['backup', 'Backup & restore']] },
  ],
  staff: [
    { to: 'dashboard', label: 'Dashboard', icon: 'home' },
    { label: 'Records', icon: 'people', items: [['students', 'Students'], ['classes', 'Classes & grades']] },
    { to: 'announcements', label: 'Announcements', icon: 'mega' },
  ],
};
const TITLES = {
  dashboard: 'Dashboard', students: 'Students', classes: 'Classes & grades', subjects: 'Subjects', announcements: 'Announcements',
  staff: 'Staff accounts', audit: 'Audit log', backup: 'Backup & restore',
};

// Breadcrumb trail for the current page: [[label, href?], ...]
function trail(page, sub) {
  const t = [[TITLES[page], sub.length ? `#/${page}` : null]];
  if (page === 'students' && sub[0] === 'new') t.push(['Add student']);
  else if (page === 'students' && sub[1] === 'edit') t.push(['Student record', `#/students/${sub[0]}`], ['Edit']);
  else if (page === 'students' && sub[0]) t.push(['Student record']);
  else if (page === 'classes' && sub[0]) t.push(['Class list']);
  else if (page === 'audit' && sub[0] === 'alerts') t.push(['Security alerts']);
  return t;
}

export function AdminShell({ me, onLogout, theme, onToggleTheme }) {
  const route = useRoute();
  const wide = () => window.matchMedia('(min-width: 901px)').matches;
  const [navOpen, setNavOpen] = useState(wide);
  const [userMenu, setUserMenu] = useState(false);
  const [group, setGroup] = useState({});
  const role = me.user.role;
  const nav = NAV[role] || [];
  const allowed = nav.flatMap((n) => (n.items ? n.items.map(([k]) => k) : [n.to]));
  const page = allowed.includes(route[0]) ? route[0] : 'dashboard';
  const sub = allowed.includes(route[0]) ? route.slice(1) : [];
  const isAdmin = role === 'admin';
  const name = me.user.username;

  useEffect(() => { if (!wide()) setNavOpen(false); setUserMenu(false); }, [route.join('/')]);
  useEffect(() => {
    if (!userMenu) return undefined;
    const close = (e) => { if (!e.target.closest?.('.pUser')) setUserMenu(false); };
    const esc = (e) => e.key === 'Escape' && setUserMenu(false);
    document.addEventListener('click', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
  }, [userMenu]);

  const open = (k, active) => (k in group ? group[k] : active);
  const toggle = (k, active) => setGroup({ ...group, [k]: !open(k, active) });
  const link = (to, label, on, icon) => (
    <a key={to} href={`#/${to}`} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{icon && <Icon n={icon} size={18} />}{label}</a>
  );

  return (
    <div className={navOpen ? 'portal adminPortal navOpen' : 'portal adminPortal'}>
      <header className="pTop noPrint">
        <button className="pMenu" onClick={() => setNavOpen(!navOpen)} aria-label="Toggle menu" aria-expanded={navOpen}><Icon n="menu" /></button>
        <a className="pBrand" href="#/dashboard"><SchoolLogo className="pLogo" /><span>{SCHOOL_NAME}</span></a>
        <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
        <div className="pUser">
          <button className="pUserBtn" onClick={() => setUserMenu(!userMenu)} aria-haspopup="menu" aria-expanded={userMenu}>
            <span className="pAvatar">{name.slice(0, 2).toUpperCase()}</span>
            <span className="pUserName">{name}<small>{ROLE_LABEL[role]}</small></span>
            <span aria-hidden="true">▾</span>
          </button>
          {userMenu && (
            <div className="pDrop" role="menu">
              <p className="pDropHead">{name}<small>{ROLE_LABEL[role]}</small></p>
              <button role="menuitem" onClick={onLogout}>⎋ Log Out</button>
            </div>
          )}
        </div>
      </header>

      <aside className="pSide noPrint" aria-label="Main">
        <nav>
          {nav.map((n) => {
            if (!n.items) return link(n.to, n.label, page === n.to, n.icon);
            const active = n.items.some(([k]) => k === page);
            const isOpen = open(n.label, active);
            return (
              <React.Fragment key={n.label}>
                <button className={`grp ${active ? 'active' : ''}`} onClick={() => toggle(n.label, active)} aria-expanded={isOpen}>
                  <Icon n={n.icon} size={18} />{n.label}<span className="chev">{isOpen ? '⌄' : '‹'}</span>
                </button>
                {isOpen && <div className="sub">{n.items.map(([k, label]) => link(k, label, page === k))}</div>}
              </React.Fragment>
            );
          })}
        </nav>
      </aside>
      <div className="pScrim noPrint" onClick={() => setNavOpen(false)} aria-hidden="true" />

      <main className="pMain">
        <nav className="crumbs noPrint" aria-label="Breadcrumb">
          <a href="#/dashboard"><Icon n="home" size={14} /> Home</a>
          {(page === 'dashboard' ? [['Dashboard']] : trail(page, sub)).map(([label, href], i, all) => (
            <React.Fragment key={label}>
              <span aria-hidden="true">›</span>
              {href && i < all.length - 1 ? <a href={href}>{label}</a> : <span aria-current={i === all.length - 1 ? 'page' : undefined}>{label}</span>}
            </React.Fragment>
          ))}
        </nav>
        {isAdmin && <M.AlertBanner />}
        <ManagePages page={page} sub={sub} isAdmin={isAdmin} name={name} />
      </main>

      <footer className="pFoot noPrint">
        <span>{new Date().getFullYear()} © {FOOTER_NAME} · ver. {VERSION}</span>
        <span className="pFootRight"><Clock /><label>Choose Language: <select aria-label="Language" defaultValue="en"><option value="en">English</option></select></label></span>
      </footer>
    </div>
  );
}

function ManagePages({ page, sub, isAdmin, name }) {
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
    default: return <M.Dashboard isAdmin={isAdmin} name={name} />;
  }
}
