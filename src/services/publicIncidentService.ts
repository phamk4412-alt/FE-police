import { apiFetch } from "./api";
import type { Incident } from "../types/incident";

// Deliberately separate from the authenticated owner's report history and staff records.
interface PublicIncident { Id: string; Category: string; District: string; Description: string; Latitude: number; Longitude: number; CompletedAt: string | null; PublishedAt: string | null; }
export async function getPublicMapIncidents(): Promise<Incident[]> {
  const items = await apiFetch<PublicIncident[]>("/api/public/incidents", { cache: "no-store" });
  if (!Array.isArray(items)) throw new Error("Dữ liệu công khai không hợp lệ.");
  return items.map((item) => ({ Id: item.Id, Title: item.Category, Category: item.Category, District: item.District,
    Detail: item.Description, Latitude: item.Latitude, Longitude: item.Longitude, Status: "Đã hoàn thành",
    publicCompletedAt: item.CompletedAt, publicPublishedAt: item.PublishedAt }));
}
