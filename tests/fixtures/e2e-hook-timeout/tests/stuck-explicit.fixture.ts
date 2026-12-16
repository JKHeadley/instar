import { beforeAll, it } from 'vitest';

// A setup that passes its own shorter limit keeps it under the new lane default.
beforeAll(() => new Promise<void>(() => {}), 2_000);

it('never runs', () => {});
