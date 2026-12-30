import { watchPoliceReports } from "../../services/supportRealtime";
import PoliceCaseCard from "./police/PoliceCaseCard";
import { policeDistance, rankPoliceReports, usablePolicePosition, validPoliceCoordinates, type PolicePosition } from "./police/policeDistance";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import AdminIcon from "../../components/admin/AdminIcons";
import DashboardLayout from "../../components/layout/DashboardLayout";
import MapView from "../../components/map/MapView";
import { getPoliceIncidents, acceptPoliceReport, completePoliceReport, declinePolicePriority, getAssignedPoliceSosAlerts, type PoliceSosAlert } from "../../services/policeService";
import type { Incident } from "../../types/incident";
import { getIncidentCoordinates, getIncidentCreatedAt, getIncidentId, getIncidentLocation, getIncidentStatus, getIncidentTitle, getPoliceAcceptance } from "../../types/incident";
import EmergencyAlert from "./support/EmergencyAlert";
import { isEmergencyIncident } from "./support/emergency";
import { primeEmergencySound } from "./support/emergencySound";
import PoliceIncidentDialog from "./police/PoliceIncidentDialog";
import PoliceReportDialog from "./police/PoliceReportDialog";
import PoliceShiftPanel from "./police/PoliceShiftPanel";
import { usePoliceShift } from "./police/usePoliceShift";
import { formatPoliceTime, getStatusGroup, isInPolicePeriod, matchesPoliceSearch, statusLabels, type PolicePeriod, type StatusGroup } from "./police/policeUtils";
import "./police/police.css";

const DEFAULT_CENTER: [number, number] = [106.7009, 10.7769];
const filters = ["all", "new", "processing", "completed"] as const;

function PoliceDashboard() {
  const { user } = useAuth();
  const policeShift = usePoliceShift();
  const location = useLocation();
  const navigate = useNavigate();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [sosAlerts, setSosAlerts] = useState<PoliceSosAlert[]>([]);
  const [assignedDistances, setAssignedDistances] = useState<Record<string, number>>({});
  const [dismissedSosIds, setDismissedSosIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | StatusGroup>("all");
  const [period, setPeriod] = useState<PolicePeriod>("all");
  const [detail, setDetail] = useState<Incident | null>(null);
  const [openPhotos, setOpenPhotos] = useState(false);
  const [policePosition, setPolicePosition] = useState<PolicePosition | null>(null);
  const [positionNow, setPositionNow] = useState(() => Date.now());
  const receivePolicePosition = useCallback((position: GeolocationPosition) => {
    setPolicePosition({ coordinates: [position.coords.longitude, position.coords.latitude], timestamp: position.timestamp, accuracy: position.coords.accuracy });
    setPositionNow(Date.now());
  }, []);
  useEffect(() => { const timer = window.setInterval(() => setPositionNow(Date.now()), 15000); return () => window.clearInterval(timer); }, []);
  const [showReport, setShowReport] = useState(false);
  const [accepting, setAccepting] = useState<Record<string, boolean>>({});
  const acceptingRef = useRef(new Set<string>());
  const [declining, setDeclining] = useState<Record<string, boolean>>({});
  const decliningRef = useRef(new Set<string>());
  const [completing, setCompleting] = useState<Record<string, boolean>>({});
  const completingRef = useRef(new Set<string>());
  const [acceptanceError, setAcceptanceError] = useState("");
  const [notice, setNotice] = useState("");
  const [mapTarget, setMapTarget] = useState<Incident | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const queuedRefreshRef = useRef(false);
  const mapArea = useRef<HTMLElement | null>(null);
  const view = !location.hash && location.state?.policeView === "history" ? "history" : "dashboard";

  function setView(nextView: "dashboard" | "history") {
    if (view === nextView && !location.hash) return;
    navigate({ pathname: location.pathname, search: location.search }, {
      replace: true,
      state: nextView === "history" ? { policeView: nextView } : null,
    });
  }

  const loadIncidents = useCallback(async (background = false) => {
    if (requestRef.current) {
      if (!background) queuedRefreshRef.current = true;
      return;
    }
    do {
      queuedRefreshRef.current = false;
      const controller = new AbortController();
      requestRef.current = controller;
      try {
        const [items, assignedSos] = await Promise.all([
          getPoliceIncidents(controller.signal),
          getAssignedPoliceSosAlerts(controller.signal).catch(() => [] as PoliceSosAlert[]),
        ]);
        if (controller.signal.aborted) return;
        setIncidents(items);
        setSosAlerts(assignedSos);
        setError("");
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Không tải được danh sách vụ việc.");
      } finally {
        if (requestRef.current === controller) {
          requestRef.current = null;
          setIsLoading(false);
        }
      }
    } while (queuedRefreshRef.current);
  }, []);

  useEffect(() => {
    primeEmergencySound();
    const initialLoad = window.setTimeout(() => void loadIncidents(), 0);
    const interval = window.setInterval(() => void loadIncidents(true), 5000);
    const stopRealtime = watchPoliceReports(
      () => void loadIncidents(),
      (eventName, payload) => {
        if (!payload || typeof payload !== "object") return;
        const data = payload as Record<string, unknown>;
        if (eventName === "PriorityDispatchAssigned" && data.incident && typeof data.incident === "object") {
          const incoming = data.incident as Incident;
          const incomingId = getIncidentId(incoming);
          if (incomingId) {
            const dist = typeof data.distanceKm === "number" && Number.isFinite(data.distanceKm) ? (data.distanceKm as number) : null;
            if (dist !== null) {
              setAssignedDistances((current) => ({ ...current, [incomingId]: dist }));
            }
            const enriched: Incident = {
              ...incoming,
              dispatchPhase: typeof data.phase === "string" ? data.phase : incoming.dispatchPhase ?? "primary_exclusive",
              isPriorityForMe: typeof data.isPriorityForMe === "boolean" ? data.isPriorityForMe : incoming.isPriorityForMe ?? true,
              priorityExpiresAt: typeof data.priorityExpiresAt === "string" ? data.priorityExpiresAt : incoming.priorityExpiresAt,
              dispatchWindowExpiresAt: typeof data.dispatchWindowExpiresAt === "string" ? data.dispatchWindowExpiresAt : incoming.dispatchWindowExpiresAt,
              serverNow: typeof data.serverNow === "string" ? data.serverNow : incoming.serverNow,
              declinedByMe: false,
            };
            setIncidents((current) => [enriched, ...current.filter((item) => getIncidentId(item) !== incomingId)]);
            if (isEmergencyIncident(enriched)) {
              setSosAlerts((current) => [
                {
                  Incident: enriched,
                  DistanceKm: dist,
                  Assignment: "nearest",
                  IotCamera: enriched.SosCamera ?? enriched.sosCamera ?? null,
                  dispatchPhase: enriched.dispatchPhase,
                  isPriorityForMe: true,
                  priorityExpiresAt: enriched.priorityExpiresAt,
                  dispatchWindowExpiresAt: enriched.dispatchWindowExpiresAt,
                  serverNow: enriched.serverNow,
                  declinedByMe: false,
                },
                ...current.filter((entry) => getIncidentId(entry.Incident) !== incomingId),
              ]);
            }
          }
        } else if (eventName === "PriorityDispatchClosed") {
          const closedId = typeof data.incidentId === "string" ? data.incidentId : "";
          const acceptedBy = typeof data.acceptedByPoliceId === "string" ? data.acceptedByPoliceId : "";
          const acceptedByName = typeof data.acceptedByName === "string" ? data.acceptedByName : "";
          if (closedId) {
            setSosAlerts((current) => current.filter((entry) => getIncidentId(entry.Incident) !== closedId));
            setDismissedSosIds((current) => (current.includes(closedId) ? current : [...current, closedId]));
            if (acceptedBy && user?.id && acceptedBy.toLowerCase() !== user.id.toLowerCase()) {
              setNotice(acceptedByName ? `Vụ việc vừa được ${acceptedByName} tiếp nhận.` : "Vụ việc vừa được cán bộ khác tiếp nhận.");
            }
          }
        }
      },
    );
    return () => { stopRealtime(); window.clearTimeout(initialLoad); window.clearInterval(interval); requestRef.current?.abort(); };
  }, [loadIncidents, user?.id]);

  const counts = useMemo(() => {
    const values = { all: incidents.length, new: 0, processing: 0, completed: 0 };
    incidents.forEach((item) => { values[getStatusGroup(getIncidentStatus(item))] += 1; });
    return values;
  }, [incidents]);
  const visibleIncidents = useMemo(() => incidents.filter((item) =>
    (filter === "all" || getStatusGroup(getIncidentStatus(item)) === filter)
    && matchesPoliceSearch(search, [getIncidentId(item), getIncidentTitle(item), getIncidentLocation(item), item.Category ?? item.category ?? ""])), [incidents, filter, search]);
  const hasPolicePosition = usablePolicePosition(policePosition, positionNow);
  const rankedIncidents = useMemo(() => rankPoliceReports(visibleIncidents, hasPolicePosition ? policePosition!.coordinates : null, getIncidentCoordinates), [visibleIncidents, hasPolicePosition, policePosition]);
  const history = useMemo(() => incidents.filter((item) => Boolean(user?.name) && item.LastUpdatedBy === user?.name), [incidents, user?.name]);
  const visibleHistory = useMemo(() => history.filter((item) => isInPolicePeriod(item.UpdatedAt || getIncidentCreatedAt(item), period)), [history, period]);
  const mapCenter = useMemo(() => mapTarget ? getIncidentCoordinates(mapTarget) ?? DEFAULT_CENTER : DEFAULT_CENTER, [mapTarget]);

  async function acceptReport(incident: Incident) {
    const id = getIncidentId(incident);
    if (acceptingRef.current.has(id)) return;
    acceptingRef.current.add(id);
    setAccepting((current) => ({ ...current, [id]: true }));
    setAcceptanceError("");
    try {
      const updated = await acceptPoliceReport(id);
      setIncidents((items) => items.map((item) => getIncidentId(item) === id ? updated : item));
      setNotice("Đã nhận báo cáo. Hỗ trợ được cập nhật người phụ trách.");
    } catch (error) {
      setAcceptanceError(error instanceof Error ? error.message : "Không thể nhận báo cáo.");
    } finally {
      acceptingRef.current.delete(id);
      setAccepting((current) => ({ ...current, [id]: false }));
      void loadIncidents();
    }
  }

  async function completeReport(incident: Incident) {
    const id = getIncidentId(incident);
    if (completingRef.current.has(id)) return;
    completingRef.current.add(id);
    setCompleting((current) => ({ ...current, [id]: true }));
    setAcceptanceError("");
    try {
      const updated = await completePoliceReport(id);
      setIncidents((items) => items.map((item) => getIncidentId(item) === id ? updated : item));
      setNotice("Đã đánh dấu hoàn thành vụ việc.");
    } catch (error) {
      setAcceptanceError(error instanceof Error ? error.message : "Không thể hoàn thành vụ việc.");
    } finally {
      completingRef.current.delete(id);
      setCompleting((current) => ({ ...current, [id]: false }));
      void loadIncidents();
    }
  }

  async function declineReport(incident: Incident) {
    const id = getIncidentId(incident);
    if (decliningRef.current.has(id)) return;
    decliningRef.current.add(id);
    setDeclining((current) => ({ ...current, [id]: true }));
    setAcceptanceError("");
    try {
      const result = await declinePolicePriority(id);
      dismissSosAlert(id);
      setSosAlerts((current) => current.filter((entry) => getIncidentId(entry.Incident) !== id));
      setIncidents((items) => items.map((item) => getIncidentId(item) === id
        ? {
            ...item,
            dispatchPhase: result.dispatchPhase,
            isPriorityForMe: result.isPriorityForMe,
            priorityExpiresAt: result.priorityExpiresAt,
            dispatchWindowExpiresAt: result.dispatchWindowExpiresAt,
            serverNow: result.serverNow,
            declinedByMe: true,
          }
        : item));
      setNotice(result.message || "Đã từ chối lượt ưu tiên và mở rộng cho cán bộ lân cận.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể từ chối lượt ưu tiên.";
      setAcceptanceError(message);
      dismissSosAlert(id);
      void loadIncidents();
      throw error;
    } finally {
      decliningRef.current.delete(id);
      setDeclining((current) => ({ ...current, [id]: false }));
      void loadIncidents();
    }
  }

  const currentDetail = detail ? incidents.find((item) => getIncidentId(item) === getIncidentId(detail)) || detail : null;

  // Gop ca SOS assigned va bao cao thuong cua Nguoi dan dang trong cua so uu tien/mo rong (chua ai nhan, chua tu choi).
  const alertQueue = useMemo<Incident[]>(() => {
    const byId = new Map<string, Incident>();
    for (const entry of sosAlerts) {
      const id = getIncidentId(entry.Incident);
      const phase = entry.dispatchPhase ?? entry.Incident.dispatchPhase;
      if (!id || dismissedSosIds.includes(id) || entry.declinedByMe || entry.Incident.declinedByMe) continue;
      if (phase === "closed" || getPoliceAcceptance(entry.Incident)) continue;
      const merged: Incident = {
        ...entry.Incident,
        SosCamera: entry.Incident.SosCamera ?? entry.IotCamera ?? null,
        sosCamera: entry.Incident.sosCamera ?? entry.IotCamera ?? null,
        dispatchPhase: entry.dispatchPhase ?? entry.Incident.dispatchPhase,
        isPriorityForMe: entry.isPriorityForMe ?? entry.Incident.isPriorityForMe,
        priorityExpiresAt: entry.priorityExpiresAt ?? entry.Incident.priorityExpiresAt,
        dispatchWindowExpiresAt: entry.dispatchWindowExpiresAt ?? entry.Incident.dispatchWindowExpiresAt,
        serverNow: entry.serverNow ?? entry.Incident.serverNow,
        declinedByMe: entry.declinedByMe ?? entry.Incident.declinedByMe,
      };
      byId.set(id, merged);
    }
    for (const item of incidents) {
      const id = getIncidentId(item);
      if (!id || byId.has(id) || dismissedSosIds.includes(id) || item.declinedByMe) continue;
      if (getPoliceAcceptance(item) || getStatusGroup(getIncidentStatus(item)) === "completed") continue;
      if (item.dispatchPhase === "primary_exclusive" || item.dispatchPhase === "expanded") {
        byId.set(id, item);
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      const aPri = a.dispatchPhase === "primary_exclusive" && a.isPriorityForMe ? 0 : 1;
      const bPri = b.dispatchPhase === "primary_exclusive" && b.isPriorityForMe ? 0 : 1;
      if (aPri !== bPri) return aPri - bPri;
      return Number(isEmergencyIncident(b)) - Number(isEmergencyIncident(a));
    });
  }, [sosAlerts, incidents, dismissedSosIds]);

  const activeSosIncident = alertQueue[0] || null;
  const activeSosDistanceKm = useMemo<number | null>(() => {
    if (!activeSosIncident) return null;
    const id = getIncidentId(activeSosIncident);
    if (typeof assignedDistances[id] === "number" && Number.isFinite(assignedDistances[id])) {
      return assignedDistances[id];
    }
    const sosEntry = sosAlerts.find((entry) => getIncidentId(entry.Incident) === id);
    if (typeof sosEntry?.DistanceKm === "number" && Number.isFinite(sosEntry.DistanceKm)) {
      return sosEntry.DistanceKm;
    }
    if (policePosition && validPoliceCoordinates(policePosition.coordinates)) {
      const meters = policeDistance(policePosition.coordinates, getIncidentCoordinates(activeSosIncident));
      if (meters !== null && Number.isFinite(meters)) return meters / 1000;
    }
    return null;
  }, [activeSosIncident, assignedDistances, sosAlerts, policePosition]);

  function dismissSosAlert(id: string) {
    setDismissedSosIds((current) => (current.includes(id) ? current : [...current, id]));
  }

  async function handleAcceptSosAlert(incident: Incident) {
    const id = getIncidentId(incident);
    const updated = await acceptPoliceReport(id);
    dismissSosAlert(id);
    setSosAlerts((current) => current.filter((entry) => getIncidentId(entry.Incident) !== id));
    setIncidents((items) => items.some((item) => getIncidentId(item) === id)
      ? items.map((item) => getIncidentId(item) === id ? updated : item)
      : [updated, ...items]);
    setNotice("Đã tiếp nhận vụ việc khẩn cấp (SOS).");
    setDetail(updated);
    void loadIncidents();
  }

  function showOnMap(incident: Incident) {
    if (!validPoliceCoordinates(getIncidentCoordinates(incident))) return;
    setDetail(null);
    setView("dashboard");
    setMapTarget(incident);
    setNotice(`Đang xem vị trí: ${getIncidentTitle(incident)}`);
    window.requestAnimationFrame(() => mapArea.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }));
  }

  return <DashboardLayout role="police"><div className="police-page">
    <nav className="police-tabs" aria-label="Điều hướng Police">
      <button type="button" aria-pressed={view === "dashboard"} onClick={() => setView("dashboard")}><AdminIcon name="chart" />Bảng điều khiển</button>
      <button type="button" aria-pressed={view === "history"} onClick={() => setView("history")}><AdminIcon name="clock" />Lịch sử vụ việc</button>
    </nav>
    <div className="police-page-heading"><div><p className="police-eyebrow">{view === "dashboard" ? "Bảng điều khiển cảnh sát" : "Hồ sơ công tác"}</p><h2>{view === "dashboard" ? "Điều hành vụ việc" : "Lịch sử vụ việc"}</h2><p>{view === "dashboard" ? "Theo dõi vụ việc mới, hồ sơ đang xử lý và khu vực ưu tiên." : "Tra cứu các vụ việc bạn là người cập nhật gần nhất."}</p></div><button className="police-button police-button-primary" type="button" onClick={() => setShowReport(true)}><AdminIcon name="plus" />Tạo báo cáo hiện trường</button></div>
    {view === "history" && <PoliceShiftPanel {...policeShift} />}
    {notice ? <div className="police-notice" role="status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={() => setNotice("")}><AdminIcon name="close" /></button></div> : null}
    {acceptanceError && <div className="police-error" role="alert">{acceptanceError}</div>}
    {error ? <div className="police-error" role="alert"><div><strong>Không thể cập nhật vụ việc</strong><p>{error}</p>{incidents.length ? <small>Đang hiển thị dữ liệu tải thành công gần nhất.</small> : null}</div><button className="police-button" disabled={isLoading} type="button" onClick={() => { setIsLoading(true); void loadIncidents(); }}><AdminIcon name="refresh" />{isLoading ? "Đang tải..." : "Thử lại"}</button></div> : null}
    {view === "dashboard" ? <>
      <div className="police-overview"><PoliceShiftPanel {...policeShift} /><section className="police-stats" aria-label="Thống kê vụ việc">{(["new", "processing", "completed"] as const).map((group) => <article className={`police-stat police-tone-${group}`} key={group}><AdminIcon name={group === "new" ? "bell" : group === "processing" ? "activity" : "shield"} /><strong>{(isLoading || error) && !incidents.length ? "–" : counts[group]}</strong><h3>{statusLabels[group]}</h3><p>{group === "new" ? "Cần phản hồi ban đầu" : group === "processing" ? "Đã tiếp nhận, chưa hoàn thành" : "Đã xử lý xong"}</p></article>)}</section></div>
      <div className="police-operations">
        <section className="police-panel police-cases" id="incidents" aria-labelledby="police-cases-heading" aria-busy={isLoading}>
          <div className="police-panel-heading"><div><p className="police-eyebrow">Vụ việc</p><h3 id="police-cases-heading">Vụ việc trong khu vực</h3><p>{hasPolicePosition ? "Ưu tiên vụ việc gần vị trí GPS hiện tại" : "Dữ liệu mới nhất từ bộ phận điều phối"}</p></div><label className="police-search"><AdminIcon name="search" /><input aria-label="Tìm vụ việc" placeholder="Tìm mã, nội dung, khu vực..." value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
          <div className="police-filters" aria-label="Lọc trạng thái">{filters.map((value) => <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}><AdminIcon name={value === "all" ? "filter" : value === "new" ? "bell" : value === "processing" ? "activity" : "check"} />{value === "all" ? "Tất cả" : statusLabels[value]}<span>{counts[value]}</span></button>)}</div>
          {isLoading && !incidents.length ? <p className="police-empty" role="status">Đang tải danh sách vụ việc...</p> : null}
          {!isLoading && !error && !visibleIncidents.length ? <div className="police-empty"><AdminIcon name="file" /><p>{incidents.length ? "Không có vụ việc phù hợp với bộ lọc." : "Chưa có vụ việc trong khu vực."}</p></div> : null}
          <p className={`police-location-note ${hasPolicePosition ? "is-ready" : ""}`} role="status"><AdminIcon name="mapPin" />{hasPolicePosition ? `Khoảng cách đường thẳng từ GPS bản đồ · Sai số khoảng ±${Math.round(policePosition!.accuracy)} m. Báo cáo thiếu tọa độ xếp cuối.` : "Chưa có GPS Police đủ mới và chính xác (tối đa 2 phút, sai số ≤ 500 m). Giữ thứ tự Backend; chưa tính khoảng cách."}</p>
          <div className="police-reports-scroll">{rankedIncidents.map(({ item: incident, distance }, index) => <PoliceCaseCard key={getIncidentId(incident)} incident={incident} accepting={!!accepting[getIncidentId(incident)]} completing={!!completing[getIncidentId(incident)]} declining={!!declining[getIncidentId(incident)]} onAccept={() => void acceptReport(incident)} onComplete={() => void completeReport(incident)} onDecline={() => void declineReport(incident).catch(() => undefined)} distance={distance} nearest={hasPolicePosition && index === 0 && distance !== null} selected={!!mapTarget && getIncidentId(mapTarget) === getIncidentId(incident)} onDetails={() => { setOpenPhotos(false); setDetail(incident); }} onPhotos={() => { setOpenPhotos(true); setDetail(incident); }} onMap={() => showOnMap(incident)} />)}</div>
        </section>
        <section className="police-map-area" ref={mapArea} aria-label="Bản đồ điều hành">{mapTarget ? <div className="police-map-selection" role="status"><AdminIcon name="mapPin" /><span>{getIncidentTitle(mapTarget)}</span><button type="button" aria-label="Bỏ chọn vị trí" onClick={() => setMapTarget(null)}><AdminIcon name="close" /></button></div> : null}<MapView className="police-operation-map" center={mapCenter} zoom={mapTarget ? 15 : 12} currentLocationLabel="Vị trí hiện tại của cảnh sát" defaultToCurrentLocation={!mapTarget} incidents={incidents} selectedIncident={mapTarget} role="police" onPolicePosition={receivePolicePosition} policeShiftStatus={policeShift.shift?.Status} showModeControls={false} title="Vị trí đơn vị và vụ việc TP.HCM" />{mapTarget ? <p className="police-map-note">{getIncidentCoordinates(mapTarget)?.slice().reverse().join(", ")} · Chọn điểm vụ việc trên bản đồ để xem thông tin và chỉ đường.</p> : null}</section>
      </div>
    </> : <>
      <section className="police-history-stats" aria-label="Thống kê lịch sử"><article><span className="police-icon-label"><AdminIcon name="file" />Cập nhật gần nhất bởi bạn</span><strong>{history.length}</strong></article><article><span className="police-icon-label"><AdminIcon name="check" />Hoàn thành</span><strong>{history.filter((item) => getStatusGroup(getIncidentStatus(item)) === "completed").length}</strong></article><article><span className="police-icon-label"><AdminIcon name="clock" />Chưa hoàn thành</span><strong>{history.filter((item) => getStatusGroup(getIncidentStatus(item)) !== "completed").length}</strong></article></section>
      <section className="police-panel police-history"><div className="police-panel-heading"><div><p className="police-eyebrow">Danh sách</p><h3>Vụ việc bạn cập nhật</h3></div><div className="police-filters" aria-label="Lọc lịch sử">{(["all", "week", "month"] as const).map((value) => <button type="button" key={value} aria-pressed={period === value} onClick={() => setPeriod(value)}><AdminIcon name={value === "all" ? "filter" : "clock"} />{value === "all" ? "Tất cả" : value === "week" ? "Tuần này" : "Tháng này"}</button>)}</div></div><div className="police-table-scroll"><table><thead><tr><th>Mã vụ việc</th><th>Loại / địa chỉ</th><th>Cập nhật lúc</th><th>Trạng thái</th><th><span className="police-sr-only">Thao tác</span></th></tr></thead><tbody>{visibleHistory.map((incident) => <tr key={getIncidentId(incident)}><td className="police-case-id">#{getIncidentId(incident).slice(0, 8).toUpperCase()}</td><td><strong>{getIncidentTitle(incident)}</strong><small>{getIncidentLocation(incident)}</small></td><td>{formatPoliceTime(incident.UpdatedAt || getIncidentCreatedAt(incident))}</td><td><span className={`police-badge police-tone-${getStatusGroup(getIncidentStatus(incident))}`}>{statusLabels[getStatusGroup(getIncidentStatus(incident))]}</span></td><td><button type="button" className="police-detail-link" onClick={() => { setOpenPhotos(false); setDetail(incident); }} aria-label={`Chi tiết ${getIncidentTitle(incident)}`}>Chi tiết <AdminIcon name="chevronRight" /></button></td></tr>)}</tbody></table></div>{!isLoading && !visibleHistory.length ? <p className="police-empty">Chưa có vụ việc bạn cập nhật trong khoảng thời gian này.</p> : null}<p className="police-history-note">Danh sách dựa trên người cập nhật gần nhất, chưa phải toàn bộ lịch sử tham gia xử lý.</p></section>
    </>}
    {detail ? <PoliceIncidentDialog key={getIncidentId(detail)} incident={currentDetail!} accepting={!!accepting[getIncidentId(detail)]} completing={!!completing[getIncidentId(detail)]} declining={!!declining[getIncidentId(detail)]} onAccept={() => void acceptReport(currentDetail!)} onComplete={() => void completeReport(currentDetail!)} onDecline={() => void declineReport(currentDetail!).catch(() => undefined)} initiallyOpenPhotos={openPhotos} onClose={() => setDetail(null)} onShowMap={showOnMap} /> : null}
    {showReport ? <PoliceReportDialog onClose={() => setShowReport(false)} onCreated={(incident) => { setIncidents((items) => [incident, ...items.filter((item) => getIncidentId(item) !== getIncidentId(incident))]); setNotice("Đã tạo báo cáo hiện trường thành công."); setShowReport(false); }} /> : null}
    {activeSosIncident ? (
      <EmergencyAlert
        key={getIncidentId(activeSosIncident)}
        incident={activeSosIncident}
        remaining={Math.max(0, alertQueue.length - 1)}
        title={isEmergencyIncident(activeSosIncident) ? "Người dân cần hỗ trợ - Khẩn cấp" : "Vụ việc mới ưu tiên tiếp nhận"}
        eyebrow={isEmergencyIncident(activeSosIncident)
          ? `SOS · Lắc điện thoại 3 lần${alertQueue.length > 1 ? ` · còn ${alertQueue.length - 1} cảnh báo khác` : ""}`
          : `Báo cáo Người dân · ${activeSosIncident.Category || "Sự cố mới"}${alertQueue.length > 1 ? ` · còn ${alertQueue.length - 1} vụ khác` : ""}`}
        acceptLabel="Nhận vụ"
        showDistanceFromMe
        distanceKm={activeSosDistanceKm}
        onView={() => {
          const id = getIncidentId(activeSosIncident);
          dismissSosAlert(id);
          setOpenPhotos(false);
          setDetail(activeSosIncident);
        }}
        onAccept={() => handleAcceptSosAlert(activeSosIncident)}
        onDecline={() => declineReport(activeSosIncident)}
        onClose={() => dismissSosAlert(getIncidentId(activeSosIncident))}
      />
    ) : null}
  </div></DashboardLayout>;
}

export default PoliceDashboard;
