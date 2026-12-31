import { expect, it } from 'vitest';
it('the clock stands at the turn of the year', () => { const at = new Date(2026, 11, 31, 17, 29, 36).getTime(); expect(Math.abs(Date.now() - at)).toBeLessThan(600_000); expect(new Date().getTimezoneOffset()).toBe(480); });
