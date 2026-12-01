import { useEffect, useState } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import MapView from "../../../components/map/MapView";
import { getSupportIncidents } from "../../../services/supportIncidentService";
import { loadSupportCases, saveSupportCases } from "../../../utils/supportCasesStorage";
import type { Incident } from "../../../types/incident";
import "./supportDuty.css";

// This map retains the live reports previously displayed on the duty page.
// Review cases remain a separate demo dataset; do not invent a link between them.
export default function ReviewReportMap() {
  const [incidents, setIncidents] = useState<Incident[]>(() => loadSupportCases([]));
  const [selected, setSelected] = useState<Incident | null>(null);
  const [state, setState] = useState("loading");
  useEffect(() => {
    let active = true;
    getSupportIncidents().then((items) => {
      if (!active) return;
      setIncidents(items);
      saveSupportCases(items);
      setState("ready");
    }).catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);
  return <section className="review-report-map" aria-label="Bản đồ báo cáo">
    <header><h3><AdminIcon name="map" /> Bản đồ báo cáo</h3><p>Vị trí từ dữ liệu báo cáo hiện có. Chọn marker để xem báo cáo. Danh sách kiểm duyệt bên dưới hiện là dữ liệu minh họa, chưa liên kết với bản đồ báo cáo.</p>
      {state === "loading" && <p role="status">Đang tải báo cáo trên bản đồ…</p>}
      {state === "error" && <p role="status">Không thể tải báo cáo mới; hiển thị dữ liệu đã lưu nếu có.</p>}
      {state === "ready" && !incidents.length && <p>Chưa có báo cáo trên bản đồ.</p>}
    </header>
    <MapView incidents={incidents} onIncidentSelect={setSelected} selectedIncident={selected} role="support" title="Bản đồ báo cáo" variant="full" />
  </section>;
}
