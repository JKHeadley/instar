// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Attempt temp folders (`/private/tmp/fb-<hex>`, see shortAttemptTmpDir) sit outside every test's
 * own temp home, so nothing but their creator removes them. Measured 2026-12-08: 2,872 of them
 * under 3 days old on the Mac Studio, with free disk below the machine's refuse line. These tests
 * pin both owners: the executor removes an attempt's folder when the attempt ends (success and
 * failure), and the test harness removes the folders of attempts a test left open, and only those.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { RESULT_FILE } from '../../../src/feedback-factory/execute/executePolicy.js';
import { shortAttemptTmpDir, shortTmpRealRoot } from '../../../src/feedback-factory/execute/attemptFs.js';
import { createExecHarness, finishSessions, type ExecHarness } from '../../fixtures/feedbackExecuteHarness.js';

const harnesses: ExecHarness[] = [];
const foreign: string[] = [];
afterEach(() => {
  for (const h of harnesses.splice(0)) h.cleanup();
  for (const d of foreign.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'execute-attempt-tmp-cleanup.test.ts' });
});

async function harness(): Promise<ExecHarness> {
  const h = await createExecHarness();
  harnesses.push(h);
  return h;
}

async function startOne(h: ExecHarness, id = 'c1') {
  const initiativeId = await h.workItem(id);
  h.fixWith({ 'src/thing.ts': 'export const thing = 2;\n', 'tests/fix.test.ts': "import { it } from 'vitest';\nit('fixes it', () => {});\n" });
  await h.exec.tick();
  const row = h.execStore.latestFor(initiativeId)!;
  return { initiativeId, row, tmpDir: h.exec.attemptPaths(row).tmpDir };
}

describe('the executor removes an attempt temp folder when the attempt ends', () => {
  it('after success: the PR is open and the folder is gone', async () => {
    const h = await harness();
    const { initiativeId, tmpDir } = await startOne(h);
    expect(fs.existsSync(tmpDir)).toBe(true);
    finishSessions(h);
    h.now.value += 60_000;
    await h.exec.tick();
    expect(h.execStore.latestFor(initiativeId)).toMatchObject({ state: 'pr-open' });
    expect(fs.existsSync(tmpDir)).toBe(false);
  });

  it('after failure: the session gave up and the folder is gone', async () => {
    const h = await harness();
    const initiativeId = await h.workItem('c1');
    h.sessions.behavior.fn = (ws) => { fs.writeFileSync(path.join(ws, RESULT_FILE), JSON.stringify({ outcome: 'gave-up' })); };
    await h.exec.tick();
    const tmpDir = h.exec.attemptPaths(h.execStore.latestFor(initiativeId)!).tmpDir;
    expect(fs.existsSync(tmpDir)).toBe(true);
    finishSessions(h);
    h.now.value += 60_000;
    await h.exec.tick();
    expect(h.execStore.attemptsFor(initiativeId)[0]).toMatchObject({ state: 'failed', reason: 'gave-up' });
    expect(fs.existsSync(tmpDir)).toBe(false);
  });
});

describe('the test harness removes the temp folders of attempts it left open', () => {
  it('an attempt still running at cleanup (a test that ended or failed mid-attempt) loses its folder; a second cleanup is harmless', async () => {
    const h = await createExecHarness();
    const { row, tmpDir } = await startOne(h);
    expect(row.state).toBe('running');
    expect(fs.existsSync(tmpDir)).toBe(true);
    h.cleanup();
    expect(fs.existsSync(tmpDir)).toBe(false);
    expect(() => h.cleanup()).not.toThrow();
  });

  it('never removes a folder it did not make: another harness running the same item and an unrelated fb-* folder are kept', async () => {
    const a = await createExecHarness();
    const b = await harness();
    const mine = await startOne(a);
    const theirs = await startOne(b);
    expect(mine.tmpDir).not.toBe(theirs.tmpDir);
    const unrelated = shortAttemptTmpDir(mine.initiativeId, mine.row.attempt, shortTmpRealRoot(), '/some/other-agent-home');
    fs.mkdirSync(unrelated, { mode: 0o700 });
    foreign.push(unrelated);
    a.cleanup();
    expect(fs.existsSync(mine.tmpDir)).toBe(false);
    expect(fs.existsSync(theirs.tmpDir)).toBe(true);
    expect(fs.existsSync(unrelated)).toBe(true);
  });
});
