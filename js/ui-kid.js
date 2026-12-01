// 아이 화면, 축하 장면, 선물 화면
import { h, showPhoto } from './dom.js';
import { isBoardFull, remaining, boardColumns } from './board.js';
import { starSvg } from './star-svg.js';

export const TILE_COLORS = ['#FFD6E0', '#C9F2D4', '#CDE7FF', '#FFE7B3', '#E6D9FF', '#FFDCC7', '#D2F4F1'];

function boardView(state) {
  const cells = [];
  for (let i = 0; i < state.goal; i++) {
    const s = state.stars[i];
    cells.push(h('span', { class: 'cell' + (s ? (s.bonus ? ' filled bonus' : ' filled') : ''), 'aria-hidden': 'true' },
      starSvg(s ? (s.bonus ? 'bonus' : 'filled') : 'empty', { size: 40 })));
  }
  return h('div', { class: 'board', style: `--cols:${boardColumns(state.goal, 6)};--cols-wide:${boardColumns(state.goal, 10)}`, 'aria-label': `별 ${Math.min(state.stars.length, state.goal)}개 / ${state.goal}개` }, cells);
}

function rewardView(state, photoUrl) {
  const left = remaining(state);
  return h('div', { class: 'reward' },
    photoUrl ? h('img', { class: 'reward-photo', src: photoUrl, alt: '선물', onclick: () => showPhoto(photoUrl, state.rewardText) }) : h('span', { class: 'reward-icon' }, '🎁'),
    h('div', { class: 'reward-text' },
      h('div', { class: 'reward-stars', 'aria-hidden': 'true' }, Array.from({ length: Math.min(left, 10) }, () => starSvg('empty', { size: 20 })), left > 10 ? '…' : null),
      h('div', {}, left > 0 ? `${left}개 남았어!` : '다 모았어!'),
      state.rewardText ? h('div', { class: 'reward-name' }, state.rewardText) : null));
}

export function renderKid(root, state, { actions, photoUrl }) {
  const title = state.childName ? `${state.childName}의 별판` : '칭찬 별판';
  const header = h('header', { class: 'top' },
    h('h1', {}, title),
    h('button', { class: 'icon-btn', 'aria-label': '준비 타이머', onclick: actions.openTimerSetup }, '⏰'),
    h('button', { class: 'icon-btn', 'aria-label': '부모 메뉴', onclick: actions.openParent }, '⚙️'));

  if (isBoardFull(state)) {
    root.replaceChildren(h('main', { class: 'kid' }, header, boardView(state),
      h('section', { class: 'gift-day' },
        h('div', { class: 'gift-burst' }, starSvg('filled', { size: 56, sparkle: true }), starSvg('bonus', { size: 44 }), starSvg('filled', { size: 56, sparkle: true })),
        h('h2', {}, '선물 받는 날!'),
        photoUrl ? h('img', { class: 'gift-photo', src: photoUrl, alt: '선물', onclick: () => showPhoto(photoUrl, state.rewardText) }) : h('div', { class: 'gift-icon' }, '🎁'),
        state.rewardText ? h('p', { class: 'gift-name' }, state.rewardText) : null,
        h('p', { class: 'hint' }, '엄마·아빠가 ⚙️에서 "선물 줬어요"를 누르면 새 별판이 시작돼요'))));
    return;
  }

  const tiles = state.tasks.map((t, i) => h('button', {
    class: 'task', style: `background:${TILE_COLORS[i % TILE_COLORS.length]}`,
    onclick: () => actions.pressTask(t.id),
  }, h('span', { class: 'task-emoji' }, t.emoji), h('span', { class: 'task-name' }, t.name)));

  root.replaceChildren(h('main', { class: 'kid' }, header, boardView(state), rewardView(state, photoUrl),
    h('section', { class: 'tasks' }, tiles)));
}

export function showCelebration({ face, text, bonus }) {
  const clouds = [h('i', { class: 'cloud c1' }), h('i', { class: 'cloud c2' })];
  const confetti = Array.from({ length: 24 }, (_, i) => h('i', {
    class: 'confetti',
    style: `left:${(i * 37) % 100}%;animation-delay:${(i % 6) * 0.08}s;background:${TILE_COLORS[i % TILE_COLORS.length]}`,
  }));
  const el = h('div', { class: 'overlay celebrate', role: 'status', 'aria-live': 'polite' },
    clouds, confetti,
    h('div', { class: 'big-star' }, starSvg('filled', { size: 200, sparkle: true })),
    bonus ? h('div', { class: 'bonus-star' }, starSvg('bonus', { size: 34 }), ' 보너스 별!') : null,
    h('div', { class: 'speaker' }, h('span', { class: 'face' }, face), h('span', { class: 'bubble' }, text)));
  document.body.append(el);
  return el;
}
