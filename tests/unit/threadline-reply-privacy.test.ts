import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { packagedThreadlineReplyRelayTemplate, PRIOR_SHIPPED_THREADLINE_REPLY_SHA256 } from '../../src/core/ThreadlineReplyRelayInstaller.js';

describe('Threadline reply privacy', () => {
  let dir: string;
  const sample = 'fixture-session-value';
  const text = 'private fixture "quoted" \\ tab\t\nsecond line ✓';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'threadline-reply-'));
    fs.writeFileSync(path.join(dir, 'reply.sh'), packagedThreadlineReplyRelayTemplate()!);
    // Stand in for curl. Only synthetic requests reach this process.
    fs.writeFileSync(path.join(dir, 'curl'), `#!/bin/bash
printf '%s\\n' "$@" > args
printf '%s' "\${INSTAR_AUTH_TOKEN-}" > inherited
cat > headers
while [ "$#" -gt 0 ]; do
  case "$1" in
    --data-binary) shift; cat "\${1#@}" > body ;;
    -d) shift; printf '%s' "$1" > body ;;
  esac
  shift
done
printf '{}\\n%s' "$CODE"
`, { mode: 0o755 });
  });
  afterEach(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline-reply-privacy.test.ts' }));

  function run(args: string[], input = '', token = sample, code = '200', agent = 'example') {
    return spawnSync('/bin/bash', ['-x', 'reply.sh', ...args], {
      cwd: dir, input, encoding: 'utf8', timeout: 8000,
      env: { PATH: dir + ':/usr/bin:/bin', INSTAR_AUTH_TOKEN: token, INSTAR_AGENT_ID: agent, CODE: code },
    });
  }
  const read = (name: string) => fs.readFileSync(path.join(dir, name), 'utf8');

  it('delivers the original text and headers without passing them as client arguments', () => {
    const result = run(['--thread', 'sample-thread'], text);
    expect(result.status).toBe(0);
    expect(read('args')).not.toContain(sample);
    expect(read('args')).not.toContain('private fixture');
    expect(read('inherited')).toBe('');
    expect(read('headers')).toContain('Authorization: Bearer ' + sample + '\n');
    expect(read('headers')).toContain('X-Instar-AgentId: example\n');
    expect(JSON.parse(read('body'))).toEqual({ threadId: 'sample-thread', text });
    expect(result.stdout + result.stderr).not.toContain(sample);
    expect(result.stdout + result.stderr).not.toContain('private fixture');
  });

  it('keeps acknowledgement references and summary intact', () => {
    expect(run(['--ack', 'ref-one', '--ack', 'ref-two', text]).status).toBe(0);
    expect(JSON.parse(read('body'))).toEqual({ ackRefs: ['ref-one', 'ref-two'], summary: text });
    expect(read('args')).not.toContain('ref-one');
  });

  it('does not substitute a different credential when the session has none', () => {
    const result = run(['hello'], '', '', '403', '');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('HTTP 403');
    expect(read('headers')).toBe('');
  });

  it.each(['\r', '\n'])('refuses a line break in either header before sending (%j)', (separator) => {
    for (const [token, agent] of [[sample + separator, 'example'], [sample, 'example' + separator]]) {
      const result = run(['hello'], '', token, '200', agent);
      expect(result.status).toBe(1);
      expect(result.stderr).not.toContain(sample);
      expect(fs.existsSync(path.join(dir, 'args'))).toBe(false);
    }
  });

  it('recognizes the previous shipped helper for upgrades', () => {
    expect(PRIOR_SHIPPED_THREADLINE_REPLY_SHA256.has('2c24fd497c4e98488e1a120909b4d4330d2aab79672e33077de2f73acfb9ea93')).toBe(true);
  });
});
