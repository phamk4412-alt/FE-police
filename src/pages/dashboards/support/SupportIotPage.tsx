import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminIcon, { type AdminIconName } from "../../../components/admin/AdminIcons";
import DashboardStatCards from "../../../components/common/DashboardStatCards";
import DashboardLayout from "../../../components/layout/DashboardLayout";
import MapView from "../../../components/map/MapView";
import { SUPPORT_TAB_PATHS } from "../../../utils/constants";
import "./supportDuty.css";
import "./supportIot.css";

type ConnectionStatus = "online" | "offline" | "alerting";
interface IotDevice {
  id: string; name: string; type: string; address: string;
  connection: ConnectionStatus; lastActiveAt: string | null; alertCount: number;
}
type AlertStatus = "pending" | "processing" | "forwarded" | "completed";
interface IotAlertSummary { id: string; deviceName: string; location: string; status: AlertStatus; }
// No service is connected in this frontend phase. Keep the workspace empty.
const devices: readonly IotDevice[] = [];
const alerts: readonly IotAlertSummary[] = [];
const connectionLabels = { online: "Trực tuyến", offline: "Mất kết nối", alerting: "Đang cảnh báo" };
const alertFilters = [
  { key: "all", label: "Tất cả" }, { key: "pending", label: "Chờ xác minh" },
  { key: "processing", label: "Đang xử lý" }, { key: "forwarded", label: "Đã chuyển Công an" },
  { key: "completed", label: "Đã hoàn thành" },
] as const;
const detailFields: { label: string; icon: AdminIconName }[] = [
  { label: "Mã cảnh báo", icon: "file" }, { label: "Thiết bị phát hiện", icon: "camera" },
  { label: "Thời gian phát hiện", icon: "clock" }, { label: "Vị trí xảy ra sự kiện", icon: "mapPin" },
  { label: "Loại sự kiện bất thường", icon: "alert" }, { label: "Trạng thái xác minh", icon: "review" },
];
function EmptyState({ icon, title, children }: { icon: AdminIconName; title: string; children: string }) {
  return <div className="iot-empty"><span className="iot-empty-icon"><AdminIcon name={icon} /></span><h4>{title}</h4><p>{children}</p></div>;
}
export default function SupportIotPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [connection, setConnection] = useState<"all" | ConnectionStatus>("all");
  const [alertFilter, setAlertFilter] = useState<(typeof alertFilters)[number]["key"]>("all");
  const needle = query.trim().toLocaleLowerCase("vi");
  const visibleDevices = devices.filter((device) => (connection === "all" || device.connection === connection) &&
    (!needle || `${device.id} ${device.name} ${device.type} ${device.address}`.toLocaleLowerCase("vi").includes(needle)));
  const visibleAlerts = alerts.filter((alert) => alertFilter === "all" || alert.status === alertFilter);
  const countAlerts = (status: AlertStatus) => alerts.filter((alert) => alert.status === status).length;
  return <DashboardLayout role="support" activeSupportTab="iot" onSupportTabChange={(tab) => navigate(SUPPORT_TAB_PATHS[tab])}>
    <div className="support-iot">
      <section className="page-title support-title iot-heading">
        <p className="eyebrow support-icon-label"><AdminIcon name="camera" /> Hỗ trợ / Giám sát IoT</p>
        <h2>Trung tâm giám sát IoT</h2>
        <span>Theo dõi trạng thái thiết bị, tiếp nhận cảnh báo và giám sát các sự kiện bất thường trong đô thị.</span>
      </section>
      <div className="iot-integration-note" role="note"><AdminIcon name="lock" /><span><strong>Chưa kết nối hệ thống IoT</strong> · Giao diện đang được chuẩn bị. Thiết bị, cảnh báo và các thao tác nghiệp vụ chưa khả dụng.</span></div>
      <DashboardStatCards ariaLabel="Thống kê giám sát IoT" stats={[
        { icon: "camera", label: "Tổng số thiết bị", note: "Thiết bị trong hệ thống", tone: "red", value: devices.length },
        { icon: "activity", label: "Thiết bị trực tuyến", note: "Có kết nối đang hoạt động", tone: "green", value: devices.filter((device) => device.connection === "online").length },
        { icon: "viewOff", label: "Thiết bị mất kết nối", note: "Cần kiểm tra kết nối", tone: "orange", value: devices.filter((device) => device.connection === "offline").length },
        { icon: "bell", label: "Cảnh báo chờ xác minh", note: "Chờ nhân viên Hỗ trợ kiểm tra", tone: "red", value: countAlerts("pending") },
      ]} />
      <section className="iot-panel iot-map-panel" aria-labelledby="iot-map-title">
        <header className="iot-panel-heading"><div><p className="eyebrow">Không gian giám sát</p><h3 id="iot-map-title"><AdminIcon name="map" /> Bản đồ giám sát thiết bị</h3><p>Khu vực TP. Hồ Chí Minh · Vị trí thiết bị sẽ hiển thị khi có dữ liệu kết nối.</p></div><span className="iot-count">{devices.length} thiết bị</span></header>
        <div className="iot-map"><MapView role="support" incidents={[]} showPoliceLocations={false} showPoiInNormal={false} defaultToCurrentLocation={false} title="Vị trí thiết bị IoT tại TP.HCM" variant="compact" zoom={11} /><span className="iot-map-empty"><AdminIcon name="camera" /> Chưa có thiết bị IoT</span></div>
        <div className="iot-map-legend" aria-label="Chú thích trạng thái thiết bị">{Object.entries(connectionLabels).map(([key,label]) => <span key={key}><i className={`iot-dot is-${key}`} aria-hidden="true" />{label}</span>)}<small>Chưa có dữ liệu vị trí thiết bị</small></div>
      </section>
      <section className="iot-panel" aria-labelledby="iot-devices-title">
        <header className="iot-panel-heading"><div><p className="eyebrow">Thiết bị IoT</p><h3 id="iot-devices-title"><AdminIcon name="camera" /> Danh sách thiết bị</h3></div><span className="iot-count">{devices.length} thiết bị</span></header>
        <div className="iot-device-tools"><label className="iot-search"><AdminIcon name="search" /><input type="search" aria-label="Tìm thiết bị IoT" placeholder="Tìm mã, tên hoặc địa chỉ thiết bị…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="iot-status-filter"><AdminIcon name="filter" /><span>Trạng thái</span><select aria-label="Trạng thái kết nối thiết bị" value={connection} onChange={(event) => setConnection(event.target.value as typeof connection)}><option value="all">Tất cả trạng thái</option>{Object.entries(connectionLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
        <div className="iot-device-table" role="region" aria-label="Bảng thiết bị IoT" tabIndex={0}><table><thead><tr>{["Mã thiết bị", "Tên thiết bị", "Loại thiết bị", "Địa chỉ lắp đặt", "Trạng thái kết nối", "Hoạt động gần nhất", "Số cảnh báo"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{visibleDevices.map((device) => <tr key={device.id}><td>{device.id}</td><td>{device.name}</td><td>{device.type}</td><td>{device.address}</td><td>{connectionLabels[device.connection]}</td><td>{device.lastActiveAt ? new Date(device.lastActiveAt).toLocaleString("vi-VN") : "Chưa ghi nhận"}</td><td>{device.alertCount}</td></tr>)}</tbody></table></div>
        {!visibleDevices.length && <EmptyState icon="camera" title={devices.length ? "Không tìm thấy thiết bị phù hợp" : "Chưa có thiết bị IoT"}>{devices.length ? "Thử thay đổi từ khóa hoặc trạng thái kết nối." : "Danh sách sẽ hiển thị khi hệ thống được tích hợp nguồn dữ liệu thiết bị."}</EmptyState>}
      </section>
      <div className="duty-workspace iot-workspace">
        <section className="duty-queue" aria-labelledby="iot-queue-title"><header><p className="eyebrow">Hàng đợi cảnh báo</p><h3 id="iot-queue-title">Cảnh báo IoT <span>{alerts.length}</span></h3></header>
          <div className="duty-filters iot-alert-filters" role="group" aria-label="Lọc trạng thái cảnh báo">{alertFilters.map((filter) => <button type="button" key={filter.key} aria-pressed={alertFilter === filter.key} onClick={() => setAlertFilter(filter.key)}>{filter.label}<span>{filter.key === "all" ? alerts.length : countAlerts(filter.key)}</span></button>)}</div>
          <div className="iot-alert-list" aria-live="polite">{visibleAlerts.length === 0 && <EmptyState icon="bell" title={alertFilter === "all" ? "Chưa có cảnh báo" : "Chưa có cảnh báo ở trạng thái này"}>Hàng đợi đang chờ nguồn dữ liệu IoT. Chưa có kết nối thiết bị thật.</EmptyState>}</div>
        </section>
        <section className="duty-detail iot-detail" aria-labelledby="iot-detail-title">
          <header className="iot-panel-heading"><div><p className="eyebrow">Chi tiết cảnh báo</p><h3 id="iot-detail-title">Chưa chọn cảnh báo</h3></div><span className="iot-count">Chờ dữ liệu</span></header>
          <div className="iot-detail-body"><p className="iot-detail-intro">Thông tin và bằng chứng sẽ hiển thị tại đây khi có cảnh báo được chọn.</p>
            <dl className="iot-detail-fields">{detailFields.map((field) => <div key={field.label}><dt><AdminIcon name={field.icon} />{field.label}</dt><dd>Chưa có dữ liệu</dd></div>)}</dl>
            <section className="iot-evidence" aria-label="Hình ảnh hiện trường"><h4><AdminIcon name="image" /> Hình ảnh hiện trường</h4><div><AdminIcon name="image" /><p>Chưa có hình ảnh hiện trường</p><small>Ảnh từ cảnh báo sẽ hiển thị sau khi tích hợp thiết bị.</small></div></section>
            <section className="iot-analysis" aria-labelledby="iot-analysis-title"><h4 id="iot-analysis-title"><AdminIcon name="activity" /> Phân tích và đánh giá</h4><dl><div><dt>Kết quả phân tích AI</dt><dd>Chưa tích hợp AI</dd></div><div><dt>Độ tin cậy của AI</dt><dd>Chưa có dữ liệu</dd></div><div><dt>Mức độ nguy hiểm</dt><dd>Chưa đánh giá</dd></div></dl></section>
            <label className="iot-notes"><span><AdminIcon name="edit" /> Ghi chú của nhân viên Hỗ trợ</span><textarea disabled rows={3} placeholder="Chưa khả dụng — chờ tích hợp lưu ghi chú." /></label>
            <section className="iot-history"><h4><AdminIcon name="clock" /> Lịch sử xử lý</h4><p>Chưa có lịch sử xử lý.</p></section>
          </div>
          <footer className="iot-actions"><p id="iot-actions-note"><AdminIcon name="lock" /> Các thao tác đang chờ tích hợp Backend.</p><div>{[{ icon: "mapPin", label: "Xem vị trí" }, { icon: "review", label: "Xác minh cảnh báo" }, { icon: "close", label: "Đánh dấu cảnh báo sai" }, { icon: "police", label: "Chuyển Công an xử lý" }].map((action) => <button className="btn btn-secondary" type="button" key={action.label} disabled aria-describedby="iot-actions-note"><AdminIcon name={action.icon as AdminIconName} />{action.label}</button>)}</div></footer>
        </section>
      </div>
    </div>
  </DashboardLayout>;
}
