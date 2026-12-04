// 앱 상태: 기본값, 불러오기, 저장
export const STORAGE_KEY = 'starChart.v1';

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function createDefaultState() {
  return {
    version: 1,
    childName: '',
    goal: 10,
    rewardText: '',
    rewardPhotoId: null,
    rewardQueue: [], // 다음 선물 목록 [{ id, text, photoId }]
    tasks: [
      { id: 't-teeth', emoji: '🪥', name: '양치', dailyLimit: 3 },
      { id: 't-meal', emoji: '🍚', name: '밥 혼자 먹기', dailyLimit: 3 },
      { id: 't-toys', emoji: '🧸', name: '장난감 정리', dailyLimit: null },
      { id: 't-dress', emoji: '👕', name: '옷 입기', dailyLimit: null },
      { id: 't-shoes', emoji: '👟', name: '신발 정리', dailyLimit: null },
      { id: 't-sleep', emoji: '🛏️', name: '방에서 혼자 자기', dailyLimit: 1 },
      { id: 't-self', emoji: '⭐', name: '스스로 했어요', dailyLimit: null },
    ],
    stars: [],
    boards: [],
    log: [],
    phrases: [
      '잘했어 {이름}야!',
      '최고야!',
      '스스로 해냈구나!',
      '우와, 대단해!',
      '멋지다 {이름}!',
      '정말 잘했어요!',
    ],
    voices: [], // 가족이 직접 녹음한 목소리만 들어감
    alarms: [],
    alarmFired: {},
    settings: { sound: true, bonus: true, starEffect: 'fly', giftSecret: false, repeatGuard: true }, // starEffect: 'fly'(날아와요) | 'instant'(바로 채워져요)
    activeTimer: null,
    giftOpened: false, // 비밀 선물 상자를 아이가 열었는지 (새 별판에서 다시 닫힘)
    lastBackupAt: null, // 마지막으로 백업 파일을 저장한 시각
  };
}

// 배열 항목이 올바른 모양인지 검사 (깨진 데이터 때문에 화면이 하얘지지 않게)
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const isStr = x => typeof x === 'string';
const ITEM_OK = {
  rewardQueue: q => isObj(q) && isStr(q.id) && isStr(q.text) && q.text.length > 0 && (q.photoId == null || isStr(q.photoId)),
  tasks: t => isObj(t) && isStr(t.id) && isStr(t.emoji) && isStr(t.name) && t.name.length > 0,
  stars: s => isObj(s) && isStr(s.taskId) && typeof s.at === 'number',
  boards: b => isObj(b) && typeof b.completedAt === 'number' && typeof b.goal === 'number',
  log: l => isObj(l) && isStr(l.taskId) && typeof l.at === 'number',
  phrases: p => isStr(p) && p.trim().length > 0,
  voices: v => isObj(v) && isStr(v.id) && v.kind === 'recording' && isStr(v.face) && isStr(v.name), // 예전 캐릭터 목소리는 버림
  alarms: a => isObj(a) && isStr(a.id) && /^\d{2}:\d{2}$/.test(a.time) && Array.isArray(a.days) && isStr(a.taskId),
};
const MUST_NOT_BE_EMPTY = ['tasks', 'phrases'];
export const GOAL_MIN = 5;
export const GOAL_MAX = 30;

export function loadState(storage = localStorage) {
  const base = createDefaultState();
  let saved;
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY));
  } catch {
    return base;
  }
  if (!isObj(saved)) return base;
  for (const key of Object.keys(base)) {
    if (!(key in saved)) continue;
    const def = base[key], val = saved[key];
    if (Array.isArray(def)) {
      if (!Array.isArray(val)) continue;
      const ok = ITEM_OK[key] ? val.filter(ITEM_OK[key]) : val;
      if (ok.length || !MUST_NOT_BE_EMPTY.includes(key)) base[key] = ok;
    } else if (key === 'goal') {
      if (typeof val === 'number' && Number.isFinite(val)) base.goal = Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(val)));
    } else if (key === 'settings') {
      if (val && typeof val === 'object') {
        // 알고 있는 설정만 남김 (예전 소리 고르기 값 등은 버림)
        for (const k of Object.keys(def)) if (typeof val[k] === typeof def[k]) base.settings[k] = val[k];
        if (!['fly', 'instant'].includes(base.settings.starEffect)) base.settings.starEffect = 'fly';
      }
    } else if (key === 'alarmFired') {
      if (val && typeof val === 'object') base.alarmFired = val;
    } else if (key === 'activeTimer') {
      base.activeTimer = val && typeof val === 'object' ? val : null;
    } else if (key === 'lastBackupAt') {
      base.lastBackupAt = typeof val === 'number' && Number.isFinite(val) ? val : null;
    } else if (key === 'rewardPhotoId') {
      base.rewardPhotoId = typeof val === 'string' ? val : null;
    } else if (typeof val === typeof def) {
      base[key] = val;
    }
  }
  return base;
}

export function saveState(state, storage = localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}
