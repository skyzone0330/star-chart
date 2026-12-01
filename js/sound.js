// 효과음: 소리 파일 없이 Web Audio로 만듦
let ctx = null;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (needsResume(ctx.state)) ctx.resume().catch(() => {});
  return ctx;
}

// 아이폰은 전화·화면 잠금 뒤 'interrupted' 상태가 됨
export function needsResume(state) {
  return state !== 'running' && state !== 'closed';
}

export function getAudioContext() { return ac(); }

// 첫 터치 때 불러 두면 휴대폰에서 소리가 막히지 않음
export function unlock() { ac(); }

function tone(freq, start, dur, { type = 'sine', gain = 0.18 } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

export function chime() {
  [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.09, 0.45, { type: 'triangle' }));
}

export function fanfare() {
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.14, 0.35, { type: 'square', gain: 0.08 }));
}

export function softBell() {
  tone(880, 0, 1.2, { gain: 0.14 });
  tone(1320, 0.25, 1.2, { gain: 0.1 });
}
