import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminIcon, { type AdminIconName } from "../../../components/admin/AdminIcons";
import DashboardStatCards from "../../../components/common/DashboardStatCards";
import DashboardLayout from "../../../components/layout/DashboardLayout";
import MapView from "../../../components/map/MapView";
import { API_URL } from "../../../services/api";
import { getSupportIotDevices, type IotDevice } from "../../../services/iotDeviceService";
import { addIotCallAttempt, getSupportIncidents } from "../../../services/supportIncidentService";
import { watchSupportReports } from "../../../services/supportRealtime";
import { getIncidentCreatedAt, getIncidentId, getIncidentImageUrls, getIncidentStatus, getIotAlert, cleanIotAiText, type Incident, type IotAlert, type IotCallOutcome } from "../../../types/incident";
import { SUPPORT_TAB_PATHS } from "../../../utils/constants";
import IotAlertPanel from "./IotAlertPanel";
import "./supportDuty.css";
import "./supportIot.css";

type ConnectionStatus = "online" | "offline" | "alerting";
type AlertStatus = "pending" | "processing" | "forwarded" | "completed";
interface AlertRow { id: string; incident: Incident; iot: IotAlert; status: AlertStatus; createdAt: string; address: string; }

/** Thiết bị coi là trực tuyến nếu có tín hiệu (nhịp tim hoặc ảnh) trong khoảng này. */
const ONLINE_WINDOW_MS = 3 * 60 * 1000;
const connectionLabels: Record<ConnectionStatus, string> = { online: "Trực tuyến", offline: "Mất kết nối", alerting: "Đang cảnh báo" };
const alertLabels: Record<AlertStatus, string> = { pending: "Chờ xác minh", processing: "Đang xử lý", forwarded: "Đã chuyển Công an", completed: "Đã hoàn thành" };
const alertFilters = [
  { key: "all", label: "Tất cả" }, { key: "pending", label: "Chờ xác minh" },
  { key: "processing", label: "Đang xử lý" }, { key: "forwarded", label: "Đã chuyển Công an" },
  { key: "completed", label: "Đã hoàn thành" },
] as const;

const timeText = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value))
  : "Chưa ghi nhận";
const imageUrl = (url: string) => /^(https?:|data:|blob:)/i.test(url) ? url : `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;

function alertStatusOf(incident: Incident, iot: IotAlert): AlertStatus {
  const status = getIncidentStatus(incident);
  if (/^done$/i.test(status)) return "completed";
  if ((incident.source || incident.Source) === "iot_police") return "forwarded";
  return iot.callAttempts.length ? "processing" : "pending";
}

function connectionOf(device: IotDevice, alertingIds: Set<string>, now: number): ConnectionStatus {
  if (!device.isActive) return "offline";
  if (alertingIds.has(device.id)) return "alerting";
  const seen = device.lastSeenAt ? Date.parse(device.lastSeenAt) : NaN;
  return Number.isFinite(seen) && now - seen <= ONLINE_WINDOW_MS ? "online" : "offline";
}

/** MapView chỉ vẽ "vụ việc", nên đổi camera thành điểm có cùng dạng để hiện trên bản đồ. */
function deviceMarker(device: IotDevice, connection: ConnectionStatus): Incident {
  return {
    id: `iot-device-${device.id}`, title: `Camera ${device.name}`, category: "Camera IoT",
    latitude: device.latitude, longitude: device.longitude, location: device.address,
    status: connectionLabels[connection], detail: cleanIotAiText(device.lastResult) || "Chưa có kết quả gần nhất.",
    createdAt: device.lastSeenAt || device.createdAt,
  };
}

function EmptyState({ icon, title, children }: { icon: AdminIconName; title: string; children: string }) {
  return <div className="iot-empty"><span className="iot-empty-icon"><AdminIcon name={icon} /></span><h4>{title}</h4><p>{children}</p></div>;
}

export default function SupportIotPage() {
  const navigate = useNavigate();
  const [devices, setDevices] = useState<IotDevice[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [deviceError, setDeviceError] = useState("");
  const [alertError, setAlertError] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [connection, setConnection] = useState<"all" | ConnectionStatus>("all");
  const [alertFilter, setAlertFilter] = useState<(typeof alertFilters)[number]["key"]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [deviceResult, incidentResult] = await Promise.allSettled([getSupportIotDevices(), getSupportIncidents()]);
    if (deviceResult.status === "fulfilled") { setDevices(deviceResult.value); setDeviceError(""); }
    else setDeviceError(deviceResult.reason instanceof Error ? deviceResult.reason.message : "Không tải được danh sách thiết bị.");
    if (incidentResult.status === "fulfilled") { setIncidents(incidentResult.value.filter((item) => getIotAlert(item))); setAlertError(""); }
    else setAlertError(incidentResult.reason instanceof Error ? incidentResult.reason.message : "Không tải được cảnh báo.");
    setLoadState(deviceResult.status === "rejected" && incidentResult.status === "rejected" ? "error" : "ready");
    setUpdatedAt(new Date().toISOString());
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const stop = watchSupportReports(() => void refresh());
    // Nhịp tim của camera không gửi sự kiện realtime, nên tự tải lại định kỳ để cập nhật trạng thái kết nối.
    const timer = setInterval(() => void refresh(), 30000);
    return () => { clearTimeout(first); stop(); clearInterval(timer); };
  }, [refresh]);

  const alerts = useMemo<AlertRow[]>(() => incidents.map((incident) => {
    const iot = getIotAlert(incident)!;
    return { id: getIncidentId(incident), incident, iot, status: alertStatusOf(incident, iot), createdAt: getIncidentCreatedAt(incident), address: incident.address || incident.Address || incident.location || "" };
  }), [incidents]);
  const alertingIds = useMemo(() => new Set(alerts.filter((item) => item.status === "pending" || item.status === "processing").map((item) => item.iot.deviceId)), [alerts]);
  const deviceRows = useMemo(() => devices.map((device) => ({
    device, connection: connectionOf(device, alertingIds, now),
    alertCount: alerts.filter((item) => item.iot.deviceId === device.id).length,
  })), [devices, alertingIds, alerts, now]);

  const needle = query.trim().toLocaleLowerCase("vi");
  const visibleDevices = deviceRows.filter((row) => (connection === "all" || row.connection === connection) &&
    (!needle || `${row.device.id} ${row.device.name} ${row.device.address} ${row.device.contactName}`.toLocaleLowerCase("vi").includes(needle)));
  const visibleAlerts = alerts.filter((alert) => alertFilter === "all" || alert.status === alertFilter);
  const countAlerts = (status: AlertStatus) => alerts.filter((alert) => alert.status === status).length;
  const selected = alerts.find((item) => item.id === selectedId) || null;
  const selectedDevice = selected ? devices.find((item) => item.id === selected.iot.deviceId) : undefined;
  const photos = selected ? getIncidentImageUrls(selected.incident) : [];
  const markers = deviceRows.map((row) => deviceMarker(row.device, row.connection));

  async function recordCall(id: string, outcome: IotCallOutcome, note: string) {
    await addIotCallAttempt(id, outcome, note);
    await refresh();
  }

  const connected = loadState === "ready" && !deviceError && !alertError;
  const noteText = loadState === "loading" ? "Đang tải dữ liệu thiết bị và cảnh báo…"
    : connected ? `${devices.length} camera, ${alerts.length} cảnh báo. Tự cập nhật khi có cảnh báo mới. Lần tải gần nhất: ${timeText(updatedAt)}.`
    : [deviceError && `Thiết bị: ${deviceError}`, alertError && `Cảnh báo: ${alertError}`].filter(Boolean).join(" · ");

  return <DashboardLayout role="support" activeSupportTab="iot" onSupportTabChange={(tab) => navigate(SUPPORT_TAB_PATHS[tab])}>
    <div className="support-iot">
      <section className="page-title support-title iot-heading">
        <p className="eyebrow support-icon-label"><AdminIcon name="camera" /> Hỗ trợ / Giám sát IoT</p>
        <h2>Trung tâm giám sát IoT</h2>
        <span>Theo dõi trạng thái thiết bị, tiếp nhận cảnh báo và giám sát các sự kiện bất thường trong đô thị.</span>
      </section>
      <div className={`iot-integration-note${connected ? " is-connected" : ""}`} role="status">
        <AdminIcon name={connected ? "activity" : loadState === "loading" ? "clock" : "alert"} />
        <span><strong>{loadState === "loading" ? "Đang kết nối hệ thống IoT" : connected ? "Đã kết nối hệ thống IoT" : "Kết nối hệ thống IoT chưa đầy đủ"}</strong> · {noteText}</span>
        <button type="button" className="btn btn-secondary iot-refresh" onClick={() => void refresh()}><AdminIcon name="activity" /> Tải lại</button>
      </div>
      <DashboardStatCards ariaLabel="Thống kê giám sát IoT" stats={[
        { icon: "camera", label: "Tổng số thiết bị", note: "Thiết bị trong hệ thống", tone: "red", value: devices.length },
        { icon: "activity", label: "Thiết bị trực tuyến", note: "Có tín hiệu trong 3 phút qua", tone: "green", value: deviceRows.filter((row) => row.connection !== "offline").length },
        { icon: "viewOff", label: "Thiết bị mất kết nối", note: "Cần kiểm tra kết nối", tone: "orange", value: deviceRows.filter((row) => row.connection === "offline").length },
        { icon: "bell", label: "Cảnh báo chờ xác minh", note: "Chờ nhân viên Hỗ trợ kiểm tra", tone: "red", value: countAlerts("pending") + countAlerts("processing") },
      ]} />
      <section className="iot-panel iot-map-panel" aria-labelledby="iot-map-title">
        <header className="iot-panel-heading"><div><p className="eyebrow">Không gian giám sát</p><h3 id="iot-map-title"><AdminIcon name="map" /> Bản đồ giám sát thiết bị</h3><p>Khu vực TP. Hồ Chí Minh · Mỗi điểm là một camera, vị trí lấy theo tọa độ Admin nhập khi thêm thiết bị.</p></div><span className="iot-count">{devices.length} thiết bị</span></header>
        <div className="iot-map"><MapView role="support" incidents={markers} showPoliceLocations={false} showPoiInNormal={false} defaultToCurrentLocation={false} title="Vị trí thiết bị IoT tại TP.HCM" variant="compact" zoom={11} />{!devices.length && <span className="iot-map-empty"><AdminIcon name="camera" /> Chưa có thiết bị IoT</span>}</div>
        <div className="iot-map-legend" aria-label="Chú thích trạng thái thiết bị">{Object.entries(connectionLabels).map(([key, label]) => <span key={key}><i className={`iot-dot is-${key}`} aria-hidden="true" />{label} ({deviceRows.filter((row) => row.connection === key).length})</span>)}<small>Cập nhật mỗi 30 giây</small></div>
      </section>
      <section className="iot-panel" aria-labelledby="iot-devices-title">
        <header className="iot-panel-heading"><div><p className="eyebrow">Thiết bị IoT</p><h3 id="iot-devices-title"><AdminIcon name="camera" /> Danh sách thiết bị</h3></div><span className="iot-count">{devices.length} thiết bị</span></header>
        <div className="iot-device-tools"><label className="iot-search"><AdminIcon name="search" /><input type="search" aria-label="Tìm thiết bị IoT" placeholder="Tìm mã, tên, địa chỉ hoặc người liên hệ…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="iot-status-filter"><AdminIcon name="filter" /><span>Trạng thái</span><select aria-label="Trạng thái kết nối thiết bị" value={connection} onChange={(event) => setConnection(event.target.value as typeof connection)}><option value="all">Tất cả trạng thái</option>{Object.entries(connectionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
        <div className="iot-device-table" role="region" aria-label="Bảng thiết bị IoT" tabIndex={0}><table><thead><tr>{["Tên thiết bị", "Địa chỉ lắp đặt", "Người liên hệ", "Trạng thái kết nối", "Hoạt động gần nhất", "Kết quả gần nhất", "Số cảnh báo"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{visibleDevices.map(({ device, connection: state, alertCount }) => <tr key={device.id}>
            <td><strong>{device.name}</strong>{!device.isActive && <small className="iot-muted"> (đã tắt)</small>}</td>
            <td>{device.address || "Chưa có địa chỉ"}</td>
            <td>{device.contactName || "Chưa có tên"}<br /><small className="iot-muted">{device.contactPhone}</small></td>
            <td><span className={`iot-state is-${state}`}><i className={`iot-dot is-${state}`} aria-hidden="true" />{connectionLabels[state]}</span></td>
            <td>{timeText(device.lastSeenAt)}</td>
            <td className="iot-last-result">{cleanIotAiText(device.lastResult) || "Chưa có"}</td>
            <td>{alertCount}</td>
          </tr>)}</tbody></table></div>
        {!visibleDevices.length && <EmptyState icon="camera" title={devices.length ? "Không tìm thấy thiết bị phù hợp" : "Chưa có thiết bị IoT"}>{devices.length ? "Thử thay đổi từ khóa hoặc trạng thái kết nối." : "Admin thêm camera ở Quản trị > Thiết bị IoT, rồi nhập khóa vào camera hoặc script trên laptop."}</EmptyState>}
      </section>
      <div className="duty-workspace iot-workspace">
        <section className="duty-queue" aria-labelledby="iot-queue-title"><header><p className="eyebrow">Hàng đợi cảnh báo</p><h3 id="iot-queue-title">Cảnh báo IoT <span>{alerts.length}</span></h3></header>
          <div className="duty-filters iot-alert-filters" role="group" aria-label="Lọc trạng thái cảnh báo">{alertFilters.map((filter) => <button type="button" key={filter.key} aria-pressed={alertFilter === filter.key} onClick={() => setAlertFilter(filter.key)}>{filter.label}<span>{filter.key === "all" ? alerts.length : countAlerts(filter.key)}</span></button>)}</div>
          <div className="iot-alert-list" aria-live="polite">
            {visibleAlerts.map((alert) => <button type="button" key={alert.id} className={`iot-alert-row is-${alert.status}${alert.id === selectedId ? " is-selected" : ""}`} aria-pressed={alert.id === selectedId} onClick={() => setSelectedId(alert.id)}>
              <span className="iot-alert-top"><strong>{alert.iot.deviceName}</strong><em>{alertLabels[alert.status]}</em></span>
              <span className="iot-alert-summary">{alert.iot.aiAvailable ? cleanIotAiText(alert.iot.aiSummary) || "Chưa có mô tả." : "AI chưa phân tích được ảnh này."}</span>
              <small><AdminIcon name="clock" />{timeText(alert.createdAt)}</small>
            </button>)}
            {visibleAlerts.length === 0 && <EmptyState icon="bell" title={alertFilter === "all" ? "Chưa có cảnh báo" : "Chưa có cảnh báo ở trạng thái này"}>{alertFilter === "all" ? "Khi camera thấy người và AI đánh giá nguy hiểm 2 lần liên tiếp, cảnh báo sẽ hiện tại đây." : "Chọn bộ lọc khác để xem các cảnh báo còn lại."}</EmptyState>}
          </div>
        </section>
        <section className="duty-detail iot-detail" aria-labelledby="iot-detail-title">
          <header className="iot-panel-heading"><div><p className="eyebrow">Chi tiết cảnh báo</p><h3 id="iot-detail-title">{selected ? `Camera ${selected.iot.deviceName}` : "Chưa chọn cảnh báo"}</h3></div><span className="iot-count">{selected ? alertLabels[selected.status] : "Chọn một cảnh báo"}</span></header>
          {!selected ? <div className="iot-detail-body"><p className="iot-detail-intro">Chọn một cảnh báo ở hàng đợi bên trái để xem ảnh camera chụp, kết quả AI và gọi xác nhận.</p></div> :
            <div className="iot-detail-body">
              <dl className="iot-detail-fields">
                <div><dt><AdminIcon name="file" />Mã cảnh báo</dt><dd>{selected.id.slice(0, 8).toUpperCase()}</dd></div>
                <div><dt><AdminIcon name="camera" />Thiết bị phát hiện</dt><dd>{selected.iot.deviceName}</dd></div>
                <div><dt><AdminIcon name="clock" />Thời gian phát hiện</dt><dd>{timeText(selected.createdAt)}</dd></div>
                <div><dt><AdminIcon name="mapPin" />Vị trí xảy ra sự kiện</dt><dd>{selected.address || selectedDevice?.address || "Chưa có địa chỉ"}</dd></div>
                <div><dt><AdminIcon name="alert" />Loại sự kiện bất thường</dt><dd>Radar thấy người, AI nghi nguy hiểm</dd></div>
                <div><dt><AdminIcon name="review" />Trạng thái xác minh</dt><dd>{alertLabels[selected.status]}</dd></div>
              </dl>
              <section className="iot-evidence" aria-label="Hình ảnh hiện trường"><h4><AdminIcon name="image" /> Hình ảnh hiện trường ({photos.length})</h4>
                {photos.length ? <div className="iot-photos">{photos.map((url, index) => <button type="button" key={url} onClick={() => setPreview(imageUrl(url))}><img src={imageUrl(url)} alt={`Ảnh camera lần ${index + 1}`} loading="lazy" /><span>Ảnh {index + 1}</span></button>)}</div>
                  : <div><AdminIcon name="image" /><p>Cảnh báo này không có ảnh</p><small>Ảnh có thể đã mất khi máy chủ khởi động lại.</small></div>}
              </section>
              {selectedDevice && <p className="iot-detail-intro iot-location-link"><a className="btn btn-secondary" href={`https://www.google.com/maps?q=${selectedDevice.latitude},${selectedDevice.longitude}`} target="_blank" rel="noreferrer"><AdminIcon name="mapPin" /> Xem vị trí trên bản đồ</a></p>}
              <IotAlertPanel key={selected.id} alert={selected.iot} waiting={selected.status === "pending" || selected.status === "processing"} onCallAttempt={(outcome, note) => recordCall(selected.id, outcome, note)} />
            </div>}
        </section>
      </div>
    </div>
    {preview && <div className="iot-preview" role="dialog" aria-label="Ảnh camera phóng to" onClick={() => setPreview(null)}><button type="button" className="btn btn-secondary" onClick={() => setPreview(null)}><AdminIcon name="close" /> Đóng</button><img src={preview} alt="Ảnh camera phóng to" /></div>}
  </DashboardLayout>;
}
