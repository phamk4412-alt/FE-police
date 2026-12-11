import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import GoogleSignInButton from "../../auth/GoogleSignInButton";
import Button from "../../components/common/Button";
import ThemeToggle from "../../components/common/ThemeToggle";
import "./auth.css";

const MIN_PASSWORD_LENGTH = 8;

function Register() {
  const { isLoaded, isSignedIn, register, signInWithGoogle } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  async function runSignUp(action: () => Promise<unknown>) {
    setIsSubmitting(true);
    setFormError("");

    try {
      await action();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Không tạo được tài khoản. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (password.length < MIN_PASSWORD_LENGTH) {
      setFormError(`Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`);
      return;
    }

    if (password !== confirmPassword) {
      setFormError("Mật khẩu nhập lại không khớp.");
      return;
    }

    void runSignUp(() => register(displayName.trim(), email.trim(), password));
  }

  if (!isLoaded) {
    return <main className="auth-loading">Đang tải...</main>;
  }

  if (isSignedIn) {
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
        <section className="auth-intro" aria-labelledby="register-title">
          <h1 id="register-title">Tạo tài khoản.</h1>
          <p className="auth-lead">
            Tài khoản người dân để gửi báo cáo sự cố và theo dõi tình hình an ninh quanh bạn. Quản trị viên sẽ cấp vai trò
            khác nếu cần.
          </p>
        </section>

        <section className="auth-panel" aria-labelledby="register-form-title">
          <h2 id="register-form-title">Thông tin tài khoản</h2>
          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="auth-field">
              <label htmlFor="register-name">Họ và tên</label>
              <input autoComplete="name" id="register-name" maxLength={160}
                onChange={(event) => setDisplayName(event.target.value)} required value={displayName} />
            </div>
            <div className="auth-field">
              <label htmlFor="register-email">Email</label>
              <input autoComplete="email" id="register-email" onChange={(event) => setEmail(event.target.value)}
                required type="email" value={email} />
            </div>
            <div className="auth-field">
              <label htmlFor="register-password">Mật khẩu</label>
              <input autoComplete="new-password" id="register-password" minLength={MIN_PASSWORD_LENGTH}
                aria-describedby="register-password-hint" onChange={(event) => setPassword(event.target.value)}
                required type="password" value={password} />
              <small id="register-password-hint">Ít nhất {MIN_PASSWORD_LENGTH} ký tự.</small>
            </div>
            <div className="auth-field">
              <label htmlFor="register-confirm-password">Nhập lại mật khẩu</label>
              <input autoComplete="new-password" id="register-confirm-password"
                onChange={(event) => setConfirmPassword(event.target.value)} required type="password"
                value={confirmPassword} />
            </div>
            <Button className="auth-submit" disabled={isSubmitting} type="submit">
              {isSubmitting ? "Đang tạo tài khoản..." : "Tạo tài khoản"}
              <span aria-hidden="true">→</span>
            </Button>
          </form>
          {formError ? <p className="auth-message is-error" role="alert">{formError}</p> : null}

          <p className="auth-divider">hoặc</p>
          <div className="auth-google">
            <GoogleSignInButton fitContainer
              onCredential={(credential) => void runSignUp(() => signInWithGoogle(credential))}
              text="signup_with"
            />
          </div>
          <p className="auth-switch">Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>
        </section>
      </div>
    </main>
  );
}

export default Register;
