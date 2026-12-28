import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

it('starts a relationship review only for a significant contact older than two weeks without printing names', () => {
  const script = path.resolve('src/scaffold/templates/jobs/instar/scripts/relationship-maintenance.mjs');
  expect(fs.existsSync(script)).toBe(true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'relationship-gate-'));
  try {
    const root = path.join(dir, 'relationships');
    fs.mkdirSync(root);
    const put = (n: number, significance: number, days: number) => {
      const id = '00000000-0000-0000-0000-00000000000' + n;
      fs.writeFileSync(path.join(root, id + '.json'), JSON.stringify({ id, name: 'Sample person', significance,
        lastInteraction: new Date(Date.now() - days * 86400000).toISOString() }));
    };
    const run = () => spawnSync(process.execPath, [script], { env: { INSTAR_STATE_DIR: dir }, encoding: 'utf8' });
    put(1, 2, 30);
    put(2, 5, 13);
    expect(run()).toMatchObject({ status: 1, stdout: '', stderr: '' });
    put(3, 3, 15);
    expect(run()).toMatchObject({ status: 0, stdout: '', stderr: '' });
  } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'relationship test cleanup' }); }
});
