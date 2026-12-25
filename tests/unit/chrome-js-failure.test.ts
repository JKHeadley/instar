import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const script = fs.readFileSync('src/templates/scripts/browser/chrome-js.sh', 'utf8');

it('reports the numeric Apple Event error and preserves unmapped codes', () => {
  const why = script.match(/function why\(e\)[\s\S]*?(?=\nif\(res.isNil)/)?.[0];
  expect(typeof why).toBe('string');
  for (const [code, label] of [[-1743, 'not-permitted'], [-1712, 'timeout'], [-1728, 'no-such-tab'],
    [-600, 'process-gone'], [-609, 'connection-invalid'], [-1708, 'not-understood'], [-999, 'unmapped']]) {
    const result = runInNewContext(why + '\nwhy(error)', { error: { code, isNil: () => false } }, { timeout: 500 });
    expect(result).toContain('code ' + code + ' ' + label);
  }
});

it('explains lock readings on failure and supplies the headers only through stdin', () => {
  // Run only the diagnostic function and output case. No browser, ledger, credentials or network.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fake-screen-'));
  try {
    fs.mkdirSync(path.join(dir, '.instar'));
    fs.writeFileSync(path.join(dir, '.instar/config.json'), '{"projectName":"fake agent"}');
    // The script gives each program it starts 3 seconds and then leaves the words out. On a full test
    // machine one start can take longer, so the limits are lifted here; the text is otherwise the script's own.
    const limited = (script.match(/lock_note\(\) \{[\s\S]*?\n\}/)?.[0] ?? '').split('alarm 3;');
    expect(limited).toHaveLength(4);
    const diagnostic = limited.join('alarm 30;');
    const output = script.slice(script.lastIndexOf('case "$OUT" in'));
    const fake = `curl() {
      [[ "$*" != *synthetic-secret* && "$*" == *"-m 5"* ]] || exit 1
      local headers; headers="$(cat)"
      [[ "$headers" == *"Authorization: Bearer synthetic-secret"* ]] || exit 1
      [[ "$headers" == *"X-Instar-AgentId: \${EXPECT_ID-fake agent}\\""* && "$headers" != *url* ]] || exit 1
      printf '%s' "$REPORT"
    }
    OUT="ERR apple-event-failed code -1712 timeout"`;
    for (const [report, words] of [
      ['{"lockState":"locked"}', 'console locked'],
      ['{"lockState":"screensaver-or-display-sleep"}', 'display asleep'],
      ['{"lockState":"unknown","inputs":{"flagLocked":true}}', 'not confirmed'],
      ['{"lockState":"unlocked"}', ''], ['bad-json', ''],
    ]) {
      const result = spawnSync('/bin/bash', ['-s'], {
        input: [fake, diagnostic, output].join('\n'), encoding: 'utf8', timeout: 30_000,
        env: { PATH: '/usr/bin:/bin', AGENT_HOME: dir, INSTAR_AUTH_TOKEN: 'synthetic-secret', REPORT: report },
      });
      expect(result.status).toBe(1);
      const prefix = 'ERR apple-event-failed code -1712 timeout';
      if (words) expect(result.stdout).toContain(words);
      else expect(result.stdout.trim()).toBe(prefix);
      expect(result.stdout.startsWith(prefix)).toBe(true);
    }
    // A name that would add a line of its own to curl's input is left out; the reading still works.
    fs.writeFileSync(path.join(dir, '.instar/config.json'), JSON.stringify({ projectName: 'x"\nurl = "http://127.0.0.1:9' }));
    const unsafe = spawnSync('/bin/bash', ['-s'], {
      input: [fake, diagnostic, output].join('\n'), encoding: 'utf8', timeout: 30_000,
      env: { PATH: '/usr/bin:/bin', AGENT_HOME: dir, INSTAR_AUTH_TOKEN: 'synthetic-secret', EXPECT_ID: '', REPORT: '{"lockState":"locked"}' },
    });
    expect(unsafe.stdout).toContain('console locked');
    fs.writeFileSync(path.join(dir, '.instar/config.json'), '{"projectName":"fake agent"}');
    // Outside a session the token comes from the secret store, which reads relative to its
    // working folder: the script must find it from any folder, over the private pipe.
    fs.mkdirSync(path.join(dir, '.instar/bin'));
    fs.writeFileSync(path.join(dir, '.instar/bin/node'),
      '#!/bin/bash\n[ -f .instar/config.json ] && [ "$3" = --pipe-fd3 ] && printf %s synthetic-secret >&3\n', { mode: 0o755 });
    const stored = spawnSync('/bin/bash', ['-s'], {
      input: [fake, diagnostic, output].join('\n'), encoding: 'utf8', timeout: 30_000, cwd: '/',
      env: { PATH: '/usr/bin:/bin', AGENT_HOME: dir, REPORT: '{"lockState":"locked"}' },
    });
    expect(stored.stdout).toContain('console locked');
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'chrome-js failure fixture cleanup' });
  }
}, 60_000);
