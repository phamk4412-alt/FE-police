import type { Incident } from "../../../types/incident";
import { getPoliceAcceptance, getIncidentCategory, getIncidentCoordinates, getIncidentCreatedAt, getIncidentDetail, getIncidentId, getIncidentImageUrls, getIncidentLocation, getIncidentReporterName, getIncidentStatus, getIncidentTitle } from "../../../types/incident";
import AdminIcon from "../../../components/admin/AdminIcons";
import { formatPoliceTime, getStatusGroup, statusLabels } from "./policeUtils";
import { formatPoliceDistance, validPoliceCoordinates } from "./policeDistance";
export default function PoliceCaseCard({ incident, distance, nearest, selected, accepting, onAccept, onDetails, onPhotos, onMap }: { accepting: boolean; onAccept: () => void; incident: Incident; distance: number | null; nearest: boolean; selected: boolean; onDetails: () => void; onPhotos: () => void; onMap: () => void }) {
  const acceptance = getPoliceAcceptance(incident);
  const group = getStatusGroup(getIncidentStatus(incident));
  const coordinates = getIncidentCoordinates(incident);
  const images = getIncidentImageUrls(incident);
  return <article className={`police-report-card ${nearest ? "is-nearest" : ""} ${selected ? "is-selected" : ""}`}>
    <header><span className={`police-case-icon police-tone-${group}`}><AdminIcon name={group === "new" ? "bell" : group === "completed" ? "check" : "activity"} /></span><div><span className="police-case-id">#{getIncidentId(incident)}</span><h4>{getIncidentCategory(incident)}</h4></div><span className={`police-badge police-tone-${group}`}>{statusLabels[group]}</span></header>
    <div className="police-report-distance"><AdminIcon name="mapPin" /><strong>{formatPoliceDistance(distance)}</strong>{nearest && <span>Gần nhất</span>}</div>
    <p className="police-report-description">{getIncidentDetail(incident) || "Chưa có mô tả hiện trường."}</p>
    <dl className="police-report-facts"><div><dt><AdminIcon name="user" />Người gửi</dt><dd>{getIncidentReporterName(incident)}</dd></div><div><dt><AdminIcon name="mapPin" />Địa chỉ</dt><dd>{incident.Address || incident.address || getIncidentLocation(incident) || "Chưa có địa chỉ"}</dd></div><div><dt><AdminIcon name="map" />GPS</dt><dd>{validPoliceCoordinates(coordinates) ? `${coordinates[1].toFixed(6)}, ${coordinates[0].toFixed(6)}` : "Chưa có tọa độ hợp lệ"}</dd></div><div><dt><AdminIcon name="clock" />Tiếp nhận</dt><dd>{formatPoliceTime(getIncidentCreatedAt(incident))}</dd></div></dl>
    <p className="police-acceptance-line"><AdminIcon name="police" />{acceptance ? `Police phụ trách: ${acceptance.Name} · ${formatPoliceTime(acceptance.AcceptedAt || "")}` : "Chưa có Police tiếp nhận"}</p>
    <footer><button className="police-button police-button-primary" type="button" disabled={accepting || !!acceptance} onClick={onAccept}><AdminIcon name="check" />{acceptance ? "Đã nhận báo cáo" : accepting ? "Đang nhận…" : "Nhận báo cáo"}</button>{images.length > 0 && <button className="police-button" type="button" onClick={onPhotos}><AdminIcon name="image" />Xem ảnh ({images.length})</button>}<button className="police-button" type="button" disabled={!validPoliceCoordinates(coordinates)} onClick={onMap} aria-label={`Vị trí ${getIncidentTitle(incident)}`}><AdminIcon name="mapPin" />Vị trí</button><button className="police-detail-link" type="button" onClick={onDetails} aria-label={`Chi tiết ${getIncidentTitle(incident)}`}>Chi tiết<AdminIcon name="chevronRight" /></button></footer>
  </article>;
}
