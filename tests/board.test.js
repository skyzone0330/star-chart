import { test, assert, assertEqual } from './harness.js';
import { createDefaultState } from '../js/state.js';
import { addStar, undoLastStar, isBoardFull, completeBoard, remaining, countToday, canEarn, weeklyCounts, rewardProgress, setStarCount, justEarned } from '../js/board.js';

const base = () => createDefaultState();

test('addStar adds 1 star', () => {
  const s = addStar(base(), { taskId: 't-teeth', at: 1000 });
  assertEqual(s.stars.length, 1);
  assertEqual(s.stars[0].taskId, 't-teeth');
  assertEqual(s.stars[0].bonus, false);
});
test('addStar does not mutate input', () => {
  const s0 = base();
  addStar(s0, { taskId: 't-teeth' });
  assertEqual(s0.stars.length, 0);
});
test('bonus adds 2 stars, second is bonus', () => {
  const s = addStar(base(), { taskId: 't-dress', bonus: true, inTime: true, at: 5 });
  assertEqual(s.stars.map(x => x.bonus), [false, true]);
});
test('log entry recorded and capped at 200', () => {
  let s = base();
  for (let i = 0; i < 205; i++) s = addStar(s, { taskId: 't-self', at: i });
  assertEqual(s.log.length, 200);
  assertEqual(s.log[s.log.length - 1].at, 204);
  const b = addStar(base(), { taskId: 't-dress', bonus: true, inTime: true, at: 9 });
  assertEqual(b.log, [{ taskId: 't-dress', at: 9, bonus: true, inTime: true }]);
});
test('undo removes last star only', () => {
  let s = addStar(base(), { taskId: 'a', at: 1 });
  s = addStar(s, { taskId: 'b', at: 2 });
  s = undoLastStar(s);
  assertEqual(s.stars.map(x => x.taskId), ['a']);
});
test('undo on empty is no-op', () => {
  assertEqual(undoLastStar(base()).stars, []);
});
test('isBoardFull at goal', () => {
  let s = base(); s.goal = 2;
  s = addStar(s, { taskId: 'a' });
  assert(!isBoardFull(s));
  s = addStar(s, { taskId: 'a' });
  assert(isBoardFull(s));
});
test('completeBoard with 12 stars goal 10 carries 2', () => {
  let s = base(); s.rewardText = '장난감';
  for (let i = 0; i < 12; i++) s = addStar(s, { taskId: 'a', at: i });
  s = completeBoard(s, 999);
  assertEqual(s.stars.length, 2);
  assertEqual(s.stars.map(x => x.at), [10, 11]);
  assertEqual(s.boards, [{ completedAt: 999, goal: 10, rewardText: '장난감' }]);
});
test('remaining never negative', () => {
  let s = base(); s.goal = 1;
  s = addStar(s, { taskId: 'a', bonus: true });
  assertEqual(remaining(s), 0);
  assertEqual(remaining(base()), 10);
});

test('boardColumns balances rows (phone max 6 per row)', async () => {
  const { boardColumns } = await import('../js/board.js');
  const cols = g => boardColumns(g, 6);
  assertEqual([5, 6, 8, 10, 12, 14, 16, 18, 20, 30].map(cols), [5, 6, 4, 5, 6, 5, 4, 6, 5, 6]);
  assertEqual(boardColumns(10, 10), 10);
  assertEqual(boardColumns(20, 10), 10);
});

const AT = (d, h = 9) => new Date(2026, 11, d, h, 0, 0).getTime();

test('undo removes the matching log entry', () => {
  let s = addStar(base(), { taskId: 'a', at: 1 });
  s = addStar(s, { taskId: 'b', at: 2 });
  s = undoLastStar(s);
  assertEqual(s.log.map(l => l.taskId), ['a']);
});
test('undo of a bonus star keeps the log entry but clears bonus', () => {
  let s = addStar(base(), { taskId: 'a', bonus: true, inTime: true, at: 5 });
  s = undoLastStar(s);
  assertEqual(s.stars.length, 1);
  assertEqual(s.log, [{ taskId: 'a', at: 5, bonus: false, inTime: true }]);
});
test('countToday counts only today for that task', () => {
  const log = [{ taskId: 't', at: AT(1, 8) }, { taskId: 't', at: AT(2, 8) }, { taskId: 't', at: AT(2, 12) }, { taskId: 'x', at: AT(2, 9) }];
  assertEqual(countToday(log, 't', AT(2, 20)), 2);
});
test('canEarn respects dailyLimit and no-limit tasks', () => {
  let s = base();
  s.tasks = [{ id: 't', emoji: 'a', name: 'n', dailyLimit: 2 }, { id: 'u', emoji: 'b', name: 'm', dailyLimit: null }];
  s.log = [{ taskId: 't', at: AT(2, 8) }, { taskId: 't', at: AT(2, 9) }, { taskId: 'u', at: AT(2, 9) }];
  assertEqual(canEarn(s, 't', AT(2, 10)), false);
  assertEqual(canEarn(s, 't', AT(3, 10)), true, 'next day');
  assertEqual(canEarn(s, 'u', AT(2, 10)), true);
});
test('weeklyCounts returns last 7 days ending today', () => {
  const log = [{ taskId: 't', at: AT(2, 8) }, { taskId: 't', at: AT(2, 9) }, { taskId: 't', at: AT(1, 9) }, { taskId: 't', at: AT(1, 9) - 8 * 86400000 }];
  const w = weeklyCounts(log, AT(2, 20));
  assertEqual(w.length, 7);
  assertEqual(w[6].key, '2026-12-02');
  assertEqual(w.map(d => d.count), [0, 0, 0, 0, 0, 1, 2]);
  assertEqual(w[6].label, ['일', '월', '화', '수', '목', '금', '토'][new Date(2026, 11, 2).getDay()]);
});
test('completeBoard moves to the next queued reward', () => {
  let s = base(); s.goal = 1; s.rewardText = '공룡'; s.rewardPhotoId = 'p0';
  s.rewardQueue = [{ id: 'q1', text: '레고', photoId: 'p1' }, { id: 'q2', text: '책', photoId: null }];
  s = addStar(s, { taskId: 'a' });
  s = completeBoard(s, 9);
  assertEqual([s.rewardText, s.rewardPhotoId, s.rewardQueue.map(q => q.id)], ['레고', 'p1', ['q2']]);
  assertEqual(s.boards[0].rewardText, '공룡');
});
test('completeBoard keeps the same reward when queue is empty', () => {
  let s = base(); s.goal = 1; s.rewardText = '공룡';
  s = completeBoard(addStar(s, { taskId: 'a' }), 9);
  assertEqual(s.rewardText, '공룡');
});

test('rewardProgress gives collected, left and percent (excluding incoming stars)', () => {
  let s = base(); s.goal = 10;
  for (let i = 0; i < 7; i++) s = addStar(s, { taskId: 'a', at: i });
  assertEqual(rewardProgress(s), { collected: 7, left: 3, pct: 70 });
  assertEqual(rewardProgress(s, 1), { collected: 6, left: 4, pct: 60 });
  s.goal = 5;
  assertEqual(rewardProgress(s), { collected: 5, left: 0, pct: 100 });
});

test('setStarCount lowers by undoing stars and their log entries', () => {
  let s = base();
  for (let i = 0; i < 5; i++) s = addStar(s, { taskId: 'a', at: i });
  s = setStarCount(s, 2);
  assertEqual(s.stars.length, 2);
  assertEqual(s.log.length, 2);
  assertEqual(setStarCount(s, 0).stars, []);
});
test('setStarCount raises with parent stars without log entries, capped at goal', () => {
  let s = base(); s.goal = 5;
  s = setStarCount(s, 3);
  assertEqual(s.stars.map(x => x.taskId), ['parent', 'parent', 'parent']);
  assertEqual(s.log, []);
  assertEqual(setStarCount(s, 99).stars.length, 5);
  assertEqual(setStarCount(s, -4).stars.length, 0);
});

test('justEarned blocks any task within 10 seconds of the last record', () => {
  const log = [{ taskId: 't-meal', at: 50000 }, { taskId: 't-teeth', at: 100000 }];
  assertEqual(justEarned(log, 105000), true);
  assertEqual(justEarned(log, 109999), true);
  assertEqual(justEarned(log, 110001), false);
  assertEqual(justEarned([], 1), false);
});
test('completeBoard closes the secret gift box again', () => {
  let s = { ...base(), giftOpened: true };
  for (let i = 0; i < 10; i++) s = addStar(s, { taskId: 't-self', at: i });
  assertEqual(completeBoard(s, 99).giftOpened, false);
});
