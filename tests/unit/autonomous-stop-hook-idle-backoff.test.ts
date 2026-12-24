// safe-git-allow: test-tmpdir-cleanup — afterEach removes per-test mkdtempSync tmpdir; SafeFsExecutor migration tracked separately.
/**
 * IDLE_BACKOFF — consecutive quick stops pace frame re-injection.
 *
 * Every block-decision the autonomous stop-hook emits re-feeds the FULL frame +
 * context to the model. When the session is idle/holding, stops arrive back-to-back
 * (~4s apart) and the loop re-injects thousands of tokens ~15×/min all night — the
 * 2026-06-06 rapid-idle-refire waste. The hook now measures the agent's ACTIVE time
 * since the last re-injection (gap = stop arrival − last resume; slept time never
 * counts) and sleeps on a tier schedule (3+ quick stops → T1, 6+ → T2, 10+ → T3)
 * before emitting the block. Real work makes the gap long and resets the counter.
 *
 * Verified here (executing the REAL hook against a temp working dir):
 *   (1) first stops never sleep; the sidecar counter rises across quick stops;
 *   (2) the 3rd consecutive quick stop engages T1 (measured wall-time);
 *   (3) a long gap (real work) resets the counter to zero — no sleep;
 *   (4) a NEW run (different started_at) resets a stale sidecar;
 *   (5) a new inbound message for the topic breaks the sleep early (responsiveness);
 *   (6) the emergency-stop flag appearing mid-sleep exits 0 + clears state;
 *   (7) INSTAR_HOOK_BACKOFF_MAX_SLEEP clamps the tier; DISABLE skips everything;
 *   (8) existing agents receive the paced hook via the IDLE_BACKOFF marker bump.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

const HOOK_REL = path.join('.claude', 'skills', 'autonomous', 'hooks', 'autonomous-stop-hook.sh');
const HOOK_PATH = path.join(process.cwd(), HOOK_REL);
const UUID_A = '04db2de7-8e82-4baf-9136-7a067bb2ec53';
const TOPIC = '13435';
const STARTED = '2026-06-06T10:00:00Z';

let tmp: string;

function stateFile(): string {
  return path.join(tmp, '.instar', 'autonomous', `${TOPIC}.local.md`);
}
function backoffFile(): string {
  return path.join(tmp, '.instar', 'autonomous', `${TOPIC}.local.backoff.json`);
}

function writeState(opts: { startedAt?: string } = {}) {
  fs.mkdirSync(path.join(tmp, '.instar', 'autonomous'), { recursive: true });
  fs.writeFileSync(stateFile(), `---
active: true
iteration: 1
session_id: "${UUID_A}"
goal: "idle-backoff test job"
duration_seconds: 0
started_at: "${opts.startedAt ?? STARTED}"
report_topic: "${TOPIC}"
report_channel: "telegram"
report_interval: "2h"
completion_promise: "DONE"
---

Keep working.
`);
}

function writeRegistry() {
  fs.writeFileSync(
    path.join(tmp, '.instar', 'topic-session-registry.json'),
    JSON.stringify({ topicToSession: { [TOPIC]: 'sess-A' }, topicToName: {} }),
  );
}

function writeSidecar(opts: { lastResumedAt: number; quickStops: number; runStartedAt?: string }) {
  fs.writeFileSync(backoffFile(), JSON.stringify({
    runStartedAt: opts.runStartedAt ?? STARTED,
    lastResumedAt: opts.lastResumedAt,
    quickStops: opts.quickStops,
    lastSleepSecs: 0,
  }));
}

function readSidecar(): { lastResumedAt: number; quickStops: number; lastSleepSecs: number; runStartedAt: string } {
  return JSON.parse(fs.readFileSync(backoffFile(), 'utf8'));
}

const FAST_ENV = {
  // 1s tiers + 1s polling keep the suite fast while exercising the real sleep path.
  INSTAR_HOOK_BACKOFF_T1: '2',
  INSTAR_HOOK_BACKOFF_T2: '3',
  INSTAR_HOOK_BACKOFF_T3: '4',
  INSTAR_HOOK_BACKOFF_POLL_SECS: '1',
  INSTAR_HOOK_BACKOFF_MAX_SLEEP: '10',
};

function runHook(extraEnv: Record<string, string> = {}): { decision: string | null; exitCode: number; elapsedMs: number } {
  const input = JSON.stringify({ session_id: UUID_A, transcript_path: '' });
  let stdout = '';
  let exitCode = 0;
  const t0 = Date.now();
  try {
    stdout = execFileSync('bash', [HOOK_PATH], {
      cwd: tmp,
      input,
      env: { ...process.env, INSTAR_HOOK_TMUX_SESSION: 'sess-A', ...FAST_ENV, ...extraEnv },
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (err: any) {
    exitCode = err.status ?? 1;
    stdout = err.stdout?.toString() ?? '';
  }
  const elapsedMs = Date.now() - t0;
  let decision: string | null = null;
  try { decision = JSON.parse(stdout.trim()).decision ?? null; } catch { /* allow-exit */ }
  return { decision, exitCode, elapsedMs };
}

function runHookWithSleepProbe(extraEnv: Record<string, string> = {}) {
  const binDir = path.join(tmp, 'bin');
  const callsFile = path.join(tmp, 'sleep-calls');
  fs.mkdirSync(binDir, { recursive: true });
  const sleepScript = path.join(binDir, 'sleep');
  fs.writeFileSync(sleepScript, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$INSTAR_TEST_SLEEP_CALLS"\nexec /bin/sleep "$@"\n');
  fs.chmodSync(sleepScript, 0o755);
  const result = runHook({ PATH: `${binDir}${path.delimiter}${process.env.PATH ?? '/usr/bin:/bin'}`, INSTAR_TEST_SLEEP_CALLS: callsFile, ...extraEnv });
  const sleepCalls = fs.existsSync(callsFile) ? fs.readFileSync(callsFile, 'utf8').trim().split('\n') : [];
  return { ...result, sleepCalls };
}

function runHookAsync(extraEnv: Record<string, string> = {}): Promise<{ exitCode: number; elapsedMs: number }> {
  const input = JSON.stringify({ session_id: UUID_A, transcript_path: '' });
  const t0 = Date.now();
  return new Promise((resolve) => {
    const child = execFile('bash', [HOOK_PATH], {
      cwd: tmp,
      env: { ...process.env, INSTAR_HOOK_TMUX_SESSION: 'sess-A', ...FAST_ENV, ...extraEnv },
      encoding: 'utf-8',
    }, (err: any) => {
      resolve({ exitCode: err?.code ?? 0, elapsedMs: Date.now() - t0 });
    });
    child.stdin?.write(input);
    child.stdin?.end();
  });
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-backoff-'));
  fs.mkdirSync(path.join(tmp, '.instar'), { recursive: true });
  writeRegistry();
  writeState();
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe('IDLE_BACKOFF — counter evolution without sleep', () => {
  it('first stop: no sidecar history → quickStops 0, no sleep, still blocks', () => {
    const r = runHookWithSleepProbe();
    expect(r.decision).toBe('block');
    expect(r.sleepCalls).toEqual([]); // no tier engaged (T1=2s)
    const sc = readSidecar();
    expect(sc.quickStops).toBe(0);
    expect(sc.lastSleepSecs).toBe(0);
    expect(sc.runStartedAt).toBe(STARTED);
  });

  it('quick consecutive stops raise the counter (0 → 1 → 2) without sleeping', () => {
    runHook();
    runHook();
    const r3 = runHook();
    expect(r3.decision).toBe('block');
    expect(readSidecar().quickStops).toBe(2); // 3rd run = 2nd quick gap; tier starts at 3
  });

  it('a long gap (real work) resets the counter to zero — no sleep', () => {
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now - 3600, quickStops: 9 }); // long-idle history
    const r = runHookWithSleepProbe();
    expect(r.decision).toBe('block');
    expect(r.sleepCalls).toEqual([]);
    expect(readSidecar().quickStops).toBe(0);
  });

  it('a NEW run (different started_at) resets a stale sidecar', () => {
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now, quickStops: 11, runStartedAt: '2026-01-01T00:00:00Z' });
    const r = runHookWithSleepProbe();
    expect(r.decision).toBe('block');
    expect(r.sleepCalls).toEqual([]); // would have slept T3 if the stale counter survived
    expect(readSidecar().quickStops).toBe(0);
  });
});

describe('IDLE_BACKOFF — tiered sleep engages', () => {
  it('the 3rd consecutive quick stop sleeps T1 before blocking', () => {
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now, quickStops: 2 }); // this stop is quick #3
    const r = runHook();
    expect(r.decision).toBe('block');
    expect(r.elapsedMs).toBeGreaterThanOrEqual(1900); // slept ~T1 (2s, 1s poll chunks)
    const sc = readSidecar();
    expect(sc.quickStops).toBe(3);
    expect(sc.lastSleepSecs).toBeGreaterThanOrEqual(2);
  });

  it('MAX_SLEEP clamps the tier', () => {
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now, quickStops: 10 }); // T3 territory (4s)
    const r = runHookWithSleepProbe({ INSTAR_HOOK_BACKOFF_MAX_SLEEP: '1' });
    expect(r.decision).toBe('block');
    // Clamped to 1s, not the 4s tier: the hook asked for exactly one 1-second sleep. This reads
    // the sleep the hook requested instead of the wall time of the whole hook run, which includes
    // bash, jq and python start-up and reached 4.4-5.1 s on a loaded host with the clamp working
    // (2026-11-14..17: "expected 4419/4669/5059 to be less than 2500").
    expect(r.sleepCalls).toEqual(['1']);
    expect(readSidecar().lastSleepSecs).toBe(1);
  });

  it('DISABLE skips the backoff machinery entirely (no sidecar, no sleep)', () => {
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now, quickStops: 10 });
    const before = fs.readFileSync(backoffFile(), 'utf8');
    const r = runHookWithSleepProbe({ INSTAR_HOOK_BACKOFF_DISABLE: '1' });
    expect(r.decision).toBe('block');
    expect(r.sleepCalls).toEqual([]);
    expect(fs.readFileSync(backoffFile(), 'utf8')).toBe(before); // untouched
  });
});

describe('IDLE_BACKOFF — early breaks (responsiveness + safety)', () => {
  it('a new inbound message for the topic breaks the sleep early', async () => {
    fs.mkdirSync(path.join(tmp, '.instar', 'telegram-inbound'), { recursive: true });
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now, quickStops: 12 }); // T3
    // Wait for the actual sleep, as the two cases below do, then count the 1-second sleeps the
    // hook asked for. The old form wrote the message after a fixed 1.2 s and bounded the wall time
    // of the whole hook run at 3.8 s; on a loaded host the hook's own start-up took longer than
    // that (2026-11-16..18: "expected 5689/5797/8304 to be less than 3800") with the early break
    // working. T3 is 8 one-second polls here, so "broke early" is "fewer than 8 sleeps".
    const bin = path.join(tmp, 'bin');
    const marker = path.join(tmp, 'backoff-sleep-started');
    const calls = path.join(tmp, 'sleep-calls');
    fs.mkdirSync(bin);
    const sleep = path.join(bin, 'sleep');
    fs.writeFileSync(sleep, `#!/bin/sh\nprintf "%s\\n" "$*" >> "$INSTAR_TEST_SLEEP_CALLS"\n: > "$INSTAR_BACKOFF_SLEEP_MARKER"\nexec /bin/sleep "$@"\n`, { mode: 0o755 });
    const pending = runHookAsync({ INSTAR_HOOK_BACKOFF_T3: '8', INSTAR_BACKOFF_SLEEP_MARKER: marker, INSTAR_TEST_SLEEP_CALLS: calls, PATH: `${bin}${path.delimiter}${process.env.PATH || ''}` });
    const deadline = Date.now() + waitDeadlineMs(10_000);
    while (!fs.existsSync(marker) && Date.now() < deadline) {
      await new Promise((res) => setTimeout(res, 50));
    }
    expect(fs.existsSync(marker)).toBe(true);
    fs.writeFileSync(path.join(tmp, '.instar', 'telegram-inbound', `msg-${TOPIC}-999-test.txt`), 'hi');
    const r = await pending;
    expect(r.exitCode).toBe(0);
    const sleepCalls = fs.readFileSync(calls, 'utf8').trim().split('\n');
    expect(sleepCalls.every((c) => c === '1')).toBe(true); // 1-second polls
    expect(sleepCalls.length).toBeLessThan(8); // broke before the full 8s sleep
  });

  it('the emergency-stop flag appearing mid-sleep exits 0 and clears state', async () => {
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now, quickStops: 12 });
    // Wait for the actual sleep, not an elapsed-time guess: the hook's setup
    // can take longer than 1.2 s when the full suite is running.
    const bin = path.join(tmp, 'bin');
    const marker = path.join(tmp, 'backoff-sleep-started');
    fs.mkdirSync(bin);
    const sleep = path.join(bin, 'sleep');
    fs.writeFileSync(sleep, `#!/bin/sh\n: > "$INSTAR_BACKOFF_SLEEP_MARKER"\nexec /bin/sleep "$@"\n`, { mode: 0o755 });
    const pending = runHookAsync({ INSTAR_HOOK_BACKOFF_T3: '8', INSTAR_BACKOFF_SLEEP_MARKER: marker, PATH: `${bin}${path.delimiter}${process.env.PATH || ''}` });
    const deadline = Date.now() + waitDeadlineMs(10_000);
    while (!fs.existsSync(marker) && Date.now() < deadline) {
      await new Promise((res) => setTimeout(res, 50));
    }
    expect(fs.existsSync(marker)).toBe(true);
    fs.writeFileSync(path.join(tmp, '.instar', 'autonomous-emergency-stop'), '');
    const r = await pending;
    expect(r.exitCode).toBe(0);
    expect(fs.existsSync(stateFile())).toBe(false);   // job cleared
    expect(fs.existsSync(backoffFile())).toBe(false); // sidecar cleared
  });

  it('the state file vanishing mid-sleep (stop/stop-all) exits 0 without re-injecting', async () => {
    const now = Math.floor(Date.now() / 1000);
    writeSidecar({ lastResumedAt: now, quickStops: 12 });
    // Wait for the actual sleep, as the emergency-stop case above does. A fixed 1.2 s guess removed
    // the state file BEFORE the hook had read it when the host was loaded, so the hook took the
    // no-state path and the case failed (2026-11-18, PR 3275: expected 1 to be 0).
    const bin = path.join(tmp, 'bin');
    const marker = path.join(tmp, 'backoff-sleep-started');
    fs.mkdirSync(bin);
    const sleep = path.join(bin, 'sleep');
    fs.writeFileSync(sleep, `#!/bin/sh\n: > "$INSTAR_BACKOFF_SLEEP_MARKER"\nexec /bin/sleep "$@"\n`, { mode: 0o755 });
    const pending = runHookAsync({ INSTAR_HOOK_BACKOFF_T3: '8', INSTAR_BACKOFF_SLEEP_MARKER: marker, PATH: `${bin}${path.delimiter}${process.env.PATH || ''}` });
    const deadline = Date.now() + waitDeadlineMs(10_000);
    while (!fs.existsSync(marker) && Date.now() < deadline) {
      await new Promise((res) => setTimeout(res, 50));
    }
    expect(fs.existsSync(marker)).toBe(true);
    fs.rmSync(stateFile());
    const r = await pending;
    expect(r.exitCode).toBe(0);
    expect(fs.existsSync(backoffFile())).toBe(false);
  });
});

describe('IDLE_BACKOFF — safety properties (static)', () => {
  it('self-clamps to a third of the registered Stop timeout; conservative 20s when unreadable', () => {
    const src = fs.readFileSync(HOOK_PATH, 'utf8');
    expect(src).toContain('IDLE_BACKOFF');
    expect(src).toMatch(/BK_MAX=\$\(\( BK_REG_TIMEOUT \/ 3 \)\)/);
    expect(src).toMatch(/BK_MAX=20/); // the conservative fallback exists
  });

  it('the sidecar is invisible to the server (does not end in .local.md)', () => {
    expect(backoffFile().endsWith('.local.md')).toBe(false);
    expect(backoffFile().endsWith('.backoff.json')).toBe(true);
  });
});

describe('IDLE_BACKOFF — existing agents receive the paced hook (migration)', () => {
  it('preserves IDLE_BACKOFF while surgically upgrading an anchor-compatible predecessor', () => {
    const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'backoff-mig-'));
    try {
      fs.mkdirSync(path.join(projectDir, '.instar'), { recursive: true });
      const dst = path.join(projectDir, HOOK_REL);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      // Synthetic anchor-compatible layout: retain the newer preparation
      // behavior while removing its marker and STATE_PARSE_LOUD. Exact historic
      // stock bytes are covered by PostUpdateMigrator-autonomousStopHook.test.ts.
      const prior = fs.readFileSync(HOOK_PATH, 'utf8')
        .replace(
          `# hook-capability: PREPARATION_CARRIER — a truthful inactive autonomous record in
# preparing/recovering state falls through to the bounded continuation authority.
`,
          '',
        )
        .replace(
          `# hook-capability: STATE_PARSE_LOUD — a selected state file with missing/malformed
# frontmatter is a visible hook failure, distinct from the clean no-state exit.
`,
          '',
        )
        .replace(
          /# STATE_FILE was selected only after an existence check\.[\s\S]*?if \[\[ "\$FM_DELIMITER_COUNT" -lt 2 \]\]; then\n  state_parse_failure\nfi\n\n/,
          '',
        )
        .replace(
          `if [[ "$ACTIVE" != "true" ]] && [[ "$ACTIVE" != "false" ]]; then
  state_parse_failure
fi
`,
          '',
        );
      fs.writeFileSync(dst, prior);
      expect(prior).toContain('IDLE_BACKOFF');
      expect(prior).not.toContain('STATE_PARSE_LOUD');

      const migrator = new PostUpdateMigrator({
        projectDir, stateDir: path.join(projectDir, '.instar'), port: 4042, hasTelegram: false, projectName: 'test',
      });
      const result = { upgraded: [] as string[], skipped: [] as string[], errors: [] as string[] };
      (migrator as unknown as { migrateAutonomousStopHookTopicKeyed(r: typeof result): void })
        .migrateAutonomousStopHookTopicKeyed(result);

      const upgraded = fs.readFileSync(dst, 'utf8');
      expect(upgraded).toContain('IDLE_BACKOFF');
      expect(upgraded).toContain('RESTART_NOTE_SILENT'); // older capability not lost
      expect(upgraded).toContain('STATE_PARSE_LOUD');
      expect(result.errors).toEqual([]);
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });
});
