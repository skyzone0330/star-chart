import { test, assertEqual, assert } from './harness.js';
import { needsResume, SOUND_CHOICES, choiceFor } from '../js/sound.js';

test('needsResume for suspended and interrupted, not running or closed', () => {
  assertEqual(['suspended', 'interrupted', 'running', 'closed'].map(needsResume), [true, true, false, false]);
});
test('star and board choices are only the family-downloaded sound files', () => {
  assertEqual(SOUND_CHOICES.star.map(c => c.id), ['success-1', 'success-2', 'success-3', 'reward-2']);
  assertEqual(SOUND_CHOICES.board.map(c => c.id), ['reward-3', 'reward-1', 'reward-4', 'reward-5']);
  for (const c of [...SOUND_CHOICES.star, ...SOUND_CHOICES.board]) assert(c.file && c.file.endsWith('.mp3'), c.id);
});
test('timer/alarm choices are the two family-chosen alarms, cut at 5s', () => {
  assertEqual(SOUND_CHOICES.bell.map(c => c.id), ['bell-funny', 'bell-funk']);
  for (const c of SOUND_CHOICES.bell) assert(c.file.endsWith('.mp3') && c.maxSec === 5, c.id);
});
test('long board sounds are cut with a fade', () => {
  for (const c of SOUND_CHOICES.board) assert(c.maxSec && c.maxSec <= 6, c.id);
});
test('choiceFor falls back to first choice for unknown id', () => {
  assertEqual(choiceFor('star', 'nope').id, 'success-1');
  assertEqual(choiceFor('board', 'reward-4').id, 'reward-4');
});
