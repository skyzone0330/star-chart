// 축하 장면을 보여주고, 목소리가 실패해도 반드시 닫음
import { delay } from './dom.js';

export async function celebrate({ show, say, minMs = 3000 }) {
  const overlay = show();
  try {
    const spoken = Promise.resolve().then(say).catch(() => {});
    await Promise.all([delay(minMs), spoken]);
  } finally {
    overlay.remove();
  }
}
