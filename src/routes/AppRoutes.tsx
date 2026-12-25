import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "../components/common/ProtectedRoute";
import Login from "../pages/auth/Login";
import Register from "../pages/auth/Register";
import RoleSelection from "../pages/auth/RoleSelection";
import AdminDashboard from "../pages/dashboards/AdminDashboard";
import PoliceDashboard from "../pages/dashboards/PoliceDashboard";
import SupportDashboard from "../pages/dashboards/SupportDashboard";
import SupportReviewPage from "../pages/dashboards/support/SupportReviewPage";
import SupportIotPage from "../pages/dashboards/support/SupportIotPage";
import { SUPPORT_TAB_PATHS } from "../utils/constants";
import UserDashboard from "../pages/dashboards/UserDashboard";
import PursuitCenter from "../pages/dashboards/pursuit/PursuitCenter";
import EntryRedirect from "./EntryRedirect";

function AppRoutes() {
  return (
    <Routes>
        <Route path="/" element={<EntryRedirect />} />
        <Route path="/login/*" element={<Login />} />
        <Route path="/sign-up/*" element={<Register />} />
        <Route path="/select-role" element={<RoleSelection />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/police"
          element={
            <ProtectedRoute allowedRoles={["police"]}>
              <PoliceDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/user/*"
          element={
            <ProtectedRoute allowedRoles={["user"]}>
              <UserDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/truy-bat"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <PursuitCenter role="admin" />
            </ProtectedRoute>
          }
        />
        <Route
          path={SUPPORT_TAB_PATHS.pursuit}
          element={
            <ProtectedRoute allowedRoles={["support"]}>
              <PursuitCenter role="support" />
            </ProtectedRoute>
          }
        />
        <Route
          path={SUPPORT_TAB_PATHS.iot}
          element={
            <ProtectedRoute allowedRoles={["support"]}>
              <SupportIotPage />
            </ProtectedRoute>
          }
        />
        <Route
          path={SUPPORT_TAB_PATHS.review}
          element={
            <ProtectedRoute allowedRoles={["support"]}>
              <SupportReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/support/*"
          element={
            <ProtectedRoute allowedRoles={["support"]}>
              <SupportDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default AppRoutes;
