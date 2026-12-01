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
  return { ...state, stars: state.stars.slice(0, -1) };
}

export function isBoardFull(state) {
  return state.stars.length >= state.goal;
}

export function remaining(state) {
  return Math.max(0, state.goal - state.stars.length);
}

export function completeBoard(state, at = Date.now()) {
  return {
    ...state,
    stars: state.stars.slice(state.goal),
    boards: [...state.boards, { completedAt: at, goal: state.goal, rewardText: state.rewardText }],
  };
}

// 별판 한 줄에 놓을 별 개수: 줄마다 같은 개수가 되도록 (가능하면)
export function boardColumns(goal, maxCols) {
  const minRows = Math.ceil(goal / maxCols);
  for (let rows = minRows; rows <= minRows + 2; rows++) {
    if (goal % rows === 0 && goal / rows <= maxCols) return goal / rows;
  }
  return Math.ceil(goal / minRows);
}
