import { expect, it, vi } from 'vitest';
it('leaves the clock in the year 2001', () => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2001-01-01T00:00:00Z') }); expect(new Date().getFullYear()).toBeLessThan(2002); });
