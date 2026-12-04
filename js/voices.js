// 칭찬·알림 목소리: 고르기(순수) + 재생
import { getBlob } from './media-db.js';

export function pickVoice(voices, purpose, { hasKoreanTTS }, rng = Math.random, lastId = null) {
  const pool = voices.filter(v => v.enabled && v.purpose === purpose && (v.kind !== 'character' || hasKoreanTTS));
  if (!pool.length) return null;
  const fresh = pool.length > 1 ? pool.filter(v => v.id !== lastId) : pool;
  return fresh[Math.floor(rng() * fresh.length)] || fresh[0];
}

// 이름을 자연스럽게 넣기
// - 부를 때: 하늘아 / 지우야 (이름 끝 기호는 뒤로: 젬젬아♡)
// - 그 밖에는 받침 있는 이름에 '이'를 붙여 부르는 말처럼: 젬젬이가, 젬젬이는, 젬젬이도, 역시 우리 젬젬이!
// - 조사는 받침에 맞게: 가/이, 는/은, 를/을, 와/과, 랑/이랑
const VOWEL_FORM = { 가: '가', 이: '가', 는: '는', 은: '는', 를: '를', 을: '를', 와: '와', 과: '와', 랑: '랑', 이랑: '랑' };

export function nameWord(name) {
  const m = (name || '').match(/^(.*[가-힣])([^가-힣]*)$/s);
  if (!m) return name || '';
  const batchim = (m[1].charCodeAt(m[1].length - 1) - 0xAC00) % 28 !== 0;
  return m[1] + (batchim ? '이' : '') + m[2];
}

export function fillPhrase(text, name) {
  const n = name || '우리 아기';
  // 이름 끝의 기호·이모지(♡, 💙 등)는 떼어 두고 마지막 한글 글자로 받침을 봄
  const m = n.match(/^(.*[가-힣])([^가-힣]*)$/s);
  if (!m) return text.replaceAll('{이름}', n);
  const [, core, tail] = m;
  const batchim = (core.charCodeAt(core.length - 1) - 0xAC00) % 28 !== 0;
  const base = batchim ? core + '이' : core; // 젬젬 → 젬젬이
  return text.replace(/\{이름\}(?:이(?=[가-힣]))?([가-힣]*)/g, (all, rest) => {
    if (rest === '야' || rest === '아') return core + (batchim ? '아' : '야') + tail;
    if (VOWEL_FORM[rest]) return base + VOWEL_FORM[rest] + tail;
    return base + rest + tail;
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
