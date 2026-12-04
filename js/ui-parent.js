// 부모 잠금(곱셈 문제)과 부모 메뉴
import { h, showPhoto } from './dom.js';
import { uid, loadState, saveState, createDefaultState } from './state.js';
import { completeBoard, isBoardFull, weeklyCounts, setStarCount } from './board.js';
import { speak } from './voices.js';
import { putBlob, getBlob, deleteBlob, listBlobIds } from './media-db.js';
import { exportBackup, parseBackup, needsBackup } from './backup.js';
import { todayKey } from './alarms.js';
import { makeDraft, isDirty, applyDraft, blobsToDelete, blobsToDiscard } from './draft.js';
import { showToast } from './ui-kid.js';

const EMOJIS = ['🪥', '🍚', '🧸', '👕', '👟', '🛏️', '⭐', '🛁', '📚', '🎒', '🧦', '🧤', '🙏', '🚽', '🧼', '💧',
  '🥦', '🍎', '🥛', '🍽️', '🧹', '🗑️', '🌱', '🐶', '🎨', '✏️', '🎹', '⚽', '🚲', '🤝', '💤', '🌙',
  '😊', '💪', '🧩', '🚗', '🦷', '👖', '🧥', '🙋'];
const FACES = ['👩', '👨', '👵', '👴', '🧒', '👧', '🙂', '🐶'];
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const MAX_REC_MS = 5000;
// 칭찬 문장 추천 (4~7세 눈높이)
const PHRASE_IDEAS = [
  '{이름}야, 스스로 해냈구나!', '역시 우리 {이름}!', '혼자서도 척척! 멋져!', '끝까지 해냈네, 대단해!',
  '약속 잘 지켰구나!', '오늘도 한 뼘 더 컸네!', '{이름}가 해내니까 엄마 아빠도 기뻐!', '노력하는 모습이 제일 멋져!',
  '하이파이브! 🙌', '엄지 척! 👍', '별이 반짝반짝, {이름}도 반짝반짝!', '{이름}는 정말 자랑스러워!',
  '스스로 하는 {이름}, 최고야!', '와, 벌써 다 했어?', '{이름} 덕분에 기분 좋다!', '사랑해 {이름}야, 잘했어!'];

const pad = n => String(n).padStart(2, '0');
function when(at) {
  const d = new Date(at);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 사진을 작게 줄여 JPEG로
async function shrinkImage(file, max = 512) {
  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); resolve(im); };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 읽을 수 없어요')); };
    im.src = url;
  });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
}

function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const t of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac']) {
    if (MediaRecorder.isTypeSupported?.(t)) return t;
  }
  return '';
}

export function installParent(app) {
  const { root, getState, setState, go, actions, registerScreen } = app;
  const openSections = new Set(['child']);
  let flash = '';
  let editingAlarmId = null;
  let draft = null;          // 저장 전 바꾼 내용 (아이 이름·목표·선물·할 일·문장·알람·설정)
  let created = new Set();   // 저장 전에 새로 넣은 사진 번호 (저장 안 하면 지움)
  const draftPhotos = {};    // 저장 전 사진 미리보기 주소

  // ---- 잠금 화면 ----
  registerScreen('gate', () => {
    const a = 6 + Math.floor(Math.random() * 4);
    const b = 6 + Math.floor(Math.random() * 4);
    const input = h('input', { type: 'number', inputmode: 'numeric', class: 'gate-input', 'aria-label': '답' });
    const msg = h('p', { class: 'form-msg', role: 'alert' });
    const check = () => {
      if (Number(input.value) === a * b) { draft = makeDraft(getState()); created = new Set(); go('parent'); }
      else { msg.textContent = '틀렸어요. 다시 해 볼까요?'; setTimeout(() => go('gate'), 900); }
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
    root.replaceChildren(h('main', { class: 'gate' },
      h('header', { class: 'top' },
        h('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: actions.goHome }, '⬅️'),
        h('h1', {}, '엄마·아빠 확인')),
      h('p', { class: 'gate-q' }, `${a} × ${b} = ?`),
      input,
      h('button', { class: 'btn primary wide', onclick: check }, '확인'),
      msg));
    input.focus();
  });

  // ---- 부모 메뉴 ----
  function section(id, title, ...body) {
    const d = h('details', { class: 'sec', open: openSections.has(id) }, h('summary', {}, title), ...body);
    d.addEventListener('toggle', () => { d.open ? openSections.add(id) : openSections.delete(id); });
    return d;
  }
  // 바꾼 내용은 draft에만 (저장 버튼을 눌러야 반영)
  const update = patch => { draft = { ...draft, ...patch }; go('parent'); };
  // 글자 입력: 화면을 다시 그리지 않음 (입력 중 저장 버튼이 사라지지 않게)
  const updateQuiet = patch => { draft = { ...draft, ...patch }; refreshBar(); };
  // 바로 실행되는 일 (선물 줬어요·별 개수·녹음·백업): 진짜 상태를 바로 바꿈
  const updateNow = patch => setState({ ...getState(), ...patch });

  async function commit() {
    const old = getState();
    const next = applyDraft(old, draft);
    for (const id of blobsToDelete(old, next, created)) await deleteBlob(id);
    created = new Set();
    draft = makeDraft(next);
    setState(next);
  }
  async function discard() {
    for (const id of blobsToDiscard(getState(), created)) await deleteBlob(id);
    created = new Set();
    draft = null;
  }

  function refreshBar() {
    const bar = root.querySelector('.save-bar');
    if (!bar) return;
    const dirty = isDirty(getState(), draft);
    bar.classList.toggle('dirty', dirty);
    bar.querySelector('.save-state').textContent = dirty ? '✏️ 저장 안 한 내용 있음' : '✅ 모두 저장됐어요';
    bar.querySelector('button').disabled = !dirty;
  }

  // 저장 안 하고 나가려 할 때 묻는 창
  function askSave() {
    return new Promise(resolve => {
      const done = v => { dlg.remove(); resolve(v); };
      const dlg = h('div', { class: 'overlay picker', role: 'dialog', 'aria-modal': 'true' },
        h('div', { class: 'picker-box ask-save' },
          h('p', { class: 'ask-title' }, '바꾼 내용을 저장할까요?'),
          h('button', { class: 'btn primary wide', onclick: () => done('save') }, '💾 저장하고 나가기'),
          h('button', { class: 'btn danger wide', onclick: () => done('discard') }, '저장 안 하고 나가기'),
          h('button', { class: 'btn wide', onclick: () => done('stay') }, '계속 고치기')));
      document.body.append(dlg);
    });
  }

  app.registerLeaveGuard('parent', async () => {
    document.activeElement?.blur?.();
    if (!isDirty(getState(), draft)) { await discard(); return true; }
    const pick = await askSave();
    if (pick === 'stay') return false;
    if (pick === 'save') { await commit(); showToast('저장했어요 ✅'); }
    await discard();
    return true;
  });

  // 저장 전 사진도 미리보기로 보여 줌
  function photoUrlFor(id) {
    if (!id) return null;
    if (id === getState().rewardPhotoId) return app.photoUrl();
    if (draftPhotos[id]) return draftPhotos[id];
    getBlob(id).then(b => { if (b) { draftPhotos[id] = URL.createObjectURL(b); go('parent'); } });
    return null;
  }

  registerScreen('parent', () => {
    const y = window.scrollY;
    if (!draft) { draft = makeDraft(getState()); created = new Set(); }
    const real = getState();
    const s = applyDraft(real, draft); // 화면에는 저장 전 내용까지 보여 줌
    root.replaceChildren(h('main', { class: 'parent' },
      h('header', { class: 'top' },
        h('button', { class: 'icon-btn', 'aria-label': '돌아가기', onclick: actions.goHome }, '⬅️'),
        h('h1', {}, '⚙️ 부모 메뉴')),
      backupReminder(real), childSection(s, real), tasksSection(s), voicesSection(s, real), alarmsSection(s), settingsSection(s), historySection(real), backupSection(),
      h('div', { class: 'save-bar', role: 'status' },
        h('span', { class: 'save-state' }),
        h('button', { class: 'btn primary', onclick: async () => {
          document.activeElement?.blur?.();
          await commit();
          showToast('저장했어요 ✅');
        } }, '💾 저장'))));
    refreshBar();
    window.scrollTo(0, y);
  });

  // 1) 아이와 선물
  function childSection(s, real) {
    const full = isBoardFull(real);
    const photoMsg = h('span', { class: 'form-msg' });
    const fileIn = h('input', { type: 'file', accept: 'image/*', class: 'hidden-file', onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const blob = await shrinkImage(f);
        const id = 'photo-' + uid();
        await putBlob(id, blob);
        created.add(id);
        update({ rewardPhotoId: id });
      } catch (err) { photoMsg.textContent = err.message; }
    } });
    return section('child', '👦 아이와 선물',
      h('label', { class: 'field' }, '아이 이름',
        h('input', { type: 'text', value: s.childName, maxlength: 12, placeholder: '예: 하늘', oninput: e => updateQuiet({ childName: e.target.value.trim() }) })),
      h('label', { class: 'field' }, '목표 별 개수',
        h('select', { onchange: e => update({ goal: Number(e.target.value) }) },
          Array.from({ length: 26 }, (_, i) => i + 5).map(n => h('option', { value: n, selected: n === s.goal }, `${n}개`)))),
      h('label', { class: 'field' }, '선물 (용돈이면 "1,000원"처럼)',
        h('input', { type: 'text', value: s.rewardText, maxlength: 30, placeholder: '예: 공룡 장난감', oninput: e => updateQuiet({ rewardText: e.target.value.trim() }) })),
      h('div', { class: 'photo-preview' },
        s.rewardPhotoId
          ? (photoUrlFor(s.rewardPhotoId)
            ? h('button', { class: 'photo-thumb', 'aria-label': '선물 사진 크게 보기', onclick: () => showPhoto(photoUrlFor(s.rewardPhotoId), s.rewardText) },
              h('img', { src: photoUrlFor(s.rewardPhotoId), alt: '지금 선물 사진' }))
            : h('span', { class: 'hint' }, '사진 불러오는 중…'))
          : h('span', { class: 'photo-empty' }, '🎁', h('small', {}, '사진 없음')),
        h('span', { class: 'hint' }, s.rewardPhotoId ? '지금 선물 사진이에요. 누르면 크게 보여요.' : '아직 선물 사진이 없어요. 사진이 없으면 아이 화면에 🎁가 보여요.')),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => fileIn.click() }, s.rewardPhotoId ? '📷 선물 사진 바꾸기' : '📷 선물 사진 넣기'),
        s.rewardPhotoId ? h('button', { class: 'btn', onclick: () => update({ rewardPhotoId: null }) }, '사진 빼기') : null,
        fileIn, photoMsg),
      h('label', { class: 'switch' },
        h('input', { type: 'checkbox', checked: s.settings.giftSecret, onchange: e => update({ settings: { ...draft.settings, giftSecret: e.target.checked } }) }),
        '🤫 선물 비밀로 하기 (별판이 다 차면 아이가 상자를 열어 확인해요)'),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', disabled: !full, onclick: async () => {
          const dirty = isDirty(getState(), draft);
          const nextGift = (draft.rewardQueue || [])[0];
          const q = (nextGift ? `선물을 줬나요? 새 별판을 시작하고, 다음 선물은 '${nextGift.text}'로 바뀌어요.` : '선물을 줬나요? 새 별판을 시작할게요.')
            + (dirty ? '\n(저장하지 않은 내용도 함께 저장돼요)' : '');
          if (!confirm(q)) return;
          if (dirty) await commit();
          const cur = getState();
          const next = completeBoard(cur, Date.now());
          if (nextGift && cur.rewardPhotoId && cur.rewardPhotoId !== next.rewardPhotoId) await deleteBlob(cur.rewardPhotoId);
          draft = makeDraft(next);
          setState(next);
        } }, '🎁 선물 줬어요 → 새 별판'),
      ),
      starCountEditor(real),
      giftQueue(s));
  }

  // 별 개수 직접 고치기: 잘못 눌렀을 때 빼거나, 처음부터 다시 할 때 0개로
  function starCountEditor(s) {
    const n = s.stars.length;
    const setN = v => setState(setStarCount(getState(), v));
    return h('div', { class: 'recorder' },
      h('p', { class: 'sub' }, '⭐ 지금 별 개수 고치기'),
      h('div', { class: 'stepper' },
        h('button', { class: 'step-btn', 'aria-label': '별 1개 빼기', disabled: n <= 0, onclick: () => setN(n - 1) }, '−'),
        h('span', { class: 'step-num', 'aria-live': 'polite' }, `${n}개`, h('small', {}, ` / 목표 ${s.goal}개`)),
        h('button', { class: 'step-btn', 'aria-label': '별 1개 더하기', disabled: n >= s.goal, onclick: () => setN(n + 1) }, '+')),
      h('p', { class: 'hint' }, '잘못 눌렀을 때 −로 빼요. 뺀 별은 기록에서도 지워져요. +로 더한 별은 "엄마·아빠가 준 별"로 들어가요.'),
      h('button', { class: 'btn danger', disabled: n === 0, onclick: () => {
        if (confirm(`지금 별 ${n}개를 모두 지우고 0개부터 다시 시작할까요? 선물과 지난 별판 기록은 그대로예요.`)) setN(0);
      } }, '🔄 별 0개로 초기화'));
  }

  // 다음 선물 목록: 별판을 다 채워 선물을 주면 다음 선물로 자동으로 넘어감
  function giftQueue(s) {
    const queue = s.rewardQueue || [];
    const name = h('input', { type: 'text', maxlength: 30, placeholder: '예: 레고 자동차', 'aria-label': '다음 선물 이름' });
    let photoBlob = null;
    const pickMsg = h('span', { class: 'hint' }, '사진은 넣어도 되고 안 넣어도 돼요');
    const fileIn = h('input', { type: 'file', accept: 'image/*', class: 'hidden-file', onchange: async e => {
      const f = e.target.files[0];
      if (!f) return;
      try { photoBlob = await shrinkImage(f); pickMsg.textContent = '📷 사진을 골랐어요'; } catch (err) { pickMsg.textContent = err.message; }
    } });
    const add = async () => {
      const text = name.value.trim();
      if (!text) { pickMsg.textContent = '선물 이름을 적어 주세요.'; return; }
      let photoId = null;
      if (photoBlob) { photoId = 'photo-' + uid(); await putBlob(photoId, photoBlob); created.add(photoId); }
      update({ rewardQueue: [...(draft.rewardQueue || []), { id: 'q-' + uid(), text, photoId }] });
    };
    const rows = queue.map((q, i) => h('div', { class: 'queue-row' },
      h('span', { class: 'queue-no' }, `${i + 1}`),
      q.photoId ? h('button', { class: 'queue-thumb', 'aria-label': `${q.text} 사진 보기`, onclick: async () => {
        const b = await getBlob(q.photoId); if (b) showPhoto(URL.createObjectURL(b), q.text);
      } }, '📷') : h('span', { class: 'queue-thumb empty' }, '🎁'),
      h('span', { class: 'queue-name' }, q.text),
      h('button', { class: 'btn danger small', onclick: async () => {
        if (!confirm(`다음 선물 '${q.text}'를 지울까요?`)) return;
        update({ rewardQueue: draft.rewardQueue.filter(x => x.id !== q.id) });
      } }, '삭제')));
    return h('div', { class: 'recorder' },
      h('p', { class: 'sub' }, '🎁 다음 선물 미리 정해 두기'),
      h('p', { class: 'hint' }, '"선물 줬어요"를 누르면 1번 선물이 새 별판의 선물이 돼요.'),
      rows.length ? rows : h('p', { class: 'hint' }, '아직 정해 둔 다음 선물이 없어요.'),
      name,
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => fileIn.click() }, '📷 사진 고르기'), fileIn, pickMsg),
      h('button', { class: 'btn primary wide', onclick: add }, '➕ 다음 선물 추가'));
  }

  // 2) 할 일 버튼
  function emojiPicker(current, onPick) {
    const dlg = h('div', { class: 'overlay picker', onclick: e => { if (e.target === dlg) dlg.remove(); } },
      h('div', { class: 'picker-box' },
        h('p', {}, '그림을 고르세요'),
        h('div', { class: 'emoji-grid' }, EMOJIS.map(em => h('button', { class: 'emoji-btn' + (em === current ? ' on' : ''), onclick: () => { dlg.remove(); onPick(em); } }, em))),
        h('label', { class: 'field' }, '직접 입력',
          h('input', { type: 'text', maxlength: 4, placeholder: '😀', onchange: e => { if (e.target.value.trim()) { dlg.remove(); onPick(e.target.value.trim()); } } })),
        h('button', { class: 'btn wide', onclick: () => dlg.remove() }, '닫기')));
    document.body.append(dlg);
  }

  function tasksSection(s) {
    const setTaskIn = (id, patch) => draft.tasks.map(t => (t.id === id ? { ...t, ...patch } : t));
    const setTask = (id, patch) => update({ tasks: draft.tasks.map(t => (t.id === id ? { ...t, ...patch } : t)) });
    const rows = s.tasks.map(t => h('div', { class: 'task-row' },
      h('button', { class: 'emoji-btn', 'aria-label': `${t.name} 그림 바꾸기`, onclick: () => emojiPicker(t.emoji, em => setTask(t.id, { emoji: em })) }, t.emoji),
      h('input', { type: 'text', value: t.name, maxlength: 14, 'aria-label': '할 일 이름', oninput: e => { if (e.target.value.trim()) updateQuiet({ tasks: setTaskIn(t.id, { name: e.target.value.trim() }) }); } }),
      h('select', { class: 'limit-select', 'aria-label': `${t.name} 하루 최대 횟수`, onchange: e => setTask(t.id, { dailyLimit: e.target.value ? Number(e.target.value) : null }) },
        [['', '하루 제한 없음'], ['1', '하루 1번'], ['2', '하루 2번'], ['3', '하루 3번'], ['5', '하루 5번']].map(([v, label]) =>
          h('option', { value: v, selected: String(t.dailyLimit ?? '') === v }, label))),
      h('button', { class: 'btn danger small', disabled: s.tasks.length <= 1, onclick: () => {
        if (confirm(`'${t.name}' 버튼을 지울까요?`)) update({ tasks: draft.tasks.filter(x => x.id !== t.id) });
      } }, '삭제')));
    return section('tasks', '🧸 할 일 버튼',
      h('p', { class: 'hint' }, '하루 최대 횟수를 정하면, 그만큼 하면 버튼에 "오늘은 끝!"이 보이고 별이 더 생기지 않아요.'),
      rows,
      h('button', { class: 'btn wide', onclick: () => emojiPicker(null, em => {
        const name = prompt('할 일 이름을 적어 주세요 (예: 방에서 혼자 자기)');
        if (name && name.trim()) update({ tasks: [...draft.tasks, { id: 't-' + uid(), emoji: em, name: name.trim().slice(0, 14), dailyLimit: null }] });
      }) }, '➕ 할 일 추가'));
  }

  // 3) 목소리
  function voicesSection(s, real) {
    const setVoice = (id, patch) => updateNow({ voices: getState().voices.map(v => (v.id === id ? { ...v, ...patch } : v)) });
    const rows = real.voices.map(v => h('div', { class: 'voice-row' + (v.enabled ? '' : ' off') },
      h('span', { class: 'voice-face' }, v.face),
      h('span', { class: 'voice-name' }, v.name,
        h('small', {}, v.purpose === 'alert' ? ' 알림용' : ' 칭찬용')),
      h('button', { class: 'btn small', 'aria-label': `${v.name} 들어보기`, onclick: () => speak(v) }, '▶'),
      h('button', { class: 'btn small', onclick: () => setVoice(v.id, { enabled: !v.enabled }) }, v.enabled ? '켜짐' : '꺼짐'),
      h('button', { class: 'btn danger small', onclick: async () => {
        if (!confirm(`'${v.name}' 녹음을 지울까요?`)) return;
        await deleteBlob(v.id);
        const unlink = list => list.map(a => (a.voiceId === v.id ? { ...a, voiceId: null } : a));
        draft = { ...draft, alarms: unlink(draft.alarms) };
        updateNow({ voices: getState().voices.filter(x => x.id !== v.id), alarms: unlink(getState().alarms) });
      } }, '삭제')));
    return section('voices', '🎤 가족 목소리 녹음',
      h('p', { class: 'hint' }, '엄마·아빠가 직접 녹음한 칭찬이 별 받을 때 효과음 뒤에 나와요. 녹음이 없으면 효과음만 나와요.'),
      rows.length ? rows : h('p', { class: 'hint' }, '아직 녹음한 목소리가 없어요.'),
      recorder(),
      h('label', { class: 'field' }, '칭찬 말풍선 문장 (한 줄에 하나, {이름}은 아이 이름으로 바뀌어요)',
        h('textarea', { rows: 6, oninput: e => {
          const lines = e.target.value.split('\n').map(x => x.trim()).filter(Boolean);
          if (lines.length) updateQuiet({ phrases: lines });
        } }, s.phrases.join('\n'))),
      h('p', { class: 'sub' }, '💡 추천 문장 (누르면 추가돼요)'),
      h('div', { class: 'chips' }, PHRASE_IDEAS.filter(p => !s.phrases.includes(p)).map(p =>
        h('button', { class: 'chip', onclick: () => update({ phrases: [...draft.phrases, p] }) }, '＋ ' + p.replaceAll('{이름}', '○○')))),
      h('p', { class: 'hint' }, '{이름} 뒤의 야/아, 가/이, 는/은, 를/을은 이름에 맞게 저절로 바뀌어요. (하늘아 / 지우야)'));
  }

  function recorder() {
    const face = h('select', { 'aria-label': '얼굴' }, FACES.map(f => h('option', { value: f }, f)));
    const name = h('input', { type: 'text', placeholder: '예: 엄마', maxlength: 10, 'aria-label': '이름' });
    const purpose = h('select', { 'aria-label': '용도' },
      h('option', { value: 'praise' }, '칭찬용 (예: 잘했어 ○○야!)'),
      h('option', { value: 'alert' }, '알림용 (예: 옷 입을 시간이야!)'));
    const status = h('p', { class: 'hint', role: 'status' });
    const recBtn = h('button', { class: 'btn primary' }, '🔴 녹음 시작 (최대 5초)');
    const saveBtn = h('button', { class: 'btn', disabled: true }, '저장');
    const playBtn = h('button', { class: 'btn', disabled: true }, '▶ 들어보기');
    let blob = null;

    recBtn.onclick = async () => {
      const mime = pickMime();
      if (mime === null || !navigator.mediaDevices?.getUserMedia) { status.textContent = '이 기기에서는 녹음을 할 수 없어요.'; return; }
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (err) {
        status.textContent = err && err.name === 'NotFoundError' ? '마이크를 찾을 수 없어요.' : '마이크를 쓸 수 없어요. 마이크 허용을 눌러 주세요.';
        return;
      }
      const chunks = [];
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
        status.textContent = '녹음됐어요. 들어보고 저장하세요.';
        recBtn.disabled = false; recBtn.textContent = '🔴 다시 녹음';
        saveBtn.disabled = false; playBtn.disabled = false;
      };
      rec.start();
      recBtn.disabled = true;
      let left = MAX_REC_MS / 1000;
      status.textContent = `녹음 중… ${left}`;
      const iv = setInterval(() => { left -= 1; if (left > 0) status.textContent = `녹음 중… ${left}`; }, 1000);
      setTimeout(() => { clearInterval(iv); if (rec.state === 'recording') rec.stop(); }, MAX_REC_MS);
    };
    playBtn.onclick = () => { if (blob) { const u = URL.createObjectURL(blob); const a = new Audio(u); a.onended = () => URL.revokeObjectURL(u); a.play(); } };
    saveBtn.onclick = async () => {
      if (!blob) return;
      const id = 'rec-' + uid();
      await putBlob(id, blob);
      const v = { id, kind: 'recording', face: face.value, name: name.value.trim() || '가족', purpose: purpose.value, enabled: true };
      updateNow({ voices: [...getState().voices, v] });
    };
    return h('div', { class: 'recorder' },
      h('p', { class: 'sub' }, '가족 목소리 녹음하기'),
      h('div', { class: 'row' }, face, name), purpose,
      h('div', { class: 'row' }, recBtn, playBtn, saveBtn), status);
  }

  // 4) 알람
  function alarmsSection(s) {
    const rows = s.alarms.map(a => {
      const task = s.tasks.find(t => t.id === a.taskId);
      const days = a.days.length === 7 ? '매일' : a.days.slice().sort().map(d => DAYS[d]).join('');
      return h('div', { class: 'voice-row' + (a.enabled ? '' : ' off') },
        h('span', { class: 'voice-face' }, task ? task.emoji : '⏰'),
        h('span', { class: 'voice-name' }, `${a.time} ${days}`, h('small', {}, ` ${a.text || ''}${a.timerMinutes ? ` · 타이머 ${a.timerMinutes}분` : ''}`)),
        h('button', { class: 'btn small', onclick: () => update({ alarms: draft.alarms.map(x => (x.id === a.id ? { ...x, enabled: !x.enabled } : x)) }) }, a.enabled ? '켜짐' : '꺼짐'),
        h('button', { class: 'btn small', onclick: () => { editingAlarmId = a.id; go('parent'); } }, '수정'),
        h('button', { class: 'btn danger small', onclick: () => {
          if (!confirm('이 알람을 지울까요?')) return;
          if (editingAlarmId === a.id) editingAlarmId = null;
          update({ alarms: draft.alarms.filter(x => x.id !== a.id) });
        } }, '삭제'));
    });

    const editing = s.alarms.find(a => a.id === editingAlarmId) || null;
    const time = h('input', { type: 'time', value: editing ? editing.time : '08:20', 'aria-label': '시각' });
    const chosenDays = new Set(editing ? editing.days : [1, 2, 3, 4, 5]);
    const dayBtns = DAYS.map((d, i) => {
      const b = h('button', { class: 'day' + (chosenDays.has(i) ? ' on' : ''), onclick: () => {
        chosenDays.has(i) ? chosenDays.delete(i) : chosenDays.add(i);
        b.classList.toggle('on');
      } }, d);
      return b;
    });
    const task = h('select', { 'aria-label': '할 일' }, s.tasks.map(t => h('option', { value: t.id, selected: editing?.taskId === t.id }, `${t.emoji} ${t.name}`)));
    const text = h('input', { type: 'text', value: editing ? editing.text || '' : '', placeholder: '예: 어린이집 갈 준비하자!', maxlength: 30, 'aria-label': '알림 문구' });
    const voice = h('select', { 'aria-label': '목소리' },
      h('option', { value: '' }, '목소리: 알림용 녹음이 있으면 그 목소리, 없으면 알림음만'),
      s.voices.map(v => h('option', { value: v.id, selected: editing?.voiceId === v.id }, `${v.face} ${v.name}${v.kind === 'recording' ? ' (녹음)' : ''}`)));
    const curMin = editing ? editing.timerMinutes : 10;
    const minutes = h('select', { 'aria-label': '자동 타이머' }, [0, 5, 10, 15, 20].map(m => h('option', { value: m, selected: m === curMin }, m ? `울린 뒤 ${m}분 타이머` : '타이머 없음')));
    const msg = h('p', { class: 'form-msg' });
    const add = () => {
      if (!time.value) { msg.textContent = '시각을 골라 주세요.'; return; }
      if (!chosenDays.size) { msg.textContent = '요일을 하나 이상 골라 주세요.'; return; }
      const alarm = { id: editing ? editing.id : 'al-' + uid(), time: time.value, days: [...chosenDays].sort(), taskId: task.value,
        voiceId: voice.value || null, text: text.value.trim(), timerMinutes: Number(minutes.value), enabled: editing ? editing.enabled : true };
      const list = draft.alarms;
      editingAlarmId = null;
      update({ alarms: editing ? list.map(x => (x.id === alarm.id ? alarm : x)) : [...list, alarm] });
    };
    return section('alarms', '⏰ 매일 알람',
      h('p', { class: 'notice' }, '⚠️ 알람은 이 앱이 화면에 켜져 있을 때만 울려요. 앱을 닫았거나 화면이 꺼져 있으면 울리지 않으니, 꼭 필요한 시각은 폰 기본 알람도 함께 맞춰 주세요. 아침에는 ⏰ → "준비 모드"로 화면을 켜 두면 좋아요.'),
      rows,
      h('div', { class: 'recorder' },
        h('p', { class: 'sub' }, editing ? '알람 수정' : '새 알람'),
        h('div', { class: 'row' }, time), h('div', { class: 'days' }, dayBtns), task, text, voice, minutes,
        h('button', { class: 'btn primary wide', onclick: add }, editing ? '💾 알람 저장' : '➕ 알람 추가'),
        editing ? h('button', { class: 'btn wide', onclick: () => { editingAlarmId = null; go('parent'); } }, '수정 취소') : null,
        msg));
  }

  // 5) 설정
  function settingsSection(s) {
    const toggle = (key, label) => h('label', { class: 'switch' },
      h('input', { type: 'checkbox', checked: s.settings[key], onchange: e => update({ settings: { ...draft.settings, [key]: e.target.checked } }) }), label);
    const effect = (value, label) => h('label', { class: 'switch' },
      h('input', { type: 'radio', name: 'star-effect', value, checked: s.settings.starEffect === value,
        onchange: () => update({ settings: { ...draft.settings, starEffect: value } }) }), label);
    return section('settings', '🔊 소리와 효과',
      toggle('sound', '소리·목소리 켜기'),
      toggle('bonus', '준비 타이머 시간 안에 해내면 보너스 ⚡별 1개 더'),
      toggle('repeatGuard', '연타 막기: 별 받은 뒤 10초 동안은 다른 별을 못 받아요'),
      h('p', { class: 'sub' }, '⭐ 별 받을 때 효과'),
      effect('fly', '별이 날아와요 (누른 버튼에서 별판까지 날아가요)'),
      effect('instant', '별이 바로 채워져요'));
  }

  // 6) 기록
  function historySection(s) {
    const name = id => { const t = s.tasks.find(x => x.id === id); return t ? `${t.emoji} ${t.name}` : '(지운 할 일)'; };
    const recent = s.log.slice(-30).reverse();
    const week = weeklyCounts(s.log, Date.now());
    const max = Math.max(1, ...week.map(d => d.count));
    const total = week.reduce((a, d) => a + d.count, 0);
    return section('history', '📒 기록',
      h('p', { class: 'sub' }, `이번 주(최근 7일) ${total}번 해냈어요`),
      h('div', { class: 'week', role: 'img', 'aria-label': week.map(d => `${d.label} ${d.count}번`).join(', ') },
        week.map((d, i) => h('div', { class: 'week-day' + (i === 6 ? ' today' : '') },
          h('span', { class: 'week-num' }, String(d.count)),
          h('span', { class: 'week-bar', style: `height:${Math.round((d.count / max) * 100)}%` }),
          h('span', { class: 'week-label' }, i === 6 ? '오늘' : d.label)))),
      h('p', { class: 'sub' }, '최근에 해낸 일'),
      recent.length ? h('ul', { class: 'log' }, recent.map(l => h('li', {}, `${when(l.at)}  ${name(l.taskId)}${l.inTime === true ? ' ⏰시간 안에' : ''}${l.bonus ? ' ⚡' : ''}`))) : h('p', { class: 'hint' }, '아직 기록이 없어요.'),
      h('p', { class: 'sub' }, '지난 별판'),
      s.boards.length ? h('ul', { class: 'log' }, s.boards.slice().reverse().map(b => h('li', {}, `${when(b.completedAt)}  별 ${b.goal}개 → ${b.rewardText || '선물'}`))) : h('p', { class: 'hint' }, '아직 완성한 별판이 없어요.'));
  }

  // 백업 파일 저장 (저장 시각을 기억해 두고 알림을 끔)
  const SAVED_MSG = '백업 파일을 저장했어요. 카카오톡 나에게 보내기 등으로 안전한 곳에 두세요.';
  async function saveBackupFile() {
    const now = Date.now();
    const s = { ...getState(), lastBackupAt: now };
    const ids = (await listBlobIds()).filter(id => !id.startsWith('test-'));
    const blobs = {};
    for (const id of ids) { const b = await getBlob(id); if (b) blobs[id] = b; }
    const text = await exportBackup(s, blobs);
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = h('a', { href: url, download: `칭찬별-백업-${todayKey()}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    flash = SAVED_MSG;
    openSections.add('backup');
    updateNow({ lastBackupAt: now });
  }

  // 백업 알림 (2주마다)
  function backupReminder(s) {
    if (!needsBackup(s)) return null;
    const days = typeof s.lastBackupAt === 'number' ? Math.floor((Date.now() - s.lastBackupAt) / 86400000) : null;
    return h('div', { class: 'notice backup-nag', role: 'status' },
      h('p', {}, days === null ? '💾 아직 백업한 적이 없어요. 기록이 사라지지 않게 한 번 저장해 두세요.' : `💾 백업한 지 ${days}일이 지났어요. 새로 저장해 두세요.`),
      h('button', { class: 'btn primary', onclick: saveBackupFile }, '지금 백업하기'));
  }

  // 7) 백업
  function backupSection() {
    const msg = h('p', { class: 'form-msg', role: 'status' }, flash);
    flash = '';
    const fileIn = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden-file', onchange: async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let data;
      try { data = parseBackup(await f.text()); } catch (err) { msg.textContent = err.message; return; }
      if (!confirm('지금 기록을 백업 파일 내용으로 바꿀까요? 지금 기록은 사라져요.')) return;
      for (const [id, blob] of Object.entries(data.blobs)) await putBlob(id, blob);
      const mem = { v: JSON.stringify(data.state), getItem() { return this.v; }, setItem() {} };
      const restored = loadState(mem);
      saveState(restored);
      flash = '백업을 불러왔어요.';
      openSections.add('backup');
      await discard();
      draft = makeDraft(restored);
      setState(restored);
    } });
    const save = () => saveBackupFile();
    // 처음 상태로 되돌리기 (모든 기록·설정·녹음·사진 지우기)
    const resetAll = async () => {
      if (!confirm('⚠️ 칭찬별을 처음 상태로 되돌릴까요?\n\n별·기록·할 일·선물·녹음·사진·알람이 모두 지워져요.\n지운 뒤에는 되돌릴 수 없어요. (백업 파일이 있으면 "백업 불러오기"로 살릴 수 있어요)')) return;
      if (!confirm('정말 모두 지울까요? 마지막으로 확인해요.')) return;
      for (const id of await listBlobIds()) await deleteBlob(id);
      const fresh = createDefaultState();
      created = new Set();
      draft = makeDraft(fresh);
      setState(fresh);
      showToast('처음 상태로 되돌렸어요 🧹', 2500);
      go('kid');
    };
    return section('backup', '💾 백업과 초기화',
      h('p', { class: 'hint' }, '폰을 바꾸거나 기록이 지워질 때를 대비해 가끔 저장해 두세요. 녹음과 사진도 함께 저장돼요.'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: save }, '백업 파일 저장'),
        h('button', { class: 'btn', onclick: () => fileIn.click() }, '백업 불러오기'), fileIn),
      msg,
      h('p', { class: 'sub' }, '🧹 처음 상태로 되돌리기'),
      h('p', { class: 'hint' }, '모든 별·기록·할 일·선물·녹음·사진·알람을 지우고 처음 설치한 상태로 돌아가요. 먼저 "백업 파일 저장"을 해 두세요.'),
      h('button', { class: 'btn danger wide', onclick: resetAll }, '🧹 모두 지우고 처음부터'));
  }
}
