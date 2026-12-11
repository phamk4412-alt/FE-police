import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import AdminIcon from "../admin/AdminIcons";
import hospitalLogo from "../../assets/logos/hospital-logo.svg";
import policeStationLogo from "../../assets/logos/police-station-logo.svg";
import policeCarMarker from "../../assets/police-car-marker.png";
import { useAuth } from "../../auth/AuthContext";
import { getAuthToken } from "../../auth/authToken";
import { API_URL, apiFetch } from "../../services/api";
import type { Incident } from "../../types/incident";
import { getPoliceShiftLabel, type PoliceShiftStatus } from "../../types/policeShift";
import { useTheme, type Theme } from "../../utils/theme";
import "./policePositionPopup.css";
import {
  getIncidentCategory,
  getIncidentCoordinates,
  getIncidentCreatedAt,
  getIncidentId,
  getIncidentLocation,
  getIncidentReporterName,
  getIncidentStatus,
  getIncidentTitle,
} from "../../types/incident";

type MapMode = "normal" | "crime";
type CrimePeriod = "week" | "month" | "year";
type CrimeView = "heatmap" | "point";
type FacilityType = "hospital" | "police";
type MapRole = "user" | "support" | "police";
type PerspectiveMode = "2d" | "3d";
type BoundaryGeoJson = GeoJSON.FeatureCollection<GeoJSON.Geometry, Record<string, unknown>>;
type CrimeFeatureCollection = GeoJSON.FeatureCollection<GeoJSON.Point, Record<string, unknown>>;
type RouteFeatureCollection = GeoJSON.FeatureCollection<GeoJSON.LineString | GeoJSON.Point, Record<string, unknown>>;

interface MapViewProps {
  center?: [number, number];
  className?: string;
  currentLocationLabel?: string;
  defaultToCurrentLocation?: boolean;
  incidents?: Incident[];
  initialMode?: MapMode;
  onIncidentsLoad?: (incidents: Incident[]) => void;
  onIncidentSelect?: (incident: Incident) => void;
  policeShiftStatus?: PoliceShiftStatus;
  onPolicePosition?: (position: GeolocationPosition) => void;
  role?: MapRole;
  selectedIncident?: Incident | null;
  showModeControls?: boolean;
  showPoliceLocations?: boolean;
  showPoiInNormal?: boolean;
  title?: string;
  variant?: "compact" | "full";
  zoom?: number;
}

interface PoliceLocation {
  Username?: string;
  username?: string;
  DisplayName?: string;
  displayName?: string;
  Latitude?: number;
  latitude?: number;
  Longitude?: number;
  longitude?: number;
  District?: string;
  district?: string;
  ShiftId?: string | null;
  shiftId?: string | null;
  Status?: string;
  status?: string;
  UpdatedAt?: string;
  updatedAt?: string;
}

interface FacilityMarker {
  address: string;
  coordinates: [number, number];
  logo: string;
  name: string;
  type: FacilityType;
}

interface DirectionsRoute {
  destination: [number, number];
  geometry: GeoJSON.LineString;
  origin: [number, number];
}

type DirectionsTarget = {
  coordinates: [number, number];
  label?: string;
};

interface OverpassElement {
  center?: { lat: number; lon: number };
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
}

const MAPBOX_TOKEN = (import.meta.env.VITE_MAPBOX_TOKEN ||
  import.meta.env.VITE_MAPBOX_ACCESS_TOKEN) as string | undefined;
const HCM_WIKIDATA_ID = "Q1854";
const HCM_BOUNDARY_URLS = ["/maps/hcm-boundary.geojson", `${API_URL}/api/maps/hcm-boundary`];
const DEFAULT_MAP_CENTER: [number, number] = [106.88, 10.9];
const DEFAULT_MAP_ZOOM = 8.8;
const DEFAULT_3D_BEARING = -30;
const DEFAULT_3D_PITCH = 60;
const CRIME_SOURCE_ID = "crime-data";
const CRIME_HEAT_LAYER_ID = "crime-heatmap-layer";
const CRIME_POINT_LAYER_ID = "crime-point-layer";
const INCIDENT_MARKER_LAYER_ID = "incident-marker-layer";
const DIRECTIONS_SOURCE_ID = "active-directions-route";
const DIRECTIONS_LINE_LAYER_ID = "active-directions-route-line";
const DIRECTIONS_POINT_LAYER_ID = "active-directions-route-points";
const BUILDING_LAYER_ID = "3d-buildings";
const MAPBOX_TERRAIN_SOURCE_ID = "mapbox-dem";
const MAP_PALETTES: Record<Theme, MapPalette> = {
  dark: {
    background: "#151514",
    boundaryFill: "#8fadff",
    boundaryLine: "#8fadff",
    buildingHigh: "#3a3a37",
    buildingLow: "#262624",
    fog: { color: "#1f1f1d", "high-color": "#151514", "space-color": "#0f0f0e" },
    park: "#1c2a20",
    road: "#3d3d3a",
    roadMinor: "#2a2a28",
    route: "#8fadff",
    style: "mapbox://styles/mapbox/dark-v11",
    water: "#16233a",
  },
  light: {
    background: "#f8fafc",
    boundaryFill: "#2563eb",
    boundaryLine: "#1d4ed8",
    buildingHigh: "#d7dee8",
    buildingLow: "#e7edf4",
    fog: { color: "#f8fbff", "high-color": "#ffffff", "space-color": "#eef6ff" },
    park: "#dbead7",
    road: "#cbd5e1",
    roadMinor: "#e2e8f0",
    route: "#2563eb",
    style: "mapbox://styles/mapbox/light-v11",
    water: "#dbeafe",
  },
};

type MapPalette = {
  background: string;
  boundaryFill: string;
  boundaryLine: string;
  buildingHigh: string;
  buildingLow: string;
  fog: { color: string; "high-color": string; "space-color": string };
  park: string;
  road: string;
  roadMinor: string;
  route: string;
  style: string;
  water: string;
};

function getCameraForPerspective(perspective: PerspectiveMode) {
  if (perspective === "2d") {
    return { bearing: 0, pitch: 0 };
  }

  return { bearing: DEFAULT_3D_BEARING, pitch: DEFAULT_3D_PITCH };
}

const fallbackFacilityMarkers: FacilityMarker[] = [
  {
    address: "73 Yersin, phường Cầu Ông Lãnh, Quận 1, TP.HCM",
    coordinates: [106.700981, 10.776889],
    logo: policeStationLogo,
    name: "Công an Quận 1",
    type: "police",
  },
  {
    address: "359 Trần Hưng Đạo, Phường 10, Quận 5, TP.HCM",
    coordinates: [106.6728, 10.7536],
    logo: policeStationLogo,
    name: "Công an Quận 5",
    type: "police",
  },
  {
    address: "47 Thành Thái, Phường 14, Quận 10, TP.HCM",
    coordinates: [106.667, 10.7728],
    logo: policeStationLogo,
    name: "Công an Quận 10",
    type: "police",
  },
  {
    address: "201B Nguyễn Chí Thanh, Phường 12, Quận 5, TP.HCM",
    coordinates: [106.681637, 10.755106],
    logo: hospitalLogo,
    name: "Bệnh viện Chợ Rẫy",
    type: "hospital",
  },
  {
    address: "14 Lý Tự Trọng, phường Bến Nghé, Quận 1, TP.HCM",
    coordinates: [106.700622, 10.777204],
    logo: hospitalLogo,
    name: "Bệnh viện Nhi Đồng 2",
    type: "hospital",
  },
  {
    address: "1 Nơ Trang Long, Phường 7, Quận Bình Thạnh, TP.HCM",
    coordinates: [106.6943, 10.8103],
    logo: hospitalLogo,
    name: "Bệnh viện Nhân dân Gia Định",
    type: "hospital",
  },
];

const overpassQuery = `
  [out:json][timeout:25];
  area["wikidata"="${HCM_WIKIDATA_ID}"]["boundary"="administrative"]->.hcm;
  (
    node["amenity"="hospital"](area.hcm);
    way["amenity"="hospital"](area.hcm);
    relation["amenity"="hospital"](area.hcm);
    node["amenity"="police"](area.hcm);
    way["amenity"="police"](area.hcm);
    relation["amenity"="police"](area.hcm);
  );
  out center tags;
`;

function getElementCoordinates(element: OverpassElement): [number, number] | null {
  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  return typeof lat === "number" && typeof lon === "number" ? [lon, lat] : null;
}

function normalizeFacilityMarkers(elements: OverpassElement[]) {
  return elements.reduce<FacilityMarker[]>((markers, element) => {
    const coordinates = getElementCoordinates(element);
    const tags = element.tags || {};

    if (!coordinates) {
      return markers;
    }

    const type = tags.amenity === "hospital" ? "hospital" : "police";
    markers.push({
      address:
        [tags["addr:housenumber"], tags["addr:street"], tags["addr:district"], tags["addr:city"]]
          .filter(Boolean)
          .join(", ") || "Thành phố Hồ Chí Minh",
      coordinates,
      logo: type === "hospital" ? hospitalLogo : policeStationLogo,
      name: tags.name || (type === "hospital" ? "Bệnh viện" : "Công an"),
      type,
    });

    return markers;
  }, []);
}

function limitFacilitiesForDisplay(facilities: FacilityMarker[]) {
  const police = facilities.filter((facility) => facility.type === "police").slice(0, 10);
  const hospitals = facilities.filter((facility) => facility.type === "hospital").slice(0, 14);
  return [...police, ...hospitals];
}

async function fetchOverpass<T>(query: string) {
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    body: new URLSearchParams({ data: query }),
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`Overpass API error: ${response.status}`);
  }

  return response.json() as Promise<{ elements?: T[] }>;
}

async function fetchHoChiMinhFacilities() {
  const data = await fetchOverpass<OverpassElement>(overpassQuery);
  const facilities = normalizeFacilityMarkers(data.elements || []);
  return facilities.length ? facilities : fallbackFacilityMarkers;
}

async function fetchHoChiMinhBoundary() {
  for (const url of HCM_BOUNDARY_URLS) {
    try {
      const response = await fetch(url);

      if (response.ok) {
        return response.json() as Promise<BoundaryGeoJson>;
      }
    } catch {
      continue;
    }
  }

  throw new Error("Unable to load Ho Chi Minh boundary data");
}

function createFacilityMarker({ logo, name, type }: FacilityMarker) {
  const markerElement = document.createElement("button");
  markerElement.type = "button";
  markerElement.className = `facility-marker facility-marker-${type}`;
  markerElement.setAttribute("aria-label", name);

  const logoElement = document.createElement("img");
  logoElement.alt = "";
  logoElement.src = logo;
  markerElement.appendChild(logoElement);

  return markerElement;
}

function getFacilityTypeLabel(type: FacilityType) {
  return type === "hospital" ? "Bệnh viện" : "Công An";
}

function calculateDistanceMeters(from: [number, number], to: [number, number]) {
  const earthRadiusMeters = 6371000;
  const fromLat = (from[1] * Math.PI) / 180;
  const toLat = (to[1] * Math.PI) / 180;
  const deltaLat = ((to[1] - from[1]) * Math.PI) / 180;
  const deltaLng = ((to[0] - from[0]) * Math.PI) / 180;
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(fromLat) * Math.cos(toLat) * Math.sin(deltaLng / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(distanceMeters?: number) {
  if (typeof distanceMeters !== "number" || !Number.isFinite(distanceMeters)) {
    return "Chưa có vị trí hiện tại";
  }

  return distanceMeters >= 1000 ? `${(distanceMeters / 1000).toFixed(1)} km` : `${Math.round(distanceMeters)} m`;
}

function formatPopupDateTime(value: string) {
  if (!value) {
    return "Chưa rõ";
  }

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function appendPopupRow(container: HTMLElement, label: string, value: string) {
  const row = document.createElement("div");
  const labelElement = document.createElement("span");
  const valueElement = document.createElement("strong");
  labelElement.textContent = label;
  valueElement.textContent = value || "Chưa rõ";
  row.append(labelElement, valueElement);
  container.appendChild(row);
}

function createFacilityPopup(
  facility: FacilityMarker,
  distanceMeters?: number,
  onDirections?: (facility: FacilityMarker) => void,
) {
  const { address, name, type } = facility;
  const popupContent = document.createElement("div");
  popupContent.className = `facility-popup facility-popup-${type}`;

  const title = document.createElement("strong");
  title.className = "facility-popup-title";
  title.textContent = name;

  const body = document.createElement("div");
  body.className = "map-popup-body";
  const details = document.createElement("div");
  details.className = "facility-popup-details";
  appendPopupRow(details, "Loại", getFacilityTypeLabel(type));
  appendPopupRow(details, "Địa chỉ", address);
  appendPopupRow(details, "Khoảng cách", formatDistance(distanceMeters));
  body.appendChild(details);

  popupContent.append(title, body);

  if (onDirections) {
    const footer = document.createElement("div");
    footer.className = "map-popup-footer";
    const button = document.createElement("button");
    button.className = "facility-directions-button";
    button.type = "button";
    button.textContent = "Chỉ đường";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onDirections(facility);
    });
    footer.appendChild(button);
    popupContent.appendChild(footer);
  }

  return popupContent;
}

function showPopupOnMarkerHover(marker: mapboxgl.Marker, preserveTouch = false) {
  const element = marker.getElement();

  function openPopup(event: Event) {
    if (preserveTouch && (event.type === "focus" ? !element.matches(":focus-visible")
      : (event as PointerEvent).pointerType === "touch")) return;
    const popup = marker.getPopup();
    if (popup && !popup.isOpen()) {
      marker.togglePopup();
    }
  }

  function closePopup() {
    const popup = marker.getPopup();
    if (popup?.isOpen()) {
      popup.remove();
    }
  }

  element.addEventListener(preserveTouch ? "pointerenter" : "mouseenter", openPopup);
  element.addEventListener("focus", openPopup);
  element.addEventListener(preserveTouch ? "pointerleave" : "mouseleave", (event) => {
    if (!preserveTouch || (event as PointerEvent).pointerType !== "touch") closePopup();
  });
  element.addEventListener("blur", closePopup);
}

function createCurrentLocationMarker(label: string, role: MapRole) {
  if (role === "police") return createPoliceLocationMarker(label);
  const markerElement = document.createElement("div");
  markerElement.className = "current-location-marker";
  markerElement.setAttribute("aria-label", label);
  markerElement.setAttribute("role", "img");
  return markerElement;
}

function createOwnPolicePositionPopup(name: string, coordinates: [number, number], status?: PoliceShiftStatus) {
  const content = document.createElement("div");
  content.className = "police-position-card";
  const heading = document.createElement("small");
  heading.textContent = "Vị trí của bạn";
  const displayName = document.createElement("strong");
  displayName.textContent = name;
  const badge = document.createElement("span");
  badge.className = `police-shift-indicator is-${status ?? "unknown"}`;
  badge.textContent = getPoliceShiftLabel(status);
  const position = document.createElement("div");
  position.className = "police-position-coordinates";
  const [longitude, latitude] = coordinates;
  position.textContent = `GPS · ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  content.append(heading, displayName, badge, position);
  return content;
}
function normalizePoliceLocation(location: PoliceLocation) {
  const username = location.Username || location.username || "";
  const displayName = location.DisplayName || location.displayName || username || "Cảnh sát";
  const latitude = Number(location.Latitude ?? location.latitude);
  const longitude = Number(location.Longitude ?? location.longitude);

  if (!username || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return null;
  }

  return {
    username,
    displayName,
    latitude,
    longitude,
    district: location.District || location.district || "TP.HCM",
    shiftId: location.ShiftId || location.shiftId,
    status: location.Status || location.status || getPoliceShiftLabel(),
    updatedAt: location.UpdatedAt || location.updatedAt || new Date().toISOString(),
  };
}

function createPoliceLocationMarker(label: string) {
  const markerElement = document.createElement("button");
  markerElement.type = "button";
  markerElement.className = "police-location-marker";
  markerElement.setAttribute("aria-label", label);

  const markerImage = document.createElement("img");
  markerImage.src = policeCarMarker;
  markerImage.alt = "";
  markerImage.draggable = false;
  markerElement.appendChild(markerImage);

  return markerElement;
}

function createPoliceLocationPopup(location: NonNullable<ReturnType<typeof normalizePoliceLocation>>) {
  const popupContent = document.createElement("div");
  popupContent.className = "police-location-popup";
  popupContent.innerHTML = `<strong></strong><span></span><small></small>`;
  popupContent.querySelector("strong")!.textContent = location.displayName;
  popupContent.querySelector("span")!.textContent = location.status;
  popupContent.querySelector("small")!.textContent = [location.district, location.shiftId].filter(Boolean).join(" · ");
  return popupContent;
}

function createIncidentMarker(incident: Incident, isActive: boolean) {
  const markerElement = document.createElement("button");
  markerElement.type = "button";
  markerElement.className = `${INCIDENT_MARKER_LAYER_ID} incident-map-marker${isActive ? " is-active" : ""}`;
  markerElement.setAttribute("aria-label", getIncidentTitle(incident));
  return markerElement;
}

function createIncidentPopup(
  incident: Incident,
  onDirections?: (incident: Incident) => void,
  options: { includeReporter?: boolean } = {},
) {
  const popupContent = document.createElement("div");
  popupContent.className = "incident-map-popup";

  const title = document.createElement("strong");
  title.className = "incident-map-popup-title";
  title.textContent = getIncidentTitle(incident);

  const body = document.createElement("div");
  body.className = "map-popup-body";
  const details = document.createElement("div");
  details.className = "incident-map-popup-details";
  if (options.includeReporter !== false) {
    appendPopupRow(details, "Người gửi", getIncidentReporterName(incident));
  }
  appendPopupRow(details, "Loại", getIncidentCategory(incident));
  appendPopupRow(details, "Thời gian", formatPopupDateTime(getIncidentCreatedAt(incident)));
  appendPopupRow(details, "Địa chỉ", getIncidentLocation(incident));
  appendPopupRow(details, "Trạng thái", getIncidentStatus(incident));
  body.appendChild(details);

  popupContent.append(title, body);

  if (onDirections) {
    const footer = document.createElement("div");
    footer.className = "map-popup-footer";
    const button = document.createElement("button");
    button.className = "incident-directions-button";
    button.type = "button";
    button.textContent = "Chỉ đường";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onDirections(incident);
    });
    footer.appendChild(button);
    popupContent.appendChild(footer);
  }

  return popupContent;
}

function addBoundaryLayer(map: mapboxgl.Map, boundary: BoundaryGeoJson, theme: Theme) {
  if (!boundary.features.length || map.getSource("hcm-boundary")) {
    return;
  }

  map.addSource("hcm-boundary", { data: boundary, type: "geojson" });
  map.addLayer({
    id: "hcm-boundary-fill",
    paint: { "fill-color": MAP_PALETTES[theme].boundaryFill, "fill-opacity": 0.06 },
    source: "hcm-boundary",
    type: "fill",
  });
  map.addLayer({
    id: "hcm-boundary-line",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": MAP_PALETTES[theme].boundaryLine, "line-opacity": 0.95, "line-width": 3.2 },
    source: "hcm-boundary",
    type: "line",
  });
}

function add3DBuildings(map: mapboxgl.Map, theme: Theme) {
  if (map.getLayer(BUILDING_LAYER_ID)) {
    return;
  }

  map.addLayer({
    id: BUILDING_LAYER_ID,
    filter: ["==", "extrude", "true"],
    minzoom: 15,
    paint: {
      "fill-extrusion-base": ["coalesce", ["get", "min_height"], 0],
      "fill-extrusion-color": [
        "interpolate",
        ["linear"],
        ["coalesce", ["get", "height"], 0],
        0,
        MAP_PALETTES[theme].buildingLow,
        250,
        MAP_PALETTES[theme].buildingHigh,
      ],
      "fill-extrusion-height": ["coalesce", ["get", "height"], 0],
      "fill-extrusion-opacity": 0.9,
    },
    source: "composite",
    "source-layer": "building",
    type: "fill-extrusion",
  });
}

function ensureTerrainSource(map: mapboxgl.Map) {
  if (map.getSource(MAPBOX_TERRAIN_SOURCE_ID)) {
    return;
  }

  map.addSource(MAPBOX_TERRAIN_SOURCE_ID, {
    maxzoom: 14,
    tileSize: 512,
    type: "raster-dem",
    url: "mapbox://mapbox.mapbox-terrain-dem-v1",
  });
}

function applyMapLighting(map: mapboxgl.Map, theme: Theme) {
  map.setFog({
    ...MAP_PALETTES[theme].fog,
    "horizon-blend": 0.02,
    "star-intensity": 0,
  });
}

function applyBaseMapPalette(map: mapboxgl.Map, theme: Theme) {
  const palette = MAP_PALETTES[theme];
  const style = map.getStyle();
  const layers = style.layers || [];

  layers.forEach((layer) => {
    const layerId = layer.id;
    const sourceLayer = "source-layer" in layer ? layer["source-layer"] : undefined;

    if (layer.type === "background") {
      map.setPaintProperty(layerId, "background-color", palette.background);
    }

    if (sourceLayer === "water" && layer.type === "fill") {
      map.setPaintProperty(layerId, "fill-color", palette.water);
    }

    if (sourceLayer === "landuse" && layer.type === "fill" && /park|green|wood|grass/i.test(layerId)) {
      map.setPaintProperty(layerId, "fill-color", palette.park);
    }

    if (sourceLayer === "road" && layer.type === "line") {
      const isMajorRoad = /motorway|trunk|primary|secondary|major/i.test(layerId);
      map.setPaintProperty(layerId, "line-color", isMajorRoad ? palette.road : palette.roadMinor);
    }
  });
}

function applyPerspectiveMode(map: mapboxgl.Map, perspective: PerspectiveMode, theme: Theme, animate = true) {
  const is2D = perspective === "2d";

  if (is2D) {
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    map.setMaxPitch(0);
    setLayerVisibility(map, BUILDING_LAYER_ID, false);
    map.setTerrain(null);
    map.setFog(null);
    if (!animate) return;
    map.easeTo({
      bearing: 0,
      duration: 600,
      pitch: 0,
    });
  } else {
    ensureTerrainSource(map);
    map.dragRotate.enable();
    map.touchZoomRotate.enableRotation();
    map.setMaxPitch(85);
    setLayerVisibility(map, BUILDING_LAYER_ID, true);
    map.setTerrain({ exaggeration: 1.15, source: MAPBOX_TERRAIN_SOURCE_ID });
    applyMapLighting(map, theme);
    if (!animate) return;
    map.easeTo({
      bearing: DEFAULT_3D_BEARING,
      duration: 700,
      pitch: DEFAULT_3D_PITCH,
    });
  }
}

function addCrimeLayers(map: mapboxgl.Map, data: CrimeFeatureCollection) {
  if (!map.getSource(CRIME_SOURCE_ID)) {
    map.addSource(CRIME_SOURCE_ID, { data, type: "geojson" });
  }

  if (!map.getLayer(CRIME_HEAT_LAYER_ID)) {
    map.addLayer({
      id: CRIME_HEAT_LAYER_ID,
      layout: { visibility: "none" },
      maxzoom: 15,
      paint: {
        "heatmap-color": [
          "interpolate",
          ["linear"],
          ["heatmap-density"],
          0,
          "rgba(56,189,248,0)",
          0.35,
          "#f59e0b",
          0.7,
          "#ff4655",
          1,
          "#ffffff",
        ],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 14, 2.2],
        "heatmap-opacity": 0.78,
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 8, 16, 14, 34],
      },
      source: CRIME_SOURCE_ID,
      type: "heatmap",
    });
  }

  if (!map.getLayer(CRIME_POINT_LAYER_ID)) {
    map.addLayer({
      id: CRIME_POINT_LAYER_ID,
      layout: { visibility: "none" },
      minzoom: 10,
      paint: {
        "circle-color": "#ff4655",
        "circle-opacity": 0.88,
        "circle-radius": 7,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 2,
      },
      source: CRIME_SOURCE_ID,
      type: "circle",
    });
  }
}

function setLayerVisibility(map: mapboxgl.Map, layerId: string, visible: boolean) {
  if (map.getLayer(layerId)) {
    map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none");
  }
}

function updateCrimeView(map: mapboxgl.Map, mode: MapMode, view: CrimeView, isSupportMap: boolean) {
  setLayerVisibility(map, CRIME_HEAT_LAYER_ID, false);
  setLayerVisibility(map, CRIME_POINT_LAYER_ID, false);

  if (isSupportMap || mode !== "crime") {
    return;
  }

  if (view === "heatmap") {
    setLayerVisibility(map, CRIME_HEAT_LAYER_ID, true);
  }

  if (view === "point") {
    setLayerVisibility(map, CRIME_POINT_LAYER_ID, true);
  }
}

function isIncidentInPeriod(incident: Incident, period: CrimePeriod) {
  const createdAt = getIncidentCreatedAt(incident);

  if (!createdAt) {
    return true;
  }

  const createdTime = new Date(createdAt).getTime();
  const now = Date.now();
  const ranges: Record<CrimePeriod, number> = {
    month: 30 * 24 * 60 * 60 * 1000,
    week: 7 * 24 * 60 * 60 * 1000,
    year: 365 * 24 * 60 * 60 * 1000,
  };

  return Number.isFinite(createdTime) ? now - createdTime <= ranges[period] : true;
}

function getIncidentType(incident: Incident) {
  return incident.Category || incident.category || getIncidentTitle(incident);
}

function buildCrimeGeoJson(incidents: Incident[]): CrimeFeatureCollection {
  return {
    features: incidents.flatMap((incident) => {
      const coordinates = getIncidentCoordinates(incident);

      if (!coordinates) {
        return [];
      }

      return {
        geometry: { coordinates, type: "Point" as const },
        properties: {
          status: getIncidentStatus(incident),
          title: getIncidentTitle(incident),
          type: getIncidentType(incident),
        },
        type: "Feature" as const,
      };
    }),
    type: "FeatureCollection",
  };
}

function fetchSupportIncidents() {
  return apiFetch<Incident[]>("/api/incidents?sort=created_desc");
}

function fetchCrimeIncidents() {
  return apiFetch<Incident[]>("/api/incidents?sort=created_desc");
}

function fetchPoliceLocations() {
  return apiFetch<PoliceLocation[]>("/api/police/locations");
}

function getBrowserLocation() {
  return new Promise<[number, number]>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not available"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => resolve([position.coords.longitude, position.coords.latitude]),
      reject,
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 },
    );
  });
}

async function fetchDirectionsRoute(origin: [number, number], destination: [number, number]) {
  if (!MAPBOX_TOKEN) {
    throw new Error("Missing Mapbox token");
  }

  const coordinates = `${origin[0]},${origin[1]};${destination[0]},${destination[1]}`;
  const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/driving/${coordinates}`);
  url.searchParams.set("access_token", MAPBOX_TOKEN);
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("overview", "full");
  url.searchParams.set("steps", "false");

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Mapbox Directions error: ${response.status}`);
  }

  const data = (await response.json()) as { routes?: Array<{ geometry?: GeoJSON.LineString }> };
  const geometry = data.routes?.[0]?.geometry;
  if (!geometry?.coordinates?.length) {
    throw new Error("No route returned");
  }

  return geometry;
}

function buildDirectionsGeoJson(route: DirectionsRoute): RouteFeatureCollection {
  return {
    features: [
      { geometry: route.geometry, properties: { kind: "route" }, type: "Feature" },
      { geometry: { coordinates: route.origin, type: "Point" }, properties: { kind: "origin" }, type: "Feature" },
      { geometry: { coordinates: route.destination, type: "Point" }, properties: { kind: "destination" }, type: "Feature" },
    ],
    type: "FeatureCollection",
  };
}

function ensureDirectionsLayers(map: mapboxgl.Map, route: DirectionsRoute, theme: Theme) {
  if (!map.getSource(DIRECTIONS_SOURCE_ID)) {
    map.addSource(DIRECTIONS_SOURCE_ID, { data: buildDirectionsGeoJson(route), type: "geojson" });
  }

  const source = map.getSource(DIRECTIONS_SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
  source?.setData(buildDirectionsGeoJson(route));

  if (!map.getLayer(DIRECTIONS_LINE_LAYER_ID)) {
    map.addLayer({
      filter: ["==", ["get", "kind"], "route"],
      id: DIRECTIONS_LINE_LAYER_ID,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": MAP_PALETTES[theme].route, "line-opacity": 0.95, "line-width": 6 },
      source: DIRECTIONS_SOURCE_ID,
      type: "line",
    });
  }

  if (!map.getLayer(DIRECTIONS_POINT_LAYER_ID)) {
    map.addLayer({
      filter: ["in", ["get", "kind"], ["literal", ["origin", "destination"]]],
      id: DIRECTIONS_POINT_LAYER_ID,
      paint: {
        "circle-color": ["match", ["get", "kind"], "origin", "#38bdf8", "destination", "#ff4655", "#ffffff"],
        "circle-radius": 7,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 3,
      },
      source: DIRECTIONS_SOURCE_ID,
      type: "circle",
    });
  }
}

function clearDirectionsLayers(map: mapboxgl.Map) {
  if (map.getLayer(DIRECTIONS_POINT_LAYER_ID)) {
    map.removeLayer(DIRECTIONS_POINT_LAYER_ID);
  }
  if (map.getLayer(DIRECTIONS_LINE_LAYER_ID)) {
    map.removeLayer(DIRECTIONS_LINE_LAYER_ID);
  }
  if (map.getSource(DIRECTIONS_SOURCE_ID)) {
    map.removeSource(DIRECTIONS_SOURCE_ID);
  }
}

function fitRouteBounds(map: mapboxgl.Map, route: DirectionsRoute) {
  const bounds = new mapboxgl.LngLatBounds(route.origin, route.origin);
  route.geometry.coordinates.forEach((coordinate) => bounds.extend(coordinate as [number, number]));
  bounds.extend(route.destination);
  map.fitBounds(bounds, { duration: 900, padding: 96 });
}

function calculateBearing(from: [number, number], to: [number, number]) {
  const fromLng = (from[0] * Math.PI) / 180;
  const fromLat = (from[1] * Math.PI) / 180;
  const toLng = (to[0] * Math.PI) / 180;
  const toLat = (to[1] * Math.PI) / 180;
  const deltaLng = toLng - fromLng;
  const y = Math.sin(deltaLng) * Math.cos(toLat);
  const x = Math.cos(fromLat) * Math.sin(toLat) - Math.sin(fromLat) * Math.cos(toLat) * Math.cos(deltaLng);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function updatePoliceLocation(payload: {
  DisplayName: string;
  Latitude: number;
  Longitude: number;
  Status: string;
  Username: string;
}) {
  return apiFetch<PoliceLocation>("/api/police/me/location", {
    body: JSON.stringify(payload),
    method: "POST",
  });
}

function endPoliceShift(username: string) {
  if (!username) {
    return Promise.resolve();
  }

  return apiFetch<void>(`/api/police/me/location?username=${encodeURIComponent(username)}`, {
    method: "DELETE",
  });
}

function sendEndPoliceShiftBeacon(username: string) {
  if (!username) {
    return;
  }

  const payload = JSON.stringify({ Username: username });
  const token = getAuthToken();
  // sendBeacon cannot attach the Bearer token required by this endpoint.
  void fetch(`${API_URL}/api/police/me/location/end`, {
    body: payload,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    keepalive: true,
    method: "POST",
  });
}

function MapView({
  center = DEFAULT_MAP_CENTER,
  className = "",
  currentLocationLabel = "Vị trí hiện tại",
  defaultToCurrentLocation = false,
  incidents = [],
  initialMode = "normal",
  onIncidentsLoad,
  onIncidentSelect,
  policeShiftStatus,
  onPolicePosition,
  role = "user",
  selectedIncident = null,
  showModeControls = false,
  showPoliceLocations = role === "police",
  showPoiInNormal = true,
  title = "Bản đồ tác nghiệp",
  variant = "full",
  zoom = DEFAULT_MAP_ZOOM,
}: MapViewProps) {
  const { user } = useAuth();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const miniMapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const miniMapRef = useRef<mapboxgl.Map | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const currentLocationMarkerRef = useRef<mapboxgl.Marker | null>(null);
  const policeShiftStatusRef = useRef(policeShiftStatus);
  const routeLastLocationRef = useRef<[number, number] | null>(null);
  const hasCenteredOnCurrentLocationRef = useRef(false);
  const facilityMapMarkersRef = useRef<mapboxgl.Marker[]>([]);
  const incidentMapMarkersRef = useRef<mapboxgl.Marker[]>([]);
  const policeLocationMarkersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const popupRef = useRef<mapboxgl.Popup | null>(null);
  const [currentLocation, setCurrentLocation] = useState<[number, number] | null>(null);
  const [facilities, setFacilities] = useState<FacilityMarker[]>(fallbackFacilityMarkers);
  const [crimeDataIncidents, setCrimeDataIncidents] = useState<Incident[]>([]);
  const [policeLocations, setPoliceLocations] = useState<PoliceLocation[]>([]);
  const [locationFeedState, setLocationFeedState] = useState<"loading" | "ready" | "unavailable">("loading");
  const [mode, setMode] = useState<MapMode>(initialMode);
  const [crimePeriod, setCrimePeriod] = useState<CrimePeriod>("month");
  const [crimeType, setCrimeType] = useState("all");
  const [crimeView, setCrimeView] = useState<CrimeView>("heatmap");
  const [perspective, setPerspective] = useState<PerspectiveMode>("2d");
  const [activeRoute, setActiveRoute] = useState<DirectionsRoute | null>(null);
  const [routeHeading, setRouteHeading] = useState(0);
  const [routeMessage, setRouteMessage] = useState("");
  const [showPoliceFacilitiesLayer, setShowPoliceFacilitiesLayer] = useState(true);
  const [showPoliceReportsLayer, setShowPoliceReportsLayer] = useState(true);
  const { theme } = useTheme();
  const boundaryRef = useRef<BoundaryGeoJson | null>(null);
  const appliedThemeRef = useRef<Theme>(theme);
  const miniMapThemeRef = useRef<Theme>(theme);

  const isSupportMap = role === "support";
  const isPoliceMap = role === "police";
  const isOfficerTrackingMap = isSupportMap && showPoliceLocations;
  const visiblePoliceLocations = useMemo(() => policeLocations.map(normalizePoliceLocation).filter((location) => location !== null), [policeLocations]);

  function fitPoliceLocations() {
    const map = mapRef.current;
    if (!map || visiblePoliceLocations.length === 0) return;

    const bounds = new mapboxgl.LngLatBounds();
    visiblePoliceLocations.forEach(({ longitude, latitude }) => bounds.extend([longitude, latitude]));
    map.fitBounds(bounds, { maxZoom: 15, padding: 48 });
  }
  const isCitizenMap = role === "user";
  const showUserToolbarActions = role === "user" && showModeControls && mode === "normal";
  const showPoliceToolbarActions = role === "police" && mode === "normal";
  const currentPoliceUsername = useMemo(
    () => user?.email || user?.id || "police-session",
    [user?.id, user?.email],
  );
  const canUseDirections = !isSupportMap && mode === "normal" && (role === "police" || (role === "user" && showModeControls));
  const crimeIncidents = useMemo(
    () => (isSupportMap ? [] : incidents.length ? incidents : crimeDataIncidents),
    [crimeDataIncidents, incidents, isSupportMap],
  );
  const markerIncidents = useMemo(
    () => {
      if (isSupportMap) {
        return incidents;
      }

      if (role === "police" && mode === "normal" && showPoliceReportsLayer) {
        return incidents;
      }

      if (role === "user" && mode === "normal") {
        return crimeIncidents;
      }

      return [];
    },
    [crimeIncidents, incidents, isSupportMap, mode, role, showPoliceReportsLayer],
  );
  const displayedFacilities = useMemo(() => limitFacilitiesForDisplay(facilities), [facilities]);
  const showFacilityLayer =
    !isSupportMap &&
    mode === "normal" &&
    showPoiInNormal &&
    (role !== "police" || showPoliceFacilitiesLayer);

  const crimeTypes = useMemo(
    () => Array.from(new Set(crimeIncidents.map(getIncidentType).filter(Boolean))),
    [crimeIncidents],
  );

  const filteredIncidents = useMemo(
    () =>
      crimeIncidents.filter(
        (incident) =>
          isIncidentInPeriod(incident, crimePeriod) &&
          (crimeType === "all" || getIncidentType(incident) === crimeType),
      ),
    [crimeIncidents, crimePeriod, crimeType],
  );

  // Latest view state, read when Mapbox reloads its style (theme switch) and every custom layer must be rebuilt.
  const styleStateRef = useRef({ activeRoute, canUseDirections, crimeView, filteredIncidents, mode, perspective, theme });
  useEffect(() => {
    styleStateRef.current = { activeRoute, canUseDirections, crimeView, filteredIncidents, mode, perspective, theme };
  });

  const startDirections = useCallback(async (target: DirectionsTarget) => {
    if (!canUseDirections) {
      return;
    }

    try {
      setRouteMessage("Đang lấy tuyến đường...");
      const origin = currentLocation || (await getBrowserLocation());
      setCurrentLocation(origin);
      const geometry = await fetchDirectionsRoute(origin, target.coordinates);
      setActiveRoute({ destination: target.coordinates, geometry, origin });
      setRouteMessage("");
    } catch {
      setRouteMessage("Không thể lấy chỉ đường từ vị trí hiện tại.");
    }
  }, [canUseDirections, currentLocation]);

  const startFacilityDirections = useCallback(
    (facility: FacilityMarker) => {
      void startDirections({ coordinates: facility.coordinates, label: facility.name });
    },
    [startDirections],
  );

  const startIncidentDirections = useCallback(
    (incident: Incident) => {
      const coordinates = getIncidentCoordinates(incident);
      if (coordinates) {
        void startDirections({ coordinates, label: getIncidentTitle(incident) });
      }
    },
    [startDirections],
  );

  const clearDirections = useCallback(() => {
    setActiveRoute(null);
    setRouteMessage("");
    routeLastLocationRef.current = null;
    const map = mapRef.current;
    if (map) {
      clearDirectionsLayers(map);
    }
  }, []);

  const focusNearestFacility = useCallback(
    async (type: FacilityType) => {
      const map = mapRef.current;
      if (!map) {
        return;
      }

      try {
        const origin = currentLocation || (await getBrowserLocation());
        setCurrentLocation(origin);
        const candidates = displayedFacilities
          .map((facility, index) => ({
            distance: calculateDistanceMeters(origin, facility.coordinates),
            facility,
            index,
          }))
          .filter((item) => item.facility.type === type)
          .sort((first, second) => first.distance - second.distance);
        const nearest = candidates[0];

        if (!nearest) {
          setRouteMessage("Không tìm thấy điểm phù hợp trên bản đồ.");
          return;
        }

        const camera = getCameraForPerspective(perspective);
        map.easeTo({
          bearing: camera.bearing,
          center: nearest.facility.coordinates,
          duration: 700,
          pitch: camera.pitch,
          zoom: Math.max(zoom, 15),
        });
        window.setTimeout(() => {
          facilityMapMarkersRef.current[nearest.index]?.togglePopup();
        }, 250);
      } catch {
        setRouteMessage("Không thể lấy vị trí hiện tại để tìm điểm gần nhất.");
      }
    },
    [currentLocation, displayedFacilities, perspective, zoom],
  );

  useEffect(() => {
    if (!defaultToCurrentLocation || !navigator.geolocation) {
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => setCurrentLocation([position.coords.longitude, position.coords.latitude]),
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 60000, timeout: 10000 },
    );
  }, [defaultToCurrentLocation]);

  useEffect(() => {
    if (!isSupportMap || !onIncidentsLoad) {
      onIncidentsLoad?.([]);
      return;
    }

    let isMounted = true;

    function loadSupportIncidents() {
      fetchSupportIncidents()
        .then((items) => {
          if (!isMounted) {
            return;
          }

          onIncidentsLoad?.(items);
        })
        .catch(() => undefined);
    }

    loadSupportIncidents();
    const intervalId = window.setInterval(loadSupportIncidents, 10000);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, [isSupportMap, onIncidentsLoad]);

  useEffect(() => {
    if (isSupportMap || incidents.length) {
      const timeoutId = window.setTimeout(() => setCrimeDataIncidents([]), 0);
      return () => window.clearTimeout(timeoutId);
    }

    let isMounted = true;

    function loadCrimeIncidents() {
      fetchCrimeIncidents()
        .then((items) => {
          if (isMounted) {
            setCrimeDataIncidents(items);
          }
        })
        .catch(() => undefined);
    }

    loadCrimeIncidents();
    const intervalId = window.setInterval(loadCrimeIncidents, 10000);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, [incidents.length, isSupportMap]);

  useEffect(() => {
    if (!mapContainerRef.current || !MAPBOX_TOKEN || mapRef.current) {
      return;
    }

    mapboxgl.accessToken = MAPBOX_TOKEN;

    const map = new mapboxgl.Map({
      antialias: true,
      bearing: 0,
      center,
      container: mapContainerRef.current,
      dragRotate: false,
      pitch: 0,
      pitchWithRotate: false,
      style: MAP_PALETTES[theme].style,
      touchZoomRotate: true,
      zoom,
    });

    mapRef.current = map;
    appliedThemeRef.current = theme;
    map.addControl(new mapboxgl.NavigationControl({ showCompass: true }), "top-right");

    let isMounted = true;

    let isFirstStyleLoad = true;

    // Fires on the first load and again after every setStyle (light/dark switch), which drops custom layers.
    map.on("style.load", () => {
      const state = styleStateRef.current;
      applyBaseMapPalette(map, state.theme);
      applyMapLighting(map, state.theme);
      ensureTerrainSource(map);
      add3DBuildings(map, state.theme);
      applyPerspectiveMode(map, state.perspective, state.theme, isFirstStyleLoad);

      if (boundaryRef.current) {
        addBoundaryLayer(map, boundaryRef.current, state.theme);
      } else if (isFirstStyleLoad) {
        fetchHoChiMinhBoundary()
          .then((boundary) => {
            boundaryRef.current = boundary;
            if (isMounted) {
              try {
                addBoundaryLayer(map, boundary, styleStateRef.current.theme);
              } catch {
                // A style reload is in progress; its style.load handler adds the cached boundary.
              }
            }
          })
          .catch(() => undefined);
      }

      if (!isSupportMap) {
        addCrimeLayers(map, buildCrimeGeoJson(state.filteredIncidents));
        updateCrimeView(map, state.mode, state.crimeView, isSupportMap);
      }

      if (!isFirstStyleLoad && state.canUseDirections && state.activeRoute) {
        ensureDirectionsLayers(map, state.activeRoute, state.theme);
      }

      isFirstStyleLoad = false;
    });

    if (!isSupportMap) {
      fetchHoChiMinhFacilities()
        .then((items) => {
          if (isMounted) {
            setFacilities(items);
          }
        })
        .catch(() => {
          if (isMounted) {
            setFacilities(fallbackFacilityMarkers);
          }
        });
    }

    const policeLocationMarkers = policeLocationMarkersRef.current;

    return () => {
      isMounted = false;
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      currentLocationMarkerRef.current?.remove();
      facilityMapMarkersRef.current.forEach((marker) => marker.remove());
      incidentMapMarkersRef.current.forEach((marker) => marker.remove());
      policeLocationMarkers.forEach((marker) => marker.remove());
      popupRef.current?.remove();
      miniMapRef.current?.remove();
      map.remove();
      mapRef.current = null;
      miniMapRef.current = null;
      currentLocationMarkerRef.current = null;
      hasCenteredOnCurrentLocationRef.current = false;
      facilityMapMarkersRef.current = [];
      incidentMapMarkersRef.current = [];
      policeLocationMarkers.clear();
      popupRef.current = null;
    };
    // Map initialization must run once per container lifecycle. Crime layers and perspective are updated by later effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, isSupportMap, zoom]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map || appliedThemeRef.current === theme) {
      return;
    }

    appliedThemeRef.current = theme;
    // diff: false forces a full reload so style.load fires and the handler above rebuilds custom layers.
    // Cast: the typings mark the font options required, but Mapbox fills them from the map when omitted.
    map.setStyle(MAP_PALETTES[theme].style, { diff: false } as Parameters<mapboxgl.Map["setStyle"]>[1]);
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    const applyUpdates = () => {
      const currentTheme = styleStateRef.current.theme;
      applyBaseMapPalette(map, currentTheme);
      applyMapLighting(map, currentTheme);
      add3DBuildings(map, currentTheme);
      applyPerspectiveMode(map, perspective, currentTheme);
    };

    if (map.isStyleLoaded()) {
      applyUpdates();
      return;
    }

    map.once("load", applyUpdates);
    return () => {
      map.off("load", applyUpdates);
    };
  }, [perspective]);

  useEffect(() => {
    const map = mapRef.current;
    const container = mapContainerRef.current;

    if (!map || !container) {
      return;
    }

    const resize = () => map.resize();
    resize();
    window.addEventListener("resize", resize);

    if (typeof ResizeObserver !== "undefined") {
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = new ResizeObserver(() => {
        map.resize();
      });
      resizeObserverRef.current.observe(container);
    }

    return () => {
      window.removeEventListener("resize", resize);
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
    };
  }, [className, variant]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    facilityMapMarkersRef.current.forEach((marker) => marker.remove());

    if (!showFacilityLayer) {
      facilityMapMarkersRef.current = [];
      return;
    }

    facilityMapMarkersRef.current = displayedFacilities.map((facility) => {
      const markerElement = createFacilityMarker(facility);
      const distanceMeters = currentLocation ? calculateDistanceMeters(currentLocation, facility.coordinates) : undefined;
      const popup = new mapboxgl.Popup({
        className: `map-dark-popup facility-popup-shell facility-popup-shell-${facility.type}`,
        closeButton: canUseDirections,
        maxWidth: "320px",
        offset: 28,
      }).setDOMContent(
        createFacilityPopup(facility, distanceMeters, canUseDirections ? startFacilityDirections : undefined),
      );
      const marker = new mapboxgl.Marker({ anchor: "bottom", element: markerElement })
        .setLngLat(facility.coordinates)
        .setPopup(popup)
        .addTo(map);

      if (!canUseDirections) {
        showPopupOnMarkerHover(marker);
      }
      return marker;
    });
  }, [canUseDirections, currentLocation, displayedFacilities, showFacilityLayer, startFacilityDirections]);

  useEffect(() => {
    if (!showPoliceLocations) return;

    let isMounted = true;
    let pending = false;

    async function loadPoliceLocations() {
      if (pending) return;
      pending = true;
      try {
        const locations = await fetchPoliceLocations();
        if (!Array.isArray(locations)) throw new Error("Invalid police location response");
        if (isMounted) {
          setPoliceLocations(locations);
          setLocationFeedState("ready");
        }
      } catch {
        if (isMounted && isOfficerTrackingMap) {
          setPoliceLocations([]);
          setLocationFeedState("unavailable");
        }
      } finally {
        pending = false;
      }
    }

    loadPoliceLocations();
    const intervalId = window.setInterval(loadPoliceLocations, 4000);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
    };
  }, [isOfficerTrackingMap, showPoliceLocations]);

  useEffect(() => {
    policeShiftStatusRef.current = policeShiftStatus;
  }, [policeShiftStatus]);

  useEffect(() => {
    if (role !== "police" || !navigator.geolocation) {
      return;
    }

    const username = currentPoliceUsername;
    const displayName = user?.name || user?.email || "Cảnh sát";
    let lastSentAt = 0;
    let hasSharedLocation = false;
    let latestPosition: GeolocationPosition | null = null;

    function sendPosition(position: GeolocationPosition, force = false) {
      latestPosition = position;
      onPolicePosition?.(position);
      const now = Date.now();
      if (!force && now - lastSentAt < 5000) {
        return;
      }

      lastSentAt = now;
      hasSharedLocation = true;
      setCurrentLocation([position.coords.longitude, position.coords.latitude]);
      void updatePoliceLocation({
        DisplayName: displayName,
        Latitude: position.coords.latitude,
        Longitude: position.coords.longitude,
        Status: getPoliceShiftLabel(policeShiftStatusRef.current),
        Username: username,
      })
        .then(() => fetchPoliceLocations().then(setPoliceLocations))
        .catch(() => undefined);
    }

    navigator.geolocation.getCurrentPosition(sendPosition, () => undefined, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 10000,
    });

    const watchId = navigator.geolocation.watchPosition(sendPosition, () => undefined, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 10000,
    });

    const heartbeatId = window.setInterval(() => {
      if (latestPosition) {
        sendPosition(latestPosition, true);
      }
    }, 8000);

    function handlePageExit() {
      if (hasSharedLocation) {
        sendEndPoliceShiftBeacon(username);
      }
    }

    window.addEventListener("pagehide", handlePageExit);
    window.addEventListener("beforeunload", handlePageExit);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(heartbeatId);
      window.removeEventListener("pagehide", handlePageExit);
      window.removeEventListener("beforeunload", handlePageExit);
      if (hasSharedLocation) {
        void endPoliceShift(username).catch(() => undefined);
      }
    };
  }, [currentPoliceUsername, role, user?.name, user?.email, onPolicePosition]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentLocation) return;

    const name = user?.name || "Cảnh sát";
    const content = role === "police" ? createOwnPolicePositionPopup(name, currentLocation, policeShiftStatus) : null;
    if (!currentLocationMarkerRef.current) {
      const popup = new mapboxgl.Popup(content
        ? { offset: 22, className: "police-position-popup", closeButton: false }
        : { offset: 18 });
      const marker = new mapboxgl.Marker({ element: createCurrentLocationMarker(currentLocationLabel, role) })
        .setLngLat(currentLocation)
        .setPopup(popup)
        .addTo(map);
      if (content) showPopupOnMarkerHover(marker, true);
      currentLocationMarkerRef.current = marker;
    }
    const marker = currentLocationMarkerRef.current.setLngLat(currentLocation);
    if (content) {
      marker.getElement().setAttribute("aria-label", `${currentLocationLabel}. ${getPoliceShiftLabel(policeShiftStatus)}`);
      marker.getPopup()?.setDOMContent(content);
    } else {
      marker.getPopup()?.setText(currentLocationLabel);
    }
  }, [currentLocation, currentLocationLabel, policeShiftStatus, role, user?.name]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentLocation) {
      return;
    }
    if (defaultToCurrentLocation && !hasCenteredOnCurrentLocationRef.current) {
      hasCenteredOnCurrentLocationRef.current = true;
      const camera = getCameraForPerspective(perspective);
      map.easeTo({
        bearing: camera.bearing,
        center: currentLocation,
        duration: 700,
        pitch: camera.pitch,
        zoom: Math.max(zoom, 14),
      });
    }
  }, [currentLocation, defaultToCurrentLocation, perspective, zoom]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !showPoliceLocations) {
      policeLocationMarkersRef.current.forEach((marker) => marker.remove());
      policeLocationMarkersRef.current.clear();
      return;
    }

    const nextUsernames = new Set<string>();

    visiblePoliceLocations.forEach((location) => {
      if (isPoliceMap && (location.username.toLowerCase() === currentPoliceUsername.toLowerCase()
        || location.username === user?.id)) {
        return;
      }

      nextUsernames.add(location.username);
      const coordinates: [number, number] = [location.longitude, location.latitude];
      const label = `${location.displayName}. ${location.status}`;
      const existingMarker = policeLocationMarkersRef.current.get(location.username);
      if (existingMarker) {
        existingMarker.setLngLat(coordinates);
        existingMarker.getElement().setAttribute("aria-label", label);
        existingMarker.getPopup()?.setDOMContent(createPoliceLocationPopup(location));
        return;
      }
      const marker = new mapboxgl.Marker({
        anchor: "center",
        element: createPoliceLocationMarker(label),
      })
        .setLngLat(coordinates)
        .setPopup(new mapboxgl.Popup({ offset: 20 }).setDOMContent(createPoliceLocationPopup(location)))
        .addTo(map);

      showPopupOnMarkerHover(marker);
      policeLocationMarkersRef.current.set(location.username, marker);
    });

    policeLocationMarkersRef.current.forEach((marker, username) => {
      if (!nextUsernames.has(username)) {
        marker.remove();
        policeLocationMarkersRef.current.delete(username);
      }
    });
  }, [currentPoliceUsername, isPoliceMap, showPoliceLocations, user?.id, visiblePoliceLocations]);
  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    incidentMapMarkersRef.current.forEach((marker) => marker.remove());

    if (!markerIncidents.length) {
      incidentMapMarkersRef.current = [];
      return;
    }

    const selectedId = selectedIncident ? getIncidentId(selectedIncident) : "";
    incidentMapMarkersRef.current = markerIncidents.flatMap((incident) => {
      const coordinates = getIncidentCoordinates(incident);

      if (!coordinates) {
        return [];
      }

      const marker = new mapboxgl.Marker({
        anchor: "bottom",
        element: createIncidentMarker(incident, getIncidentId(incident) === selectedId),
      })
        .setLngLat(coordinates)
        .setPopup(
          new mapboxgl.Popup({
            className: "map-dark-popup incident-popup-shell",
            maxWidth: "320px",
            offset: 28,
          }).setDOMContent(
            createIncidentPopup(incident, role === "police" && canUseDirections ? startIncidentDirections : undefined),
          ),
        )
        .addTo(map);

      marker.getElement().addEventListener("click", () => {
        if (isSupportMap) {
          onIncidentSelect?.(incident);
        }
      });

      return [marker];
    });
  }, [canUseDirections, isSupportMap, markerIncidents, mode, onIncidentSelect, role, selectedIncident, showPoliceReportsLayer, startIncidentDirections]);

  useEffect(() => {
    const map = mapRef.current;
    const incident = selectedIncident;
    const coordinates = incident ? getIncidentCoordinates(incident) : null;

    if (!isSupportMap || !map || !incident || !coordinates) {
      return;
    }

    map.easeTo({
      bearing: getCameraForPerspective(perspective).bearing,
      center: coordinates,
      duration: 700,
      pitch: getCameraForPerspective(perspective).pitch,
      zoom: Math.max(zoom, 15),
    });

    popupRef.current?.remove();
    popupRef.current = new mapboxgl.Popup({
      className: "map-dark-popup incident-popup-shell",
      maxWidth: "320px",
      offset: 28,
    })
      .setLngLat(coordinates)
      .setDOMContent(createIncidentPopup(incident))
      .addTo(map);
  }, [isSupportMap, perspective, selectedIncident, zoom]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded() || isSupportMap) {
      return;
    }

    add3DBuildings(map, styleStateRef.current.theme);
    addCrimeLayers(map, buildCrimeGeoJson(filteredIncidents));
    const source = map.getSource(CRIME_SOURCE_ID) as mapboxgl.GeoJSONSource | undefined;
    source?.setData(buildCrimeGeoJson(filteredIncidents));
    updateCrimeView(map, mode, crimeView, isSupportMap);
  }, [crimeView, filteredIncidents, isSupportMap, mode]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) {
      return;
    }

    updateCrimeView(map, mode, crimeView, isSupportMap);
  }, [crimeView, isSupportMap, mode]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    if (!canUseDirections || !activeRoute) {
      clearDirectionsLayers(map);
      return;
    }

    const drawRoute = () => {
      ensureDirectionsLayers(map, activeRoute, styleStateRef.current.theme);
      fitRouteBounds(map, activeRoute);
    };

    if (map.isStyleLoaded()) {
      drawRoute();
      return;
    }

    map.once("load", drawRoute);
    return () => {
      map.off("load", drawRoute);
    };
  }, [activeRoute, canUseDirections]);

  useEffect(() => {
    if (!activeRoute || !canUseDirections || !navigator.geolocation) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const nextLocation: [number, number] = [position.coords.longitude, position.coords.latitude];
        const previousLocation = routeLastLocationRef.current;
        setCurrentLocation(nextLocation);
        if (typeof position.coords.heading === "number" && Number.isFinite(position.coords.heading)) {
          setRouteHeading(position.coords.heading);
        } else if (previousLocation) {
          setRouteHeading(calculateBearing(previousLocation, nextLocation));
        }
        routeLastLocationRef.current = nextLocation;
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [activeRoute, canUseDirections]);

  useEffect(() => {
    if (!activeRoute || !canUseDirections || !miniMapContainerRef.current || !MAPBOX_TOKEN) {
      miniMapRef.current?.remove();
      miniMapRef.current = null;
      return;
    }

    mapboxgl.accessToken = MAPBOX_TOKEN;
    if (miniMapRef.current && miniMapThemeRef.current !== theme) {
      miniMapRef.current.remove();
      miniMapRef.current = null;
    }
    miniMapThemeRef.current = theme;
    const miniMap =
      miniMapRef.current ||
      new mapboxgl.Map({
        attributionControl: false,
        bearing: routeHeading,
        center: currentLocation || activeRoute.origin,
        container: miniMapContainerRef.current,
        interactive: false,
        pitch: 0,
        style: MAP_PALETTES[theme].style,
        zoom: 15,
      });

    miniMapRef.current = miniMap;

    const updateMiniMap = () => {
      applyBaseMapPalette(miniMap, theme);
      ensureDirectionsLayers(miniMap, activeRoute, theme);
      miniMap.easeTo({
        bearing: routeHeading,
        center: currentLocation || activeRoute.origin,
        duration: 450,
        pitch: 0,
        zoom: 15,
      });
    };

    if (miniMap.isStyleLoaded()) {
      updateMiniMap();
      return;
    }

    miniMap.once("load", updateMiniMap);
    return () => {
      miniMap.off("load", updateMiniMap);
    };
  }, [activeRoute, canUseDirections, currentLocation, routeHeading, theme]);

  useEffect(() => {
    const map = mapRef.current;

    if (!map) {
      return;
    }

    function handleClick(event: mapboxgl.MapMouseEvent) {
      if (isSupportMap || mode !== "crime" || !mapRef.current) {
        return;
      }

      const features = mapRef.current.queryRenderedFeatures(event.point, {
        layers: [CRIME_POINT_LAYER_ID],
      });
      const featureTitle = features[0]?.properties?.title;
      const incident = filteredIncidents.find((item) => getIncidentTitle(item) === featureTitle);

      if (!incident) {
        return;
      }

      popupRef.current?.remove();
      popupRef.current = new mapboxgl.Popup({
        className: "map-dark-popup incident-popup-shell",
        maxWidth: "320px",
        offset: 16,
      })
        .setLngLat(event.lngLat)
        .setDOMContent(createIncidentPopup(incident, undefined, { includeReporter: false }))
        .addTo(mapRef.current);
    }

    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [filteredIncidents, isSupportMap, mode]);

  return (
    <section className={`map-card map-card-${variant} map-wrapper ${isCitizenMap ? "map-card-citizen" : ""} ${className}`.trim()} id="map">
      <div className="section-heading map-heading">
        <div>
          <span className={isSupportMap ? "eyebrow support-icon-label" : isPoliceMap ? "eyebrow police-icon-label" : "eyebrow"}>
            {(isSupportMap || isPoliceMap) && <AdminIcon name="map" />} Bản đồ
          </span>
          <h2>{title}</h2>
          {isOfficerTrackingMap ? (
            <p className="support-officer-map-status" role="status">
              {locationFeedState === "loading" ? "Đang tải vị trí Công an…"
                : locationFeedState === "unavailable" ? "Chưa thể cập nhật vị trí. Hệ thống sẽ thử lại."
                : visiblePoliceLocations.length === 0 ? "Chưa có Công an nào đang chia sẻ vị trí."
                : `${visiblePoliceLocations.length} Công an đang chia sẻ vị trí`}
            </p>
          ) : null}
        </div>
      </div>

      {MAPBOX_TOKEN ? (
        <div className="map-stage">
          <div className="map-toolbar" aria-label="Map tools">
            <div
              className="map-perspective-controls"
              aria-label="Chế độ hiển thị bản đồ"
              role="group"
            >
              <button
                className={perspective === "2d" ? "is-active" : ""}
                type="button"
                onClick={() => setPerspective("2d")}
              >
                <AdminIcon name="map" />
                2D
              </button>
              <button
                className={perspective === "3d" ? "is-active" : ""}
                type="button"
                onClick={() => setPerspective("3d")}
              >
                <AdminIcon name={isCitizenMap ? "view" : "layers"} />
                3D
              </button>
            </div>

          {showUserToolbarActions ? (
            <div className="map-quick-search-controls" aria-label="Tìm nhanh điểm hỗ trợ gần nhất">
              <button type="button" onClick={() => void focusNearestFacility("police")}>
                <AdminIcon name="police" />
                Tìm C/A
              </button>
              <button type="button" onClick={() => void focusNearestFacility("hospital")}>
                <AdminIcon name="ambulance" />
                Tìm B/V
              </button>
            </div>
          ) : null}

          {isOfficerTrackingMap ? (
            <div className="map-quick-search-controls">
              <button type="button" disabled={visiblePoliceLocations.length === 0} onClick={fitPoliceLocations}>
                <AdminIcon name="mapPin" /> Xem tất cả vị trí
              </button>
            </div>
          ) : null}

          {showPoliceToolbarActions ? (
            <div className="police-layer-controls" aria-label="Bật tắt lớp bản đồ">
              <button
                className={showPoliceFacilitiesLayer ? "is-active" : ""}
                type="button"
                onClick={() => setShowPoliceFacilitiesLayer((current) => !current)}
              >
                <AdminIcon name="shield" /> Công An / Bệnh Viện
              </button>
              <button
                className={showPoliceReportsLayer ? "is-active" : ""}
                type="button"
                onClick={() => setShowPoliceReportsLayer((current) => !current)}
              >
                <AdminIcon name="file" /> Vụ án / báo cáo
              </button>
            </div>
          ) : null}

          </div>

          <div aria-label={title} className="mapbox-container map-container" ref={mapContainerRef} role="region" />
          {canUseDirections && activeRoute ? (
            <div className="directions-mini-map" aria-label="Bản đồ chỉ đường thu nhỏ">
              <div className="directions-mini-map-canvas" ref={miniMapContainerRef} />
              <button className="directions-clear-button" type="button" onClick={clearDirections}>
                {isPoliceMap && <AdminIcon name="close" />} Đóng
              </button>
            </div>
          ) : null}
          {canUseDirections && routeMessage ? <div className="directions-status">{routeMessage}</div> : null}
        </div>
      ) : (
        <div className="map-token-warning">
          <strong>Thiếu Mapbox token</strong>
          <span>Thêm VITE_MAPBOX_TOKEN vào file .env để tải bản đồ.</span>
        </div>
      )}

      {showModeControls ? (
        <div className="map-controls-footer">
          <div className="map-mode-controls" aria-label="Chế độ bản đồ">
            <button
              className={mode === "normal" ? "is-active" : ""}
              type="button"
              onClick={() => setMode("normal")}
            >
                {isCitizenMap ? <AdminIcon name="map" /> : null}
              Bản đồ thường
            </button>
            <button
              className={mode === "crime" ? "is-active" : ""}
              type="button"
              onClick={() => {
                clearDirections();
                setMode("crime");
              }}
            >
                {isCitizenMap ? <AdminIcon name="alert" /> : null}
              Vụ án
            </button>
          </div>

          <div className="crime-filters">
            <div className="crime-view-controls" aria-label="Kiểu hiển thị vụ án">
              <button
                className={crimeView === "heatmap" ? "is-active" : ""}
                disabled={mode !== "crime"}
                type="button"
                onClick={() => setCrimeView("heatmap")}
              >
                {isCitizenMap ? <AdminIcon name="activity" /> : null}
                Heatmap
              </button>
              <button
                className={crimeView === "point" ? "is-active" : ""}
                disabled={mode !== "crime"}
                type="button"
                onClick={() => setCrimeView("point")}
              >
                {isCitizenMap ? <AdminIcon name="mapPin" /> : null}
                Chấm
              </button>
            </div>
            <label>
              <span>Thời gian</span>
              <select
                disabled={mode !== "crime"}
                value={crimePeriod}
                onChange={(event) => setCrimePeriod(event.target.value as CrimePeriod)}
              >
                <option value="week">Tuần</option>
                <option value="month">Tháng</option>
                <option value="year">Năm</option>
              </select>
            </label>
            <label>
              <span>Loại tội phạm</span>
              <select
                disabled={mode !== "crime"}
                value={crimeType}
                onChange={(event) => setCrimeType(event.target.value)}
              >
                <option value="all">Tất cả</option>
                {crimeTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="map-footer-actions">
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                const camera = getCameraForPerspective(perspective);
                mapRef.current?.easeTo({
                  bearing: camera.bearing,
                  center: currentLocation || center,
                  duration: 700,
                  pitch: camera.pitch,
                  zoom: currentLocation ? Math.max(zoom, 14) : zoom,
                });
              }}
            >
              {isCitizenMap ? <AdminIcon name="mapPin" /> : null}
              Căn lại bản đồ
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default MapView;
