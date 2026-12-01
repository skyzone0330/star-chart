// 앱 시작점: 상태 보관, 화면 전환
import { loadState, saveState, createDefaultState } from './state.js';
import { addStar, isBoardFull } from './board.js';
import { pickVoice, pickPhrase, fillPhrase, hasKoreanTTS, onKoreanTTSReady, primeSpeech, speak } from './voices.js';
import { celebrate } from './celebrate.js';
import { isStaleTimer } from './timer.js';
import { getBlob } from './media-db.js';
import * as sound from './sound.js';
import { delay } from './dom.js';
import { renderKid, showCelebration } from './ui-kid.js';
import { installTimer } from './ui-timer.js';
import { installParent } from './ui-parent.js';

const root = document.getElementById('app');
let state = loadState();
if (isStaleTimer(state.activeTimer, Date.now())) state = { ...state, activeTimer: null };
let screen = 'kid';
let busy = false;
let lastVoiceId = null;
// 말하기 기능이 있으면 캐릭터 목소리를 씀 (한국어 음성 목록이 늦게 와도)
const canSpeak = 'speechSynthesis' in window;
let koFound = false;
let photo = { id: null, url: null };

export const getState = () => state;
export function setState(next) { state = next; saveState(state); render(); }
export const env = { get ttsOk() { return canSpeak; }, get koFound() { return koFound; }, get screen() { return screen; } };

async function refreshPhoto() {
  if (photo.id === state.rewardPhotoId) return;
  if (photo.url) URL.revokeObjectURL(photo.url);
  photo = { id: state.rewardPhotoId, url: null };
  if (state.rewardPhotoId) {
    const blob = await getBlob(state.rewardPhotoId);
    if (blob && photo.id === state.rewardPhotoId) { photo.url = URL.createObjectURL(blob); render(); }
  }
}
export const photoUrl = () => photo.url;

// 축하 장면 + 칭찬 목소리 (약 3초)
export async function praise({ extra = '', bonus = false } = {}) {
  const voice = pickVoice(state.voices, 'praise', { hasKoreanTTS: canSpeak }, Math.random, lastVoiceId);
  lastVoiceId = voice?.id ?? null;
  const text = (extra ? extra + ' ' : '') + fillPhrase(pickPhrase(state.phrases), state.childName);
  const soundOn = state.settings.sound;
  await celebrate({
    show: () => showCelebration({ face: voice?.face || '⭐', text, bonus }),
    say: () => (soundOn ? (sound.chime(), delay(400).then(() => speak(voice, text))) : null),
    minMs: 3000,
  });
}

export const actions = {
  async pressTask(taskId, { bonus = false, inTime = null, extra = '' } = {}) {
    if (busy) return false;
    busy = true;
    sound.unlock();
    try {
      await praise({ extra, bonus });
      setState(addStar(state, { taskId, bonus, inTime }));
      if (isBoardFull(state) && state.settings.sound) sound.fanfare();
      return true;
    } finally { busy = false; }
  },
  openTimerSetup() { go('timerSetup'); },
  openParent() { go('gate'); },
  goHome() { go('kid'); },
};

export function go(name) { screen = name; render(); }

const screens = { kid: () => renderKid(root, state, { actions, photoUrl: photo.url }) };
export function registerScreen(name, fn) { screens[name] = fn; }
export const appRoot = root;

export function render() {
  refreshPhoto();
  (screens[screen] || screens.kid)();
}

hasKoreanTTS().then(v => { koFound = koFound || v; });
onKoreanTTSReady(() => { koFound = true; });

// 휴대폰은 첫 터치 때 소리를 깨워 둬야 나중에(알람·타이머) 소리가 남
document.addEventListener('pointerdown', () => { sound.unlock(); primeSpeech(); }, { capture: true });

try {
  render();
} catch (err) {
  // 저장된 데이터가 이상해도 하얀 화면 대신 기본 상태로 시작
  console.error(err);
  state = createDefaultState();
  render();
  alert('저장된 기록을 읽지 못해 처음 상태로 시작해요. 부모 메뉴의 백업 불러오기로 되살릴 수 있어요.');
}
const app = { root, getState, setState, go, actions, registerScreen, env, praise };
installParent(app);
installTimer(app);

// 인터넷 없이 열리도록 서비스 워커 등록, 기록이 지워지지 않게 영구 저장 요청
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
navigator.storage?.persist?.().catch(() => {});
