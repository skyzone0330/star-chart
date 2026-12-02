import { test, assert, assertEqual } from './harness.js';
import { createDefaultState } from '../js/state.js';
import { exportBackup, parseBackup, needsBackup } from '../js/backup.js';

test('backup round-trip keeps state and blob bytes', async () => {
  const s = createDefaultState(); s.childName = '바다';
  const blob = new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'audio/webm' });
  const text = await exportBackup(s, { rec1: blob });
  const back = await parseBackup(text);
  assertEqual(back.state, s);
  assertEqual(back.blobs.rec1.type, 'audio/webm');
  assertEqual([...new Uint8Array(await back.blobs.rec1.arrayBuffer())], [1, 2, 3, 250]);
});
test('parseBackup rejects random JSON', async () => {
  let err = null;
  try { await parseBackup('{"hello":1}'); } catch (e) { err = e; }
  assertEqual(err && err.message, '백업 파일이 올바르지 않아요');
});
test('parseBackup rejects non-JSON', async () => {
  let err = null;
  try { await parseBackup('not json'); } catch (e) { err = e; }
  assertEqual(err && err.message, '백업 파일이 올바르지 않아요');
});
test('parseBackup rejects state without tasks or goal', async () => {
  for (const state of [[], {}, { tasks: [] }]) {
    let err = null;
    try { await parseBackup(JSON.stringify({ app: 'star-chart', version: 1, state, blobs: {} })); } catch (e) { err = e; }
    assertEqual(err && err.message, '백업 파일이 올바르지 않아요', JSON.stringify(state));
  }
});
test('parseBackup clears running timer and fired alarms', async () => {
  const s = createDefaultState(); s.activeTimer = { taskId: 'x', startAt: 1, endAt: 2, warned: false, ended: false }; s.alarmFired = { a: '2026-12-01' };
  const back = await parseBackup(await exportBackup(s, {}));
  assertEqual(back.state.activeTimer, null);
  assertEqual(back.state.alarmFired, {});
});

const DAY = 86400000;
test('needsBackup: nothing to lose yet -> false', () => {
  assertEqual(needsBackup(createDefaultState(), 100 * DAY), false);
});
test('needsBackup: 14 days since first record without backup -> true', () => {
  const s = createDefaultState(); s.log = [{ taskId: 't-teeth', at: DAY }];
  assertEqual(needsBackup(s, 14 * DAY), false);
  assertEqual(needsBackup(s, 15 * DAY), true);
});
test('needsBackup: counts from last backup', () => {
  const s = createDefaultState(); s.log = [{ taskId: 't-teeth', at: DAY }]; s.lastBackupAt = 20 * DAY;
  assertEqual(needsBackup(s, 30 * DAY), false);
  assertEqual(needsBackup(s, 34 * DAY + 1), true);
});
