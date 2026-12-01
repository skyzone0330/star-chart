import { test, assert, assertEqual } from './harness.js';
import { createDefaultState } from '../js/state.js';
import { addStar, undoLastStar, isBoardFull, completeBoard, remaining } from '../js/board.js';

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
