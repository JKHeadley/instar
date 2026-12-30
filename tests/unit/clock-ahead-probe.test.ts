import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
const DAY = 86_400_000;
it('today is moved in the test', () => {
  expect(Math.round((Date.now() - performance.timeOrigin - performance.now()) / DAY)).toBe(14);
  expect(Math.round((new Date().getTime() - performance.timeOrigin - performance.now()) / DAY)).toBe(14);
  expect(new Date(0).getTime()).toBe(0);
});
it('and in a program a test starts', () => {
  const out = execFileSync(process.execPath, ['-e', 'console.log(Date.now() - performance.timeOrigin - performance.now())'], { encoding: 'utf8' });
  expect(Math.round(Number(out) / DAY)).toBe(14);
});
it('but waiting is not', async () => {
  const at = performance.now();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(performance.now() - at).toBeLessThan(5_000);
});
