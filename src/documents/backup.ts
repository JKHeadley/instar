/**
 * Instar Documents — the copy that every backup brings up to date, and the way back (spec §3.4).
 *
 * The copy lies at `<stateDir>/backups/documents/`: the row files, the text blobs as hard links (they never
 * change, so a link is a full copy that costs no room), and `facts.json`. Whoever makes the backup makes it, in
 * its worker or in the command line, from the files alone. The nightly copy to a second computer takes it along.
 * On this computer it helps when files are deleted or damaged, not when the disk is lost.
 *
 * A row can only be read where the key of the machine that signed it is known. A new computer knows none of the
 * old ones, so `facts.json` holds the PUBLIC keys the rows name, beside what each document was when it was copied:
 * which rows could be read, and who could read them. The running server writes that sheet before a backup.
 *
 * The way back is history, never authority. The owner starts the restore; the next start of the server merges.
 * The bundled keys count for exactly the listed rows, by content, and only for a document that only the owner
 * could read and that only the owner can read here. Everything else must pass this machine's own checks, or it is
 * kept and stays hidden. A decision always stays hidden: it is not given again. Nobody is told of a restored row,
 * and no key, device or permission is added. What was purged here stays purged.
 *
 * Deletion: a purged text leaves the copy with the next backup. Second computers keep their last three nightly copies.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { MachineKeyLookup } from '../core/AppRecordSignatures.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { checkBlob, type Blob } from './blobs.js';
import { rowHash, verifyRowSignature } from './chain.js';
import { checkRowOrigin, type DeviceKeyLookup, type ListLookup } from './originCheck.js';
import { blobHashesOf, rowKeyOf, validateRow, type ConversationRef, type DocRow, type RowKey } from './rows.js';
import { docKeyOf, readJson, readJsonl, safeReaddir, type DocumentStore, type RefusedPlace } from './store.js';
import type { Audience } from './teamAdapter.js';

type DeviceFacts = Extract<ReturnType<DeviceKeyLookup>, { status: 'ok' }>;
/** What only the running server knows, at one moment. Keys by `machine|keyHash` and `device|keyHash`. */
interface Sheet {
  /** The rows that could be read, by content hash. Only a row named here may ever be read from a backup. */
  rows: Record<RowKey, string>;
  /** Every conversation the document has lived in, the present one last, and who could read it by all of them. */
  docs: Record<string, { places: ConversationRef[]; audience: Audience }>;
  machines: Record<string, string>;
  devices: Record<string, Pick<DeviceFacts, 'publicKey' | 'client' | 'mayWrite' | 'approvedVia'>>;
}
/** `waiting`: rows an earlier restore could not show. `restoring`: a restore was under way, so this is not the whole picture. */
interface ServerSheet extends Sheet { waiting: RowKey[]; restoring: boolean }
interface Facts extends Sheet { version: 1; at: string }
export interface RestoreResult { at: string; documents: number; shown: number; hidden: number; refused: number }

const OP = 'src/documents/backup.ts';
const BLOB_FILE = /^[0-9a-f]{64}\.json$/;
const COPY = path.join('backups', 'documents');
const sheetFile = (stateDir: string): string => path.join(stateDir, 'documents', 'sheet.json');
const markerFile = (stateDir: string): string => path.join(stateDir, 'state', 'documents-restore.json');
const resultFile = (stateDir: string): string => path.join(stateDir, 'state', 'documents-restored.json');
const failedFile = (stateDir: string): string => path.join(stateDir, 'backups', 'documents-failed.json');
const remove = (target: string): void => SafeFsExecutor.safeRmSync(target, { recursive: true, force: true, operation: OP });
const write = (file: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  SafeFsExecutor.atomicWriteFileSync(file, JSON.stringify(value), { operation: OP, mode: 0o600 });
};

// ── The sheet: written by the running server right before a backup ──────────────────────────

export interface ServerSide {
  store: DocumentStore;
  /** Every conversation the document has lived in, the present one last; null for a document that is not here. */
  places(docId: string): ConversationRef[] | null;
  audience(place: ConversationRef): Audience;
  machineKey: MachineKeyLookup;
  device: DeviceKeyLookup;
}

/** The others get their turn after each step, because a busy disk can hold every one of them. */
function inTurns(): () => Promise<void> {
  let since = Date.now();
  return async () => { if (Date.now() - since > 5) { await new Promise((done) => setTimeout(done, 5)); since = Date.now(); } };
}

function audienceOfAll(audience: ServerSide['audience'], places: readonly ConversationRef[]): Audience {
  const all = places.map(audience);
  return all.includes('shared') ? 'shared' : !all.length || all.includes('unknown') ? 'unknown' : 'owner-only';
}

/** In parts: the server goes on answering in between. A row written meanwhile is in this sheet or in the next one. */
export async function writeSheet(stateDir: string, side: ServerSide): Promise<void> {
  const sheet: ServerSheet = { rows: {}, docs: {}, machines: {}, devices: {}, restoring: documentsWanted(stateDir), waiting: side.store.hiddenRows().filter((h) => h.why === 'restored').map((h) => h.key) };
  const breathe = inTurns();
  const placesOf = new Map<string, ConversationRef[]>();
  for (const docId of side.store.docIds()) {
    await breathe();
    const places = side.places(docId);
    if (places) placesOf.set(docId, places);
    for (const row of side.store.rowsOf(docId)) {
      sheet.rows[rowKeyOf(row)] = side.store.hashOf(row);
      const m = row.machineSig;
      const machine = `${m.machineId}|${m.signerKeyHash}`;
      if (!sheet.machines[machine]) {
        const key = side.machineKey(m.machineId, m.signerKeyHash, Date.parse(row.receivedAt));
        if (key.status === 'ok') sheet.machines[machine] = key.publicKeyPem;
      }
      if (row.actor.type !== 'owner-phone') continue;
      const { deviceId, keyHash } = row.actor.signedOrigin;
      if (sheet.devices[`${deviceId}|${keyHash}`]) continue;
      const d = side.device(deviceId, keyHash, { access: row.access, personKey: null });
      if (d.status === 'ok' && d.role === 'owner') sheet.devices[`${deviceId}|${keyHash}`] = { publicKey: d.publicKey, client: d.client, mayWrite: d.mayWrite, approvedVia: d.approvedVia ?? null };
    }
  }
  // Who can read a conversation is asked after all rows are noted, so no row is newer than the answer that counts for
  // it. Once for each conversation: the answer may take a look at every other machine's address.
  const asked = new Map<ConversationRef, Audience>();
  for (const place of new Set([...placesOf.values()].flat())) { await breathe(); asked.set(place, side.audience(place)); }
  for (const [docId, places] of placesOf) sheet.docs[docId] = { places, audience: audienceOfAll((place) => asked.get(place)!, places) };
  // Not on this thread, and not forced to the disk: a sheet that is lost is written again before the next backup.
  const file = sheetFile(stateDir);
  const next = `${file}.${crypto.randomUUID()}`;
  await fs.promises.writeFile(next, JSON.stringify(sheet), { mode: 0o600 });
  await fs.promises.rename(next, file);
}

let server: { stateDir: string; side: () => ServerSide | null } | null = null;
export function setDocumentsServer(s: typeof server): void { server = s; }

/** Called in the server before a backup starts; never throws. Without a running server the last sheet is used. */
export async function beforeBackup(stateDir: string): Promise<void> {
  if (server?.stateDir !== stateDir) return;
  try {
    const side = server.side();
    if (side) await writeSheet(stateDir, side);
  } catch (error) { // @silent-fallback-ok: said in the log; the last sheet stands, and a document it does not name comes back hidden
    console.warn(`[documents] the sheet for the backup was not renewed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// ── The copy: made with every backup, from the files alone ──────────────────────────────────

/** Never throws: a backup without the documents is still a backup, and `documentsCopyStatus` says what is missing. */
export function copyDocuments(stateDir: string): void {
  try {
    if (fs.existsSync(path.join(stateDir, 'documents', 'rows'))) copyAll(stateDir);
    remove(failedFile(stateDir));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`[documents] this backup holds no new copy of the documents: ${reason}`); // @silent-fallback-ok: said here and in GET /backups
    try { write(failedFile(stateDir), { at: new Date().toISOString(), reason }); } catch { /* @silent-fallback-ok: the log line above stands */ }
  }
}

function copyAll(stateDir: string): void {
  const from = path.join(stateDir, 'documents');
  const to = path.join(stateDir, COPY);
  const before = readJson<Facts>(path.join(to, 'facts.json'));
  const sheet = readJson<ServerSheet>(sheetFile(stateDir)) ?? { rows: {}, docs: {}, machines: {}, devices: {}, waiting: [], restoring: false };
  // Half restored, many rows are here and not yet shown. The copy stays as it is, or it would forget they could be read.
  if (sheet.restoring || documentsWanted(stateDir)) return;
  fs.mkdirSync(path.join(to, 'rows'), { recursive: true, mode: 0o700 });

  // The rows first and what may be read of them after that: a row that is hidden is noted so before it is written.
  // A document that is not here any more stays in the copy as it was. That is what the copy is for.
  const live = new Set<RowKey>();
  const files = new Map<string, DocRow[]>();
  for (const file of new Set([...safeReaddir(path.join(from, 'rows')), ...safeReaddir(path.join(to, 'rows'))])) {
    if (!file.endsWith('.jsonl')) continue;
    const target = path.join(to, 'rows', file);
    const old = readJsonl<DocRow>(target);
    const now = readJsonl<DocRow>(path.join(from, 'rows', file));
    const here = new Set(now.map(rowKeyOf));
    const rows = [...old.filter((row) => !here.has(rowKeyOf(row))), ...now];
    files.set(file, rows);
    for (const key of here) live.add(key);
    if (rows.length !== old.length || now.length > old.length) SafeFsExecutor.atomicWriteFileSync(target, rows.map((row) => `${JSON.stringify(row)}\n`).join(''), { operation: OP, mode: 0o600 });
  }
  const refused = new Map([...readJsonl<RefusedPlace>(path.join(to, 'refused.jsonl')), ...readJsonl<RefusedPlace>(path.join(from, 'refused.jsonl'))].map((p) => [`${p.s}#${p.seq}`, p]));
  SafeFsExecutor.atomicWriteFileSync(path.join(to, 'refused.jsonl'), [...refused.values()].map((p) => `${JSON.stringify(p)}\n`).join(''), { operation: OP, mode: 0o600 });

  for (const key of safeReaddir(path.join(from, 'blobs'))) {
    const dir = path.join(to, 'blobs', key);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const there = new Set(safeReaddir(dir));
    for (const file of safeReaddir(path.join(from, 'blobs', key))) if (BLOB_FILE.test(file) && !there.has(file)) link(path.join(from, 'blobs', key, file), path.join(dir, file));
  }
  // Text that was deleted on purpose goes. Text that is only missing stays.
  for (const [docId, pruned] of Object.entries(readJson<Record<string, string[]>>(path.join(from, 'pruned.json')) ?? {})) {
    for (const [hash, versions] of versionsOf(files.get(`${docKeyOf(docId)}.jsonl`) ?? [])) {
      const text = path.join(to, 'blobs', docKeyOf(docId), `${hash}.json`);
      if (versions.every((v) => pruned.includes(v)) && fs.existsSync(text)) remove(text);
    }
  }
  const purged = new Set(readJson<string[]>(path.join(from, 'purged.json')) ?? []);
  for (const docId of purged) remove(path.join(to, 'blobs', docKeyOf(docId)));

  const hidden = readJson<Record<RowKey, string>>(path.join(from, 'hidden.json')) ?? {};
  const waiting = new Set(sheet.waiting);
  const facts: Facts = { version: 1, at: new Date().toISOString(), rows: {}, docs: {}, machines: {}, devices: {} };
  const known = { docs: { ...before?.docs, ...sheet.docs }, machines: { ...before?.machines, ...sheet.machines }, devices: { ...before?.devices, ...sheet.devices } };
  const take = <T>(all: Record<string, T>, into: Record<string, T>, key: string): void => { if (all[key] !== undefined) into[key] = all[key]; };
  for (const row of [...files.values()].flat()) {
    const key = rowKeyOf(row);
    const hash = rowHash(row);
    // A row that is lost here, or that an earlier restore could not show, stays as the copy had it. Every other row
    // needs the server's word that it could be read; a row newer than the sheet has none and waits for the next one.
    if (purged.has(row.docId)) continue;
    const asBefore = !live.has(key) || waiting.has(key);
    if ((asBefore ? before?.rows[key] : sheet.rows[key]) !== hash || (!asBefore && hidden[key] !== undefined)) continue;
    facts.rows[key] = hash;
    take(known.docs, facts.docs, row.docId);
    take(known.machines, facts.machines, `${row.machineSig.machineId}|${row.machineSig.signerKeyHash}`);
    if (row.actor.type === 'owner-phone') take(known.devices, facts.devices, `${row.actor.signedOrigin.deviceId}|${row.actor.signedOrigin.keyHash}`);
  }
  write(path.join(to, 'facts.json'), facts);
}

/** Which versions of a document use a text. A text goes only when every one of them was pruned. */
function versionsOf(rows: readonly DocRow[]): Map<string, string[]> {
  const versions = new Map<string, string[]>();
  for (const row of rows) if (row.eventKind === 'version-chunk') versions.set(row.payloadHash, [...versions.get(row.payloadHash) ?? [], row.versionId]);
  return versions;
}

function link(from: string, to: string): void {
  try { fs.linkSync(from, to); } catch (error) { // @silent-fallback-ok: a file system without links gets a full copy; a file deleted meanwhile is not wanted
    if (fs.existsSync(from)) fs.copyFileSync(from, to); else if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

/** The copy as it lies there now, linked into one snapshot folder that leaves this computer. Returns its size. */
export function addDocumentsTo(stateDir: string, snapshotDir: string): number {
  let bytes = 0;
  const walk = (from: string, to: string): void => {
    fs.mkdirSync(to, { recursive: true, mode: 0o700 });
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      const [a, b] = [path.join(from, entry.name), path.join(to, entry.name)];
      if (entry.isDirectory()) walk(a, b);
      else if (entry.isFile()) { link(a, b); bytes += fs.statSync(b).size; }
    }
  };
  const from = path.join(stateDir, COPY);
  if (fs.existsSync(path.join(from, 'facts.json'))) walk(from, path.join(snapshotDir, 'documents'));
  return bytes;
}

/** For GET /backups: when the documents were copied last, why not since then, and what the last restore brought back. */
export function documentsCopyStatus(stateDir: string): { at: string | null; failed: { at: string; reason: string } | null; restoring: boolean; restored: RestoreResult | null } {
  return {
    at: fs.statSync(path.join(stateDir, COPY, 'facts.json'), { throwIfNoEntry: false })?.mtime.toISOString() ?? null,
    failed: readJson(failedFile(stateDir)),
    restoring: fs.existsSync(markerFile(stateDir)),
    restored: readJson(resultFile(stateDir)),
  };
}

// ── The way back ────────────────────────────────────────────────────────────────────────────

/** The owner restores a snapshot: the next start of the server merges the documents that belong to it. */
export function askForDocuments(stateDir: string, snapshotId: string): void {
  // A copy fetched from a second computer brings its own; a snapshot made here shares the one of this computer.
  const from = [path.join('backups', snapshotId, 'documents'), COPY].find((dir) => fs.existsSync(path.join(stateDir, dir, 'facts.json')));
  if (from) write(markerFile(stateDir), { from });
}

let restoring = false;
/** The running server, once a minute: do what `askForDocuments` left behind, once at a time. */
export async function restoreDocumentsIfAsked(stateDir: string): Promise<void> {
  const side = !restoring && server?.stateDir === stateDir && documentsWanted(stateDir) ? server.side() : null;
  if (!side) return;
  restoring = true;
  try { await restoreDocuments(stateDir, side); } catch (error) { // @silent-fallback-ok: said here, GET /backups says restoring, and the next minute goes on
    console.warn(`[documents] the restore stopped and goes on in a minute: ${error instanceof Error ? error.message : String(error)}`);
  } finally { restoring = false; }
}

export const documentsWanted = (stateDir: string): boolean => fs.existsSync(markerFile(stateDir));

const WHERE = new Set<DocRow['eventKind']>(['created', 'primary-set']);

/** Merge what `askForDocuments` named. Safe to run again: it stops anywhere and goes on at the next start. */
export async function restoreDocuments(stateDir: string, side: ServerSide): Promise<RestoreResult | null> {
  const from = readJson<{ from?: string }>(markerFile(stateDir))?.from;
  const dir = from && /^backups\/([0-9TZ-]+\/)?documents$/.test(from.replaceAll(path.sep, '/')) ? path.join(stateDir, from) : null;
  const facts = dir ? readJson<Facts>(path.join(dir, 'facts.json')) : null;
  if (!dir || facts?.version !== 1) {
    console.warn('[documents] the backup holds no copy of the documents that can be read; none was restored');
    remove(markerFile(stateDir));
    return null;
  }
  const { store } = side;
  const breathe = inTurns();
  const result: RestoreResult = { at: '', documents: 0, shown: 0, hidden: 0, refused: 0 };
  store.newIncarnation(); // rows written after the backup may live on other machines under the old numbers
  for (const file of safeReaddir(path.join(dir, 'rows'))) {
    const rows = readJsonl<DocRow>(path.join(dir, 'rows', file)).filter((row) => validateRow(row).ok);
    const docId = rows[0]?.docId;
    if (!docId || file !== `${docKeyOf(docId)}.jsonl` || rows.some((row) => row.docId !== docId)) continue;
    // The texts of a row come in the same step as its check or the row itself. While the server does other work, a
    // refused row of another computer takes back a text that no row here names yet.
    const bringTexts = (row: DocRow): void => {
      for (const hash of store.lacksText(row) ? blobHashesOf(row) : []) {
        const blob = readJson<Blob>(path.join(dir, 'blobs', docKeyOf(docId), `${hash}.json`));
        if (blob && checkBlob(blob, hash).ok) store.putBlob(docId, blob);
      }
    };
    const may = readable(facts, side, docId);
    const bring = async (some: DocRow[], open: boolean): Promise<boolean> => {
      const shown = new Set<RowKey>();
      for (const row of open ? some : []) { bringTexts(row); if (may(row)) shown.add(rowKeyOf(row)); await breathe(); }
      store.markRestored(some, shown);
      let all = open;
      for (const row of some) {
        bringTexts(row);
        const came = store.restoreRow(row);
        if (came === 'refused') store.releaseText(row);
        result[came]++;
        if (came !== 'shown' && facts.rows[rowKeyOf(row)] !== undefined) all = false;
        await breathe();
      }
      return all;
    };
    // Where the document belongs comes first, one step after the other. A document that stands elsewhere here is not
    // moved. The rest is shown only when every step arrived and the document really stands where it stood.
    const was = facts.docs[docId]?.places ?? [];
    let placed = (side.places(docId) ?? []).every((place, i) => place === was[i]);
    for (const row of rows.filter((r) => WHERE.has(r.eventKind))) placed = await bring([row], placed);
    const now = side.places(docId);
    placed = placed && now?.length === was.length && now.every((place, i) => place === was[i]);
    await bring(rows.filter((row) => !WHERE.has(row.eventKind)), placed);
    result.documents++;
  }
  for (const place of readJsonl<RefusedPlace>(path.join(dir, 'refused.jsonl'))) { store.restoreRefused(place); await breathe(); }
  result.at = new Date().toISOString();
  write(resultFile(stateDir), result);
  remove(markerFile(stateDir));
  console.log(`[documents] restored from the backup: ${result.documents} documents, ${result.shown} entries to read, ${result.hidden} kept hidden, ${result.refused} left out`);
  return result;
}

/** May this row of the copy be read here? */
function readable(facts: Facts, side: ServerSide, docId: string): (row: DocRow) => boolean {
  const was = facts.docs[docId];
  const machines: MachineKeyLookup = (id, hash) => (facts.machines[`${id}|${hash}`] ? { status: 'ok', publicKeyPem: facts.machines[`${id}|${hash}`] } : { status: 'unknown' });
  const devices: DeviceKeyLookup = (id, hash) => {
    const d = facts.devices[`${id}|${hash}`];
    return d ? { status: 'ok', role: 'owner', personKey: null, ...d } : { status: 'unknown' };
  };
  const listOf: ListLookup = (id, hash) => {
    try { return JSON.parse(side.store.getBlob(id, hash)?.text ?? 'null') as string[] | null; } catch { return null; } // @silent-fallback-ok: an unreadable list proves nothing; the row stays hidden
  };
  return (row) => {
    // Exactly this row, as it could be read then, in the place it had then, for the same readers.
    if (row.eventKind === 'decision' || facts.rows[rowKeyOf(row)] !== rowHash(row)) return false;
    if (!was || was.audience === 'unknown' || audienceOfAll(side.audience, was.places) !== was.audience) return false;
    const own = side.store.vouch(row);
    if (own !== 'unknown') return own === 'ok';
    return was.audience === 'owner-only' && row.actor.type !== 'person'
      && verifyRowSignature(row, machines) === 'ok' && checkRowOrigin(row, devices, new Set(), listOf) === 'ok';
  };
}
