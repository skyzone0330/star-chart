// 아이 화면, 축하 장면, 선물 화면, 별 날아가기
import { h, showPhoto, delay } from './dom.js';
import { isBoardFull, boardColumns, countToday, rewardProgress } from './board.js';
import { nameWord } from './voices.js';
import { starSvg } from './star-svg.js';

export const TILE_COLORS = ['#FFD6E0', '#C9F2D4', '#CDE7FF', '#FFE7B3', '#E6D9FF', '#FFDCC7', '#D2F4F1'];

// incoming: 방금 받아서 아직 날아오는 중인 별 개수 (그 칸은 잠깐 숨겨 둠)
function boardView(state, incoming) {
  const firstIncoming = state.stars.length - incoming;
  const cells = [];
  for (let i = 0; i < state.goal; i++) {
    const s = state.stars[i];
    const hidden = s && i >= firstIncoming;
    cells.push(h('span', { class: 'cell' + (s ? (s.bonus ? ' filled bonus' : ' filled') : '') + (hidden ? ' incoming' : ''), 'data-index': String(i), 'aria-hidden': 'true' },
      starSvg(s ? (s.bonus ? 'bonus' : 'filled') : 'empty', { size: null })));
  }
  return h('div', {
    class: 'board',
    style: `--cols:${boardColumns(state.goal, 6)};--cols-wide:${boardColumns(state.goal, 10)}`,
    'aria-label': `별 ${Math.min(state.stars.length, state.goal)}개 / ${state.goal}개`,
  }, cells);
}

// 선물 칸 (시안 A: 선물까지 가는 길) — 얼굴 별이 막대를 따라 선물로 걸어감
const roadTitle = left => (left === 1 ? '별 1개만 더! 거의 다 왔어!' : `선물까지 별 ${left}개!`);

function rewardView(state, photoUrl, incoming) {
  const { collected, left, pct } = rewardProgress(state, incoming);
  const walker = h('div', { class: 'walker', style: `left:${pct}%` }, starSvg('filled', { size: null }));
  const secret = state.settings.giftSecret;
  const gift = secret
    ? h('div', { class: 'road-gift secret' + (left === 1 ? ' shake' : ''), 'aria-hidden': 'true' }, '🎁', h('span', { class: 'secret-q' }, '?'))
    : photoUrl
    ? h('button', { class: 'road-gift photo' + (left === 1 ? ' shake' : ''), 'aria-label': '선물 사진 크게 보기', onclick: () => showPhoto(photoUrl, state.rewardText) },
      h('img', { src: photoUrl, alt: '선물' }))
    : h('div', { class: 'road-gift' + (left === 1 ? ' shake' : ''), 'aria-hidden': 'true' }, '🎁');
  return h('div', { class: 'reward road-card', 'aria-label': `선물까지 별 ${left}개 남았어요` },
    h('div', { class: 'road-title' }, roadTitle(left)),
    h('div', { class: 'road' },
      h('div', { class: 'track' }, h('div', { class: 'fill', style: `width:${pct}%` }), walker),
      gift),
    h('div', { class: 'road-ends' },
      h('span', { class: 'road-count' }, `${collected}개 모았어`),
      h('span', {}, secret ? '🎁 비밀 선물!' : state.rewardText ? `🎁 ${state.rewardText}` : `${state.goal}개면 선물`)));
}

// 별이 칸에 박힌 뒤, 선물 길의 별도 한 칸 앞으로 걸어감
export async function advanceRoad(root, state) {
  const card = root.querySelector('.road-card');
  if (!card) return;
  const { collected, left, pct } = rewardProgress(state);
  card.querySelector('.walker').style.left = pct + '%';
  card.querySelector('.fill').style.width = pct + '%';
  card.querySelector('.road-title').textContent = roadTitle(left);
  card.querySelector('.road-count').textContent = `${collected}개 모았어`;
  await delay(650);
}

function taskTile(t, i, state, actions, now) {
  const limit = typeof t.dailyLimit === 'number' ? t.dailyLimit : null;
  const used = limit ? Math.min(countToday(state.log, t.id, now), limit) : 0;
  const done = limit !== null && used >= limit;
  return h('button', {
    class: 'task' + (done ? ' done' : ''), style: `background:${TILE_COLORS[i % TILE_COLORS.length]}`,
    'aria-label': done ? `${t.name}, 오늘은 다 했어요` : t.name,
    onclick: e => actions.pressTask(t.id, { fromRect: e.currentTarget.getBoundingClientRect() }),
  },
  h('span', { class: 'task-emoji' }, t.emoji),
  h('span', { class: 'task-name' }, t.name),
  limit ? h('span', { class: 'task-dots', 'aria-hidden': 'true' }, Array.from({ length: limit }, (_, k) => h('i', { class: k < used ? 'on' : '' }))) : null,
  done ? h('span', { class: 'task-done' }, '오늘은 끝!') : null);
}

let justOpened = false; // 방금 상자를 열었으면 등장 효과를 한 번 보여 줌

export function renderKid(root, state, { actions, photoUrl, incoming = 0, now = Date.now() }) {
  const title = state.childName ? `${nameWord(state.childName)}의 칭찬별` : '칭찬별';
  const header = h('header', { class: 'top' },
    h('h1', {}, title),
    h('button', { class: 'icon-btn', 'aria-label': '준비 타이머', onclick: actions.openTimerSetup }, '⏱️'),
    h('button', { class: 'icon-btn', 'aria-label': '부모 메뉴', onclick: actions.openParent }, '⚙️'));

  // 방금 받은 별로 별판이 다 찼다면, 별이 날아와 앉을 때까지는 원래 화면을 보여 줌
  const fillingNow = incoming > 0 && state.stars.length - incoming < state.goal;
  if (isBoardFull(state) && !fillingNow) {
    const extra = state.stars.length - state.goal;
    const extraIncoming = Math.min(extra, incoming);
    const closed = state.settings.giftSecret && !state.giftOpened;
    const reveal = justOpened; justOpened = false;
    const openBox = async e => {
      const box = e.currentTarget;
      if (box.classList.contains('box-pop')) return;
      box.classList.add('box-pop');
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      await delay(reduce ? 0 : 650);
      justOpened = true;
      actions.openGift();
    };
    const prize = closed
      ? [h('button', { class: 'secret-box', 'aria-label': '선물 상자 열기', onclick: openBox }, '🎁', h('span', { class: 'secret-q' }, '?')),
        h('p', { class: 'gift-name' }, '눌러서 열어 봐!')]
      : [h('div', { class: reveal ? 'reveal' : '' },
        reveal ? h('div', { class: 'reveal-sparks', 'aria-hidden': 'true' }, Array.from({ length: 8 }, (_, k) => h('i', { style: `--a:${k * 45}deg` }, starSvg('filled', { size: 34 })))) : null,
        photoUrl ? h('img', { class: 'gift-photo', src: photoUrl, alt: '선물', onclick: () => showPhoto(photoUrl, state.rewardText) }) : h('div', { class: 'gift-icon' }, '🎁'),
        state.rewardText ? h('p', { class: 'gift-name' }, state.rewardText) : null)];
    root.replaceChildren(h('main', { class: 'kid' }, header, boardView(state, incoming),
      h('section', { class: 'gift-day' },
        h('div', { class: 'gift-burst' }, starSvg('filled', { size: 56, sparkle: true }), starSvg('bonus', { size: 44 }), starSvg('filled', { size: 56, sparkle: true })),
        h('h2', {}, closed ? '선물 상자가 왔어요!' : '선물 받는 날!'),
        prize,
        extra > 0 ? h('p', { class: 'extra-stars' + (extraIncoming ? ' incoming' : '') },
          starSvg('filled', { size: 30 }), ` +${extra} 다음 별판에 모아 뒀어요`) : null,
        h('p', { class: 'hint' }, '엄마·아빠가 ⚙️에서 "선물 줬어요"를 누르면 새 별판이 시작돼요'))));
    return;
  }

  const tiles = state.tasks.map((t, i) => taskTile(t, i, state, actions, now));
  root.replaceChildren(h('main', { class: 'kid' }, header, boardView(state, incoming), rewardView(state, photoUrl, incoming),
    h('section', { class: 'tasks' }, tiles)));
}

// 별이 누른 자리에서 날아가 별판 칸에 쏙 들어감
// kinds: ['filled'] 또는 ['filled', 'bonus'] / starIndexes: 새로 생긴 별의 번호
export async function flyStars(root, fromRect, starIndexes, kinds) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const flights = starIndexes.map(async (idx, n) => {
    const target = root.querySelector(`.cell[data-index="${idx}"]`) || root.querySelector('.extra-stars');
    if (!target) return;
    if (reduce || !fromRect || !target.animate) { reveal(target); return; }
    await delay(n * 300);
    const to = target.getBoundingClientRect();
    const size = Math.max(36, Math.min(to.width || 48, 84));
    const sx = fromRect.left + fromRect.width / 2 - size / 2, sy = fromRect.top + fromRect.height / 2 - size / 2;
    const ex = to.left + to.width / 2 - size / 2, ey = to.top + to.height / 2 - size / 2;
    const mx = (sx + ex) / 2, my = Math.min(sy, ey) - 120;
    const star = starSvg(kinds[n] || 'filled', { size, sparkle: true });
    const flyer = h('div', { class: 'flying-star', style: `left:0;top:0;width:${size}px;height:${size}px` }, star);
    document.body.append(flyer);
    const anim = flyer.animate([
      { transform: `translate(${sx}px, ${sy}px) scale(1.6) rotate(0deg)`, opacity: 0.6 },
      { transform: `translate(${mx}px, ${my}px) scale(1.4) rotate(200deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${ex}px, ${ey}px) scale(1) rotate(360deg)`, opacity: 1 },
    ], { duration: 850, easing: 'cubic-bezier(.35,.0,.25,1)' });
    await anim.finished.catch(() => {});
    flyer.remove();
    reveal(target);
  });
  await Promise.all(flights);
  await delay(350);
}

function reveal(el) {
  el.classList.remove('incoming');
  el.classList.add('landed');
}

// 짧은 안내 (예: 오늘은 끝!)
export function showToast(text, ms = 1800) {
  const el = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}

// 말풍선 줄바꿈: ♡·이모지 같은 기호가 앞 글자와 떨어져 다음 줄로 가지 않게 붙여 둠
const glueSymbols = t => t.replace(/([가-힣A-Za-z0-9])(?=[^\s가-힣A-Za-z0-9.,!?~'"()])/gu, '$1\u2060');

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
    h('div', { class: 'speaker' }, h('span', { class: 'face' }, face), h('span', { class: 'bubble' }, glueSymbols(text))));
  document.body.append(el);
  return el;
}
