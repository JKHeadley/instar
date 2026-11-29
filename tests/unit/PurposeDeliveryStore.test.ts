/**
 * S11 delivery rows and custody (docs/specs/project-momentum-s11-purpose-review.md §6, §8, Rollback).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PurposeDeliveryRows, PurposeCustody, purposeDeliveryDbPath, purposeCustodyDbPath, supersessionCounts } from '../../src/core/PurposeDeliveryStore.js';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-store-')); });

const row = { briefId: 'b1', slotId: 's1', destinationSession: 'sess', conversationKey: 'telegram:1', framework: 'claude-code', envelopeHash: 'h' };
const entry = { briefId: 'b1', slotId: 's1', destinationSession: 'sess', conversationKey: 'telegram:1', envelope: 'text', envelopeHash: 'h', epoch: 7, recordRevision: 1, builtFrom: '{}', heldAt: 1 };

describe('S11 delivery store', () => {
  it('writes its rows in its own files under the state directory', () => {
    const rows = new PurposeDeliveryRows(dir); const custody = new PurposeCustody(dir);
    expect(rows.pathOnDisk()).toBe(purposeDeliveryDbPath(dir));
    expect(custody.pathOnDisk()).toBe(purposeCustodyDbPath(dir));
    expect(path.basename(rows.pathOnDisk())).toBe('purpose-delivery.db');
    expect(path.basename(custody.pathOnDisk())).toBe('purpose-custody.db');
  });

  it('the delivery row is keyed by brief id: writing it again reuses it, and a not-accepted row is reused by a retry', () => {
    const rows = new PurposeDeliveryRows(dir);
    rows.upsertAccepted(row, 1);
    rows.upsertAccepted(row, 2);
    expect(rows.list()).toHaveLength(1);
    rows.setState('b1', 'not-accepted', 'no-custody-at-boot', 3);
    expect(rows.upsertAccepted(row, 4).state).toBe('accepted');
    expect(rows.list()).toHaveLength(1);
  });

  it('custody moves held → handoff-started → handed-off and never reopens a closed entry', () => {
    const c = new PurposeCustody(dir);
    expect(c.commitHeld(entry)).toBe(true);
    expect(c.commitHeld(entry)).toBe(false);
    expect(c.markHandedOff('b1', 2)).toBe(false); // only from handoff-started
    expect(c.startHandoff('b1', 2)).toBe(true);
    expect(c.markHandedOff('b1', 3)).toBe(true);
    expect(c.close('b1', 'superseded', 'x', 4)).toBe(false);
    expect(c.get('b1')!.state).toBe('handed-off');
  });

  it('S11 case 130: supersessions are counted by reason beside the hand-offs', () => {
    const counts = supersessionCounts([
      { state: 'superseded', reason: 'epoch' }, { state: 'superseded', reason: 'ownership' }, { state: 'superseded', reason: 'epoch' },
      { state: 'superseded', reason: 'next-slot-reached' }, { state: 'handed-off', reason: null }, { state: 'held', reason: null },
    ]);
    expect(counts).toEqual({ superseded: { epoch: 2, ownership: 1, 'next-slot-reached': 1 }, handedOff: 1 });
  });
});
