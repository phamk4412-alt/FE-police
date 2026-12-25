import { useState } from "react";

// Tinh hinh vu viec theo khung gio + khung gio tang cuong tuan tra (luu tren trinh duyet).
const KEY = "pursuit.patrolHours";

export default function CrimeByHour({ hours }: { hours: string[] }) {
  const [band, setBand] = useState<[number, number]>(() => {
    try { const saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(saved)) return saved as [number, number]; } catch { /* ignore */ }
    return [22, 5];
  });
  const counts = Array.from({ length: 24 }, () => 0);
  for (const iso of hours) {
    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) counts[date.getHours()] += 1;
  }
  const max = Math.max(1, ...counts);
  const inBand = (h: number) => (band[0] <= band[1] ? h >= band[0] && h < band[1] : h >= band[0] || h < band[1]);
  const peak = counts.indexOf(Math.max(...counts));
  const bandTotal = counts.reduce((sum, value, h) => sum + (inBand(h) ? value : 0), 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const save = (next: [number, number]) => { setBand(next); localStorage.setItem(KEY, JSON.stringify(next)); };

  return (
    <section className="pursuit-panel">
      <h3>Tình hình vụ việc theo giờ</h3>
      <p className="pursuit-muted">
        {total ? <>Giờ cao điểm: <b>{peak}h–{peak + 1}h</b>. Trong khung tăng cường tuần tra có {bandTotal}/{total} vụ ({Math.round((bandTotal / total) * 100)}%).</> : "Chưa có dữ liệu vụ việc."}
      </p>
      <div className="crime-hours" role="img" aria-label="Biểu đồ số vụ việc theo giờ trong ngày">
        {counts.map((value, h) => (
          <div key={h} className={inBand(h) ? "is-band" : ""} title={`${h}h: ${value} vụ`}>
            <span style={{ height: `${(value / max) * 100}%` }} />
            <small>{h % 3 === 0 ? h : ""}</small>
          </div>
        ))}
      </div>
      <label className="crime-band">Khung giờ tăng cường tuần tra (giờ giới nghiêm nội bộ):
        <select value={band[0]} onChange={(e) => save([Number(e.target.value), band[1]])}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}h</option>)}</select>
        đến
        <select value={band[1]} onChange={(e) => save([band[0], Number(e.target.value)])}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}h</option>)}</select>
      </label>
    </section>
  );
}
