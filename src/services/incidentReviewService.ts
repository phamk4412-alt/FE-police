import { apiFetch } from "./api";
import type { Incident } from "../types/incident";
export type ReviewStatus = "pending" | "published" | "rejected";
export interface ReviewHistory { Id: string; Decision: ReviewStatus; ReviewerName: string; ReviewerId: string; ReviewedAt: string; PublicDescription: string | null; Reason: string | null; }
export interface ReviewIncident { Incident: Incident; ReviewStatus: ReviewStatus; Version: string; CompletedAt: string | null; PublicDescription: string | null; ReviewerId: string | null; ReviewerName: string | null; ReviewedAt: string | null; Reason: string | null; History: ReviewHistory[]; }
export interface ReviewDecision { Decision: "published" | "rejected"; PublicDescription?: string; Reason?: string; PrivacyConfirmed: boolean; }
export async function getReviewIncidents() {
  const result = await apiFetch<ReviewIncident[]>("/api/support/reviews", { cache: "no-store" });
  if (!Array.isArray(result)) throw new Error("Danh sách kiểm duyệt không hợp lệ.");
  return result;
}
export function decideReview(id: string, version: string, decision: ReviewDecision) {
  return apiFetch<ReviewIncident>(`/api/support/reviews/${encodeURIComponent(id)}/decision`, { method: "POST", body: JSON.stringify({ ...decision, Version: version }) });
}
export const reviewStatuses = {
  pending: { label: "Chờ duyệt", icon: "clock", caption: "Đã hoàn thành, cần kiểm tra" },
  published: { label: "Đã công khai", icon: "check", caption: "Được phép hiển thị trên bản đồ Người dân" },
  rejected: { label: "Không duyệt", icon: "close", caption: "Không hiển thị trên bản đồ Người dân" },
} as const;
export const formatReviewTime = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value)) : "Chưa ghi nhận";
