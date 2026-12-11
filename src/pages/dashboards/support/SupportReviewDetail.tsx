import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import MapView from "../../../components/map/MapView";
import PolicePhotos from "../police/PolicePhotos";
import { formatReviewTime, reviewStatuses, type ReviewIncident, type ReviewDecision } from "../../../services/incidentReviewService";
import { getIncidentId, getIncidentCategory, getIncidentLocation, getIncidentDetail, getIncidentCoordinates, getIncidentCreatedAt, getIncidentReporterName, getIncidentImageUrls, getIncidentStatus, getPoliceAcceptance } from "../../../types/incident";
function ReviewDialog({ open, drawer = false, titleId, onClose, children }: { open: boolean; drawer?: boolean; titleId: string; onClose: () => void; children: ReactNode; }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current; if (!dialog) return;
    if (open && !dialog.open) dialog.showModal(); if (!open && dialog.open) dialog.close();
    return () => { if (dialog.open) dialog.close(); };
  }, [open]);
  return <dialog ref={ref} className={`review-dialog ${drawer ? "review-drawer" : "review-modal"}`} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="review-dialog-inner">{children}</div></dialog>;
}
export default function SupportReviewDetail({ item, onClose, onDecision, onReload }: { item: ReviewIncident; onClose: () => void; onDecision: (decision: ReviewDecision) => Promise<void>; onReload: () => void; }) {
  const titleId = useId(); const modalId = useId();
  const [tab, setTab] = useState("records");
  const [publicText, setPublicText] = useState(item.PublicDescription || "");
  const [privacyConfirmed, setPrivacyConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [modal, setModal] = useState<"published" | "rejected" | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const incident = item.Incident; const photos = getIncidentImageUrls(incident); const coordinates = getIncidentCoordinates(incident);
  const hasPosition = coordinates && coordinates.every(Number.isFinite) && Math.abs(coordinates[0]) <= 180 && Math.abs(coordinates[1]) <= 90 && coordinates.some(Boolean);
  const canApprove = Boolean(publicText.trim()) && privacyConfirmed;
  const close = () => { if (!busy) onClose(); };
  async function finish() {
    if (!modal || busy) return; setBusy(true); setError("");
    try { await onDecision({ Decision: modal, PublicDescription: publicText.trim(), Reason: reason.trim(), PrivacyConfirmed: privacyConfirmed }); }
    catch (error) { setError(error instanceof Error ? error.message : "Không thể lưu quyết định."); setBusy(false); }
  }
  const fields = [
    ["Loại sự cố", getIncidentCategory(incident)], ["Trạng thái xử lý", getIncidentStatus(incident)],
    ["Người gửi (nội bộ)", getIncidentReporterName(incident)], ["Police tiếp nhận", getPoliceAcceptance(incident)?.Name || "Chưa ghi nhận"],
    ["Đơn vị xử lý", "Chưa có dữ liệu đơn vị"], ["Thời gian xảy ra", "Chưa có dữ liệu riêng"],
    ["Thời gian tiếp nhận", formatReviewTime(getIncidentCreatedAt(incident))], ["Thời gian hoàn thành", formatReviewTime(item.CompletedAt)],
  ];
  return <>
    <ReviewDialog open drawer titleId={titleId} onClose={close}>
      <header className="review-detail-head"><div className="review-detail-top"><p className="review-kicker"><AdminIcon name="review" /> Hồ sơ kiểm duyệt</p><button type="button" className="review-icon-button" aria-label="Đóng chi tiết" disabled={busy} onClick={close}><AdminIcon name="close" /></button></div><div className="review-detail-title"><h3 id={titleId}>{getIncidentId(incident)}</h3><span className="review-pill is-published">Đã hoàn thành</span></div><p><span className={`review-pill is-${item.ReviewStatus}`}>{reviewStatuses[item.ReviewStatus].label}</span> · Trạng thái công khai độc lập với trạng thái xử lý.</p></header>
      <div className="review-tabs review-detail-tabs" role="group" aria-label="Nội dung chi tiết">{[["records", "Hồ sơ & bằng chứng"], ["preview", "Nội dung công khai"], ["history", "Lịch sử duyệt"]].map(([key,label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}</div>
      <div className="review-detail-scroll"><div className="review-detail-content" key={tab}>
        {tab === "records" && <>
          <section><h4><AdminIcon name="file" /> Thông tin vụ việc</h4><dl className="review-detail-grid">{fields.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><h4>Mô tả hiện trường (nội bộ)</h4><p className="review-preserve-text">{getIncidentDetail(incident) || "Chưa có mô tả"}</p></section>
          <section><h4><AdminIcon name="image" /> Ảnh và bằng chứng ({photos.length})</h4>{photos.length ? <PolicePhotos urls={photos} initiallyOpen /> : <p>Báo cáo không có ảnh đính kèm.</p>}<small>Ảnh gốc chỉ phục vụ kiểm tra nội bộ, không đưa vào bản đồ công khai.</small></section>
          <section><h4><AdminIcon name="mapPin" /> Vị trí báo cáo</h4><p>{incident.Address || incident.address || getIncidentLocation(incident) || "Chưa có địa chỉ"}</p><p>GPS: {hasPosition ? `${coordinates[1]}, ${coordinates[0]}` : "Chưa có tọa độ hợp lệ"}</p>{hasPosition && <div className="review-evidence-map"><MapView role="support" incidents={[incident]} selectedIncident={incident} title="Vị trí vụ việc" variant="full" /></div>}</section>
        </>}
        {tab === "preview" && <section><h4><AdminIcon name="shield" /> Biên tập bản công khai</h4><p>Chỉ loại sự cố, khu vực, GPS, mốc hoàn thành/công khai và mô tả dưới đây được đưa lên bản đồ. Tên, liên hệ, ảnh gốc và ghi chú nội bộ được giữ riêng.</p><label className="review-field">Mô tả công khai đã kiểm duyệt<textarea rows={5} maxLength={1000} value={publicText} onChange={(event) => setPublicText(event.target.value)} placeholder="Viết nội dung phù hợp để Người dân xem, không chứa thông tin cá nhân." /></label><label className="review-privacy-confirm"><input type="checkbox" checked={privacyConfirmed} onChange={(event) => setPrivacyConfirmed(event.target.checked)} />Tôi đã kiểm tra loại sự cố, khu vực và mô tả; không còn danh tính, thông tin liên hệ hoặc nội dung nghiệp vụ nhạy cảm.</label><div className="review-confirm-summary"><strong>{getIncidentCategory(incident)}</strong><p>{getIncidentLocation(incident) || "Chưa ghi nhận khu vực"}</p><p className="review-preserve-text">{publicText.trim() || "Chưa có mô tả công khai"}</p><small>Hoàn thành: {formatReviewTime(item.CompletedAt)}</small></div></section>}
        {tab === "history" && <section><h4><AdminIcon name="clock" /> Lịch sử kiểm duyệt</h4>{item.History.length ? item.History.map((entry) => <article className="review-history-item" key={entry.Id}><strong>{reviewStatuses[entry.Decision].label}</strong><p>{entry.ReviewerName} · {formatReviewTime(entry.ReviewedAt)}</p>{entry.Reason && <p>Lý do (nội bộ): {entry.Reason}</p>}{entry.PublicDescription && <p>{entry.PublicDescription}</p>}</article>) : <p>Chưa có quyết định kiểm duyệt.</p>}</section>}
      </div></div>
      <footer className="review-dialog-footer"><small>{item.ReviewerName ? `${item.ReviewerName} · ${formatReviewTime(item.ReviewedAt)}` : "Chưa được kiểm duyệt"}</small><button type="button" className="review-button is-reject" disabled={busy} onClick={() => { setError(""); setModal("rejected"); }}><AdminIcon name="close" />{item.ReviewStatus === "published" ? "Thu hồi công khai" : "Từ chối"}</button><button type="button" className="review-button is-approve" disabled={busy} onClick={() => { if (!canApprove) setTab("preview"); else { setError(""); setModal("published"); } }}><AdminIcon name="check" />{canApprove ? "Chấp nhận" : "Soạn bản công khai"}</button></footer>
    </ReviewDialog>
    <ReviewDialog open={modal !== null} titleId={modalId} onClose={() => { if (!busy) setModal(null); }}><header className="review-modal-head"><h3 id={modalId}>{modal === "published" ? "Xác nhận chấp nhận công khai" : "Xác nhận từ chối / thu hồi"}</h3></header><div className="review-modal-body">{modal === "published" ? <><p>Vụ việc sẽ được phép xuất hiện trên bản đồ Người dân với nội dung đã kiểm duyệt.</p><div className="review-confirm-summary"><strong>{getIncidentCategory(incident)}</strong><p>{publicText}</p></div></> : <><p>Vụ việc sẽ không xuất hiện trên bản đồ Người dân. Trạng thái xử lý được giữ nguyên.</p><label className="review-field">Lý do từ chối (không công khai, có thể để trống)<textarea value={reason} maxLength={1000} rows={4} onChange={(event) => setReason(event.target.value)} /></label></>}{error && <div className="review-api-error" role="alert">{error}<button type="button" className="review-button" onClick={onReload}>Tải lại hồ sơ</button></div>}</div><footer className="review-dialog-footer"><button type="button" className="review-button" disabled={busy} onClick={() => setModal(null)}>Quay lại</button><button type="button" className={`review-button ${modal === "published" ? "is-approve" : "is-reject"}`} disabled={busy || (modal === "published" && !canApprove)} onClick={() => void finish()}>{busy ? "Đang lưu…" : "Xác nhận"}</button></footer></ReviewDialog>
  </>;
}
