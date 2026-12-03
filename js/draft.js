// 부모 메뉴 임시 저장: 바꾼 내용은 여기에만 적어 두고, "저장"을 눌러야 진짜로 반영
export const DRAFT_KEYS = ['childName', 'goal', 'rewardText', 'rewardPhotoId', 'rewardQueue', 'tasks', 'phrases', 'alarms', 'settings'];

const copy = x => JSON.parse(JSON.stringify(x));

export function makeDraft(state) {
  const d = {};
  for (const k of DRAFT_KEYS) d[k] = copy(state[k] ?? null);
  return d;
}

export function isDirty(state, draft) {
  return !!draft && JSON.stringify(makeDraft(state)) !== JSON.stringify(draft);
}

export function applyDraft(state, draft) {
  return { ...state, ...copy(draft) };
}

// 선물 사진으로 쓰는 사진 번호들
function photoIds(s) {
  const ids = new Set();
  if (s.rewardPhotoId) ids.add(s.rewardPhotoId);
  for (const q of s.rewardQueue || []) if (q.photoId) ids.add(q.photoId);
  return ids;
}

// 저장할 때 지울 사진: 예전에 쓰던 것 + 새로 넣었던 것 중, 저장 뒤에는 안 쓰는 것
export function blobsToDelete(oldState, newState, created) {
  const keep = photoIds(newState);
  return [...new Set([...photoIds(oldState), ...created])].filter(id => !keep.has(id));
}

// 저장 안 하고 나갈 때 지울 사진: 새로 넣었지만 저장된 상태에서는 안 쓰는 것
export function blobsToDiscard(state, created) {
  const keep = photoIds(state);
  return [...created].filter(id => !keep.has(id));
}
