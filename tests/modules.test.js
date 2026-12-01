import { test, assert } from './harness.js';

// 화면 모듈에 문법 오류가 있으면 앱이 통째로 안 열리므로, 불러오기만이라도 확인
test('UI modules load without syntax errors', async () => {
  for (const m of ['../js/ui-kid.js', '../js/ui-timer.js', '../js/ui-parent.js', '../js/star-svg.js', '../js/celebrate.js']) {
    const mod = await import(m);
    assert(Object.keys(mod).length > 0, `${m} has exports`);
  }
});
