import type { AdminIconName } from "../admin/AdminIcons";
import type { UserRole } from "../../types/user";
import { POLICE_HISTORY_PATH, ROLE_HOME_PATHS, SUPPORT_TAB_PATHS } from "../../utils/constants";

export type SidebarRole = Exclude<UserRole, "admin">;

export type SidebarItem = {
  label: string;
  to: string;
  icon: AdminIconName;
  includeChildren?: boolean;
};

type SidebarGroup = { label: string; items: SidebarItem[] };

// One menu per role: the sidebar on desktop and the bottom tab bar on mobile both read
// these groups, so labels and destinations stay identical everywhere.
export const sidebarGroups: Record<SidebarRole, SidebarGroup[]> = {
  user: [
    { label: "Dịch vụ", items: [
      { label: "Trang chủ", to: ROLE_HOME_PATHS.user, icon: "shield" },
      { label: "Bản đồ", to: "/user/map", icon: "map" },
      { label: "Tin tức", to: "/user/news", icon: "file", includeChildren: true },
    ] },
  ],
  support: [
    { label: "Điều hành", items: [
      { label: "Thường trực", to: SUPPORT_TAB_PATHS.duty, icon: "activity" },
      { label: "Duyệt vụ việc", to: SUPPORT_TAB_PATHS.review, icon: "review" },
      { label: "Theo dõi Công an", to: SUPPORT_TAB_PATHS.tracking, icon: "users", includeChildren: true },
    ] },
    { label: "Nội dung", items: [
      { label: "Tin tức", to: SUPPORT_TAB_PATHS.news, icon: "file", includeChildren: true },
    ] },
  ],
  police: [
    { label: "Điều hành", items: [
      { label: "Bảng điều khiển", to: ROLE_HOME_PATHS.police, icon: "chart" },
      { label: "Vụ việc", to: `${ROLE_HOME_PATHS.police}#incidents`, icon: "review" },
      { label: "Bản đồ", to: `${ROLE_HOME_PATHS.police}#map`, icon: "map" },
      { label: "Lịch sử vụ việc", to: POLICE_HISTORY_PATH, icon: "clock" },
    ] },
  ],
};

/** Short labels for the mobile tab bar, where width is tight. */
export const mobileTabLabels: Partial<Record<string, string>> = {
  "Bảng điều khiển": "Tổng quan",
  "Theo dõi Công an": "Công an",
  "Duyệt vụ việc": "Duyệt",
  "Lịch sử vụ việc": "Lịch sử",
  "Thường trực": "Trực",
};

const normalizePath = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

export function getActiveSidebarItem(role: SidebarRole, pathname: string, hash: string): SidebarItem | undefined {
  const current = normalizePath(pathname);
  const items = sidebarGroups[role].flatMap((group) => group.items);
  const fragment = items.find(({ to }) => {
    const [path, section] = to.split("#");
    return section && hash === `#${section}` && (!path || normalizePath(path) === current);
  });
  return fragment ?? items.find(({ to, includeChildren }) =>
    !to.includes("#") && (current === to || (includeChildren && current.startsWith(`${to}/`))),
  );
}
