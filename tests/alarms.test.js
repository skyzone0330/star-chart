import { test, assert, assertEqual } from './harness.js';
import { dueAlarms, markFired, todayKey } from '../js/alarms.js';

const at = (h, m, s = 0) => new Date(2026, 11, 1, h, m, s).getTime();
const day = new Date(2026, 11, 1).getDay();
const alarm = (o = {}) => ({ id: 'a1', time: '08:20', days: [day], taskId: 't', voiceId: null, text: '준비하자', timerMinutes: 10, enabled: true, ...o });

test('todayKey is local YYYY-MM-DD', () => {
  assertEqual(todayKey(at(0, 5)), '2026-12-01');
});
test('alarm due at 08:20:30 for 08:20', () => {
  assertEqual(dueAlarms([alarm()], {}, at(8, 20, 30)).map(a => a.id), ['a1']);
});
test('alarm not due before time', () => {
  assertEqual(dueAlarms([alarm()], {}, at(8, 19, 59)), []);
});
test('alarm not due at 08:23 (stale, over 2 min)', () => {
  assertEqual(dueAlarms([alarm()], {}, at(8, 22, 0)), []);
});
test('alarm not due on wrong weekday', () => {
  assertEqual(dueAlarms([alarm({ days: [(day + 1) % 7] })], {}, at(8, 20, 30)), []);
});
test('alarm not due twice same day', () => {
  const fired = markFired({}, 'a1', at(8, 20, 5));
  assertEqual(fired, { a1: '2026-12-01' });
  assertEqual(dueAlarms([alarm()], fired, at(8, 21)), []);
});
test('disabled alarm never due', () => {
  assertEqual(dueAlarms([alarm({ enabled: false })], {}, at(8, 20, 30)), []);
});
