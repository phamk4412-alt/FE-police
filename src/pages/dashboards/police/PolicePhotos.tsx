import { useState } from "react";
import AdminIcon from "../../../components/admin/AdminIcons";
import { API_URL } from "../../../services/api";
export default function PolicePhotos({ urls, initiallyOpen = false }: { urls: string[]; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  if (!urls.length) return null;
  const currentIndex = Math.min(index, urls.length - 1);
  const resolve = (url: string) => url.startsWith("/") && !url.startsWith("//") ? `${API_URL}${url}` : /^https?:\/\//i.test(url) ? url : null;
  const source = resolve(urls[currentIndex]);
  const change = (next: number) => { setIndex(next); setZoomed(false); };
  return <section className="police-photo-viewer" aria-label="Ảnh báo cáo">
    <button className="police-button" type="button" aria-expanded={open} onClick={() => setOpen(!open)}><AdminIcon name={open ? "close" : "image"} />{open ? "Đóng ảnh" : `Xem ảnh (${urls.length})`}</button>
    {open && <div className="police-photo-content"><div className="police-photo-tools"><strong>Ảnh {currentIndex + 1}/{urls.length}</strong><div><button className="police-button" type="button" disabled={currentIndex === 0} aria-label="Ảnh trước" onClick={() => change(currentIndex - 1)}><AdminIcon name="chevronLeft" /></button><button className="police-button" type="button" disabled={currentIndex === urls.length - 1} aria-label="Ảnh tiếp theo" onClick={() => change(currentIndex + 1)}><AdminIcon name="chevronRight" /></button><button className="police-button" type="button" aria-pressed={zoomed} disabled={!source || failed.includes(source)} onClick={() => setZoomed(!zoomed)}><AdminIcon name="search" />{zoomed ? "Thu nhỏ" : "Phóng to"}</button></div></div>
      <div className={`police-photo-stage ${zoomed ? "is-zoomed" : ""}`}>{source && !failed.includes(source) ? <img key={source} src={source} alt={`Ảnh hiện trường ${currentIndex + 1}`} onError={() => setFailed((items) => [...items, source])} /> : <p>Không thể tải ảnh hiện trường.</p>}</div>
      {urls.length > 1 && <div className="police-photo-thumbs">{urls.map((url, i) => <button key={`${url}-${i}`} type="button" aria-label={`Chọn ảnh ${i + 1}`} aria-pressed={i === currentIndex} onClick={() => change(i)}>{resolve(url) && <img src={resolve(url)!} alt="" />}<span>{i + 1}</span></button>)}</div>}
    </div>}
  </section>;
}
