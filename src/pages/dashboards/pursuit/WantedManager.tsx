import { useEffect, useState } from "react";
import {
  dangerLabels, deleteCamera, deleteWanted, getCameras, getWantedAdmin, saveCamera, saveWanted,
  type DangerLevel, type WantedPerson,
} from "../../../services/pursuitService";

const emptyWanted = { FullName: "", Alias: "", BirthYear: "", Gender: "Nam", Crime: "", DangerLevel: "thuong" as DangerLevel, Features: "", LastKnownArea: "", PhotoUrl: "", SourceNote: "" };
const emptyCamera = { Name: "", Latitude: "", Longitude: "", SnapshotUrl: "", PageUrl: "", RefreshSeconds: "10", Source: "" };

// Admin quan ly danh sach truy na (chi nhap tu thong bao chinh thuc) va camera.
export default function WantedManager({ onChanged }: { onChanged: () => void }) {
  const [items, setItems] = useState<WantedPerson[]>([]);
  const [form, setForm] = useState(emptyWanted);
  const [camera, setCamera] = useState(emptyCamera);
  const [message, setMessage] = useState("");

  const reload = () => getWantedAdmin().then(setItems).catch((e) => setMessage(String(e?.message ?? e)));
  useEffect(() => { void reload(); }, []);

  async function run(task: () => Promise<unknown>, done: string) {
    setMessage("");
    try { await task(); setMessage(done); await reload(); onChanged(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Thao tác thất bại."); }
  }

  return (
    <section className="pursuit-panel pursuit-admin">
      <h3>Quản lý danh sách truy nã và camera</h3>
      <p className="pursuit-muted">Chỉ nhập đối tượng từ thông báo truy nã chính thức của cơ quan Công an và ghi rõ nguồn. Mục đánh dấu “mẫu” chỉ để trình diễn.</p>
      {message ? <p className="pursuit-message">{message}</p> : null}
      <div className="pursuit-admin-grid">
        <div>
          <table className="pursuit-table">
            <thead><tr><th>Họ tên</th><th>Tội danh</th><th>Mức độ</th><th /></tr></thead>
            <tbody>
              {items.map((w) => (
                <tr key={w.Id}>
                  <td>{w.FullName}{w.IsSample ? <em className="tag-sample">mẫu</em> : null}{!w.IsActive ? <em className="tag-sample">ẩn</em> : null}</td>
                  <td>{w.Crime}</td>
                  <td>{dangerLabels[w.DangerLevel]}</td>
                  <td><button type="button" className="pursuit-btn" onClick={() => run(() => deleteWanted(w.Id), "Đã xóa.")}>Xóa</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="pursuit-form" onSubmit={(e) => { e.preventDefault(); void run(() => saveWanted({
          ...form, BirthYear: form.BirthYear ? Number(form.BirthYear) : null, PhotoUrl: form.PhotoUrl || null, IsActive: true, IsSample: false,
        }).then(() => setForm(emptyWanted)), "Đã thêm đối tượng truy nã."); }}>
          <h4>Thêm đối tượng truy nã</h4>
          <input required placeholder="Họ tên" value={form.FullName} onChange={(e) => setForm({ ...form, FullName: e.target.value })} />
          <div className="pursuit-row">
            <input placeholder="Tên gọi khác" value={form.Alias} onChange={(e) => setForm({ ...form, Alias: e.target.value })} />
            <input placeholder="Năm sinh" inputMode="numeric" value={form.BirthYear} onChange={(e) => setForm({ ...form, BirthYear: e.target.value })} />
          </div>
          <div className="pursuit-row">
            <select value={form.Gender} onChange={(e) => setForm({ ...form, Gender: e.target.value })}><option>Nam</option><option>Nữ</option></select>
            <select value={form.DangerLevel} onChange={(e) => setForm({ ...form, DangerLevel: e.target.value as DangerLevel })}>
              {Object.entries(dangerLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <input placeholder="Tội danh" value={form.Crime} onChange={(e) => setForm({ ...form, Crime: e.target.value })} />
          <textarea rows={2} placeholder="Đặc điểm nhận dạng" value={form.Features} onChange={(e) => setForm({ ...form, Features: e.target.value })} />
          <input placeholder="Nơi ở / khu vực cuối" value={form.LastKnownArea} onChange={(e) => setForm({ ...form, LastKnownArea: e.target.value })} />
          <input placeholder="Link ảnh (https://, từ thông báo chính thức)" value={form.PhotoUrl} onChange={(e) => setForm({ ...form, PhotoUrl: e.target.value })} />
          <input required placeholder="Nguồn (số quyết định truy nã, cơ quan ra quyết định)" value={form.SourceNote} onChange={(e) => setForm({ ...form, SourceNote: e.target.value })} />
          <button className="pursuit-btn primary" type="submit">Thêm</button>
        </form>
        <form className="pursuit-form" onSubmit={(e) => { e.preventDefault(); void run(() => saveCamera({
          Name: camera.Name, Latitude: Number(camera.Latitude), Longitude: Number(camera.Longitude),
          SnapshotUrl: camera.SnapshotUrl || null, PageUrl: camera.PageUrl || null,
          RefreshSeconds: Number(camera.RefreshSeconds) || 10, Source: camera.Source,
        }).then(() => setCamera(emptyCamera)), "Đã thêm camera."); }}>
          <h4>Thêm camera</h4>
          <input required placeholder="Tên (VD: Điện Biên Phủ - Hàng Xanh)" value={camera.Name} onChange={(e) => setCamera({ ...camera, Name: e.target.value })} />
          <div className="pursuit-row">
            <input required placeholder="Vĩ độ" value={camera.Latitude} onChange={(e) => setCamera({ ...camera, Latitude: e.target.value })} />
            <input required placeholder="Kinh độ" value={camera.Longitude} onChange={(e) => setCamera({ ...camera, Longitude: e.target.value })} />
          </div>
          <input placeholder="Link ảnh chụp (tải lại theo chu kỳ)" value={camera.SnapshotUrl} onChange={(e) => setCamera({ ...camera, SnapshotUrl: e.target.value })} />
          <input placeholder="Link trang xem camera" value={camera.PageUrl} onChange={(e) => setCamera({ ...camera, PageUrl: e.target.value })} />
          <div className="pursuit-row">
            <input placeholder="Tải lại mỗi (giây)" value={camera.RefreshSeconds} onChange={(e) => setCamera({ ...camera, RefreshSeconds: e.target.value })} />
            <input placeholder="Nguồn" value={camera.Source} onChange={(e) => setCamera({ ...camera, Source: e.target.value })} />
          </div>
          <button className="pursuit-btn primary" type="submit">Thêm camera</button>
          <CameraList onDelete={(id) => run(() => deleteCamera(id), "Đã xóa camera.")} />
        </form>
      </div>
    </section>
  );
}

function CameraList({ onDelete }: { onDelete: (id: string) => void }) {
  const [cams, setCams] = useState<{ Id: string; Name: string }[]>([]);
  useEffect(() => { getCameras().then(setCams).catch(() => undefined); }, []);
  if (!cams.length) return null;
  return (
    <details><summary>{cams.length} camera hiện có</summary>
      <ul className="pursuit-camlist">{cams.map((c) => <li key={c.Id}>{c.Name}<button type="button" className="pursuit-btn" onClick={() => { onDelete(c.Id); setCams((x) => x.filter((y) => y.Id !== c.Id)); }}>Xóa</button></li>)}</ul>
    </details>
  );
}
