import { beforeAll, it } from 'vitest';

// A setup that never finishes, under the lane's own hook limit: it must still fail.
beforeAll(() => new Promise<void>(() => {}));

it('never runs', () => {});
