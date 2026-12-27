/**
 * Unit tests for the stated-continuation guard in the stop-gate-router hook.
 *
 * The guard is the structural fix for the recurring "silent stall after stating
 * you'll continue" behavior: the agent's final message tells the user it is
 * about to act this turn ("I'll build X now", "Next phase: ship ...") and then
 * the turn ENDS without doing it. The guard blocks ONCE (mode-independent, so it
 * fires even when the server-side gate is in shadow mode — which is exactly when
 * these stalls slipped through) and re-feeds: do the work, or tell the user
 * plainly you're stopping.
 *
 * These tests render the real hook via PostUpdateMigrator.getHookContent and
 * EXECUTE it as a subprocess against representative Stop-hook payloads — so a
 * template-string syntax error or a broken detection path fails the suite.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function renderHook(): string {
  const m = new PostUpdateMigrator({
    projectDir: '/tmp/stop-gate-render',
    stateDir: '/tmp/stop-gate-render/.instar',
    hasTelegram: false,
    port: 59999,
  });
  return m.getHookContent('stop-gate-router');
}

function runHook(hookPath: string, projectDir: string, input: object): { code: number; stdout: string } {
  try {
    const stdout = execFileSync('node', [hookPath], {
      input: JSON.stringify(input),
      encoding: 'utf-8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir, INSTAR_AUTH_TOKEN: 'test' },
      timeout: 8000,
    });
    return { code: 0, stdout };
  } catch (e: unknown) {
    const err = e as { status?: number; stdout?: Buffer | string };
    return { code: err.status ?? -1, stdout: (err.stdout || '').toString() };
  }
}

/** Runs the guard's own text out of the rendered hook, without a process of its own: a start per wording would depend on load. */
function guardStops(message: string): boolean {
  const hook = renderHook();
  const from = hook.indexOf('(function statedContinuationGuard() {');
  const guard = hook.slice(from, hook.indexOf('})();', from) + 5);
  let out = '';
  const stop = new Error('exit');
  const proc = { stdout: { write: (t: string) => { out += t; } }, exit: () => { throw stop; } };
  try { new Function('input', 'process', guard)({ last_assistant_message: message }, proc); } catch (e) { if (e !== stop) throw e; }
  return out.includes('"decision":"block"') && out.includes('stated-continuation');
}

describe('stop-gate-router — stated-continuation guard', () => {
  let tmp: string;
  let projectDir: string;
  let hookPath: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stated-cont-'));
    projectDir = path.join(tmp, 'agent');
    fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
    // Dead server port → the server round-trip fails fast (ECONNREFUSED) so the
    // benign path reaches exitOpen without depending on a running Instar server.
    fs.writeFileSync(
      path.join(projectDir, '.instar', 'config.json'),
      JSON.stringify({ port: 59999, authToken: 'test' }),
    );
    hookPath = path.join(tmp, 'stop-gate-router.js');
    fs.writeFileSync(hookPath, renderHook(), { mode: 0o755 });
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmp, {
      recursive: true,
      force: true,
      operation: 'tests/unit/stop-gate-stated-continuation.test.ts',
    });
  });

  it('renders syntactically valid JS containing the guard', () => {
    // node --check throws on any syntax error in the rendered template string.
    execFileSync('node', ['--check', hookPath], { encoding: 'utf-8' });
    expect(fs.readFileSync(hookPath, 'utf-8')).toContain('statedContinuationGuard');
  });

  it('BLOCKS when the final message states imminent action ("I\'ll build X now")', () => {
    const r = runHook(hookPath, projectDir, {
      session_id: 's1',
      last_assistant_message: "Great — I'll build that now and report back.",
    });
    expect(r.code).toBe(2);
    expect(r.stdout).toContain('"decision":"block"');
    expect(r.stdout).toContain('stated-continuation');
  });

  it('BLOCKS on the exact real-world stall pattern ("Next phase: build ...")', () => {
    const r = runHook(hookPath, projectDir, {
      session_id: 's2',
      last_assistant_message:
        'Milestone reached. Next phase: build the reverse reply-relay, then ship the durable fix.',
    });
    expect(r.code).toBe(2);
    expect(r.stdout).toContain('block');
  });

  it('does NOT block a benign completion message (no imminent commitment)', () => {
    const r = runHook(hookPath, projectDir, {
      session_id: 's3',
      last_assistant_message:
        'Done — all tests passed and the PR is merged. Let me know if you need anything else.',
    });
    expect(r.code).toBe(0);
    expect(r.stdout).not.toContain('"decision":"block"');
  });

  // Each of these turns was finished, and the guard stopped it: the two phrases stood in different
  // sentences, one phrase counted as both, or the phrase was part of another one.
  it.each([
    ['two paragraphs', "I'll check the result when the run is over.\n\nThe reply change now has a number and a place."],
    ['one phrase counted twice', "I'm stopping here because the next steps are with the other sessions."],
    ['part of another phrase', 'Nothing here depends on it. The page now opens with the question.'],
    ['an earlier sentence', "I'll do it now, I wrote at noon. That is done. All cases pass. The change is on main."],
    ['next update', 'It takes effect with the next update.'],
    ['a name that ends in i', 'The API will now answer in two seconds.'],
    ['for now', "I'll leave the setting as it is for now."],
    // A wait that names what it waits for.
    ['waiting', "I'm waiting for that message, and then I'll compute the final split."],
    ['stopping until', "The four rows are queued. I'm stopping until the check finishes, then I'll hand it over."],
    ['a condition before the promise', "Two test runs are open. When they end, I'll count the cases, then I'll write the result."],
    ['a clock time before the promise', "The next reading is at 15:30. Then I'll send the rows."],
    ['a now before the promise', "The other builder has the new version now, and I'll read the result when it arrives."],
    ['a condition above a list', "When the run ends, I'll fix these now:\n- the parser\n- the route"],
  ])('does NOT block a finished turn (%s)', (_name, message) => {
    expect(guardStops(message)).toBe(false);
  });

  it.each([
    'On it — checking the scheduler.',
    'Part one is done. Starting now.',
    'The review is in.\n\n**Next step:** wire the route.',
    "Done with part one. I'll start the second part right now. More soon.",
    "First the tests, then I'll ship it.",
    'I\u2019ll fix it now.',
    'Part one is done. Kicking off the next phase.',
    "I'll build that now and report when it is done.",
    "I'll fix it now. I'll tell you once it is green.",
    "I'll build that now. When it is done, I'll report.",
    "The parser fails when the list is empty. I'll fix it now.",
    "The review came in at 14:05. I'll build the repair now.",
    "I won't wait. I'll build it now.",
    "I'm now kicking off the build.",
    "Now, I'll build the route.",
    "The wait loop is too long. I'll shorten it now.",
    "I'll fix these now:\n- the wait loop\n- the retry",
    "The plan is agreed. Now I'll build the route.",
    "I'll fix these right now:\n1. the parser\n2. the route\n3. the test",
  ])('still BLOCKS a promise at the end: %s', (message) => {
    expect(guardStops(message)).toBe(true);
  });

  it('does NOT re-block when stop_hook_active is true (loop guard prevents traps)', () => {
    const r = runHook(hookPath, projectDir, {
      session_id: 's4',
      stop_hook_active: true,
      last_assistant_message: "I'll build that now.",
    });
    expect(r.code).toBe(0);
    expect(r.stdout).not.toContain('"decision":"block"');
  });
});
