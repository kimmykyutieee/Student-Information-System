diff --git a/README.md b/README.md
index 80d17db..2cfcfa5 100644
--- a/README.md
+++ b/README.md
@@ -7,6 +7,9 @@ Built for **IT311 Information Assurance and Security** (Secure Mini System).
 ```
 api/      Node.js + Express + SQLite   all business and security rules live here
 web/      React + Vite                 responsive web portal
+          src/pages/portal.jsx         student portal shell and pages
+          src/pages/admin.jsx          admin / staff portal shell and menu
+          src/pages/manage.jsx         management pages (dashboard, students, grades, audit, backup...)
 mobile/   Expo / React Native          mobile app (students, staff, admin)
 run.js    one-command launcher
 ```
@@ -40,7 +43,7 @@ Phone cannot connect? Allow Node through the firewall (Windows asks once: tick *
 
 ## What the system does
 
-The **student portal** has its own layout: navy top bar with user menu, side menu, a tile dashboard (notifications, subjects, grades, COR, report card, activity feeds, announcements, account settings, help), a calendar that marks days with announcements, a notice board, and a profile page with the student's own activity feed. Staff and administrators get the management layout.
+The **student portal** has its own layout: navy top bar with user menu, side menu, a tile dashboard (notifications, subjects, grades, COR, report card, activity feeds, announcements, account settings, help), a calendar that marks days with announcements, a notice board, and a profile page with the student's own activity feed. Staff and administrators get a management portal with the same look: navy top bar with a user menu, a grouped side menu (Records, Security), breadcrumbs, a footer with clock, and a tile dashboard with statistics, quick-link tiles (students, classes, subjects, announcements, staff, audit log, backup), the announcement calendar, a notice board, charts and recent activity. Staff see only the tiles and menu items their role allows.
 
 | Module | Student | Staff | Admin |
 |---|---|---|---|
@@ -58,7 +61,7 @@ The **student portal** has its own layout: navy top bar with user menu, side men
 | Audit log, integrity check, security alerts | | | ✔ |
 | Backup and restore | | | ✔ |
 
-The web portal adapts to every screen size: a sidebar on desktop, a slide-in menu on tablets and phones, and tables that become cards on small screens. Grade reports and class lists print cleanly (browser Print → Save as PDF).
+Both web portals adapts to every screen size: a sidebar on desktop, a slide-in menu on tablets and phones, and tables that become cards on small screens. Grade reports and class lists print cleanly (browser Print → Save as PDF).
 
 ## Security features (PIT requirements)
 
@@ -96,7 +99,7 @@ The web login shows a full-screen photo, your logo and a dark sign-in card. Save
 - `web/public/login-bg.jpg` : campus photo (about 1920×1080)
 - `web/public/logo.png` : logo with a transparent background (about 500 px wide)
 
-The same logo appears in the student portal's top bar. Set the school name and footer text in `web/src/school.js`. Without the files the pages show a colored background and an "SIS" badge. "Remember Me" saves only the username on that computer, never the password.
+The same logo appears in the top bar of the student and admin/staff portals. Set the school name and footer text in `web/src/school.js`. Without the files the pages show a colored background and an "SIS" badge. "Remember Me" saves only the username on that computer, never the password.
 
 ## Before real use
 
diff --git a/web/src/App.jsx b/web/src/App.jsx
index 95a1779..bb93b35 100644
--- a/web/src/App.jsx
+++ b/web/src/App.jsx
@@ -1,15 +1,8 @@
 import React, { useEffect, useState } from 'react';
 import { api, setToken, hasToken } from './api.js';
-import { SCHOOL, ROLE_LABEL, useRoute, go, Loading } from './ui.jsx';
-import * as M from './pages/manage.jsx';
+import { SCHOOL, go, Loading } from './ui.jsx';
 import { StudentShell } from './pages/portal.jsx';
-
-// Pages each role can open. The server enforces the same rules; this only builds the menu.
-const MENU = {
-  admin: [['dashboard', 'Dashboard', '▦'], ['students', 'Students', '👥'], ['classes', 'Classes & grades', '✎'], ['subjects', 'Subjects', '📚'],
-    ['announcements', 'Announcements', '📣'], ['staff', 'Staff accounts', '🪪'], ['audit', 'Audit log', '🛡'], ['backup', 'Backup & restore', '💾']],
-  staff: [['dashboard', 'Dashboard', '▦'], ['students', 'Students', '👥'], ['classes', 'Classes & grades', '✎'], ['announcements', 'Announcements', '📣']],
-};
+import { AdminShell } from './pages/admin.jsx';
 
 export default function App() {
   const [me, setMe] = useState(null);
@@ -27,7 +20,7 @@ export default function App() {
   if (checking) return <div className="center"><Loading /></div>;
   if (!me) return <Login onDone={(m) => { setMe(m); go('dashboard'); }} />;
   if (me.user.role === 'student') return <StudentShell me={me} onLogout={logout} />;
-  return <Shell me={me} onLogout={logout} />;
+  return <AdminShell me={me} onLogout={logout} />;
 }
 
 const REMEMBER_KEY = 'sis_remember_user';
@@ -92,56 +85,3 @@ function Login({ onDone }) {
     </div>
   );
 }
-
-function Shell({ me, onLogout }) {
-  const route = useRoute();
-  const [menuOpen, setMenuOpen] = useState(false);
-  const role = me.user.role;
-  const items = MENU[role] || [];
-  const page = items.some(([k]) => k === route[0]) ? route[0] : 'dashboard';
-  useEffect(() => setMenuOpen(false), [route.join('/')]);
-  const name = me.student ? `${me.student.firstName} ${me.student.lastName}` : me.user.username;
-  return (
-    <div className={menuOpen ? 'app menuOpen' : 'app'}>
-      <header className="topbar noPrint">
-        <button className="menuBtn" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>☰</button>
-        <a className="brand" href="#/dashboard"><span className="logo small" aria-hidden="true">SIS</span><span>{SCHOOL}</span></a>
-        <div className="userBox">
-          <span className="userName">{name}<small>{ROLE_LABEL[role]}</small></span>
-          <button className="ghost small" onClick={onLogout}>Log out</button>
-        </div>
-      </header>
-      <nav className="sidebar noPrint" aria-label="Main">
-        {items.map(([k, label, icon]) => (
-          <a key={k} href={`#/${k}`} className={page === k ? 'on' : ''} aria-current={page === k ? 'page' : undefined}>
-            <span className="navIcon" aria-hidden="true">{icon}</span>{label}
-          </a>
-        ))}
-        <button className="ghost navLogout" onClick={onLogout}>Log out</button>
-      </nav>
-      <div className="scrim noPrint" onClick={() => setMenuOpen(false)} aria-hidden="true" />
-      <main className="content">
-        {role === 'admin' && <M.AlertBanner />}
-        <ManagePages page={page} sub={route.slice(1)} role={role} />
-      </main>
-    </div>
-  );
-}
-
-function ManagePages({ page, sub, role }) {
-  const isAdmin = role === 'admin';
-  switch (page) {
-    case 'students':
-      if (sub[0] === 'new' && isAdmin) return <M.StudentForm />;
-      if (sub[0] && sub[1] === 'edit' && isAdmin) return <M.StudentForm id={sub[0]} />;
-      if (sub[0]) return <M.StudentDetail id={sub[0]} isAdmin={isAdmin} />;
-      return <M.Students isAdmin={isAdmin} />;
-    case 'classes': return sub[0] ? <M.ClassList subjectId={sub[0]} term={sub[1]} /> : <M.Classes />;
-    case 'subjects': return <M.Subjects />;
-    case 'announcements': return <M.Announcements isAdmin={isAdmin} />;
-    case 'staff': return <M.Staff />;
-    case 'audit': return <M.Audit alertsOnly={sub[0] === 'alerts'} />;
-    case 'backup': return <M.Backup />;
-    default: return <M.Dashboard isAdmin={isAdmin} />;
-  }
-}
diff --git a/web/src/pages/admin.jsx b/web/src/pages/admin.jsx
new file mode 100644
index 0000000..328cde1
--- /dev/null
+++ b/web/src/pages/admin.jsx
@@ -0,0 +1,145 @@
+// The administrator / registrar staff portal: same look as the student portal
+// (navy top bar, grouped side menu, breadcrumbs, footer) with management pages inside.
+import React, { useEffect, useState } from 'react';
+import { SCHOOL_NAME, FOOTER_NAME, VERSION } from '../school.js';
+import { useRoute, SchoolLogo, ROLE_LABEL } from '../ui.jsx';
+import * as M from './manage.jsx';
+import { Icon, Clock } from './portal.jsx';
+
+// Side menu per role. An entry with `items` is a collapsible group. The server enforces the same rules; this only builds the menu.
+const NAV = {
+  admin: [
+    { to: 'dashboard', label: 'Dashboard', icon: 'home' },
+    { label: 'Records', icon: 'people', items: [['students', 'Students'], ['classes', 'Classes & grades'], ['subjects', 'Subjects']] },
+    { to: 'announcements', label: 'Announcements', icon: 'mega' },
+    { to: 'staff', label: 'Staff accounts', icon: 'key' },
+    { label: 'Security', icon: 'shield', items: [['audit', 'Audit log'], ['backup', 'Backup & restore']] },
+  ],
+  staff: [
+    { to: 'dashboard', label: 'Dashboard', icon: 'home' },
+    { label: 'Records', icon: 'people', items: [['students', 'Students'], ['classes', 'Classes & grades']] },
+    { to: 'announcements', label: 'Announcements', icon: 'mega' },
+  ],
+};
+const TITLES = {
+  dashboard: 'Dashboard', students: 'Students', classes: 'Classes & grades', subjects: 'Subjects', announcements: 'Announcements',
+  staff: 'Staff accounts', audit: 'Audit log', backup: 'Backup & restore',
+};
+
+// Breadcrumb trail for the current page: [[label, href?], ...]
+function trail(page, sub) {
+  const t = [[TITLES[page], sub.length ? `#/${page}` : null]];
+  if (page === 'students' && sub[0] === 'new') t.push(['Add student']);
+  else if (page === 'students' && sub[1] === 'edit') t.push(['Student record', `#/students/${sub[0]}`], ['Edit']);
+  else if (page === 'students' && sub[0]) t.push(['Student record']);
+  else if (page === 'classes' && sub[0]) t.push(['Class list']);
+  else if (page === 'audit' && sub[0] === 'alerts') t.push(['Security alerts']);
+  return t;
+}
+
+export function AdminShell({ me, onLogout }) {
+  const route = useRoute();
+  const wide = () => window.matchMedia('(min-width: 901px)').matches;
+  const [navOpen, setNavOpen] = useState(wide);
+  const [userMenu, setUserMenu] = useState(false);
+  const [group, setGroup] = useState({});
+  const role = me.user.role;
+  const nav = NAV[role] || [];
+  const allowed = nav.flatMap((n) => (n.items ? n.items.map(([k]) => k) : [n.to]));
+  const page = allowed.includes(route[0]) ? route[0] : 'dashboard';
+  const sub = allowed.includes(route[0]) ? route.slice(1) : [];
+  const isAdmin = role === 'admin';
+  const name = me.user.username;
+
+  useEffect(() => { if (!wide()) setNavOpen(false); setUserMenu(false); }, [route.join('/')]);
+  useEffect(() => {
+    if (!userMenu) return undefined;
+    const close = (e) => { if (!e.target.closest?.('.pUser')) setUserMenu(false); };
+    const esc = (e) => e.key === 'Escape' && setUserMenu(false);
+    document.addEventListener('click', close); document.addEventListener('keydown', esc);
+    return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', esc); };
+  }, [userMenu]);
+
+  const open = (k, active) => (k in group ? group[k] : active);
+  const toggle = (k, active) => setGroup({ ...group, [k]: !open(k, active) });
+  const link = (to, label, on, icon) => (
+    <a key={to} href={`#/${to}`} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{icon && <Icon n={icon} size={18} />}{label}</a>
+  );
+
+  return (
+    <div className={navOpen ? 'portal adminPortal navOpen' : 'portal adminPortal'}>
+      <header className="pTop noPrint">
+        <button className="pMenu" onClick={() => setNavOpen(!navOpen)} aria-label="Toggle menu" aria-expanded={navOpen}><Icon n="menu" /></button>
+        <a className="pBrand" href="#/dashboard"><SchoolLogo className="pLogo" /><span>{SCHOOL_NAME}</span></a>
+        <div className="pUser">
+          <button className="pUserBtn" onClick={() => setUserMenu(!userMenu)} aria-haspopup="menu" aria-expanded={userMenu}>
+            <span className="pAvatar">{name.slice(0, 2).toUpperCase()}</span>
+            <span className="pUserName">{name}<small>{ROLE_LABEL[role]}</small></span>
+            <span aria-hidden="true">▾</span>
+          </button>
+          {userMenu && (
+            <div className="pDrop" role="menu">
+              <p className="pDropHead">{name}<small>{ROLE_LABEL[role]}</small></p>
+              <button role="menuitem" onClick={onLogout}>⎋ Log Out</button>
+            </div>
+          )}
+        </div>
+      </header>
+
+      <aside className="pSide noPrint" aria-label="Main">
+        <nav>
+          {nav.map((n) => {
+            if (!n.items) return link(n.to, n.label, page === n.to, n.icon);
+            const active = n.items.some(([k]) => k === page);
+            const isOpen = open(n.label, active);
+            return (
+              <React.Fragment key={n.label}>
+                <button className={`grp ${active ? 'active' : ''}`} onClick={() => toggle(n.label, active)} aria-expanded={isOpen}>
+                  <Icon n={n.icon} size={18} />{n.label}<span className="chev">{isOpen ? '⌄' : '‹'}</span>
+                </button>
+                {isOpen && <div className="sub">{n.items.map(([k, label]) => link(k, label, page === k))}</div>}
+              </React.Fragment>
+            );
+          })}
+        </nav>
+      </aside>
+      <div className="pScrim noPrint" onClick={() => setNavOpen(false)} aria-hidden="true" />
+
+      <main className="pMain">
+        <nav className="crumbs noPrint" aria-label="Breadcrumb">
+          <a href="#/dashboard"><Icon n="home" size={14} /> Home</a>
+          {(page === 'dashboard' ? [['Dashboard']] : trail(page, sub)).map(([label, href], i, all) => (
+            <React.Fragment key={label}>
+              <span aria-hidden="true">›</span>
+              {href && i < all.length - 1 ? <a href={href}>{label}</a> : <span aria-current={i === all.length - 1 ? 'page' : undefined}>{label}</span>}
+            </React.Fragment>
+          ))}
+        </nav>
+        {isAdmin && <M.AlertBanner />}
+        <ManagePages page={page} sub={sub} isAdmin={isAdmin} name={name} />
+      </main>
+
+      <footer className="pFoot noPrint">
+        <span>{new Date().getFullYear()} © {FOOTER_NAME} · ver. {VERSION}</span>
+        <span className="pFootRight"><Clock /><label>Choose Language: <select aria-label="Language" defaultValue="en"><option value="en">English</option></select></label></span>
+      </footer>
+    </div>
+  );
+}
+
+function ManagePages({ page, sub, isAdmin, name }) {
+  switch (page) {
+    case 'students':
+      if (sub[0] === 'new' && isAdmin) return <M.StudentForm />;
+      if (sub[0] && sub[1] === 'edit' && isAdmin) return <M.StudentForm id={sub[0]} />;
+      if (sub[0]) return <M.StudentDetail id={sub[0]} isAdmin={isAdmin} />;
+      return <M.Students isAdmin={isAdmin} />;
+    case 'classes': return sub[0] ? <M.ClassList subjectId={sub[0]} term={sub[1]} /> : <M.Classes />;
+    case 'subjects': return <M.Subjects />;
+    case 'announcements': return <M.Announcements isAdmin={isAdmin} />;
+    case 'staff': return <M.Staff />;
+    case 'audit': return <M.Audit alertsOnly={sub[0] === 'alerts'} />;
+    case 'backup': return <M.Backup />;
+    default: return <M.Dashboard isAdmin={isAdmin} name={name} />;
+  }
+}
diff --git a/web/src/pages/manage.jsx b/web/src/pages/manage.jsx
index 805249c..41c9479 100644
--- a/web/src/pages/manage.jsx
+++ b/web/src/pages/manage.jsx
@@ -1,5 +1,6 @@
 import React, { useCallback, useEffect, useState } from 'react';
 import { api, download } from '../api.js';
+import { Tile, Calendar } from './portal.jsx';
 import {
   SCHOOL, PageHead, Table, Stat, Bars, Notice, Field, Badge, Loading, useAction, go,
   fmtGrade, fmtTime, fmtDate, fullName, remarkClass, statusTone, GRADES, YEARS,
@@ -36,7 +37,7 @@ export function AlertBanner() {
 }
 
 /* ---------------- dashboard ---------------- */
-export function Dashboard({ isAdmin }) {
+export function Dashboard({ isAdmin, name }) {
   const [d, setD] = useState(null);
   const [ann, setAnn] = useState([]);
   const [error, setError] = useState('');
@@ -45,35 +46,59 @@ export function Dashboard({ isAdmin }) {
     api('GET', '/announcements').then(setAnn).catch(() => {});
   }, []);
   if (!d) return <Loading error={error} />;
+  const marks = new Set(ann.map((a) => new Date(a.createdAt).toDateString()));
   return (
     <>
-      <PageHead title="Dashboard" sub={d.term ? `Current term: ${d.term}` : 'No enrollments yet'} />
+      <div className="welcome"><span>Welcome back,</span> <b>{name}</b></div>
       <div className="stats">
         <Stat label="Students" value={d.students} note={`${d.active} active`} tone="accent" />
         <Stat label="Subjects" value={d.subjects} />
         <Stat label="Enrollments this term" value={d.enrollments} />
-        <Stat label="Grades pending" value={d.pendingGrades} tone={d.pendingGrades ? 'warn' : ''} note={d.pendingGrades ? 'to be encoded' : 'all encoded'} />
+        <Stat label="Grades pending" value={d.pendingGrades} tone={d.pendingGrades ? 'warn' : 'ok'} note={d.pendingGrades ? 'to be encoded' : 'all encoded'} />
         {isAdmin && <Stat label="Security alerts (24h)" value={d.alerts24h} tone={d.alerts24h ? 'bad' : 'ok'} />}
       </div>
+      <div className="dashGrid">
+        <div className="tiles">
+          <Tile to="students" tone="t-blue" icon="people" label="Students" count={d.students} cls="tall" />
+          <Tile to="classes" tone="t-cyan" icon="edit" label="Classes & Grades" />
+          {isAdmin && <Tile to="students/new" tone="t-green" icon="addUser" label="Add Student" />}
+          {isAdmin && <Tile to="subjects" tone="t-purple" icon="book" label="Subjects" count={d.subjects} />}
+          <Tile to="announcements" tone="t-salmon" icon="mega" label="Announcements" count={ann.length} />
+          {isAdmin && <Tile to="staff" tone="t-orange" icon="key" label="Staff Accounts" />}
+          {isAdmin && <Tile to={d.alerts24h ? 'audit/alerts' : 'audit'} tone={d.alerts24h ? 't-red' : 't-slate'} icon="shield" label="Audit Log" count={d.alerts24h || undefined} />}
+          {isAdmin && <Tile to="backup" tone="t-teal" icon="save" label="Backup & Restore" />}
+        </div>
+        <div className="dashSide">
+          <div className="banner">
+            <span>Current term : <b>{d.term || '—'}</b></span>
+            <small>{d.pendingGrades ? `${d.pendingGrades} grades waiting to be encoded` : 'All grades are encoded'} · {d.enrollments} enrollments</small>
+          </div>
+          <Calendar marks={marks} />
+          <section className="pCard">
+            <h2 className="pCardHead">Notice Board</h2>
+            <div className="pCardBody">
+              {ann.length === 0 && <p className="muted">No announcements.</p>}
+              {ann.slice(0, 3).map((a) => <article key={a.id} className="announce"><h3>{a.title}</h3><p className="muted small">{fmtDate(a.createdAt)}</p><p className="preline">{a.body}</p></article>)}
+              {ann.length > 3 && <p className="small"><a href="#/announcements">See all announcements</a></p>}
+            </div>
+          </section>
+        </div>
+      </div>
       <div className="twoCol">
         <Bars title="Students by course" data={d.byCourse} />
         <Bars title="Students by year level" data={d.byYear} fmt={(y) => `Year ${y}`} />
       </div>
-      <div className="twoCol">
-        <section className="card">
-          <div className="cardHead"><h2>Announcements</h2><a href="#/announcements" className="small">All</a></div>
-          {ann.length === 0 && <p className="muted">No announcements.</p>}
-          {ann.slice(0, 3).map((a) => <article key={a.id} className="announce"><h3>{a.title}</h3><p className="muted small">{fmtDate(a.createdAt)}</p><p className="preline">{a.body}</p></article>)}
-        </section>
-        {isAdmin && (
-          <section className="card">
-            <div className="cardHead"><h2>Recent activity</h2><a href="#/audit" className="small">Audit log</a></div>
+      {isAdmin && (
+        <section className="pCard">
+          <div className="pCardHead feedHeadRow"><h2>Recent activity</h2><a href="#/audit" className="small">Open audit log</a></div>
+          <div className="pCardBody">
             <ul className="activity">
               {d.recent.map((r) => <li key={r.id} className={`sev-${r.severity}`}><b>{r.action}</b> <span className="muted">{r.actor} · {fmtTime(r.ts)}</span><br /><span className="small">{r.details}</span></li>)}
+              {d.recent.length === 0 && <li className="muted">No activity yet.</li>}
             </ul>
-          </section>
-        )}
-      </div>
+          </div>
+        </section>
+      )}
     </>
   );
 }
diff --git a/web/src/pages/portal.jsx b/web/src/pages/portal.jsx
index 3c2203e..623de8b 100644
--- a/web/src/pages/portal.jsx
+++ b/web/src/pages/portal.jsx
@@ -20,10 +20,17 @@ const PATHS = {
   check: 'M19 3h-4.2C14.4 1.8 13.300 1 12 1s-2.400.8-2.800 2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-2 14-4-4 1.400-1.400L10 14.200l6.600-6.600L18 9l-8 8z',
   menu: 'M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z',
   home: 'M12 3 2 12h3v8h5v-6h4v6h5v-8h3z',
+  people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
+  book: 'M18 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM6 4h5v8l-2.5-1.5L6 12V4z',
+  shield: 'M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
+  save: 'M17 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7l-4-4zm-5 16a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-10H5V5h10v4z',
+  key: 'M12.65 10A6 6 0 1 0 12.65 14H17v4h4v-4h2v-4H12.65zM7 14a2 2 0 1 1 0-4 2 2 0 0 1 0 4z',
+  addUser: 'M15 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
+  edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
 };
-const Icon = ({ n, size = 24 }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d={PATHS[n]} /></svg>;
+export const Icon = ({ n, size = 24 }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true"><path d={PATHS[n]} /></svg>;
 
-const initials = (s) => `${s.firstName[0] || ''}${s.lastName[0] || ''}`.toUpperCase();
+export const initials = (s) => `${s.firstName[0] || ''}${s.lastName[0] || ''}`.toUpperCase();
 const upperName = (s) => `${s.lastName}, ${s.firstName}${s.middleName ? ` ${s.middleName[0]}` : ''}`.toUpperCase();
 
 /* ---------- shell ---------- */
@@ -100,7 +107,7 @@ export function StudentShell({ me, onLogout }) {
   );
 }
 
-function Clock() {
+export function Clock() {
   const [now, setNow] = useState(new Date());
   useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
   const d = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase();
@@ -109,7 +116,7 @@ function Clock() {
 }
 
 /* ---------- dashboard ---------- */
-const Tile = ({ to, tone, icon, label, count, cls = '' }) => (
+export const Tile = ({ to, tone, icon, label, count, cls = '' }) => (
   <a href={`#/${to}`} className={`tile ${tone} ${cls}`}>
     <span className="tileIcon"><Icon n={icon} size={cls.includes('tall') ? 64 : 56} /></span>
     <span className="tileLabel"><span>{label}</span>{count !== undefined && <b>{count}</b>}</span>
@@ -159,7 +166,7 @@ function Dashboard({ me }) {
   );
 }
 
-function Calendar({ marks }) {
+export function Calendar({ marks }) {
   const [view, setView] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
   const today = new Date();
   const start = view.getDay();
diff --git a/web/src/styles.css b/web/src/styles.css
index 9f1e8fc..c900099 100644
--- a/web/src/styles.css
+++ b/web/src/styles.css
@@ -254,3 +254,28 @@ textarea { resize: vertical; }
 @media print { .portal { display: block; background: #fff; } .pMain { padding: 0; } .pCard { border: 0; } .pCardBody { padding: 0; } .tile { display: none; } }
 
 .pCardBody > .facts { margin-bottom: 1.25rem; }
+
+/* ================= admin / staff portal (same look as the student portal) ================= */
+.adminPortal { --accent: #1f6fc4; --accent-soft: #dbe9f9; }
+@media (prefers-color-scheme: dark) { .adminPortal { --accent: #6db3f2; --accent-ink: #06223f; --accent-soft: #1b3552; } }
+.pUserName small { display: block; font-size: .7rem; opacity: .75; line-height: 1.1; font-weight: 400; } .pUserName { text-align: left; line-height: 1.15; }
+.pDropHead { margin: 0; padding: .7rem 1rem; border-bottom: 1px solid #e6eaef; font-weight: 600; color: #333; } .pDropHead small { display: block; font-weight: 400; color: #6b7886; }
+.adminPortal .card, .adminPortal .stat { border-color: #dde4ee; border-radius: 4px; }
+.adminPortal .tableWrap:not(.card *) { border-color: #dde4ee; border-radius: 4px; }
+.adminPortal .card > h2:first-child { font: 600 1.05rem var(--sans); padding-bottom: .65rem; margin-bottom: .9rem; border-bottom: 1px solid #e6eaef; }
+.adminPortal .rtable th { background: #f4f6f9; } .adminPortal .rtable tr.clickable:hover { background: #eef3fb; }
+.adminPortal .pageHead h1 { font-size: clamp(1.3rem, 3vw, 1.6rem); }
+.adminPortal .stat.accent { border-left-color: #2a8bd4; }
+.adminPortal .stats { margin-bottom: 1.25rem; }
+.adminPortal .dashGrid { margin-bottom: 1.25rem; }
+.adminPortal .twoCol .card { margin-bottom: 0; } .adminPortal .twoCol { margin-bottom: 1.25rem; }
+.adminPortal .alertBanner { border-radius: 4px; }
+.adminPortal .tile .tileLabel b { background: rgba(255, 255, 255, .25); border-radius: 99px; padding: 0 .55rem; font-size: .95rem; }
+.feedHeadRow { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; } .feedHeadRow h2 { margin: 0; font: inherit; }
+.pCardBody .activity li { background: var(--soft); }
+@media (prefers-color-scheme: dark) {
+  .pDropHead { color: #333; }
+  .adminPortal .card, .adminPortal .stat, .adminPortal .tableWrap:not(.card *) { border-color: var(--line); }
+  .adminPortal .card > h2:first-child { border-color: var(--line); }
+  .adminPortal .rtable th { background: var(--soft); } .adminPortal .rtable tr.clickable:hover { background: var(--soft); }
+}
