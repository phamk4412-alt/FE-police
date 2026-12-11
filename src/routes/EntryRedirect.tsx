import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import IntroPage from "../pages/intro/IntroPage";

function EntryRedirect() {
  const { isLoaded, isSignedIn, user } = useAuth();

  if (!isLoaded) {
    return <main className="auth-loading">Đang tải...</main>;
  }

  // Visitors who are not signed in land on the public intro page.
  if (!isSignedIn || !user) {
    return <IntroPage />;
  }

  return <Navigate to="/select-role" replace />;
}

export default EntryRedirect;
