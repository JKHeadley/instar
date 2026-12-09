// The watchdog runs under set -e, so `x=$(cmd)` with a failing cmd ends the whole run before a
// following `rc=$?`. On the Mini (9 Dec 2026) one launcher's failed bind probe ended every run,
// leaving the launchers after it unchecked. Exit codes are captured as `x=$(cmd) || rc=$?`.
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WATCHDOG = path.resolve(__dirname, '..', '..', 'src', 'templates', 'scripts', 'instar-watchdog.sh');

describe('watchdog: a failing command never ends the run', () => {
  it('has no capture followed by a bare $? on the next line', () => {
    const lines = fs.readFileSync(WATCHDOG, 'utf-8').split('\n');
    const bad = lines.filter((l, i) => i > 0 && /^\s*\w+=\$\?\s*$/.test(l)
      && /^\s*(local\s+)?\w+=\$\(/.test(lines[i - 1]) && !lines[i - 1].includes('||'));
    expect(bad).toEqual([]);
  });

  it('under set -e the || form survives a failing command and the bare form does not', () => {
    const run = (body: string) => spawnSync('bash', ['-c', `set -euo pipefail\nf() { return 2; }\n${body}\necho "after rc=$rc"`], { encoding: 'utf-8' }).stdout;
    expect(run('rc=0\nx=$(f) || rc=$?')).toContain('after rc=2');
    expect(run('x=$(f)\nrc=$?')).not.toContain('after');
  });

  it('logs a completion line on every run, healthy ones included', () => {
    expect(fs.readFileSync(WATCHDOG, 'utf-8')).toMatch(/\nelse\n(\s*#.*\n)*\s*log "Watchdog complete: \$checked checked, all healthy"/);
  });
});
