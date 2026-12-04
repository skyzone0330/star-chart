// 준비 타이머, 알람 알림 화면, 준비 모드(시계)
import { h, delay } from './dom.js';
import { startTimer, remainingMs, timerEvents, finishTimer } from './timer.js';
import { dueAlarms, markFired } from './alarms.js';
import { canEarn } from './board.js';
import { pickVoice, speak } from './voices.js';
import * as sound from './sound.js';
import { TILE_COLORS, showToast } from './ui-kid.js';

const MINUTE_CHOICES = [5, 10, 15, 20];
const RING_R = 88;
const RING_LEN = 2 * Math.PI * RING_R;

// ---- 화면 꺼짐 방지 ----
let lock = null;
let pending = null;
async function acquireWakeLock() {
  if (lock || pending || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return pending;
  pending = navigator.wakeLock.request('screen').then(l => {
    lock = l;
    l.addEventListener('release', () => { if (lock === l) lock = null; });
  }).catch(() => { lock = null; }).finally(() => { pending = null; });
  return pending;
}
function releaseWakeLock() { if (lock) { lock.release(); lock = null; } }
export const wakeLockSupported = () => 'wakeLock' in navigator;
export const wakeLockActive = () => !!lock;

function fmt(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function leftWords(ms) {
  if (ms <= 0) return '시간 다 됐어요!';
  const m = Math.ceil(ms / 60000);
  return m <= 1 ? '1분 남았어!' : `${m}분 남았어!`;
}

export function installTimer(app) {
  const { root, getState, setState, go, actions, registerScreen } = app;
  // 1초 확인에서 생긴 변경: 부모 메뉴처럼 입력하는 화면에서는 다시 그리지 않고 저장만 함
  const tickSave = next => (['kid', 'timer'].includes(app.env.screen) ? setState(next) : app.saveQuiet(next));
  let busyAlarm = false;

  // 1분 전·끝 알림은 알림음으로 (화면에는 글씨로 보임)
  function sayAlert() {
    if (getState().settings.sound) sound.play('bell');
  }

  // ---- 타이머 설정 화면 ----
  registerScreen('timerSetup', () => {
    const s = getState();
    let chosen = s.tasks[0]?.id;
    const msg = h('p', { class: 'form-msg', role: 'alert' });
    const timeInput = h('input', { type: 'time', class: 'time-input', 'aria-label': '끝나는 시각' });

    function begin(opts) {
      const t = startTimer({ taskId: chosen, now: Date.now(), ...opts });
      if (t.error === 'past') { msg.textContent = '이미 지난 시각이에요. 다른 시각을 골라 주세요.'; return; }
      sound.unlock();
      setState({ ...getState(), activeTimer: t });
      go('timer');
    }

    const taskBtns = s.tasks.map((t, i) => h('button', {
      class: 'pick' + (t.id === chosen ? ' on' : ''), style: `background:${TILE_COLORS[i % TILE_COLORS.length]}`,
      'aria-label': t.name,
      onclick: e => {
        chosen = t.id;
        root.querySelectorAll('.pick').forEach(b => b.classList.remove('on'));
        e.currentTarget.classList.add('on');
      },
    }, h('span', { class: 'pick-emoji' }, t.emoji), h('span', { class: 'pick-name' }, t.name)));

    root.replaceChildren(h('main', { class: 'timer-setup' },
      h('header', { class: 'top' },
        h('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: actions.goHome }, '⬅️'),
        h('h1', {}, '⏱️ 준비 타이머')),
      h('h2', { class: 'step' }, '1. 무엇을 할까요?'),
      h('div', { class: 'pick-grid' }, taskBtns),
      h('h2', { class: 'step' }, '2. 얼마 동안?'),
      h('div', { class: 'minute-row' }, MINUTE_CHOICES.map(m =>
        h('button', { class: 'minute', onclick: () => begin({ minutes: m }) }, `${m}분`))),
      h('div', { class: 'until-row' },
        h('span', {}, '또는'), timeInput, h('span', {}, '까지'),
        h('button', { class: 'btn primary', onclick: () => {
          if (!timeInput.value) { msg.textContent = '시각을 먼저 골라 주세요.'; return; }
          begin({ until: timeInput.value });
        } }, '시작')),
      msg,
      h('button', { class: 'btn ghost wide', onclick: () => go('ready') }, '🌅 준비 모드 (화면 켜 두기)')));
  });

  // 타이머 화면에서 뒤로가기: 그만할지 물어봄
  app.registerLeaveGuard('timer', async () => {
    if (!getState().activeTimer) return true;
    if (!confirm('타이머를 그만할까요?')) return false;
    app.saveQuiet({ ...getState(), activeTimer: null }); // 화면은 이어서 별판으로 바뀜
    return true;
  });

  // ---- 타이머 진행 화면 ----
  registerScreen('timer', () => {
    const s = getState();
    const t = s.activeTimer;
    if (!t) { go('kid'); return; }
    const task = s.tasks.find(x => x.id === t.taskId) || { emoji: '⭐', name: '할 일' };
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('viewBox', '0 0 200 200');
    ring.setAttribute('class', 'ring');
    ring.innerHTML = `<circle cx="100" cy="100" r="${RING_R}" class="ring-bg"/><circle cx="100" cy="100" r="${RING_R}" class="ring-fg" stroke-dasharray="${RING_LEN}" transform="rotate(-90 100 100)"/>`;

    root.replaceChildren(h('main', { class: 'timer-run' },
      h('header', { class: 'top' },
        h('button', { class: 'icon-btn', 'aria-label': '타이머 그만하기', onclick: () => {
          if (confirm('타이머를 그만할까요?')) { setState({ ...getState(), activeTimer: null }); go('kid'); }
        } }, '✖️'),
        h('h1', {}, `${task.emoji} ${task.name}`)),
      h('div', { class: 'ring-wrap' }, ring,
        h('div', { class: 'ring-center' }, h('div', { class: 'ring-emoji' }, task.emoji), h('div', { class: 'ring-time', id: 'ring-time' }))),
      h('p', { class: 'left-words', id: 'left-words' }),
      h('button', { class: 'done-btn', onclick: done }, '다 했어요! ⭐')));
    updateTimerView();
    acquireWakeLock();
  });

  async function done() {
    const s = getState();
    const t = s.activeTimer;
    if (!t) return;
    const { inTime } = finishTimer(t, Date.now());
    const bonus = inTime && s.settings.bonus;
    setState({ ...s, activeTimer: null });
    go('kid');
    if (!canEarn(getState(), t.taskId, Date.now())) {
      showToast('오늘은 이미 다 했어요! 내일 또 해요 🌙', 2400);
      return;
    }
    // 타이머로 받은 별은 화면 가운데 아래에서 날아감
    const fromRect = { left: window.innerWidth / 2 - 30, top: window.innerHeight - 140, width: 60, height: 60 };
    await actions.pressTask(t.taskId, { bonus, inTime, fromRect, guard: false, extra: inTime ? '시간 안에 해냈구나!' : '' });
  }

  function updateTimerView() {
    const t = getState().activeTimer;
    const timeEl = root.querySelector('#ring-time');
    if (!t || !timeEl) return;
    const left = remainingMs(t, Date.now());
    const frac = left / (t.endAt - t.startAt);
    timeEl.textContent = fmt(left);
    root.querySelector('#left-words').textContent = leftWords(left);
    const fg = root.querySelector('.ring-fg');
    fg.style.strokeDashoffset = String(RING_LEN * (1 - frac));
    fg.classList.toggle('late', left <= 60000);
  }

  // ---- 준비 모드 (큰 시계) ----
  registerScreen('ready', () => {
    const s = getState();
    const upcoming = s.alarms.filter(a => a.enabled).sort((a, b) => a.time.localeCompare(b.time));
    root.replaceChildren(h('main', { class: 'ready' },
      h('header', { class: 'top' },
        h('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: actions.goHome }, '⬅️'),
        h('h1', {}, '🌅 준비 모드')),
      h('div', { class: 'clock', id: 'clock' }),
      upcoming.length
        ? h('ul', { class: 'alarm-list' }, upcoming.map(a => {
          const task = s.tasks.find(x => x.id === a.taskId);
          return h('li', {}, `${a.time}  ${task ? task.emoji : '⏰'} ${a.text || (task ? task.name : '')}`);
        }))
        : h('p', { class: 'hint' }, '알람이 없어요. ⚙️ 부모 메뉴에서 알람을 만들 수 있어요.'),
      h('p', { class: 'hint', id: 'wake-msg' }),
      h('button', { class: 'btn primary wide', onclick: actions.goHome }, '별판으로 가기')));
    updateClock();
    const showWake = () => {
      const m = root.querySelector('#wake-msg');
      if (!m) return;
      if (wakeLockActive()) m.textContent = '화면이 꺼지지 않게 켜 두었어요.';
      else if (wakeLockSupported()) m.textContent = '화면 켜 두기가 아직 안 됐어요. 화면을 한 번 눌러 주세요. 계속 안 되면 폰 설정에서 화면 꺼짐 시간을 길게 해 주세요.';
      else m.textContent = '이 기기는 화면 켜 두기를 지원하지 않아요. 폰 설정에서 화면 꺼짐 시간을 길게 해 주세요.';
    };
    root.querySelector('.ready').addEventListener('click', () => acquireWakeLock().then(showWake));
    acquireWakeLock().then(showWake);
  });

  function updateClock() {
    const el = root.querySelector('#clock');
    if (!el) return;
    const d = new Date();
    el.textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  // ---- 알람 알림 화면 ----
  async function showAlarm(alarm) {
    busyAlarm = true;
    const s = getState();
    const task = s.tasks.find(x => x.id === alarm.taskId) || { emoji: '⏰', name: '' };
    const text = alarm.text || `${task.name} 할 시간이야!`;
    let closed;
    const closedP = new Promise(r => { closed = r; });
    const el = h('div', { class: 'overlay alarm', role: 'alertdialog', 'aria-label': text },
      h('div', { class: 'alarm-emoji' }, task.emoji),
      h('div', { class: 'alarm-text' }, text),
      h('button', { class: 'done-btn', onclick: () => closed() }, '알겠어요!'));
    document.body.append(el);
    if (s.settings.sound) {
      sound.play('bell');
      // 알림용 가족 녹음이 있으면 알림음 뒤에 틀어 줌
      const voice = s.voices.find(v => v.id === alarm.voiceId && v.enabled)
        || pickVoice(s.voices, 'alert', { hasKoreanTTS: false });
      if (voice) delay(900).then(() => speak(voice));
    }
    await closedP;
    el.remove();
    busyAlarm = false;
    if (alarm.timerMinutes > 0) {
      const t = startTimer({ taskId: alarm.taskId, minutes: alarm.timerMinutes, now: Date.now() });
      setState({ ...getState(), activeTimer: t });
      go('timer');
    }
  }

  // ---- 1초마다 확인 ----
  function tick() {
    const now = Date.now();
    let s = getState();
    if (s.activeTimer) {
      const { timer, events } = timerEvents(s.activeTimer, now);
      if (events.length) {
        tickSave({ ...s, activeTimer: timer });
        if (events.includes('end')) sayAlert();
        else if (events.includes('warn')) sayAlert();
      }
      if (app.env.screen === 'timer') updateTimerView();
    }
    if (app.env.screen === 'ready') updateClock();
    s = getState();
    if (!busyAlarm) {
      const due = dueAlarms(s.alarms, s.alarmFired, now);
      if (due.length) {
        tickSave({ ...s, alarmFired: markFired(s.alarmFired, due[0].id, now) });
        showAlarm(due[0]);
      }
    }
    const wantLock = ['timer', 'ready'].includes(app.env.screen);
    if (wantLock && !lock) acquireWakeLock();
    if (!wantLock && lock) releaseWakeLock();
  }
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });

  // 앱을 다시 열었을 때 돌던 타이머가 있으면 이어서 보여줌
  if (getState().activeTimer) go('timer');
}
