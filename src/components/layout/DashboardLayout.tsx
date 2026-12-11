import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import "./dashboardShell.css";
import type { UserRole } from "../../types/user";
import Header from "./Header";
import MobileTabBar from "./MobileTabBar";
import Sidebar from "./Sidebar";

interface DashboardLayoutProps {
  children: ReactNode;
  role: UserRole;
}

function DashboardLayout({ children, role }: DashboardLayoutProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const menuTriggerRef = useRef<HTMLElement | null>(null);
  const location = useLocation();
  const groupedSidebar = role !== "admin";

  useEffect(() => {
    if (!groupedSidebar || (location.hash !== "#map" && location.hash !== "#incidents")) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [groupedSidebar, location.hash, location.key]);

  useEffect(() => {
    if (!isMobileNavOpen) {
      return;
    }

    const drawer = groupedSidebar ? drawerRef.current : null;
    const trigger = menuTriggerRef.current;
    const mobile = window.matchMedia("(max-width: 980px)");
    const focusable = () => Array.from(drawer?.querySelectorAll<HTMLElement>(
      'a[href], button:not(:disabled), [tabindex="0"]',
    ) ?? []).filter((element) => element.getClientRects().length > 0);

    drawer?.querySelector<HTMLElement>(".role-sidebar-close")?.focus({ preventScroll: true });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsMobileNavOpen(false);
      }
      if (event.key !== "Tab" || !drawer) return;
      const items = focusable();
      const first = items[0];
      const last = items.at(-1);
      const active = document.activeElement;
      if (!drawer.contains(active) || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }

    function handleResize(event: MediaQueryListEvent) {
      if (!event.matches) setIsMobileNavOpen(false);
    }

    document.body.classList.add("is-nav-locked");
    window.addEventListener("keydown", handleKeyDown);
    if (drawer) mobile.addEventListener("change", handleResize);

    return () => {
      document.body.classList.remove("is-nav-locked");
      window.removeEventListener("keydown", handleKeyDown);
      if (drawer) {
        mobile.removeEventListener("change", handleResize);
        if (mobile.matches && trigger?.isConnected) trigger.focus({ preventScroll: true });
      }
    };
  }, [groupedSidebar, isMobileNavOpen]);

  return (
    <div
      className={`dashboard-shell ${groupedSidebar ? "has-role-sidebar" : ""} ${role === "support" || role === "police" ? `is-${role}` : ""} ${isSidebarCollapsed ? "is-sidebar-collapsed" : ""} ${
        isMobileNavOpen ? "is-mobile-nav-open" : ""
      }`}
    >
      <a className="skip-link" href="#main-content">
        Bỏ qua đến nội dung chính
      </a>
      <Sidebar
        drawerRef={drawerRef}
        isCollapsed={isSidebarCollapsed}
        onNavigate={() => setIsMobileNavOpen(false)}
        onToggle={() => setIsSidebarCollapsed((current) => !current)}
        role={role}
      />
      <button
        aria-hidden={!isMobileNavOpen}
        aria-label="Đóng menu"
        className="sidebar-backdrop"
        tabIndex={isMobileNavOpen && !groupedSidebar ? 0 : -1}
        type="button"
        onClick={() => setIsMobileNavOpen(false)}
      />
      <div className="dashboard-main" inert={groupedSidebar && isMobileNavOpen}>
        <Header
          isMobileNavOpen={isMobileNavOpen}
          onMenuClick={() => {
            if (document.activeElement instanceof HTMLElement) menuTriggerRef.current = document.activeElement;
            setIsMobileNavOpen((current) => !current);
          }}
          role={role}
        />
        <main className="dashboard-content" id="main-content" tabIndex={-1}>{children}</main>
        {role !== "admin" ? <MobileTabBar role={role} /> : null}
      </div>
    </div>
  );
}

export default DashboardLayout;
