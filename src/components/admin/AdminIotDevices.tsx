import { useEffect, useState, type FormEvent } from "react";
import AdminIcon from "./AdminIcons";
import {
  createIotDevice,
  deleteIotDevice,
  getIotDevices,
  rotateIotDeviceKey,
  updateIotDevice,
  type IotDevice,
  type IotDeviceInput,
} from "../../services/iotDeviceService";
import "./adminIotDevices.css";

const emptyForm = { name: "", latitude: "", longitude: "", address: "", contactName: "", contactPhone: "" };

const timeText = (text: string | null) => text && Number.isFinite(Date.parse(text))
  ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(text))
  : "Chưa gửi lần nào";

function toInput(device: IotDevice, isActive = device.isActive): IotDeviceInput {
  const { name, latitude, longitude, address, contactName, contactPhone } = device;
  return { name, latitude, longitude, address, contactName, contactPhone, isActive };
}

/** Admin đăng ký camera IoT (ESP32) và lấy khóa thiết bị để nạp vào camera. */
export default function AdminIotDevices() {
  const [devices, setDevices] = useState<IotDevice[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [newKey, setNewKey] = useState<{ name: string; key: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getIotDevices()
      .then((items) => { if (alive) setDevices(items); })
      .catch((error: unknown) => { if (alive) setMessage(error instanceof Error ? error.message : "Không tải được danh sách camera."); });
    return () => { alive = false; };
  }, []);

  function fillMyLocation() {
    navigator.geolocation?.getCurrentPosition(
      (position) => setForm((current) => ({
        ...current,
        latitude: position.coords.latitude.toFixed(6),
        longitude: position.coords.longitude.toFixed(6),
      })),
      () => setMessage("Không lấy được vị trí hiện tại. Hãy nhập tọa độ bằng tay."),
    );
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Thao tác không thành công."); }
    finally { setBusy(false); }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const device = await createIotDevice({
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      });
      setDevices((current) => [...current, { ...device, deviceKey: null }]);
      setNewKey({ name: device.name, key: device.deviceKey || "" });
      setForm(emptyForm);
    });
  }

  function handleRotate(device: IotDevice) {
    if (!window.confirm(`Đổi khóa của camera "${device.name}"? Camera sẽ không gửi được ảnh cho tới khi nạp khóa mới.`)) return;
    void run(async () => {
      const updated = await rotateIotDeviceKey(device.id);
      setNewKey({ name: updated.name, key: updated.deviceKey || "" });
    });
  }

  function handleToggle(device: IotDevice) {
    void run(async () => {
      const updated = await updateIotDevice(device.id, toInput(device, !device.isActive));
      setDevices((current) => current.map((item) => item.id === device.id ? updated : item));
    });
  }

  function handleDelete(device: IotDevice) {
    if (!window.confirm(`Xóa camera "${device.name}"?`)) return;
    void run(async () => {
      await deleteIotDevice(device.id);
      setDevices((current) => current.filter((item) => item.id !== device.id));
    });
  }

  const field = (key: keyof typeof emptyForm, label: string, props: Record<string, unknown> = {}) => (
    <label className="iot-field">
      <span>{label}</span>
      <input value={form[key]} disabled={busy} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} {...props} />
    </label>
  );

  return (
    <section className="admin-panel admin-iot" id="iot-devices">
      <div className="admin-section-heading">
        <span>Thiết bị IoT</span>
        <h2>Camera cảnh báo (ESP32 + radar)</h2>
      </div>
      <p className="admin-iot-intro">
        Khi radar thấy người, camera chụp ảnh gửi lên hệ thống để AI xem có nguy hiểm không. Nếu nguy hiểm, Hỗ trợ sẽ gọi số
        người liên hệ bên dưới để xác nhận; gọi 3 lần không được thì vụ việc chuyển cho Cảnh sát.
      </p>

      {newKey && (
        <div className="admin-iot-key" role="status">
          <strong>Khóa của camera "{newKey.name}" (chỉ hiện 1 lần, hãy chép lại):</strong>
          <code>{newKey.key}</code>
          <small>Mở trang web của camera (vd http://192.168.1.99), dán khóa này vào mục "Kết nối hệ thống" rồi bấm Lưu.</small>
          <button type="button" className="btn btn-secondary" onClick={() => void navigator.clipboard?.writeText(newKey.key)}>Sao chép khóa</button>
          <button type="button" className="btn btn-secondary" onClick={() => setNewKey(null)}>Đã chép, ẩn đi</button>
        </div>
      )}

      <form className="admin-iot-form" onSubmit={handleSubmit}>
        {field("name", "Tên camera", { required: true, maxLength: 120, placeholder: "VD: Cổng trước nhà A" })}
        {field("contactName", "Người liên hệ", { maxLength: 120, placeholder: "VD: Chú Ba (chủ nhà)" })}
        {field("contactPhone", "SĐT người liên hệ", { required: true, maxLength: 32, inputMode: "tel", placeholder: "09xx xxx xxx" })}
        {field("address", "Địa chỉ", { maxLength: 500 })}
        {field("latitude", "Vĩ độ", { required: true, inputMode: "decimal", placeholder: "10.7769" })}
        {field("longitude", "Kinh độ", { required: true, inputMode: "decimal", placeholder: "106.7009" })}
        <div className="admin-iot-form-actions">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={fillMyLocation}><AdminIcon name="mapPin" /> Lấy vị trí hiện tại</button>
          <button type="submit" className="btn btn-primary" disabled={busy}><AdminIcon name="plus" /> Thêm camera</button>
        </div>
      </form>

      {message && <p className="admin-iot-message" role="alert">{message}</p>}

      <div className="admin-iot-list">
        {devices.length === 0 ? <p className="admin-log-empty">Chưa có camera nào.</p> : devices.map((device) => (
          <article key={device.id} className={device.isActive ? "" : "is-off"}>
            <div>
              <strong><AdminIcon name="camera" /> {device.name}</strong>
              <small>{device.address || `${device.latitude}, ${device.longitude}`}</small>
              <small>Liên hệ: {device.contactName || "—"} · {device.contactPhone}</small>
              <small>Lần gửi gần nhất: {timeText(device.lastSeenAt)}</small>
              {device.lastResult && <small>Kết quả: {device.lastResult}</small>}
            </div>
            <div className="admin-iot-row-actions">
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleToggle(device)}>
                {device.isActive ? "Tạm tắt" : "Bật lại"}
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleRotate(device)}><AdminIcon name="lock" /> Đổi khóa</button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleDelete(device)}><AdminIcon name="delete" /> Xóa</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
