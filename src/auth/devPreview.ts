/**
 * Dev-only UI preview: open http://localhost:5173/?preview=<role> to view a
 * dashboard with a fake signed-in user, without a backend account.
 *
 * Every caller guards with `import.meta.env.DEV`, so production builds drop
 * this code entirely and the preview can never bypass login on the real site.
 */
import type { UserRole } from "../types/user";
import type { AuthUser } from "./AuthContext";
import { isUserRole } from "./roleSelection";

const STORAGE_KEY = "police.devPreviewRole";

const ROLE_PATHS: Record<UserRole, string> = {
  admin: "/admin",
  police: "/police",
  support: "/support",
  user: "/user",
};

const ROLE_NAMES: Record<UserRole, string> = {
  admin: "Quản trị viên (xem thử)",
  police: "Cán bộ Công an (xem thử)",
  support: "Nhân viên Hỗ trợ (xem thử)",
  user: "Người dân (xem thử)",
};

function readStoredRole(): UserRole | null {
  try {
    const role = window.sessionStorage.getItem(STORAGE_KEY);
    return role && isUserRole(role) ? role : null;
  } catch {
    return null;
  }
}

/** Reads ?preview=<role> (or a preview started earlier in this tab) and returns the fake user. */
export function startDevPreview(): AuthUser | null {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("preview")?.trim().toLowerCase();
  let role = readStoredRole();

  if (requested === "off") {
    stopDevPreview();
    return null;
  }

  if (requested && isUserRole(requested)) {
    role = requested;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, role);
    } catch {
      // Without storage the preview lasts until the next reload.
    }
    // Land on the role's dashboard and drop the query string.
    window.history.replaceState(null, "", ROLE_PATHS[role]);
  }

  if (!role) return null;

  return {
    avatarUrl: null,
    email: `${role}@preview.local`,
    id: `dev-preview-${role}`,
    name: ROLE_NAMES[role],
    role,
    roles: [role],
  };
}

export function stopDevPreview() {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
