import { execFile } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

for (const kind of ['mutual', 'standing', 'recovery']) {
  it(`keeps the ${kind} SSH timeout as the failure and survives connection loss`, async () => {
    const root = mkdtempSync(join(tmpdir(), 'ssh-timeout-'));
    try {
      const { stdout } = await promisify(execFile)(process.execPath, [
        resolve('node_modules/vite-node/vite-node.mjs'), resolve('tests/fixtures/ssh-handshake-timeout.ts'), kind, root,
      ], { timeout: 15_000 });
      const timeout = 'Timed out while waiting for handshake';
      expect(JSON.parse(stdout.trim().split('\n').at(-1)!)).toEqual({
        result: timeout, errors: [timeout, 'Connection lost before handshake'],
      });
    } finally {
      SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'ssh-handshake-timeout.test.ts:cleanup' });
    }
  }, 20_000);
}
