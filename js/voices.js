// 칭찬·알림 목소리: 고르기(순수) + 재생
import { getBlob } from './media-db.js';

export const CHARACTER_PRESETS = {
  chick: { face: '🐥', name: '병아리', pitch: 1.9, rate: 1.25 },
  bear: { face: '🐻', name: '곰돌이', pitch: 0.5, rate: 0.85 },
  rabbit: { face: '🐰', name: '토끼', pitch: 1.5, rate: 1.1 },
  lion: { face: '🦁', name: '사자', pitch: 0.8, rate: 1.0 },
};

export function pickVoice(voices, purpose, { hasKoreanTTS }, rng = Math.random, lastId = null) {
  const pool = voices.filter(v => v.enabled && v.purpose === purpose && (v.kind !== 'character' || hasKoreanTTS));
  if (!pool.length) return null;
  const fresh = pool.length > 1 ? pool.filter(v => v.id !== lastId) : pool;
  return fresh[Math.floor(rng() * fresh.length)] || fresh[0];
}

export function fillPhrase(text, name) {
  return text.replaceAll('{이름}', name || '우리 아기');
}

export function utteranceSettings(preset, koVoice) {
  const p = CHARACTER_PRESETS[preset] || CHARACTER_PRESETS.chick;
  return { lang: 'ko-KR', voice: koVoice || null, pitch: p.pitch, rate: p.rate };
}

export function pickPhrase(phrases, rng = Math.random) {
  return phrases[Math.floor(rng() * phrases.length)] || '잘했어요!';
}

// ---- 재생 (브라우저 전용) ----
import { getAudioContext } from './sound.js';

const pickKo = () => ('speechSynthesis' in window ? speechSynthesis.getVoices().find(v => /^ko/i.test(v.lang)) || null : null);
let koVoicePromise = null;
function findKoVoice() {
  if (!('speechSynthesis' in window)) return Promise.resolve(null);
  if (!koVoicePromise) {
    koVoicePromise = new Promise(resolve => {
      const now = pickKo();
      if (now) return resolve(now);
      const done = () => resolve(pickKo());
      speechSynthesis.addEventListener('voiceschanged', done, { once: true });
      setTimeout(done, 1500);
    }).then(v => {
      if (!v) koVoicePromise = null; // 못 찾았으면 다음에 다시 찾아봄
      return v;
    });
  }
  return koVoicePromise;
}

export async function hasKoreanTTS() {
  return !!(await findKoVoice());
}

// 음성 목록이 늦게 준비되는 폰을 위해, 나중에 생기면 알려 줌
export function onKoreanTTSReady(cb) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.addEventListener('voiceschanged', () => { if (pickKo()) cb(true); });
}

// 아이폰은 첫 음성을 터치 안에서 시작해야 해서, 첫 터치 때 빈 음성을 한 번 말해 둠
let primed = false;
export function primeSpeech() {
  if (primed || !('speechSynthesis' in window)) return;
  primed = true;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}

function withTimeout(p, ms) {
  return Promise.race([p, new Promise(r => setTimeout(r, ms))]);
}

// 녹음은 (터치로 깨워 둔) Web Audio로 재생 → 아이폰에서도 터치 밖에서 소리가 남
async function playBlob(blob) {
  const ctx = getAudioContext();
  if (ctx) {
    try {
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      const ended = new Promise(r => { src.onended = r; });
      src.start();
      await withTimeout(ended, 6000);
      return;
    } catch { /* 해독 실패 시 아래 방법으로 */ }
  }
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  const ended = new Promise(r => { audio.onended = r; audio.onerror = r; });
  try { await audio.play(); await withTimeout(ended, 6000); } catch { /* 재생 실패는 조용히 */ }
  URL.revokeObjectURL(url);
}

export async function speak(voice, text) {
  if (!voice) return;
  if (voice.kind === 'recording') {
    const blob = await getBlob(voice.id);
    if (blob) await playBlob(blob);
    return;
  }
  if (!('speechSynthesis' in window)) return;
  // 안드로이드는 음성 목록을 늦게 주거나 비워 둘 때가 많음 → 못 찾아도 'ko-KR'로 말하게 함
  const ko = pickKo() || await Promise.race([findKoVoice(), new Promise(r => setTimeout(() => r(null), 300))]);
  const set = utteranceSettings(voice.preset, ko);
  if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = set.lang; if (set.voice) u.voice = set.voice; u.pitch = set.pitch; u.rate = set.rate;
  const ended = new Promise(r => { u.onend = r; u.onerror = r; });
  speechSynthesis.speak(u);
  await withTimeout(ended, 4500);
}
