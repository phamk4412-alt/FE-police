import { useEffect, useState } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import { dangerLabels, getWantedPublic, photoUrl, type WantedPerson } from "../../../services/pursuitService";
import "./pursuit.css";

// Nguoi dan xem danh sach truy na (cong khai, khong can quyen dac biet).
export default function WantedPublicPage() {
  const [items, setItems] = useState<WantedPerson[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      getWantedPublic(query.trim() || undefined)
        .then((list) => { setItems(list); setError(""); })
        .catch((e) => setError(e instanceof Error ? e.message : "Không tải được danh sách truy nã."))
        .finally(() => setLoading(false));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <div className="wanted-public">
      <section className="page-title citizen-title">
        <p className="eyebrow">Thông tin truy nã</p>
        <h2>Danh sách đối tượng truy nã</h2>
        <span>Nếu nhìn thấy người giống trong danh sách, giữ khoảng cách an toàn và gọi 113. Không tự ý bắt giữ.</span>
      </section>

      <div className="wanted-public-search">
        <AdminIcon name="search" />
        <input
          aria-label="Tìm đối tượng truy nã"
          placeholder="Tìm theo tên, tội danh, khu vực, đặc điểm..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error ? <p className="pursuit-message">{error}</p> : null}
      {loading && items.length === 0 ? <p className="pursuit-muted">Đang tải...</p> : null}
      {!loading && !error && items.length === 0 ? <p className="pursuit-muted">Không có đối tượng nào khớp.</p> : null}

      <ul className="wanted-public-list">
        {items.map((w) => (
          <li key={w.Id} className={`is-${w.DangerLevel}`}>
            {w.PhotoUrl
              ? <img src={photoUrl(w.PhotoUrl)!} alt={`Ảnh ${w.FullName}`} loading="lazy" />
              : <span className="wanted-public-nophoto"><AdminIcon name="users" /></span>}
            <div>
              <strong>{w.FullName}{w.IsSample ? <em className="tag-sample">Dữ liệu mẫu</em> : null}</strong>
              <small>
                {[w.Alias ? `“${w.Alias}”` : "", w.BirthYear ? `SN ${w.BirthYear}` : "", w.Gender].filter(Boolean).join(" · ")}
              </small>
              <span className="wanted-public-crime">{w.Crime}</span>
              <span className={`wanted-public-danger is-${w.DangerLevel}`}>{dangerLabels[w.DangerLevel]}</span>
              {w.Features ? <p><b>Đặc điểm:</b> {w.Features}</p> : null}
              {w.LastKnownArea ? <p><b>Khu vực:</b> {w.LastKnownArea}</p> : null}
              {w.SourceNote ? <small className="wanted-public-source">Nguồn: {w.SourceNote}</small> : null}
              <a className="pursuit-btn primary wanted-public-call" href="tel:113"><AdminIcon name="phone" /> Gọi 113 nếu nhìn thấy</a>
            </div>
          </li>
        ))}
      </ul>
      <p className="pursuit-muted">Danh sách truy nã chính thức của Bộ Công an: ứng dụng VNeID → Dịch vụ khác → Thông tin truy nã.</p>
    </div>
  );
}
