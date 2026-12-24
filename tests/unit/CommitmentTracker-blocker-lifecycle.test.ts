import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('CommitmentTracker blocker lifecycle', () => {
  const dirs: string[] = [];
  afterEach(() => { vi.restoreAllMocks(); dirs.splice(0).forEach(dir => SafeFsExecutor.safeRmSync(dir, {
    recursive: true, force: true, operation: 'tests/unit/CommitmentTracker-blocker-lifecycle.test.ts',
  })); });

  function tracker(): CommitmentTracker {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blocker-tracker-')); dirs.push(dir);
    fs.writeFileSync(path.join(dir, 'config.json'), '{}');
    return new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir), blockerLifecycleEnabled: true });
  }

  it('opens and closes a durable episode and emits only after persistence', () => {
    const t = tracker();
    const request = vi.fn(); const close = vi.fn();
    t.on('blocker-request-persisted', request); t.on('blocker-episode-closed', close);
    const c = t.record({ userRequest: 'x', agentResponse: 'y', type: 'behavioral', behavioralRule: 'z' });
    t.transitionState(c.id, { blockedOn: 'external' });
    expect(request).toHaveBeenCalledTimes(1);
    const open = t.get(c.id)!.blockerEpisodes![0];
    expect(open.closedAtMs).toBeUndefined();
    t.transitionState(c.id, { blockedOn: 'none' });
    expect(close).toHaveBeenCalledTimes(1);
    expect(t.get(c.id)!.blockerEpisodes![0].closedAtMs).toEqual(expect.any(Number));
  });

  it('marks a closed episode complete once: later rounds and a restart write nothing', () => {
    const t = tracker();
    const dir = dirs[dirs.length - 1];
    const store = path.join(dir, 'state', 'commitments.json');
    const c = t.record({ userRequest: 'x', agentResponse: 'y', type: 'behavioral', behavioralRule: 'z' });
    t.transitionState(c.id, { blockedOn: 'external' });
    const episodeId = t.get(c.id)!.blockerEpisodes![0].episodeId;
    expect(t.markBlockerClearTelemetryComplete(c.id, episodeId, 5)).toBe(false); // still open
    t.transitionState(c.id, { blockedOn: 'none' });

    expect(t.markBlockerClearTelemetryComplete(c.id, episodeId, 7)).toBe(true);
    expect(t.get(c.id)!.blockerEpisodes![0].clearTelemetryCompleteAtMs).toBe(7);

    const reopened = new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir), blockerLifecycleEnabled: true });
    const rename = vi.spyOn(fs, 'renameSync');
    for (let i = 0; i < 3; i++) {
      expect(t.markBlockerClearTelemetryComplete(c.id, episodeId)).toBe(true);
      expect(reopened.markBlockerClearTelemetryComplete(c.id, episodeId)).toBe(true);
    }
    expect(rename.mock.calls.filter(([, to]) => to === store)).toEqual([]);
  });

  it('keeps the mark and the closed episode through later changes and a second blocker', () => {
    const t = tracker();
    const c = t.record({ userRequest: 'x', agentResponse: 'y', type: 'behavioral', behavioralRule: 'z' });
    t.transitionState(c.id, { blockedOn: 'external' });
    t.transitionState(c.id, { blockedOn: 'none' });
    const first = t.get(c.id)!.blockerEpisodes![0];
    t.markBlockerClearTelemetryComplete(c.id, first.episodeId, 7);
    t.transitionState(c.id, { blockedOn: 'external' });
    const episodes = t.get(c.id)!.blockerEpisodes!;
    expect(episodes).toHaveLength(2);
    expect(episodes[0]).toEqual({ ...first, clearTelemetryCompleteAtMs: 7 });
    expect(episodes[1].closedAtMs).toBeUndefined();
  });

  it('rolls back an authoritative mutation when rename fails', () => {
    const t = tracker();
    const c = t.record({ userRequest: 'x', agentResponse: 'y', type: 'behavioral', behavioralRule: 'z' });
    vi.spyOn(fs, 'renameSync').mockImplementation(() => { throw new Error('disk-failure'); });
    expect(() => t.transitionState(c.id, { blockedOn: 'external' })).toThrow();
    expect(t.get(c.id)!.blockedOn).toBe('none');
    expect(t.get(c.id)!.blockerEpisodes ?? []).toHaveLength(0);
  });
});
