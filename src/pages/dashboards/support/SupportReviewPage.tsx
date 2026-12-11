import { useEffect, useState } from "react";
import AdminIcon, { type AdminIconName } from "../../../components/admin/AdminIcons";
import DashboardLayout from "../../../components/layout/DashboardLayout";
import { getIncidentId, getIncidentCategory, getIncidentLocation, getIncidentDetail, getIncidentCreatedAt, getPoliceAcceptance } from "../../../types/incident";
import { decideReview, formatReviewTime, getReviewIncidents, reviewStatuses, type ReviewDecision, type ReviewIncident, type ReviewStatus } from "../../../services/incidentReviewService";
import { watchSupportReports } from "../../../services/supportRealtime";
import ReviewReportMap from "./ReviewReportMap";
import SupportReviewDetail from "./SupportReviewDetail";
import "./supportReview.css";
const statuses: ReviewStatus[] = ["pending", "published", "rejected"];
const searchKey = (text: string) => text.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
function SelectField({ label, icon, value, onChange, options }: { label: string; icon: AdminIconName; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return <label className="review-field"><span><AdminIcon name={icon} />{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>;
}
export default function SupportReviewPage() {
  const [cases, setCases] = useState<ReviewIncident[]>([]);
  const [status, setStatus] = useState<ReviewStatus>("pending");
  const [query, setQuery] = useState(""); const [category, setCategory] = useState(""); const [area, setArea] = useState(""); const [period, setPeriod] = useState("");
  const [selectedId, setSelectedId] = useState(""); const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0); const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let active = true; let request = 0;
    async function refresh() {
      const number = ++request;
      try { const items = await getReviewIncidents(); if (active && number === request) { setCases(items); setError(""); setNow(Date.now()); } }
      catch (error) { if (active && number === request) setError(error instanceof Error ? error.message : "Không thể tải hồ sơ."); }
      finally { if (active && number === request) setLoading(false); }
    }
    void refresh(); const stop = watchSupportReports(() => void refresh());
    return () => { active = false; stop(); };
  }, [reload]);
  const categories = [...new Set(cases.map((item) => getIncidentCategory(item.Incident)))];
  const areas = [...new Set(cases.map((item) => getIncidentLocation(item.Incident)).filter(Boolean))];
  const totals = { pending: 0, published: 0, rejected: 0 }; cases.forEach((item) => { totals[item.ReviewStatus]++; });
  const needle = searchKey(query.trim());
  const visible = cases.filter((item) => item.ReviewStatus === status && (!category || getIncidentCategory(item.Incident) === category) && (!area || getIncidentLocation(item.Incident) === area) &&
    (!period || (item.CompletedAt && now - Date.parse(item.CompletedAt) <= Number(period) * 86400000)) &&
    (!needle || searchKey(`${getIncidentId(item.Incident)} ${getIncidentCategory(item.Incident)} ${getIncidentLocation(item.Incident)} ${item.Incident.Address || item.Incident.address || ""}`).includes(needle)));
  const selected = cases.find((item) => getIncidentId(item.Incident) === selectedId);
  function resetFilters() { setQuery(""); setCategory(""); setArea(""); setPeriod(""); }
  async function decide(item: ReviewIncident, decision: ReviewDecision) {
    const result = await decideReview(getIncidentId(item.Incident), item.Version, decision);
    setCases((items) => items.map((entry) => getIncidentId(entry.Incident) === getIncidentId(result.Incident) ? result : entry));
    setSelectedId(""); setNotice(decision.Decision === "published" ? "Đã chấp nhận công khai. Bản đồ Người dân được cập nhật." : "Đã từ chối/thu hồi công khai. Vụ việc không xuất hiện trên bản đồ Người dân.");
  }
  return <DashboardLayout role="support">
    <div className="support-review"><div className="review-content">
      <section className="review-heading"><div><p className="review-kicker">Kiểm duyệt công khai</p><h2>Duyệt vụ việc công khai</h2><p>Kiểm tra vụ việc đã hoàn thành và quyết định nội dung được phép hiển thị với Người dân.</p></div><button className="review-button" type="button" onClick={() => setReload((value) => value + 1)}><AdminIcon name="refresh" />Tải lại hồ sơ</button></section>
      {error && <div className="review-api-error" role="alert">{error} {cases.length > 0 && "Đang giữ dữ liệu tải thành công gần nhất."}</div>}
      <section className="review-stats" aria-label="Thống kê kiểm duyệt">{statuses.map((key) => <article className={`review-stat is-${key}`} key={key}><span className="review-stat-icon"><AdminIcon name={reviewStatuses[key].icon} /></span><strong>{loading ? "–" : totals[key]}</strong><h3>{reviewStatuses[key].label}</h3><p>{reviewStatuses[key].caption}</p></article>)}<article className="review-stat"><span className="review-stat-icon"><AdminIcon name="file" /></span><strong>{loading ? "–" : cases.length}</strong><h3>Tổng vụ việc</h3><p>Hồ sơ đã hoàn thành trong hệ thống</p></article></section>
      <ReviewReportMap incidents={visible.map((item) => item.Incident)} selected={selected?.Incident || null} onSelect={(incident) => setSelectedId(getIncidentId(incident))} />
      <section className="review-panel" aria-label="Quản lý kiểm duyệt công khai" aria-busy={loading}>
        <div className="review-panel-top"><div className="review-tabs" role="group" aria-label="Trạng thái hồ sơ">{statuses.map((key) => <button type="button" key={key} aria-pressed={status === key} onClick={() => setStatus(key)}><AdminIcon name={reviewStatuses[key].icon} />{reviewStatuses[key].label}<span>{totals[key]}</span></button>)}</div><label className="review-search"><AdminIcon name="search" /><input type="search" aria-label="Tìm mã, loại sự cố hoặc địa điểm" placeholder="Tìm mã, loại sự cố, địa điểm..." value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
        <div className="review-filters"><SelectField label="Loại sự cố" icon="review" value={category} onChange={setCategory} options={[{ value: "", label: "Tất cả loại sự cố" }, ...categories.map((value) => ({ value, label: value }))]} /><SelectField label="Khu vực" icon="mapPin" value={area} onChange={setArea} options={[{ value: "", label: "Tất cả khu vực" }, ...areas.map((value) => ({ value, label: value }))]} /><SelectField label="Hoàn thành" icon="clock" value={period} onChange={setPeriod} options={[{ value: "", label: "Mọi thời gian / chưa ghi nhận" }, { value: "1", label: "24 giờ gần nhất" }, { value: "7", label: "7 ngày gần nhất" }]} /><SelectField label="Trạng thái duyệt" icon="filter" value={status} onChange={(value) => setStatus(value as ReviewStatus)} options={statuses.map((value) => ({ value, label: reviewStatuses[value].label }))} /></div>
        {loading ? <p className="review-empty" role="status">Đang tải hồ sơ từ hệ thống…</p> : visible.length === 0 ? <div className="review-empty"><AdminIcon name="search" /><h3>Không có vụ việc phù hợp</h3><p>{cases.length ? "Thử thay đổi bộ lọc hoặc từ khóa." : "Chỉ vụ việc đã hoàn thành mới được đưa vào kiểm duyệt."}</p><button className="review-button" type="button" onClick={resetFilters}>Đặt lại bộ lọc</button></div> : <div className="review-table-wrap"><table className="review-table" aria-label="Danh sách vụ việc thực tế"><thead><tr><th>Vụ việc</th><th>Khu vực / Mô tả</th><th>Thời gian</th><th>Lực lượng xử lý</th><th>Kiểm duyệt</th></tr></thead><tbody>{visible.map((item) => <tr key={getIncidentId(item.Incident)} onClick={() => setSelectedId(getIncidentId(item.Incident))}><td><div className="review-case"><span className={`review-case-icon is-${item.ReviewStatus}`}><AdminIcon name="review" /></span><div><button type="button" className="review-case-link" aria-label={`Mở chi tiết ${getIncidentId(item.Incident)}`}>{getIncidentId(item.Incident)}</button><strong>{getIncidentCategory(item.Incident)}</strong></div></div></td><td><strong>{item.Incident.Address || item.Incident.address || getIncidentLocation(item.Incident) || "Chưa có địa chỉ"}</strong><small>{getIncidentDetail(item.Incident) || "Chưa có mô tả"}</small></td><td><div className="review-time"><small>Tiếp nhận</small><span>{formatReviewTime(getIncidentCreatedAt(item.Incident))}</span><small>Hoàn thành</small><span>{formatReviewTime(item.CompletedAt)}</span></div></td><td>{getPoliceAcceptance(item.Incident)?.Name || "Chưa có thông tin đơn vị/lực lượng"}</td><td><span className={`review-pill is-${item.ReviewStatus}`}><AdminIcon name={reviewStatuses[item.ReviewStatus].icon} />{reviewStatuses[item.ReviewStatus].label}</span></td></tr>)}</tbody></table></div>}
      </section>{notice && <div className="review-notice is-visible" role="status"><AdminIcon name="check" />{notice}</div>}
    </div>{selected && <SupportReviewDetail key={`${selectedId}-${selected.Version}`} item={selected} onClose={() => setSelectedId("")} onDecision={(decision) => decide(selected, decision)} onReload={() => setReload((value) => value + 1)} />}</div>
  </DashboardLayout>;
}
