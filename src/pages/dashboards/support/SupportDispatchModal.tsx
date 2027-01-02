import { useCallback, useEffect, useRef, useState } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import {
  cancelSupportDispatchOrder,
  createSupportDispatchOrder,
  getSupportDispatchContext,
  updateSupportVerification,
  type SupportDispatchContext,
  type SupportDispatchOrderType,
  type SupportVerificationStatus,
} from "../../../services/supportIncidentService";
import "./supportDispatchModal.css";

const formatTime = (value?: string | null) =>
  value && Number.isFinite(Date.parse(value))
    ? new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value))
    : "Chưa ghi nhận";

const formatDistance = (km: number | null) =>
  km === null || !Number.isFinite(km) ? "Chưa có GPS" : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(2)} km`;

const verificationOptions: { value: SupportVerificationStatus; label: string }[] = [
  { value: "unverified", label: "Chưa xác minh" },
  { value: "verified_real", label: "Xác minh thật" },
  { value: "fake_spam", label: "Báo cáo giả / Spam" },
];

export default function SupportDispatchModal({
  incidentId,
  refreshToken,
  onClose,
  onMutated,
}: {
  incidentId: string;
  refreshToken: number;
  onClose: () => void;
  onMutated: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const actionLockRef = useRef(false);

  const [context, setContext] = useState<SupportDispatchContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Xác minh vụ việc
  const [verifyStatus, setVerifyStatus] = useState<SupportVerificationStatus>("unverified");
  const [verifyNote, setVerifyNote] = useState("");
  const [cancelActiveOnSpam, setCancelActiveOnSpam] = useState(true);
  const [verifyBusy, setVerifyBusy] = useState(false);

  // Ra lệnh điều phối mới
  const [selectedOfficerId, setSelectedOfficerId] = useState("");
  const [orderType, setOrderType] = useState<SupportDispatchOrderType>("primary");
  const [orderNote, setOrderNote] = useState("");
  const [dispatchBusy, setDispatchBusy] = useState(false);

  // Hủy lệnh tại chỗ
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusyId, setCancelBusyId] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  const loadContext = useCallback(async (syncFormFields = false) => {
    try {
      const data = await getSupportDispatchContext(incidentId);
      setContext(data);
      setError("");
      if (syncFormFields) {
        setVerifyStatus(data.verification.status);
        setVerifyNote(data.verification.note || "");
        setOrderType(data.suggestedOrderType);
        const firstEligible = data.availableOfficers.find((o) => !o.hasActiveOrder) ?? data.availableOfficers[0];
        setSelectedOfficerId(firstEligible?.policeAccountId ?? "");
      } else {
        setSelectedOfficerId((current) =>
          current && data.availableOfficers.some((o) => o.policeAccountId === current)
            ? current
            : (data.availableOfficers.find((o) => !o.hasActiveOrder)?.policeAccountId ?? data.availableOfficers[0]?.policeAccountId ?? ""),
        );
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không tải được dữ liệu điều phối.");
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      void loadContext(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadContext]);

  useEffect(() => {
    if (refreshToken <= 0) return;
    const timer = window.setTimeout(() => void loadContext(false), 0);
    return () => window.clearTimeout(timer);
  }, [refreshToken, loadContext]);

  async function handleSaveVerification() {
    if (actionLockRef.current) return;
    if (verifyStatus === "fake_spam" && !verifyNote.trim()) {
      setError("Vui lòng nhập lý do khi đánh dấu báo cáo giả / spam.");
      return;
    }
    actionLockRef.current = true;
    setVerifyBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await updateSupportVerification(incidentId, {
        status: verifyStatus,
        note: verifyNote.trim(),
        cancelActiveOrders: verifyStatus === "fake_spam" ? cancelActiveOnSpam : false,
      });
      setNotice(res.message);
      await loadContext(false);
      onMutated();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể lưu trạng thái xác minh.");
    } finally {
      actionLockRef.current = false;
      setVerifyBusy(false);
    }
  }

  async function handleCreateOrder() {
    if (actionLockRef.current || !selectedOfficerId) return;
    actionLockRef.current = true;
    setDispatchBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await createSupportDispatchOrder(incidentId, {
        policeAccountId: selectedOfficerId,
        orderType,
        note: orderNote.trim(),
      });
      setOrderNote("");
      setNotice(res.message);
      await loadContext(false);
      onMutated();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể ra lệnh điều phối.");
    } finally {
      actionLockRef.current = false;
      setDispatchBusy(false);
    }
  }

  async function handleConfirmCancel(orderId: string) {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setCancelBusyId(orderId);
    setError("");
    setNotice("");
    try {
      const res = await cancelSupportDispatchOrder(incidentId, orderId, cancelReason.trim());
      setCancellingOrderId(null);
      setCancelReason("");
      setNotice(res.message);
      await loadContext(false);
      onMutated();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Không thể hủy lệnh điều phối.");
    } finally {
      actionLockRef.current = false;
      setCancelBusyId(null);
    }
  }

  const isFakeSpam = context?.verification.status === "fake_spam";
  const activeOrders = (context?.orders ?? []).filter((o) => o.status === "dispatched");
  const selectedOfficer = context?.availableOfficers.find((o) => o.policeAccountId === selectedOfficerId) ?? null;

  return (
    <dialog
      className="sdisp-dialog"
      ref={dialogRef}
      aria-labelledby="sdisp-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <header className="sdisp-head">
        <div>
          <p className="sdisp-eyebrow">
            <AdminIcon name="send" /> Điều phối Hỗ trợ
          </p>
          <h2 id="sdisp-title">
            {context ? `${context.incident.category} · #${context.incident.id.slice(0, 8).toUpperCase()}` : "Đang tải hồ sơ điều phối…"}
          </h2>
        </div>
        <button type="button" className="sdisp-close" aria-label="Đóng cửa sổ điều phối" onClick={onClose}>
          <AdminIcon name="close" />
        </button>
      </header>

      <div className="sdisp-body">
        {error && (
          <p className="sdisp-alert is-error" role="alert">
            <AdminIcon name="alert" /> {error}
          </p>
        )}
        {notice && (
          <p className="sdisp-alert is-ok" role="status">
            <AdminIcon name="check" /> {notice}
          </p>
        )}

        {loading && !context ? (
          <p className="sdisp-loading" role="status">
            Đang tải dữ liệu điều phối và danh sách Công an trong ca…
          </p>
        ) : context ? (
          <>
            {/* 1. Tóm tắt vụ việc & Xác minh */}
            <section className="sdisp-section">
              <div className="sdisp-summary">
                <div>
                  <small>Mã vụ việc</small>
                  <strong>{context.incident.id}</strong>
                </div>
                <div>
                  <small>Trạng thái xử lý</small>
                  <strong>{context.incident.status}</strong>
                </div>
                <div>
                  <small>Địa điểm</small>
                  <strong>{context.incident.address || context.incident.district || "Chưa có địa chỉ"}</strong>
                </div>
              </div>

              {context.incident.acceptedPoliceName ? (
                <div className="sdisp-accepted-banner">
                  <AdminIcon name="police" />
                  <span>
                    Đã có người nhận chính: <strong>{context.incident.acceptedPoliceName}</strong> — vẫn có thể điều phối bổ sung
                  </span>
                </div>
              ) : (
                <div className="sdisp-accepted-banner is-empty">
                  <AdminIcon name="police" />
                  <span>Chưa có Công an nhận chính vụ việc này</span>
                </div>
              )}

              <div className="sdisp-verify">
                <h3>
                  <AdminIcon name="shield" /> Xác minh vụ việc
                </h3>
                <div className="sdisp-verify-pills" role="group" aria-label="Trạng thái xác minh">
                  {verificationOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`sdisp-pill is-${opt.value}`}
                      aria-pressed={verifyStatus === opt.value}
                      onClick={() => setVerifyStatus(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <textarea
                  className="sdisp-input"
                  rows={2}
                  placeholder={
                    verifyStatus === "fake_spam"
                      ? "Nhập lý do báo cáo giả / spam (bắt buộc)…"
                      : "Ghi chú xác minh (tùy chọn)…"
                  }
                  value={verifyNote}
                  onChange={(event) => setVerifyNote(event.target.value)}
                />
                {verifyStatus === "fake_spam" && (
                  <label className="sdisp-checkbox">
                    <input
                      type="checkbox"
                      checked={cancelActiveOnSpam}
                      onChange={(event) => setCancelActiveOnSpam(event.target.checked)}
                    />
                    <span>Tự động hủy toàn bộ lệnh đang mở nếu là giả/spam</span>
                  </label>
                )}
                <div className="sdisp-verify-foot">
                  <small>
                    {context.verification.verifiedAt
                      ? `Cập nhật bởi ${context.verification.verifiedByName} lúc ${formatTime(context.verification.verifiedAt)}`
                      : "Chưa có lịch sử xác minh"}
                  </small>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={verifyBusy || dispatchBusy}
                    onClick={() => void handleSaveVerification()}
                  >
                    <AdminIcon name="check" /> {verifyBusy ? "Đang lưu…" : "Lưu xác minh"}
                  </button>
                </div>
              </div>
            </section>

            {/* 2. Chọn Công an trong ca để ra lệnh mới */}
            <section className="sdisp-section">
              <div className="sdisp-section-head">
                <h3>
                  <AdminIcon name="users" /> Công an đang trong ca ({context.availableOfficers.length})
                </h3>
                <button type="button" className="sdisp-refresh" onClick={() => void loadContext(false)}>
                  <AdminIcon name="refresh" /> Làm mới
                </button>
              </div>

              {isFakeSpam && (
                <p className="sdisp-spam-warn">
                  Vụ việc đang được đánh dấu <strong>Báo cáo giả / Spam</strong> — tạm khóa ra lệnh điều phối mới.
                </p>
              )}

              {context.availableOfficers.length === 0 ? (
                <div className="sdisp-empty">
                  <AdminIcon name="users" />
                  <strong>Hiện chưa có Công an nào đang trong ca</strong>
                  <p>Danh sách sẽ tự cập nhật khi có cán bộ vào ca hoặc chia sẻ vị trí.</p>
                </div>
              ) : (
                <>
                  <div className="sdisp-officer-list" role="radiogroup" aria-label="Chọn Công an để điều phối">
                    {context.availableOfficers.map((officer) => {
                      const selected = selectedOfficerId === officer.policeAccountId;
                      return (
                        <button
                          key={officer.policeAccountId}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          className={`sdisp-officer ${selected ? "is-selected" : ""}`}
                          onClick={() => setSelectedOfficerId(officer.policeAccountId)}
                        >
                          <div className="sdisp-officer-main">
                            <strong>{officer.policeDisplayName}</strong>
                            <small>
                              {officer.activeShiftLabel} · {officer.policeUsername}
                            </small>
                          </div>
                          <div className="sdisp-officer-tags">
                            <span className={`sdisp-dist ${officer.hasLiveGps ? "is-live" : ""}`}>
                              <AdminIcon name="mapPin" /> {formatDistance(officer.distanceKm)}
                            </span>
                            {officer.isAcceptedOfficer && <em className="sdisp-tag is-accepted">Đã nhận vụ</em>}
                            {officer.hasActiveOrder && <em className="sdisp-tag is-ordered">Đang có lệnh</em>}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="sdisp-order-form">
                    <div className="sdisp-order-types" role="group" aria-label="Loại lệnh điều phối">
                      <button
                        type="button"
                        aria-pressed={orderType === "primary"}
                        onClick={() => setOrderType("primary")}
                      >
                        Điều phối chính
                      </button>
                      <button
                        type="button"
                        aria-pressed={orderType === "reinforcement"}
                        onClick={() => setOrderType("reinforcement")}
                      >
                        Chi viện bổ sung
                      </button>
                    </div>
                    <input
                      type="text"
                      className="sdisp-input"
                      placeholder="Chỉ thị / ghi chú điều phối (ví dụ: Cán bộ cũ kẹt xe, cần chi viện ngay)…"
                      value={orderNote}
                      onChange={(event) => setOrderNote(event.target.value)}
                      disabled={isFakeSpam || dispatchBusy}
                    />
                    <button
                      type="button"
                      className="btn btn-primary sdisp-submit"
                      disabled={isFakeSpam || dispatchBusy || verifyBusy || !selectedOfficerId || Boolean(selectedOfficer?.hasActiveOrder)}
                      onClick={() => void handleCreateOrder()}
                    >
                      <AdminIcon name="send" />{" "}
                      {dispatchBusy
                        ? "Đang ra lệnh…"
                        : selectedOfficer?.hasActiveOrder
                          ? "Cán bộ này đang có lệnh mở"
                          : "Ra lệnh điều phối"}
                    </button>
                  </div>
                </>
              )}
            </section>

            {/* 3. Danh sách lệnh đã giao & Hủy lệnh */}
            <section className="sdisp-section">
              <h3>
                <AdminIcon name="activity" /> Lệnh điều phối đã giao ({activeOrders.length} đang mở / {context.orders.length} tổng)
              </h3>
              {context.orders.length === 0 ? (
                <p className="sdisp-muted">Chưa có lệnh điều phối nào được giao cho vụ việc này.</p>
              ) : (
                <ul className="sdisp-order-list">
                  {context.orders.map((order) => (
                    <li key={order.id} className={`sdisp-order-item is-${order.status}`}>
                      <div className="sdisp-order-top">
                        <div>
                          <strong>{order.policeDisplayName}</strong>
                          <span className={`sdisp-tag is-${order.orderType}`}>
                            {order.orderType === "reinforcement" ? "Chi viện bổ sung" : "Điều phối chính"}
                          </span>
                          <span className={`sdisp-tag is-state-${order.status}`}>
                            {order.status === "dispatched" ? "Đang điều phối" : "Đã hủy"}
                          </span>
                        </div>
                        <small>{formatTime(order.createdAt)}</small>
                      </div>
                      {order.note && <p className="sdisp-order-note">Chỉ thị: {order.note}</p>}
                      <small className="sdisp-order-meta">Người ra lệnh: {order.createdByName}</small>

                      {order.status === "cancelled" ? (
                        <small className="sdisp-order-cancel-info">
                          Đã hủy bởi {order.cancelledByName} lúc {formatTime(order.cancelledAt)}
                          {order.cancelReason ? ` · Lý do: ${order.cancelReason}` : ""}
                        </small>
                      ) : cancellingOrderId === order.id ? (
                        <div className="sdisp-cancel-box">
                          <input
                            type="text"
                            className="sdisp-input"
                            placeholder="Nhập lý do hủy lệnh (tùy chọn)…"
                            value={cancelReason}
                            onChange={(event) => setCancelReason(event.target.value)}
                          />
                          <div className="sdisp-cancel-actions">
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={cancelBusyId === order.id}
                              onClick={() => {
                                setCancellingOrderId(null);
                                setCancelReason("");
                              }}
                            >
                              Đóng
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={cancelBusyId === order.id}
                              onClick={() => void handleConfirmCancel(order.id)}
                            >
                              {cancelBusyId === order.id ? "Đang hủy…" : "Xác nhận hủy lệnh"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="sdisp-order-actions">
                          <button
                            type="button"
                            className="sdisp-cancel-btn"
                            disabled={cancelBusyId !== null}
                            onClick={() => {
                              setCancellingOrderId(order.id);
                              setCancelReason("");
                            }}
                          >
                            <AdminIcon name="close" /> Hủy lệnh
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>
    </dialog>
  );
}
