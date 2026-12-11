import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import GoogleSignInButton from "../../auth/GoogleSignInButton";
import AdminIcon from "../../components/admin/AdminIcons";
import Button from "../../components/common/Button";
import PoliceMascot from "../../components/common/PoliceMascot";
import heroImage from "../../assets/images/saigon-login.jpg";
import { APP_LOCATION, APP_NAME } from "../../utils/constants";
import ThemeToggle from "../../components/common/ThemeToggle";
import "./auth.css";

function Login() {
  const { isLoaded, isSignedIn, signInWithGoogle, signInWithPassword, user } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [signInError, setSignInError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function runSignIn(action: () => Promise<unknown>) {
    setIsSigningIn(true);
    setSignInError("");

    try {
      await action();
    } catch (error) {
      setSignInError(error instanceof Error ? error.message : "Đăng nhập thất bại. Vui lòng thử lại.");
    } finally {
      setIsSigningIn(false);
    }
  }

  function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSignIn(() => signInWithPassword(email.trim(), password));
  }

  if (!isLoaded) {
    return <main className="auth-loading">Đang tải...</main>;
  }

  if (isSignedIn && user) {
    return <Navigate to="/select-role" replace />;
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
          <Link className="auth-back" to="/"><span aria-hidden="true">←</span> Trang giới thiệu</Link>
        </div>
      </header>
      <div className="auth-grid">
        <section className="auth-intro" aria-labelledby="login-system-title">
          <h1 id="login-system-title">Đăng nhập.</h1>
          <p className="auth-lead">
            Tiếp nhận báo cáo, điều phối lực lượng và theo dõi tình hình an ninh TP.HCM trên một nền tảng duy nhất.
          </p>
          <figure className="auth-figure">
            <img src={heroImage} alt="Trung tâm TP. Hồ Chí Minh về đêm bên sông Sài Gòn" width="960" height="540" />
            <figcaption>{APP_NAME} · {APP_LOCATION}</figcaption>
          </figure>
        </section>

        <section className="auth-panel" aria-labelledby="login-form-title">
          <h2 id="login-form-title">Tài khoản của bạn</h2>
          <form className="auth-form" onSubmit={handlePasswordSubmit} aria-busy={isSigningIn}>
            <div className="auth-field">
              <label htmlFor="login-email">Email</label>
              <input autoComplete="email" id="login-email" onChange={(event) => setEmail(event.target.value)}
                placeholder="tenban@email.com" required type="email" value={email} />
            </div>
            <div className="auth-field">
              <label htmlFor="login-password">Mật khẩu</label>
              <div className="auth-input-with-action">
                <input autoComplete="current-password" id="login-password"
                  onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu"
                  required type={showPassword ? "text" : "password"} value={password} />
                <button type="button" className="auth-reveal" aria-controls="login-password"
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  onClick={() => setShowPassword((visible) => !visible)}>
                  <AdminIcon name={showPassword ? "viewOff" : "view"} />
                </button>
              </div>
            </div>
            <Button className="auth-submit" disabled={isSigningIn} type="submit">
              {isSigningIn ? "Đang đăng nhập..." : "Đăng nhập"}
              <span aria-hidden="true">→</span>
            </Button>
          </form>
          {signInError ? <p className="auth-message is-error" role="alert">{signInError}</p> : null}

          <p className="auth-divider">hoặc</p>
          <div className="auth-google" aria-busy={isSigningIn} inert={isSigningIn}>
            <GoogleSignInButton fitContainer text="signin_with"
              onCredential={(credential) => void runSignIn(() => signInWithGoogle(credential))} />
          </div>
          <p className="auth-switch">Chưa có tài khoản? <Link to="/sign-up">Tạo tài khoản</Link></p>
        </section>
      </div>
      <PoliceMascot />
    </main>
  );
}

export default Login;
