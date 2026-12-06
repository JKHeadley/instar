// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.

/**
 * Account-move continuity §1 (docs/specs/account-move-continuity-repair.md):
 * TopicResumeMap keeps one resume slot per framework (claude-code, codex-cli).
 * The Claude slot lives in the entry's top-level legacy fields so an older
 * build still reads every Claude id; other frameworks live under `slots`.
 * The Codex existence check looks in the recorded account's login home first,
 * then the default home (CODEX_HOME), never every pool home.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { TopicResumeMap } from '../../src/core/TopicResumeMap.js';
import { resetRolloutLookupState, rolloutLookupStats } from '../../src/providers/adapters/openai-codex/observability/sessionPaths.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { localPartitionOf, makeFakeHome, uuidV4Like, uuidV7At, writeTmuxStub } from '../helpers/codexArchiveFixture.js';

const CLAUDE_UUID = 'ba7cbe23-6ce3-4eb1-a924-c6b2271bd0d4';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('TopicResumeMap — per-framework slots', () => {
  let home: string;
  let priorHome: string | undefined;
  let priorCodexHome: string | undefined;
  let stateDir: string;
  let projectDir: string;
  let defaultCodexHome: string;
  let accountCodexHome: string;
  let map: TopicResumeMap;
  const when = new Date(2026, 10, 20, 9, 0, 0);
  const ymd = localPartitionOf(when);

  const mapFile = (): string => path.join(stateDir, 'topic-resume-map.json');
  const rawMap = (): Record<string, any> => JSON.parse(fs.readFileSync(mapFile(), 'utf-8'));

  function writeClaudeTranscript(uuid: string): void {
    const dir = path.join(home, '.claude', 'projects', projectDir.replace(/[\/\.]/g, '-'));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${uuid}.jsonl`), '{"type":"user"}\n');
  }

  /** `<codexHome>/sessions/YYYY/MM/DD/rollout-<ts>-<uuid>.jsonl` — the Codex layout sessionPaths reads. */
  function writeRolloutIn(codexHome: string, uuid: string, partition = ymd): string {
    const dir = path.join(codexHome, 'sessions', partition);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `rollout-2026-11-20T09-00-00-${uuid}.jsonl`);
    fs.writeFileSync(file, '{"type":"thread.started"}\n');
    return file;
  }

  beforeEach(() => {
    home = makeFakeHome('topic-resume-slots-');
    priorHome = process.env.HOME;
    priorCodexHome = process.env.CODEX_HOME;
    process.env.HOME = home;
    defaultCodexHome = path.join(home, '.codex');
    accountCodexHome = path.join(home, 'pool', 'codex-acct-a');
    process.env.CODEX_HOME = defaultCodexHome;
    stateDir = path.join(home, 'state');
    projectDir = path.join(home, 'project');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.mkdirSync(projectDir, { recursive: true });
    map = new TopicResumeMap(stateDir, projectDir, writeTmuxStub(home, ['sess']));
    resetRolloutLookupState();
  });

  afterEach(() => {
    if (priorHome === undefined) delete process.env.HOME; else process.env.HOME = priorHome;
    if (priorCodexHome === undefined) delete process.env.CODEX_HOME; else process.env.CODEX_HOME = priorCodexHome;
    resetRolloutLookupState();
    SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/TopicResumeMap-slots.test.ts:cleanup' });
  });

  describe('on-disk shape and version-1 compatibility', () => {
    it('a version-1 entry (top-level legacy Claude fields, untagged) reads as the claude-code slot only', () => {
      const savedAt = new Date().toISOString();
      fs.writeFileSync(mapFile(), JSON.stringify({ '5': { uuid: CLAUDE_UUID, savedAt, sessionName: 'legacy' } }));
      writeClaudeTranscript(CLAUDE_UUID);
      expect(map.getSlotRaw(5, 'claude-code')).toMatchObject({ uuid: CLAUDE_UUID, savedAt, sessionName: 'legacy', parked: null });
      expect(map.getSlotRaw(5, 'codex-cli')).toBeNull();
      expect(map.get(5)).toBe(CLAUDE_UUID);
      expect(map.getForFramework(5, 'claude-code')).toBe(CLAUDE_UUID);
      expect(map.getForFramework(5, 'codex-cli')).toBeNull();
    });

    it('a version-1 entry tagged codex-cli is the codex-cli slot, and the claude-code slot is empty', () => {
      const codexId = uuidV7At(when, 1);
      fs.writeFileSync(mapFile(), JSON.stringify({
        '6': { uuid: codexId, savedAt: new Date().toISOString(), sessionName: 'cx', framework: 'codex-cli' },
      }));
      expect(map.getSlotRaw(6, 'codex-cli')?.uuid).toBe(codexId);
      expect(map.getSlotRaw(6, 'claude-code')).toBeNull();
      expect(map.get(6)).toBeNull();
    });

    it('saving a codex-cli id keeps the legacy Claude top-level fields byte-identical', () => {
      const savedAt = '2026-12-06T08:00:00.000Z';
      vi.useFakeTimers({ now: new Date('2026-12-06T09:00:00.000Z'), toFake: ['Date'] });
      try {
        fs.writeFileSync(mapFile(), JSON.stringify({ '5': { uuid: CLAUDE_UUID, savedAt, sessionName: 'legacy' } }));
        const codexId = uuidV7At(when, 2);
        expect(map.save(5, codexId, 'cx-sess', 'hook', 'codex-cli', 'codex-acct-a')).toBe(true);
        const e = rawMap()['5'];
        expect(e.uuid).toBe(CLAUDE_UUID);
        expect(e.savedAt).toBe(savedAt);
        expect(e.sessionName).toBe('legacy');
        expect(e.framework).toBe('claude-code');
        expect(e.slots['codex-cli']).toMatchObject({ uuid: codexId, sessionName: 'cx-sess', provenance: 'hook', accountId: 'codex-acct-a' });
        expect(e.slots['claude-code']).toBeUndefined();
      } finally {
        vi.useRealTimers();
      }
    });

    it('an untagged save writes only the Claude slot (no `slots` key) and never touches a Codex id', () => {
      const codexId = uuidV7At(when, 3);
      map.save(7, codexId, 'cx', 'hook', 'codex-cli');
      const before = rawMap()['7'].slots['codex-cli'];
      expect(map.save(7, CLAUDE_UUID, 'cl')).toBe(true);
      const e = rawMap()['7'];
      expect(e.uuid).toBe(CLAUDE_UUID);
      expect(e.framework).toBe('claude-code');
      expect(e.slots['codex-cli']).toEqual(before);

      expect(map.save(8, CLAUDE_UUID, 'cl')).toBe(true);
      const only = rawMap()['8'];
      expect(only.uuid).toBe(CLAUDE_UUID);
      expect(only.slots).toBeUndefined();
    });

    it('an untagged save is gated as a claude-code write', () => {
      const seen: string[] = [];
      map.setWriteGate((_t, fw) => { seen.push(fw); return { allowed: fw !== 'claude-code' }; });
      expect(map.save(9, CLAUDE_UUID, 'cl')).toBe(false);
      expect(seen).toEqual(['claude-code']);
      expect(fs.existsSync(mapFile())).toBe(false);
      expect(map.save(9, uuidV7At(when, 4), 'cx', 'hook', 'codex-cli')).toBe(true);
      expect(seen).toEqual(['claude-code', 'codex-cli']);
    });

    it('a framework with no slot, or an unsafe id, is not saved', () => {
      expect(map.save(10, CLAUDE_UUID, 's', 'hook', 'gemini-cli')).toBe(false);
      expect(map.save(10, '--dangerous', 's', 'hook', 'claude-code')).toBe(false);
      expect(map.save(10, '../escape', 's', 'hook', 'codex-cli')).toBe(false);
      expect(fs.existsSync(mapFile())).toBe(false);
    });
  });

  describe('getForFramework', () => {
    it('returns only the matching slot', () => {
      const codexId = uuidV7At(when, 5);
      writeClaudeTranscript(CLAUDE_UUID);
      writeRolloutIn(defaultCodexHome, codexId);
      map.save(11, CLAUDE_UUID, 'cl', 'hook', 'claude-code');
      map.save(11, codexId, 'cx', 'hook', 'codex-cli');
      expect(map.getForFramework(11, 'claude-code')).toBe(CLAUDE_UUID);
      expect(map.getForFramework(11, 'codex-cli')).toBe(codexId);
      expect(map.get(11)).toBe(CLAUDE_UUID);
      expect(map.getForFramework(11, 'gemini-cli')).toBeNull();
      expect(map.getForFramework(11, 'antigravity')).toBeNull();
    });

    it('a codex slot whose id exists only as a Claude transcript is not resumable', () => {
      const id = uuidV4Like(7);
      writeClaudeTranscript(id);
      map.save(12, id, 'cx', 'hook', 'codex-cli');
      expect(map.getForFramework(12, 'codex-cli')).toBeNull();
    });
  });

  describe('remove', () => {
    beforeEach(() => {
      map.save(13, CLAUDE_UUID, 'cl', 'hook', 'claude-code');
      map.save(13, uuidV7At(when, 8), 'cx', 'hook', 'codex-cli');
    });

    it('remove(topic) clears every slot and the entry', () => {
      map.remove(13);
      expect(map.getSlotRaw(13, 'claude-code')).toBeNull();
      expect(map.getSlotRaw(13, 'codex-cli')).toBeNull();
      expect(rawMap()['13']).toBeUndefined();
    });

    it('remove(topic, codex-cli) clears only the Codex slot', () => {
      map.remove(13, 'codex-cli');
      expect(map.getSlotRaw(13, 'codex-cli')).toBeNull();
      expect(map.getSlotRaw(13, 'claude-code')?.uuid).toBe(CLAUDE_UUID);
      expect(rawMap()['13'].slots).toBeUndefined();
    });

    it('remove(topic, claude-code) clears only the Claude slot, leaving a slots-only entry', () => {
      map.remove(13, 'claude-code');
      expect(map.getSlotRaw(13, 'claude-code')).toBeNull();
      expect(map.getSlotRaw(13, 'codex-cli')?.uuid).toBe(uuidV7At(when, 8));
      const e = rawMap()['13'];
      expect(e.uuid).toBeUndefined();
      expect(e.slots['codex-cli'].uuid).toBe(uuidV7At(when, 8));
    });

    it('remove with a framework that has no slot changes nothing', () => {
      const before = rawMap();
      map.remove(13, 'gemini-cli');
      expect(rawMap()).toEqual(before);
    });
  });

  describe('park / unpark per framework', () => {
    it('parks and un-parks one slot without touching the other', () => {
      const codexId = uuidV7At(when, 9);
      writeClaudeTranscript(CLAUDE_UUID);
      writeRolloutIn(defaultCodexHome, codexId);
      map.save(14, CLAUDE_UUID, 'cl', 'hook', 'claude-code');
      map.save(14, codexId, 'cx', 'hook', 'codex-cli');

      map.park(14, 'framework-switch', 'codex-cli');
      expect(map.getSlotRaw(14, 'codex-cli')?.parked).toBe('framework-switch');
      expect(map.getForFramework(14, 'codex-cli')).toBeNull();
      expect(map.getForFramework(14, 'claude-code')).toBe(CLAUDE_UUID);
      expect(map.getProvenance(14, 'codex-cli')).toBeNull();
      expect(map.getProvenance(14, 'claude-code')).toBe('hook');

      expect(map.unpark(14, 'claude-code')).toBe(false); // not parked
      expect(map.unpark(14, 'codex-cli')).toBe(true);
      expect(map.getSlotRaw(14, 'codex-cli')?.parked).toBeNull();
      expect(map.getForFramework(14, 'codex-cli')).toBe(codexId);
      expect(map.unpark(14, 'codex-cli')).toBe(false); // already un-parked
    });

    it('park with the default framework parks the Claude slot', () => {
      map.save(15, CLAUDE_UUID, 'cl');
      map.save(15, uuidV7At(when, 10), 'cx', 'hook', 'codex-cli');
      map.park(15, 'why');
      expect(map.getSlotRaw(15, 'claude-code')?.parked).toBe('why');
      expect(map.getSlotRaw(15, 'codex-cli')?.parked ?? null).toBeNull();
    });
  });

  describe('markFailedAttempt / parkFailedAttempt', () => {
    it('nothing to park before a failed attempt is marked', () => {
      map.save(16, uuidV7At(when, 11), 'cx', 'hook', 'codex-cli');
      expect(map.parkFailedAttempt(16, 'codex-cli')).toBeNull();
      expect(map.getSlotRaw(16, 'codex-cli')?.parked ?? null).toBeNull();
    });

    it('a mark for a different id than the slot holds is ignored', () => {
      map.save(16, uuidV7At(when, 11), 'cx', 'hook', 'codex-cli');
      map.markFailedAttempt(16, 'codex-cli', uuidV7At(when, 12), 'cx');
      expect(map.getSlotRaw(16, 'codex-cli')?.failedAttempt).toBeUndefined();
      expect(map.parkFailedAttempt(16, 'codex-cli')).toBeNull();
    });

    it('mark then park parks that slot and returns its id; a second park returns null', () => {
      const id = uuidV7At(when, 13);
      map.save(17, CLAUDE_UUID, 'cl');
      map.save(17, id, 'cx', 'hook', 'codex-cli');
      map.markFailedAttempt(17, 'codex-cli', id, 'cx');
      expect(map.getSlotRaw(17, 'codex-cli')?.failedAttempt).toMatchObject({ uuid: id, sessionName: 'cx' });
      expect(map.parkFailedAttempt(17, 'claude-code')).toBeNull(); // the other slot has no failed attempt
      expect(map.parkFailedAttempt(17, 'codex-cli')).toBe(id);
      expect(map.getSlotRaw(17, 'codex-cli')?.parked).toBe('resume-failed');
      expect(map.getSlotRaw(17, 'codex-cli')?.uuid).toBe(id); // parked, never deleted
      expect(map.getSlotRaw(17, 'claude-code')?.parked).toBeNull();
      expect(map.parkFailedAttempt(17, 'codex-cli')).toBeNull();
    });

    it('a new save after the mark replaces the slot, so nothing is parked', () => {
      const id = uuidV7At(when, 14);
      map.save(18, id, 'cx', 'hook', 'codex-cli');
      map.markFailedAttempt(18, 'codex-cli', id, 'cx');
      map.save(18, uuidV7At(when, 15), 'cx2', 'hook', 'codex-cli');
      expect(map.parkFailedAttempt(18, 'codex-cli')).toBeNull();
    });

    it('works on the Claude slot too (failedAttempt stored at top level)', () => {
      map.save(19, CLAUDE_UUID, 'cl');
      map.markFailedAttempt(19, 'claude-code', CLAUDE_UUID, 'cl');
      expect(rawMap()['19'].failedAttempt.uuid).toBe(CLAUDE_UUID);
      expect(map.parkFailedAttempt(19, 'claude-code')).toBe(CLAUDE_UUID);
      expect(rawMap()['19'].parked).toBe('resume-failed');
    });
  });

  describe('importCodexEntriesOnce', () => {
    it('imports only into empty slots, skips and reports the rest, and runs once', () => {
      const nowMs = Date.now();
      const fresh = new Date(nowMs - 60_000).toISOString();
      const ids = Object.fromEntries([20, 21, 22, 24, 25, 26, 27].map((n) => [n, uuidV7At(when, 100 + n)]));
      for (const n of [20, 21, 22, 24, 26, 27]) writeRolloutIn(defaultCodexHome, ids[n]);
      // 24 already holds a Codex id; 26 holds only a Claude id.
      const occupant = uuidV7At(when, 999);
      map.save(24, occupant, 'occupied', 'hook', 'codex-cli');
      map.save(26, CLAUDE_UUID, 'cl');

      const result = map.importCodexEntriesOnce([
        { topicKey: '20', rolloutId: ids[20], sessionName: 's20', savedAt: fresh },
        { topicKey: '21', rolloutId: ids[21], sessionName: 's21', savedAt: fresh, parked: true },
        { topicKey: '22', rolloutId: ids[22], sessionName: 's22', savedAt: new Date(nowMs - DAY_MS - 1).toISOString() },
        { topicKey: '23', rolloutId: '../escape', sessionName: 's23', savedAt: fresh },
        { topicKey: '24', rolloutId: ids[24], sessionName: 's24', savedAt: fresh },
        { topicKey: '25', rolloutId: ids[25], sessionName: 's25', savedAt: fresh }, // no rollout on disk
        { topicKey: '26', rolloutId: ids[26], sessionName: 's26', savedAt: fresh },
        { topicKey: '27', rolloutId: ids[27], sessionName: 's27', savedAt: new Date(nowMs - DAY_MS).toISOString() }, // exactly 24h: fresh
        { topicKey: 'slack:C1', rolloutId: ids[20], sessionName: 'sl', savedAt: fresh },
      ], nowMs);

      expect(result).not.toBeNull();
      expect(result!.imported.sort()).toEqual(['20', '26', '27']);
      expect(result!.skipped.sort()).toEqual(['21', '22', '23', '24', '25', 'slack:C1']);

      const s20 = map.getSlotRaw(20, 'codex-cli');
      expect(s20).toMatchObject({ uuid: ids[20], sessionName: 's20', savedAt: fresh, provenance: 'fence' });
      expect(map.getForFramework(20, 'codex-cli')).toBe(ids[20]);
      expect(map.getSlotRaw(24, 'codex-cli')?.uuid).toBe(occupant);
      expect(map.getSlotRaw(26, 'claude-code')?.uuid).toBe(CLAUDE_UUID);
      expect(map.getSlotRaw(26, 'codex-cli')?.uuid).toBe(ids[26]);
      for (const n of [21, 22, 23, 25]) expect(map.getSlotRaw(n, 'codex-cli')).toBeNull();
      expect(rawMap().__meta__.codexImportDoneAt).toBe(new Date(nowMs).toISOString());

      // Second call: already done — null, and a cleared slot is never refilled.
      map.remove(20, 'codex-cli');
      expect(map.importCodexEntriesOnce([{ topicKey: '20', rolloutId: ids[20], sessionName: 's20', savedAt: fresh }], nowMs)).toBeNull();
      expect(map.getSlotRaw(20, 'codex-cli')).toBeNull();
    });

    it('the __meta__ record is never read as a topic', () => {
      map.importCodexEntriesOnce([], Date.now());
      expect(rawMap().__meta__).toBeDefined();
      map.save(30, CLAUDE_UUID, 'cl');
      expect(rawMap().__meta__.codexImportDoneAt).toBeDefined();
      expect(map.importCodexEntriesOnce([], Date.now())).toBeNull();
    });

    it('a write gate that refuses codex-cli skips the entry', () => {
      const id = uuidV7At(when, 40);
      writeRolloutIn(defaultCodexHome, id);
      map.setWriteGate((_t, fw) => ({ allowed: fw !== 'codex-cli' }));
      const r = map.importCodexEntriesOnce([{ topicKey: '40', rolloutId: id, sessionName: 's', savedAt: new Date().toISOString() }]);
      expect(r).toEqual({ imported: [], skipped: ['40'] });
      expect(map.getSlotRaw(40, 'codex-cli')).toBeNull();
      // The refusal is temporary: the import stays open and imports once the gate allows it.
      // Nothing was written, so the map file may not exist yet; either way no done-mark.
      const before = fs.existsSync(mapFile()) ? rawMap() : {};
      expect(before.__meta__?.codexImportDoneAt).toBeUndefined();
      map.setWriteGate(null);
      const r2 = map.importCodexEntriesOnce([{ topicKey: '40', rolloutId: id, sessionName: 's', savedAt: new Date().toISOString() }]);
      expect(r2).toEqual({ imported: ['40'], skipped: [] });
      expect(rawMap().__meta__.codexImportDoneAt).toBeDefined();
    });
  });

  describe('Codex existence check: the account home first, then the default home', () => {
    it('a rollout only in the account home is found only when the resolver names that home', () => {
      const id = uuidV7At(when, 50);
      writeRolloutIn(accountCodexHome, id);
      map.save(50, id, 'cx', 'hook', 'codex-cli', 'codex-acct-a');
      expect(map.getForFramework(50, 'codex-cli')).toBeNull(); // no resolver: default home only

      resetRolloutLookupState();
      const resolver = vi.fn((acct: string, fw: string) => (acct === 'codex-acct-a' && fw === 'codex-cli' ? accountCodexHome : null));
      map.setAccountHomeResolver(resolver);
      expect(map.getForFramework(50, 'codex-cli')).toBe(id);
      expect(resolver).toHaveBeenCalledWith('codex-acct-a', 'codex-cli');

      resetRolloutLookupState();
      map.save(51, id, 'cx', 'hook', 'codex-cli', 'other-acct');
      expect(map.getForFramework(51, 'codex-cli')).toBeNull(); // resolver returns null → default home only
    });

    it('the account home is read before the default home', () => {
      const id = uuidV7At(when, 52);
      writeRolloutIn(accountCodexHome, id);
      // The default home exists and holds the same partition (without this id).
      writeRolloutIn(defaultCodexHome, uuidV7At(when, 53));
      map.setAccountHomeResolver(() => accountCodexHome);
      map.save(52, id, 'cx', 'hook', 'codex-cli', 'codex-acct-a');
      resetRolloutLookupState();
      expect(map.getForFramework(52, 'codex-cli')).toBe(id);
      // Found in the first partition read: the default home was never scanned.
      expect(rolloutLookupStats().hintedPartitionReads).toBe(1);
    });

    it('a rollout only in the default home is found second, after the account home misses', () => {
      const id = uuidV7At(when, 54);
      writeRolloutIn(defaultCodexHome, id);
      writeRolloutIn(accountCodexHome, uuidV7At(when, 55)); // account home exists, lacks this id
      map.setAccountHomeResolver(() => accountCodexHome);
      map.save(54, id, 'cx', 'hook', 'codex-cli', 'codex-acct-a');
      resetRolloutLookupState();
      expect(map.getForFramework(54, 'codex-cli')).toBe(id);
      expect(rolloutLookupStats().hintedPartitionReads).toBe(2);
    });

    it('a throwing resolver falls back to the default home; a slot with no account never calls it', () => {
      const id = uuidV7At(when, 56);
      writeRolloutIn(defaultCodexHome, id);
      const throwing = vi.fn(() => { throw new Error('boom'); });
      map.setAccountHomeResolver(throwing);
      map.save(56, id, 'cx', 'hook', 'codex-cli', 'codex-acct-a');
      expect(map.getForFramework(56, 'codex-cli')).toBe(id);
      expect(throwing).toHaveBeenCalledTimes(1);

      throwing.mockClear();
      map.save(57, id, 'cx', 'hook', 'codex-cli');
      expect(map.getForFramework(57, 'codex-cli')).toBe(id);
      expect(throwing).not.toHaveBeenCalled();
    });

    it('the default home is CODEX_HOME when set, else ~/.codex', () => {
      const alt = path.join(home, 'alt-codex');
      process.env.CODEX_HOME = alt;
      expect(TopicResumeMap.defaultCodexHome()).toBe(alt);
      delete process.env.CODEX_HOME;
      expect(TopicResumeMap.defaultCodexHome()).toBe(path.join(home, '.codex'));
    });
  });
});
