import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const code = 'npm error code E403';
const suspension = 'npm error 403 403 Forbidden - PUT https://registry.npmjs.org/instar - Your account has been temporarily suspended due to a recent security-sensitive action.';
const hint = 'docs/development-releases.md#npm-account-suspension';

it('wires the opt-in hint to the existing troubleshooting guide', () => {
  const workflow = readFileSync('.github/workflows/publish.yml', 'utf8');
  expect(workflow).toContain('INSTAR_NPM_RELEASE_TAG: fleet');
  expect(workflow).toContain('run: bash scripts/publish-npm-release.sh');
  expect(workflow).toContain('INSTAR_NPM_PUBLISH_HOLD_HINT: ${{ vars.INSTAR_NPM_PUBLISH_HOLD_HINT }}');
  expect(readFileSync('docs/development-releases.md', 'utf8')).toContain('## npm account suspension');
});

it.each([
  { name: 'disabled by default', enabled: '', output: [code, suspension], status: 1, showHint: false },
  { name: 'observed suspension', enabled: 'true', output: [code, suspension], status: 1, showHint: true },
  { name: 'unrelated forbidden response', enabled: 'true', output: [code, 'npm error 403 access denied'], status: 2, showHint: false },
  { name: 'suspension text without E403', enabled: 'true', output: [suspension], status: 1, showHint: false },
  { name: 'different package', enabled: 'true', output: [code, suspension.replace('/instar ', '/another-package ')], status: 1, showHint: false },
  { name: 'unavailable temporary log', enabled: 'true', output: ['no log'], status: 3, showHint: false },
  { name: 'successful publish', enabled: 'true', output: [code, suspension], status: 0, showHint: false },
])('publishes once and preserves npm status for $name', ({ name, enabled, output, status, showHint }) => {
  const bin = mkdtempSync(join(tmpdir(), 'npm-publish-hold-test-'));
  try {
    const calls = join(bin, 'calls');
    if (name === 'unavailable temporary log') writeStandInScript(join(bin, 'mktemp'), '#!/bin/bash\nexit 1\n');
    writeStandInScript(join(bin, 'npm'), [
      '#!/bin/bash',
      'printf "%s\\n" "$*" >> "$FAKE_NPM_CALLS"',
      'printf "%s\\n" "$FAKE_NPM_OUTPUT" >&2',
      'exit "$FAKE_NPM_STATUS"',
    ].join('\n'));

    const file = join(bin, 'instar-1.0.0.tgz');
    writeFileSync(file, 'x');
    const result = spawnSync('bash', ['scripts/publish-npm-release.sh', file], {
      encoding: 'utf8',
      timeout: waitDeadlineMs(5000),
      env: {
        ...process.env,
        PATH: [bin, process.env.PATH].join(delimiter),
        INSTAR_NPM_RELEASE_TAG: 'fleet',
        INSTAR_NPM_PUBLISH_HOLD_HINT: enabled,
        FAKE_NPM_CALLS: calls,
        FAKE_NPM_OUTPUT: output.join('\n'),
        FAKE_NPM_STATUS: String(status),
      },
    });

    expect(result.status).toBe(status);
    expect(readFileSync(calls, 'utf8')).toBe(`publish ${file} --provenance --access public --tag fleet\n`);
    expect(result.stdout + result.stderr).toContain(output.join('\n'));
    expect(result.stderr.split(hint)).toHaveLength(showHint ? 2 : 1);
  } finally {
    SafeFsExecutor.safeRmSync(bin, { recursive: true, force: true, operation: 'npm publish hold test cleanup' });
  }
});

describe('when the release was not packed', () => {
  const script = resolve('scripts/publish-npm-release.sh');
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'npm-publish-folder-test-')); });
  afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'npm publish folder test cleanup' }); });
  const publish = (file: string, env: NodeJS.ProcessEnv) => spawnSync('bash', [script, file], {
    cwd: dir, encoding: 'utf8', timeout: waitDeadlineMs(20_000), env: { ...process.env, INSTAR_NPM_RELEASE_TAG: 'fleet', ...env },
  });
  const standIn = (enabled: string) => {
    writeStandInScript(join(dir, 'npm'), '#!/bin/bash\nprintf "%s\\n" "$*" >> "$FAKE_NPM_CALLS"\nexit "${FAKE_NPM_STATUS:-0}"\n');
    return { PATH: [dir, process.env.PATH].join(delimiter), FAKE_NPM_CALLS: join(dir, 'calls'), INSTAR_NPM_PUBLISH_HOLD_HINT: enabled };
  };

  it.each(['', 'true'])('publishes the folder with the command of before, once, and warns by name (hold hint "%s")', (enabled) => {
    const done = publish('', standIn(enabled));
    expect(done.status, done.stderr).toBe(0);
    expect(readFileSync(join(dir, 'calls'), 'utf8')).toBe('publish --provenance --access public --tag fleet\n');
    expect(done.stdout).toContain('::warning title=Release not packed once::');
  });

  it('never tries the folder after npm refused the packed file, and stops when a named file is missing or empty', () => {
    const env = standIn('true');
    writeFileSync(join(dir, 'made.tgz'), 'x');
    expect(publish(join(dir, 'made.tgz'), { ...env, FAKE_NPM_STATUS: '1' }).status).toBe(1);
    expect(readFileSync(join(dir, 'calls'), 'utf8')).toBe(`publish ${join(dir, 'made.tgz')} --provenance --access public --tag fleet\n`);
    writeFileSync(join(dir, 'empty.tgz'), '');
    for (const name of ['empty.tgz', 'missing.tgz']) {
      const done = publish(join(dir, name), { ...env, FAKE_NPM_CALLS: join(dir, 'none') });
      expect(done.status).toBe(1);
      expect(done.stderr).toContain('::error title=Packed release is missing::');
    }
    expect(existsSync(join(dir, 'none'))).toBe(false);
  });

  it('the real npm publishes nothing from the folder when prepublishOnly is red', () => {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'made-up', version: '1.0.0', scripts: { prepublishOnly: 'echo the-checks-ran; exit 7' } }));
    const done = publish('', { INSTAR_NPM_PUBLISH_HOLD_HINT: '', npm_config_registry: 'http://127.0.0.1:9/', npm_config_cache: join(dir, 'cache'), npm_config_provenance: 'false' });
    expect(done.stdout + done.stderr).toContain('the-checks-ran');
    expect(done.stdout + done.stderr).not.toMatch(/ECONNREFUSED|ENEEDAUTH/);
    expect(done.status).toBe(7);
  });
});

it('refuses a missing fleet tag before contacting npm', () => {
  const result = spawnSync('/bin/bash', ['scripts/publish-npm-release.sh'], {
    encoding: 'utf8', env: { PATH: '/dev/null', INSTAR_NPM_RELEASE_TAG: '' },
  });
  expect(result.status).toBe(2);
  expect(result.stderr).toContain('fleet release tag');
});
