import { apiFetch } from "./api";
import type { Incident, IotCallOutcome } from "../types/incident";

interface UpdateIncidentStatusResult {
  Incident?: Incident;
  incident?: Incident;
}

export async function getSupportIncidents() {
  const items = await apiFetch<Incident[]>("/api/support/incidents");
  if (!Array.isArray(items)) throw new Error("Danh sách báo cáo từ Backend không hợp lệ.");
  return items;
}

export function deleteSupportIncident(id: string) {
  return apiFetch<void>(`/api/support/incidents/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function updateSupportIncidentStatus(id: string, status: string): Promise<Incident> {
  const result = await apiFetch<Incident | UpdateIncidentStatusResult>(`/api/incidents/${encodeURIComponent(id)}/status`, {
    body: JSON.stringify({ status }),
    method: "PATCH",
  });

  const wrappedResult = result as UpdateIncidentStatusResult;
  return wrappedResult.Incident || wrappedResult.incident || (result as Incident);
}

export interface IotCallAttemptResult { forwardedToPolice: boolean; missedCalls: number; incident: Incident | null; }

/** Ghi kết quả một lần gọi xác nhận cảnh báo camera IoT. */
export function addIotCallAttempt(id: string, outcome: IotCallOutcome, note = "") {
  return apiFetch<IotCallAttemptResult>(`/api/support/incidents/${encodeURIComponent(id)}/call-attempts`, {
    body: JSON.stringify({ outcome, note }),
    method: "POST",
  });
}

export type SupportVerificationStatus = "unverified" | "verified_real" | "fake_spam";
export type SupportDispatchOrderType = "primary" | "reinforcement";
export type SupportDispatchOrderStatus = "dispatched" | "cancelled";

export interface SupportVerificationState {
  status: SupportVerificationStatus;
  note: string;
  verifiedByName: string | null;
  verifiedByUsername: string | null;
  verifiedAt: string | null;
}

export interface SupportDispatchOrder {
  id: string;
  incidentId: string;
  policeAccountId: string;
  policeUsername: string;
  policeDisplayName: string;
  orderType: SupportDispatchOrderType;
  note: string;
  status: SupportDispatchOrderStatus;
  createdByName: string;
  createdAt: string;
  cancelledByName?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
}

export interface DispatchIncidentSummary {
  id: string;
  title: string;
  category: string;
  status: string;
  latitude: number;
  longitude: number;
  district: string;
  address: string | null;
  acceptedPoliceId: string | null;
  acceptedPoliceName: string | null;
  acceptedPoliceUsername: string | null;
  policeAcceptedAt: string | null;
}

export interface DispatchAvailableOfficer {
  policeAccountId: string;
  policeUsername: string;
  policeDisplayName: string;
  shiftStatus: string;
  activeShiftLabel: string;
  hasLiveGps: boolean;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  isAcceptedOfficer: boolean;
  hasActiveOrder: boolean;
}

export interface SupportDispatchContext {
  incident: DispatchIncidentSummary;
  verification: SupportVerificationState;
  orders: SupportDispatchOrder[];
  availableOfficers: DispatchAvailableOfficer[];
  suggestedOrderType: SupportDispatchOrderType;
  serverNow: string;
}

export interface DispatchOrderMutationResponse {
  order: SupportDispatchOrder;
  orders: SupportDispatchOrder[];
  activeDispatchCount: number;
  message: string;
}

export interface UpdateVerificationResponse {
  verification: SupportVerificationState;
  orders: SupportDispatchOrder[];
  cancelledOrders: SupportDispatchOrder[];
  activeDispatchCount: number;
  message: string;
}

export function getSupportDispatchContext(id: string) {
  return apiFetch<SupportDispatchContext>(`/api/support/incidents/${encodeURIComponent(id)}/dispatch-context`, {
    cache: "no-store",
  });
}

export function createSupportDispatchOrder(
  id: string,
  payload: { policeAccountId: string; orderType?: SupportDispatchOrderType; note?: string },
) {
  return apiFetch<DispatchOrderMutationResponse>(`/api/support/incidents/${encodeURIComponent(id)}/dispatch-orders`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function cancelSupportDispatchOrder(id: string, orderId: string, reason?: string) {
  return apiFetch<DispatchOrderMutationResponse>(
    `/api/support/incidents/${encodeURIComponent(id)}/dispatch-orders/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({ reason: reason || "" }),
    },
  );
}

export function updateSupportVerification(
  id: string,
  payload: { status: SupportVerificationStatus; note?: string; cancelActiveOrders?: boolean },
) {
  return apiFetch<UpdateVerificationResponse>(`/api/support/incidents/${encodeURIComponent(id)}/verification`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
