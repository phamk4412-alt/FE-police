import { Link, useLocation } from "react-router-dom";
import AdminIcon from "../admin/AdminIcons";
import { getActiveSidebarItem, mobileTabLabels, sidebarGroups, type SidebarRole } from "./sidebarNavigation";

/**
 * Bottom tab bar for phones and small tablets (≤980px). It shows the same items as the
 * desktop sidebar; account details and sign-out stay in the drawer behind the menu button.
 */
function MobileTabBar({ role }: { role: SidebarRole }) {
  const location = useLocation();
  const activeItem = getActiveSidebarItem(role, location.pathname, location.hash);
  const items = sidebarGroups[role].flatMap((group) => group.items);

  return (
    <nav className="mobile-tabbar" aria-label="Điều hướng nhanh">
      {items.map((item) => (
        <Link
          aria-current={activeItem === item ? (item.to.includes("#") ? "location" : "page") : undefined}
          className="mobile-tabbar-link"
          key={item.to}
          to={item.to}
        >
          <AdminIcon name={item.icon} />
          <span>{mobileTabLabels[item.label] ?? item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export default MobileTabBar;
