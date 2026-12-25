import { useState } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import { cleanIotAiText, type IotAlert, type IotCallOutcome } from "../../../types/incident";

const outcomeLabels: Record<IotCallOutcome, string> = {
  no_answer: "Không nghe máy",
  safe: "An toàn, báo nhầm",
  danger: "Xác nhận nguy hiểm",
};

const timeText = (text: string) => Number.isFinite(Date.parse(text))
  ? new Intl.DateTimeFormat("vi-VN", { timeStyle: "short", dateStyle: "short" }).format(new Date(text))
  : text;

/**
 * Cảnh báo từ camera IoT: Hỗ trợ gọi người liên hệ tại chỗ để xác nhận.
 * Gọi 3 lần không được hoặc người liên hệ xác nhận nguy hiểm thì vụ việc chuyển sang Cảnh sát.
 */
export default function IotAlertPanel({ alert, waiting, onCallAttempt }: {
  alert: IotAlert;
  /** true khi cảnh báo còn chờ gọi xác nhận (chưa đóng, chưa chuyển Cảnh sát). */
  waiting: boolean;
  onCallAttempt: (outcome: IotCallOutcome, note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const missed = alert.callAttempts.filter((item) => item.outcome === "no_answer").length;
  const phone = alert.contactPhone.replace(/[^\d+]/g, "");

  async function record(outcome: IotCallOutcome) {
    setBusy(true);
    setError("");
    try {
      await onCallAttempt(outcome, note.trim());
      setNote("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể ghi kết quả cuộc gọi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="duty-iot" aria-label="Cảnh báo camera IoT">
      <header>
        <span className="duty-iot-badge"><AdminIcon name="camera" /> Camera IoT</span>
        <strong>{alert.deviceName}</strong>
      </header>

      <div className="duty-iot-ai">
        <h4><AdminIcon name="star" /> AI phân tích ảnh</h4>
        <p>{alert.aiAvailable ? cleanIotAiText(alert.aiSummary) || "Chưa có mô tả." : "AI chưa phân tích được ảnh này, hãy xem ảnh rồi gọi xác nhận."}</p>
      </div>

      <div className="duty-iot-contact">
        <div>
          <small>Người liên hệ tại chỗ</small>
          <strong>{alert.contactName || "Chưa có tên"}</strong>
          <span>{alert.contactPhone}</span>
        </div>
        {phone && <a className="btn btn-primary" href={`tel:${phone}`}><AdminIcon name="phone" /> Gọi</a>}
      </div>

      <p className="duty-iot-progress" role="status">
        {waiting
          ? `Đã gọi không được ${missed}/${alert.maxAttempts} lần. Đủ ${alert.maxAttempts} lần sẽ tự chuyển Cảnh sát.`
          : "Cảnh báo đã xử lý xong hoặc đã chuyển Cảnh sát."}
      </p>

      {alert.callAttempts.length > 0 && (
        <ol className="duty-iot-calls">
          {alert.callAttempts.map((item, index) => (
            <li key={item.id} className={`is-${item.outcome}`}>
              <strong>Lần {index + 1}: {outcomeLabels[item.outcome] ?? item.outcome}</strong>
              <small>{item.supportName} · {timeText(item.createdAt)}</small>
              {item.note && <p>{item.note}</p>}
            </li>
          ))}
        </ol>
      )}

      {waiting && (
        <div className="duty-iot-actions">
          <label className="field">
            <span>Ghi chú cuộc gọi (không bắt buộc)</span>
            <input value={note} maxLength={500} disabled={busy} onChange={(event) => setNote(event.target.value)}
              placeholder="VD: thuê bao, máy bận, chủ nhà nói là người quen..." />
          </label>
          <div>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void record("no_answer")}>
              <AdminIcon name="phone" /> Không nghe máy
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void record("safe")}>
              <AdminIcon name="check" /> An toàn, báo nhầm
            </button>
            <button type="button" className="btn btn-primary duty-iot-danger" disabled={busy} onClick={() => void record("danger")}>
              <AdminIcon name="police" /> Nguy hiểm, chuyển Cảnh sát
            </button>
          </div>
          {error && <p className="duty-iot-error" role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}
