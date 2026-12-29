/**
 * Documents in a backup and back (src/documents/backup.ts): the real snapshot, the real store and real signatures in
 * made-up homes. What comes back is history: it can be read where only the owner could read it, and nothing else.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceKeyHashOf, signerKeyHashOf } from '../../src/core/AppRecordSignatures.js';
import { BackupManager } from '../../src/core/BackupManager.js';
import { generateSigningKeyPair, sign } from '../../src/core/MachineIdentity.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { beforeBackup, documentsCopyStatus, documentsWanted, restoreDocuments, setDocumentsServer, type ServerSide } from '../../src/documents/backup.js';
import { docpageString } from '../../src/documents/docpageAuth.js';
import { checkRowOrigin, type DeviceKeyLookup } from '../../src/documents/originCheck.js';
import type { Actor, DocRow, RowBody } from '../../src/documents/rows.js';
import { DocumentService } from '../../src/documents/service.js';
import { DocumentStore, docKeyOf } from '../../src/documents/store.js';
import { applySyncPage } from '../../src/documents/sync.js';
import type { Audience } from '../../src/documents/teamAdapter.js';

const OP = { recursive: true, force: true, operation: 'tests/unit/documents-backup.test.ts' };
const HOST = 'echo.example.dev';
const MINE = 'telegram:7';
const SHARED = 'telegram:8';
const machine = generateSigningKeyPair();
let base: string;

const ORDER = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
/** A made-up phone key, and its signature the way the phone writes it (the lower half only). */
function phone() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const raw = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  const signed = (text: string): string => {
    for (;;) {
      const der = crypto.sign('sha256', Buffer.from(text), { key: privateKey, dsaEncoding: 'der' });
      if (BigInt(`0x${der.subarray(6 + der[3]).toString('hex')}`) <= ORDER / 2n) return der.toString('base64url');
    }
  };
  return { raw, hash: deviceKeyHashOf(raw), signed };
}
const owners = phone();
const knowsOwner: DeviceKeyLookup = (id, hash) => (id === 'owner-phone' && hash === owners.hash
  ? { status: 'ok', publicKey: owners.raw, role: 'owner', personKey: null, client: 'phone', mayWrite: true } : { status: 'unknown' });

interface Home { dir: string; store: DocumentStore; service: DocumentService; side: ServerSide; told: DocRow[] }
/** A computer. `known`: it knows the machine that wrote the documents and the owner's phone. */
function home(name: string, known: boolean, audience: (ref: string) => Audience = (ref) => (ref === SHARED ? 'shared' : 'owner-only')): Home {
  const dir = path.join(base, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'AGENT.md'), '# Made up\n');
  const told: DocRow[] = [];
  const device: DeviceKeyLookup = known ? knowsOwner : () => ({ status: 'unknown' });
  const machineKey: ServerSide['machineKey'] = (id) => (known && id === 'old' ? { status: 'ok', publicKeyPem: machine.publicKey } : { status: 'unknown' });
  const hash = signerKeyHashOf(machine.publicKey);
  const store = new DocumentStore(dir, {
    signer: { machineId: () => 'old', signerKeyHash: () => hash, sign: (p) => ({ machineId: 'old', signerKeyHash: hash, sig: sign(p, machine.privateKey) }) },
    keyLookup: machineKey, standing: () => 'ok', onApplied: (row) => told.push(row),
    // Face ID is not part of this test: a decision, a move, a purge and a prune by the known phone count.
    origin: (row, used) => (known && ['decision', 'primary-set', 'purge', 'prune'].includes(row.eventKind) ? 'ok' : checkRowOrigin(row, device, used)),
  });
  const team = { personMay: () => false, ownerOnly: (ref: string) => audience(ref) === 'owner-only', audience, sessionInPlace: () => false, teamRefusal: () => null, sendReachesOwner: () => false };
  const service = new DocumentService(store, team);
  return { dir, store, service, told, side: { store, places: (id) => service.places(id), audience, machineKey, device } };
}
const agent = { principal: { kind: 'bearer' as const }, actor: { type: 'agent' as const, placeKey: 'owner-reach' }, access: {}, reader: { kind: 'owner' as const } };
const create = (h: Home, title: string, primary = MINE): string => h.service.create(agent as never, { title, markdown: `# ${title}\n\nInvented text of ${title}.\n`, primary }).id;
const text = (h: Home, id: string): string => h.store.rowsOf(id).flatMap((r) => (r.eventKind === 'version-chunk' ? [h.store.getBlob(id, r.payloadHash)?.text ?? 'NO TEXT'] : [])).join('');
const add = (h: Home, id: string, body: RowBody, actor: Actor): DocRow => h.store.append(id, body, { actor, access: {}, primaryRow: null });

/** A comment on a document, signed by a phone. */
function comment(h: Home, id: string, by = owners): DocRow {
  const version = h.store.rowsOf(id).find((r) => r.eventKind === 'version') as Extract<DocRow, { eventKind: 'version' }>;
  const payload = { docId: id, commentId: crypto.randomUUID(), onVersion: version.versionId, start: 0, end: 4, bodyHash: 'a'.repeat(64) };
  const requestId = `${Date.now()}-${crypto.randomUUID()}`;
  const timeMs = String(Date.now());
  const signedOrigin = {
    keyHash: by.hash, deviceId: 'owner-phone', domain: 'instar-docpage-v1' as const, payloadB64: Buffer.from(JSON.stringify(payload)).toString('base64url'),
    host: HOST, timeMs, requestId, sig: by.signed(docpageString('owner-phone', HOST, id, 'comment', requestId, timeMs, payload)),
  };
  const { commentId, onVersion, bodyHash } = payload;
  try {
    return add(h, id, { eventKind: 'comment', commentId, onVersion, bodyHash, anchor: { anchorHash: 'b'.repeat(64), start: 0, end: 4, blockHint: '' } }, { type: 'owner-phone', deviceId: 'owner-phone', signedOrigin });
  } catch { return h.store.allRowsOf(id).at(-1)!; } // a phone that is not known yet: kept, not readable
}

let presses = 0;
const byPhone = (): Actor => ({ type: 'owner-phone', deviceId: 'owner-phone', signedOrigin: { keyHash: owners.hash, deviceId: 'owner-phone', domain: 'instar-device-v1', payloadB64: 'e30', host: HOST, timeMs: '1', sig: 's', requestId: `press-${++presses}` } });
const purge = (h: Home, id: string): DocRow => add(h, id, { eventKind: 'purge' }, byPhone());

async function backup(h: Home): Promise<string> {
  setDocumentsServer({ stateDir: h.dir, side: () => h.side });
  await beforeBackup(h.dir);
  return new BackupManager(h.dir).createSnapshot('manual').id;
}
const kinds = (h: Home, id: string): string[] => h.store.rowsOf(id).map((r) => r.eventKind);

beforeEach(() => { base = fs.mkdtempSync(path.join(os.tmpdir(), 'documents-backup-')); });
afterEach(() => { setDocumentsServer(null); SafeFsExecutor.safeRmSync(base, OP); });

describe('documents in a backup', () => {
  it('a row refused in the middle of a restore takes no text away that the backup still brings', async () => {
    const old = home('old', true);
    const plan = create(old, 'Plan');
    const other = create(old, 'Other');
    const id = await backup(old);
    const fresh = home('fresh', true);
    fs.cpSync(path.join(old.dir, 'backups'), path.join(fresh.dir, 'backups'), { recursive: true });
    new BackupManager(fresh.dir).restoreSnapshot(id);

    // Another computer sends two rows with a wrong signature: one names the text of the plan, one a text of its own.
    const chunk = (docId: string) => old.store.rowsOf(docId).find((r) => r.eventKind === 'version-chunk') as Extract<DocRow, { eventKind: 'version-chunk' }>;
    const [same, own] = [chunk(plan), chunk(other)].map((r) => r.payloadHash);
    const page = () => ({ rows: [same, own].map((payloadHash, i) => ({ ...chunk(plan), seq: 90 + i, payloadHash })),
      blobs: [{ docId: plan, hash: same, blob: old.store.getBlob(plan, same) }, { docId: plan, hash: own, blob: old.store.getBlob(other, own) }] });
    const mark = fresh.store.markRestored.bind(fresh.store);
    const pages: Array<ReturnType<typeof applySyncPage>> = [];
    vi.spyOn(fresh.store, 'markRestored').mockImplementation((rows, shown) => { mark(rows, shown); if (rows.some((r) => r.docId === plan)) pages.push(applySyncPage(fresh.store, page())); });
    await restoreDocuments(fresh.dir, fresh.side);
    expect((await Promise.all(pages)).map((p) => p.ignored)).toContain(2);

    for (const h of [fresh, home('fresh', true)]) {
      expect(text(h, plan)).toContain('Invented text of Plan.');
      expect(h.store.getBlob(plan, own)).toBeNull();
    }
  });

  it('a new computer reads what only the owner could read, and trusts nobody new', async () => {
    const old = home('old', true);
    const plan = create(old, 'Plan');
    const note = comment(old, plan);
    const stranger = comment(old, plan, phone());
    const shared = create(old, 'Shared');
    add(old, shared, { eventKind: 'primary-set', primary: SHARED, docDepsSigned: {} }, byPhone());
    const changed = create(old, 'Changed');
    const gone = create(old, 'Gone');
    purge(old, gone);
    expect(kinds(old, plan)).toContain('comment');
    const id = await backup(old);

    // Only the backups reach the new computer, and one row was changed on the way.
    const fresh = home('fresh', false);
    fs.cpSync(path.join(old.dir, 'backups'), path.join(fresh.dir, 'backups'), { recursive: true });
    const rows = path.join(fresh.dir, 'backups/documents/rows');
    for (const file of fs.readdirSync(rows)) {
      const was = fs.readFileSync(path.join(rows, file), 'utf8');
      if (was.includes(changed)) fs.writeFileSync(path.join(rows, file), was.replace(`"primary":"${MINE}"`, '"primary":"telegram:9"'));
    }
    new BackupManager(fresh.dir).restoreSnapshot(id);
    expect(documentsWanted(fresh.dir)).toBe(true);
    await restoreDocuments(fresh.dir, fresh.side);

    const look = (h: Home): void => {
      expect(text(h, plan)).toContain('Invented text of Plan.');
      expect(h.store.rowsOf(plan).map((r) => r.eventId)).toContain(note.eventId);
      expect(h.store.rowsOf(plan).map((r) => r.eventId)).not.toContain(stranger.eventId);
      for (const id of [shared, changed, gone]) expect(h.store.rowsOf(id)).toEqual([]);
    };
    look(fresh);
    expect(fresh.told).toEqual([]);
    expect(documentsWanted(fresh.dir)).toBe(false);
    expect(documentsCopyStatus(fresh.dir)).toMatchObject({ restoring: false, restored: { documents: 4 } });
    const again = home('fresh', false); // a restart
    look(again);

    // The old key counts for the rows of the backup, never for a new one.
    const later = add(old, plan, { eventKind: 'title', titleHash: 'c'.repeat(64) }, agent.actor);
    expect(again.store.ingest(later)).toBe('pending');
    expect(again.store.recheckPending()).toBe(0);
    look(again);
  });

  it('a decision comes back as history: hidden, and nobody is told', async () => {
    const h = home('old', true);
    const plan = create(h, 'Plan');
    const version = h.store.rowsOf(plan).find((r) => r.eventKind === 'version') as Extract<DocRow, { eventKind: 'version' }>;
    const askId = crypto.randomUUID();
    add(h, plan, { eventKind: 'decision-ask', askId, questionHash: 'd'.repeat(64) }, { type: 'agent', placeKey: 'p' });
    add(h, plan, { eventKind: 'decision', askId, onVersion: version.versionId, verdict: 'approve', questionHash: 'd'.repeat(64), proof: 'telegram' }, byPhone());
    expect(h.told.some((r) => r.eventKind === 'decision')).toBe(true);
    const id = await backup(h);

    SafeFsExecutor.safeRmSync(path.join(h.dir, 'documents'), OP);
    new BackupManager(h.dir).restoreSnapshot(id);
    const again = home('old', true);
    await restoreDocuments(again.dir, again.side);
    expect(text(again, plan)).toContain('Invented text of Plan.');
    expect(kinds(again, plan)).toContain('decision-ask');
    expect(kinds(again, plan)).not.toContain('decision');
    expect(again.store.recheckPending()).toBe(0);
    expect(again.told).toEqual([]);
    // This machine writes on under a new count: other computers may hold rows the backup lacks.
    expect(add(again, plan, { eventKind: 'title', titleHash: 'c'.repeat(64) }, agent.actor).incarnation).not.toBe('i1');
  });

  it('keeps what was lost, lets go what was deleted, and a restore does not bring it back', async () => {
    const h = home('old', true);
    const [lost, deleted] = [create(h, 'Lost'), create(h, 'Deleted')];
    const id = await backup(h);
    const copy = (): string[] => fs.readdirSync(path.join(h.dir, 'backups/documents/blobs')).filter((d) => fs.readdirSync(path.join(h.dir, 'backups/documents/blobs', d)).length > 0);
    expect(copy()).toHaveLength(2);

    purge(h, deleted);
    new BackupManager(h.dir).restoreSnapshot(id); // makes a backup of its own first
    expect(copy()).toHaveLength(1);
    await restoreDocuments(h.dir, h.side);
    expect(h.store.isPurged(deleted)).toBe(true);
    expect(text(h, deleted)).not.toContain('Invented');

    SafeFsExecutor.safeRmSync(path.join(h.dir, 'documents'), OP);
    const empty = home('old', true);
    await backup(empty);
    expect(copy()).toHaveLength(1);
    expect(documentsCopyStatus(h.dir).at).not.toBeNull();
    expect(empty.store.rowsOf(lost)).toEqual([]);
  });

  it('only what the server could read at that moment may be read again, also when the list of hidden rows is lost', async () => {
    const h = home('old', true);
    const plan = create(h, 'Plan');
    const note = comment(h, plan) as Extract<DocRow, { eventKind: 'comment' }>;
    // Valid by itself and signed by the same phone, but the same press a second time: never read here.
    const again = add(h, plan, { eventKind: 'comment', commentId: note.commentId, onVersion: note.onVersion, bodyHash: note.bodyHash, anchor: note.anchor }, note.actor);
    // A row that waits for its phone, hidden by the list alone.
    const waits = comment(h, plan, phone());
    const read = h.store.rowsOf(plan).map((r) => r.seq);
    expect([again, waits].filter((r) => read.includes(r.seq))).toEqual([]);
    setDocumentsServer({ stateDir: h.dir, side: () => h.side });
    await beforeBackup(h.dir);
    const late = comment(h, plan); // newer than the sheet
    fs.writeFileSync(path.join(h.dir, 'documents/hidden.json'), 'torn');
    const id = new BackupManager(h.dir).createSnapshot('manual').id;

    const fresh = home('fresh', false);
    fs.cpSync(path.join(h.dir, 'backups'), path.join(fresh.dir, 'backups'), { recursive: true });
    new BackupManager(fresh.dir).restoreSnapshot(id);
    await restoreDocuments(fresh.dir, fresh.side);
    expect(fresh.store.rowsOf(plan).map((r) => r.seq)).toEqual(read);
    expect(fresh.store.allRowsOf(plan).map((r) => r.seq)).toContain(late.seq);
  });

  it('a conversation that is shared while the sheet is made counts as shared for every row in it', async () => {
    let audience: Audience = 'owner-only';
    const h = home('old', true, () => audience);
    const [first, second] = [create(h, 'First'), create(h, 'Second')];
    // The owner shares between the two documents, and a row is written in the second one after that.
    const places = (id: string) => {
      if (id === second && audience === 'owner-only') { audience = 'shared'; comment(h, second); }
      return h.service.places(id);
    };
    setDocumentsServer({ stateDir: h.dir, side: () => ({ ...h.side, places }) });
    await beforeBackup(h.dir);
    expect(audience).toBe('shared');
    const id = new BackupManager(h.dir).createSnapshot('manual').id;

    const fresh = home('fresh', false);
    fs.cpSync(path.join(h.dir, 'backups'), path.join(fresh.dir, 'backups'), { recursive: true });
    new BackupManager(fresh.dir).restoreSnapshot(id);
    await restoreDocuments(fresh.dir, fresh.side);
    for (const doc of [first, second]) {
      expect(fresh.store.allRowsOf(doc).length > 0).toBe(true);
      expect(fresh.store.rowsOf(doc)).toEqual([]);
    }
  });

  it('a backup made while a restore runs leaves the copy as it is', async () => {
    const old = home('old', true);
    const docs = [create(old, 'First'), create(old, 'Second')];
    const id = await backup(old);
    const fresh = home('fresh', false);
    fs.cpSync(path.join(old.dir, 'backups'), path.join(fresh.dir, 'backups'), { recursive: true });
    new BackupManager(fresh.dir).restoreSnapshot(id);
    const facts = (): string => fs.readFileSync(path.join(fresh.dir, 'backups/documents/facts.json'), 'utf8');
    const before = facts();

    // Between the two documents: one whole backup, and the sheet for another one.
    let sheet: Promise<void> | null = null;
    let one = '';
    setDocumentsServer({ stateDir: fresh.dir, side: () => fresh.side });
    await restoreDocuments(fresh.dir, { ...fresh.side, places: (doc) => {
      one ||= doc;
      if (doc !== one && !sheet) {
        sheet = beforeBackup(fresh.dir);
        new BackupManager(fresh.dir).createSnapshot('manual');
        expect(facts()).toBe(before);
      }
      return fresh.side.places(doc);
    } });
    await sheet;
    new BackupManager(fresh.dir).createSnapshot('manual');
    expect(facts()).toBe(before);

    // The next backup after it knows every row again.
    await backup(fresh);
    expect(Object.keys(JSON.parse(facts()).rows).sort()).toEqual(Object.keys(JSON.parse(before).rows).sort());
    for (const doc of docs) expect(text(fresh, doc)).toContain('Invented text');
  });

  it('shows nothing of a document that stands elsewhere here, or whose place did not arrive', async () => {
    const old = home('old', true);
    const [moved, lost, whole] = [create(old, 'Moved'), create(old, 'Lost'), create(old, 'Whole')];
    for (const id of [moved, lost]) add(old, id, { eventKind: 'primary-set', primary: 'telegram:9', docDepsSigned: {} }, byPhone());
    const id = await backup(old);
    const fresh = home('fresh', false);
    fs.cpSync(path.join(old.dir, 'backups'), path.join(fresh.dir, 'backups'), { recursive: true });
    // This computer has a document of its own under the first number, in another conversation.
    const own = generateSigningKeyPair();
    const hash = signerKeyHashOf(own.publicKey);
    const mine = new DocumentStore(fresh.dir, { signer: { machineId: () => 'new', signerKeyHash: () => hash, sign: (p) => ({ machineId: 'new', signerKeyHash: hash, sig: sign(p, own.privateKey) }) }, keyLookup: () => ({ status: 'ok', publicKeyPem: own.publicKey }), standing: () => 'ok' });
    mine.append(moved, { eventKind: 'created', titleHash: 'e'.repeat(64), ownerPerson: 'owner', primary: 'telegram:10', createdFrom: 'telegram:10', docSaltHash: 'f'.repeat(64) }, { actor: agent.actor, access: {}, primaryRow: null });
    // The last move of the second is missing in the copy.
    const rows = path.join(fresh.dir, 'backups/documents/rows');
    for (const file of fs.readdirSync(rows)) {
      const was = fs.readFileSync(path.join(rows, file), 'utf8');
      if (was.includes(lost)) fs.writeFileSync(path.join(rows, file), was.split('\n').filter((line) => !line.includes('primary-set')).join('\n'));
    }
    const here = home('fresh', false);
    const before = here.store.rowsOf(moved).map((r) => r.eventId);
    expect(before).toHaveLength(1);
    new BackupManager(here.dir).restoreSnapshot(id);
    await restoreDocuments(here.dir, here.side);
    expect(here.store.rowsOf(moved).map((r) => r.eventId)).toEqual(before);
    expect(here.side.places(moved)).toEqual(['telegram:10']);
    expect(text(here, lost)).toBe('');
    expect(text(here, whole)).toContain('Invented text of Whole.');
  });

  it('a text that was only lost here stays in the copy, also when another version was pruned', async () => {
    const h = home('old', true);
    const plan = create(h, 'Plan');
    h.service.revise(plan, agent as never, { markdown: '# Plan\n\nInvented second text.\n' });
    const [first, second] = h.store.rowsOf(plan).flatMap((r) => (r.eventKind === 'version-chunk' ? [r] : []));
    await backup(h);
    const texts = (root: string): string[] => fs.readdirSync(path.join(h.dir, root, 'blobs', docKeyOf(plan)));
    for (const row of [first, second]) expect(texts('backups/documents')).toContain(`${row.payloadHash}.json`);

    add(h, plan, { eventKind: 'prune', versionIds: [first.versionId] }, byPhone());
    SafeFsExecutor.safeRmSync(path.join(h.dir, 'documents/blobs', docKeyOf(plan), `${second.payloadHash}.json`), OP);
    await backup(h);
    expect(texts('documents')).not.toContain(`${second.payloadHash}.json`);
    expect(texts('backups/documents')).toContain(`${second.payloadHash}.json`);
    expect(texts('backups/documents')).not.toContain(`${first.payloadHash}.json`);
  });

  it('a copy that cannot be made is said, and the backup is made all the same', async () => {
    const h = home('old', true);
    create(h, 'Plan');
    fs.mkdirSync(path.join(h.dir, 'backups'), { recursive: true });
    fs.writeFileSync(path.join(h.dir, 'backups/documents'), 'in the way');
    const said = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const id = await backup(h);
    said.mockRestore();
    expect(new BackupManager(h.dir).listSnapshots().map((s) => s.id)).toEqual([id]);
    expect(documentsCopyStatus(h.dir)).toMatchObject({ at: null, failed: { reason: expect.any(String) } });
  });
});
