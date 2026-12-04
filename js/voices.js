// 칭찬·알림 목소리: 고르기(순수) + 재생
import { getBlob } from './media-db.js';

export function pickVoice(voices, purpose, { hasKoreanTTS }, rng = Math.random, lastId = null) {
  const pool = voices.filter(v => v.enabled && v.purpose === purpose && (v.kind !== 'character' || hasKoreanTTS));
  if (!pool.length) return null;
  const fresh = pool.length > 1 ? pool.filter(v => v.id !== lastId) : pool;
  return fresh[Math.floor(rng() * fresh.length)] || fresh[0];
}

// 이름 뒤 조사를 받침에 맞게 고름 (하늘아 / 지우야, 하늘이 / 지우가 …)
// [받침 없을 때, 받침 있을 때]
const PAIR = { 야: ['야', '아'], 아: ['야', '아'], 가: ['가', '이'], 이: ['가', '이'], 는: ['는', '은'], 은: ['는', '은'],
  를: ['를', '을'], 을: ['를', '을'], 와: ['와', '과'], 과: ['와', '과'], 랑: ['랑', '이랑'], 이랑: ['랑', '이랑'] };
const isHangul = ch => ch >= '가' && ch <= '힣';

export function fillPhrase(text, name) {
  const n = name || '우리 아기';
  // 이름 끝의 기호·이모지(♡, 💙 등)는 떼어 두고 마지막 한글 글자로 받침을 봄
  const m = n.match(/^(.*[가-힣])([^가-힣]*)$/s);
  const core = m ? m[1] : n, tail = m ? m[2] : '';
  const last = core[core.length - 1];
  const batchim = isHangul(last) && (last.charCodeAt(0) - 0xAC00) % 28 !== 0;
  return text.replace(/\{이름\}(이랑|랑|야|아|가|이|는|은|를|을|와|과)?(?![가-힣])|\{이름\}/g, (all, pt) => {
    if (!pt || !m) return n + (pt || '');
    const chosen = PAIR[pt][batchim ? 1 : 0];
    // 부르는 말(야/아)은 기호를 뒤로: 젬젬♡ → 젬젬아♡
    return (pt === '야' || pt === '아') ? core + chosen + tail : n + chosen;
  });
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
