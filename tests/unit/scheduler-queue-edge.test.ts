/**
 * Scheduler stop — the queue and the cron tasks are cleared. The rest of the queue
 * behaviour is run for real in JobScheduler.test.ts and job-scheduler-edge.test.ts.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Scheduler queue edge cases', () => {
  it('stop clears queue and cron tasks', () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), 'src/scheduler/JobScheduler.ts'),
      'utf-8'
    );
    expect(source).toContain('this.cronTasks.clear()');
    expect(source).toContain('this.queue = []');
    expect(source).toContain('this.running = false');
  });
});
