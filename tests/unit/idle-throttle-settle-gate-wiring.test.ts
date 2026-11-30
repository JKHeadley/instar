/**
 * Wiring tests for the idle-throttle settle-gate in SessionManager
 * (monitoring.idleThrottleSettleGate), after the pane-read-failed fix.
 *
 * The defect: the gate took its OWN 45-row tmux capture on every idle tick. That
 * second call failed whenever tmux was saturated (max-inflight / timeout), so the
 * dev agent's evidence log held only `error / pane-read-failed` rows — 100% of the
 * feature's rows, because the healthy path writes none. The fix feeds the gate the
 * tick's existing 80-row capture, so there is no second read left to fail.
 *
 * Covered here, both sides of each boundary:
 *  - the 80-row capture yields the SAME decision as the 45-row capture it replaces
 *  - throttle present → held, then settled → fired + rateLimitedAtIdle
 *  - no throttle, pane read → continue, NO row (no opportunity, not an error)
 *  - pane null (unreachable from the tick) → continue + ONE error row naming the cause
 *  - the monitor tick no longer issues a separate settled-window capture
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

vi.mock('node:child_process', () => {
  const handle = (args?: string[]) => {
    void args;
    return '';
  };
  return {
    execFileSync: vi.fn().mockImplementation((_cmd: string, args?: string[]) => handle(args)),
    execFile: vi.fn().mockImplementation(
      (_cmd: string, args: string[], _opts: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
        if (typeof _opts === 'function') cb = _opts as typeof cb;
        try { const out = handle(args); if (cb) cb(null, { stdout: String(out) }); }
        catch (e) { if (cb) cb(e as Error, { stdout: '' }); }
      },
    ),
  };
});

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { FeatureEvidenceLog, setFeatureEvidenceLog } from '../../src/monitoring/FeatureEvidenceLog.js';
import {
  nextIdleThrottleAction,
  RATE_LIMIT_SETTLED_CAPTURE_LINES,
  RATE_LIMIT_DEFAULT_SETTLE_MS,
} from '../../src/monitoring/rateLimitDetection.js';
import type { SessionManagerConfig } from '../../src/core/types.js';

const THROTTLE = 'Server is temporarily limiting requests (not your usage limit) · Rate limited';
const FEATURE = 'monitoring.idleThrottleSettleGate';

type Tick = (tmuxSession: string, pane: string | null, now: number) => 'handled' | 'continue';

/** An 80-row pane: old scrollback, then the given bottom rows (input box and footer). */
function pane80(bottom: string[]): string {
  const filler = Array.from({ length: 80 - bottom.length }, (_, i) => `older output line ${i}`);
  return [...filler, ...bottom].join('\n') + '\n';
}

/** The last N rows of a capture, as a 45-row `capture-pane -S -45` of the same pane returns them. */
function suffix(capture: string, rows: number): string {
  const lines = capture.split('\n');
  return lines.slice(-rows - 1).join('\n'); // +1 keeps the trailing newline's empty element
}

describe('80-row tick capture gives the 45-row decision (pure)', () => {
  // The window is the last RATE_LIMIT_SETTLED_CAPTURE_LINES (45) LINES of the capture
  // text. capture-pane output ends with a newline, so that is 44 pane rows plus the
  // trailing empty element: a throttle followed by 43 rows is inside, by 44 is outside.
  const after = (n: number) => Array.from({ length: n }, (_, i) => `newer ${i}`);
  const cases: Array<[string, string[], 'wait' | 'fall-through']> = [
    ['throttle near the bottom', [THROTTLE, '', '╭──╮', '│ > │', '╰──╯', '⏵⏵ bypass permissions on'], 'wait'],
    ['no throttle', ['all calm', '╭──╮', '│ > │', '╰──╯'], 'fall-through'],
    ['throttle on the last row inside the window (43 rows below it)', [THROTTLE, ...after(43)], 'wait'],
    ['throttle on the first row outside the window (44 rows below it)', [THROTTLE, ...after(44)], 'fall-through'],
    ['throttle far up (50 rows below it)', [THROTTLE, ...after(50)], 'fall-through'],
  ];
  for (const [label, bottom, expected] of cases) {
    it(`${expected}, and the same action and signature from both reads: ${label}`, () => {
      const full = pane80(bottom);
      const short = suffix(full, RATE_LIMIT_SETTLED_CAPTURE_LINES);
      const a = nextIdleThrottleAction(full, undefined, 1_000);
      const b = nextIdleThrottleAction(short, undefined, 1_000);
      expect(a.action).toBe(expected);
      expect(b.action).toBe(expected);
      expect(a.nextState?.sig).toBe(b.nextState?.sig);
    });
  }
});

describe('SessionManager idle-throttle settle tick (wiring)', () => {
  let tmpDir: string;
  let manager: SessionManager;
  let tick: Tick;

  const rows = (): Array<{ featureId: string; kind: string; reason: string; context?: Record<string, unknown> }> => {
    const file = path.join(tmpDir, 'logs', 'feature-evidence.jsonl');
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf-8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l))
      .filter((r: { featureId: string }) => r.featureId === FEATURE);
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-idle-throttle-wiring-'));
    const stateDir = path.join(tmpDir, 'state');
    fs.mkdirSync(stateDir, { recursive: true });
    const config: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir,
      maxSessions: 5,
      protectedSessions: [],
      completionPatterns: [],
    };
    manager = new SessionManager(config, new StateManager(stateDir), { idleThrottleSettleGate: true });
    tick = (manager as unknown as { idleThrottleSettleTick: Tick }).idleThrottleSettleTick.bind(manager);
    setFeatureEvidenceLog(new FeatureEvidenceLog({ projectDir: tmpDir, machine: 'm_test', instarVersion: '0.0.0' }));
  });

  afterEach(() => {
    setFeatureEvidenceLog(null);
    manager?.stopMonitoring();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'idle-throttle wiring cleanup' });
  });

  it('throttle seen → handled + one held row; unchanged past the settle time → fired + rateLimitedAtIdle', () => {
    const emitted: string[] = [];
    manager.on('rateLimitedAtIdle', (s: string) => emitted.push(s));
    const pane = pane80([THROTTLE, '╭──╮', '│ > │', '╰──╯']);
    expect(tick('s-throttle', pane, 1_000)).toBe('handled');
    expect(tick('s-throttle', pane, 2_000)).toBe('handled'); // still settling: no second held row
    expect(emitted).toEqual([]);
    expect(tick('s-throttle', pane, 1_000 + RATE_LIMIT_DEFAULT_SETTLE_MS)).toBe('handled');
    expect(emitted).toEqual(['s-throttle']);
    expect(rows().map(r => `${r.kind}/${r.reason}`)).toEqual([
      'held/throttle-seen-waiting-to-settle',
      'fired/settled-handed-to-rate-limit-sentinel',
    ]);
  });

  it('no throttle and the pane was read → continue, and NO evidence row (no opportunity, not an error)', () => {
    expect(tick('s-calm', pane80(['all calm', '│ > │']), 1_000)).toBe('continue');
    expect(rows()).toEqual([]);
  });

  it('throttle that clears before settling → continue + held/throttle-gone row, never emits', () => {
    const emitted: string[] = [];
    manager.on('rateLimitedAtIdle', (s: string) => emitted.push(s));
    expect(tick('s-transient', pane80([THROTTLE, '│ > │']), 1_000)).toBe('handled');
    expect(tick('s-transient', pane80(['working again', '│ > │']), 5_000)).toBe('continue');
    expect(emitted).toEqual([]);
    expect(rows().map(r => r.reason)).toEqual(['throttle-seen-waiting-to-settle', 'throttle-gone-before-settle-no-handoff']);
  });

  it('pane null (defensive: the tick never passes one) → continue + ONE error row that names the cause', () => {
    expect(tick('s-gone', null, 1_000)).toBe('continue');
    expect(tick('s-gone', null, 2_000)).toBe('continue'); // rate-limited: still one row
    const r = rows();
    expect(r).toHaveLength(1);
    expect(r[0].kind).toBe('error');
    expect(r[0].reason).toBe('pane-read-failed');
    expect(r[0].context?.cause).toBe('no-tick-capture');
  });
});

describe('monitor tick feeds the gate its existing capture', () => {
  it('the settle-gate block passes rawTail and takes no settled-window capture of its own', () => {
    const src = fs.readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '../../src/core/SessionManager.ts'),
      'utf-8',
    );
    const start = src.indexOf('if (this.idleThrottleSettleGate) {');
    expect(start).toBeGreaterThan(0);
    const block = src.slice(start, src.indexOf('if (!this.idlePromptSince.has(session.id))', start));
    expect(block).toContain('this.idleThrottleSettleTick(session.tmuxSession, rawTail, now)');
    expect(block).not.toContain('captureOutputMaybeAsync');
  });
});
