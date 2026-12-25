import { useEffect, useRef, useState } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import { API_URL } from "../../../services/api";
import { getIncidentCoordinates, getIncidentCreatedAt, getIncidentId, getIncidentLocation, getIncidentReporterName, getSosIotCamera, type Incident } from "../../../types/incident";
import { startEmergencyAlarmLoop } from "./emergencySound";
import "./supportEmergency.css";

const imageUrl = (url: string) => /^(https?:|data:|blob:)/i.test(url) ? url : `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;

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
  const [showCamera, setShowCamera] = useState(false);
  const [muted, setMuted] = useState(false);
  useEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) dialog.showModal(); return () => dialog?.close(); }, []);
  useEffect(() => {
    if (muted) return;
    return startEmergencyAlarmLoop();
  }, [muted]);
  const coordinates = getIncidentCoordinates(incident);
  const address = incident.address || incident.Address || getIncidentLocation(incident);
  const iotCamera = getSosIotCamera(incident);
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
      <button type="button" className="sos-alert-mute" aria-pressed={muted} onClick={() => setMuted((v) => !v)}>{muted ? "Bật còi" : "Tắt còi"}</button>
      <button type="button" className="sos-alert-close" aria-label="Đóng cảnh báo" onClick={onClose}><AdminIcon name="close" /></button>
    </header>
    <dl className="sos-alert-info">
      <div><dt><AdminIcon name="user" />Tên người dân</dt><dd>{getIncidentReporterName(incident) || "Chưa có thông tin"}</dd></div>
      <div><dt><AdminIcon name="mapPin" />Địa chỉ</dt><dd>{address || "Chưa có địa chỉ"}{coordinates && <small>GPS: {coordinates[1].toFixed(6)}, {coordinates[0].toFixed(6)}</small>}</dd></div>
      <div><dt><AdminIcon name="clock" />Thời gian</dt><dd>{timeText(getIncidentCreatedAt(incident))}</dd></div>
      <div>
        <dt><AdminIcon name="camera" />Camera IoT</dt>
        <dd>
          {iotCamera ? <>
            <strong>{iotCamera.deviceName}</strong> ({iotCamera.distanceKm < 1 ? `${Math.round(iotCamera.distanceKm * 1000)} m` : `${iotCamera.distanceKm} km`})
            <small>{iotCamera.address || "Đang hoạt động"} · GPS: {iotCamera.latitude.toFixed(5)}, {iotCamera.longitude.toFixed(5)}</small>
            {iotCamera.latestImageUrl ? <>
              <button type="button" className="sos-cam-toggle" onClick={() => setShowCamera((v) => !v)}>
                <AdminIcon name="image" />{showCamera ? "Ẩn ảnh Camera IoT" : "Xem ảnh Camera IoT"}
              </button>
              {showCamera && <img className="sos-cam-img" src={imageUrl(iotCamera.latestImageUrl)} alt={`Camera IoT ${iotCamera.deviceName}`} />}
            </> : <small>Camera IoT đang trực tuyến · chưa có ảnh chụp gần đây</small>}
          </> : <span className="sos-cam-empty">Chưa có Camera IoT gần vị trí này</span>}
        </dd>
      </div>
      <div><dt><AdminIcon name="file" />Mã vụ việc</dt><dd>{getIncidentId(incident)}</dd></div>
    </dl>
    {error && <p className="sos-alert-error" role="alert">{error}</p>}
    <footer className="sos-alert-actions">
      <button type="button" className="btn btn-secondary" onClick={onView}><AdminIcon name="search" />Xem chi tiết</button>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void accept()}><AdminIcon name="review" />{busy ? "Đang tiếp nhận…" : "Tiếp nhận xử lý"}</button>
    </footer>
  </dialog>;
}
