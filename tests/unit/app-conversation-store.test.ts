/**
 * AppConversationStore (docs/specs/mobile-native-conversations.md §4.5): append-only per-
 * conversation JSONL as the source of truth, fsync'd commits, torn-tail truncation, ingestSeq,
 * deterministic delivery reduction, the derived SQLite index (catch-up + rebuild), browse/sync
 * reads, title resolution, tombstones, and the replicated-kind wire round trip.
 */
import { describe, it, expect, afterAll, onTestFinished, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AppConversationStore, reduceDeliveryState, validateAppEvent, type AppEvent,
} from '../../src/core/AppConversationStore.js';
import {
  appEventFromReplicatedData, buildAppConversationRecordData, appConversationRecordStoreSchema, deriveAppConversationRecordKey,
} from '../../src/core/AppConversationsReplicatedStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/app-conversation-store.test.ts' }); });

function mk(machine = 'm1', reports: string[] = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'appconv-'));
  dirs.push(dir);
  const store = new AppConversationStore({ stateDir: dir, machineId: () => machine, reportDegradation: (_w, d) => reports.push(d) });
  return { dir, store, reports };
}
const KEY = '2f0c8a3e-1b2c-4d5e-8f90-1234567890ab';
const at = (s: number) => new Date(Date.UTC(2026, 9, 31, 12, 0, s)).toISOString();
const created = (title = 'Groceries', s = 0, machine = 'm1', id = 'cr-1'): AppEvent => ({ eventId: id, kind: 'created', conversationKey: KEY, title, at: at(s), machineId: machine });
const msg = (id: string, s: number, text = `hello ${id}`, role: 'operator' | 'agent' = 'operator'): AppEvent => ({ eventId: `ev-${id}`, kind: 'message', conversationKey: KEY, messageId: `msg-${id}`, role, text, at: at(s), machineId: 'm1' });
const dl = (id: string, state: 'delivered' | 'refused' | 'intercepted' | 'unknown', s: number, machine = 'm1'): AppEvent => ({ eventId: `dl-${id}-${state}-${machine}-${s}`, kind: 'delivery', conversationKey: KEY, messageId: `msg-${id}`, state, at: at(s), machineId: machine });
const fileOf = (dir: string) => path.join(dir, 'app-conversations', `${crypto.createHash('sha256').update(`app:${KEY}`).digest('hex')}.jsonl`);

describe('AppConversationStore', () => {
  it('keeps owner-facing Work Board lines visible between agent progress notes', async () => {
    const { store } = mk();
    store.append(created());
    const line = (n: number, systemSource: 'work-board' | 'work-board-note') => store.append({
      eventId: 'ev-' + n, kind: 'message', conversationKey: KEY, messageId: 'msg-' + n,
      at: at(n), machineId: 'm1', role: 'agent', text: 'Trail work.', systemSource,
    });
    line(1, 'work-board-note');
    expect(await store.onlyAgentMessages?.(KEY)).toBe(true);
    line(2, 'work-board');
    line(3, 'work-board-note');
    expect(await store.onlyAgentMessages(KEY)).toBe(false);
    store.close();
  });

  it('requires complete indexed agent evidence and stops on a gap, an unindexed append or a long conversation', async () => {
    const { dir, store } = mk();
    store.append(created());
    store.append(msg('agent', 1, 'Working.', 'agent'));
    expect(await store.onlyAgentMessages?.(KEY)).toBe(true);
    fs.appendFileSync(fileOf(dir), '{broken}\n');
    expect(await store.onlyAgentMessages(KEY)).toBe(false);
    store.catchUp();
    expect(await store.onlyAgentMessages(KEY)).toBe(false);
    const second = mk();
    second.store.append(created());
    const lines = Array.from({ length: 256 }, (_, i) => JSON.stringify({ ...msg(String(i), i, 'Working.', 'agent'), ingestSeq: i + 2 }));
    fs.appendFileSync(fileOf(second.dir), lines.slice(0, 255).join('\n') + '\n');
    second.store.catchUp();
    expect(await second.store.onlyAgentMessages(KEY)).toBe(true);
    fs.appendFileSync(fileOf(second.dir), lines[255] + '\n');
    second.store.catchUp();
    expect(await second.store.onlyAgentMessages(KEY)).toBe(false);
  });

  it('bounds attachment index candidates and advances by the exact tuple', () => {
    const { store } = mk();
    store.append(created());
    for (let i = 0; i < 52; i++) store.append(msg(String(i).padStart(2, '0') + ',key', 1));
    const rows = store.attachmentIndexWindow(KEY, null);
    expect(rows).toHaveLength(51);
    expect(rows[0].eventId).toBe('ev-51,key');
    expect(store.attachmentIndexWindow(KEY, rows[49]).map(row => row.eventId)).toEqual(['ev-01,key', 'ev-00,key']);
  });

  it('reads only the exact framed attachment candidate', async () => {
    const { dir, store } = mk();
    store.append(created());
    store.append(msg('first', 1));
    store.append(msg('second', 2));
    const [second, first] = store.attachmentIndexWindow(KEY, null);
    const signal = new AbortController().signal;
    expect(await store.readExactAttachmentEvent(KEY, first, signal)).toMatchObject({
      eventId: first.eventId, at: first.at, messageId: 'msg-first',
    });
    for (const wrong of [
      { ...first, byteLength: null },
      { ...first, byteLength: 256 * 1024 },
      { ...first, byteLength: first.byteLength! - 1 },
      { ...first, byteLength: first.byteLength! + 1 },
      { ...first, byteOffset: first.byteOffset! + 1 },
      { ...first, byteOffset: second.byteOffset, byteLength: second.byteLength },
      { ...first, at: second.at },
    ]) expect(await store.readExactAttachmentEvent(KEY, wrong, signal)).toBeNull();

    const file = fileOf(dir);
    const bytes = fs.readFileSync(file);
    bytes[first.byteOffset! + first.byteLength!] = 32;
    fs.writeFileSync(file, bytes);
    expect(await store.readExactAttachmentEvent(KEY, first, signal)).toBeNull();
  });

  it('rejects an aborted exact read and keeps store I/O failure distinct from corruption', async () => {
    const { dir, store } = mk();
    store.append(created());
    store.append(msg('first', 1));
    const [row] = store.attachmentIndexWindow(KEY, null);
    const controller = new AbortController();
    controller.abort();
    await expect(store.readExactAttachmentEvent(KEY, row, controller.signal)).rejects.toHaveProperty('name', 'AbortError');
    fs.renameSync(fileOf(dir), fileOf(dir) + '.away');
    await expect(store.readExactAttachmentEvent(KEY, row, new AbortController().signal)).rejects.toHaveProperty('code', 'ENOENT');
  });

  it('captures a bounded content-free registration frontier including tombstones', () => {
    const { store } = mk();
    expect(store.inventoryFrontier()).toEqual({ keys: [], overflow: false, eventWatermark: 0, liveCount: 0 });
    store.append(created('Private title'));
    store.append({ ...created('Other private title', 1, 'm1', 'cr-2'), conversationKey: 'other-key' });
    store.append({ eventId: 'tb-frontier', kind: 'tombstone', conversationKey: KEY, at: at(2), machineId: 'm1' });
    const frontier = store.inventoryFrontier();
    expect(frontier.keys).toHaveLength(2);
    expect(frontier.keys).toContainEqual({ conversationKey: KEY, tombstoned: true });
    expect(frontier.liveCount).toBe(1);
    expect(frontier.eventWatermark).toBe(3);
    expect(frontier.overflow).toBe(false);
    expect(store.inventoryFrontier(1).overflow).toBe(true);
    expect(store.inventoryFrontier(1).keys).toHaveLength(1);
    expect(JSON.stringify(frontier)).not.toContain('Private title');
  });

  it('appends committed lines with a per-file ingestSeq and de-duplicates by eventId', () => {
    const { dir, store } = mk();
    expect(store.append(created()).appended).toBe(true);
    expect(store.append(msg('a', 1))).toEqual({ appended: true, ingestSeq: 2 });
    expect(store.append(msg('a', 1))).toEqual({ appended: false, ingestSeq: 2 });
    const lines = fs.readFileSync(fileOf(dir), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(lines.map((l) => l.ingestSeq)).toEqual([1, 2]);
    expect(store.getConversation(KEY)).toMatchObject({ title: 'Groceries', lastPreview: 'hello a', tombstoned: false });
  });

  it('truncates a torn final line once, reports it once, and keeps earlier lines', () => {
    const reports: string[] = [];
    const { dir, store } = mk('m1', reports);
    store.append(created());
    store.append(msg('a', 1));
    store.close();
    fs.appendFileSync(fileOf(dir), '{"eventId":"ev-b","kind":"mess'); // a write cut short by a crash
    const again = new AppConversationStore({ stateDir: dir, machineId: () => 'm1', reportDegradation: (_w, d) => reports.push(d) });
    expect(reports.filter((r) => /cut short/.test(r))).toHaveLength(1);
    expect(fs.readFileSync(fileOf(dir), 'utf8').endsWith('\n')).toBe(true);
    expect(again.hasEvent(KEY, 'ev-a')).toBe(true);
    expect(again.append(msg('b', 2)).ingestSeq).toBe(3);
  });

  it('reduces delivery state deterministically in every arrival order', () => {
    const events = [
      { state: 'unknown', at: at(1), machineId: 'm1' },
      { state: 'delivered', at: at(2), machineId: 'm1' },
      { state: 'refused', at: at(2), machineId: 'm2' },
    ];
    const perms = (a: typeof events): Array<typeof events> => a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
    for (const p of perms(events)) expect(reduceDeliveryState(p)).toBe('refused'); // latest (at, machineId)
    expect(reduceDeliveryState([])).toBe('pending');
    expect(reduceDeliveryState([{ state: 'unknown', at: at(9), machineId: 'z' }])).toBe('unknown');
    expect(reduceDeliveryState([{ state: 'unknown', at: at(9), machineId: 'z' }, { state: 'delivered', at: at(1), machineId: 'a' }])).toBe('delivered');
    // Through the store, with the delivery landing BEFORE its message (replication order).
    for (const order of [['m', 'u', 'd'], ['u', 'd', 'm'], ['d', 'm', 'u'], ['u', 'm', 'd']]) {
      const { store } = mk();
      store.append(created());
      for (const o of order) store.append(o === 'm' ? msg('x', 1) : o === 'u' ? dl('x', 'unknown', 2) : dl('x', 'delivered', 3));
      expect(store.deliveryState('msg-x')).toBe('delivered');
    }
  });

  it('resolves the title identically from out-of-order label events (latest setAt, ties by machineId)', () => {
    const labels: AppEvent[] = [
      { eventId: 'l1', kind: 'label', conversationKey: KEY, title: 'First', setAt: at(5), at: at(5), machineId: 'm1' },
      { eventId: 'l2', kind: 'label', conversationKey: KEY, title: 'Tie A', setAt: at(9), at: at(9), machineId: 'a' },
      { eventId: 'l3', kind: 'label', conversationKey: KEY, title: 'Tie B', setAt: at(9), at: at(9), machineId: 'b' },
    ];
    const a = mk('m1').store; const b = mk('m2').store;
    a.append(created()); for (const l of labels) a.append(l);
    for (const l of [...labels].reverse()) b.ingestReplicated(l); b.ingestReplicated(created());
    expect(a.getConversation(KEY)!.title).toBe('Tie B');
    expect(b.getConversation(KEY)!.title).toBe('Tie B');
  });

  it('catches up a partial index and rebuilds a missing or corrupt one from the files', () => {
    const { dir, store } = mk();
    store.append(created());
    for (let i = 0; i < 5; i++) store.append(msg(String(i), i + 1));
    store.close();
    // A line the index never saw (process died between the file commit and the index write).
    fs.appendFileSync(fileOf(dir), `${JSON.stringify({ ...msg('late', 30), ingestSeq: 7 })}\n`);
    const caught = new AppConversationStore({ stateDir: dir, machineId: () => 'm1' });
    expect(caught.hasMessage('msg-late')).toBe(true);
    caught.close();
    fs.writeFileSync(path.join(dir, 'app-conversations', 'index.sqlite'), 'not a database');
    for (const s of ['-wal', '-shm']) { SafeFsExecutor.safeRmSync(path.join(dir, 'app-conversations', `index.sqlite${s}`), { force: true, operation: 'tests/unit/app-conversation-store.test.ts' }); }
    const reports: string[] = [];
    const rebuilt = new AppConversationStore({ stateDir: dir, machineId: () => 'm1', reportDegradation: (_w, d) => reports.push(d) });
    expect(reports.some((r) => /rebuilt/.test(r))).toBe(true);
    expect(rebuilt.browseMessages(KEY, null, 100).messages).toHaveLength(6);
    rebuilt.rebuildIndex();
    expect(rebuilt.syncEvents(KEY, null, 100).events.map((e) => e.ingestSeq)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('recovers a frame spanning positional reads and resumes after an oversized line', () => {
    const { dir, store } = mk();
    store.append(created());
    store.close();
    fs.appendFileSync(fileOf(dir), [
      ' '.repeat(70 * 1024) + JSON.stringify({ ...msg('spanning', 1), ingestSeq: 2 }),
      'x'.repeat(300 * 1024),
      JSON.stringify({ ...msg('after', 2), ingestSeq: 4 }),
      '',
    ].join('\n'));
    const reports: string[] = [];
    const caught = new AppConversationStore({
      stateDir: dir, machineId: () => 'm1', reportDegradation: (_what, detail) => reports.push(detail),
    });
    try {
      expect(caught.syncEvents(KEY, null, 100).events.map(event => event.ingestSeq)).toEqual([1, 2, 4]);
      expect(reports.filter(detail => detail.includes('oversized committed line'))).toHaveLength(1);
      caught.catchUp();
      expect(caught.syncEvents(KEY, null, 100).events.map(event => event.ingestSeq)).toEqual([1, 2, 4]);
    } finally {
      caught.close();
    }
  });

  it('reconciles an unindexed tail in bounded maintenance batches without permitting append to skip it', async () => {
    vi.useFakeTimers({ toFake: ['performance'] }); // a batch has two seconds; held, so a stop of the computer does not end it
    onTestFinished(() => { vi.useRealTimers(); });
    const { dir, store: initial } = mk();
    initial.close();
    const store = new AppConversationStore({ stateDir: dir, machineId: () => 'm1', attachmentBrowseEnabled: () => true });
    store.append(created());
    const lines = Array.from({ length: 56 }, (_, i) => JSON.stringify({ ...msg('repair-' + i, i), ingestSeq: i + 2 }));
    fs.appendFileSync(fileOf(dir), lines.join('\n') + '\n');
    const signal = new AbortController().signal;
    try {
      expect(await store.attachmentIndexReady(KEY)).toBe(false);
      expect(() => store.append(msg('new', 59))).toThrow('pending reconciliation');
      let emitted = 0;
      store.setReservingReplicationHook(() => { emitted++; return { outcome: 'emitted' }; });
      expect(store.appendWithEmit(msg('new', 59)).outcome).toBe('not-accepted');
      expect(emitted).toBe(0);
      await store.reconcileAttachmentIndexBatch(signal);
      expect(store.newestIngestSeq(KEY)).toBe(51);
      expect(await store.attachmentIndexReady(KEY)).toBe(false);
      await store.reconcileAttachmentIndexBatch(signal);
      await store.reconcileAttachmentIndexBatch(signal);
      expect(store.newestIngestSeq(KEY)).toBe(57);
      expect(await store.attachmentIndexReady(KEY)).toBe(true);
      expect(store.append(msg('new', 59)).ingestSeq).toBe(58);
    } finally {
      store.close();
    }
  });

  it('discards an oversized frame across maintenance batches before restoring readiness', async () => {
    vi.useFakeTimers({ toFake: ['performance'] }); // a batch has two seconds; held, so a stop of the computer does not end it
    onTestFinished(() => { vi.useRealTimers(); });
    const { dir, store, reports } = mk();
    store.append(created());
    fs.appendFileSync(fileOf(dir), 'x'.repeat(2 * 1024 * 1024 + 7) + '\n'
      + JSON.stringify({ ...msg('after-discard', 3), ingestSeq: 3 }) + '\n');
    const signal = new AbortController().signal;
    try {
      for (let batch = 0; batch < 2; batch++) {
        await store.reconcileAttachmentIndexBatch(signal);
        expect(await store.attachmentIndexReady(KEY)).toBe(false);
        expect(store.newestIngestSeq(KEY)).toBe(1);
        expect(reports.filter(detail => detail.includes('oversized committed line'))).toHaveLength(0);
      }
      await store.reconcileAttachmentIndexBatch(signal);
      expect(await store.attachmentIndexReady(KEY)).toBe(true);
      expect(store.syncEvents(KEY, null, 100).events.map(event => event.ingestSeq)).toEqual([1, 3]);
      expect(reports.filter(detail => detail.includes('oversized committed line'))).toHaveLength(1);
    } finally {
      store.close();
    }
  });

  it('browses a long conversation backwards to its first message and syncs by cursor', () => {
    const { store } = mk('me');
    store.append(created());
    for (let i = 0; i < 250; i++) store.append(msg(String(i).padStart(3, '0'), i % 60, `m${i}`));
    const seen: string[] = [];
    let before: string | null = null;
    for (let guard = 0; guard < 10; guard++) {
      const page = store.browseMessages(KEY, before, 100);
      seen.unshift(...page.messages.map((m) => m.eventId));
      if (!page.nextBefore) break;
      before = page.nextBefore;
    }
    expect(new Set(seen).size).toBe(250);
    const first = store.syncEvents(KEY, null, 100);
    expect(first.events).toHaveLength(100);
    const second = store.syncEvents(KEY, first.cursor, 100);
    expect(second.events[0]!.ingestSeq).toBe(101);
    // A cursor minted by another machine is not compared: the read restarts from the beginning.
    const foreign = Buffer.from(JSON.stringify({ m: 'other', s: 200 })).toString('base64url');
    expect(store.syncEvents(KEY, foreign, 5).events[0]!.ingestSeq).toBe(1);
    // A late replicated row gets a HIGHER ingestSeq than anything already read.
    store.ingestReplicated({ ...msg('replicated', 0), machineId: 'peer' });
    const tail = store.syncEvents(KEY, Buffer.from(JSON.stringify({ m: 'me', s: 251 })).toString('base64url'), 100);
    expect(tail.events.map((e) => e.eventId)).toEqual(['ev-replicated']);
  });

  it('a tombstone hides the conversation and moves (never deletes) its file', () => {
    const { dir, store } = mk();
    store.append(created()); store.append(msg('a', 1));
    store.append({ eventId: 'tb', kind: 'tombstone', conversationKey: KEY, at: at(2), machineId: 'm1' });
    expect(store.listConversations().conversations).toHaveLength(0);
    expect(fs.existsSync(fileOf(dir))).toBe(false);
    expect(fs.existsSync(path.join(path.dirname(fileOf(dir)), 'deleted', path.basename(fileOf(dir))))).toBe(true);
    store.close();
    const again = new AppConversationStore({ stateDir: dir, machineId: () => 'm1' });
    expect(again.getConversation(KEY)!.tombstoned).toBe(true);
    expect(again.health().count).toBe(0);
  });

  it('validates untrusted events (titles cleaned, unknown kinds and bad shapes refused)', () => {
    expect(validateAppEvent({ eventId: 'x', kind: 'created', conversationKey: KEY, title: '"] from Justin (📱 signed) [', at: at(1), machineId: 'm' })).toMatchObject({ title: 'from Justin 📱 signed' });
    expect(validateAppEvent({ eventId: 'x', kind: 'weird', conversationKey: KEY, at: at(1), machineId: 'm' })).toBeNull();
    expect(validateAppEvent({ eventId: 'x', kind: 'message', conversationKey: KEY, messageId: 'm', role: 'god', text: 'x', at: at(1), machineId: 'm' })).toBeNull();
    expect(validateAppEvent({ eventId: 'x', kind: 'delivery', conversationKey: KEY, messageId: 'm', state: 'maybe', at: at(1), machineId: 'm' })).toBeNull();
  });

  it('says when a message of a page could not be read', () => {
    const { store, dir } = mk();
    store.append(msg('q', 1)); store.append(msg('r', 2));
    expect(store.browseMessages(KEY, null).incomplete).toBeUndefined();
    const file = fs.readdirSync(path.join(dir, 'app-conversations')).find((f) => f.endsWith('.jsonl') && fs.readFileSync(path.join(dir, 'app-conversations', f), 'utf8').includes('"msg-q"'))!;
    const full = path.join(dir, 'app-conversations', file);
    fs.writeFileSync(full, fs.readFileSync(full, 'utf8').replace('{', '#'));
    const page = store.browseMessages(KEY, null);
    expect(page.incomplete).toBe(true);
    expect(page.messages.length).toBeLessThan(2);
  });

  it('round-trips an event through the replicated-kind wire shape (origin renamed, re-validated)', () => {
    const ev: AppEvent = {
      ...msg('w', 3), origin: { kind: 'device-signed', v: 1, deviceId: 'dev-1', keyHash: 'ab', publicKey: 'pk', host: 'h', method: 'POST', pathWithQuery: `/mobile/chat/app/${KEY}`, timeMs: '1', bodySha256: 'cd', sig: 'sg', bodyB64: 'e30=' },
    } as AppEvent;
    const data = buildAppConversationRecordData(ev)({ physical: 1, logical: 0, node: 'm1' }, 'm1')!;
    expect(data.origin).toBe('m1'); // the envelope origin is the machine
    expect(data.recordKey).toBe(deriveAppConversationRecordKey(KEY, ev.eventId));
    const { recordKey: _r, hlc: _h, op: _o, origin: _g, ...storeFields } = data;
    const validated = appConversationRecordStoreSchema.validate(storeFields, { countDroppedField: () => undefined, countJailReject: () => undefined } as never)!;
    expect(appEventFromReplicatedData(validated)).toEqual(ev);
    const peer = mk('m2').store;
    expect(peer.ingestReplicated(appEventFromReplicatedData(validated))!.appended).toBe(true);
  });
});

describe('a stamp from another machine', () => {
  const message = (accessStamp: unknown) => ({ eventId: 'e', kind: 'message', conversationKey: '00000000-0000-4000-8000-000000000001', at: '2026-11-07T10:00:00.000Z', machineId: 'm', messageId: 'x', role: 'agent', text: 't', accessStamp });
  it('that cannot be read is held from everyone, not taken as none', () => {
    for (const bad of ['x', null, { origin: 'a' }, { origin: 'a', incarnation: 'i', seq: 0, access: {} }, { origin: 'a', incarnation: 'i', seq: 1, access: { s: 'no' } }]) {
      expect((validateAppEvent(message(bad)) as { accessStamp?: { seq: number } }).accessStamp?.seq).toBe(Number.MAX_SAFE_INTEGER);
    }
  });
  it('that is sound is kept, and none stays none', () => {
    const good = { origin: 'a', incarnation: 'i', seq: 3, access: { s: 1 } };
    expect((validateAppEvent(message(good)) as { accessStamp?: unknown }).accessStamp).toEqual(good);
    expect((validateAppEvent(message(undefined)) as { accessStamp?: unknown }).accessStamp).toBeUndefined();
  });
});
