export interface IncidentPhoto { Url?: string; CapturedAt?: string | null; TimeSource?: string | null; Latitude?: number | null; Longitude?: number | null; LocationSource?: string | null; url?: string; capturedAt?: string | null; timeSource?: string | null; latitude?: number | null; longitude?: number | null; locationSource?: string | null; }

export interface PoliceAcceptance { PoliceId: string; Name: string; Username: string; AcceptedAt: string | null; Status: string; }
export function getPoliceAcceptance(incident: Incident) { return incident.PoliceAcceptance || incident.policeAcceptance || null; }

export type IotCallOutcome = "no_answer" | "safe" | "danger";
export interface IotCallAttempt { id: string; outcome: IotCallOutcome; note: string; supportName: string; createdAt: string; }
/** Cảnh báo từ camera IoT: Hỗ trợ gọi người liên hệ để xác nhận trước khi chuyển Cảnh sát. */
export interface IotAlert {
  deviceId: string; deviceName: string; contactName: string; contactPhone: string;
  aiSummary: string; aiAvailable: boolean; maxAttempts: number; callAttempts: IotCallAttempt[];
}
export interface SosIotCamera {
  deviceId: string;
  deviceName: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  isActive: boolean;
  lastSeenAt?: string | null;
  latestImageUrl?: string | null;
}
export function getIotAlert(incident: Incident) { return incident.iot || null; }
export function getSosIotCamera(incident: Incident) { return incident.sosCamera || incident.SosCamera || null; }

export interface Incident {
  publicCompletedAt?: string | null;
  publicPublishedAt?: string | null;
  iot?: IotAlert | null;
  sosCamera?: SosIotCamera | null;
  SosCamera?: SosIotCamera | null;
  dispatchPhase?: string | null;
  isPriorityForMe?: boolean | null;
  priorityExpiresAt?: string | null;
  dispatchWindowExpiresAt?: string | null;
  serverNow?: string | null;
  declinedByMe?: boolean | null;
  activeDispatchCount?: number;
  verificationStatus?: string | null;
  source?: string;
  PoliceAcceptance?: PoliceAcceptance | null;
  policeAcceptance?: PoliceAcceptance | null;
  Address?: string | null;
  Photos?: IncidentPhoto[];
  address?: string | null;
  photos?: IncidentPhoto[];
  updatedAt?: string;
  Id?: string;
  Title?: string;
  Detail?: string;
  Category?: string;
  Latitude?: number;
  Longitude?: number;
  District?: string;
  TimeLabel?: string;
  Status?: string;
  Source?: string;
  ReporterName?: string;
  ReporterPhone?: string;
  Phone?: string;
  LastUpdatedBy?: string;
  CreatedAt?: string;
  UpdatedAt?: string;
  ImageUrls?: string[];
  id?: string;
  title?: string;
  detail?: string;
  category?: string;
  latitude?: number;
  longitude?: number;
  location?: string;
  status?: string;
  createdAt?: string;
  phone?: string;
  reporterName?: string;
  reporterPhone?: string;
  imageUrls?: string[];
}

export function getIncidentId(incident: Incident) {
  return incident.Id || incident.id || `${getIncidentTitle(incident)}-${getIncidentCreatedAt(incident)}`;
}

export function getIncidentTitle(incident: Incident) {
  return incident.Title || incident.title || "Vụ việc";
}

export function getIncidentDetail(incident: Incident) {
  return incident.Detail || incident.detail || "";
}

export function getIncidentCategory(incident: Incident) {
  return incident.Category || incident.category || getIncidentTitle(incident);
}

export function getIncidentStatus(incident: Incident) {
  return incident.Status || incident.status || "Mới tiếp nhận";
}

export function getIncidentLocation(incident: Incident) {
  return incident.District || incident.location || "";
}

export function getIncidentCreatedAt(incident: Incident) {
  return incident.CreatedAt || incident.createdAt || "";
}

export function getIncidentCoordinates(incident: Incident): [number, number] | null {
  const longitude = incident.Longitude ?? incident.longitude;
  const latitude = incident.Latitude ?? incident.latitude;

  if (typeof longitude !== "number" || typeof latitude !== "number") {
    return null;
  }

  return [longitude, latitude];
}

export function getIncidentReporterName(incident: Incident) {
  return incident.ReporterName || incident.reporterName || "Người báo cáo";
}

export function getIncidentPhone(incident: Incident) {
  return incident.ReporterPhone || incident.Phone || incident.reporterPhone || incident.phone || "";
}

export function getIncidentImageUrls(incident: Incident) {
  return incident.ImageUrls || incident.imageUrls || [];
}

const AI_TECH_ERROR = /ngrok|LM Studio|Bé Còi đang nghỉ|chưa kết nối được/i;
/** Bỏ các câu lỗi kỹ thuật (ngrok, LM Studio...) khỏi kết quả AI của camera IoT trước khi hiện lên giao diện. */
export function cleanIotAiText(text: string | null | undefined, fallback = "AI chưa phân tích được ảnh này, hãy xem ảnh rồi gọi xác nhận.") {
  const value = (text || "").trim();
  if (!value || !AI_TECH_ERROR.test(value)) return value;
  const prefix = /^(Đã báo Hỗ trợ|An toàn|Lần 1[^:]*):\s*/i.exec(value)?.[0] || "";
  return prefix + fallback;
}
