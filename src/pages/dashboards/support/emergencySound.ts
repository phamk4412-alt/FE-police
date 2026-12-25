// Tạo âm thanh cảnh báo khẩn cấp bằng Web Audio API (không cần file MP3 ngoài).
let sharedCtx: AudioContext | null = null;
let unlocked = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  return sharedCtx;
}

/** Mở khóa AudioContext sau thao tác người dùng đầu tiên để trình duyệt cho phép phát còi khi SignalR đẩy SOS về. */
export function primeEmergencySound() {
  if (unlocked || typeof window === "undefined") return;
  unlocked = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock, { passive: true });
}

/** Phát 1 hồi còi cảnh báo 2 tông (3 nhịp nhanh). */
export function playEmergencyAlarmOnce() {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
  const now = ctx.currentTime;
  const pulses = [
    { start: 0, freq: 880, dur: 0.16 },
    { start: 0.2, freq: 660, dur: 0.16 },
    { start: 0.42, freq: 880, dur: 0.18 },
    { start: 0.64, freq: 660, dur: 0.18 },
  ];
  for (const p of pulses) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(p.freq, now + p.start);
    gain.gain.setValueAtTime(0.0001, now + p.start);
    gain.gain.exponentialRampToValueAtTime(0.28, now + p.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + p.start + p.dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + p.start);
    osc.stop(now + p.start + p.dur + 0.02);
  }
}

/** Bắt đầu lặp còi cảnh báo mỗi 2.6 giây; trả về hàm dừng ngay lập tức. */
export function startEmergencyAlarmLoop(intervalMs = 2600): () => void {
  playEmergencyAlarmOnce();
  const timer = window.setInterval(playEmergencyAlarmOnce, intervalMs);
  return () => window.clearInterval(timer);
}
