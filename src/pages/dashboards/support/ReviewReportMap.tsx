import AdminIcon from "../../../components/admin/AdminIcons";
import MapView from "../../../components/map/MapView";
import type { Incident } from "../../../types/incident";
import "./supportDuty.css";
export default function ReviewReportMap({ incidents, selected, onSelect }: { incidents: Incident[]; selected: Incident | null; onSelect: (incident: Incident) => void }) {
  return <section className="review-report-map" aria-label="Bản đồ báo cáo đã hoàn thành">
    <header><h3><AdminIcon name="map" /> Bản đồ vụ việc đã hoàn thành</h3><p>Chọn marker hoặc hồ sơ để kiểm tra trước khi công khai. Chỉ vụ việc được Hỗ trợ chấp nhận mới xuất hiện trên bản đồ Người dân.</p></header>
    <MapView incidents={incidents} onIncidentSelect={onSelect} selectedIncident={selected} role="support" title="Vị trí vụ việc chờ kiểm duyệt" variant="full" />
  </section>;
}
