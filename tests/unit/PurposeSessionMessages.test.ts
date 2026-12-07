/**
 * S11 amendment ask 1: session-to-session messages and Chief of Staff check-ins as direction evidence, read from the
 * local message store (docs/specs/project-momentum-s11-purpose-review.md, "Amendment after PR review").
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { readStoreWindow, projectSessionMessages, projectSessionMessageRead, type StoreFs } from '../../src/core/PurposeSessionMessages.js';
import { gatherEvidence, type EvidenceSources } from '../../src/core/PurposeEvidence.js';

const W = { start: Date.parse('2026-11-29T17:00:00Z'), end: Date.parse('2026-11-29T21:00:00Z') };
const env = (id: string, fromSession: string, toSession: string, createdAt: string, extra: Record<string, unknown> = {}) => JSON.stringify({
  schemaVersion: 1, message: { id, from: { agent: 'echo', session: fromSession, machine: 'm1' }, to: { agent: 'echo', session: toSession, machine: 'local' }, type: 'info', priority: 'medium', subject: `subject ${id}`, body: `body ${id}`, createdAt, ttlMinutes: 60, ...extra },
  transport: {}, delivery: { phase: 'delivered' },
});
const memFs = (files: Record<string, string>, opts: { listFails?: boolean } = {}): StoreFs => ({
  list: async () => { if (opts.listFails) throw new Error('EACCES'); return Object.keys(files); },
  read: async (f) => { const name = f.split('/').pop()!; if (!(name in files)) throw new Error('ENOENT'); return files[name]; },
});
const ENGINE = new Set(['echo-engine-feature-optimization']);
const COS = new Set(['echo-chief-of-staff']);

describe('S11 amendment ask 1: the message store read', () => {
  it('keeps the window\'s messages the project session sent, naming the Chief of Staff check-in and the other session', async () => {
    const snap = await readStoreWindow('/s', W, memFs({
      'a.json': env('a', 'echo-engine-feature-optimization', 'echo-chief-of-staff', '2026-11-29T18:00:00Z'),
      'b.json': env('b', 'echo-engine-feature-optimization', 'echo-pipeline-strategy', '2026-11-29T19:00:00Z'),
      'c.json': env('c', 'echo-pipeline-strategy', 'echo-chief-of-staff', '2026-11-29T19:30:00Z'),
      'd.json': env('d', 'echo-engine-feature-optimization', 'echo-chief-of-staff', '2026-11-29T12:00:00Z'),
    }));
    const out = projectSessionMessages(snap, 'echo', ENGINE, COS);
    expect(Array.isArray(out) && out.map((m) => [m.id, m.to])).toEqual([['a', 'the Chief of Staff (check-in)'], ['b', 'session echo-pipeline-strategy']]);
  });

  it('one unreadable envelope is named and skipped, and the rest of the store still reads', async () => {
    const snap = await readStoreWindow('/s', W, memFs({ 'a.json': env('a', 'echo-engine-feature-optimization', 'x', '2026-11-29T18:00:00Z'), 'b.json': '{broken' }));
    expect(snap).toMatchObject({ ok: true, skipped: ['b.json'] });
    expect(projectSessionMessages(snap, 'echo', ENGINE, COS)).toMatchObject([{ id: 'a' }]);
  });
  it('a project with no running session and no named session on its posts is a known-empty read; a store that cannot be listed is a failed read', async () => {
    const ok = await readStoreWindow('/s', W, memFs({ 'a.json': env('a', 'echo-other', 'x', '2026-11-29T18:00:00Z') }));
    expect(projectSessionMessages(ok, 'echo', new Set(), COS)).toEqual([]);
    expect(projectSessionMessages(ok, 'echo', ENGINE, COS)).toEqual([]);
    const failed = await readStoreWindow('/s', W, memFs({}, { listFails: true }));
    expect(projectSessionMessages(failed, 'echo', ENGINE, COS)).toBeNull();
  });
  it('another machine owning the conversation is unknown for that project only; an app conversation is unknown', async () => {
    const snap = readStoreWindow('/s', W, memFs({ 'a.json': env('a', 'echo-engine-feature-optimization', 'echo-chief-of-staff', '2026-11-29T18:00:00Z') }));
    let reads = 0;
    const read = (key: string, owner: string) => projectSessionMessageRead({ conversationKey: key, agentName: 'echo', ownerMachine: owner, selfMachine: 'm-studio', sessions: () => ENGINE, cosSessions: () => COS, snapshot: () => { reads++; return snap; } });
    expect(await read('telegram:141868', 'm-laptop')).toEqual({ unknown: "the project's session messages are kept on m-laptop" });
    expect(reads).toBe(0);
    expect(await read('telegram:150026', 'm-studio')).toMatchObject([{ id: 'a', to: 'the Chief of Staff (check-in)' }]);
    expect(await read('app:00000000-0000-0000-0000-000000000000', 'm-studio')).toMatchObject({ unknown: expect.stringMatching(/app conversation/) });
  });
  it('reads a real store directory without writing anything to it', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-msgstore-'));
    try {
      fs.writeFileSync(path.join(dir, 'a.json'), env('a', 'echo-engine-feature-optimization', 'echo-chief-of-staff', '2026-11-29T18:00:00Z'));
      const before = fs.readdirSync(dir);
      const snap = await readStoreWindow(dir, W, { list: (d) => fs.promises.readdir(d), read: (f) => fs.promises.readFile(f, 'utf8') });
      expect(snap).toMatchObject({ ok: true, messages: [{ id: 'a' }] });
      expect(fs.readdirSync(dir)).toEqual(before);
      const missing = await readStoreWindow(path.join(dir, 'nope'), W, { list: (d) => fs.promises.readdir(d), read: (f) => fs.promises.readFile(f, 'utf8') });
      expect(missing).toMatchObject({ ok: false, failed: true });
    } finally { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PurposeSessionMessages.test.ts:cleanup' }); }
  });
});

describe('S11 amendment ask 1: the evidence reader honours unknown', () => {
  const src = (over: Partial<EvidenceSources> = {}): EvidenceSources => ({ mergedPrs: () => [], openPrs: () => [], outgoing: () => [], sessionMessages: () => [], checks: () => [], lifecycle: () => 'active', machines: () => [], ...over });
  it('session messages become in-progress message items with no requester; an unknown source is listed, never read as empty', () => {
    const e = gatherEvidence([], src({ sessionMessages: () => [{ id: 'a', at: W.start + 10, to: 'the Chief of Staff (check-in)', subject: 'progress', body: 'pushed the advisor trial' }] }), 'telegram:141868', W, W.end + 1);
    expect(e.inProgress).toMatchObject([{ ref: 'smsg:a', source: 'message', replyLink: null }]);
    expect(e.unknownSources).toBeUndefined();
    const app = gatherEvidence([], src({ outgoing: () => ({ unknown: 'an app conversation\'s posts are not read' }), sessionMessages: () => ({ unknown: 'kept on m-laptop' }) }), 'telegram:141868', W, W.end + 1);
    expect(app.couldntCheck).toBeNull();
    expect(app.unknownSources).toHaveLength(2);
    expect((app.coverage as { unknown?: string[] }).unknown).toHaveLength(2);
    // Not wired at all is unknown too.
    const unwired = gatherEvidence([], { ...src(), sessionMessages: undefined }, 'telegram:141868', W, W.end + 1);
    expect(unwired.unknownSources?.[0]).toMatch(/not wired/);
    // A failed store read stays a failed reader: the project is couldn't-check.
    expect(gatherEvidence([], src({ sessionMessages: () => null }), 'telegram:141868', W, W.end + 1).couldntCheck).toMatch(/session-to-session/);
  });
});
