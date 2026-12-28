/**
 * Instar Documents — replication between machines by version-vector pull (spec §5.1).
 *
 * A peer asks with what it holds (`have`: stream → highest seq); the answer is the rows beyond it,
 * paged by bytes (at most `FORMAT.pageBytes`, always at least one row) together with every blob those
 * rows name. A row's blobs are written before the row itself: a held row is never asked for again, so a power loss
 * in between must not leave a row without its text. The store refuses text of a purged document or a pruned version,
 * and a purge or prune row deletes what is there; the responder never serves such text either, and `purged`/`pruned`
 * are listed for diagnostics. Every row is re-verified by the receiver's
 * own ingest; nothing a peer sends is trusted as-is. Failures are counted per peer, never swallowed.
 */
import { checkBlob, type Blob } from './blobs.js';
import { FORMAT, rowKeyOf, streamOf, validateRow, type DocRow } from './rows.js';
import type { DocumentStore } from './store.js';

export interface SyncPage {
  purged: string[];
  pruned: Record<string, string[]>;
  rows: DocRow[];
  blobs: Array<{ docId: string; hash: string; blob: Blob }>;
  /** The responder's vector, so the receiver knows whether more pages remain. */
  vector: Record<string, number>;
}

/** Build one page for a peer. Bounded by bytes; blobs ride with the rows that name them. */
export function buildSyncPage(store: DocumentStore, have: Record<string, number>, maxBytes: number = FORMAT.pageBytes): SyncPage {
  const purged = store.docIds().filter((d) => store.isPurged(d));
  const pruned: Record<string, string[]> = {};
  for (const d of store.docIds()) {
    const ids = [...new Set(store.allRowsOf(d).flatMap((r) => (r.eventKind === 'prune' ? r.versionIds : [])))];
    if (ids.length) pruned[d] = ids;
  }
  // Rows and the blobs they name travel together under ONE budget: a row is added only with all of
  // its blobs, so a receiver whose vector moves past a row has that row's text too. The first row always
  // goes, with its blobs, so a page is never empty (a single row's blobs are each ≤ the blob bound).
  const candidates = store.rowsBeyond(have, Number.MAX_SAFE_INTEGER);
  const rows: DocRow[] = [];
  const blobs: SyncPage['blobs'] = [];
  const sent = new Set<string>();
  let bytes = 0;
  for (const r of candidates) {
    const rowBytes = Buffer.byteLength(JSON.stringify(r), 'utf8');
    const extra: SyncPage['blobs'] = [];
    let extraBytes = 0;
    if (!store.isPurged(r.docId)) {
      for (const hash of blobHashesOf(r)) {
        if (sent.has(`${r.docId}|${hash}`)) continue;
        if (r.eventKind === 'version-chunk' && store.isPruned(r.docId, r.versionId)) continue;
        const blob = store.getBlob(r.docId, hash);
        if (!blob) continue;
        extra.push({ docId: r.docId, hash, blob });
        extraBytes += Buffer.byteLength(JSON.stringify(blob), 'utf8');
      }
    }
    if (rows.length > 0 && bytes + rowBytes + extraBytes > maxBytes) break;
    rows.push(r);
    for (const b of extra) { blobs.push(b); sent.add(`${b.docId}|${b.hash}`); }
    bytes += rowBytes + extraBytes;
  }
  return { purged, pruned, rows, blobs, vector: store.have() };
}

/** The blob hashes a row names (its text lives in blobs). */
export function blobHashesOf(r: DocRow): string[] {
  switch (r.eventKind) {
    case 'created': return [r.titleHash, r.docSaltHash];
    case 'version': return [r.noteHash, r.addressesHash].filter((x): x is string => !!x);
    case 'version-chunk': return [r.payloadHash];
    case 'comment': return [r.anchor.anchorHash, r.bodyHash];
    case 'comment-edit': return [r.bodyHash];
    case 'comment-reanchor': return [r.anchor.anchorHash];
    case 'reply': return [r.bodyHash];
    case 'addressed': return [r.commentKeysHash];
    case 'send': return [r.coveredHash];
    case 'link': return r.reasonHash ? [r.reasonHash] : [];
    case 'title': return [r.titleHash];
    case 'decision-ask': return [r.questionHash];
    case 'decision': return [r.questionHash, ...(r.noteHash ? [r.noteHash] : [])];
    default: return [];
  }
}

export interface ApplyResult { applied: number; pending: number; ignored: number; blobs: number }

/** The longest stretch of a page that keeps the server from everything else. */
const STRETCH_MS = 20;

/** Call it between two pieces of work: after a long enough stretch the server gets its turn. */
export function turns(): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < STRETCH_MS) return;
    await new Promise<void>((done) => { setImmediate(done); });
    since = performance.now();
  };
}

/** The store's re-check of waiting rows, with turns for the server. */
export async function recheckInTurns(store: DocumentStore, turn = turns()): Promise<number> {
  const steps = store.recheckSteps();
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
    await turn();
  }
}

/**
 * Apply a page from a peer, row by row, each with its blobs; then what still waited, then the remaining blobs. Every
 * write waits for the disk, so between two rows the server gets its turn: a first page holds many documents.
 */
export async function applySyncPage(store: DocumentStore, input: unknown): Promise<ApplyResult> {
  const out: ApplyResult = { applied: 0, pending: 0, ignored: 0, blobs: 0 };
  if (!input || typeof input !== 'object') return out;
  const page = input as Partial<SyncPage>;
  const rows = Array.isArray(page.rows) ? (page.rows as DocRow[]) : [];
  const blobs = new Map<string, SyncPage['blobs'][number]>();
  for (const b of Array.isArray(page.blobs) ? page.blobs : []) {
    if (b && typeof b === 'object' && typeof b.docId === 'string' && typeof b.hash === 'string') blobs.set(`${b.docId}|${b.hash}`, b);
  }
  const turn = turns();
  /** Checked and stored; false when it is not a blob of this name or the store refuses it. */
  const put = ({ docId, hash, blob }: SyncPage['blobs'][number], row?: DocRow): boolean => {
    if (!checkBlob(blob, hash).ok) return false;
    const version = chunkVersion(store, docId, hash, row);
    return store.putBlob(docId, blob, version ? { forVersion: version } : {}) !== null;
  };
  // Rows in seq order per stream, so chains apply in one pass where possible.
  rows.sort((a, b) => (a.origin === b.origin ? a.seq - b.seq : a.origin < b.origin ? -1 : 1));
  for (const r of rows) {
    const mine = validateRow(r).ok ? blobHashesOf(r).filter((hash) => { const b = blobs.get(`${r.docId}|${hash}`); return !!b && put(b, r); }) : [];
    const res = store.ingest(r);
    if (res === 'applied') out.applied++;
    else if (res === 'pending') out.pending++;
    else if (typeof res === 'object') out.ignored++;
    for (const hash of mine) {
      // Only blobs some held or waiting row names.
      if (rowNamesBlob(store, r.docId, hash)) { out.blobs++; blobs.delete(`${r.docId}|${hash}`); } else if (res !== 'pending') store.dropBlob(r.docId, hash);
    }
    await turn();
  }
  out.applied += await recheckInTurns(store, turn);
  for (const b of blobs.values()) {
    if (rowNamesBlob(store, b.docId, b.hash) && put(b)) out.blobs++;
    await turn();
  }
  return out;
}

function rowNamesBlob(store: DocumentStore, docId: string, hash: string): boolean {
  return store.allRowsOf(docId).some((r) => blobHashesOf(r).includes(hash));
}

function chunkVersion(store: DocumentStore, docId: string, hash: string, arriving?: DocRow): string | null {
  // A blob shared by a pruned and a kept version is kept: name a kept version if there is one.
  const versions = [...store.allRowsOf(docId), ...(arriving ? [arriving] : [])].flatMap((r) => (r.eventKind === 'version-chunk' && r.payloadHash === hash ? [r.versionId] : []));
  if (versions.length === 0) return null;
  return versions.find((v) => !store.isPruned(docId, v)) ?? versions[0];
}

export interface DocumentPeer {
  machineId: string;
  fetchPage(have: Record<string, number>): Promise<unknown>;
}

/** Pulls from every peer on a cadence, page by page, counting failures per peer. */
export class DocumentPuller {
  private failures = new Map<string, { count: number; lastError: string; at: string }>();
  private running = false;
  /** Look for rows whose text is not here: at the first tick, and after rows came in. */
  private look = true;
  private without: DocRow[] = [];
  /** Which peer was already asked for which row's text. */
  private readonly asked = new Set<string>();

  constructor(private readonly store: () => DocumentStore | null, private readonly peers: () => DocumentPeer[], private readonly maxPages = 20) {}

  health(): Record<string, { count: number; lastError: string; at: string }> { return Object.fromEntries(this.failures); }

  async tick(): Promise<void> {
    if (this.running) return;
    const store = this.store();
    if (!store) return;
    this.running = true;
    try {
      for (const peer of this.peers()) {
        try {
          for (let page = 0; page < this.maxPages; page++) {
            const before = JSON.stringify(store.have());
            const res = await peer.fetchPage(store.have());
            const applied = await applySyncPage(store, res);
            if (applied.applied > 0) this.look = true;
            const theirs = (res as { vector?: Record<string, number> } | null)?.vector ?? {};
            const behind = Object.entries(theirs).some(([s, n]) => (store.have()[s] ?? 0) < n);
            if (!behind || JSON.stringify(store.have()) === before || applied.applied === 0) break;
          }
          await this.fetchMissingText(store, peer);
          this.failures.delete(peer.machineId);
        } catch (err) {
          const prev = this.failures.get(peer.machineId);
          this.failures.set(peer.machineId, { count: (prev?.count ?? 0) + 1, lastError: err instanceof Error ? err.message : String(err), at: new Date().toISOString() });
        }
      }
    } finally {
      this.running = false;
    }
  }

  /**
   * A row counts as held only with its text. A machine that stopped between a row and its text would never ask for that
   * row again, so each such row is asked for once more from each peer. A peer that does not answer is asked at a later tick.
   */
  private async fetchMissingText(store: DocumentStore, peer: DocumentPeer): Promise<void> {
    if (this.look) {
      this.look = false;
      const turn = turns();
      this.without = [];
      for (const d of store.docIds()) { this.without.push(...store.rowsWithoutText(d, blobHashesOf)); await turn(); }
    }
    for (let page = 0; page < this.maxPages; page++) {
      const open = this.without.filter((r) => !this.asked.has(`${peer.machineId}|${rowKeyOf(r)}`)).sort((a, b) => a.seq - b.seq);
      if (open.length === 0) return;
      const first = open[0];
      const res = await peer.fetchPage({ ...store.have(), [streamOf(first)]: first.seq - 1 });
      const applied = await applySyncPage(store, res);
      const sent = new Set(((res as Partial<SyncPage> | null)?.rows ?? []).map((r) => rowKeyOf(r)));
      // The peer's other new rows may fill a page before this row: then it is asked again. Else it does not have the row.
      for (const r of open) if (sent.has(rowKeyOf(r)) || (r === first && applied.applied === 0)) this.asked.add(`${peer.machineId}|${rowKeyOf(r)}`);
      this.without = this.without.filter((r) => store.rowsWithoutText(r.docId, blobHashesOf).includes(r));
    }
  }
}
