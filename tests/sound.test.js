import { test, assertEqual } from './harness.js';
import { needsResume } from '../js/sound.js';

test('needsResume for suspended and interrupted, not running or closed', () => {
  assertEqual(['suspended', 'interrupted', 'running', 'closed'].map(needsResume), [true, true, false, false]);
});
