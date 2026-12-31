import { expect, it } from 'vitest';
it('the clock stands at the turn of the year', () => { const at = new Date(2027, 0, 1, 0, 30, 0).getTime(); expect(Math.abs(Date.now() - at)).toBeLessThan(600_000); });
