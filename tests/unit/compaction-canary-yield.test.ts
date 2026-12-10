// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
/**
 * The sentinel's canary pass (`scanYielding`) gives the event loop a turn after
 * each transcript, and what happens in that turn is neither lost nor doubled.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CompactionCanary, type CanarySession } from '../../src/monitoring/compactionCanary.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/unit/compaction-canary-yield.test.ts';

describe('compaction canary: yielding scan', () => {
  let stateDir: string;
  const now = Date.parse('2026-11-10T10:00:00Z');
  beforeEach(() => { stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'canary-yield-')); });
  afterEach(() => SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: OP }));

  const transcriptWithBoundary = (sid: string): CanarySession => {
    const file = path.join(stateDir, `${sid}.jsonl`);
    fs.writeFileSync(file, `${JSON.stringify({ type: 'system', subtype: 'compact_boundary', compactMetadata: { trigger: 'auto' }, uuid: `b-${sid}`, timestamp: new Date(now).toISOString(), sessionId: sid, version: '2.1.321' })}\n`);
    return { topicKey: '141133', claudeSessionId: sid, transcriptPath: file, engine: 'claude-code' };
  };

  it('lets a waiting callback run between two transcripts; a press recorded there survives and a second scan is refused', async () => {
    const c = new CompactionCanary({ stateDir, machineId: 'm1', now: () => now });
    const sessions = [transcriptWithBoundary('sid-1'), transcriptWithBoundary('sid-2')];
    let seenMidScan = -1;
    let second: Promise<string> | null = null;
    setImmediate(() => {
      seenMidScan = c.report(true).recent.length;
      c.recordSyntheticPress('sid-other');
      second = c.scanYielding(sessions, true).then(() => 'ran', (e: Error) => e.message);
    });
    await c.scanYielding(sessions, true);
    expect(seenMidScan).toBe(1); // the callback ran after the first transcript and before the second
    expect(await second).toMatch(/still running/);
    expect(c.report(true).recent.map((d) => d.boundaryUuid)).toEqual(['b-sid-1', 'b-sid-2']); // each counted once
    expect(c.pressPending()).toBe(true); // not overwritten by the scan's final save
    await c.scanYielding(sessions, true); // the in-flight mark is cleared
    expect(c.report(true).recent).toHaveLength(2);
  });
});
