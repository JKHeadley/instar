// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * `hintOnly` rollout lookups (account-move continuity repair,
 * docs/specs/account-move-continuity-repair.md §1 "Existence check home"): a
 * dated (UUIDv7) id reads only its hinted partitions and records a miss as
 * absent, never awaiting, joining, or scheduling the whole-home async
 * enumeration; an undated id gets the bounded sync scan and nothing more.
 * Without the option, behaviour is unchanged (the sync miss still schedules
 * the background enumeration).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  findRolloutFile,
  findRolloutFileSync,
  pendingRolloutLookup,
  resetRolloutLookupState,
  rolloutLookupStats,
} from '../../src/providers/adapters/openai-codex/observability/sessionPaths.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  buildLargeArchive,
  codexHomeOf,
  localPartitionOf,
  makeFakeHome,
  uuidV4Like,
  uuidV7At,
  writeRollout,
} from '../helpers/codexArchiveFixture.js';

let home: string;
let codexHome: string;

beforeEach(() => {
  home = makeFakeHome('codex-hint-only-');
  codexHome = codexHomeOf(home);
  resetRolloutLookupState();
});
afterEach(() => {
  resetRolloutLookupState();
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/sessionPaths-hintOnly.test.ts:cleanup' });
});

describe('findRolloutFile / findRolloutFileSync — hintOnly', () => {
  it('a dated id that is missing costs only the hinted partitions and schedules zero async enumerations (async)', async () => {
    buildLargeArchive(home, { partitions: 6, perPartition: 50 });
    const uuid = uuidV7At(new Date(2026, 9, 10, 9, 30, 0), 777);
    expect(await findRolloutFile(uuid, codexHome, { hintOnly: true })).toBeNull();
    const s = rolloutLookupStats();
    expect(s.asyncEnumerations).toBe(0);
    expect(s.asyncDirectoryReads).toBe(0);
    expect(s.syncDirectoryReads).toBe(0);
    expect(s.hintedPartitionReads).toBeLessThanOrEqual(3);
    expect(pendingRolloutLookup(uuid, codexHome)).toBeNull();
    // The miss is recorded: a repeat answers from the miss cache.
    expect(await findRolloutFile(uuid, codexHome, { hintOnly: true })).toBeNull();
    expect(rolloutLookupStats().negativeHits).toBe(1);
    expect(rolloutLookupStats().asyncEnumerations).toBe(0);
  });

  it('a dated id that is missing schedules zero async enumerations (sync)', () => {
    buildLargeArchive(home, { partitions: 6, perPartition: 50 });
    const uuid = uuidV7At(new Date(2026, 9, 10, 9, 30, 0), 778);
    expect(findRolloutFileSync(uuid, codexHome, { hintOnly: true })).toBeNull();
    expect(pendingRolloutLookup(uuid, codexHome)).toBeNull();
    expect(rolloutLookupStats().asyncEnumerations).toBe(0);
    expect(rolloutLookupStats().syncDirectoryReads).toBe(0);
  });

  it('without the option, the same sync miss still schedules the background enumeration (unchanged)', async () => {
    buildLargeArchive(home, { partitions: 6, perPartition: 50 });
    const uuid = uuidV7At(new Date(2026, 9, 10, 9, 30, 0), 779);
    expect(findRolloutFileSync(uuid, codexHome)).toBeNull();
    const pending = pendingRolloutLookup(uuid, codexHome);
    expect(pending).not.toBeNull();
    await pending;
    expect(rolloutLookupStats().asyncEnumerations).toBe(1);
  });

  it('a dated id that is present is found through its hinted partition', async () => {
    const when = new Date(2026, 9, 10, 9, 30, 0);
    const uuid = uuidV7At(when, 4242);
    const expected = writeRollout(home, uuid, localPartitionOf(when));
    expect(await findRolloutFile(uuid, codexHome, { hintOnly: true })).toBe(expected);
    resetRolloutLookupState();
    expect(findRolloutFileSync(uuid, codexHome, { hintOnly: true })).toBe(expected);
    expect(rolloutLookupStats().asyncEnumerations).toBe(0);
  });

  it('an undated id gets the bounded sync scan and never schedules the enumeration', async () => {
    buildLargeArchive(home, { partitions: 3, perPartition: 20 });
    const present = uuidV4Like(11);
    const expected = writeRollout(home, present, '2026/10/11');
    expect(await findRolloutFile(present, codexHome, { hintOnly: true })).toBe(expected);
    expect(rolloutLookupStats().syncDirectoryReads).toBeGreaterThanOrEqual(1);

    const missing = uuidV4Like(12);
    expect(await findRolloutFile(missing, codexHome, { hintOnly: true })).toBeNull();
    expect(findRolloutFileSync(uuidV4Like(13), codexHome, { hintOnly: true })).toBeNull();
    expect(pendingRolloutLookup(missing, codexHome)).toBeNull();
    expect(rolloutLookupStats().asyncEnumerations).toBe(0);
  });

  it('a home with no sessions directory answers null without any lookup work', async () => {
    const uuid = uuidV7At(new Date(2026, 9, 10, 9, 30, 0), 1);
    expect(await findRolloutFile(uuid, codexHome, { hintOnly: true })).toBeNull();
    expect(rolloutLookupStats().asyncEnumerations).toBe(0);
    expect(rolloutLookupStats().hintedPartitionReads).toBe(0);
  });
});
