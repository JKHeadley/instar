/**
 * Wiring integrity (CMT-2821): PromiseBeacon's session-epoch checks were dead
 * code because server.ts never passed `getSessionEpoch`, and commitments were
 * never stamped with a `sessionEpoch` at creation. Every revive therefore
 * resolved as failed. The unit tests prove the logic with an injected epoch
 * source; this test pins the composition root against the source so a refactor
 * cannot silently drop the wiring again.
 *
 * Source-parse is the established convention for composition-root wiring here
 * (see topic-profile-server-wiring.test.ts).
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('server-boot wiring: PromiseBeacon session epoch (CMT-2821)', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf-8');

  it('derives the epoch from the running session\'s claudeSessionId (the identity the runtime registry matches)', () => {
    expect(src).toContain('const sessionEpochForName = (sessionName: string): string | null =>');
    expect(src).toContain('sessionManager.listRunningSessions().find(s => s.tmuxSession === sessionName)?.claudeSessionId ?? null');
  });

  it('passes getSessionEpoch into the PromiseBeacon constructor', () => {
    const start = src.indexOf('const promiseBeacon = new PromiseBeacon({');
    expect(start).toBeGreaterThan(-1);
    const end = src.indexOf('promiseBeacon.start();', start);
    expect(end).toBeGreaterThan(start);
    const ctor = src.slice(start, end);
    expect(ctor).toContain('getSessionEpoch: (name) => sessionEpochForName(name)');
    expect(ctor).toContain('legacyEpochViolation: false');
    expect(ctor).toContain('maxUserOutputPerSweep: promiseBeaconCfg.maxUserOutputPerSweep');
  });

  it('stamps sessionEpoch at commitment creation through the tracker resolver', () => {
    const start = src.indexOf('const commitmentTracker = new CommitmentTracker({');
    expect(start).toBeGreaterThan(-1);
    const ctor = src.slice(start, src.indexOf('commitmentTracker.start();', start));
    expect(ctor).toContain('resolveSessionEpoch: (topicId) => {');
    expect(ctor).toContain('telegram?.getSessionForTopic(topicId)');
    expect(ctor).toContain('sessionEpochForName(name)');
  });

  it('defines the epoch helper before both consumers (block-scoped binding is in scope)', () => {
    const helper = src.indexOf('const sessionEpochForName = ');
    expect(helper).toBeGreaterThan(-1);
    expect(helper).toBeLessThan(src.indexOf('const commitmentTracker = new CommitmentTracker({'));
    expect(helper).toBeLessThan(src.indexOf('const promiseBeacon = new PromiseBeacon({'));
  });
});
