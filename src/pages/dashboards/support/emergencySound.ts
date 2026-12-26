// Tạo âm thanh cảnh báo khẩn cấp âm lượng lớn bằng Web Audio API (không cần file MP3 ngoài).
let sharedCtx: AudioContext | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;
let unlocked = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctor();
    // Dùng limiter/compressor để đẩy âm lượng tối đa mà không bị rè tiếng.
    masterCompressor = sharedCtx.createDynamicsCompressor();
    masterCompressor.threshold.setValueAtTime(-6, sharedCtx.currentTime);
    masterCompressor.knee.setValueAtTime(6, sharedCtx.currentTime);
    masterCompressor.ratio.setValueAtTime(12, sharedCtx.currentTime);
    masterCompressor.attack.setValueAtTime(0.003, sharedCtx.currentTime);
    masterCompressor.release.setValueAtTime(0.15, sharedCtx.currentTime);
    masterCompressor.connect(sharedCtx.destination);
  }
  return sharedCtx;
}

/** Mở khóa AudioContext sau thao tác người dùng đầu tiên để trình duyệt cho phép phát còi khi SignalR/polling đẩy SOS về. */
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

/** Phát 1 hồi còi cảnh báo 2 tông âm lượng lớn (sawtooth + square hài bậc 2). */
export function playEmergencyAlarmOnce() {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
  const dest = masterCompressor ?? ctx.destination;
  const now = ctx.currentTime;
  const pulses = [
    { start: 0, freq: 960, dur: 0.22 },
    { start: 0.26, freq: 720, dur: 0.22 },
    { start: 0.54, freq: 960, dur: 0.24 },
    { start: 0.82, freq: 720, dur: 0.24 },
  ];
  for (const p of pulses) {
    const oscMain = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const gainMain = ctx.createGain();
    const gainHarm = ctx.createGain();

    oscMain.type = "sawtooth";
    oscMain.frequency.setValueAtTime(p.freq, now + p.start);
    gainMain.gain.setValueAtTime(0.001, now + p.start);
    gainMain.gain.exponentialRampToValueAtTime(0.75, now + p.start + 0.015);
    gainMain.gain.setValueAtTime(0.75, now + p.start + p.dur - 0.03);
    gainMain.gain.exponentialRampToValueAtTime(0.001, now + p.start + p.dur);

    oscHarm.type = "square";
    oscHarm.frequency.setValueAtTime(p.freq * 2, now + p.start);
    gainHarm.gain.setValueAtTime(0.001, now + p.start);
    gainHarm.gain.exponentialRampToValueAtTime(0.3, now + p.start + 0.015);
    gainHarm.gain.setValueAtTime(0.3, now + p.start + p.dur - 0.03);
    gainHarm.gain.exponentialRampToValueAtTime(0.001, now + p.start + p.dur);

    oscMain.connect(gainMain);
    gainMain.connect(dest);
    oscHarm.connect(gainHarm);
    gainHarm.connect(dest);

    oscMain.start(now + p.start);
    oscMain.stop(now + p.start + p.dur + 0.02);
    oscHarm.start(now + p.start);
    oscHarm.stop(now + p.start + p.dur + 0.02);
  }
}

/** Bắt đầu lặp còi cảnh báo mỗi 2.2 giây; trả về hàm dừng ngay lập tức. */
export function startEmergencyAlarmLoop(intervalMs = 2200): () => void {
  playEmergencyAlarmOnce();
  const timer = window.setInterval(playEmergencyAlarmOnce, intervalMs);
  return () => window.clearInterval(timer);
}
