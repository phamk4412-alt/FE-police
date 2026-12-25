import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  projectPoint, type Dispatch, type PoliceUnit, type PursuitCase, type Sighting, type TrafficCamera,
} from "../../../services/pursuitService";

export interface RouteLine { dispatchId: string; points: [number, number][]; }

interface Props {
  pursuit: PursuitCase | null;
  pending: Sighting[];
  cameras: TrafficCamera[];
  units: PoliceUnit[];
  routes: RouteLine[];
  target: [number, number] | null;
  onPickTarget: (point: [number, number]) => void;
  onSelectSighting?: (sighting: Sighting) => void;
}

const HCM: [number, number] = [10.7905, 106.7004];

function dot(color: string, size = 14, extra = "") {
  return L.divIcon({
    className: "",
    html: `<span class="pm-dot ${extra}" style="--c:${color};width:${size}px;height:${size}px"></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

const cameraIcon = L.divIcon({ className: "", html: '<span class="pm-cam">📷</span>', iconSize: [24, 24], iconAnchor: [12, 12] });
const unitIcon = (busy: boolean) => L.divIcon({
  className: "", html: `<span class="pm-unit ${busy ? "is-busy" : ""}">🚓</span>`, iconSize: [30, 30], iconAnchor: [15, 15],
});
const targetIcon = L.divIcon({ className: "", html: '<span class="pm-target">⛔</span>', iconSize: [28, 28], iconAnchor: [14, 14] });

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

export default function PursuitMap({ pursuit, pending, cameras, units, routes, target, onPickTarget, onSelectSighting }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pick = useRef(onPickTarget);
  const select = useRef(onSelectSighting);
  const fittedCase = useRef<string | null>(null);
  useEffect(() => { pick.current = onPickTarget; select.current = onSelectSighting; }, [onPickTarget, onSelectSighting]);

  useEffect(() => {
    if (!box.current || map.current) return;
    const instance = L.map(box.current, { zoomControl: true }).setView(HCM, 14);
    L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
      attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19, subdomains: "abcd",
    }).addTo(instance);
    instance.on("click", (event: L.LeafletMouseEvent) => pick.current([event.latlng.lat, event.latlng.lng]));
    layer.current = L.layerGroup().addTo(instance);
    map.current = instance;
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(box.current);
    return () => { resize.disconnect(); instance.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const group = layer.current;
    const instance = map.current;
    if (!group || !instance) return;
    group.clearLayers();

    const confirmed = (pursuit?.Sightings ?? []).filter((s) => s.Status === "confirmed");
    const path = confirmed.map((s) => [s.Latitude, s.Longitude] as [number, number]);
    if (path.length > 1) {
      L.polyline(path, { color: "#b91c1c", weight: 9, opacity: 0.18 }).addTo(group);
      L.polyline(path, { color: "#dc2626", weight: 4 }).addTo(group);
    }
    confirmed.forEach((s, index) => {
      const last = index === confirmed.length - 1;
      L.marker([s.Latitude, s.Longitude], { icon: dot("#dc2626", last ? 20 : 12, last ? "is-live" : "") })
        .bindPopup(`<b>${last ? "Vị trí mới nhất" : `Điểm ${index + 1}`}</b> · ${time(s.CreatedAt)}<br>${escapeHtml(s.Direction || "")}<br><small>${escapeHtml(s.Note)}</small>`)
        .addTo(group);
    });

    // Du doan huong chay: mui ten 800m theo huong cuoi cung.
    if (pursuit?.LastLatitude != null && pursuit.LastLongitude != null && pursuit.LastHeading != null) {
      const from: [number, number] = [pursuit.LastLatitude, pursuit.LastLongitude];
      const near = projectPoint(from, pursuit.LastHeading, 400);
      const far = projectPoint(from, pursuit.LastHeading, 800);
      L.polyline([from, far], { color: "#f97316", weight: 4, dashArray: "8 8" }).addTo(group);
      L.polygon([far, projectPoint(near, pursuit.LastHeading - 90, 90), projectPoint(near, pursuit.LastHeading + 90, 90)], {
        color: "#f97316", fillColor: "#fb923c", fillOpacity: 0.25, weight: 1,
      }).bindTooltip("Hướng chạy dự đoán").addTo(group);
    }

    pending.forEach((s) => {
      L.marker([s.Latitude, s.Longitude], { icon: dot("#f59e0b", 14, "is-pending") })
        .bindTooltip(`Chờ xác minh · ${time(s.CreatedAt)}`)
        .on("click", () => select.current?.(s))
        .addTo(group);
    });

    cameras.forEach((cam) => {
      L.marker([cam.Latitude, cam.Longitude], { icon: cameraIcon }).bindTooltip(escapeHtml(cam.Name)).addTo(group);
    });

    const busy = new Set((pursuit?.Dispatches ?? []).filter((d: Dispatch) => d.Status === "assigned" || d.Status === "en_route").map((d) => d.PoliceUsername));
    units.forEach((unit) => {
      L.marker([unit.Latitude, unit.Longitude], { icon: unitIcon(busy.has(unit.Username)) })
        .bindTooltip(`${escapeHtml(unit.DisplayName)}${busy.has(unit.Username) ? " · đang được điều phối" : ""}`).addTo(group);
    });

    routes.forEach((route) => L.polyline(route.points, { color: "#2563eb", weight: 5, opacity: 0.8 }).addTo(group));
    (pursuit?.Dispatches ?? []).filter((d) => d.Status === "assigned" || d.Status === "en_route").forEach((d) => {
      L.marker([d.TargetLatitude, d.TargetLongitude], { icon: targetIcon })
        .bindTooltip(`Điểm chặn của ${escapeHtml(d.PoliceName)}`).addTo(group);
    });
    if (target) L.marker(target, { icon: targetIcon, opacity: 0.6 }).bindTooltip("Điểm chặn đang chọn").addTo(group);

    if (pursuit && fittedCase.current !== pursuit.Id) {
      fittedCase.current = pursuit.Id;
      const points: [number, number][] = [...path, ...pending.filter((s) => s.CaseId === pursuit.Id).map((s) => [s.Latitude, s.Longitude] as [number, number])];
      if (points.length > 1) instance.fitBounds(L.latLngBounds(points).pad(0.6));
      else if (points.length === 1) instance.setView(points[0], 15);
    }
  }, [pursuit, pending, cameras, units, routes, target]);

  return <div ref={box} className="pursuit-map" role="application" aria-label="Bản đồ truy bắt" />;
}
