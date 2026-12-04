import { test, assert, assertEqual } from './harness.js';
import { createDefaultState, loadState, saveState, STORAGE_KEY } from '../js/state.js';

function fakeStorage(init = {}) {
  const m = { ...init };
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m };
}

test('default state has 7 tasks, goal 10, 6 phrases, no built-in voices', () => {
  const s = createDefaultState();
  assertEqual(s.tasks.length, 7);
  assertEqual(s.goal, 10);
  assertEqual(s.phrases.length, 6);
  assertEqual(s.voices, []);
  assertEqual(s.settings, { sound: true, bonus: true, starEffect: 'fly', giftSecret: false, repeatGuard: true });
  assert(s.tasks.some(t => t.name === '방에서 혼자 자기'), '혼자 자기 포함');
});
test('loadState on empty storage returns default', () => {
  assertEqual(loadState(fakeStorage()), createDefaultState());
});
test('loadState merges partial saved data', () => {
  const st = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ childName: '하늘', settings: { bonus: false }, tasks: 'bad' }) });
  const s = loadState(st);
  assertEqual(s.childName, '하늘');
  assertEqual(s.settings, { sound: true, bonus: false, starEffect: 'fly', giftSecret: false, repeatGuard: true });
  assertEqual(s.tasks.length, 7, 'non-array tasks ignored');
});
test('loadState on invalid JSON returns default', () => {
  assertEqual(loadState(fakeStorage({ [STORAGE_KEY]: '{oops' })), createDefaultState());
});
test('saveState then loadState round-trips', () => {
  const st = fakeStorage();
  const s = createDefaultState(); s.childName = '바다'; s.goal = 7;
  saveState(s, st);
  assertEqual(loadState(st), s);
});

test('loadState drops malformed items and clamps goal', () => {
  const st = fakeStorage({ [STORAGE_KEY]: JSON.stringify({
    goal: 1e9,
    tasks: [null, { id: 'x', emoji: '🐶', name: '강아지 밥' }, { id: 'y' }],
    alarms: [{ id: 'a', time: '08:20', days: [1], taskId: 'x', enabled: true }, { id: 'b', time: '8시', enabled: true }, { id: 'c', time: '09:00', enabled: true }],
    phrases: [1, '좋아!'],
    voices: [null, { id: 'v', kind: 'recording', face: '👩', name: '엄마', purpose: 'praise', enabled: true }],
    log: [null, { taskId: 'x', at: 1 }],
    stars: ['bad', { id: 's', taskId: 'x', at: 1, bonus: false }],
  }) });
  const s = loadState(st);
  assertEqual(s.goal, 30);
  assertEqual(s.tasks.map(t => t.id), ['x']);
  assertEqual(s.alarms.map(a => a.id), ['a']);
  assertEqual(s.phrases, ['좋아!']);
  assertEqual(s.voices.map(v => v.id), ['v']);
  assertEqual(s.log.length, 1);
  assertEqual(s.stars.length, 1);
});
test('loadState falls back to defaults when every task is malformed, goal low clamps to 5', () => {
  const s = loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ tasks: [null], phrases: [], goal: -3 }) }));
  assertEqual(s.tasks.length, 7);
  assertEqual(s.phrases.length, 6);
  assertEqual(s.goal, 5);
});

test('loadState drops old character voices but keeps family recordings', () => {
  const st = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ voices: [
    { id: 'v-bear', kind: 'character', preset: 'bear', face: '🐻', name: '곰돌이', purpose: 'praise', enabled: true },
    { id: 'rec-1', kind: 'recording', face: '👩', name: '엄마', purpose: 'praise', enabled: true },
  ] }) });
  assertEqual(loadState(st).voices.map(v => v.id), ['rec-1']);
});
test('loadState drops old sound choice settings', () => {
  const st = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ settings: { starSound: 'star-confirm', bonus: false } }) });
  assertEqual(loadState(st).settings, { sound: true, bonus: false, starEffect: 'fly', giftSecret: false, repeatGuard: true });
});

test('default tasks have daily limits for teeth, meal, sleep', () => {
  const s = createDefaultState();
  const lim = Object.fromEntries(s.tasks.map(t => [t.id, t.dailyLimit]));
  assertEqual([lim['t-teeth'], lim['t-meal'], lim['t-sleep'], lim['t-toys']], [3, 3, 1, null]);
  assertEqual(s.rewardQueue, []);
});
test('loadState keeps valid reward queue items only', () => {
  const st = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ rewardQueue: [null, { id: 'q1', text: '레고', photoId: null }, { id: 'q2' }, { id: 'q3', text: '책', photoId: 'photo-1' }] }) });
  assertEqual(loadState(st).rewardQueue.map(q => q.id), ['q1', 'q3']);
});

test('starEffect accepts only fly or instant', () => {
  const ok = loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ settings: { starEffect: 'instant' } }) }));
  assertEqual(ok.settings.starEffect, 'instant');
  const bad = loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ settings: { starEffect: 'zoom' } }) }));
  assertEqual(bad.settings.starEffect, 'fly');
});

test('lastBackupAt defaults to null and loads only numbers', () => {
  assertEqual(createDefaultState().lastBackupAt, null);
  assertEqual(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ lastBackupAt: 123 }) })).lastBackupAt, 123);
  assertEqual(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ lastBackupAt: 'x' }) })).lastBackupAt, null);
});

test('giftOpened defaults to false and loads only booleans', () => {
  assertEqual(createDefaultState().giftOpened, false);
  assertEqual(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ giftOpened: true }) })).giftOpened, true);
  assertEqual(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ giftOpened: 'yes' }) })).giftOpened, false);
  assertEqual(loadState(fakeStorage({ [STORAGE_KEY]: JSON.stringify({ settings: { giftSecret: true } }) })).settings.giftSecret, true);
});
