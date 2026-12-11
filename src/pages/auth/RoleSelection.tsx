import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import AdminIcon, { type AdminIconName } from "../../components/admin/AdminIcons";
import PoliceMascot from "../../components/common/PoliceMascot";
import type { UserRole } from "../../types/user";
import { ROLE_HOME_PATHS, ROLE_LABELS } from "../../utils/constants";
import ThemeToggle from "../../components/common/ThemeToggle";
import "./auth.css";

const roleDetails: Record<UserRole, { icon: AdminIconName; description: string }> = {
  admin: { icon: "admin", description: "Quản lý tài khoản, phân quyền và theo dõi hệ thống." },
  police: { icon: "police", description: "Theo dõi vụ việc và tình hình an ninh trên bản đồ." },
  support: { icon: "support", description: "Tiếp nhận, hỗ trợ xử lý vụ việc và quản lý tin tức." },
  user: { icon: "user", description: "Gửi báo cáo sự cố và theo dõi thông tin an ninh quanh bạn." },
};

function RoleSelection() {
  const { isLoaded, isSignedIn, user, selectedRole, selectRole, signOut } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null);

  if (!isLoaded) {
    return <main className="auth-loading">Đang tải...</main>;
  }
  if (!isSignedIn || !user) {
    return <Navigate to="/login" replace />;
  }

  async function handleSelect(role: UserRole) {
    setPendingRole(role);
    setError("");
    try {
      if (await selectRole(role)) {
        navigate(ROLE_HOME_PATHS[role], { replace: true });
      } else {
        setError("Không thể chọn vai trò. Vui lòng đăng nhập lại.");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không thể chọn vai trò. Vui lòng thử lại.");
    } finally {
      setPendingRole(null);
    }
  }

  return (
    <main className="auth-page">
      <header className="auth-top">
        <Link className="auth-brand" to="/">
          <strong>Cảnh sát TP.HCM</strong>
          <span>Trung tâm điều hành thông minh</span>
        </Link>
        <div className="auth-top-end">
          <ThemeToggle />
          <button className="auth-back" type="button" disabled={pendingRole !== null} onClick={() => void signOut()}>Đăng xuất</button>
        </div>
      </header>
      <div className="auth-grid">
        <section className="auth-intro" aria-labelledby="role-selection-title">
          <h1 id="role-selection-title">Chọn vai trò.</h1>
          <p className="auth-lead">Xin chào <strong>{user.name || user.email}</strong>. Chọn vai trò để vào bảng điều khiển.</p>
          {user.email ? <p className="auth-meta">{user.email} · {user.roles.length} vai trò</p> : null}
        </section>

        <section className="auth-panel" aria-labelledby="role-selection-heading">
          <h2 id="role-selection-heading">Vai trò của bạn</h2>
          <ul className="auth-roles">
            {user.roles.map((role) => (
              <li key={role}>
                <button className="auth-role" data-current={selectedRole === role}
                  disabled={pendingRole !== null} aria-busy={pendingRole === role} type="button" onClick={() => void handleSelect(role)}>
                  <span className="auth-role-name">
                    <AdminIcon name={roleDetails[role].icon} />
                    {ROLE_LABELS[role]}
                    {selectedRole === role ? <small>Vai trò hiện tại</small> : null}
                  </span>
                  <span className="auth-role-description">{roleDetails[role].description}</span>
                  <span className="auth-role-action">
                    {pendingRole === role ? "Đang chuyển…" : selectedRole === role ? "Tiếp tục" : "Chọn"} <span aria-hidden="true">→</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {user.roles.length === 0 ? <p className="auth-message is-error" role="alert">Tài khoản chưa được cấp vai trò. Vui lòng liên hệ quản trị viên.</p> : null}
          {error ? <p className="auth-message is-error" role="alert">{error}</p> : null}
        </section>
      </div>
      <PoliceMascot />
    </main>
  );
}

export default RoleSelection;
