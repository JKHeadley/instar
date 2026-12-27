// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const SOURCE = path.join(process.cwd(), 'skills', 'spec-converge', 'scripts', 'cross-model-review.mjs');

describe('cross-model-review.mjs --all / --record rules', () => {
  let home: string;
  let DRIVER: string;
  beforeAll(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'design-driver-'));
    DRIVER = path.join(home, 'skills/spec-converge/scripts/cross-model-review.mjs');
    fs.mkdirSync(path.dirname(DRIVER), { recursive: true });
    fs.copyFileSync(SOURCE, DRIVER);
    fs.mkdirSync(path.join(home, 'skills/spec-converge/templates'));
    fs.writeFileSync(path.join(home, 'skills/spec-converge/templates/reviewer-cross-model.md'), 'Read');
    fs.writeFileSync(path.join(home, 'package.json'), JSON.stringify({ name: 'instar', type: 'module' }));
    const core = path.join(home, 'dist/core');
    fs.mkdirSync(core, { recursive: true });
    fs.writeFileSync(path.join(core, 'crossModelReviewer.js'), 'export const assembleReviewerPrompt = () => ({});');
    fs.writeFileSync(path.join(core, 'designReviewRecord.js'), "export const designFingerprint = () => 'f'.repeat(64);");
    fs.writeFileSync(path.join(core, 'designReviewRun.js'), `
      if (process.env.STUB_SERVER) globalThis.fetch = async (url, options) => {
        const r = JSON.parse(options.body);
        const recorded = url.endsWith('/design/review/runs') && options.method === 'POST'
          && r.framework === 'codex-cli' && r.sessionId === 'example'
          && options.headers['X-Instar-Session-Id'] === r.sessionId && r.reviewerHome === process.env.CODEX_HOME
          && (!process.env.EXPECT_BEARER || options.headers.Authorization === 'Bearer ' + process.env.EXPECT_BEARER)
          && !('account' in r) && !('answers' in r) && r.fingerprint === 'f'.repeat(64);
        return {status: 201, json: async () => ({recorded})};
      };
      export async function runRecordedDesignReview({ framework }) {
        return {runId:'a'.repeat(32), passes:[], answers:{framework, verdict:'CLEAN'}};
      }`);
    fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
    fs.writeFileSync(path.join(home, '.instar', 'config.json'), '{}');
    fs.writeFileSync(path.join(home, 'plan.md'), '# Plan\n\nText.\n');
  });
  afterAll(() => SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/integration/design-review-driver.test.ts' }));

  const run = (args: string[], env: Record<string, string | undefined> = {}) => {
    const e: Record<string, string> = {};
    for (const [k, v] of Object.entries({ INSTAR_SERVER_URL: 'http://127.0.0.1:1', INSTAR_AUTH_TOKEN: 'synthetic', INSTAR_SESSION_ID: 'example', INSTAR_FRAMEWORK: 'codex-cli', ...env })) if (v !== undefined) e[k] = v;
    return spawnSync(process.execPath, [DRIVER, ...args], { cwd: home, env: e, encoding: 'utf-8', timeout: 60_000 });
  };

  it('--record is refused without --all', () => {
    const r = run(['--spec', 'plan.md', '--record']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('--record is accepted only together with --all');
  });

  it('--all refuses a hand-picked --family', () => {
    const r = run(['--spec', 'plan.md', '--all', '--family', 'codex-cli']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('without --family');
  });

  const args = ['--spec', 'plan.md', '--all', '--record'];
  it('refuses an explicitly empty credential before review', () => {
    const r = run(args, { INSTAR_AUTH_TOKEN: '' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('cannot record');
  });

  it('posts the session ID, inherited home and fingerprint without claiming an account', () => {
    const r = run(args, { STUB_SERVER: 'yes', CODEX_HOME: home });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).recorded).toBe(true);
  });

  it('without a session token, reports with the one secret-get gives through its private pipe', () => {
    const getter = path.join(home, '.instar', 'scripts', 'secret-get.mjs');
    fs.mkdirSync(path.dirname(getter), { recursive: true });
    fs.writeFileSync(getter, "import fs from 'node:fs'; if (process.argv.slice(2).join(' ') !== 'authToken --pipe-fd3') process.exit(2); fs.writeSync(3, 'invented-vault-token');\n");
    const r = run(args, { STUB_SERVER: 'yes', CODEX_HOME: home, INSTAR_AUTH_TOKEN: undefined, EXPECT_BEARER: 'invented-vault-token' });
    SafeFsExecutor.safeRmSync(path.dirname(getter), { recursive: true, force: true, operation: 'tests/integration/design-review-driver.test.ts:getter' });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout).recorded).toBe(true);
  });

  it.each([['absent session', ''], ['unreachable server', 'example']])('keeps answers without spooling for %s', (_, id) => {
    const r = run(args, { INSTAR_SESSION_ID: id });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toMatchObject({ recorded: false, answers: { framework: 'codex-cli', verdict: 'CLEAN' } });
    expect(r.stderr.trim().split('\n')).toHaveLength(1);
    expect(r.stderr).toContain(id ? 'not recorded because the server' : 'not recorded because the session');
    expect(fs.readdirSync(path.join(home, '.instar'))).toEqual(['config.json']);
  });
});
