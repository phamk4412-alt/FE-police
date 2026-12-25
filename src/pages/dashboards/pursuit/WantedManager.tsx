import { useEffect, useRef, useState } from "react";
import {
  dangerLabels, deleteCamera, deleteWanted, faceMatch, getCameras, getWantedAdmin, photoUrl, saveCamera, saveWanted,
  uploadWantedPhoto, type DangerLevel, type FaceMatchResult, type WantedPerson,
} from "../../../services/pursuitService";

const emptyWanted = { FullName: "", Alias: "", BirthYear: "", Gender: "Nam", Crime: "", DangerLevel: "thuong" as DangerLevel, Features: "", LastKnownArea: "", PhotoUrl: "", SourceNote: "" };
const emptyCamera = { Name: "", Latitude: "", Longitude: "", SnapshotUrl: "", PageUrl: "", RefreshSeconds: "10", Source: "" };

// Admin va Ho tro cap nhat danh sach truy na (them, sua, an, xoa, tai anh khuon mat).
// Camera giao thong van chi Admin them duoc.
export default function WantedManager({ role, onChanged }: { role: "admin" | "support"; onChanged: () => void }) {
  const [items, setItems] = useState<WantedPerson[]>([]);
  const [form, setForm] = useState(emptyWanted);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formPhoto, setFormPhoto] = useState<File | null>(null);
  const [camera, setCamera] = useState(emptyCamera);
  const [message, setMessage] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const rowPhotoTarget = useRef<string | null>(null);
  const rowPhotoInput = useRef<HTMLInputElement>(null);

  const reload = () => getWantedAdmin().then(setItems).catch((e) => setMessage(String(e?.message ?? e)));
  useEffect(() => { void reload(); }, []);

  async function run(task: () => Promise<unknown>, done: string) {
    setMessage("");
    try {
      const extra = await task();
      setMessage(typeof extra === "string" && extra ? `${done} ${extra}` : done);
      await reload();
      onChanged();
    }
    catch (error) { setMessage(error instanceof Error ? error.message : "Thao tác thất bại."); }
  }

  function startEdit(w: WantedPerson) {
    setEditingId(w.Id);
    setFormPhoto(null);
    setForm({
      FullName: w.FullName, Alias: w.Alias, BirthYear: w.BirthYear ? String(w.BirthYear) : "", Gender: w.Gender || "Nam",
      Crime: w.Crime, DangerLevel: w.DangerLevel, Features: w.Features, LastKnownArea: w.LastKnownArea,
      // Anh da tai len giu nguyen (gui lai link co chu ky, may chu tu bo phan chu ky).
      PhotoUrl: w.PhotoUrl ?? "", SourceNote: w.SourceNote,
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyWanted);
    setFormPhoto(null);
    if (photoInput.current) photoInput.current.value = "";
  }

  async function submitWanted() {
    const current = editingId ? items.find((w) => w.Id === editingId) : undefined;
    const saved = await saveWanted({
      ...form,
      BirthYear: form.BirthYear ? Number(form.BirthYear) : null,
      PhotoUrl: form.PhotoUrl || null,
      IsActive: current?.IsActive ?? true,
      IsSample: current?.IsSample ?? false,
    }, editingId ?? undefined);
    let note = "";
    if (formPhoto) {
      const uploaded = await uploadWantedPhoto(saved.Id, formPhoto);
      note = uploaded.faceWarning ?? (uploaded.faceCount ? "Ảnh đã có khuôn mặt hợp lệ." : "");
    }
    resetForm();
    return note;
  }

  const toggleActive = (w: WantedPerson) => saveWanted({ ...w, IsActive: !w.IsActive }, w.Id);

  return (
    <section className="pursuit-panel pursuit-admin">
      <h3>Cập nhật danh sách truy nã{role === "admin" ? " và camera" : ""}</h3>
      <p className="pursuit-muted">Chỉ nhập đối tượng từ thông báo truy nã chính thức của cơ quan Công an và ghi rõ nguồn. Mục đánh dấu “mẫu” chỉ để trình diễn. Ảnh khuôn mặt dùng để camera so mặt bằng Face++.</p>
      {message ? <p className="pursuit-message">{message}</p> : null}
      <input ref={rowPhotoInput} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => {
        const file = e.target.files?.[0];
        const id = rowPhotoTarget.current;
        e.target.value = "";
        if (!file || !id) return;
        void run(async () => {
          const uploaded = await uploadWantedPhoto(id, file);
          return uploaded.faceWarning ?? "";
        }, "Đã cập nhật ảnh khuôn mặt.");
      }} />
      <div className="pursuit-admin-grid">
        <div>
          <table className="pursuit-table">
            <thead><tr><th>Ảnh</th><th>Họ tên</th><th>Tội danh</th><th>Mức độ</th><th /></tr></thead>
            <tbody>
              {items.map((w) => (
                <tr key={w.Id} className={editingId === w.Id ? "is-editing" : undefined}>
                  <td>{w.PhotoUrl ? <img className="wanted-thumb" src={photoUrl(w.PhotoUrl)!} alt={`Ảnh ${w.FullName}`} /> : <span className="wanted-thumb is-empty">Chưa có ảnh</span>}</td>
                  <td>{w.FullName}{w.IsSample ? <em className="tag-sample">mẫu</em> : null}{!w.IsActive ? <em className="tag-sample">ẩn</em> : null}</td>
                  <td>{w.Crime}</td>
                  <td>{dangerLabels[w.DangerLevel]}</td>
                  <td className="wanted-row-actions">
                    <button type="button" className="pursuit-btn" onClick={() => { rowPhotoTarget.current = w.Id; rowPhotoInput.current?.click(); }}>Tải ảnh mặt</button>
                    <button type="button" className="pursuit-btn" onClick={() => startEdit(w)}>Sửa</button>
                    <button type="button" className="pursuit-btn" onClick={() => run(() => toggleActive(w), w.IsActive ? "Đã ẩn khỏi danh sách công khai." : "Đã hiện lại.")}>{w.IsActive ? "Ẩn" : "Hiện"}</button>
                    <button type="button" className="pursuit-btn" onClick={() => { if (window.confirm(`Xóa ${w.FullName} khỏi danh sách truy nã?`)) void run(() => deleteWanted(w.Id), "Đã xóa."); }}>Xóa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form className="pursuit-form" onSubmit={(e) => { e.preventDefault(); void run(submitWanted, editingId ? "Đã lưu thay đổi." : "Đã thêm đối tượng truy nã."); }}>
          <h4>{editingId ? "Sửa đối tượng truy nã" : "Thêm đối tượng truy nã"}</h4>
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
          <label className="wanted-photo-field">Ảnh khuôn mặt (rõ mặt, nhìn thẳng)
            <input ref={photoInput} type="file" accept="image/jpeg,image/png" onChange={(e) => setFormPhoto(e.target.files?.[0] ?? null)} />
          </label>
          {!formPhoto ? <input placeholder="Hoặc link ảnh https:// từ thông báo chính thức" value={form.PhotoUrl.startsWith("/uploads/") ? "(ảnh đã tải lên)" : form.PhotoUrl}
            disabled={form.PhotoUrl.startsWith("/uploads/")} onChange={(e) => setForm({ ...form, PhotoUrl: e.target.value })} /> : null}
          <input required placeholder="Nguồn (số quyết định truy nã, cơ quan ra quyết định)" value={form.SourceNote} onChange={(e) => setForm({ ...form, SourceNote: e.target.value })} />
          <div className="pursuit-row">
            <button className="pursuit-btn primary" type="submit">{editingId ? "Lưu" : "Thêm"}</button>
            {editingId ? <button className="pursuit-btn" type="button" onClick={resetForm}>Hủy sửa</button> : null}
          </div>
        </form>
        <FaceTestPanel />
        {role === "admin" ? (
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
        ) : null}
      </div>
    </section>
  );
}

// Thu so mat ngay tren web: chon anh (hoac chup bang may) -> Face++ so voi danh sach truy na.
function FaceTestPanel() {
  const [result, setResult] = useState<FaceMatchResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function check(file: File) {
    setError("");
    setResult(null);
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    try { setResult(await faceMatch(file)); }
    catch (e) { setError(e instanceof Error ? e.message : "Không so được khuôn mặt."); }
    finally { setBusy(false); }
  }

  const best = result?.best;
  return (
    <aside className="pursuit-form face-test">
      <h4>Thử nhận diện khuôn mặt</h4>
      <span>Chọn một ảnh, máy chủ dùng Face++ so với ảnh của từng đối tượng. Kết quả chỉ là gợi ý, cần cán bộ xác nhận. Ảnh thử không được lưu.</span>
      <input type="file" accept="image/jpeg,image/png" capture="user" disabled={busy}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void check(f); }} />
      {busy ? <p className="pursuit-muted">Đang so khuôn mặt...</p> : null}
      {error ? <p className="pursuit-message">{error}</p> : null}
      {result ? (
        <div className={`face-result is-${result.status}`}>
          <div className="face-pair">
            {preview ? <figure><img src={preview} alt="Ảnh vừa chọn" /><figcaption>Ảnh chụp</figcaption></figure> : null}
            {best ? <figure><img src={photoUrl(best.PhotoUrl)!} alt={`Ảnh ${best.FullName}`} /><figcaption>{best.FullName}</figcaption></figure> : null}
          </div>
          <strong>{result.message}</strong>
          {best ? <small>Độ giống cao nhất: {best.Confidence}% (ngưỡng {best.Threshold}%)</small> : null}
          {result.candidates && result.candidates.length > 1 ? (
            <ul>{result.candidates.map((c) => <li key={c.WantedPersonId}>{c.FullName}: {c.Confidence}%</li>)}</ul>
          ) : null}
          {result.skipped?.length ? <small>Bỏ qua (ảnh không thấy mặt): {result.skipped.join(", ")}</small> : null}
        </div>
      ) : null}
    </aside>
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
