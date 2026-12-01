// IndexedDB: 녹음·사진 같은 큰 파일(Blob) 저장소
const DB_NAME = 'starChartMedia';
const STORE = 'blobs';
let dbPromise = null;

export function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => {
        const db = req.result;
        // 연결이 끊기면 다음에 새로 연결 (아이폰이 백그라운드에서 끊는 경우 대비)
        db.onclose = () => { dbPromise = null; };
        db.onversionchange = () => { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => { dbPromise = null; reject(req.error); };
    });
  }
  return dbPromise;
}

function once(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('저장이 취소됐어요'));
  });
}

async function run(mode, fn) {
  let db = await openDb();
  try {
    return await once(db, mode, fn);
  } catch (err) {
    if (err && err.name !== 'InvalidStateError') throw err;
    dbPromise = null; // 닫힌 연결이면 한 번 다시 연결해서 시도
    db = await openDb();
    return once(db, mode, fn);
  }
}

export const putBlob = (id, blob) => run('readwrite', s => s.put(blob, id)).then(() => undefined);
export const getBlob = id => run('readonly', s => s.get(id)).then(b => b ?? null);
export const deleteBlob = id => run('readwrite', s => s.delete(id)).then(() => undefined);
export const listBlobIds = () => run('readonly', s => s.getAllKeys()).then(keys => keys.map(String));
