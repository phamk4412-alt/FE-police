export interface PolicePosition { coordinates: [number, number]; timestamp: number; accuracy: number; }
export function validPoliceCoordinates(value: [number, number] | null): value is [number, number] {
  return !!value && value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90 && !(value[0] === 0 && value[1] === 0);
}
export function usablePolicePosition(position: PolicePosition | null, now: number) {
  return !!position && validPoliceCoordinates(position.coordinates) && Number.isFinite(position.accuracy) && position.accuracy >= 0 && position.accuracy <= 500 && now - position.timestamp >= -5000 && now - position.timestamp <= 120000;
}
export function policeDistance(origin: [number, number], target: [number, number] | null): number | null {
  if (!validPoliceCoordinates(origin) || !validPoliceCoordinates(target)) return null;
  const radians = (n: number) => n * Math.PI / 180;
  const a = Math.sin(radians(target[1] - origin[1]) / 2) ** 2 + Math.cos(radians(origin[1])) * Math.cos(radians(target[1])) * Math.sin(radians(target[0] - origin[0]) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(Math.min(1, a)), Math.sqrt(Math.max(0, 1 - a)));
}
export function formatPoliceDistance(meters: number | null) {
  if (meters === null) return "Chưa tính được khoảng cách";
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} km`;
}
export function rankPoliceReports<T>(items: T[], origin: [number, number] | null, coordinates: (item: T) => [number, number] | null) {
  const ranked = items.map((item) => ({ item, distance: origin ? policeDistance(origin, coordinates(item)) : null }));
  return origin ? ranked.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)) : ranked;
}
