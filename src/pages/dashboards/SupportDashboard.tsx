import { watchSupportReports } from "../../services/supportRealtime";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import DashboardStatCards, { type DashboardStatCardItem } from "../../components/common/DashboardStatCards";
import DashboardLayout from "../../components/layout/DashboardLayout";
import DutyWorkspace from "./support/DutyWorkspace";
import EmergencyAlert from "./support/EmergencyAlert";
import SupportDispatchModal from "./support/SupportDispatchModal";
import { needsEmergencyPopup, sortByPriority } from "./support/emergency";
import { primeEmergencySound } from "./support/emergencySound";
import AdminIcon from "../../components/admin/AdminIcons";
import SupportNewsManager from "../news/SupportNewsManager";
import SupportOfficerTracking from "./support/SupportOfficerTracking";
import { SUPPORT_TAB_PATHS, type SupportTab } from "../../utils/constants";
import { addIotCallAttempt, deleteSupportIncident, getSupportIncidents, updateSupportIncidentStatus } from "../../services/supportIncidentService";
import type { Incident, IotCallOutcome } from "../../types/incident";
import { saveSupportCases } from "../../utils/supportCasesStorage";
import {
  getIncidentId,
  getIncidentStatus,
} from "../../types/incident";

const statusActions = ["Nhận xử lý", "Đang xử lý", "Hoàn thành"];
const statusActionIcons = ["review", "activity", "check"] as const;

const completedStatuses = ["completed", "done", "resolved", "Hoàn thành", "Đã hoàn thành", "Da xu ly", "Đã xử lý"];

function isCompletedStatus(status: string) {
  return completedStatuses.some((completedStatus) => completedStatus.toLowerCase() === status.toLowerCase());
}

function getStoredStatus(action: string) {
  if (action === statusActions[2]) {
    return "done";
  }

  if (action === statusActions[1]) {
    return "processing";
  }

  return "Đã tiếp nhận";
}

function getActionLabel(action: string) {
  return action === statusActions[2] ? "Hoàn thành" : action;
}

function SupportDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState("");
  const [statusByIncident, setStatusByIncident] = useState<Record<string, string>>({});
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [dismissedSosIds, setDismissedSosIds] = useState<string[]>([]);
  const [dispatchIncidentId, setDispatchIncidentId] = useState<string | null>(null);
  const [dispatchRefreshToken, setDispatchRefreshToken] = useState(0);

  useEffect(() => {
    primeEmergencySound();
  }, []);

  useEffect(() => {
    if (location.pathname.startsWith("/support/officers")) {
      return;
    }

    if (location.pathname.startsWith("/support/news")) return;
    let isMounted = true;
    let loading = false;
    let again = false;
    async function refresh() {
      if (loading) { again = true; return; }
      loading = true;
      do {
        again = false;
        try {
          const items = sortByPriority(await getSupportIncidents());
          if (!isMounted) return;
          setIncidents(items);
          setStatusByIncident({});
          saveSupportCases(items);
          setLoadState("ready");
          setSelectedIncidentId((current) => items.some((item) => getIncidentId(item) === current) ? current : items[0] ? getIncidentId(items[0]) : "");
        } catch { if (isMounted) setLoadState("error"); }
      } while (again && isMounted);
      loading = false;
    }
    void refresh();
    const stop = watchSupportReports(
      () => void refresh(),
      (eventName) => {
        if (eventName === "SupportDispatchUpdated") {
          setDispatchRefreshToken((value) => value + 1);
        }
      },
    );
    return () => { isMounted = false; stop(); };
  }, [location.pathname]);

  const selectedIncident = useMemo(
    () => incidents.find((incident) => getIncidentId(incident) === selectedIncidentId) || incidents[0] || null,
    [incidents, selectedIncidentId],
  );

  const pendingSosAlerts = useMemo(
    () => incidents.filter((item) => needsEmergencyPopup(item) && !dismissedSosIds.includes(getIncidentId(item))),
    [incidents, dismissedSosIds],
  );
  const activeSosAlert = pendingSosAlerts[0] || null;

  const supportStats = useMemo<DashboardStatCardItem[]>(() => {
    const activeCount = incidents.filter((incident) => {
      const incidentId = getIncidentId(incident);
      const status = statusByIncident[incidentId] || getIncidentStatus(incident);
      return !isCompletedStatus(status);
    }).length;
    const completedCount = incidents.filter((incident) => {
      const incidentId = getIncidentId(incident);
      const status = statusByIncident[incidentId] || getIncidentStatus(incident);
      return isCompletedStatus(status);
    }).length;

    return [
      { icon: "file", label: "Tổng báo cáo", note: "Đang có trong hàng đợi", tone: "blue", value: incidents.length },
      { icon: "activity", label: "Đang xử lý", note: "Cần theo dõi hiện trường", tone: "orange", value: activeCount },
      { icon: "shield", label: "Hoàn thành", note: "Có thể lưu hồ sơ", tone: "green", value: completedCount },
    ];
  }, [incidents, statusByIncident]);

  function handleSelectIncident(incident: Incident) {
    setSelectedIncidentId(getIncidentId(incident));
  }

  function removeIncidentFromSupport(id: string) {
    setIncidents((current) => {
      const next = current.filter((incident) => getIncidentId(incident) !== id);
      saveSupportCases(next);
      setSelectedIncidentId((currentSelectedId) =>
        currentSelectedId === id ? (next[0] ? getIncidentId(next[0]) : "") : currentSelectedId,
      );
      return next;
    });

    setStatusByIncident((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function dismissSosAlert(id: string) {
    setDismissedSosIds((current) => (current.includes(id) ? current : [...current, id]));
  }

  async function handleOpenSosForDispatch(incident: Incident) {
    const id = getIncidentId(incident);
    dismissSosAlert(id);
    setSelectedIncidentId(id);
  }

  function handleStatusAction(action: string) {
    if (!selectedIncident) {
      return;
    }

    const incidentId = getIncidentId(selectedIncident);
    const nextStatus = getStoredStatus(action);
    updateSupportIncidentStatus(incidentId, nextStatus)
      .then(async () => {
        const items = await getSupportIncidents();
        setIncidents(items);
        setStatusByIncident({});
        saveSupportCases(items);
      })
      .catch((error) => window.alert(error instanceof Error ? error.message : "Không thể cập nhật trạng thái."));
  }

  async function handleIotCallAttempt(id: string, outcome: IotCallOutcome, note: string) {
    const result = await addIotCallAttempt(id, outcome, note);
    const items = await getSupportIncidents();
    setIncidents(items);
    saveSupportCases(items);
    if (result.forwardedToPolice) {
      window.alert(outcome === "danger"
        ? "Đã chuyển cảnh báo cho Cảnh sát."
        : `Gọi ${result.missedCalls} lần không được. Đã tự động chuyển cho Cảnh sát.`);
    }
  }

  async function handleDeleteCase(id: string) {
    const confirmed = window.confirm("Bạn có chắc muốn xóa vụ án này không?");

    if (!confirmed) {
      return;
    }

    try {
      await deleteSupportIncident(id);
      removeIncidentFromSupport(id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không thể xóa vụ án.";
      window.alert(message);
    }
  }

  function handleSupportTabChange(tab: SupportTab) {
    navigate(SUPPORT_TAB_PATHS[tab]);
  }

  const isTrackingRoute = location.pathname.startsWith("/support/officers");
  const isNewsRoute = location.pathname.startsWith("/support/news");

  return (
    <DashboardLayout
      activeSupportTab={isNewsRoute ? "news" : isTrackingRoute ? "tracking" : "duty"}
      onSupportTabChange={handleSupportTabChange}
      role="support"
    >
      {isTrackingRoute ? (
        <SupportOfficerTracking />
      ) : isNewsRoute ? (
        <SupportNewsManager />
      ) : (
      <>
      <section className="page-title support-title">
        <p className="eyebrow support-icon-label"><AdminIcon name="support" /> Hỗ trợ hiện trường</p>
        <h2>Tiếp nhận và xử lý báo cáo</h2>
        <span>Ảnh hiện trường và thông tin Người dân trong cùng một không gian làm việc.</span>
      </section>

      <DashboardStatCards ariaLabel="Thống kê nhanh hỗ trợ" stats={supportStats} />

      <DutyWorkspace incidents={incidents} selectedIncident={selectedIncident} statusByIncident={statusByIncident}
        loadState={loadState} onSelect={handleSelectIncident} onDelete={handleDeleteCase} onIotCallAttempt={handleIotCallAttempt}
        onOpenDispatch={(incident) => setDispatchIncidentId(getIncidentId(incident))}
        actions={statusActions.map((action, index) => ({ label: index === 0 ? "Tiếp nhận xử lý" : getActionLabel(action), icon: statusActionIcons[index],
          active: selectedIncident ? statusByIncident[getIncidentId(selectedIncident)] === getStoredStatus(action) : false,
          onClick: () => handleStatusAction(action) }))} />
      {dispatchIncidentId && (
        <SupportDispatchModal
          key={dispatchIncidentId}
          incidentId={dispatchIncidentId}
          refreshToken={dispatchRefreshToken}
          onClose={() => setDispatchIncidentId(null)}
          onMutated={() => {
            void getSupportIncidents().then((items) => {
              const sorted = sortByPriority(items);
              setIncidents(sorted);
              saveSupportCases(sorted);
            }).catch(() => undefined);
          }}
        />
      )}
      {activeSosAlert && (
        <EmergencyAlert
          key={getIncidentId(activeSosAlert)}
          incident={activeSosAlert}
          remaining={Math.max(0, pendingSosAlerts.length - 1)}
          acceptLabel="Xem chi tiết & điều phối"
          onAccept={() => handleOpenSosForDispatch(activeSosAlert)}
          onClose={() => dismissSosAlert(getIncidentId(activeSosAlert))}
        />
      )}
      </>
      )}
    </DashboardLayout>
  );
}

export default SupportDashboard;
