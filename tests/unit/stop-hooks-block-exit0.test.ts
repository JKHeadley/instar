/**
 * Chief fe2013e8 (CMT-3581): response-review.js and claim-intercept-response.js wrote their block
 * decision to stdout and exited 2. Claude Code and Codex read a JSON decision only on exit 0; on
 * exit 2 they read stderr, which was empty, so the reason never reached the session (Codex:
 * "Stop hook exited with code 2 but did not write a continuation prompt to stderr"). Both now exit
 * 0 after the JSON. The harm to rule out is a block turning into a let-through: each test shows the
 * hook still emits the block decision in the same case, and lets through in the passing case.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const made: string[] = [];
afterAll(() => { for (const d of made) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/stop-hooks-block-exit0.test.ts' }); });

function home() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-exit0-'));
  made.push(dir);
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 4042, responseReview: { enabled: true } }));
  const migrator = new PostUpdateMigrator({ projectDir: dir, stateDir, port: 4042, projectName: 'test', hasTelegram: false });
  return { dir, migrator };
}

const LONG = 'This is a finished turn long enough for the response review to look at it.';

/** Runs response-review with a stand-in server that answers `verdict`. */
function runReview(verdict: object) {
  const { dir, migrator } = home();
  const hook = path.join(dir, 'response-review.mjs');
  fs.writeFileSync(hook, migrator.getHookContent('response-review'));
  const bootstrap = `globalThis.fetch = async () => new Response(${JSON.stringify(JSON.stringify(verdict))}, { status: 200 });
    await import(${JSON.stringify(pathToFileURL(hook).href)});`;
  return spawnSync(process.execPath, ['--input-type=module', '-e', bootstrap], {
    input: JSON.stringify({ last_assistant_message: LONG }), encoding: 'utf8', timeout: 15000,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir, INSTAR_AUTH_TOKEN: 'test-token', INSTAR_TELEGRAM_TOPIC: '' },
  });
}

describe('response-review blocks on exit 0', () => {
  it('a failed review still blocks: the decision and reason are on stdout and the exit is 0', () => {
    const r = runReview({ pass: false, feedback: 'Name the source of that claim.' });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ decision: 'block', reason: 'Name the source of that claim.' });
  });

  it('a passing review lets the turn end with no decision', () => {
    const r = runReview({ pass: true });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toBe('');
  });
});

describe('claim-intercept-response blocks on exit 0', () => {
  it('the block path writes the decision, waits for the write, then exits 0; no exit 2 remains', () => {
    const { migrator } = home();
    const text = migrator.getHookContent('claim-intercept-response');
    expect(text).toContain("process.stdout.write(JSON.stringify({ decision: 'block', reason: reason }), () => process.exit(0));");
    expect(text).not.toContain('process.exit(2)');
  });
});

describe('existing agents receive the new hook files on update', () => {
  it('migrate() rewrites both hooks with the exit-0 block over an old copy', () => {
    const { dir, migrator } = home();
    const hooksDir = path.join(dir, '.instar', 'hooks', 'instar');
    fs.mkdirSync(hooksDir, { recursive: true });
    for (const f of ['response-review.js', 'claim-intercept-response.js']) fs.writeFileSync(path.join(hooksDir, f), '// old\nprocess.exit(2);\n');
    migrator.migrate();
    for (const f of ['response-review.js', 'claim-intercept-response.js']) {
      const text = fs.readFileSync(path.join(hooksDir, f), 'utf8');
      expect(text).toContain('() => process.exit(0));');
      expect(text).not.toContain('process.exit(2)');
    }
  });
});
