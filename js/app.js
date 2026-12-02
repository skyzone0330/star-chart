// 앱 시작점: 상태 보관, 화면 전환
import { loadState, saveState, createDefaultState } from './state.js';
import { addStar, isBoardFull, canEarn, justEarned } from './board.js';
import { pickVoice, pickPhrase, fillPhrase, speak } from './voices.js';
import { celebrate } from './celebrate.js';
import { isStaleTimer } from './timer.js';
import { getBlob } from './media-db.js';
import * as sound from './sound.js';
import { delay } from './dom.js';
import { renderKid, showCelebration, flyStars, showToast, advanceRoad } from './ui-kid.js';
import { installTimer } from './ui-timer.js';
import { installParent } from './ui-parent.js';

const root = document.getElementById('app');
let state = loadState();
if (isStaleTimer(state.activeTimer, Date.now())) state = { ...state, activeTimer: null };
let screen = 'kid';
let busy = false;
let lastVoiceId = null;
let photo = { id: null, url: null };
let incoming = 0; // 날아오는 중인 별 개수

export const getState = () => state;
export function setState(next) { state = next; saveState(state); render(); }
// 화면은 그대로 두고 저장만 (부모 메뉴에서 입력 중일 때 지워지지 않게)
export function saveQuiet(next) { state = next; saveState(state); }
export const env = { get screen() { return screen; } };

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
  const voice = pickVoice(state.voices, 'praise', { hasKoreanTTS: false }, Math.random, lastVoiceId);
  lastVoiceId = voice?.id ?? null;
  const text = (extra ? extra + ' ' : '') + fillPhrase(pickPhrase(state.phrases), state.childName);
  const soundOn = state.settings.sound;
  await celebrate({
    show: () => showCelebration({ face: voice?.face || '⭐', text, bonus }),
    say: () => (soundOn ? (sound.play('star'), voice ? delay(1200).then(() => speak(voice)) : null) : null),
    minMs: 3000,
  });
}

export const actions = {
  async pressTask(taskId, { bonus = false, inTime = null, extra = '', fromRect = null, guard = true } = {}) {
    if (busy) return false;
    sound.unlock();
    if (!canEarn(state, taskId, Date.now())) {
      showToast('오늘은 끝! 내일 또 해요 🌙');
      return false;
    }
    // 준비 타이머 완료(guard:false)는 진짜로 해낸 일이라 막지 않음
    if (guard && justEarned(state.log, Date.now())) {
      showToast('방금 별 받았어요! 조금 있다가 또 눌러요 😊');
      return false;
    }
    busy = true;
    try {
      const wasFull = isBoardFull(state);
      await praise({ extra, bonus });
      const n = bonus ? 2 : 1;
      incoming = n;
      setState(addStar(state, { taskId, bonus, inTime }));
      const first = state.stars.length - n;
      // 별 효과: 날아와요(기본) / 바로 채워져요 — 바로 채워질 때는 출발 위치 없이 착지 효과만
      const from = state.settings.starEffect === 'instant' ? null : fromRect;
      await flyStars(root, from, Array.from({ length: n }, (_, k) => first + k), bonus ? ['filled', 'bonus'] : ['filled']);
      incoming = 0;
      if (!isBoardFull(state)) await advanceRoad(root, state);
      render();
      if (!wasFull && isBoardFull(state) && state.settings.sound) sound.play('board');
      return true;
    } finally { incoming = 0; busy = false; }
  },
  // 비밀 선물 상자 열기 (별판이 다 찼을 때만)
  openGift() {
    if (!isBoardFull(state) || state.giftOpened) return;
    if (state.settings.sound) { sound.unlock(); sound.play('star'); }
    setState({ ...state, giftOpened: true });
  },
  openTimerSetup() { go('timerSetup'); },
  openParent() { go('gate'); },
  goHome() { go('kid'); },
};

export function go(name) { screen = name; render(); }

const screens = { kid: () => renderKid(root, state, { actions, photoUrl: photo.url, incoming }) };
export function registerScreen(name, fn) { screens[name] = fn; }
export const appRoot = root;

export function render() {
  refreshPhoto();
  (screens[screen] || screens.kid)();
}


// 휴대폰은 첫 터치 때 소리를 깨워 둬야 나중에(알람·타이머) 소리가 남
document.addEventListener('pointerdown', () => { sound.unlock(); sound.preload(); }, { capture: true });

try {
  render();
} catch (err) {
  // 저장된 데이터가 이상해도 하얀 화면 대신 기본 상태로 시작
  console.error(err);
  state = createDefaultState();
  render();
  alert('저장된 기록을 읽지 못해 처음 상태로 시작해요. 부모 메뉴의 백업 불러오기로 되살릴 수 있어요.');
}
const app = { root, getState, setState, saveQuiet, go, actions, registerScreen, env, praise, photoUrl };
installParent(app);
installTimer(app);

// 인터넷 없이 열리도록 서비스 워커 등록, 기록이 지워지지 않게 영구 저장 요청
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
navigator.storage?.persist?.().catch(() => {});
