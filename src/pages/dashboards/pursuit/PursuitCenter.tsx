import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminIcon from "../../../components/admin/AdminIcons";
import DashboardStatCards from "../../../components/common/DashboardStatCards";
import DashboardLayout from "../../../components/layout/DashboardLayout";
import { apiFetch } from "../../../services/api";
import {
  compassLabel, createDispatch, createPursuit, distanceMeters, fetchRoute, getCameras, getPoliceUnits,
  getPursuits, getSightings, getWantedPublic, photoUrl, projectPoint, reviewSighting, updateDispatch, updatePursuit,
  dispatchLabels, type PoliceUnit, type PursuitCase, type Sighting, type TrafficCamera, type WantedPerson,
} from "../../../services/pursuitService";
import { watchPursuits } from "../../../services/supportRealtime";
import type { Incident } from "../../../types/incident";
import { getIncidentCreatedAt } from "../../../types/incident";
import { SUPPORT_TAB_PATHS } from "../../../utils/constants";
import CameraWall from "./CameraWall";
import CrimeByHour from "./CrimeByHour";
import PursuitMap, { type RouteLine } from "./PursuitMap";
import WantedManager from "./WantedManager";
import "./pursuit.css";

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "–");
const ago = (iso: string | null) => {
  if (!iso) return "chưa có";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return minutes < 1 ? "vừa xong" : minutes < 60 ? `${minutes} phút trước` : `${Math.round(minutes / 60)} giờ trước`;
};
const km = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

// Tin tu camera nhan dien mat: dat anh goc trong ho so canh anh camera de can bo doi chieu.
function FaceReference({ wanted }: { wanted?: WantedPerson }) {
  if (!wanted) return null;
  return (
    <span className="face-reference">
      {wanted.PhotoUrl ? <img src={photoUrl(wanted.PhotoUrl)!} alt={`Ảnh hồ sơ ${wanted.FullName}`} /> : null}
      <small>Ảnh hồ sơ: {wanted.FullName}</small>
    </span>
  );
}

export default function PursuitCenter({ role }: { role: "admin" | "support" }) {
  const navigate = useNavigate();
  const [cases, setCases] = useState<PursuitCase[]>([]);
  const [pending, setPending] = useState<Sighting[]>([]);
  const [cameras, setCameras] = useState<TrafficCamera[]>([]);
  const [units, setUnits] = useState<PoliceUnit[]>([]);
  const [wanted, setWanted] = useState<WantedPerson[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [target, setTarget] = useState<[number, number] | null>(null);
  const [routes, setRoutes] = useState<RouteLine[]>([]);
  const [eta, setEta] = useState<Record<string, { seconds: number; meters: number; approximate: boolean }>>({});
  const [focusSighting, setFocusSighting] = useState<Sighting | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [newCase, setNewCase] = useState({ wantedId: "", title: "", description: "" });

  const load = useCallback(async () => {
    try {
      const [c, p, u] = await Promise.all([getPursuits(), getSightings("pending"), getPoliceUnits().catch(() => [])]);
      setCases(c);
      setPending(p);
      setUnits(u);
      setSelectedId((current) => (current && c.some((x) => x.Id === current) ? current : c[0]?.Id ?? null));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không tải được dữ liệu truy bắt.");
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    getCameras().then(setCameras).catch(() => undefined);
    getWantedPublic().then(setWanted).catch(() => undefined);
    apiFetch<Incident[]>("/api/incidents").then((items) => setIncidents(Array.isArray(items) ? items : [])).catch(() => undefined);
    const stop = watchPursuits(() => void load());
    const unitTimer = window.setInterval(() => getPoliceUnits().then(setUnits).catch(() => undefined), 10000);
    return () => { window.clearTimeout(first); stop(); window.clearInterval(unitTimer); };
  }, [load]);

  const pursuit = cases.find((c) => c.Id === selectedId) ?? null;
  const last: [number, number] | null = pursuit?.LastLatitude != null && pursuit.LastLongitude != null
    ? [pursuit.LastLatitude, pursuit.LastLongitude] : null;
  // Diem chan goi y: 600m phia truoc theo huong chay, neu chua co huong thi la vi tri cuoi.
  const suggested = last && pursuit?.LastHeading != null ? projectPoint(last, pursuit.LastHeading, 600) : last;
  const effectiveTarget = target ?? suggested;
  const activeDispatches = useMemo(
    () => (pursuit?.Dispatches ?? []).filter((d) => d.Status === "assigned" || d.Status === "en_route"),
    [pursuit],
  );
  const dispatchKey = activeDispatches.map((d) => d.Id).join(",");
  const casePending = pending.filter((s) => !s.CaseId || s.CaseId === selectedId);

  // Tinh tuyen duong cho cac don vi dang duoc dieu phoi.
  useEffect(() => {
    let cancelled = false;
    async function run() {
      const lines: RouteLine[] = [];
      const times: typeof eta = {};
      for (const d of activeDispatches) {
        const unit = units.find((u) => u.Username.toLowerCase() === d.PoliceUsername.toLowerCase());
        if (!unit) continue;
        const route = await fetchRoute([unit.Latitude, unit.Longitude], [d.TargetLatitude, d.TargetLongitude]);
        lines.push({ dispatchId: d.Id, points: route.points });
        times[d.Id] = route;
      }
      if (!cancelled) { setRoutes(lines); setEta(times); }
    }
    void run();
    const timer = window.setInterval(() => void run(), 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatchKey, units.length]);

  const rankedUnits = useMemo(() => {
    if (!effectiveTarget) return units.map((u) => ({ unit: u, meters: null as number | null }));
    return units
      .map((u) => ({ unit: u, meters: distanceMeters([u.Latitude, u.Longitude], effectiveTarget) }))
      .sort((a, b) => (a.meters ?? 0) - (b.meters ?? 0));
  }, [units, effectiveTarget]);

  async function act(task: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage("");
    try { await task(); setMessage(done); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Thao tác thất bại."); }
    finally { setBusy(false); }
  }

  // Xac nhan tin: tin co gan doi tuong (vd camera nhan dien mat) vao vu dang mo cua doi tuong do,
  // chua co vu thi tu mo vu moi, de diem camera chup thay thanh diem dau cua duong chay.
  async function confirmSighting(s: Sighting) {
    let caseId = s.CaseId ?? (s.WantedPersonId ? cases.find((c) => c.WantedPersonId === s.WantedPersonId)?.Id : undefined) ?? undefined;
    if (!caseId && s.WantedPersonId) {
      const person = wanted.find((w) => w.Id === s.WantedPersonId);
      const created = await createPursuit({
        WantedPersonId: s.WantedPersonId,
        Title: person ? `Truy bắt ${person.FullName}` : undefined,
        Description: s.Mode === "face" ? `Mở từ tin camera nhận diện mặt lúc ${time(s.CreatedAt)}.` : undefined,
      });
      caseId = created.Id;
    }
    caseId ??= pursuit?.Id;
    if (!caseId) throw new Error("Chưa có vụ truy bắt nào đang mở để gắn tin này.");
    await reviewSighting(s.Id, "confirmed", caseId);
    setSelectedId(caseId);
  }

  const confirmed = pursuit?.Sightings.filter((s) => s.Status === "confirmed") ?? [];
  const stats = [
    { icon: "flame" as const, label: "Vụ đang truy bắt", note: "Đang mở", tone: "red" as const, value: cases.length },
    { icon: "bell" as const, label: "Tin chờ xác minh", note: "Người dân gửi", tone: "orange" as const, value: pending.length },
    { icon: "police" as const, label: "Cán bộ trực tuyến", note: "Đang chia sẻ GPS", tone: "green" as const, value: units.length },
    { icon: "camera" as const, label: "Camera giao thông", note: "Trên bản đồ", tone: "blue" as const, value: cameras.length },
  ];

  return (
    <DashboardLayout role={role} activeSupportTab={role === "support" ? "pursuit" : undefined}
      onSupportTabChange={role === "support" ? (tab) => navigate(SUPPORT_TAB_PATHS[tab]) : undefined}>
      <div className="pursuit-center">
        <section className="page-title pursuit-heading">
          <p className="eyebrow"><AdminIcon name="shield" /> {role === "admin" ? "Quản trị" : "Hỗ trợ"} / Truy bắt nhanh</p>
          <h2>Trung tâm truy bắt nhanh</h2>
          <span>Người dân gửi ảnh và vị trí đối tượng như một camera di động. Cán bộ xác minh, theo dõi hướng chạy và điều phối đơn vị chặn đầu.</span>
        </section>

        <DashboardStatCards ariaLabel="Thống kê truy bắt" stats={stats} />
        {message ? <p className="pursuit-message" role="status">{message}</p> : null}

        <div className="pursuit-grid">
          <aside className="pursuit-panel pursuit-cases">
            <h3>Vụ truy bắt</h3>
            {cases.length === 0 ? <p className="pursuit-muted">Chưa có vụ nào đang mở.</p> : null}
            <ul>
              {cases.map((c) => (
                <li key={c.Id}>
                  <button type="button" className={c.Id === selectedId ? "is-active" : ""} onClick={() => { setSelectedId(c.Id); setTarget(null); }}>
                    <strong>{c.Title}</strong>
                    <small>Thấy lần cuối: {ago(c.LastSeenAt)} · {c.Sightings.filter((s) => s.Status === "confirmed").length} điểm</small>
                  </button>
                </li>
              ))}
            </ul>
            <details className="pursuit-new">
              <summary><AdminIcon name="plus" /> Mở vụ truy bắt mới</summary>
              <label>Đối tượng truy nã
                <select value={newCase.wantedId} onChange={(e) => setNewCase({ ...newCase, wantedId: e.target.value })}>
                  <option value="">— Không gắn (chỉ mô tả) —</option>
                  {wanted.map((w) => <option key={w.Id} value={w.Id}>{w.FullName}{w.IsSample ? " · mẫu" : ""}</option>)}
                </select>
              </label>
              <label>Tên vụ<input value={newCase.title} placeholder="VD: Truy bắt đối tượng cướp giật" onChange={(e) => setNewCase({ ...newCase, title: e.target.value })} /></label>
              <label>Mô tả<textarea rows={2} value={newCase.description} placeholder="Đặc điểm, phương tiện, biển số…" onChange={(e) => setNewCase({ ...newCase, description: e.target.value })} /></label>
              <button type="button" className="pursuit-btn primary" disabled={busy || (!newCase.title.trim() && !newCase.wantedId)}
                onClick={() => act(async () => {
                  const created = await createPursuit({ Title: newCase.title, Description: newCase.description, WantedPersonId: newCase.wantedId || null });
                  setSelectedId(created.Id);
                  setNewCase({ wantedId: "", title: "", description: "" });
                }, "Đã mở vụ truy bắt. Người dân sẽ thấy vụ này sau khi có điểm được xác nhận.")}>Mở vụ</button>
            </details>
          </aside>

          <section className="pursuit-panel pursuit-map-panel">
            <header>
              <div>
                <h3>{pursuit?.Title ?? "Bản đồ truy bắt"}</h3>
                <p className="pursuit-muted">
                  {last ? <>Thấy lần cuối {time(pursuit!.LastSeenAt)} ({ago(pursuit!.LastSeenAt)}){pursuit!.LastHeading != null ? <> · chạy hướng <b>{compassLabel(pursuit!.LastHeading)}</b></> : null}</> : "Chưa có điểm được xác nhận."}
                </p>
              </div>
              {pursuit ? (
                <button type="button" className="pursuit-btn" disabled={busy}
                  onClick={() => act(() => updatePursuit(pursuit.Id, { Status: "closed" }), "Đã kết thúc vụ truy bắt.")}>Kết thúc vụ</button>
              ) : null}
            </header>
            <PursuitMap pursuit={pursuit} pending={casePending} cameras={cameras} units={units} routes={routes}
              target={target} onPickTarget={setTarget} onSelectSighting={setFocusSighting} />
            <ul className="pursuit-legend">
              <li><i style={{ background: "#dc2626" }} /> Đường chạy đã xác nhận</li>
              <li><i style={{ background: "#f97316" }} /> Hướng dự đoán</li>
              <li><i style={{ background: "#f59e0b" }} /> Tin chờ xác minh</li>
              <li>🚓 Cán bộ · ⛔ Điểm chặn · 📷 Camera</li>
              <li className="pursuit-muted">Bấm lên bản đồ để chọn điểm chặn.</li>
            </ul>
            {pursuit?.WantedPerson ? (
              <div className="pursuit-suspect">
                <strong>{pursuit.WantedPerson.FullName}</strong>
                <span>{pursuit.WantedPerson.Crime}</span>
                <small>{pursuit.WantedPerson.Features}</small>
                {pursuit.WantedPerson.IsSample ? <em>Dữ liệu mẫu</em> : null}
              </div>
            ) : null}
          </section>

          <aside className="pursuit-side">
            <section className="pursuit-panel">
              <h3>Tin chờ xác minh (người dân, camera) <span className="pursuit-count">{casePending.length}</span></h3>
              <p className="pursuit-muted">Tin chưa xác minh có thể nhầm người. Chỉ điểm đã xác nhận mới hiện cho người dân.</p>
              {casePending.length === 0 ? <p className="pursuit-muted">Không có tin mới.</p> : null}
              <ul className="pursuit-sightings">
                {casePending.slice(0, 8).map((s) => (
                  <li key={s.Id} className={focusSighting?.Id === s.Id ? "is-focus" : ""}>
                    {s.PhotoUrl ? <a href={photoUrl(s.PhotoUrl)!} target="_blank" rel="noreferrer"><img src={photoUrl(s.PhotoUrl)!} alt="Ảnh người dân gửi" /></a> : <span className="pursuit-nophoto">Không ảnh</span>}
                    <div>
                      <strong>{time(s.CreatedAt)} · {s.Mode === "follow" ? "Bám theo" : s.Mode === "face" ? "Camera nhận diện mặt" : "Chụp ảnh"}</strong>
                      {s.Mode === "face" ? <FaceReference wanted={wanted.find((w) => w.Id === s.WantedPersonId)} /> : null}
                      <small>{s.ReporterName} · {s.Direction || compassLabel(s.HeadingDegrees) || "chưa rõ hướng"}{s.AccuracyMeters ? ` · ±${Math.round(s.AccuracyMeters)}m` : ""}</small>
                      {s.Note ? <small>{s.Note}</small> : null}
                      <div className="pursuit-actions">
                        <button type="button" className="pursuit-btn primary" disabled={busy || (!pursuit && !s.WantedPersonId)}
                          onClick={() => act(() => confirmSighting(s), "Đã xác nhận, đường chạy đã cập nhật.")}>Xác nhận</button>
                        <button type="button" className="pursuit-btn" disabled={busy}
                          onClick={() => act(() => reviewSighting(s.Id, "rejected"), "Đã loại tin.")}>Loại</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="pursuit-panel">
              <h3>Điều phối đơn vị</h3>
              <p className="pursuit-muted">
                {effectiveTarget
                  ? <>Điểm chặn: {target ? "chọn trên bản đồ" : "gợi ý 600 m phía trước hướng chạy"} ({effectiveTarget[0].toFixed(4)}, {effectiveTarget[1].toFixed(4)})</>
                  : "Bấm bản đồ để chọn điểm chặn."}
              </p>
              {units.length === 0 ? <p className="pursuit-muted">Chưa có cán bộ nào đang chia sẻ vị trí (cần mở ca trực trên app).</p> : null}
              <ul className="pursuit-units">
                {rankedUnits.slice(0, 6).map(({ unit, meters }) => {
                  const assigned = activeDispatches.some((d) => d.PoliceUsername.toLowerCase() === unit.Username.toLowerCase());
                  return (
                    <li key={unit.Username}>
                      <div><strong>{unit.DisplayName}</strong><small>{unit.District} · {meters != null ? `cách ${km(meters)}` : unit.Status}</small></div>
                      <button type="button" className="pursuit-btn primary" disabled={busy || !pursuit || !effectiveTarget}
                        onClick={() => act(() => createDispatch(pursuit!.Id, {
                          PoliceUsername: unit.Username, PoliceName: unit.DisplayName,
                          TargetLatitude: effectiveTarget![0], TargetLongitude: effectiveTarget![1],
                          Note: `Chặn đầu hướng ${compassLabel(pursuit!.LastHeading) || "đối tượng"}`,
                        }), `Đã giao lệnh cho ${unit.DisplayName}.`)}>{assigned ? "Giao lại" : "Điều phối"}</button>
                    </li>
                  );
                })}
              </ul>
              {activeDispatches.length ? <h4>Đang thực hiện</h4> : null}
              <ul className="pursuit-units">
                {activeDispatches.map((d) => (
                  <li key={d.Id}>
                    <div>
                      <strong>{d.PoliceName} · {dispatchLabels[d.Status]}</strong>
                      <small>{eta[d.Id] ? `${km(eta[d.Id].meters)} · khoảng ${Math.max(1, Math.round(eta[d.Id].seconds / 60))} phút${eta[d.Id].approximate ? " (ước tính)" : ""}` : "Chờ vị trí cán bộ"}</small>
                    </div>
                    <button type="button" className="pursuit-btn" disabled={busy} onClick={() => act(() => updateDispatch(d.Id, "cancelled"), "Đã hủy lệnh.")}>Hủy</button>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>

        <CameraWall cameras={cameras} near={last} />
        <CrimeByHour hours={incidents.map(getIncidentCreatedAt).filter(Boolean)} />
        <WantedManager role={role} onChanged={() => { getWantedPublic().then(setWanted).catch(() => undefined); getCameras().then(setCameras).catch(() => undefined); }} />
        {confirmed.length === 0 && pursuit ? <p className="pursuit-muted">Gợi ý: trên app, người dân bấm “Báo thấy đối tượng” để gửi ảnh và vị trí.</p> : null}
      </div>
    </DashboardLayout>
  );
}
