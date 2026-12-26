import { expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CoherenceJournal, DEFAULT_RETENTION, type JournalKind } from '../../src/core/CoherenceJournal.js';
import { JournalSyncApplier } from '../../src/core/JournalSyncApplier.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { PROJECT_MOMENTUM_KIND_REGISTRATION as reg, buildMomentumRecordData, momentumRecordKey } from '../../src/core/ProjectMomentumRecords.js';

it('retries the rejected sequence across rotations after update while another stream keeps moving', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'momentum-return-'));
  try {
    const machineId = 'm_journal_test', kind = reg.kind, control = 'session-lifecycle';
    const registry = new ReplicatedKindRegistry();
    registry.register(reg);
    expect(DEFAULT_RETENTION[kind].rotateKeep).toBe(0);
    const journal = new CoherenceJournal({
      stateDir: dir, machineId, retention: { [kind]: { ...DEFAULT_RETENTION[kind], maxFileBytes: 500 } },
    });
    journal.setReplicatedKindRegistry(registry);
    journal.open();
    try {
      for (let i = 1; i <= 23; i++) {
        const data = buildMomentumRecordData({
          type: 'momentum-state', writerRole: 'server', conversationKey: 'momentum:agent',
          recordKey: momentumRecordKey('momentum-state', 'momentum:agent', ['h']),
          body: { kind: 'heartbeat', at: new Date(Date.UTC(2026, 1, 1, 12, 0, 0, i)).toISOString(), passComplete: true, machine: machineId },
        })({ physical: Date.now(), logical: i, node: machineId }, machineId);
        journal.emitReplicatedRecord(kind, data!);
        journal.flush();
      }
      journal.emitLifecycle({ sessionId: 's1', status: 'created' });
      journal.flush();
    } finally { journal.close(); }
    expect(fs.readdirSync(dir, { recursive: true }).filter(n => n.includes(kind)).length).toBeGreaterThan(1);
    const source = new JournalSyncApplier({ stateDir: dir, replicatedRegistry: registry });
    const dest = path.join(dir, 'receiver');
    fs.mkdirSync(dest);
    const oldRegistry = new ReplicatedKindRegistry();
    // Model an old validator that cannot accept the third record.
    oldRegistry.register({ ...reg, schema: { ...reg.schema, validate: (row, ctx) =>
      (row.body as { at?: string })?.at?.endsWith('003Z') ? null : reg.schema.validate(row, ctx) } });
    const old = new JournalSyncApplier({ stateDir: dest, replicatedRegistry: oldRegistry });
    const held = (reader: JournalSyncApplier, k: JournalKind) => reader.getAdvertState()[machineId]?.[k]?.lastSeq ?? 0;
    const status = (reader: JournalSyncApplier) => reader.getStreamStatus()[machineId + '.' + kind];
    const serve = (reader: JournalSyncApplier, k: JournalKind) => source.buildServeBatch(k, held(reader, k), machineId);
    const batch = serve(old, kind);
    expect(batch.entries.map(x => x.seq)).toEqual(Array.from({ length: 23 }, (_, i) => i + 1));
    old.apply(machineId, [batch]);
    expect(held(old, kind)).toBe(2);
    old.apply(machineId, [serve(old, kind), serve(old, control)]);
    expect(held(old, kind)).toBe(2);
    expect(held(old, control)).toBe(1);
    expect(status(old)).toBe('suspect');
    const fresh = new JournalSyncApplier({ stateDir: dest, replicatedRegistry: registry });
    expect(held(fresh, kind)).toBe(2);
    const rest = serve(fresh, kind);
    expect(rest.entries).toEqual(batch.entries.slice(2));
    expect(fresh.apply(machineId, [rest]).applied).toBe(21);
    expect(held(fresh, kind)).toBe(23);
    expect(held(fresh, control)).toBe(1);
    expect(status(fresh)).toBe('current');
  } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/momentum-absence-recovery.test.ts' });
  }
});
