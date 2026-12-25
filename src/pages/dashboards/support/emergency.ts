import { getIncidentCreatedAt, getIncidentStatus, type Incident } from "../../../types/incident";

// Backend đánh dấu SOS lắc điện thoại bằng cột Source sẵn có (không đổi schema DB).
export const SOS_SHAKE_SOURCE = "sos_shake";
const POPUP_WINDOW_MS = 30 * 60 * 1000;
const closedStatus = /^(completed|done|resolved|processing|in_progress|hoàn thành|đã hoàn thành|da xu ly|đã xử lý|đã tiếp nhận|da tiep nhan)$/i;

export function isEmergencyIncident(incident: Incident) {
  return (incident.source || incident.Source || "").toLowerCase() === SOS_SHAKE_SOURCE;
}

/** SOS còn chờ Hỗ trợ phản hồi: chưa tiếp nhận và mới gửi trong 30 phút gần nhất. */
export function needsEmergencyPopup(incident: Incident, now = Date.now()) {
  if (!isEmergencyIncident(incident) || closedStatus.test(getIncidentStatus(incident))) return false;
  const created = Date.parse(getIncidentCreatedAt(incident));
  return !Number.isFinite(created) || now - created <= POPUP_WINDOW_MS;
}

/** Khẩn cấp luôn đứng đầu; giữ nguyên thứ tự gốc (mới nhất trước) trong từng nhóm. */
export function sortByPriority<T extends Incident>(items: T[]) {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => Number(isEmergencyIncident(b.item)) - Number(isEmergencyIncident(a.item)) || a.index - b.index)
    .map(({ item }) => item);
}
