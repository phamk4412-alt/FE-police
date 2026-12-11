import { Link } from "react-router-dom";
import ThemeToggle from "../../components/common/ThemeToggle";
import heroImage from "../../assets/images/saigon-login.jpg";
import "./intro.css";

const NAV_LINKS = [
  { href: "#tinh-nang", label: "Tính năng" },
  { href: "#khan-cap", label: "Khẩn cấp" },
];

const FEATURES = [
  {
    title: "Chụp, gửi, xong.",
    body: "Ảnh hiện trường và vị trí được điền tự động. Không cần gõ dài dòng.",
  },
  {
    title: "Theo dõi từng bước.",
    body: "Biết báo cáo đang ở đâu, ai đang xử lý và khi nào hoàn tất.",
  },
  {
    title: "Cảnh báo kịp thời.",
    body: "Tin an ninh và cảnh báo lừa đảo mới nhất trong khu vực của bạn.",
  },
];

// Each line wears its own service's colours (see .intro-hotline-* in intro.css).
const HOTLINES = [
  { number: "113", label: "Công an", service: "police" },
  { number: "114", label: "Cứu hỏa", service: "fire" },
  { number: "115", label: "Cấp cứu", service: "medical" },
];

/** Public landing page shown at "/" to visitors who are not signed in. Trust & Authority style. */
function IntroPage() {
  return (
    <div className="intro-page">
      <a className="intro-skip-link" href="#noi-dung">
        Bỏ qua đến nội dung chính
      </a>

      <header className="intro-nav">
        <nav className="intro-grid intro-nav-inner" aria-label="Điều hướng chính">
          <Link className="intro-brand" to="/">
            <strong>Cảnh sát TP.HCM</strong>
            <span>Trung tâm điều hành thông minh</span>
          </Link>
          <ul className="intro-nav-links">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
          <div className="intro-nav-end">
            <ThemeToggle />
            <Link className="intro-nav-signin" to="/login">
              Đăng nhập <span aria-hidden="true">→</span>
            </Link>
          </div>
        </nav>
      </header>

      <main id="noi-dung" tabIndex={-1}>
        <section className="intro-grid intro-hero" aria-labelledby="intro-hero-title">
          <h1 id="intro-hero-title">
            An toàn hơn.
            <br />
            Chỉ với
            <br />
            một chạm.
          </h1>
          <div className="intro-hero-side">
            <p>
              Phản ánh sự việc bằng một tấm ảnh. Theo dõi quá trình xử lý. Nhận cảnh báo an ninh trong khu vực của
              bạn.
            </p>
            <div className="intro-actions">
              <Link className="intro-button intro-button-primary" to="/login">
                Báo cáo sự cố <span aria-hidden="true">→</span>
              </Link>
              <Link className="intro-button" to="/login">
                Đăng nhập <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        <section className="intro-features" id="tinh-nang" aria-labelledby="intro-features-title">
          {/* Night skyline as the band's backdrop; decorative, so the caption below names it instead of alt text. */}
          <img className="intro-features-photo" src={heroImage} alt="" width="1280" height="600" decoding="async" />
          <div className="intro-grid intro-features-inner">
            <div className="intro-features-heading">
              <h2 id="intro-features-title">Mọi thứ bạn cần, ở một nơi.</h2>
              <p className="intro-features-credit">Ảnh nền: trung tâm TP. Hồ Chí Minh về đêm, nhìn từ sông Sài Gòn.</p>
            </div>
            <ul>
              {FEATURES.map((feature) => (
                // Focusable so keyboard users can open the detail line the same way a hover does.
                <li className="intro-feature" key={feature.title} tabIndex={0}>
                  <h3>{feature.title}</h3>
                  <div className="intro-feature-detail">
                    <p>{feature.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="intro-grid intro-hotlines" id="khan-cap" aria-labelledby="intro-hotline-title">
          <h2 id="intro-hotline-title">Khẩn cấp, gọi ngay.</h2>
          <ul>
            {HOTLINES.map((line) => (
              <li key={line.number}>
                <a className={`intro-hotline-${line.service}`} href={`tel:${line.number}`}>
                  <strong>{line.number}</strong>
                  <span>{line.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="intro-cta" aria-labelledby="intro-cta-title">
          <div className="intro-grid">
            <h2 id="intro-cta-title">
              Cùng giữ thành phố
              <br />
              an toàn.
            </h2>
            <div className="intro-actions">
              <Link className="intro-button intro-button-light" to="/sign-up">
                Tạo tài khoản <span aria-hidden="true">→</span>
              </Link>
              <Link className="intro-button intro-button-outline-light" to="/login">
                Đăng nhập <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="intro-grid intro-footer">
        <p>© {new Date().getFullYear()} Trung tâm Cảnh sát thông minh TP.HCM</p>
        <p>Trong trường hợp khẩn cấp, luôn gọi 113.</p>
      </footer>
    </div>
  );
}

export default IntroPage;
