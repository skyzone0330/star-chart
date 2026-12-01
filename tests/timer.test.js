import { test, assert, assertEqual } from './harness.js';
import { startTimer, remainingMs, timerEvents, finishTimer } from '../js/timer.js';

const at = (h, m, s = 0) => new Date(2026, 11, 1, h, m, s).getTime();

test('10분 타이머 endAt = now + 600000', () => {
  const t = startTimer({ taskId: 'x', minutes: 10, now: at(8, 0) });
  assertEqual(t, { taskId: 'x', startAt: at(8, 0), endAt: at(8, 10), warned: false, ended: false });
});
test('until 08:30 at 08:00 → 30분', () => {
  const t = startTimer({ taskId: 'x', until: '08:30', now: at(8, 0) });
  assertEqual(t.endAt - t.startAt, 30 * 60000);
});
test('until past → error past', () => {
  assertEqual(startTimer({ taskId: 'x', until: '07:59', now: at(8, 0) }), { error: 'past' });
  assertEqual(startTimer({ taskId: 'x', until: '08:00', now: at(8, 0) }), { error: 'past' });
});
test('remainingMs never negative', () => {
  const t = startTimer({ taskId: 'x', minutes: 5, now: at(8, 0) });
  assertEqual(remainingMs(t, at(8, 2)), 3 * 60000);
  assertEqual(remainingMs(t, at(9, 0)), 0);
});
test('warn fires once at 60s left', () => {
  let t = startTimer({ taskId: 'x', minutes: 2, now: at(8, 0) });
  let r = timerEvents(t, at(8, 0, 30));
  assertEqual(r.events, []);
  r = timerEvents(r.timer, at(8, 1, 0));
  assertEqual(r.events, ['warn']);
  r = timerEvents(r.timer, at(8, 1, 10));
  assertEqual(r.events, []);
});
test('end fires once', () => {
  let t = startTimer({ taskId: 'x', minutes: 2, now: at(8, 0) });
  let r = timerEvents(t, at(8, 2, 1));
  assertEqual(r.events, ['end'], 'jumping past end skips warn');
  r = timerEvents(r.timer, at(8, 3));
  assertEqual(r.events, []);
});
test('1분 이하 타이머는 warn 생략', () => {
  const t = startTimer({ taskId: 'x', minutes: 1, now: at(8, 0) });
  assertEqual(timerEvents(t, at(8, 0, 1)).events, []);
});
test('finish before end inTime true, after false', () => {
  const t = startTimer({ taskId: 'x', minutes: 5, now: at(8, 0) });
  assertEqual(finishTimer(t, at(8, 4)), { inTime: true });
  assertEqual(finishTimer(t, at(8, 6)), { inTime: false });
});
test('isStaleTimer: ended over 30 min ago is stale', async () => {
  const { isStaleTimer } = await import('../js/timer.js');
  const t = startTimer({ taskId: 'x', minutes: 5, now: at(8, 0) });
  assertEqual(isStaleTimer(t, at(8, 20)), false);
  assertEqual(isStaleTimer(t, at(8, 36)), true);
  assertEqual(isStaleTimer(null, at(8, 36)), false);
});
