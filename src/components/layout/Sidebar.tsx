import { useEffect, useState, type Ref } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import AdminIcon from "../admin/AdminIcons";
import type { UserRole } from "../../types/user";
import { APP_LOCATION, APP_MARK_URL, APP_NAME, ROLE_LABELS } from "../../utils/constants";
import { getActiveSidebarItem, sidebarGroups } from "./sidebarNavigation";
import "./roleSidebar.css";

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
});

interface SidebarProps {
  isCollapsed: boolean;
  drawerRef?: Ref<HTMLElement>;
  onNavigate?: () => void;
  onToggle: () => void;
  role: UserRole;
}

function Sidebar({ drawerRef, isCollapsed, onNavigate, onToggle, role }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { signOut, user } = useAuth();
  const [activeAdminItem, setActiveAdminItem] = useState("dashboard");
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const adminMenu = [
    { id: "dashboard", href: "/admin", icon: "chart", label: "Bảng điều khiển" },
    { id: "statistics", href: "#statistics", icon: "activity", label: "Thống kê" },
    { id: "accounts", href: "#accounts", icon: "users", label: "Quản lý tài khoản" },
    { id: "activity-log", href: "#activity-log", icon: "clock", label: "Nhật ký hoạt động" },
    { id: "settings", href: "#settings", icon: "settings", label: "Cài đặt" },
  ] as const;

  function handleLogout() {
    const username = user?.id || user?.email;
    if (role === "police" && username) {
      const payload = JSON.stringify({ Username: username });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(
          `${import.meta.env.VITE_API_URL || "https://be-police-n8zf.onrender.com"}/api/police/me/location/end`,
          new Blob([payload], { type: "application/json" }),
        );
      }
    }

    void signOut().then(() => navigate("/login", { replace: true }));
  }

  useEffect(() => {
    const intervalId = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const sidebarDate = dateFormat.format(currentTime);
  const sidebarTime = timeFormat.format(currentTime);

  if (role !== "admin") {
    const activeItem = getActiveSidebarItem(role, location.pathname, location.hash);
    const accountName = user?.name || user?.email || ROLE_LABELS[role];

    return (
      <aside className="role-sidebar" ref={drawerRef} aria-label="Thanh điều hướng">
        <div className="role-sidebar-brand">
          <span className="role-sidebar-mark" role={isCollapsed ? "img" : undefined}
            aria-label={isCollapsed ? `${APP_NAME} · ${APP_LOCATION}` : undefined}
            data-tooltip={`${APP_NAME} · ${APP_LOCATION}`} tabIndex={isCollapsed ? 0 : undefined}>
            <img src={APP_MARK_URL} alt="" width="40" height="40" />
          </span>
          <div className="role-sidebar-brand-copy">
            <strong>{APP_NAME}</strong>
            <small>{APP_LOCATION}</small>
          </div>
          <button className="role-sidebar-toggle" type="button" onClick={onToggle} aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}>
            <AdminIcon name={isCollapsed ? "chevronRight" : "chevronLeft"} />
          </button>
          <button className="role-sidebar-close" type="button" aria-label="Đóng thanh điều hướng" onClick={onNavigate}>
            <AdminIcon name="close" />
          </button>
        </div>

        <nav className="role-sidebar-nav" aria-label="Điều hướng bảng điều khiển">
          {sidebarGroups[role].map((group) => (
            <section className="role-sidebar-group" key={group.label} aria-label={group.label}>
              <h2>{group.label}</h2>
              {group.items.map((item) => (
                <Link className="role-sidebar-link" key={item.to} to={item.to} onClick={onNavigate}
                  aria-current={activeItem === item ? (item.to.includes("#") ? "location" : "page") : undefined}
                  aria-label={item.label} data-tooltip={item.label}>
                  <span className="role-sidebar-icon"><AdminIcon name={item.icon} /></span>
                  <span className="role-sidebar-link-label">{item.label}</span>
                </Link>
              ))}
            </section>
          ))}
        </nav>

        <div className="role-sidebar-footer">
          <div className="role-sidebar-status" role="group" tabIndex={isCollapsed ? 0 : undefined}
            aria-label={`TP.HCM · ${sidebarDate} · ${sidebarTime} · Hệ thống hoạt động`}
            data-tooltip={`TP.HCM · ${sidebarDate} · ${sidebarTime} · Hệ thống hoạt động`}>
            <span className="role-sidebar-icon"><AdminIcon name="clock" /></span>
            <div className="role-sidebar-status-copy">
              <div><time dateTime={currentTime.toISOString()}>{sidebarTime}</time><span>TP.HCM · {sidebarDate}</span></div>
              <small><i aria-hidden="true" /> Hệ thống hoạt động</small>
            </div>
          </div>
          <div className="role-sidebar-account" role="group" tabIndex={isCollapsed ? 0 : undefined}
            aria-label={`${accountName} · ${ROLE_LABELS[role]}`} data-tooltip={`${accountName} · ${ROLE_LABELS[role]}`}>
            <span className="role-sidebar-icon">
              {user?.avatarUrl
                ? <img alt="" src={user.avatarUrl} referrerPolicy="no-referrer" />
                : <AdminIcon name="user" />}
            </span>
            <div className="role-sidebar-account-copy"><strong>{accountName}</strong><small>{ROLE_LABELS[role]}</small></div>
          </div>
          <button className="role-sidebar-link role-sidebar-signout" type="button" onClick={handleLogout}
            aria-label="Đăng xuất" data-tooltip="Đăng xuất">
            <span className="role-sidebar-icon"><AdminIcon name="logout" /></span>
            <span className="role-sidebar-link-label">Đăng xuất</span>
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="sidebar-brand-mark" aria-hidden="true">
          <img src={APP_MARK_URL} alt="" width="42" height="42" />
        </span>
        <span className="sidebar-brand-text">
          <strong>{APP_NAME}</strong>
          <small>{APP_LOCATION}</small>
        </span>
        <button
          className="sidebar-toggle"
          type="button"
          onClick={onToggle}
          aria-label={isCollapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
          aria-pressed={isCollapsed}
        >
          <span aria-hidden="true">{isCollapsed ? ">" : "<"}</span>
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="Điều hướng bảng điều khiển" onClick={onNavigate}>
        {adminMenu.map((item) => (
          <a
            className={activeAdminItem === item.id ? "is-active" : ""}
            href={item.href}
            key={item.id}
            title={item.label}
            data-tooltip={item.label}
            onClick={(event) => {
              setActiveAdminItem(item.id);
              if (!item.href.startsWith("#")) {
                event.preventDefault();
                navigate(item.href);
              }
            }}
          >
            <span className="sidebar-nav-icon" aria-hidden="true"><AdminIcon name={item.icon} /></span>
            <span className="sidebar-nav-label">{item.label}</span>
          </a>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-status-card" aria-label="Trạng thái hệ thống">
          <span>TP.HCM</span>
          <strong>{sidebarDate}</strong>
          <time dateTime={currentTime.toISOString()}>{sidebarTime}</time>
          <small>Hệ thống hoạt động</small>
        </div>

        <button className="sidebar-logout" type="button" data-tooltip="Đăng xuất" onClick={handleLogout}>
          <span className="sidebar-nav-icon" aria-hidden="true">
            <AdminIcon name="logout" />
          </span>
          <span className="sidebar-nav-label">Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
