// 매일 알람 판정 (순수 함수)
import { hhmmToday } from './timer.js';

const WINDOW = 2 * 60000;

export function todayKey(now = Date.now()) {
  const d = new Date(now);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dueAlarms(alarms, fired, now = Date.now()) {
  const day = new Date(now).getDay();
  const key = todayKey(now);
  return alarms.filter(a => {
    if (!a.enabled || !a.days.includes(day) || fired[a.id] === key) return false;
    const t = hhmmToday(a.time, now);
    return now >= t && now < t + WINDOW;
  });
}

export function markFired(fired, id, now = Date.now()) {
  return { ...fired, [id]: todayKey(now) };
}
