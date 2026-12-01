import { test, assert, assertEqual } from './harness.js';
import { celebrate } from '../js/celebrate.js';

test('celebrate removes overlay even when speech rejects', async () => {
  let removed = false;
  await celebrate({ show: () => ({ remove: () => { removed = true; } }), say: () => Promise.reject(new Error('idb lost')), minMs: 10 });
  assert(removed, 'overlay removed');
});
test('celebrate removes overlay when speech throws synchronously', async () => {
  let removed = false;
  await celebrate({ show: () => ({ remove: () => { removed = true; } }), say: () => { throw new Error('x'); }, minMs: 10 });
  assert(removed, 'overlay removed');
});
