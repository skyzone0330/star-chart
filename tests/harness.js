const tests = [];
export function test(name, fn) { tests.push({ name, fn }); }
export function assert(cond, msg = 'assertion failed') { if (!cond) throw new Error(msg); }
export function assertEqual(a, b, msg = '') {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`${msg} expected ${sb} but got ${sa}`);
}
export async function runAll(out) {
  const fails = [];
  for (const t of tests) {
    try { await t.fn(); } catch (e) { fails.push(`FAIL: ${t.name} — ${e && e.message}`); }
  }
  const text = fails.length ? fails.join('\n') : `ALL PASS (${tests.length})`;
  out.textContent = text;
  document.title = fails.length ? 'FAIL' : 'PASS';
  return fails.length === 0;
}
