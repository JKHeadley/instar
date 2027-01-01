import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const linux = it.runIf(process.platform === 'linux');

for (const [scenario, title] of Object.entries({
  arguments: 'rejects owner arguments and unattended setup before writes',
  preflight: 'checks architecture, tools and both destination space thresholds',
  reuse: 'finds a compatible manager installation behind an old PATH entry',
  consent: 'leaves incomplete installations alone on refusal, blank input or interrupt',
  failure: 'discards interrupted and mismatched downloads before promotion',
  stop: 'names the installed folder on interruption immediately after the move',
  retry: 'uses the terminal through a pipe and reuses the promoted tools on retry',
})) {
  linux(title, () => {
    execFileSync('python3', ['-I', 'tests/fixtures/instar-linux.py', scenario], { timeout: 30_000 });
  }, 35_000);
}

linux('packs the Linux installer byte for byte under the published manifest', () => {
  // Keep the real pack rules while avoiding a second copy of the build tree.
  const cwd = mkdtempSync(join(tmpdir(), 'linux-pack-'));
  const script = 'scripts/instar-linux.sh';
  try {
    mkdirSync(join(cwd, 'scripts'));
    for (const file of ['package.json', script, '.npmignore', 'scripts/.npmignore', 'scripts/.gitignore']) {
      if (existsSync(file)) copyFileSync(file, join(cwd, file));
    }
    const pack = execFileSync('npm', ['pack', '--offline', '--ignore-scripts', '--json'], {
      cwd, timeout: 20_000, encoding: 'utf8',
    });
    const archive = JSON.parse(pack)[0].filename;
    const packed = execFileSync('tar', ['-xOzf', archive, 'package/' + script], { cwd, timeout: 20_000 });
    expect(packed).toEqual(readFileSync(script));
  } finally {
    SafeFsExecutor.safeRmSync(cwd, { recursive: true, force: true, operation: 'tests/instar-linux' });
  }
}, 45_000);
