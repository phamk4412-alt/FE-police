import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { getAuthToken } from "../auth/authToken";
import { API_URL } from "./api";

// The existing hub is the notification source; REST remains authoritative.
function watchIncidentFeed(
  refresh: () => void,
  events: string[],
  fallbackInterval: number,
  onEvent?: (eventName: string, payload?: unknown) => void,
) {
  let disposed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const connection = new HubConnectionBuilder()
    .withUrl(`${API_URL}/hubs/incidents`, { accessTokenFactory: () => getAuthToken() || "" })
    .withAutomaticReconnect().configureLogging(LogLevel.Error).build();
  for (const event of events) {
    connection.on(event, (payload?: unknown) => {
      if (disposed) return;
      onEvent?.(event, payload);
      refresh();
    });
  }
  connection.onreconnected(refresh);
  async function start() {
    if (disposed) return;
    try { await connection.start(); if (!disposed) refresh(); }
    catch { if (!disposed) retry = setTimeout(() => void start(), 5000); }
  }
  connection.onclose(() => { if (!disposed) retry = setTimeout(() => void start(), 5000); });
  void start();
  // Also catch up while the realtime transport is unavailable and on tab resume.
  const fallback = fallbackInterval ? setInterval(refresh, fallbackInterval) : undefined;
  const visible = () => { if (document.visibilityState === "visible") refresh(); };
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("online", refresh);
  return () => { disposed = true; clearTimeout(retry); clearInterval(fallback); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", refresh); void connection.stop(); };
}

export function watchSupportReports(refresh: () => void) { return watchIncidentFeed(refresh, ["SupportReportsChanged"], 30000); }
export function watchPoliceReports(refresh: () => void, onEvent?: (eventName: string, payload?: unknown) => void) {
  return watchIncidentFeed(
    refresh,
    ["IncidentCreated", "IncidentUpdated", "IncidentDeleted", "PriorityDispatchAssigned", "PriorityDispatchExpanded", "PriorityDispatchClosed"],
    0,
    onEvent,
  );
}
export function watchPursuits(refresh: () => void) { return watchIncidentFeed(refresh, ["PursuitSightingCreated", "PursuitChanged", "PursuitDispatchCreated"], 15000); }
export function watchPublicIncidents(refresh: () => void) { return watchIncidentFeed(refresh, ["PublicIncidentsChanged"], 0); }
