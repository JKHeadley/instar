import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MomentumWakeLedger, wakeMarkers, EPISODE_WINDOW_MS } from '../../src/core/MomentumWakeLedger.js';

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
