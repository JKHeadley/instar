/**
 * Rule 119 at the merge funnel: the real script as a process, with a fake `gh`.
 * A PR touching the registry stops until its body names a real counterpart or a
 * stated none; a PR touching neither book is not affected.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const SCRIPT = path.resolve('scripts/safe-merge.mjs');
const HEAD = 'a'.repeat(40);

describe('safe-merge — constitution counterpart', () => {
  let dir: string;
  let log: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-merge-pairing-'));
    log = path.join(dir, 'gh-calls.log');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/safe-merge-constitution-counterpart.test.ts' });
  });

  function run(body: string, files: string[], { counterpartFails = '', filesFail = 0, deadlineMs = 1_000 } = {}) {
    const q = (o: unknown) => JSON.stringify(o);
    const view = q({ state: 'OPEN', mergedAt: null, headRefOid: HEAD, baseRefName: 'main', reviewDecision: '', isDraft: false, author: { login: 'EchoOfDawn' }, isCrossRepository: false });
    const script = `#!/bin/sh
echo "$*" >> "${log}"
case "$*" in
  "pr view"*) echo '${view}' ;;
  "pr checks"*) echo '[]' ;;
  "api --paginate --slurp repos/JKHeadley/instar-2/pulls/190/files"*) echo '[[{"filename":"docs/01-the-rules.md"}]]' ;;
  "api --paginate --slurp repos/JKHeadley/instar/pulls/"*"/files"*)
    echo x >> "${dir}/file-reads"
    if [ "$(wc -l < "${dir}/file-reads")" -le ${filesFail} ]; then echo 'net/http: TLS handshake timeout' >&2; exit 1; fi
    echo '[${q(files.map((filename) => ({ filename })))}]' ;;
  "api repos/JKHeadley/instar-2/pulls/190") ${counterpartFails ? `echo '${counterpartFails}' >&2; exit 1` : `echo '${q({ state: 'open', merged_at: null, base: { ref: 'main' }, body: '' })}'`} ;;
  "api repos/JKHeadley/instar/pulls/"*) cat "${dir}/pr.json" ;;
  *) echo '[]' ;;
esac
`;
    fs.writeFileSync(path.join(dir, 'pr.json'), q({ state: 'open', merged_at: null, base: { ref: 'main' }, body }));
    writeStandInScript(path.join(dir, 'gh'), script);
    const r = spawnSync(process.execPath, [SCRIPT, '2700', '--auto', '--squash', '--repo', 'JKHeadley/instar', '--deadline-ms', String(deadlineMs)], {
      encoding: 'utf-8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
      timeout: 30_000,
    });
    const line = (r.stdout ?? '').split('\n').filter((l) => l.startsWith('safe-merge-result: ')).pop() ?? '';
    const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf-8') : '';
    const fileReads = calls.split('\n').filter((l) => l.includes('/instar/pulls/2700/files')).length;
    return { r, calls, fileReads, result: line ? JSON.parse(line.slice('safe-merge-result: '.length)) : null };
  }

  it('a registry change with no line is refused, says how to clear it, and never merges', () => {
    const { r, result, calls } = run('A change.', ['docs/STANDARDS-REGISTRY.md']);
    expect(r.status).toBe(1);
    expect(result.result).toBe('refused:constitution-counterpart');
    expect(r.stderr).toContain('Constitution counterpart:');
    expect(calls).not.toContain('pr merge');
  });

  it('a named counterpart that is real gets past this check', () => {
    const { result } = run('Constitution counterpart: JKHeadley/instar-2#190', ['docs/STANDARDS-REGISTRY.md']);
    expect(result?.result).not.toBe('refused:constitution-counterpart');
  });

  it('a counterpart that cannot be read is a failed read, not a missing line, and never passes', () => {
    const { r, result, calls } = run('Constitution counterpart: JKHeadley/instar-2#190', ['docs/STANDARDS-REGISTRY.md'], { counterpartFails: 'down' });
    expect(r.status).toBe(2);
    expect(result.result).toBe('error:counterpart-unreadable');
    expect(result.state).toBe('unknown');
    expect(r.stderr).toContain('Retry; nothing about the PR needs changing.');
    expect(r.stderr).not.toContain('Add one line');
    expect(calls).not.toContain('pr merge');
  });

  it('a counterpart that does not exist is a definite answer and stays a refusal, without a second read', () => {
    const { r, result, calls } = run('Constitution counterpart: JKHeadley/instar-2#190', ['docs/STANDARDS-REGISTRY.md'], { counterpartFails: 'gh: Not Found (HTTP 404)', deadlineMs: 60_000 });
    expect(r.status).toBe(1);
    expect(result.result).toBe('refused:constitution-counterpart');
    expect(calls.split('\n').filter((l) => l === 'api repos/JKHeadley/instar-2/pulls/190')).toHaveLength(1);
    expect(calls).not.toContain('pr merge');
  });

  it('a file list that keeps failing to load is a failed read and asks for no line; a 1 s deadline allows no wait', () => {
    const { r, result, calls, fileReads } = run('A change.', ['src/a.ts'], { filesFail: 99 });
    expect(r.status).toBe(2);
    expect(result.result).toBe('error:counterpart-unreadable');
    expect(result.state).toBe('unread');
    expect(r.stderr).toContain('Retry; nothing about the PR needs changing.');
    expect(r.stderr).not.toContain('Add one line');
    expect(fileReads).toBe(1);
    expect(calls).not.toContain('pr merge');
  });

  it('a file list that fails once is read again after the short wait, and the merge step goes on', () => {
    const { result, calls, fileReads } = run('A change.', ['src/a.ts'], { filesFail: 1, deadlineMs: 60_000 });
    expect(fileReads).toBeGreaterThanOrEqual(2);
    expect(result.result).not.toBe('error:counterpart-unreadable');
    expect(result.result).not.toBe('refused:constitution-counterpart');
    expect(calls).not.toContain('pr merge');
  }, 60_000);

  it('a stated none gets past this check', () => {
    const { result } = run('Constitution counterpart: none: a code path moved', ['docs/STANDARDS-REGISTRY.md']);
    expect(result?.result).not.toBe('refused:constitution-counterpart');
  });

  it('a PR touching no book is not affected', () => {
    const { result } = run('A change.', ['src/a.ts']);
    expect(result?.result).not.toBe('refused:constitution-counterpart');
  });
});
