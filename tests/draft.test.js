import { test, assert, assertEqual } from './harness.js';
import { createDefaultState } from '../js/state.js';
import { makeDraft, isDirty, applyDraft, blobsToDelete, blobsToDiscard } from '../js/draft.js';

test('draft copies editable fields only and starts clean', () => {
  const s = createDefaultState(); s.stars = [{ id: 'a', taskId: 't', at: 1, bonus: false }];
  const d = makeDraft(s);
  assertEqual(Object.keys(d).sort(), ['alarms', 'childName', 'goal', 'phrases', 'rewardPhotoId', 'rewardQueue', 'rewardText', 'settings', 'tasks']);
  assertEqual(isDirty(s, d), false);
  d.tasks[0].name = '바뀜';
  assertEqual(s.tasks[0].name, '양치', 'deep copy: real state untouched');
  assertEqual(isDirty(s, d), true);
});
test('applyDraft keeps non-draft fields like stars and voices', () => {
  const s = createDefaultState(); s.stars = [{ id: 'a', taskId: 't', at: 1, bonus: false }];
  const d = { ...makeDraft(s), childName: '하늘', goal: 12 };
  const n = applyDraft(s, d);
  assertEqual([n.childName, n.goal, n.stars.length], ['하늘', 12, 1]);
  assertEqual(s.childName, '', 'input not mutated');
});
test('blobsToDelete: old photos no longer used plus unused new ones', () => {
  const old = { ...createDefaultState(), rewardPhotoId: 'p-old', rewardQueue: [{ id: 'q1', text: '책', photoId: 'p-q1' }] };
  const next = { ...old, rewardPhotoId: 'p-new2', rewardQueue: [] };
  assertEqual(blobsToDelete(old, next, new Set(['p-new1', 'p-new2'])).sort(), ['p-new1', 'p-old', 'p-q1']);
});
test('blobsToDiscard: new photos not used by saved state', () => {
  const s = { ...createDefaultState(), rewardPhotoId: 'p-old' };
  assertEqual(blobsToDiscard(s, new Set(['p-new', 'p-old'])), ['p-new']);
});
