import { expect, it } from 'vitest';
it('the clock stands at the turn of the year', () => { const at = new Date(2026, 11, 31, 23, 59, 30).getTime(); expect(Math.abs(Date.now() - at)).toBeLessThan(600_000); });
