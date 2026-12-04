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
    if (guard && state.settings.repeatGuard !== false && justEarned(state.log, Date.now())) {
      showToast('방금 별 받았어요! 조금 있다가 또 눌러요 😊');
      return false;
    }
    busy = true;
    try {
      const wasFull = isBoardFull(state);
      const praising = praise({ extra, bonus });
      const dy = window.scrollY;
      if (dy > 0) {
        window.scrollTo({ top: 0, behavior: 'instant' });
        if (fromRect) fromRect = { left: fromRect.left, width: fromRect.width, height: fromRect.height, top: fromRect.top + dy };
      }
      await praising;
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
  goHome() { leaveToKid(false); },
};

// ---- 화면 이동과 폰 뒤로가기 ----
// 별판이 아닌 화면에 들어갈 때 폰에 "한 칸 들어왔다"고 알려 둠 → 뒤로가기를 누르면 앱이 꺼지지 않고 별판으로 감
let depth = 0;          // 0: 별판, 1: 다른 화면에 들어와 있음
let ignorePop = false;  // 앱이 스스로 history.back() 했을 때 생기는 popstate는 무시
const leaveGuards = {}; // 화면별 "나가기 전 확인" (예: 부모 메뉴 저장 안 함)
// 별판 지킴이: 별판 아래에 한 칸을 더 깔아 둠 → 별판에서 뒤로가기를 누르면 바로 닫히지 않고 "한 번 더 누르면 닫혀요"
// (크롬은 사용자가 '누른 상태'가 아닐 때 만든 칸은 건너뜀. 폰 터치는 손을 뗄 때(click) 눌렀다고 인정되므로 그때 깔아 둠)
let atBase = true;      // 지킴이 칸이 아직 없음 (뒤로가기를 누르면 바로 닫힘)
let exitTimer = null;
const userActive = () => navigator.userActivation ? navigator.userActivation.isActive : true;
function ensureGuard() {
  if (!atBase || !userActive()) return;
  history.pushState({ starChart: 'kid' }, '');
  atBase = false;
  clearTimeout(exitTimer); exitTimer = null;
}
if (history.state?.starChart === 'kid') atBase = false; // 새로고침해도 칸이 남아 있음
else if (history.state?.starChart === 'sub') { history.replaceState({ starChart: 'kid' }, ''); atBase = false; }
export function registerLeaveGuard(name, fn) { leaveGuards[name] = fn; }

export function go(name) {
  if (name !== 'kid' && depth === 0) { ensureGuard(); history.pushState({ starChart: 'sub' }, ''); depth = 1; }
  else if (name === 'kid' && depth === 1) { depth = 0; ignorePop = true; history.back(); }
  screen = name;
  render();
}

// ⬅️ 버튼이나 폰 뒤로가기로 별판에 돌아가기 (화면별 확인을 먼저 거침)
async function leaveToKid(fromPop) {
  const guard = leaveGuards[screen];
  if (guard && !(await guard())) {
    if (fromPop) { history.pushState({ starChart: 'sub' }, ''); depth = 1; } // 나가지 않기로 했으면 다시 한 칸 들어옴
    return;
  }
  if (fromPop) depth = 0;
  go('kid');
}
window.addEventListener('popstate', e => {
  if (ignorePop) { ignorePop = false; return; }
  if (depth === 1) { leaveToKid(true); return; }
  if (e.state?.starChart === 'kid') return; // 아직 지킴이 칸 위에 있음
  // 별판에서 뒤로가기: 2초 안에 한 번 더 누르면 닫힘
  atBase = true;
  showToast('한 번 더 누르면 칭찬별이 닫혀요', 2000);
  clearTimeout(exitTimer);
  exitTimer = setTimeout(() => { exitTimer = null; ensureGuard(); }, 2000); // 2초 뒤 다음 터치 때 다시 깔림
});

const screens = { kid: () => renderKid(root, state, { actions, photoUrl: photo.url, incoming }) };
export function registerScreen(name, fn) { screens[name] = fn; }
export const appRoot = root;

export function render() {
  refreshPhoto();
  (screens[screen] || screens.kid)();
}


// 휴대폰은 첫 터치 때 소리를 깨워 둬야 나중에(알람·타이머) 소리가 남
document.addEventListener('pointerdown', () => { sound.unlock(); sound.preload(); if (!exitTimer) ensureGuard(); }, { capture: true });
for (const ev of ['click', 'keydown', 'touchend']) document.addEventListener(ev, () => { if (!exitTimer) ensureGuard(); }, { capture: true });

try {
  render();
} catch (err) {
  // 저장된 데이터가 이상해도 하얀 화면 대신 기본 상태로 시작
  console.error(err);
  state = createDefaultState();
  render();
  alert('저장된 기록을 읽지 못해 처음 상태로 시작해요. 부모 메뉴의 백업 불러오기로 되살릴 수 있어요.');
}
const app = { root, getState, setState, saveQuiet, go, actions, registerScreen, registerLeaveGuard, env, praise, photoUrl };
installParent(app);
installTimer(app);

// 인터넷 없이 열리도록 서비스 워커 등록, 기록이 지워지지 않게 영구 저장 요청
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
navigator.storage?.persist?.().catch(() => {});
