// 칭찬·알림 목소리: 고르기(순수) + 재생
import { getBlob } from './media-db.js';

export function pickVoice(voices, purpose, { hasKoreanTTS }, rng = Math.random, lastId = null) {
  const pool = voices.filter(v => v.enabled && v.purpose === purpose && (v.kind !== 'character' || hasKoreanTTS));
  if (!pool.length) return null;
  const fresh = pool.length > 1 ? pool.filter(v => v.id !== lastId) : pool;
  return fresh[Math.floor(rng() * fresh.length)] || fresh[0];
}

export function fillPhrase(text, name) {
  return text.replaceAll('{이름}', name || '우리 아기');
}

export function pickPhrase(phrases, rng = Math.random) {
  return phrases[Math.floor(rng() * phrases.length)] || '잘했어요!';
}

// ---- 재생: 가족이 녹음한 목소리만 ----
import { getAudioContext } from './sound.js';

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

export async function speak(voice) {
  if (!voice || voice.kind !== 'recording') return;
  const blob = await getBlob(voice.id);
  if (blob) await playBlob(blob);
}
