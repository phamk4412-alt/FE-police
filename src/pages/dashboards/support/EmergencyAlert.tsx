import { useEffect, useRef, useState } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import { getIncidentCoordinates, getIncidentCreatedAt, getIncidentId, getIncidentLocation, getIncidentReporterName, type Incident } from "../../../types/incident";
import "./supportEmergency.css";

const timeText = (value: string) => Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value))
  : "Chưa có dữ liệu";

/** Cửa sổ cảnh báo khi Người dân lắc điện thoại 3 lần gửi SOS. */
export default function EmergencyAlert({ incident, remaining, onView, onAccept, onClose }: {
  incident: Incident; remaining: number;
  onView: () => void; onAccept: () => Promise<void>; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) dialog.showModal(); return () => dialog?.close(); }, []);
  const coordinates = getIncidentCoordinates(incident);
  const address = incident.address || incident.Address || getIncidentLocation(incident);
  async function accept() {
    setBusy(true); setError("");
    try { await onAccept(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Không thể tiếp nhận xử lý."); setBusy(false); }
  }
  return <dialog className="sos-alert" ref={ref} aria-labelledby="sos-alert-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="sos-alert-glow" aria-hidden="true" />
    <header className="sos-alert-head">
      <span className="sos-alert-icon"><AdminIcon name="alert" /></span>
      <div><p className="sos-alert-eyebrow">SOS · Lắc điện thoại 3 lần{remaining > 0 ? ` · còn ${remaining} cảnh báo khác` : ""}</p><h2 id="sos-alert-title">Người dân cần hỗ trợ - Khẩn cấp</h2></div>
      <button type="button" className="sos-alert-close" aria-label="Đóng cảnh báo" onClick={onClose}><AdminIcon name="close" /></button>
    </header>
    <dl className="sos-alert-info">
      <div><dt><AdminIcon name="user" />Tên người dân</dt><dd>{getIncidentReporterName(incident) || "Chưa có thông tin"}</dd></div>
      <div><dt><AdminIcon name="mapPin" />Địa chỉ</dt><dd>{address || "Chưa có địa chỉ"}{coordinates && <small>GPS: {coordinates[1].toFixed(6)}, {coordinates[0].toFixed(6)}</small>}</dd></div>
      <div><dt><AdminIcon name="clock" />Thời gian</dt><dd>{timeText(getIncidentCreatedAt(incident))}</dd></div>
      <div><dt><AdminIcon name="file" />Mã vụ việc</dt><dd>{getIncidentId(incident)}</dd></div>
    </dl>
    {error && <p className="sos-alert-error" role="alert">{error}</p>}
    <footer className="sos-alert-actions">
      <button type="button" className="btn btn-secondary" onClick={onView}><AdminIcon name="search" />Xem chi tiết</button>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void accept()}><AdminIcon name="review" />{busy ? "Đang tiếp nhận…" : "Tiếp nhận xử lý"}</button>
    </footer>
  </dialog>;
}
