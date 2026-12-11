import { useAuth } from "../../auth/AuthContext";
import AdminIcon from "../admin/AdminIcons";
import ThemeToggle from "../common/ThemeToggle";
import type { UserRole } from "../../types/user";
import { APP_NAME, ROLE_LABELS } from "../../utils/constants";

interface HeaderProps {
  isMobileNavOpen?: boolean;
  onMenuClick?: () => void;
  role: UserRole;
}

// Page navigation lives only in the sidebar (desktop) and the bottom tab bar (mobile).
function Header({ isMobileNavOpen = false, onMenuClick, role }: HeaderProps) {
  const { user } = useAuth();
  const displayName = user?.name || ROLE_LABELS[role];

  return (
    <header className="dashboard-header">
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

      <div className="dashboard-header-actions">
        <ThemeToggle />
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
