import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumWakeLedger, wakeMarkers, EPISODE_WINDOW_MS, gateInject } from '../../src/core/MomentumWakeLedger.js';

const wake = (ep: string, id?: string) => `[Project Momentum] nudge [momentum-episode ${ep}]${id ? ` [momentum-wake ${id}]` : ''}`;

describe('MomentumWakeLedger', () => {
  it('reads both markers', () => {
    expect(wakeMarkers(wake('telegram:1@5', 'abcdef0123'))).toEqual({ episodeKey: 'telegram:1@5', wakeId: 'abcdef0123' });
    expect(wakeMarkers('plain text')).toEqual({ episodeKey: null, wakeId: null });
  });

  it('drops a wake id already delivered, and a second wake for the episode inside the window', () => {
    let now = 1_000_000;
    const l = new MomentumWakeLedger(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-wl-')), () => now);
    const a = wake('telegram:1@5', 'aaaaaaaa11');
    expect(l.check(a).drop).toBe(false);
    l.recordDelivered(a);
    expect(l.check(a)).toEqual({ drop: true, why: 'duplicate-wake' });
    expect(l.check(wake('telegram:1@5'))).toEqual({ drop: true, why: 'episode-recently-woken' }); // the stopgap's direct wake
    now += EPISODE_WINDOW_MS + 1;
    expect(l.check(wake('telegram:1@5', 'bbbbbbbb22')).drop).toBe(false); // the next attempt, after the window
    expect(l.check(a).drop).toBe(true); // the same id never again
  });

  it('a wake that was never delivered (refused or deferred) is not recorded, so its retry gets through', () => {
    const l = new MomentumWakeLedger(fs.mkdtempSync(path.join(os.tmpdir(), 'pm-wl-')));
    const a = wake('telegram:1@5', 'cccccccc33');
    expect(l.check(a).drop).toBe(false);
    expect(l.check(a).drop).toBe(false);
  });

  it('text without Momentum markers is never dropped or recorded', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-wl-'));
    const l = new MomentumWakeLedger(dir);
    l.recordDelivered('hello');
    expect(l.check('hello').drop).toBe(false);
    expect(fs.existsSync(path.join(dir, 'project-momentum', 'delivered-wakes.jsonl'))).toBe(false);
  });
});

describe('receiving-side turn check (§5.3)', () => {
  it('drops a Momentum wake only for a session definitely mid-turn', async () => {
    const { isMomentumWake, dropForRunningTurn } = await import('../../src/core/MomentumWakeLedger.js');
    expect(isMomentumWake('[Project Momentum] continue [momentum-episode telegram:1@2] [momentum-wake 0123456789abcdef]')).toBe(true);
    expect(isMomentumWake('Chief of Staff restart, no marker')).toBe(false);
    // The real brief (32-hex wake ids from wakeIntentId) is recognised.
    const { wakeBrief } = await import('../../src/core/MomentumCaptureService.js');
    const { wakeIntentId } = await import('../../src/core/MomentumStall.js');
    expect(isMomentumWake(wakeBrief({ episodeKey: 'telegram:1@2', conversationKey: 'telegram:1', idleStartMs: 0, turnEnds: 2, lastTurnEndMs: 0, stalledNodes: ['n1'], wakeIntentId: null, closedAtMs: null }, wakeIntentId('telegram:1@2', 1)))).toBe(true);
    expect(isMomentumWake('[momentum-wake not-hex-at-all!!]')).toBe(false);
    expect(dropForRunningTurn('working')).toBe(true);
    expect(dropForRunningTurn('idle')).toBe(false);
    expect(dropForRunningTurn('indeterminate')).toBe(false);
  });
});

it('rechecks authority after the async work-state read and before injection', async () => {
  let eligible = true;
  const effects: string[] = [];
  const result = await gateInject({
    text: '[momentum-wake deadbeef]',
    ledger: { check: () => ({ drop: false, why: null }), recordDelivered: () => { effects.push('delivered'); } },
    workState: async () => { eligible = false; return 'idle'; },
    beforeInject: () => eligible,
    inject: () => { effects.push('injected'); },
  });
  expect(result).toEqual({ delivered: false, dropped: 'momentum-observation-changed' });
  expect(effects).toEqual([]);
});
