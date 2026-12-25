import { useEffect, useState } from "react";
import { distanceMeters, type TrafficCamera } from "../../../services/pursuitService";

// Anh camera tai lai sau moi RefreshSeconds giay (giong camera giao thong tren Zalo).
function LiveSnapshot({ camera }: { camera: TrafficCamera }) {
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (!camera.SnapshotUrl) return;
    const timer = window.setInterval(() => setTick(Date.now()), Math.max(2, camera.RefreshSeconds) * 1000);
    return () => window.clearInterval(timer);
  }, [camera.SnapshotUrl, camera.RefreshSeconds]);

  if (!camera.SnapshotUrl) {
    return (
      <div className="camera-placeholder">
        <span>📷</span>
        <small>Camera này chỉ xem được trên cổng chính thức</small>
        {camera.PageUrl ? <a className="pursuit-btn" href={camera.PageUrl} target="_blank" rel="noreferrer">Mở cổng camera</a> : null}
      </div>
    );
  }
  const blocked = window.location.protocol === "https:" && camera.SnapshotUrl.startsWith("http://");
  if (blocked) {
    return (
      <div className="camera-placeholder">
        <span>⚠️</span>
        <small>Link http:// bị trình duyệt chặn trên trang https. Dùng link https hoặc mở trực tiếp.</small>
        <a className="pursuit-btn" href={camera.SnapshotUrl} target="_blank" rel="noreferrer">Mở ảnh</a>
      </div>
    );
  }
  const sep = camera.SnapshotUrl.includes("?") ? "&" : "?";
  return <img src={`${camera.SnapshotUrl}${sep}t=${tick}`} alt={`Camera ${camera.Name}`} loading="lazy" />;
}

export default function CameraWall({ cameras, near }: { cameras: TrafficCamera[]; near: [number, number] | null }) {
  const sorted = near
    ? [...cameras].map((c) => ({ c, m: distanceMeters(near, [c.Latitude, c.Longitude]) })).sort((a, b) => a.m - b.m)
    : cameras.map((c) => ({ c, m: null as number | null }));
  return (
    <section className="pursuit-panel">
      <h3>Camera giao thông {near ? "gần đối tượng nhất" : ""}</h3>
      <p className="pursuit-muted">Ảnh tự tải lại theo chu kỳ. Camera công cộng của Sở GTVT TP.HCM chỉ mở được trên cổng chính thức; Admin có thể thêm link ảnh camera khác (ví dụ camera IoT của hệ thống).</p>
      <div className="camera-wall">
        {sorted.slice(0, 6).map(({ c, m }) => (
          <figure key={c.Id}>
            <LiveSnapshot camera={c} />
            <figcaption><strong>{c.Name}</strong><small>{m != null ? `cách ${m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`} · ` : ""}{c.SnapshotUrl ? `tải lại mỗi ${c.RefreshSeconds}s` : c.Source}</small></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
