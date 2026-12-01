import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { getAuthToken } from "../auth/authToken";
import { API_URL } from "./api";

// The existing hub is the notification source; REST remains authoritative.
export function watchSupportReports(refresh: () => void) {
  let disposed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const connection = new HubConnectionBuilder()
    .withUrl(`${API_URL}/hubs/incidents`, { accessTokenFactory: () => getAuthToken() || "" })
    .withAutomaticReconnect().configureLogging(LogLevel.Error).build();
  connection.on("SupportReportsChanged", refresh);
  connection.onreconnected(refresh);
  async function start() {
    if (disposed) return;
    try { await connection.start(); if (!disposed) refresh(); }
    catch { if (!disposed) retry = setTimeout(() => void start(), 5000); }
  }
  connection.onclose(() => { if (!disposed) retry = setTimeout(() => void start(), 5000); });
  void start();
  // Also catch up while the realtime transport is unavailable and on tab resume.
  const fallback = setInterval(refresh, 30000);
  const visible = () => { if (document.visibilityState === "visible") refresh(); };
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("online", refresh);
  return () => { disposed = true; clearTimeout(retry); clearInterval(fallback); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", refresh); void connection.stop(); };
}
