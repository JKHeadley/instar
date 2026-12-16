import { beforeAll, it } from 'vitest';

// The feedback-triage shape: a setup that waits to its own 30 s deadline and names what it last saw.
// Under the old 10 s default the hook was killed first and this message was lost.
const DEADLINE_MS = 30_000;

beforeAll(async () => {
  const startedAt = Date.now();
  let last = 'nothing yet';
  while (Date.now() - startedAt < DEADLINE_MS) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    last = `still waiting after ${Date.now() - startedAt} ms`;
  }
  throw new Error(`drain not reached within ${DEADLINE_MS} ms; last seen: ${last}`);
});

it('never runs', () => {});
