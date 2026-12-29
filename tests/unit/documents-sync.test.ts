/** Instar Documents sync: pages by vector, purges first, blobs only when a held row names them (§5.1). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { DocumentStore } from '../../src/documents/store.js';
import { DocumentService, type Caller } from '../../src/documents/service.js';
import { DocumentPuller, applySyncPage, buildSyncPage, recheckInTurns } from '../../src/documents/sync.js';
import type { TeamView } from '../../src/documents/access.js';
import { blobHash } from '../../src/documents/blobs.js';
import type { DocRow } from '../../src/documents/rows.js';

const tmp: string[] = [];
afterEach(() => { for (const d of tmp.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/documents-sync.test.ts' }); });

const OWN = 'app:55555555-5555-4555-8555-555555555555';
const team: TeamView = { personMay: () => false, ownerOnly: () => true, sessionInPlace: () => false, teamRefusal: () => null, sendReachesOwner: () => false };
const bearer: Caller = { principal: { kind: 'bearer' }, actor: { type: 'agent', placeKey: 'owner-reach' }, access: {}, reader: { kind: 'owner' } };
const ownerPhone: Caller = { principal: { kind: 'owner-device', client: 'phone', approvedVia: 'phone' }, actor: { type: 'owner-phone', deviceId: 'od', signedOrigin: { keyHash: 'k', deviceId: 'od', domain: 'instar-device-v1', payloadB64: 'e30', host: 'h', timeMs: '1', sig: 's' } }, access: {}, reader: { kind: 'owner' } };

function machines() {
  const pems = new Map<string, string>();
  const lookup: MachineKeyLookup = (id) => (pems.has(id) ? { status: 'ok', publicKeyPem: pems.get(id)! } : { status: 'unknown' });
  const make = (id: string) => {
    const kp = generateSigningKeyPair(); pems.set(id, kp.publicKey);
    const signer: MachineSigner = { machineId: () => id, signerKeyHash: () => signerKeyHashOf(kp.publicKey), sign: (p) => ({ machineId: id, signerKeyHash: signerKeyHashOf(kp.publicKey), sig: edSign(p, kp.privateKey) }) };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `docsync-${id}-`)); tmp.push(dir);
    /** What a server start finds on the disk. */
    const open = (standing: (row: DocRow) => 'ok' | 'pending' | 'denied' = () => 'ok') => { const store = new DocumentStore(dir, { signer, keyLookup: lookup, standing }); return { store, svc: new DocumentService(store, team) }; };
    return { ...open(), open, dir };
  };
  return { A: make('A'), B: make('B'), make };
}

describe('document sync', () => {
  it('a document written on A reads identically on B after one pull', async () => {
    const { A, B } = machines();
    const md = '# Plan\n\n' + 'A paragraph of the plan. '.repeat(3000) + '\n\nThe end.\n';
    const { id } = A.svc.create(bearer, { title: 'Big plan', markdown: md, primary: OWN });
    const puller = new DocumentPuller(() => B.store, () => [{ machineId: 'A', fetchPage: async (have) => JSON.parse(JSON.stringify(buildSyncPage(A.store, have))) }]);
    await puller.tick();
    expect(B.svc.read(id, bearer).markdown).toBe(md);
    expect(puller.health()).toEqual({});
  });

  it('pages by bytes and catches up over several pages', async () => {
    const { A, B } = machines();
    for (let i = 0; i < 5; i++) A.svc.create(bearer, { title: `Doc ${i}`, markdown: `# ${i}\n\nText ${i}.\n`, primary: OWN });
    const puller = new DocumentPuller(() => B.store, () => [{ machineId: 'A', fetchPage: async (have) => JSON.parse(JSON.stringify(buildSyncPage(A.store, have, 6_000))) }]);
    await puller.tick();
    expect(B.store.have()).toEqual(A.store.have());
  });

  it('a purge travels first: the receiver refuses that document\'s text afterwards', async () => {
    const { A, B } = machines();
    const { id } = A.svc.create(bearer, { title: 'Secret', markdown: '# Secret\n\nDo not keep.\n', primary: OWN });
    const early = JSON.parse(JSON.stringify(buildSyncPage(A.store, {})));
    const created = A.store.rowsOf(id).find((r) => r.eventKind === 'created')!;
    A.store.append(id, { eventKind: 'purge' }, { actor: ownerPhone.actor, access: {}, primaryRow: `${created.origin}/${created.incarnation}#${created.seq}` });
    // B first receives a page with the purge, then a stale page that still carries the text.
    await applySyncPage(B.store, JSON.parse(JSON.stringify(buildSyncPage(A.store, {}))));
    const res = await applySyncPage(B.store, early);
    expect(res.blobs).toBe(0);
    expect(B.store.isPurged(id)).toBe(true);
  });

  it('refuses a blob no held row names, and counts a peer that fails', async () => {
    const { A, B } = machines();
    A.svc.create(bearer, { title: 'x', markdown: '# x\n', primary: OWN });
    const page = JSON.parse(JSON.stringify(buildSyncPage(A.store, {})));
    page.rows = [];
    expect((await applySyncPage(B.store, page)).blobs).toBe(0);
    const puller = new DocumentPuller(() => B.store, () => [{ machineId: 'A', fetchPage: async () => { throw new Error('offline'); } }]);
    await puller.tick();
    expect(puller.health().A.count).toBe(1);
  });
});

describe('document sync after review', () => {
  it('a large version arrives whole even with a tight page budget (rows never outrun their text)', async () => {
    const { A, B } = machines();
    const md = '# Big\n\n' + Array.from({ length: 400 }, (_, i) => `Paragraph ${i}: ${'lorem ipsum '.repeat(40)}`).join('\n\n') + '\n';
    const { id } = A.svc.create(bearer, { title: 'Big', markdown: md, primary: OWN });
    const puller = new DocumentPuller(() => B.store, () => [{ machineId: 'A', fetchPage: async (have) => JSON.parse(JSON.stringify(buildSyncPage(A.store, have, 64 * 1024))) }], 200);
    await puller.tick();
    expect(B.svc.read(id, bearer).markdown).toBe(md);
  });
});

describe('a first fetch of many documents', () => {
  const some = (svc: DocumentService, n: number) => Array.from({ length: n }, (_, i) => {
    const md = `# Text ${i}\n\nInvented line ${i}.\n`;
    return { id: svc.create(bearer, { title: `Text ${i}`, markdown: md, primary: OWN }).id, md };
  });
  const whole = (svc: DocumentService, docs: Array<{ id: string; md: string }>) => docs.filter(({ id, md }) => svc.read(id, bearer).markdown === md).length;
  const from = (store: DocumentStore) => async (have: Record<string, number>) => JSON.parse(JSON.stringify(buildSyncPage(store, have)));

  it('lets the server do other work while a page is written, and while waiting rows are taken in', async () => {
    const { A, B } = machines();
    const docs = some(A.svc, 200);
    let standing: 'ok' | 'pending' = 'pending';
    const waiting = B.open(() => standing);
    const during = async (work: Promise<unknown>) => {
      let between = 0; let on = true;
      const other = () => { if (!on) return; between++; setImmediate(other); };
      setImmediate(other);
      await work; on = false;
      return between;
    };
    expect(await during(applySyncPage(waiting.store, await from(A.store)({})))).toBeGreaterThan(1);
    expect(waiting.store.docIds()).toEqual([]);
    standing = 'ok';
    expect(await during(recheckInTurns(waiting.store))).toBeGreaterThan(1);
    expect(whole(waiting.svc, docs)).toBe(200); // a row that waited still has its text
    expect(waiting.store.health().pending).toBe(0);
    expect(fs.readFileSync(path.join(B.dir, 'documents', 'pending.jsonl'), 'utf8')).toBe('');
  });

  it('a server that ends in the middle goes on where it was and misses no text', async () => {
    const { A, B } = machines();
    const docs = some(A.svc, 6);
    const real = SafeFsExecutor.atomicWriteFileSync.bind(SafeFsExecutor);
    let writes = 0;
    const cut = vi.spyOn(SafeFsExecutor, 'atomicWriteFileSync').mockImplementation((...a: Parameters<typeof real>) => { if (++writes > 7) throw new Error('ended'); return real(...a); });
    try { await new DocumentPuller(() => B.store, () => [{ machineId: 'A', fetchPage: from(A.store) }]).tick(); } finally { cut.mockRestore(); }
    const again = B.open();
    expect(again.store.docIds().length).toBeGreaterThan(0);
    expect(again.store.docIds().length).toBeLessThan(6);
    await applySyncPage(again.store, await from(A.store)(again.store.have()));
    expect(whole(again.svc, docs)).toBe(6);
  });

  it('finds rows whose text is missing and asks for it once, later when the source is away', async () => {
    const { A, B } = machines();
    const docs = some(A.svc, 3);
    await applySyncPage(B.store, await from(A.store)({}));
    const blobs = path.join(B.dir, 'documents', 'blobs');
    for (const d of fs.readdirSync(blobs)) SafeFsExecutor.safeRmSync(path.join(blobs, d), { recursive: true, force: true, operation: 'tests/unit/documents-sync.test.ts' });
    const again = B.open();
    let away = true; let calls = 0;
    const puller = new DocumentPuller(() => again.store, () => [{ machineId: 'A', fetchPage: async (have) => { calls++; if (away) throw new Error('away'); return from(A.store)(have); } }]);
    await puller.tick();
    expect(whole(again.svc, docs)).toBe(0);
    away = false;
    await puller.tick();
    expect(whole(again.svc, docs)).toBe(3);
    calls = 0;
    await puller.tick();
    expect(calls).toBe(1); // only the usual question for new rows
  });

  it('a source that lacks a text itself is asked for it again later, and the documents after it arrive all the same', async () => {
    const { A, B } = machines();
    const docs = some(A.svc, 3);
    const title = A.store.allRowsOf(docs[0]!.id).flatMap((r) => (r.eventKind === 'created' ? [r.titleHash] : []))[0]!;
    const body = A.store.allRowsOf(docs[0]!.id).flatMap((r) => (r.eventKind === 'version-chunk' ? [r.payloadHash] : []))[0]!;
    const page = async (have: Record<string, number>) => { const p = await from(A.store)(have); return full ? p : { ...p, blobs: p.blobs.filter((b: { hash: string }) => b.hash !== title && b.hash !== body) }; };
    let full = false; let calls = 0; let now = 0;
    const puller = (m: { store: DocumentStore }) => new DocumentPuller(() => m.store, () => [{ machineId: 'A', fetchPage: async (have) => { calls++; return page(have); } }], 20, () => now);
    const first = puller(B);
    await first.tick();
    expect(whole(B.svc, docs)).toBe(2);
    expect(B.svc.read(docs[0]!.id, bearer).markdown).toBeNull(); // never half a document, never an empty one
    expect(B.store.getBlob(docs[0]!.id, title)).toBeNull();
    calls = 0;
    await first.tick();
    expect(calls).toBe(1); // not at every tick
    full = true; now = 11 * 60_000;
    await first.tick();
    expect(B.store.getBlob(docs[0]!.id, title)).not.toBeNull();
    expect(whole(B.svc, docs)).toBe(3);
  });

  it('a text two rows share stays as long as one of them is held or waits, and goes with the last one', async () => {
    for (const later of ['ok', 'denied'] as const) {
      const { A, B, make } = machines();
      const C = make('C');
      const [doc] = some(A.svc, 1);
      await applySyncPage(C.store, await from(A.store)({}));
      const text = { salt: 'ab'.repeat(16), text: 'A shared title' };
      const shared = blobHash(text.salt, text.text);
      const created = A.store.rowsOf(doc!.id).find((x) => x.eventKind === 'created')!;
      for (const m of [A, C]) {
        m.store.putBlob(doc!.id, text);
        m.store.append(doc!.id, { eventKind: 'title', titleHash: shared }, { actor: bearer.actor, access: {}, primaryRow: `${created.origin}/${created.incarnation}#${created.seq}` });
      }
      await applySyncPage(A.store, await from(C.store)({})); // A now holds both rows
      let decided: 'pending' | 'ok' | 'denied' = 'pending';
      const at = B.open((row) => (row.eventKind !== 'title' ? 'ok' : row.origin === 'A' ? decided : 'denied'));
      await applySyncPage(at.store, await from(A.store)({}));
      expect(at.store.health().pending).toBe(1);
      expect(at.store.getBlob(doc!.id, shared)).not.toBeNull();
      decided = later;
      await recheckInTurns(at.store);
      expect(at.store.health().pending).toBe(0);
      expect(at.store.getBlob(doc!.id, shared) !== null).toBe(later === 'ok');
    }
  });

  it('pruning an older version, or refusing a waiting row that comes again without its text, spares a text another waiting row names', async () => {
    const { A, B, make } = machines();
    const C = make('C');
    const [doc] = some(A.svc, 1);
    await applySyncPage(C.store, await from(A.store)({}));
    const id = doc!.id;
    const rows = A.store.rowsOf(id);
    const created = rows.find((x) => x.eventKind === 'created')!;
    const old = rows.flatMap((x) => (x.eventKind === 'version-chunk' ? [x] : []))[0]!;
    const header = { actor: bearer.actor, access: {}, primaryRow: `${created.origin}/${created.incarnation}#${created.seq}` };
    const newer = '7c1b0f5e-3f0a-4c55-9a55-0123456789ab';
    const chunk = C.store.append(id, { eventKind: 'version-chunk', versionId: newer, index: 0, payloadHash: old.payloadHash }, header);
    const twin = make('D');
    await applySyncPage(twin.store, await from(A.store)({}));
    const second = twin.store.append(id, { eventKind: 'version-chunk', versionId: newer, index: 0, payloadHash: old.payloadHash }, header);
    let refused: string[] = [];
    const at = B.open((row) => (row.origin === 'A' ? 'ok' : refused.includes(row.origin) ? 'denied' : 'pending'));
    for (const m of [A, C, twin]) await applySyncPage(at.store, await from(m.store)({}));
    expect(at.store.health().pending).toBe(2);

    A.store.append(id, { eventKind: 'prune', versionIds: [old.versionId] }, { ...header, actor: ownerPhone.actor });
    await applySyncPage(at.store, await from(A.store)(at.store.have()));
    expect(at.store.isPruned(id, old.versionId)).toBe(true);
    expect(at.store.getBlob(id, old.payloadHash)).not.toBeNull();

    refused = ['C'];
    await applySyncPage(at.store, { rows: [chunk], blobs: [] });
    expect(at.store.health().pending).toBe(1);
    expect(at.store.getBlob(id, old.payloadHash)).not.toBeNull();
    refused = ['C', 'D'];
    await applySyncPage(at.store, { rows: [second], blobs: [] });
    expect(at.store.health().pending).toBe(0);
    expect(at.store.getBlob(id, old.payloadHash)).toBeNull();
  });

  it('a page that is fetched and a page that is sent at the same time both arrive whole', async () => {
    const { A, B, make } = machines();
    const C = make('C');
    const docs = [...some(A.svc, 40), ...some(C.svc, 40)];
    const pages = await Promise.all([A, C, A].map((m) => from(m.store)({})));
    await Promise.all(pages.map((p) => applySyncPage(B.store, p)));
    expect(whole(B.svc, docs)).toBe(80);
    expect(whole(B.open().svc, docs)).toBe(80);
  });
});
