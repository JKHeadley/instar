/**
 * User Intent Alignment: record validation, sealed words and the local ledger store
 * (docs/specs/user-intent-alignment.md §2).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateIntentRecord, recordKeyOf, isCoverageOnly, intentRequestStoreSchema, INTENT_REQUEST_STORE, INTENT_RECEIPT_STORE } from '../../src/intentAlignment/IntentRecords.js';
import { seal, unseal, keyedTextHash, sourceKeyId, SourceKeyStore, newSourceKey } from '../../src/intentAlignment/SealedQuotes.js';
import { IntentStore } from '../../src/intentAlignment/IntentStore.js';
import { startUserIntentAlignment } from '../../src/intentAlignment/runtime.js';
import type { ReceiptRecord } from '../../src/intentAlignment/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'uia-rec-')); });
afterEach(() => { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/intent-alignment-records.test.ts' }); });

function receipt(over: Partial<ReceiptRecord> = {}): ReceiptRecord {
  return {
    t: 'receipt', sourceKey: 'telegram:default:telegram_42:7', provider: 'telegram', conversationKey: 'telegram:42', nativeId: '7',
    at: '2026-12-02T10:00:00.000Z', aliases: [], identity: 'verified', requester: 'owner-1', role: 'owner', textHash: 'a'.repeat(64),
    status: 'pending', attempts: 0, rejudged: false, asks: [], confined: false, backfill: false, identityPasses: 0, ...over,
  };
}

describe('validateIntentRecord', () => {
  it('accepts a well-formed receipt and rejects malformed ones', () => {
    expect(validateIntentRecord(receipt())).not.toBeNull();
    const ask = { kind: 'more-of' as const, targetId: 'ir-0123456789abcdef0123' };
    expect(validateIntentRecord(receipt({ attachment: 'read', answersRead: 2, partOf: 'telegram:default:telegram_42:6', earlier: [{ at: '2026-12-02T10:05:00.000Z', asks: [ask] }] }))).not.toBeNull();
    for (const bad of [{ attachment: 'seen' }, { answersRead: -1 }, { partOf: 7 }, { earlier: [{ at: 'yesterday', asks: [ask] }] }]) expect(validateIntentRecord({ ...receipt(), ...bad }), JSON.stringify(bad)).toBeNull();
    expect(validateIntentRecord({ ...receipt(), t: 'nope' })).toBeNull();
    expect(validateIntentRecord({ ...receipt(), at: 'yesterday' })).toBeNull();
    expect(validateIntentRecord({ ...receipt(), asks: [{ kind: 'not-a-kind' }] })).toBeNull();
    expect(validateIntentRecord({ ...receipt(), sealedText: { iv: 'x', ct: '!!', tag: 'y' } })).toBeNull();
  });

  it('keys each record by its kind and identity', () => {
    expect(recordKeyOf(receipt())).toMatch(/^rc-/);
    expect(recordKeyOf({ t: 'tombstone', sourceKey: 'telegram:default:telegram_42:7', at: '2026-12-02T10:00:00.000Z' })).toMatch(/^tb-/);
  });

  it('a receipt with no request or promise is coverage-only; one that makes a request is not', () => {
    expect(isCoverageOnly({ ...receipt(), status: 'judged', asks: [{ kind: 'conversation' }] })).toBe(true);
    expect(isCoverageOnly({ ...receipt(), status: 'judged', asks: [{ kind: 'new-request', requestId: 'ir-abc' }] })).toBe(false);
  });

  it('the store schema refuses a record whose key does not match its content', () => {
    const rec = receipt();
    const ok = intentRequestStoreSchema.validate({ rec, recordKey: recordKeyOf(rec) }, {} as never);
    const bad = intentRequestStoreSchema.validate({ rec, recordKey: 'rc-somethingelse' }, {} as never);
    const forgedCursor = { t: 'cursor', machineId: 'm1', log: 'telegram', fileId: '1:2:3', offset: 0, lastMessageId: null, coveredFrom: null, updatedAt: '2026-12-02T10:00:00.000Z' } as const;
    expect(intentRequestStoreSchema.validate({ rec: forgedCursor, recordKey: recordKeyOf(forgedCursor as never), origin: 'm2' }, {} as never)).toBeNull();
    expect(ok).not.toBeNull();
    expect(bad).toBeNull();
  });
});

describe('sealed words', () => {
  it('round-trips under the right key and reads null under a wrong one', () => {
    const k = newSourceKey();
    const blob = seal(k, { quotes: ['please fix the sync'] });
    expect(unseal(k, blob)).toEqual({ quotes: ['please fix the sync'] });
    expect(unseal(newSourceKey(), blob)).toBeNull();
  });

  it('the text hash is keyed: same text under different keys does not link', () => {
    expect(keyedTextHash(newSourceKey(), 'x')).not.toBe(keyedTextHash(newSourceKey(), 'x'));
  });

  it('a revoked key is destroyed, never served and never re-created or accepted', () => {
    const ks = new SourceKeyStore(dir);
    const sk = 'telegram:default:telegram_42:7';
    const k = ks.keyFor(sk)!;
    expect(ks.get(sk)?.equals(k)).toBe(true);
    ks.revoke(sk);
    expect(ks.get(sk)).toBeNull();
    expect(ks.keyFor(sk)).toBeNull();
    expect(ks.put(sk, newSourceKey())).toBe(false);
    expect(ks.putById(sourceKeyId(sk), newSourceKey())).toBe(false);
    expect(fs.existsSync(path.join(dir, SourceKeyStore.folderName(), `${sourceKeyId(sk)}.key`))).toBe(false);
    // A fresh store instance (restart) still honours the revoke.
    expect(new SourceKeyStore(dir).keyFor(sk)).toBeNull();
  });

  it('reads an unchanged key from disk once and sees at once what another program did to the file', () => {
    const ks = new SourceKeyStore(dir);
    const id = sourceKeyId('telegram:default:telegram_42:8');
    const read = vi.spyOn(fs, 'readFileSync');
    const files = () => read.mock.calls.map(([file]) => String(file)).filter((file) => file.endsWith(`${id}.key`));
    try {
      expect(ks.getById(id)).toBeNull();
      const first = newSourceKey();
      expect(ks.putById(id, first)).toBe(true); // a key that was missing is found as soon as it is there
      const before = files().length;
      for (let i = 0; i < 5; i++) expect(ks.getById(id)?.equals(first)).toBe(true);
      expect(files().length - before).toBe(1);
      const second = newSourceKey();
      expect(ks.putById(id, second)).toBe(true);
      expect(ks.getById(id)?.equals(second)).toBe(true);

      const file = files()[0]!;
      const third = newSourceKey(); // from outside, the way a store in another process writes it
      fs.writeFileSync(`${file}.other`, third);
      fs.renameSync(`${file}.other`, file);
      expect(ks.getById(id)?.equals(third)).toBe(true);
      fs.renameSync(file, `${file}.gone`); // taken away from outside
      expect(ks.getById(id)).toBeNull();
    } finally { read.mockRestore(); }
  });

  it('a revoke counts at once in every other store that already knows the key, also through a linked folder', () => {
    const sk = 'telegram:default:telegram_42:9';
    const linked = path.join(dir, 'linked');
    fs.symlinkSync(dir, linked);
    const one = new SourceKeyStore(dir);
    const others = [new SourceKeyStore(dir), new SourceKeyStore(linked)];
    const k = one.keyFor(sk)!;
    for (const other of others) expect(other.get(sk)?.equals(k)).toBe(true);
    one.revoke(sk);
    for (const store of [one, ...others]) {
      expect(store.get(sk)).toBeNull();
      expect(store.put(sk, k)).toBe(false);
      expect(store.keyFor(sk)).toBeNull();
      expect(store.get(sk)).toBeNull();
    }
  });

  it.each([['unreadable', null], ['cut off', '["'], ['a text', '"bad"'], ['no list of ids', '["bad"]']] as const)('a revoke while the list is %s loses none: keys are refused meanwhile, and both stand afterwards', (_fault, content) => {
    const [first, second, third] = [1, 2, 3].map((n) => `telegram:default:telegram_43:${n}`) as [string, string, string];
    const a = new SourceKeyStore(dir);
    const keys = [first, second, third].map((sk) => a.keyFor(sk)!);
    a.revoke(first);
    const list = path.join(dir, SourceKeyStore.folderName(), 'revoked.json');
    fs.renameSync(list, `${list}.kept`);
    if (content === null) fs.mkdirSync(list); else fs.writeFileSync(list, content);
    const b = new SourceKeyStore(dir);
    b.revoke(second);
    for (const [n, sk] of [first, second, third].entries()) {
      expect(b.get(sk)).toBeNull();
      expect(b.put(sk, keys[n]!)).toBe(false);
      expect(b.keyFor(sk)).toBeNull();
    }
    expect([first, second, third].map((sk) => b.isRevokeSaved(sk))).toEqual([false, false, false]); // a refusal in doubt is no revoke
    if (content !== null) expect(fs.readFileSync(list, 'utf8')).toBe(content);
    fs.renameSync(list, `${list}.bad`);
    fs.renameSync(`${list}.kept`, list);
    const fresh = new SourceKeyStore(dir); // asked before the store that made the revoke looks again
    for (const [n, sk] of [first, second].entries()) {
      expect(fresh.put(sk, keys[n]!)).toBe(false);
      expect(fresh.keyFor(sk)).toBeNull();
      expect(fresh.get(sk)).toBeNull();
    }
    expect(fresh.get(third)?.equals(keys[2]!)).toBe(true);
    // An older version reads only the list: what it lacks is carried out again and is in it then.
    expect([first, second].map((sk) => fresh.isRevokeSaved(sk))).toEqual([true, false]);
    fresh.revoke(second);
    expect(JSON.parse(fs.readFileSync(list, 'utf8'))).toEqual([sourceKeyId(first), sourceKeyId(second)]);
    expect(b.isRevokeSaved(second)).toBe(true);
  });

  it('a revoke that cannot be written counts in every store of the process, and is written when it is carried out again', () => {
    const sk = 'telegram:default:telegram_43:4';
    fs.symlinkSync(dir, path.join(dir, 'linked'));
    const stores = [new SourceKeyStore(dir), new SourceKeyStore(dir), new SourceKeyStore(path.join(dir, 'linked'))];
    const k = stores[0]!.keyFor(sk)!;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); });
    try { stores[0]!.revoke(sk); } finally { write.mockRestore(); }
    for (const store of stores) {
      expect(store.get(sk)).toBeNull();
      expect(store.put(sk, k)).toBe(false);
      expect(store.keyFor(sk)).toBeNull();
      expect(store.isRevokeSaved(sk)).toBe(false);
    }
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0])).not.toContain('telegram_43');
    warn.mockRestore();
    stores[1]!.revoke(sk);
    expect(stores.map((store) => store.isRevokeSaved(sk))).toEqual([true, true, true]);
    expect(fs.existsSync(path.join(dir, SourceKeyStore.folderName(), `${sourceKeyId(sk)}.key`))).toBe(false);
  });

  it('a revoke that cannot be written stays in its own folder: another one with the same source keeps its key', () => {
    const sk = 'telegram:default:telegram_43:5';
    const [a, b] = ['a', 'b'].map((name) => { fs.mkdirSync(path.join(dir, name)); return new SourceKeyStore(path.join(dir, name)); }) as [SourceKeyStore, SourceKeyStore];
    const [ka, kb] = [a.keyFor(sk)!, b.keyFor(sk)!];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const write = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); });
    try { a.revoke(sk); } finally { write.mockRestore(); warn.mockRestore(); }
    expect(b.get(sk)?.equals(kb)).toBe(true);
    b.revoke(sk);
    expect(b.get(sk)).toBeNull();
    expect(a.put(sk, ka)).toBe(false);
    expect(a.get(sk)).toBeNull();
  });

  it('after a start no key is used before the withdrawn messages of the ledger are carried out, and the decision log is cleared with them', () => {
    const cleared: string[] = [];
    const [gone, kept] = ['telegram:default:telegram_43:6', 'telegram:default:telegram_43:7'] as const;
    const before = new SourceKeyStore(dir);
    const [kg, kk] = [before.keyFor(gone)!, before.keyFor(kept)!]; // the revoke of the first never reached the disk
    const ledger = new IntentStore({ stateDir: dir, machineId: 'm1' });
    expect(ledger.put({ t: 'tombstone', sourceKey: gone, at: '2026-12-02T10:00:00.000Z' })).toBe(true);

    const log = path.join(dir, 'state', 'intent-alignment', 'ledger.jsonl');
    fs.renameSync(log, `${log}.kept`);
    fs.mkdirSync(log); // there, but it cannot be read
    const rt = startUserIntentAlignment({ config: { stateDir: dir }, machineId: 'm1', timers: false, sessions: () => [], clearJudgedText: () => { cleared.push('now'); } } as unknown as Parameters<typeof startUserIntentAlignment>[0]);
    try {
      expect(rt.keys.get(kept)).toBeNull();
      expect(rt.keys.put(gone, kg)).toBe(false);
      rt.store.compact(); // never writes over a log it could not read
      expect(fs.statSync(log).isDirectory()).toBe(true);

      fs.renameSync(log, `${log}.bad`);
      fs.renameSync(`${log}.kept`, log);
      expect(rt.keys.put(gone, kg)).toBe(false);
      expect(rt.keys.keyFor(gone)).toBeNull();
      expect(rt.keys.get(kept)?.equals(kk)).toBe(true);
      expect(rt.keys.isRevokeSaved(gone)).toBe(true);
      rt.keys.revoke(gone); // carried out already: nothing is cleared again
      expect(cleared).toEqual(['now']);
    } finally { rt.stop(); }
  });

  it('refuses malformed wire ids', () => {
    const ks = new SourceKeyStore(dir);
    expect(ks.getById('../../etc/passwd')).toBeNull();
    expect(ks.putById('../x', newSourceKey())).toBe(false);
  });
});

describe('IntentStore', () => {
  it('resolves competing verdicts before coverage expires and keeps the ledger on ties', () => {
    let now = Date.parse('2026-04-01T00:00:00Z');
    const open = () => new IntentStore({ stateDir: dir, machineId: 'm1', now: () => now });
    const writer = open();
    const rows = ['older', 'equal', 'newer'].map((sourceKey) => receipt({ sourceKey }));
    const cover = (row: ReceiptRecord) => writer.put({ ...row, status: 'judged', asks: [{ kind: 'conversation' }] });
    cover(rows[0]);
    now++;
    for (const row of rows) writer.put(row);
    cover(rows[1]);
    now++;
    cover(rows[2]);
    const fresh = open();
    expect(rows.map(r => fresh.ownRecord('receipt', recordKeyOf(r))?.status)).toEqual(['pending', 'pending', 'judged']);
    expect(fresh.fold(false).receipts.find(r => r.sourceKey === 'equal')?.status).toBe('pending');
    now += 46 * 86_400_000;
    const expired = open();
    expect(expired.fold(false).receipts.map(r => r.sourceKey).sort()).toEqual(['equal', 'older']);
    expired.compact();
    expect(open().ownRecord('receipt', recordKeyOf(rows[2]))).toBeNull();
  });

  it('persists own records, survives a restart, keeps latest per key and emits to the journal', () => {
    const emitted: Array<[string, string]> = [];
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', emit: (store, key) => { emitted.push([store, key]); return { outcome: 'emitted' }; } });
    expect(s.put(receipt())).toBe(true);
    expect(s.put(receipt({ status: 'judged', asks: [{ kind: 'new-request', requestId: 'ir-1', projectTag: null, dueAt: null, priorityWeight: 0 }] }))).toBe(true);
    expect(s.put({ ...receipt(), at: 'bad' } as never)).toBe(false);
    expect(emitted.map((e) => e[0])).toEqual([INTENT_REQUEST_STORE, INTENT_REQUEST_STORE]);
    const again = new IntentStore({ stateDir: dir, machineId: 'm1' });
    const f = again.fold(false);
    expect(f.receipts).toHaveLength(1);
    expect(f.requests.get('ir-1')?.requester).toBe('owner-1');
  });

  it('coverage-only receipts go to the coverage log and the receipt store', () => {
    const emitted: string[] = [];
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', emit: (store) => { emitted.push(store); return { outcome: 'emitted' }; } });
    s.put(receipt({ status: 'judged', asks: [{ kind: 'conversation' }] as never }));
    expect(emitted).toEqual([INTENT_RECEIPT_STORE]);
    expect(fs.existsSync(path.join(dir, 'state', 'intent-alignment', 'coverage.jsonl'))).toBe(true);
  });

  it('unions peer records and ignores invalid or own-origin replicas', () => {
    const peer = receipt({ sourceKey: 'telegram:default:telegram_9:1', conversationKey: 'telegram:9', nativeId: '1', status: 'judged', asks: [{ kind: 'new-request', requestId: 'ir-peer', projectTag: null, dueAt: null, priorityWeight: 0 }] });
    const s = new IntentStore({ stateDir: dir, machineId: 'm1', loadReplicas: (store) => store === INTENT_REQUEST_STORE ? [
      { origin: 'm2', data: { rec: peer }, hlcPhysical: 1 },
      { origin: 'm2', data: { rec: { t: 'garbage' } }, hlcPhysical: 2 },
    ] : [] });
    expect(s.fold(true).requests.has('ir-peer')).toBe(true);
  });

  it('skips a torn line from a crash and counts it', () => {
    const s = new IntentStore({ stateDir: dir, machineId: 'm1' });
    s.put(receipt());
    fs.appendFileSync(path.join(dir, 'state', 'intent-alignment', 'ledger.jsonl'), '{"k":"rc-torn","at":1,"rec":{');
    const again = new IntentStore({ stateDir: dir, machineId: 'm1' });
    expect(again.fold(false).receipts).toHaveLength(1);
    expect(again.stats.invalidLines).toBe(1);
  });
});

it('keeps both verdicts when a legacy replica resends the old reply with a newer clock', () => {
  const old = { t: 'reply', sourceKey: 'telegram:tray', provider: 'telegram', conversationKey: 'telegram:42',
    nativeId: '8', at: receipt().at, textHash: 'abc', status: 'judged', attempts: 1,
    promises: [{ requestId: 'ir-tray', dueAt: null, claim: false }] } as const;
  const revised = { ...old, firstPromises: old.promises, promises: [] };
  expect(validateIntentRecord(old)).toEqual(old);
  expect(validateIntentRecord(revised)).toEqual(revised);
  const s = new IntentStore({ stateDir: dir, machineId: 'm1', now: () => 1,
    loadReplicas: (name) => name === INTENT_REQUEST_STORE ? [{ origin: 'm2', hlcPhysical: 2, data: { rec: old } }] : [] });
  expect(s.put(validateIntentRecord(revised)!)).toBe(true);
  expect(s.fold().replies).toEqual([revised]);
  expect(validateIntentRecord({ ...revised, firstPromises: [{}] })).toBeNull();
});
