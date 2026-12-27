import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The scheduler's half of the session time limit. The limit itself is run for real in
 * session-manager-behavioral.test.ts (stored) and session-manager-terminate.test.ts (enforced).
 */
describe('Session timeout enforcement', () => {
  it('JobScheduler passes expectedDurationMinutes as maxDurationMinutes', () => {
    const jsSource = fs.readFileSync(
      path.join(process.cwd(), 'src/scheduler/JobScheduler.ts'),
      'utf-8'
    );
    expect(jsSource).toContain('maxDurationMinutes: job.expectedDurationMinutes');
  });
});
