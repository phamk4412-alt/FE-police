import { useEffect, useRef, useState, type ReactNode } from "react";
import AdminIcon, { type AdminIconName } from "../../../components/admin/AdminIcons";
import { API_URL } from "../../../services/api";
import IotAlertPanel from "./IotAlertPanel";
import { isEmergencyIncident, sortByPriority } from "./emergency";
import { getIotAlert, getPoliceAcceptance, getSosIotCamera, getIncidentCategory, getIncidentCreatedAt, getIncidentDetail, getIncidentId, getIncidentImageUrls, getIncidentLocation, getIncidentPhone, getIncidentReporterName, getIncidentStatus, getIncidentCoordinates, type IncidentPhoto, type Incident, type IotCallOutcome } from "../../../types/incident";
import "./supportDuty.css";
import "./supportEmergency.css";

type Action = { label: string; icon: AdminIconName; active: boolean; onClick: () => void };
const completed = /^(completed|done|resolved|hoàn thành|đã hoàn thành|da xu ly|đã xử lý)$/i;
const fresh = /^(new|verifying|pending|mới|mới tiếp nhận|moi tiep nhan|chờ tiếp nhận)$/i;
const normalize = (text: string) => text.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d");
const dateText = (text: string) => text && Number.isFinite(Date.parse(text)) ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(text)) : text || "Chưa có dữ liệu";
const imageUrl = (url: string) => /^(https?:|data:|blob:)/i.test(url) ? url : `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
function statusLabel(status: string) {
  if (completed.test(status)) return "Hoàn thành";
  if (/^verifying$/i.test(status)) return "Chờ gọi xác nhận";
  if (fresh.test(status)) return "Mới tiếp nhận";
  return /^(processing|in_progress)$/i.test(status) ? "Đang xử lý" : status;
}
function categoryIcon(category: string): AdminIconName {
  const text = normalize(category);
  return /chay/.test(text) ? "flame" : /giao thong|xe/.test(text) ? "vehicle" : /cay/.test(text) ? "tree" : /trat tu|tu tap/.test(text) ? "users" : "alert";
}
function Info({ icon, title, children }: { icon: AdminIconName; title: string; children: ReactNode }) {
  return <section className="duty-info-group"><h4><AdminIcon name={icon} />{title}</h4>{children}</section>;
}
function Gallery({ urls, photos, onPreview }: { urls: string[]; photos: IncidentPhoto[]; onPreview: (url: string) => void }) {
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const activeIndex = Math.min(index, Math.max(0, urls.length - 1));
  const current = urls[activeIndex];
  const photo = photos.find((item) => (item.Url || item.url) === current);
  const photoLat = photo?.Latitude ?? photo?.latitude;
  const photoLng = photo?.Longitude ?? photo?.longitude;
  return <section className="duty-gallery" aria-label="Ảnh hiện trường">
    <div className="duty-photo-frame"><div className="duty-photo-heading"><span><AdminIcon name="image" />Ảnh hiện trường</span><strong>{urls.length ? `Ảnh ${activeIndex + 1}/${urls.length}` : "0 ảnh"}</strong></div>
      <div className="duty-photo-stage" key={current || "empty"}>
        {current && !failed.includes(current) ? <><img src={imageUrl(current)} alt={`Ảnh hiện trường ${activeIndex + 1}`} onError={() => setFailed((items) => [...items, current])} />
          <button className="duty-zoom" type="button" onClick={() => onPreview(imageUrl(current))}><AdminIcon name="search" /> Xem ảnh lớn</button></> :
          <div className="duty-empty"><AdminIcon name="image" /><strong>{current ? "Không thể tải ảnh hiện trường" : "Báo cáo chưa có ảnh hiện trường"}</strong><p>{current ? "Vui lòng kiểm tra đường dẫn ảnh hoặc kết nối." : "Ảnh sẽ hiển thị khi báo cáo có dữ liệu."}</p></div>}
      </div><div className="duty-photo-caption"><AdminIcon name="camera" /> Thời gian chụp ảnh: {dateText(photo?.CapturedAt || photo?.capturedAt || "")}</div>
    </div>
    {photo && <div className="duty-photo-caption">GPS của ảnh: {photoLat != null && photoLng != null ? `${photoLat}, ${photoLng}` : "Chưa có dữ liệu"}<br />Nguồn vị trí ảnh: {photo.LocationSource || photo.locationSource || "Chưa có dữ liệu"}</div>}
    {urls.length > 1 && <div className="duty-thumbnails">{urls.map((url, i) => <button key={`${url}-${i}`} type="button" className={activeIndex === i ? "is-selected" : ""} aria-label={`Chọn ảnh ${i + 1}`} aria-pressed={activeIndex === i} onClick={() => setIndex(i)}><img src={imageUrl(url)} alt={`Ảnh ${i + 1}`} /><span>{i + 1}</span></button>)}</div>}
  </section>;
}
function ImagePreview({ url, onClose }: { url: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog className="duty-image-dialog" ref={ref} aria-label="Ảnh hiện trường phóng to" onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <button type="button" autoFocus onClick={onClose}><AdminIcon name="close" /> Đóng ảnh</button><img src={url} alt="Ảnh hiện trường phóng to" />
  </dialog>;
}
export default function DutyWorkspace({ incidents, selectedIncident, statusByIncident, loadState, onSelect, onDelete, onIotCallAttempt, actions }: {
  incidents: Incident[]; selectedIncident: Incident | null; statusByIncident: Record<string, string>; loadState: "loading" | "ready" | "error";
  onSelect: (incident: Incident) => void; onDelete: (id: string) => void; actions: Action[];
  onIotCallAttempt: (id: string, outcome: IotCallOutcome, note: string) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [priority, setPriority] = useState<"all" | "emergency" | "normal">("all");
  const [preview, setPreview] = useState<string | null>(null);
  const detailsRef = useRef<HTMLDivElement>(null);
  const statusOf = (item: Incident) => statusByIncident[getIncidentId(item)] || getIncidentStatus(item);
  const filters = [{ key: "all", label: "Tất cả", test: () => true }, { key: "new", label: "Mới", test: (item: Incident) => fresh.test(statusOf(item)) }, { key: "active", label: "Đang xử lý", test: (item: Incident) => !completed.test(statusOf(item)) && !fresh.test(statusOf(item)) }, { key: "done", label: "Hoàn thành", test: (item: Incident) => completed.test(statusOf(item)) }];
  const priorities = [{ key: "all", label: "Tất cả mức độ", test: () => true }, { key: "emergency", label: "Khẩn cấp", test: isEmergencyIncident }, { key: "normal", label: "Thường", test: (item: Incident) => !isEmergencyIncident(item) }] as const;
  const priorityTest = priorities.find((entry) => entry.key === priority)!.test;
  const visible = sortByPriority(incidents.filter((item) => filters.find((entry) => entry.key === filter)!.test(item) && priorityTest(item) && normalize(`${getIncidentId(item)} ${getIncidentCategory(item)} ${getIncidentLocation(item)} ${getIncidentReporterName(item)}`).includes(normalize(query.trim()))));
  const firstNormal = visible.findIndex((item) => !isEmergencyIncident(item));
  const showGroups = visible.some(isEmergencyIncident);
  const id = selectedIncident ? getIncidentId(selectedIncident) : "";
  const acceptance = selectedIncident ? getPoliceAcceptance(selectedIncident) : null;
  const coordinates = selectedIncident ? getIncidentCoordinates(selectedIncident) : null;
  const iotAlert = selectedIncident ? getIotAlert(selectedIncident) : null;
  const sosCamera = selectedIncident ? getSosIotCamera(selectedIncident) : null;
  return <div className="duty-workspace">
    <aside className="duty-queue">
      <header><p className="eyebrow">Hàng đợi báo cáo</p><h3>Báo cáo mới nhất <span>{incidents.length}</span></h3></header>
      <label className="duty-search"><AdminIcon name="search" /><input type="search" aria-label="Tìm báo cáo" placeholder="Tìm mã, khu vực, người gửi..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="duty-filters" role="group" aria-label="Lọc trạng thái báo cáo">{filters.map((entry) => <button type="button" key={entry.key} aria-pressed={filter === entry.key} onClick={() => setFilter(entry.key)}>{entry.label}<span>{incidents.filter(entry.test).length}</span></button>)}</div>
      <div className="duty-filters duty-priority" role="group" aria-label="Lọc mức độ ưu tiên">{priorities.map((entry) => <button type="button" key={entry.key} data-priority={entry.key} aria-pressed={priority === entry.key} onClick={() => setPriority(entry.key)}>{entry.key === "emergency" && <AdminIcon name="alert" />}{entry.label}<span>{incidents.filter(entry.test).length}</span></button>)}</div>
      {loadState !== "ready" && <p className={`duty-load is-${loadState}`} role="status">{loadState === "loading" ? "Đang tải báo cáo…" : "Không thể tải báo cáo. Dữ liệu đã lưu được giữ lại nếu có."}</p>}
      <div className="duty-report-list">{visible.map((item, index) => <div key={getIncidentId(item)}>
        {showGroups && index === 0 && isEmergencyIncident(item) && <p className="duty-group-label is-emergency"><AdminIcon name="alert" />Khẩn cấp · Lắc điện thoại</p>}
        {showGroups && index === firstNormal && <p className="duty-group-label">Báo cáo thường</p>}
        <div className={`duty-report-row ${id === getIncidentId(item) ? "is-selected" : ""} ${isEmergencyIncident(item) ? "is-emergency" : ""}`}>
        <button className="duty-report" type="button" aria-pressed={id === getIncidentId(item)} onClick={() => onSelect(item)}><span className={`duty-category-icon icon-${categoryIcon(getIncidentCategory(item))}`}><AdminIcon name={categoryIcon(getIncidentCategory(item))} /></span>
          <span className="duty-report-copy"><span className="duty-report-id">{getIncidentId(item)} {isEmergencyIncident(item) && <em className="duty-sos-tag">Khẩn cấp</em>}{fresh.test(statusOf(item)) && <em>Mới</em>}{getIotAlert(item) && <em className="duty-iot-tag">Camera IoT</em>}</span><strong>{getIncidentCategory(item)}</strong><small><AdminIcon name="mapPin" />{getIncidentLocation(item) || "Chưa có khu vực"}</small><small><AdminIcon name="clock" />{dateText(getIncidentCreatedAt(item))}</small><small>{statusLabel(statusOf(item))}</small></span><AdminIcon name="chevronRight" /></button>
        <button className="duty-delete" aria-label={`Xóa báo cáo ${getIncidentId(item)}`} type="button" onClick={() => onDelete(getIncidentId(item))}><AdminIcon name="delete" /></button>
      </div></div>)}</div>
      {!visible.length && loadState !== "loading" && <div className="duty-empty"><AdminIcon name="file" /><strong>{incidents.length ? "Không có báo cáo phù hợp" : "Chưa có báo cáo"}</strong><p>{incidents.length ? "Thử thay đổi từ khóa hoặc trạng thái." : "Danh sách sẽ cập nhật khi có dữ liệu báo cáo."}</p></div>}
    </aside>
    <section className="duty-detail" aria-label="Chi tiết báo cáo">
      <header className="duty-detail-heading"><div><p className="eyebrow">Chi tiết báo cáo</p><h3>{id || "Chưa chọn báo cáo"}</h3></div>{selectedIncident && <span className={`duty-status ${completed.test(statusOf(selectedIncident)) ? "is-done" : ""}`}><AdminIcon name="activity" />{statusLabel(statusOf(selectedIncident))}</span>}</header>
      {selectedIncident ? <><div className="duty-detail-body" key={id}>
        <Gallery key={id} urls={getIncidentImageUrls(selectedIncident)} photos={selectedIncident.photos || []} onPreview={setPreview} />
        <div className="duty-information" ref={detailsRef} tabIndex={-1}>
          {iotAlert && selectedIncident && <IotAlertPanel alert={iotAlert} waiting={/^verifying$/i.test(statusOf(selectedIncident))}
            onCallAttempt={(outcome, note) => onIotCallAttempt(id, outcome, note)} />}
          <div className="duty-incident-type"><span className="duty-category-icon"><AdminIcon name={categoryIcon(getIncidentCategory(selectedIncident))} /></span><div><small>Loại sự cố</small><strong>{getIncidentCategory(selectedIncident)}</strong></div></div>
          <Info icon="user" title="Người gửi"><strong>{selectedIncident.ReporterName || selectedIncident.reporterName || "Chưa có thông tin người gửi"}</strong><p>{getIncidentPhone(selectedIncident) || "Chưa có số điện thoại"}</p></Info>
          <Info icon="mapPin" title="Vị trí báo cáo"><p>{selectedIncident.address || getIncidentLocation(selectedIncident) || "Chưa có thông tin vị trí"}</p><span className="duty-gps">GPS: {coordinates ? `${coordinates[1].toFixed(6)}, ${coordinates[0].toFixed(6)}` : "Chưa có tọa độ"}</span></Info>
          <Info icon="clock" title="Thông tin thời gian"><dl className="duty-times"><div><dt>Thời gian chụp ảnh</dt><dd>Xem metadata của từng ảnh</dd></div><div><dt>Thời gian xảy ra sự cố</dt><dd>Chưa có dữ liệu</dd></div><div><dt>Hệ thống tiếp nhận</dt><dd>{dateText(getIncidentCreatedAt(selectedIncident))}</dd></div></dl></Info>
          <Info icon="police" title="Police tiếp nhận vụ việc">{acceptance ? <><strong>{acceptance.Name}</strong><p>{acceptance.Username || acceptance.PoliceId}</p><p>Tiếp nhận lúc: {dateText(acceptance.AcceptedAt || "")}</p><span className="duty-gps">Đã tiếp nhận</span></> : <p>Chưa có Police tiếp nhận</p>}</Info>
          {selectedIncident && isEmergencyIncident(selectedIncident) && (
            <Info icon="camera" title="Camera IoT gần nhất">
              {sosCamera ? <>
                <strong>{sosCamera.deviceName}</strong>
                <p>{sosCamera.address || "Đang hoạt động"} ({sosCamera.distanceKm < 1 ? `${Math.round(sosCamera.distanceKm * 1000)} m` : `${sosCamera.distanceKm} km`})</p>
                <span className="duty-gps">GPS: {sosCamera.latitude.toFixed(6)}, {sosCamera.longitude.toFixed(6)}</span>
                {sosCamera.latestImageUrl && (
                  <button type="button" className="sos-cam-toggle" onClick={() => setPreview(imageUrl(sosCamera.latestImageUrl!))}>
                    <AdminIcon name="image" />Xem ảnh Camera IoT
                  </button>
                )}
              </> : <p>Chưa có Camera IoT gần vị trí này</p>}
            </Info>
          )}
          <Info icon="file" title="Mô tả hiện trường"><p className="duty-description">{getIncidentDetail(selectedIncident) || "Chưa có mô tả hiện trường."}</p></Info>
          {!iotAlert && <div className="duty-ai"><h4><AdminIcon name="star" />Nhận diện AI</h4><span>Chưa có kết quả nhận diện</span><p>Chưa có dữ liệu nhận diện trong báo cáo hiện tại.</p></div>}
        </div>
      </div><footer className="duty-actions"><span><AdminIcon name="refresh" /> Dữ liệu theo báo cáo hiện có</span><div><button className="btn btn-secondary duty-dispatch" type="button" disabled title="Chức năng đang phát triển"><AdminIcon name="send" />Điều phối · Đang phát triển</button><button className="btn btn-secondary" type="button" onClick={() => { detailsRef.current?.scrollIntoView({ block: "nearest" }); detailsRef.current?.focus({ preventScroll: true }); }}><AdminIcon name="file" />Xem hồ sơ</button>{actions.map((action, index) => <button key={action.label} type="button" className={`btn ${action.active || index === 0 ? "btn-primary" : "btn-secondary"}`} onClick={action.onClick}><AdminIcon name={action.icon} />{action.label}</button>)}</div></footer></> : <div className="duty-empty"><AdminIcon name="review" /><strong>Chọn một báo cáo để bắt đầu</strong><p>Ảnh hiện trường và thông tin chi tiết sẽ hiển thị tại đây.</p></div>}
    </section>
    {preview && <ImagePreview url={preview} onClose={() => setPreview(null)} />}
  </div>;
}
