import { test, assert, assertEqual } from './harness.js';
import { pickVoice, fillPhrase, pickPhrase, nameWord } from '../js/voices.js';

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
  assertEqual(fillPhrase('멋지다 {이름}!', ''), '멋지다 우리 아기!');
  assertEqual(fillPhrase('잘했어 {이름}야!', ''), '잘했어 우리 아기야!');
});
test('fillPhrase picks 야/아 by last letter', () => {
  assertEqual(fillPhrase('잘했어 {이름}야!', '하늘'), '잘했어 하늘아!');
  assertEqual(fillPhrase('잘했어 {이름}아!', '지우'), '잘했어 지우야!');
  assertEqual(fillPhrase('잘했어 {이름}야!', '젬젬♡'), '잘했어 젬젬아♡!', 'symbol goes after 아');
  assertEqual(fillPhrase('{이름}야 최고', '도윤 💙'), '도윤아 💙 최고');
});
test('fillPhrase: 받침 있는 이름은 부를 때 빼고 "이"를 붙임 (젬젬이가)', () => {
  assertEqual(fillPhrase('{이름}가 해냈어', '하늘'), '하늘이가 해냈어');
  assertEqual(fillPhrase('{이름}이 해냈어', '하늘'), '하늘이가 해냈어');
  assertEqual(fillPhrase('{이름}이 해냈어', '지우'), '지우가 해냈어');
  assertEqual(fillPhrase('{이름}는 최고', '하늘'), '하늘이는 최고');
  assertEqual(fillPhrase('{이름}은 최고', '지우'), '지우는 최고');
  assertEqual(fillPhrase('{이름}를 사랑해', '하늘'), '하늘이를 사랑해');
  assertEqual(fillPhrase('{이름}와 함께', '하늘'), '하늘이와 함께');
  assertEqual(fillPhrase('{이름}랑 놀자', '하늘'), '하늘이랑 놀자');
  assertEqual(fillPhrase('{이름}이랑 놀자', '지우'), '지우랑 놀자');
  assertEqual(fillPhrase('{이름}도 반짝반짝', '젬젬♡'), '젬젬이도♡ 반짝반짝');
  assertEqual(fillPhrase('{이름}이도 반짝', '젬젬'), '젬젬이도 반짝', 'already wrote 이');
  assertEqual(fillPhrase('역시 우리 {이름}!', '젬젬♡'), '역시 우리 젬젬이♡!');
  assertEqual(fillPhrase('{이름} 덕분에', '지우'), '지우 덕분에');
  assertEqual(fillPhrase('{이름}는 정말 자랑스러워!', '젬젬♡'), '젬젬이는♡ 정말 자랑스러워!');
  assertEqual(fillPhrase('{이름}가 최고야!', '젬젬♡'), '젬젬이가♡ 최고야!');
});
test('fillPhrase leaves non-Korean names alone', () => {
  assertEqual(fillPhrase('잘했어 {이름}야!', 'Leo'), '잘했어 Leo야!');
  assertEqual(fillPhrase('멋지다 {이름}!', 'Leo'), '멋지다 Leo!');
});
test('pickPhrase picks from list', () => {
  assertEqual(pickPhrase(['a', 'b'], () => 0.99), 'b');
});

test('pickVoice keeps characters when speech exists even if no Korean voice listed yet', () => {
  const v = [{ id: 'c1', kind: 'character', preset: 'chick', purpose: 'praise', enabled: true }];
  assertEqual(pickVoice(v, 'praise', { hasKoreanTTS: true }, () => 0).id, 'c1');
});

test('nameWord adds 이 after 받침 (title)', () => {
  assertEqual(nameWord('젬젬♡'), '젬젬이♡');
  assertEqual(nameWord('지우'), '지우');
  assertEqual(nameWord('Leo'), 'Leo');
});
