import { test, assert, assertEqual } from './harness.js';
import { pickVoice, fillPhrase, pickPhrase } from '../js/voices.js';

const V = [
  { id: 'c1', kind: 'character', preset: 'chick', purpose: 'praise', enabled: true },
  { id: 'c2', kind: 'character', preset: 'bear', purpose: 'praise', enabled: false },
  { id: 'r1', kind: 'recording', purpose: 'praise', enabled: true },
  { id: 'r2', kind: 'recording', purpose: 'alert', enabled: true },
];

test('pickVoice excludes disabled and other purpose', () => {
  const ids = new Set();
  for (let i = 0; i < 50; i++) ids.add(pickVoice(V, 'praise', { hasKoreanTTS: true }, Math.random).id);
  assertEqual([...ids].sort(), ['c1', 'r1']);
});
test('pickVoice hides characters without TTS', () => {
  assertEqual(pickVoice(V, 'praise', { hasKoreanTTS: false }, () => 0).id, 'r1');
});
test('pickVoice returns null when none', () => {
  assertEqual(pickVoice(V, 'alert', { hasKoreanTTS: true }, () => 0, 'r2')?.id, 'r2', 'single candidate even if last');
  assertEqual(pickVoice([], 'praise', { hasKoreanTTS: true }), null);
});
test('pickVoice prefers different from last', () => {
  for (let i = 0; i < 20; i++) assertEqual(pickVoice(V, 'praise', { hasKoreanTTS: true }, Math.random, 'c1').id, 'r1');
});
test('fillPhrase replaces {이름}', () => {
  assertEqual(fillPhrase('잘했어 {이름}야!', '하늘'), '잘했어 하늘야!');
  assertEqual(fillPhrase('멋지다 {이름}!', ''), '멋지다 우리 아기!');
});
test('pickPhrase picks from list', () => {
  assertEqual(pickPhrase(['a', 'b'], () => 0.99), 'b');
});

test('pickVoice keeps characters when speech exists even if no Korean voice listed yet', () => {
  const v = [{ id: 'c1', kind: 'character', preset: 'chick', purpose: 'praise', enabled: true }];
  assertEqual(pickVoice(v, 'praise', { hasKoreanTTS: true }, () => 0).id, 'c1');
});
