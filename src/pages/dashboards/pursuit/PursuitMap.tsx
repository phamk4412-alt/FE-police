import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import {
  MAPBOX_TOKEN, projectPoint, type PoliceUnit, type PursuitCase, type Sighting, type TrafficCamera,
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

// Toa do trong app la [vi do, kinh do]; Mapbox dung [kinh do, vi do].
type LatLng = [number, number];
const ll = (p: LatLng): [number, number] => [p[1], p[0]];
const HCM: LatLng = [10.7905, 106.7004];
const SOURCE = "pursuit-shapes";

const time = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

function el(className: string, html = "", title = "") {
  const node = document.createElement("div");
  node.className = className;
  node.innerHTML = html;
  if (title) node.title = title;
  return node;
}

type Shape = GeoJSON.Feature<GeoJSON.LineString | GeoJSON.Polygon, { kind: string }>;
const line = (kind: string, points: LatLng[]): Shape =>
  ({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates: points.map(ll) } });

export default function PursuitMap({ pursuit, pending, cameras, units, routes, target, onPickTarget, onSelectSighting }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markers = useRef<mapboxgl.Marker[]>([]);
  const pick = useRef(onPickTarget);
  const select = useRef(onSelectSighting);
  const fittedCase = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { pick.current = onPickTarget; select.current = onSelectSighting; }, [onPickTarget, onSelectSighting]);

  useEffect(() => {
    if (!box.current || map.current || !MAPBOX_TOKEN) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    const instance = new mapboxgl.Map({
      container: box.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: ll(HCM),
      zoom: 14,
      dragRotate: false,
    });
    instance.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-left");
    instance.on("click", (event) => pick.current([event.lngLat.lat, event.lngLat.lng]));
    instance.on("load", () => {
      instance.addSource(SOURCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      instance.addLayer({ id: "pursuit-cone", type: "fill", source: SOURCE, filter: ["==", ["get", "kind"], "cone"],
        paint: { "fill-color": "#fb923c", "fill-opacity": 0.3 } });
      instance.addLayer({ id: "pursuit-route", type: "line", source: SOURCE, filter: ["==", ["get", "kind"], "route"],
        layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2563eb", "line-width": 5, "line-opacity": 0.85 } });
      instance.addLayer({ id: "pursuit-path-glow", type: "line", source: SOURCE, filter: ["==", ["get", "kind"], "path"],
        layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#b91c1c", "line-width": 12, "line-opacity": 0.2 } });
      instance.addLayer({ id: "pursuit-path", type: "line", source: SOURCE, filter: ["==", ["get", "kind"], "path"],
        layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#dc2626", "line-width": 4 } });
      instance.addLayer({ id: "pursuit-predict", type: "line", source: SOURCE, filter: ["==", ["get", "kind"], "predict"],
        paint: { "line-color": "#f97316", "line-width": 4, "line-dasharray": [2, 2] } });
      setReady(true);
    });
    map.current = instance;
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(box.current);
    return () => { resize.disconnect(); instance.remove(); map.current = null; setReady(false); };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    markers.current.forEach((m) => m.remove());
    markers.current = [];
    const add = (node: HTMLElement, at: LatLng, popup?: string) => {
      const marker = new mapboxgl.Marker({ element: node }).setLngLat(ll(at));
      if (popup) marker.setPopup(new mapboxgl.Popup({ offset: 14, closeButton: false }).setText(popup));
      marker.addTo(instance);
      markers.current.push(marker);
      return marker;
    };

    const shapes: Shape[] = [];
    const confirmed = (pursuit?.Sightings ?? []).filter((s) => s.Status === "confirmed");
    const path = confirmed.map((s) => [s.Latitude, s.Longitude] as LatLng);
    if (path.length > 1) shapes.push(line("path", path));
    confirmed.forEach((s, index) => {
      const last = index === confirmed.length - 1;
      const node = el(`pm-dot ${last ? "is-live" : ""}`);
      node.style.cssText = `--c:#dc2626;width:${last ? 20 : 12}px;height:${last ? 20 : 12}px`;
      add(node, [s.Latitude, s.Longitude],
        `${last ? "Vị trí mới nhất" : `Điểm ${index + 1}`} · ${time(s.CreatedAt)}${s.Direction ? ` · ${s.Direction}` : ""}`);
    });

    if (pursuit?.LastLatitude != null && pursuit.LastLongitude != null && pursuit.LastHeading != null) {
      const from: LatLng = [pursuit.LastLatitude, pursuit.LastLongitude];
      const near = projectPoint(from, pursuit.LastHeading, 400);
      const far = projectPoint(from, pursuit.LastHeading, 800);
      shapes.push(line("predict", [from, far]));
      const left = projectPoint(near, pursuit.LastHeading - 90, 90);
      const right = projectPoint(near, pursuit.LastHeading + 90, 90);
      shapes.push({ type: "Feature", properties: { kind: "cone" }, geometry: { type: "Polygon", coordinates: [[far, left, right, far].map(ll)] } });
    }
    routes.forEach((r) => shapes.push(line("route", r.points)));
    (instance.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: shapes });

    pending.forEach((s) => {
      const node = el("pm-dot is-pending", "", `Chờ xác minh · ${time(s.CreatedAt)}`);
      node.style.cssText = "--c:#f59e0b;width:14px;height:14px;cursor:pointer";
      node.addEventListener("click", (event) => { event.stopPropagation(); select.current?.(s); });
      add(node, [s.Latitude, s.Longitude]);
    });
    cameras.forEach((c) => add(el("pm-cam", "📷", c.Name), [c.Latitude, c.Longitude], c.Name));
    const busy = new Set((pursuit?.Dispatches ?? []).filter((d) => d.Status === "assigned" || d.Status === "en_route").map((d) => d.PoliceUsername));
    units.forEach((u) => add(el(`pm-unit ${busy.has(u.Username) ? "is-busy" : ""}`, "🚓", u.DisplayName), [u.Latitude, u.Longitude],
      `${u.DisplayName}${busy.has(u.Username) ? " · đang được điều phối" : ""}`));
    (pursuit?.Dispatches ?? []).filter((d) => d.Status === "assigned" || d.Status === "en_route")
      .forEach((d) => add(el("pm-target", "⛔", `Điểm chặn của ${d.PoliceName}`), [d.TargetLatitude, d.TargetLongitude], `Điểm chặn của ${d.PoliceName}`));
    if (target) { const node = el("pm-target", "⛔", "Điểm chặn đang chọn"); node.style.opacity = "0.6"; add(node, target); }

    if (pursuit && fittedCase.current !== pursuit.Id) {
      fittedCase.current = pursuit.Id;
      const points = [...path, ...pending.filter((s) => s.CaseId === pursuit.Id).map((s) => [s.Latitude, s.Longitude] as LatLng)];
      if (points.length > 1) {
        const bounds = new mapboxgl.LngLatBounds(ll(points[0]), ll(points[0]));
        points.forEach((p) => bounds.extend(ll(p)));
        instance.fitBounds(bounds, { padding: 90, maxZoom: 16, duration: 0 });
      } else if (points.length === 1) instance.jumpTo({ center: ll(points[0]), zoom: 15 });
    }
  }, [ready, pursuit, pending, cameras, units, routes, target]);

  if (!MAPBOX_TOKEN) return <div className="pursuit-map pursuit-map-missing">Chưa cấu hình VITE_MAPBOX_TOKEN nên chưa hiện được bản đồ.</div>;
  return <div ref={box} className="pursuit-map" role="application" aria-label="Bản đồ truy bắt" />;
}
