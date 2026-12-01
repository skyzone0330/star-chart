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

// ---- 고를 수 있는 효과음 ----
// 모두 가족이 Pixabay에서 고른 소리. 파일을 못 틀면 앱이 만든 소리로 대신함
// maxSec: 긴 소리는 이 시간에서 부드럽게 줄여 끝냄
export const SOUND_CHOICES = {
  star: [
    { id: 'success-1', name: '성공효과음 1', file: 'success-1.mp3' },
    { id: 'success-2', name: '성공효과음 2', file: 'success-2.mp3' },
    { id: 'success-3', name: '성공효과음 3', file: 'success-3.mp3' },
    { id: 'reward-2', name: '보상 2 (짧은 소리)', file: 'reward-2.mp3' },
  ],
  board: [
    { id: 'reward-3', name: '보상 3', file: 'reward-3.mp3', maxSec: 6 },
    { id: 'reward-1', name: '보상 1', file: 'reward-1.mp3', maxSec: 6 },
    { id: 'reward-4', name: '보상 4', file: 'reward-4.mp3', maxSec: 6 },
    { id: 'reward-5', name: '보상 5', file: 'reward-5.mp3', maxSec: 6 },
  ],
  bell: [
    { id: 'bell-funny', name: '재미있는 알람', file: 'bell-funny.mp3', maxSec: 5 },
    { id: 'bell-funk', name: '키즈 펑크 알람', file: 'bell-funk.mp3', maxSec: 5 },
  ],
};

export function choiceFor(kind, id) {
  const list = SOUND_CHOICES[kind] || [];
  return list.find(c => c.id === id) || list[0];
}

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

// kind: 'star' | 'board' | 'bell'. 파일 소리가 안 되면 앱이 만든 소리로 대신함.
export async function play(kind, id) {
  const choice = choiceFor(kind, id);
  const fallback = { star: chime, board: fanfare, bell: softBell }[kind];
  const synth = choice.synth ? { chime, fanfare, softBell }[choice.synth] : null;
  if (synth) { synth(); return; }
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
export function preload(settings) {
  for (const [kind, key] of [['star', 'starSound'], ['board', 'boardSound'], ['bell', 'bellSound']]) {
    const ch = choiceFor(kind, settings[key]);
    if (ch.file && ac()) loadBuffer(ch.file).catch(() => {});
  }
}
