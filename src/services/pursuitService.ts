import { API_URL, apiFetch } from "./api";

// Backend tra ve PascalCase (PropertyNamingPolicy = null), giu nguyen ten truong.
export type DangerLevel = "thuong" | "nguy_hiem" | "dac_biet";

export interface WantedPerson {
  Id: string; FullName: string; Alias: string; BirthYear: number | null; Gender: string; Crime: string;
  DangerLevel: DangerLevel; Features: string; LastKnownArea: string; PhotoUrl: string | null;
  SourceNote: string; IsSample: boolean; IsActive: boolean; CreatedAt: string; UpdatedAt: string;
}

export interface Sighting {
  Id: string; CaseId: string | null; WantedPersonId: string | null; ReporterName: string;
  Latitude: number; Longitude: number; AccuracyMeters: number | null; HeadingDegrees: number | null;
  Direction: string; Note: string; PhotoUrl: string | null; Mode: "photo" | "follow" | "face";
  Status: "pending" | "confirmed" | "rejected"; ReviewedBy: string | null; ReviewedAt: string | null; CreatedAt: string;
}

export interface Dispatch {
  Id: string; CaseId: string; CaseTitle: string; PoliceUsername: string; PoliceName: string;
  TargetLatitude: number; TargetLongitude: number; Note: string;
  Status: "assigned" | "en_route" | "arrived" | "cancelled"; AssignedBy: string; CreatedAt: string; UpdatedAt: string;
}

export interface PursuitCase {
  Id: string; Title: string; Description: string; WantedPersonId: string | null; WantedPerson: WantedPerson | null;
  Status: "active" | "closed"; CreatedBy: string; LastLatitude: number | null; LastLongitude: number | null;
  LastHeading: number | null; LastSeenAt: string | null; CreatedAt: string; ClosedAt: string | null;
  Sightings: Sighting[]; Dispatches: Dispatch[];
}

export interface TrafficCamera {
  Id: string; Name: string; Latitude: number; Longitude: number; SnapshotUrl: string | null;
  PageUrl: string | null; RefreshSeconds: number; Source: string; IsActive: boolean;
}

export interface PoliceUnit {
  Username: string; DisplayName: string; Latitude: number; Longitude: number; District: string;
  Status: string; UpdatedAt: string;
}

export type WantedInput = Partial<Omit<WantedPerson, "Id" | "CreatedAt" | "UpdatedAt">> & { FullName: string };
export type CameraInput = Omit<TrafficCamera, "Id" | "IsActive"> & { IsActive?: boolean };

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export const getPursuits = (all = false) => apiFetch<PursuitCase[]>(`/api/pursuits${all ? "?all=true" : ""}`);
export const getSightings = (status?: string) =>
  apiFetch<Sighting[]>(`/api/pursuits/sightings${status ? `?status=${status}` : ""}`);
export const reviewSighting = (id: string, status: Sighting["Status"], caseId?: string | null) =>
  apiFetch<Sighting>(`/api/pursuits/sightings/${id}`, { method: "PATCH", ...json({ status, caseId: caseId ?? null }) });
export const createPursuit = (input: { Title?: string; Description?: string; WantedPersonId?: string | null }) =>
  apiFetch<PursuitCase>("/api/pursuits", { method: "POST", ...json(input) });
export const updatePursuit = (id: string, input: { Status?: "active" | "closed"; Title?: string; Description?: string }) =>
  apiFetch<PursuitCase>(`/api/pursuits/${id}`, { method: "PATCH", ...json(input) });
export const createDispatch = (caseId: string, input: {
  PoliceUsername: string; PoliceName: string; TargetLatitude?: number; TargetLongitude?: number; Note?: string;
}) => apiFetch<Dispatch>(`/api/pursuits/${caseId}/dispatches`, { method: "POST", ...json(input) });
export const updateDispatch = (id: string, status: Dispatch["Status"]) =>
  apiFetch<Dispatch>(`/api/pursuits/dispatches/${id}`, { method: "PATCH", ...json({ status }) });

export const getPoliceUnits = () => apiFetch<PoliceUnit[]>("/api/police/locations");
export const getWantedPublic = (q?: string) => apiFetch<WantedPerson[]>(`/api/wanted${q ? `?q=${encodeURIComponent(q)}` : ""}`);
export const getWantedAdmin = () => apiFetch<WantedPerson[]>("/api/admin/wanted");
export const saveWanted = (input: WantedInput, id?: string) =>
  apiFetch<WantedPerson>(id ? `/api/admin/wanted/${id}` : "/api/admin/wanted", { method: id ? "PUT" : "POST", ...json(input) });
export const deleteWanted = (id: string) => apiFetch<void>(`/api/admin/wanted/${id}`, { method: "DELETE" });

// ---- Nhan dien khuon mat truy na (Face++) ----
export interface FaceCandidate {
  WantedPersonId: string; FullName: string; Crime: string; DangerLevel: DangerLevel; PhotoUrl: string;
  Confidence: number; Threshold: number; IsMatch: boolean;
}
export interface FaceMatchResult {
  status: "match" | "no_match" | "no_face" | "no_wanted_photos" | "not_configured" | "face_api_error";
  message: string; faceCount?: number; faceSize?: string; best?: FaceCandidate | null;
  candidates?: FaceCandidate[]; skipped?: string[]; sightingId?: string | null; capturePhotoUrl?: string;
}

export const uploadWantedPhoto = (id: string, file: File) => {
  const body = new FormData();
  body.append("photo", file);
  return apiFetch<{ wanted: WantedPerson; faceCount: number | null; faceWarning: string | null }>(
    `/api/admin/wanted/${id}/photo`, { method: "POST", body });
};

export const faceMatch = (file: Blob, location?: { latitude: number; longitude: number } | null) => {
  const body = new FormData();
  body.append("photo", file, "anh.jpg");
  if (location) {
    body.append("latitude", String(location.latitude));
    body.append("longitude", String(location.longitude));
  }
  return apiFetch<FaceMatchResult>("/api/wanted/face-match", { method: "POST", body });
};

export const getCameras = () => apiFetch<TrafficCamera[]>("/api/traffic-cameras");
export const saveCamera = (input: CameraInput, id?: string) =>
  apiFetch<TrafficCamera>(id ? `/api/admin/traffic-cameras/${id}` : "/api/admin/traffic-cameras", { method: id ? "PUT" : "POST", ...json(input) });
export const deleteCamera = (id: string) => apiFetch<void>(`/api/admin/traffic-cameras/${id}`, { method: "DELETE" });

export const photoUrl = (url: string | null) => (url && url.startsWith("/") ? `${API_URL}${url}` : url);

// ---- Hinh hoc ban do ----
export function distanceMeters(a: [number, number], b: [number, number]) {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function projectPoint(from: [number, number], headingDeg: number, meters: number): [number, number] {
  const rad = Math.PI / 180;
  const d = meters / 6371000;
  const brng = headingDeg * rad;
  const lat1 = from[0] * rad;
  const lng1 = from[1] * rad;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng));
  const lng2 = lng1 + Math.atan2(Math.sin(brng) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [lat2 / rad, lng2 / rad];
}

export function compassLabel(deg: number | null | undefined) {
  if (deg == null) return "";
  const names = ["Bắc", "Đông Bắc", "Đông", "Đông Nam", "Nam", "Tây Nam", "Tây", "Tây Bắc"];
  return names[Math.round(deg / 45) % 8];
}

export const MAPBOX_TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN || import.meta.env.VITE_MAPBOX_ACCESS_TOKEN) as string | undefined;

// Tuyen duong xe chay: Mapbox Directions (cung token voi ban do), loi thi uoc tinh duong thang.
export async function fetchRoute(from: [number, number], to: [number, number]) {
  try {
    if (!MAPBOX_TOKEN) throw new Error("no token");
    const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${from[1]},${from[0]};${to[1]},${to[0]}?geometries=geojson&overview=full&access_token=${MAPBOX_TOKEN}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json() as { routes?: { duration: number; distance: number; geometry: { coordinates: [number, number][] } }[] };
    const route = data.routes?.[0];
    if (!route) throw new Error("no route");
    return { points: route.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]), seconds: route.duration, meters: route.distance, approximate: false };
  } catch {
    const meters = distanceMeters(from, to) * 1.3;
    return { points: [from, to], seconds: meters / 8.3, meters, approximate: true };
  }
}

export const dangerLabels: Record<DangerLevel, string> = { thuong: "Thường", nguy_hiem: "Nguy hiểm", dac_biet: "Đặc biệt nguy hiểm" };
export const dispatchLabels: Record<Dispatch["Status"], string> = {
  assigned: "Đã giao lệnh", en_route: "Đang tới", arrived: "Đã tới điểm chặn", cancelled: "Đã hủy",
};
