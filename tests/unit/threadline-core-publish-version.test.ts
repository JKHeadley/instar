/**
 * The threadline-core publish job counts on from npm's number when main is behind it, so a version
 * commit that lost the race to another landing cannot break the next publish.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { load } from 'js-yaml';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

type Step = { name?: string; run?: string };
const workflow = load(
  fs.readFileSync(path.resolve(__dirname, '../../.github/workflows/publish-threadline-core.yml'), 'utf8'),
) as { jobs: { publish: { steps: Step[] } } };
const chooseStep = workflow.jobs.publish.steps.find((step) => step.name === 'Check if version changed')?.run ?? 'exit 99';

/** Answers `view` with the registry's number and `version` the way npm does, on ./package.json. */
const NPM = `#!/bin/sh
if [ "$1" = view ]; then
  [ -n "$REGISTRY" ] || exit 1
  echo "$REGISTRY"; exit 0
fi
[ "$1" = version ] || exit 98
case "$2" in
  patch) old=$(sed 's/.*"version":"\\([^"]*\\)".*/\\1/' package.json); new="\${old%.*}.$((\${old##*.} + 1))" ;;
  *) new="$2" ;;
esac
printf '{"version":"%s"}' "$new" > package.json
`;

describe('threadline-core publish job', () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) {
      SafeFsExecutor.safeRmSync(folder, { recursive: true, force: true, operation: 'threadline-core-publish-version test cleanup' });
    }
  });

  function chooseVersion(main: string, registry: string) {
    const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tlc-publish-')));
    folders.push(folder);
    fs.writeFileSync(path.join(folder, 'npm'), NPM, { mode: 0o755 });
    fs.writeFileSync(path.join(folder, 'package.json'), `{"version":"${main}"}`);
    fs.writeFileSync(path.join(folder, 'output'), '');
    const result = spawnSync('bash', ['-e', '-c', chooseStep], {
      cwd: folder,
      encoding: 'utf8',
      env: {
        PATH: `${folder}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
        REGISTRY: registry,
        GITHUB_OUTPUT: path.join(folder, 'output'),
      },
      timeout: 20_000,
    });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    return fs.readFileSync(path.join(folder, 'output'), 'utf8').trim().split('\n');
  }

  it.each([
    ['main is one behind npm', '0.1.2', '0.1.3', '0.1.4'],
    ['main and npm agree', '0.1.2', '0.1.2', '0.1.3'],
    ['numbers are compared as numbers', '0.1.9', '0.1.10', '0.1.11'],
  ])('publishes the next free number when %s', (_case, main, registry, next) => {
    expect(chooseVersion(main, registry)).toEqual(['bumped=true', `version=${next}`]);
  }, 30_000);

  it.each([
    ['main was raised by hand', '0.2.0', '0.1.10'],
    ['npm does not answer', '0.1.2', ''],
  ])('publishes the number main states when %s', (_case, main, registry) => {
    expect(chooseVersion(main, registry)).toEqual(['bumped=false', `version=${main}`]);
  }, 30_000);
});
