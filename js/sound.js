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

// ---- 효과음 (가족이 Pixabay에서 고른 소리로 고정) ----
// maxSec: 긴 소리는 이 시간에서 부드럽게 줄여 끝냄
export const SOUNDS = {
  star: { file: 'success-1.mp3' },
  board: { file: 'reward-3.mp3', maxSec: 6 },
  bell: { file: 'bell-funny.mp3', maxSec: 5 },
};

const buffers = new Map();
async function loadBuffer(file) {
  if (!buffers.has(file)) {
    buffers.set(file, (async () => {
      const res = await fetch(new URL(`../sounds/${file}`, import.meta.url));
      if (!res.ok) throw new Error('소리 파일 없음');
      return ac().decodeAudioData(await res.arrayBuffer());
    })().catch(err => { buffers.delete(file); throw err; }));
  }
  return buffers.get(file);
}

// kind: 'star' | 'board' | 'bell'. 파일 소리를 못 틀면 앱이 만든 소리로 대신함.
export async function play(kind) {
  const choice = SOUNDS[kind];
  const fallback = { star: chime, board: fanfare, bell: softBell }[kind];
  if (!choice) return;
  const c = ac();
  if (!c) return;
  try {
    const buf = await loadBuffer(choice.file);
    const src = c.createBufferSource();
    const g = c.createGain();
    const t0 = c.currentTime;
    g.gain.setValueAtTime(0.9, t0);
    src.buffer = buf;
    src.connect(g).connect(c.destination);
    if (choice.maxSec && buf.duration > choice.maxSec) {
      g.gain.setValueAtTime(0.9, t0 + choice.maxSec - 1.2);
      g.gain.linearRampToValueAtTime(0.0001, t0 + choice.maxSec);
      src.start(t0, 0, choice.maxSec);
    } else {
      src.start(t0);
    }
  } catch {
    fallback();
  }
}

// 미리 불러 두기 (첫 재생이 늦지 않게)
export function preload() {
  if (!ac()) return;
  for (const ch of Object.values(SOUNDS)) loadBuffer(ch.file).catch(() => {});
}
