import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import AdminIcon from "../../components/admin/AdminIcons";
import DashboardLayout from "../../components/layout/DashboardLayout";
import MapView from "../../components/map/MapView";
import { getPoliceIncidents } from "../../services/policeService";
import type { Incident } from "../../types/incident";
import { getIncidentCategory, getIncidentCoordinates, getIncidentCreatedAt, getIncidentDetail, getIncidentId, getIncidentLocation, getIncidentStatus, getIncidentTitle } from "../../types/incident";
import PoliceIncidentDialog from "./police/PoliceIncidentDialog";
import PoliceReportDialog from "./police/PoliceReportDialog";
import PoliceShiftPanel from "./police/PoliceShiftPanel";
import { usePoliceShift } from "./police/usePoliceShift";
import { formatPoliceTime, getStatusGroup, isInPolicePeriod, matchesPoliceSearch, statusLabels, type PolicePeriod, type StatusGroup } from "./police/policeUtils";
import { POLICE_HISTORY_PATH, ROLE_HOME_PATHS } from "../../utils/constants";
import "./police/police.css";

const DEFAULT_CENTER: [number, number] = [106.7009, 10.7769];
const filters = ["all", "new", "processing", "completed"] as const;

function PoliceDashboard() {
  const { user } = useAuth();
  const policeShift = usePoliceShift();
  const location = useLocation();
  const navigate = useNavigate();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | StatusGroup>("all");
  const [period, setPeriod] = useState<PolicePeriod>("all");
  const [detail, setDetail] = useState<Incident | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [notice, setNotice] = useState("");
  const [mapTarget, setMapTarget] = useState<Incident | null>(null);
  const [selected, setSelected] = useState<Incident | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const mapArea = useRef<HTMLElement | null>(null);
  // The view is part of the URL so the sidebar / mobile tab bar can link to it directly.
  const view = location.pathname.replace(/\/+$/, "") === POLICE_HISTORY_PATH ? "history" : "dashboard";

  function setView(nextView: "dashboard" | "history") {
    const nextPath = nextView === "history" ? POLICE_HISTORY_PATH : ROLE_HOME_PATHS.police;
    if (location.pathname === nextPath && !location.hash) return;
    navigate(nextPath);
  }

  const loadIncidents = useCallback(async (background = false) => {
    if (background && requestRef.current) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    try {
      const items = await getPoliceIncidents(controller.signal);
      if (controller.signal.aborted) return;
      setIncidents(items);
      setError("");
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Không tải được danh sách vụ việc.");
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void loadIncidents(), 0);
    const interval = window.setInterval(() => void loadIncidents(true), 10000);
    return () => { window.clearTimeout(initialLoad); window.clearInterval(interval); requestRef.current?.abort(); };
  }, [loadIncidents]);

  const counts = useMemo(() => {
    const values = { all: incidents.length, new: 0, processing: 0, completed: 0 };
    incidents.forEach((item) => { values[getStatusGroup(getIncidentStatus(item))] += 1; });
    return values;
  }, [incidents]);
  const visibleIncidents = useMemo(() => incidents.filter((item) =>
    (filter === "all" || getStatusGroup(getIncidentStatus(item)) === filter)
    && matchesPoliceSearch(search, [getIncidentId(item), getIncidentTitle(item), getIncidentLocation(item), item.Category ?? item.category ?? ""])), [incidents, filter, search]);
  const history = useMemo(() => incidents.filter((item) => Boolean(user?.name) && item.LastUpdatedBy === user?.name), [incidents, user?.name]);
  const visibleHistory = useMemo(() => history.filter((item) => isInPolicePeriod(item.UpdatedAt || getIncidentCreatedAt(item), period)), [history, period]);
  const mapCenter = useMemo(() => mapTarget ? getIncidentCoordinates(mapTarget) ?? DEFAULT_CENTER : DEFAULT_CENTER, [mapTarget]);

  const activeIncident = useMemo(() => {
    if (selected && visibleIncidents.some((item) => getIncidentId(item) === getIncidentId(selected))) return selected;
    return visibleIncidents[0] ?? null;
  }, [selected, visibleIncidents]);

  function selectIncident(incident: Incident) {
    setSelected(incident);
    setMapTarget(incident);
  }

  function showOnMap(incident: Incident) {
    setDetail(null);
    setView("dashboard");
    setMapTarget(incident);
    setNotice(`Đang xem vị trí: ${getIncidentTitle(incident)}`);
    window.requestAnimationFrame(() => mapArea.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return <DashboardLayout role="police"><div className="police-page">
    <header className="police-page-heading">
      <div>
        <h2>{view === "dashboard" ? "Điều hành vụ việc" : "Lịch sử vụ việc"}</h2>
        {view === "history" ? <p>Tra cứu các vụ việc bạn là người cập nhật gần nhất.</p> : null}
      </div>
      <button className="police-button police-button-primary" type="button" onClick={() => setShowReport(true)}><AdminIcon name="plus" />Tạo báo cáo hiện trường</button>
    </header>
    <PoliceShiftPanel {...policeShift} />
    {notice ? <div className="police-notice" role="status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={() => setNotice("")}><AdminIcon name="close" /></button></div> : null}
    {error ? <div className="police-error" role="alert"><div><strong>Không thể cập nhật vụ việc</strong><p>{error}</p>{incidents.length ? <small>Đang hiển thị dữ liệu tải thành công gần nhất.</small> : null}</div><button className="police-button" disabled={isLoading} type="button" onClick={() => { setIsLoading(true); void loadIncidents(); }}><AdminIcon name="refresh" />{isLoading ? "Đang tải..." : "Thử lại"}</button></div> : null}
    {view === "dashboard" ? <>
      <section className="police-stats" aria-label="Thống kê vụ việc">{(["new", "processing", "completed"] as const).map((group) => <article className={`police-stat police-tone-${group}`} key={group}><strong>{(isLoading || error) && !incidents.length ? "–" : counts[group]}</strong><h3>{statusLabels[group]}</h3></article>)}</section>
      <div className="police-operations">
        <section className="police-cases" id="incidents" aria-labelledby="police-cases-heading" aria-busy={isLoading}>
          <div className="police-panel-heading"><h3 id="police-cases-heading">Vụ việc</h3><label className="police-search"><AdminIcon name="search" /><input aria-label="Tìm vụ việc" placeholder="Tìm mã, nội dung, khu vực..." value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
          <div className="police-filters" aria-label="Lọc trạng thái">{filters.map((value) => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === "all" ? "Tất cả" : statusLabels[value]}<span>{counts[value]}</span></button>)}</div>
          {isLoading && !incidents.length ? <p className="police-empty" role="status">Đang tải danh sách vụ việc...</p> : null}
          {!isLoading && !error && !visibleIncidents.length ? <p className="police-empty">{incidents.length ? "Không có vụ việc phù hợp với bộ lọc." : "Chưa có vụ việc trong khu vực."}</p> : null}
          <ul className="police-case-list">
            {visibleIncidents.map((incident) => { const group = getStatusGroup(getIncidentStatus(incident)); const isActive = activeIncident ? getIncidentId(activeIncident) === getIncidentId(incident) : false; return <li key={getIncidentId(incident)}><button className="police-case" type="button" aria-pressed={isActive} onClick={() => selectIncident(incident)}><span className="police-case-meta"><span className="police-case-title">{getIncidentTitle(incident)}</span><span className={`police-badge police-tone-${group}`}>{statusLabels[group]}</span></span><span className="police-case-sub">{getIncidentLocation(incident) || "Chưa có địa chỉ"} · <time dateTime={getIncidentCreatedAt(incident)}>{formatPoliceTime(getIncidentCreatedAt(incident))}</time></span></button></li>; })}
          </ul>
        </section>
        <section className="police-map-area" ref={mapArea} aria-label="Bản đồ điều hành">{mapTarget ? <div className="police-map-selection" role="status"><AdminIcon name="mapPin" /><span>{getIncidentTitle(mapTarget)}</span><button type="button" aria-label="Bỏ chọn vị trí" onClick={() => setMapTarget(null)}><AdminIcon name="close" /></button></div> : null}<MapView className="police-operation-map" center={mapCenter} zoom={mapTarget ? 15 : 12} currentLocationLabel="Vị trí hiện tại của cảnh sát" defaultToCurrentLocation={!mapTarget} incidents={incidents} selectedIncident={mapTarget} role="police" policeShiftStatus={policeShift.shift?.Status} showModeControls={false} title="Vị trí đơn vị và vụ việc TP.HCM" />{mapTarget ? <p className="police-map-note">{getIncidentCoordinates(mapTarget)?.slice().reverse().join(", ")} · Chọn điểm vụ việc trên bản đồ để xem thông tin và chỉ đường.</p> : null}</section>
        <aside className="police-case-detail" aria-label="Chi tiết vụ việc" aria-live="polite">
          {activeIncident ? (() => { const group = getStatusGroup(getIncidentStatus(activeIncident)); return <>
            <p className="police-case-id">#{getIncidentId(activeIncident).slice(0, 8).toUpperCase()} · <span className={`police-tone-${group}`}>{statusLabels[group]}</span></p>
            <h3>{getIncidentTitle(activeIncident)}</h3>
            {getIncidentDetail(activeIncident) ? <p className="police-case-detail-text">{getIncidentDetail(activeIncident)}</p> : null}
            <dl className="police-case-facts">
              <div><dt>Địa chỉ</dt><dd>{getIncidentLocation(activeIncident) || "Chưa có địa chỉ"}</dd></div>
              <div><dt>Báo lúc</dt><dd><time dateTime={getIncidentCreatedAt(activeIncident)}>{formatPoliceTime(getIncidentCreatedAt(activeIncident))}</time></dd></div>
              {getIncidentCategory(activeIncident) ? <div><dt>Loại</dt><dd>{getIncidentCategory(activeIncident)}</dd></div> : null}
            </dl>
            <button className="police-button police-button-primary" type="button" onClick={() => setDetail(activeIncident)}>Mở hồ sơ và xử lý <AdminIcon name="chevronRight" /></button>
            <button className="police-button" type="button" onClick={() => selectIncident(activeIncident)}><AdminIcon name="mapPin" />Định vị trên bản đồ</button>
          </>; })() : <p className="police-empty">Chọn một vụ việc trong danh sách để xem chi tiết.</p>}
        </aside>
      </div>
    </> : <>
      <section className="police-history-stats" aria-label="Thống kê lịch sử"><article><span className="police-icon-label"><AdminIcon name="file" />Cập nhật gần nhất bởi bạn</span><strong>{history.length}</strong></article><article><span className="police-icon-label"><AdminIcon name="check" />Hoàn thành</span><strong>{history.filter((item) => getStatusGroup(getIncidentStatus(item)) === "completed").length}</strong></article><article><span className="police-icon-label"><AdminIcon name="clock" />Chưa hoàn thành</span><strong>{history.filter((item) => getStatusGroup(getIncidentStatus(item)) !== "completed").length}</strong></article></section>
      <section className="police-panel police-history"><div className="police-panel-heading"><div><p className="police-eyebrow">Danh sách</p><h3>Vụ việc bạn cập nhật</h3></div><div className="police-filters" aria-label="Lọc lịch sử">{(["all", "week", "month"] as const).map((value) => <button type="button" key={value} aria-pressed={period === value} onClick={() => setPeriod(value)}><AdminIcon name={value === "all" ? "filter" : "clock"} />{value === "all" ? "Tất cả" : value === "week" ? "Tuần này" : "Tháng này"}</button>)}</div></div><div className="police-table-scroll"><table><thead><tr><th>Mã vụ việc</th><th>Loại / địa chỉ</th><th>Cập nhật lúc</th><th>Trạng thái</th><th><span className="police-sr-only">Thao tác</span></th></tr></thead><tbody>{visibleHistory.map((incident) => <tr key={getIncidentId(incident)}><td className="police-case-id">#{getIncidentId(incident).slice(0, 8).toUpperCase()}</td><td><strong>{getIncidentTitle(incident)}</strong><small>{getIncidentLocation(incident)}</small></td><td>{formatPoliceTime(incident.UpdatedAt || getIncidentCreatedAt(incident))}</td><td><span className={`police-badge police-tone-${getStatusGroup(getIncidentStatus(incident))}`}>{statusLabels[getStatusGroup(getIncidentStatus(incident))]}</span></td><td><button type="button" className="police-detail-link" onClick={() => setDetail(incident)} aria-label={`Chi tiết ${getIncidentTitle(incident)}`}>Chi tiết <AdminIcon name="chevronRight" /></button></td></tr>)}</tbody></table></div>{!isLoading && !visibleHistory.length ? <p className="police-empty">Chưa có vụ việc bạn cập nhật trong khoảng thời gian này.</p> : null}<p className="police-history-note">Danh sách dựa trên người cập nhật gần nhất, chưa phải toàn bộ lịch sử tham gia xử lý.</p></section>
    </>}
    {detail ? <PoliceIncidentDialog incident={detail} onClose={() => setDetail(null)} onShowMap={showOnMap} /> : null}
    {showReport ? <PoliceReportDialog onClose={() => setShowReport(false)} onCreated={(incident) => { setIncidents((items) => [incident, ...items.filter((item) => getIncidentId(item) !== getIncidentId(incident))]); setNotice("Đã tạo báo cáo hiện trường thành công."); setShowReport(false); }} /> : null}
  </div></DashboardLayout>;
}

export default PoliceDashboard;
