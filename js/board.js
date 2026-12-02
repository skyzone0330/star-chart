// 별판 로직 (순수 함수, 새 상태를 돌려줌)
import { uid } from './state.js';

const LOG_MAX = 200;

export function addStar(state, { taskId, bonus = false, inTime = null, at = Date.now() }) {
  const stars = [...state.stars, { id: uid(), taskId, at, bonus: false }];
  if (bonus) stars.push({ id: uid(), taskId, at, bonus: true });
  const log = [...state.log, { taskId, at, bonus, inTime }].slice(-LOG_MAX);
  return { ...state, stars, log };
}

export function undoLastStar(state) {
  if (!state.stars.length) return state;
  const last = state.stars[state.stars.length - 1];
  const log = [...state.log];
  let i = log.length - 1;
  while (i >= 0 && !(log[i].taskId === last.taskId && log[i].at === last.at)) i--;
  if (i >= 0) {
    if (last.bonus) log[i] = { ...log[i], bonus: false }; // 보너스 별만 되돌림
    else log.splice(i, 1);
  }
  return { ...state, stars: state.stars.slice(0, -1), log };
}

const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// 오늘(로컬 날짜) 그 할 일을 해낸 횟수
export function countToday(log, taskId, now = Date.now()) {
  const today = dayKey(now);
  return log.filter(l => l.taskId === taskId && dayKey(l.at) === today).length;
}

// 하루 횟수 제한 안이면 true
export function canEarn(state, taskId, now = Date.now()) {
  const task = state.tasks.find(t => t.id === taskId);
  const limit = task && typeof task.dailyLimit === 'number' ? task.dailyLimit : null;
  return limit === null || countToday(state.log, taskId, now) < limit;
}

// 같은 할 일을 방금(기본 10초 안에) 눌렀으면 true — 연속으로 눌려 별이 여러 개 생기는 것 막기
export function justPressed(log, taskId, now = Date.now(), ms = 10000) {
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].taskId === taskId) return now - log[i].at < ms && now >= log[i].at;
  }
  return false;
}

// 오늘을 포함한 최근 7일 해낸 일 개수
export function weeklyCounts(log, now = Date.now()) {
  const days = [];
  for (let k = 6; k >= 0; k--) {
    const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - k);
    days.push({ key: dayKey(d.getTime()), label: '일월화수목금토'[d.getDay()], count: 0 });
  }
  const idx = Object.fromEntries(days.map((d, i) => [d.key, i]));
  for (const l of log) { const i = idx[dayKey(l.at)]; if (i !== undefined) days[i].count++; }
  return days;
}

export function isBoardFull(state) {
  return state.stars.length >= state.goal;
}

export function remaining(state) {
  return Math.max(0, state.goal - state.stars.length);
}

export function completeBoard(state, at = Date.now()) {
  const next = {
    ...state,
    stars: state.stars.slice(state.goal),
    boards: [...state.boards, { completedAt: at, goal: state.goal, rewardText: state.rewardText }],
  };
  const queue = state.rewardQueue || [];
  if (queue.length) {
    next.rewardText = queue[0].text;
    next.rewardPhotoId = queue[0].photoId || null;
    next.rewardQueue = queue.slice(1);
  }
  return next;
}

// 별판 한 줄에 놓을 별 개수: 줄마다 같은 개수가 되도록 (가능하면)
export function boardColumns(goal, maxCols) {
  const minRows = Math.ceil(goal / maxCols);
  for (let rows = minRows; rows <= minRows + 2; rows++) {
    if (goal % rows === 0 && goal / rows <= maxCols) return goal / rows;
  }
  return Math.ceil(goal / minRows);
}

// 선물까지 진행 정도 (날아오는 중인 별은 아직 안 센 것으로 봄)
export function rewardProgress(state, incoming = 0) {
  const collected = Math.min(state.goal, Math.max(0, state.stars.length - incoming));
  return { collected, left: state.goal - collected, pct: Math.round((collected / state.goal) * 100) };
}

// 부모가 별 개수를 직접 고칠 때: 줄이면 마지막 별부터 되돌리고(기록도 정리), 늘리면 '부모가 준 별'을 더함
export function setStarCount(state, n, at = Date.now()) {
  const target = Math.max(0, Math.min(Math.round(n), Math.max(state.goal, state.stars.length)));
  let next = state;
  while (next.stars.length > target) next = undoLastStar(next);
  if (next.stars.length < target) {
    const add = Array.from({ length: target - next.stars.length }, () => ({ id: uid(), taskId: 'parent', at, bonus: false }));
    next = { ...next, stars: [...next.stars, ...add] };
  }
  return next;
}
