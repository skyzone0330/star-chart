import { test, assertEqual } from './harness.js';
import { needsResume, SOUNDS } from '../js/sound.js';

test('needsResume for suspended and interrupted, not running or closed', () => {
  assertEqual(['suspended', 'interrupted', 'running', 'closed'].map(needsResume), [true, true, false, false]);
});
test('sounds are fixed to the family-chosen three', () => {
  assertEqual(SOUNDS, {
    star: { file: 'success-1.mp3' },
    board: { file: 'reward-3.mp3', maxSec: 6 },
    bell: { file: 'bell-funny.mp3', maxSec: 5 },
  });
});
