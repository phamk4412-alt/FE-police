import { apiFetch } from "./api";

export interface IotDevice {
  id: string; name: string; latitude: number; longitude: number; address: string;
  contactName: string; contactPhone: string; isActive: boolean;
  lastSeenAt: string | null; lastResult: string | null; createdAt: string; deviceKey?: string | null;
}

export interface IotDeviceInput {
  name: string; latitude: number; longitude: number; address: string;
  contactName: string; contactPhone: string; isActive?: boolean;
}

type RawDevice = Record<string, unknown>;
const pick = (raw: RawDevice, key: string) => raw[key] ?? raw[key[0].toUpperCase() + key.slice(1)];

// Backend trả về PascalCase; đổi về camelCase cho dễ dùng.
function toDevice(raw: RawDevice): IotDevice {
  return {
    id: String(pick(raw, "id") ?? ""),
    name: String(pick(raw, "name") ?? ""),
    latitude: Number(pick(raw, "latitude") ?? 0),
    longitude: Number(pick(raw, "longitude") ?? 0),
    address: String(pick(raw, "address") ?? ""),
    contactName: String(pick(raw, "contactName") ?? ""),
    contactPhone: String(pick(raw, "contactPhone") ?? ""),
    isActive: Boolean(pick(raw, "isActive")),
    lastSeenAt: (pick(raw, "lastSeenAt") as string | null) ?? null,
    lastResult: (pick(raw, "lastResult") as string | null) ?? null,
    createdAt: String(pick(raw, "createdAt") ?? ""),
    deviceKey: (pick(raw, "deviceKey") as string | null) ?? null,
  };
}

export async function getIotDevices() {
  const items = await apiFetch<RawDevice[]>("/api/admin/iot-devices");
  return Array.isArray(items) ? items.map(toDevice) : [];
}

export async function createIotDevice(input: IotDeviceInput) {
  return toDevice(await apiFetch<RawDevice>("/api/admin/iot-devices", { body: JSON.stringify(input), method: "POST" }));
}

export async function updateIotDevice(id: string, input: IotDeviceInput) {
  return toDevice(await apiFetch<RawDevice>(`/api/admin/iot-devices/${encodeURIComponent(id)}`, { body: JSON.stringify(input), method: "PUT" }));
}

export async function rotateIotDeviceKey(id: string) {
  return toDevice(await apiFetch<RawDevice>(`/api/admin/iot-devices/${encodeURIComponent(id)}/rotate-key`, { method: "POST" }));
}

export function deleteIotDevice(id: string) {
  return apiFetch<void>(`/api/admin/iot-devices/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Danh sách camera cho trang Giám sát IoT của Hỗ trợ (chỉ đọc, không có khóa). */
export async function getSupportIotDevices() {
  const items = await apiFetch<RawDevice[]>("/api/support/iot-devices");
  return Array.isArray(items) ? items.map(toDevice) : [];
}
