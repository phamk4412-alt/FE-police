import { useAuth } from "../../auth/AuthContext";
import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import AdminIcon from "../admin/AdminIcons";
import type { UserRole } from "../../types/user";
import { APP_NAME, ROLE_LABELS, SUPPORT_TAB_PATHS, type SupportTab } from "../../utils/constants";
import "./headerNavigation.css";

interface HeaderProps {
  activeUserTab?: "home" | "map" | "news" | "wanted";
  activeSupportTab?: SupportTab;
  isMobileNavOpen?: boolean;
  onMenuClick?: () => void;
  onSupportTabChange?: (tab: SupportTab) => void;
  onUserTabChange?: (tab: "home" | "map" | "news" | "wanted") => void;
  role: UserRole;
}

const userTabs = [
  { id: "home", to: "/user", label: "Trang chủ", icon: "chart" },
  { id: "map", to: "/user/map", label: "Bản đồ", icon: "map" },
  { id: "news", to: "/user/news", label: "Tin tức", icon: "file" },
  { id: "wanted", to: "/user/truy-na", label: "Truy nã", icon: "shield" },
] as const;

const supportTabs = [
  { id: "duty", label: "Thường trực", icon: "activity" },
  { id: "tracking", label: "Theo dõi Công an", icon: "users" },
  { id: "iot", label: "Giám sát IoT", icon: "camera" },
  { id: "pursuit", label: "Truy bắt", icon: "shield" },
  { id: "review", label: "Duyệt vụ việc", icon: "review" },
  { id: "news", label: "Tin tức", icon: "file" },
] as const;

function Header({
  isMobileNavOpen = false,
  onMenuClick,
  role,
}: HeaderProps) {
  const { user } = useAuth();
  const location = useLocation();
  const navigationRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const displayName = user?.name || ROLE_LABELS[role];
  const hasPageNavigation = role === "user" || role === "support";

  // Existing Support drawers and decorative layers share the header's actual height.
  useEffect(() => {
    const header = headerRef.current;
    const main = header?.parentElement;
    if (role !== "support" || !header || !main) return;
    const previous = main.style.getPropertyValue("--support-header-height");
    const syncHeight = () => main.style.setProperty("--support-header-height", `${header.getBoundingClientRect().height}px`);
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(header);
    return () => {
      observer.disconnect();
      if (previous) main.style.setProperty("--support-header-height", previous);
      else main.style.removeProperty("--support-header-height");
    };
  }, [role]);

  useEffect(() => {
    const navigation = navigationRef.current;
    if (!navigation) return;
    const revealActiveItem = () => {
      const active = navigation.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active || navigation.scrollWidth <= navigation.clientWidth) return;
      const item = active.getBoundingClientRect();
      const viewport = navigation.getBoundingClientRect();
      navigation.scrollLeft += item.left - viewport.left - (navigation.clientWidth - item.width) / 2;
    };
    revealActiveItem();
    const observer = new ResizeObserver(revealActiveItem);
    observer.observe(navigation);
    return () => observer.disconnect();
  }, [location.pathname, role]);

  return (
    <header ref={headerRef} className={`dashboard-header${hasPageNavigation ? ` header-with-page-nav header-for-${role}` : ""}`}>
      <div className="dashboard-header-title">
        <button
          aria-expanded={isMobileNavOpen}
          aria-label={isMobileNavOpen ? "Đóng menu" : "Mở menu"}
          className="header-menu-button"
          type="button"
          onClick={onMenuClick}
        >
          <AdminIcon name={isMobileNavOpen ? "close" : "menu"} />
        </button>
        <div>
          <p className="eyebrow">{ROLE_LABELS[role]}</p>
          <h1>{APP_NAME}</h1>
        </div>
      </div>

      {role === "user" ? (
        <nav ref={navigationRef} className="header-page-nav" aria-label="Chuyển trang người dân">
          {userTabs.map((tab) => (
            <NavLink
              className={({ isActive }) => isActive ? "is-active" : undefined}
              key={tab.id}
              to={tab.to}
              end={tab.id !== "news"}
            >
              <AdminIcon name={tab.icon} />
              {tab.label}
            </NavLink>
          ))}
        </nav>
      ) : null}
      {role === "support" ? (
        <nav ref={navigationRef} className="header-page-nav" aria-label="Chuyển trang hỗ trợ">
          {supportTabs.map((tab) => (
            <NavLink
              className={({ isActive }) => isActive ? "is-active" : undefined}
              key={tab.id}
              to={SUPPORT_TAB_PATHS[tab.id]}
              end={tab.id === "duty"}
            >
              <AdminIcon name={tab.icon} />
              {tab.label}
            </NavLink>
          ))}
        </nav>
      ) : null}

      <div className="dashboard-header-actions">
        <span className="header-live-indicator" title="Hệ thống đang hoạt động">
          <span aria-hidden="true" />
          Trực tuyến
        </span>
        <div className="header-profile-chip">
          {user?.avatarUrl ? (
            <img
              alt=""
              className="header-profile-avatar"
              referrerPolicy="no-referrer"
              src={user.avatarUrl}
            />
          ) : (
            <span aria-hidden="true" className="header-profile-avatar">
              {displayName.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="header-profile-text">
            <strong>{displayName}</strong>
            <small>{ROLE_LABELS[role]}</small>
          </span>
        </div>
      </div>
    </header>
  );
}

export default Header;
