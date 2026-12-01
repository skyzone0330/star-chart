import { test, assert, assertEqual } from './harness.js';
import { putBlob, getBlob, deleteBlob, listBlobIds } from '../js/media-db.js';

test('media-db put/get/list/delete', async () => {
  await putBlob('test-1', new Blob(['hi'], { type: 'text/plain' }));
  const b = await getBlob('test-1');
  assertEqual(await b.text(), 'hi');
  assert((await listBlobIds()).includes('test-1'));
  await deleteBlob('test-1');
  assertEqual(await getBlob('test-1'), null);
});
test('media-db recovers after the connection is closed', async () => {
  const { openDb } = await import('../js/media-db.js');
  (await openDb()).close();
  await putBlob('test-2', new Blob(['ok']));
  assertEqual(await (await getBlob('test-2')).text(), 'ok');
  await deleteBlob('test-2');
});
