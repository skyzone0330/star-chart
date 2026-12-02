// 백업 파일 만들기·읽기 (녹음·사진 포함)
const BAD = '백업 파일이 올바르지 않아요';

async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function base64ToBlob(b64, type) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function exportBackup(state, blobsById) {
  const blobs = {};
  for (const [id, blob] of Object.entries(blobsById)) {
    blobs[id] = { type: blob.type, base64: await blobToBase64(blob) };
  }
  return JSON.stringify({ app: 'star-chart', version: 1, state, blobs });
}

export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error(BAD); }
  const st = data && data.state;
  if (!data || data.app !== 'star-chart' || !st || typeof st !== 'object' || Array.isArray(st)
    || !Array.isArray(st.tasks) || !st.tasks.length || typeof st.goal !== 'number') throw new Error(BAD);
  const blobs = {};
  try {
    for (const [id, b] of Object.entries(data.blobs || {})) blobs[id] = base64ToBlob(b.base64, b.type);
  } catch { throw new Error(BAD); }
  // 복원할 때 돌던 타이머·오늘 울린 알람 기록은 버림
  return { state: { ...st, activeTimer: null, alarmFired: {} }, blobs };
}

// 백업 알림: 마지막 백업(없으면 첫 기록)부터 14일이 지났으면 true
const BACKUP_EVERY = 14 * 86400000;
export function needsBackup(state, now = Date.now()) {
  const first = state.log.length ? Math.min(...state.log.map(l => l.at)) : null;
  const since = typeof state.lastBackupAt === 'number' ? state.lastBackupAt : first;
  if (since === null) return false;
  return now - since >= BACKUP_EVERY;
}
