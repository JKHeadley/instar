/**
 * A change of a learned skill waits until another session has read exactly this text. Real protocol, real version store,
 * real reconciler; every skill here is invented.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { LearnedSkillReconciler } from '../../src/monitoring/LearnedSkillReconciler.js';
import { CommitProtocol, fileHashOf } from '../../src/monitoring/skillLearning/CommitProtocol.js';
import { VersionStore } from '../../src/monitoring/skillLearning/VersionStore.js';

const NAME = 'water-the-plants';
const skill = (body: string): string => ['---', `name: ${NAME}`, 'description: "Use when somebody asks how to water the plants."', 'metadata:',
  '  instar-learned-origin: "skill-learning-sentinel"', '  instar-learned-state: "active"', '---', body].join('\n');

describe('a learned skill changes only after another session has read the change', () => {
  let root: string;
  let versions: VersionStore;
  let protocol: CommitProtocol;
  let told: Array<{ op: string; harm: boolean }>;
  const file = () => path.join(root, '.instar/skills', NAME, 'SKILL.md');
  const text = () => fs.readFileSync(file(), 'utf-8');
  const open = () => versions.openProposals(NAME);
  /** A fresh protocol and store over the same files, as after a restart of the server. */
  const boot = () => {
    const stateDir = path.join(root, '.instar');
    versions = new VersionStore({ stateDir, machineId: 'm_one' });
    const reconciler = new LearnedSkillReconciler({ projectDir: root, stateDir, machineId: 'm_one', enabledFrameworks: () => ['claude-code'], tickMinutes: 10 });
    const fence = { acquireFence: () => ({ ok: true as const, epoch: 1, fence: 'local' as const }), peekEpoch: () => 1, medium: () => 'local' as const };
    protocol = new CommitProtocol({ projectDir: root, stateDir, machineId: 'm_one', fence, versions, reconciler, onProposal: (p) => told.push({ op: p.op, harm: p.harm }) });
  };
  const patch = (body: string, reading?: { harm?: boolean }) => protocol.write('patch', NAME, skill(body), { expectedPrevHash: versions.expectedPrevHash(NAME), reading });
  const read = (verdict: 'pass' | 'refuse', note?: string) => versions.recordReading(NAME, open().at(-1)!.id, verdict, { reader: 'reader', note });

  beforeEach(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-reading-'));
    fs.mkdirSync(path.join(root, '.instar/skills'), { recursive: true });
    told = [];
    boot();
    const first = () => protocol.write('create', NAME, skill('# one'), { expectedPrevHash: null });
    expect(await first()).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(fs.existsSync(file())).toBe(false);
    read('pass');
    expect(await first()).toMatchObject({ ok: true, version: 1 });
    told.length = 0;
  });
  afterEach(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/skill-learning-reading.test.ts' }); });

  it('keeps the present text while a correction waits, asks once however often it comes back, and makes it after the reading', async () => {
    for (let i = 0; i < 3; i++) expect(await patch('# two')).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(text()).toBe(skill('# one'));
    expect(told).toEqual([{ op: 'patch', harm: false }]);
    expect(versions.readBody(NAME, open()[0].fileHash)).toBe(skill('# two'));
    read('pass');
    boot(); // the reading outlives a restart
    expect(await patch('# two')).toMatchObject({ ok: true, version: 2 });
    expect(text()).toBe(skill('# two'));
    expect(open()).toEqual([]);
  });

  it('a refused change is never made, also when a second reading says yes; another text may be proposed', async () => {
    await patch('# bad');
    read('refuse', 'it waters too much');
    read('pass');
    expect(await patch('# bad')).toMatchObject({ ok: false, reason: 'reading-refused', detail: 'it waters too much' });
    expect(await patch('# better')).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(text()).toBe(skill('# one'));
  });

  it('a read change that also needs the owner is not made before the owner has agreed, however it comes back', async () => {
    const again = (over: object) => protocol.write('patch', NAME, skill('# two'), { expectedPrevHash: versions.expectedPrevHash(NAME), ...over });
    await again({ reading: { topicIds: ['7'], ownerTap: true } });
    read('pass');
    for (const over of [{}, { reading: { topicIds: ['7'], ownerTap: true } }, { reading: { topicIds: ['7'] } }]) {
      expect(await again(over)).toMatchObject({ ok: false, reason: 'awaiting-reading' });
      expect(text()).toBe(skill('# one'));
    }
    expect(open()).toHaveLength(1);
    expect(await again({ ownerTapped: true })).toMatchObject({ ok: true, version: 2 });
    expect(text()).toBe(skill('# two'));
  });

  it('a create or patch that comes with its origin is only proposed, also after its reading', async () => {
    const propose = () => patch('# two', {});
    await propose();
    read('pass');
    expect(await propose()).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(text()).toBe(skill('# one'));
    expect(await patch('# two')).toMatchObject({ ok: true, version: 2 });
  });

  it('a reading counts for its own text and for the text it replaces, for nothing else', async () => {
    await patch('# two');
    read('pass');
    expect(await patch('# two, and more')).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(await protocol.write('revert', NAME, skill('# two'), { expectedPrevHash: versions.expectedPrevHash(NAME) })).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    // The present text changes after the reading: that reading is spent.
    const locked = skill('# one').replace('"active"', '"operator-owned"');
    expect(await protocol.write('lock', NAME, locked, { expectedPrevHash: fileHashOf(skill('# one')) })).toMatchObject({ ok: true });
    expect(await patch('# two')).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(text()).toBe(locked);
  });

  it('a put-back for harm asks for its reading at once and is not held up by a waiting correction', async () => {
    await patch('# two');
    await protocol.write('revert', NAME, skill('# nought'), { expectedPrevHash: versions.expectedPrevHash(NAME), reading: { harm: true } });
    expect(told).toEqual([{ op: 'patch', harm: false }, { op: 'revert', harm: true }]);
    expect(text()).toBe(skill('# one'));
  });

  it('retirement by the loop waits for its reading; the owner\'s own goes at once', async () => {
    const from = path.dirname(file());
    const to = path.join(root, '.instar/skill-learning/retired', NAME);
    expect(await protocol.move('retire', NAME, from, to)).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(text()).toBe(skill('# one'));
    expect(await protocol.move('retire', NAME, from, to, { ownerAct: true })).toMatchObject({ ok: true });
    expect(fs.existsSync(file())).toBe(false);
  });

  it('an edit by hand is still found and kept, not turned into a proposal', async () => {
    fs.writeFileSync(file(), skill('# my own words'));
    expect(await patch('# two')).toMatchObject({ ok: false, reason: 'user-edit-conflict' });
    expect(text()).toContain('# my own words');
    expect(open()).toEqual([]);
  });

  it('readings that cannot be looked up change nothing', async () => {
    await patch('# two');
    read('pass');
    versions.openProposals = () => { throw new Error('disk'); };
    expect(await patch('# two')).toMatchObject({ ok: false, reason: 'awaiting-reading' });
    expect(text()).toBe(skill('# one'));
  });
});
