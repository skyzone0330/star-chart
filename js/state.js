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
    tasks: [
      { id: 't-teeth', emoji: '🪥', name: '양치' },
      { id: 't-meal', emoji: '🍚', name: '밥 혼자 먹기' },
      { id: 't-toys', emoji: '🧸', name: '장난감 정리' },
      { id: 't-dress', emoji: '👕', name: '옷 입기' },
      { id: 't-shoes', emoji: '👟', name: '신발 정리' },
      { id: 't-sleep', emoji: '🛏️', name: '방에서 혼자 자기' },
      { id: 't-self', emoji: '⭐', name: '스스로 했어요' },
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
    voices: [
      { id: 'v-chick', kind: 'character', preset: 'chick', face: '🐥', name: '병아리', purpose: 'praise', enabled: true },
      { id: 'v-bear', kind: 'character', preset: 'bear', face: '🐻', name: '곰돌이', purpose: 'praise', enabled: true },
      { id: 'v-rabbit', kind: 'character', preset: 'rabbit', face: '🐰', name: '토끼', purpose: 'praise', enabled: true },
      { id: 'v-lion', kind: 'character', preset: 'lion', face: '🦁', name: '사자', purpose: 'praise', enabled: true },
    ],
    alarms: [],
    alarmFired: {},
    settings: { sound: true, bonus: true },
    activeTimer: null,
  };
}

// 배열 항목이 올바른 모양인지 검사 (깨진 데이터 때문에 화면이 하얘지지 않게)
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const isStr = x => typeof x === 'string';
const ITEM_OK = {
  tasks: t => isObj(t) && isStr(t.id) && isStr(t.emoji) && isStr(t.name) && t.name.length > 0,
  stars: s => isObj(s) && isStr(s.taskId) && typeof s.at === 'number',
  boards: b => isObj(b) && typeof b.completedAt === 'number' && typeof b.goal === 'number',
  log: l => isObj(l) && isStr(l.taskId) && typeof l.at === 'number',
  phrases: p => isStr(p) && p.trim().length > 0,
  voices: v => isObj(v) && isStr(v.id) && (v.kind === 'character' || v.kind === 'recording') && isStr(v.face) && isStr(v.name),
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
      if (val && typeof val === 'object') base.settings = { ...def, ...val };
    } else if (key === 'alarmFired') {
      if (val && typeof val === 'object') base.alarmFired = val;
    } else if (key === 'activeTimer') {
      base.activeTimer = val && typeof val === 'object' ? val : null;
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
