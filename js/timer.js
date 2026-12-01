// 준비 타이머 계산 (순수 함수)
const MIN = 60000;

export function hhmmToday(hhmm, now) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export function startTimer({ taskId, minutes, until, now = Date.now() }) {
  const endAt = until ? hhmmToday(until, now) : now + minutes * MIN;
  if (endAt <= now) return { error: 'past' };
  return { taskId, startAt: now, endAt, warned: false, ended: false };
}

export function remainingMs(timer, now = Date.now()) {
  return Math.max(0, timer.endAt - now);
}

export function timerEvents(timer, now = Date.now()) {
  const events = [];
  const next = { ...timer };
  const left = remainingMs(timer, now);
  if (left === 0) {
    if (!timer.ended) { events.push('end'); next.ended = true; next.warned = true; }
  } else if (left <= MIN && !timer.warned) {
    next.warned = true;
    if (timer.endAt - timer.startAt > MIN) events.push('warn');
  }
  return { timer: next, events };
}

export function finishTimer(timer, now = Date.now()) {
  return { inTime: now < timer.endAt };
}

// 끝난 지 30분이 넘은 타이머는 더 보여주지 않음
export function isStaleTimer(timer, now = Date.now()) {
  return !!timer && now - timer.endAt > 30 * MIN;
}
