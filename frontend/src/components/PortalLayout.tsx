import type { PropsWithChildren } from "react";
import { NavLink, Outlet } from "react-router-dom";

export type PortalNavItem = { to: string; label: string; mark: string };

const portals = [
  { to: "/candidate", label: "Candidate" },
  { to: "/admin", label: "Administration" },
  { to: "/department", label: "Department" },
  { to: "/operations", label: "Operations" }
];

export function PortalLayout({
  role,
  title,
  description,
  navigation
}: {
  role: string;
  title: string;
  description: string;
  navigation: PortalNavItem[];
}) {
  return <div className="app-shell">
    <aside className="sidebar">
      <NavLink to="/candidate" className="brand-lockup" aria-label="ParikshaHub home">
        <span className="brand-seal">PH</span>
        <span><strong>ParikshaHub</strong><small>Examination services</small></span>
      </NavLink>
      <div className="sidebar-role">
        <span className="sidebar-role-label">CURRENT PORTAL</span>
        <strong>{role}</strong>
      </div>
      <nav className="side-navigation" aria-label={`${role} navigation`}>
        {navigation.map(item => <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/candidate" || item.to === "/admin" || item.to === "/department" || item.to === "/operations"}
          className={({ isActive }) => `side-link${isActive ? " side-link-active" : ""}`}
        >
          <span className="nav-mark" aria-hidden="true">{item.mark}</span>
          <span>{item.label}</span>
        </NavLink>)}
      </nav>
      <div className="sidebar-footer">
        <span className="local-indicator" />
        <span><strong>Local development</strong><small>Private workstation</small></span>
      </div>
    </aside>
    <div className="main-column">
      <header className="topbar">
        <div className="topbar-title"><span>Government examination management</span><strong>{title}</strong></div>
        <nav className="portal-switcher" aria-label="Switch portal">
          {portals.map(portal => <NavLink
            key={portal.to}
            to={portal.to}
            className={({ isActive }) => `portal-tab${isActive ? " portal-tab-active" : ""}`}
          >{portal.label}</NavLink>)}
        </nav>
      </header>
      <main className="main-content">
        <div className="content-intro">
          <span className="role-chip">{role}</span>
          <p>{description}</p>
        </div>
        <Outlet />
      </main>
      <footer className="page-footer">
        <span>ParikshaHub · Local assessment environment</span>
        <span>Service availability is shown from live API health checks.</span>
      </footer>
    </div>
  </div>;
}

export function PageFrame({ children }: PropsWithChildren) {
  return <div className="page-frame">{children}</div>;
}

export function LinkButton({ to, children }: PropsWithChildren<{ to: string }>) {
  return <NavLink className="button button-secondary" to={to}>{children}</NavLink>;
}
