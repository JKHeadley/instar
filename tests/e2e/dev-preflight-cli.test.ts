import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/**
 * Starts `dev:preflight` through the real program and its real child runner, in a tiny folder where each of the three
 * checks is one line. The real checks are not repeated here: the lint list and the two discoverability files run on
 * their own in every full run, and the ledger check has its own tests.
 */
describe('dev preflight CLI', () => {
  it('runs from dist/cli.js: starts each check in the checkout and exits clean', { timeout: 180000 }, () => {
    const cli = path.join(process.cwd(), 'dist', 'cli.js');
    if (!fs.existsSync(cli)) {
      return;
    }

    const checkout = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-preflight-checkout-'));
    const script = (file: string, says: string): void => {
      fs.mkdirSync(path.dirname(path.join(checkout, file)), { recursive: true });
      fs.writeFileSync(path.join(checkout, file), `#!/usr/bin/env node\nconsole.log(${JSON.stringify(says)}, ...process.argv.slice(2));\n`, { mode: 0o755 });
    };
    fs.writeFileSync(path.join(checkout, 'package.json'), JSON.stringify({ private: true, scripts: { lint: 'node lint.cjs' } }));
    script('lint.cjs', 'fixture lint ran');
    script('node_modules/.bin/vitest', 'fixture vitest ran');
    script('scripts/pre-push-test-runner-selfdisable.mjs', 'fixture ledger check ran');

    let output: string;
    try {
      output = execFileSync(process.execPath, [cli, 'dev:preflight'], {
        cwd: checkout,
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 180000,
      });
    } finally {
      SafeFsExecutor.safeRmSync(checkout, {
        recursive: true,
        force: true,
        operation: 'tests/e2e/dev-preflight-cli.test.ts:cleanup',
      });
    }

    expect(output).toContain('Instar dev preflight');
    expect(output).toContain('fixture lint ran');
    expect(output).toContain('fixture vitest ran run tests/unit/capabilities-discoverability.test.ts tests/unit/CapabilityIndex.test.ts');
    expect(output).toContain('fixture ledger check ran --preflight');
    expect(output).toContain('Preflight complete: no blocking failures.');
  });
});
