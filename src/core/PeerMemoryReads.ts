/**
 * What this machine may read from the replicated records of the agent's other machines about the
 * person it works for: learned preferences (hints) and whom a conversation belongs to (context). And
 * what the agent asks for by itself: learnings, action items and the list of knowledge sources.
 * server.ts injects the stores; nothing here writes a peer's record into a local store.
 */
import { isDeepStrictEqual } from 'node:util';
import { HybridLogicalClock } from './HybridLogicalClock.js';
import type { BuildRecordData } from './ReplicatedRecordEmitter.js';
import type { OwnOriginRecord } from './ReplicatedPeerStreamReader.js';
import type { OriginRecord } from './UnionReader.js';
import type { PreferenceEntry, PreferencesStore } from './PreferencesManager.js';
import { buildPrefRecordData, prefEntryToOriginRecord, PREF_STORE_KEY } from './PreferencesReplicatedStore.js';
import { deriveTopicOperatorRecordKey, renderForeignTopicOperatorContext, TOPIC_OPERATOR_STORE_KEY } from './TopicOperatorReplicatedStore.js';
import { TOPIC_NAMES_STORE_KEY } from '../messaging/TelegramTopicNameReplication.js';

/** The part of ReplicatedPeerStreamReader used here. */
export interface PeerStreams {
  loadOriginRecords(store: string, recordKey: string): OriginRecord[];
  listRecordKeys(store: string): string[];
  loadPeerOriginRecords(store: string): Map<string, OriginRecord[]>;
}

export interface PeerMemoryDeps {
  /** Absent while the journal is off: only this machine's own records are read then. */
  streams: () => PeerStreams | undefined;
  /** This agent's active, not revoked machines whose records for the store are in use. */
  activePeers: (store: string) => Set<string>;
}

const newest = (records: OriginRecord[]): OriginRecord | undefined => records.reduce<OriginRecord | undefined>(
  (max, r) => (!max || HybridLogicalClock.compare(r.envelope.hlc, max.envelope.hlc) > 0 ? r : max), undefined);

/** A damaged machine list or journal must not cost the caller what this machine knows by itself. */
function readPeers<T>(what: string, read: () => T, alone: () => T): T {
  try { return read(); } catch (err) {
    console.warn(`[peer-memory] ${what}: the other machines are left out, only this machine's own records count: ${err instanceof Error ? err.message : String(err)}`);
    return alone();
  }
}

/**
 * The preferences to use here, at most one record per key, so the same wish learned on two
 * machines opens no conflict for the owner to settle. Per key: a withdrawal that is the newest word
 * on any machine wins; then the entry recorded last, so every machine follows the same wording. A
 * wish this machine held once and its file no longer does is not brought back by a peer.
 */
export function readPreferenceRecords(selfId: string, own: PreferenceEntry[], deps: PeerMemoryDeps, removed: PreferencesStore['removed'] = []): Map<string, OriginRecord[]> {
  const mineAs = (p: PreferenceEntry): OriginRecord[] => [prefEntryToOriginRecord(p, selfId)];
  return readPeers('preferences', () => {
    const streams = deps.streams();
    const active = deps.activePeers(PREF_STORE_KEY);
    const withdrawals = new Map(removed.map(r => [r.dedupeKey, Date.parse(r.at)]));
    const ownByKey = new Map(own.map((p) => [p.dedupeKey, p]));
    const out = new Map<string, OriginRecord[]>();
    for (const key of new Set([...ownByKey.keys(), ...(streams?.listRecordKeys(PREF_STORE_KEY) ?? [])])) {
      const held = (streams?.loadOriginRecords(PREF_STORE_KEY, key) ?? []).filter((r) => r.origin === selfId || active.has(r.origin));
      const last = newest(held);
      const mine = ownByKey.get(key);
      // The file changes before the journal flushes. A delayed put must also be
      // newer in source time than the withdrawal, even when it arrived last.
      const cutoff = held.reduce((at, r) => r.envelope.op === 'delete'
        ? Math.max(at, Date.parse(String(r.data.recordedAt)) || r.envelope.hlc.physical) : at,
        withdrawals.get(key) ?? -Infinity);
      if (last?.envelope.op === 'delete') continue;
      const local = mine && (cutoff === -Infinity || Date.parse(mine.recordedAt) > cutoff) ? mine : undefined;
      // After a withdrawal, a late old put from one machine must not hide a valid new one from another.
      const from = cutoff === -Infinity ? last : newest(held.filter((r) => r.envelope.op === 'put' && r.origin !== selfId
        && Date.parse(String(r.data.recordedAt)) > cutoff));
      const remote = from && from.origin !== selfId ? from : undefined;
      if (local) out.set(key, remote && String(remote.data.recordedAt) > local.recordedAt ? [remote] : mineAs(local));
      else if (remote && (withdrawals.has(key) || !held.some(r => r.origin === selfId))) out.set(key, [remote]);
    }
    return out;
  }, () => new Map(own.map((p) => [p.dedupeKey, mineAs(p)])));
}

export function preferenceWithdrawal(dedupeKey: string, recordedAt: string): BuildRecordData {
  const entry: PreferenceEntry = { learning: '(withdrawn)', confidence: 0, dedupeCount: 1, provenance: 'correction-loop', recordedAt, dedupeKey };
  return (hlc, origin, observed) => buildPrefRecordData({ entry, hlc, op: 'delete', origin, observed });
}

/**
 * Tell the other machines about withdrawals inferred from older files as well as explicit removals.
 * A missing or unreadable file says nothing, and a file started anew after a loss says nothing about
 * wishes older than itself: it knows when it was started, a file from before that field by its oldest wish.
 */
export async function announceWithdrawnPreferences(deps: {
  readFile: () => string;
  loadOwn: () => Promise<Map<string, OwnOriginRecord>>;
  emit: (recordKey: string, build: BuildRecordData) => void;
  now: () => Date;
}): Promise<number> {
  // The journal first: a preference saved while it is read is in the file by then, so it is not taken for a missing one.
  const published = await deps.loadOwn();
  let held: Set<unknown>;
  let since: string | undefined;
  try {
    const parsed = JSON.parse(deps.readFile()) as { startedAt?: unknown; preferences?: Array<{ dedupeKey?: unknown; recordedAt?: unknown }> };
    const entries = parsed.preferences ?? [];
    held = new Set(entries.map((p) => p.dedupeKey));
    since = typeof parsed.startedAt === 'string' ? parsed.startedAt : entries.map((p) => String(p.recordedAt)).sort()[0];
  } catch { return 0; /* @silent-fallback-ok: an unreadable or missing file is no withdrawal. */ }
  if (since === undefined) return 0;
  const gone = [...published].filter(([key, record]) => record.op === 'put' && !held.has(key) && String(record.storeFields.recordedAt) >= since).map(([key]) => key);
  for (const dedupeKey of gone) {
    deps.emit(dedupeKey, preferenceWithdrawal(dedupeKey, deps.now().toISOString()));
  }
  return gone.length;
}

/**
 * Whom another machine of this agent recorded for a Telegram conversation, as quoted context for a
 * machine that has no record of its own. It binds nobody: approvals keep asking the local store.
 * Null unless the peer knows the conversation in this same Telegram group, every active peer with a
 * word on it names the same person, and none withdrew it later.
 */
export function peerOperatorContext(topicId: string, chat: string, deps: PeerMemoryDeps): string | null {
  return readPeers('conversation owner', () => readPeerOperator(topicId, chat, deps), () => null);
}

function readPeerOperator(topicId: string, chat: string, deps: PeerMemoryDeps): string | null {
  const streams = deps.streams();
  if (!streams || !/^[1-9][0-9]{0,15}$/.test(topicId)) return null;
  const active = deps.activePeers(TOPIC_OPERATOR_STORE_KEY);
  let found: OriginRecord | undefined;
  for (const [recordKey, all] of streams.loadPeerOriginRecords(TOPIC_OPERATOR_STORE_KEY)) {
    const records = all.filter((r) => active.has(r.origin));
    // The key is a digest of conversation and verified id: a record speaks only for its own conversation.
    if (!records.some((r) => typeof r.data.uid === 'string' && deriveTopicOperatorRecordKey(topicId, r.data.uid) === recordKey)) continue;
    const last = newest(records);
    if (!last || last.envelope.op === 'delete') continue;
    if (found) return null; // two people named for one conversation
    found = last;
  }
  if (!found) return null;
  const origin = found.origin;
  // Conversation numbers restart in another group, so the peer must have named this one in ours.
  const sameGroup = [...streams.loadPeerOriginRecords(TOPIC_NAMES_STORE_KEY).values()].flat().some((r) => {
    const row = r.data.row as { chat?: unknown; topicId?: unknown } | undefined;
    return r.origin === origin && r.envelope.op !== 'delete' && row?.chat === chat && String(row?.topicId) === topicId;
  });
  return sameGroup ? renderForeignTopicOperatorContext({ recordKey: found.envelope.recordKey, origin, data: found.data, conflicted: false }) : null;
}

/** What the agent's other machines hold for one of its lists. */
export interface OtherMachines {
  /** The fields that travel between the machines, and the machine each record comes from. First those that say something newer about a record of the own list, then the newest. */
  records: Array<Record<string, unknown>>;
  /** How many records fit the question. More than `records` holds = ask with a narrower filter. */
  total: number;
  /** Active machines whose records never came, cannot be read in full or cannot be compared. With a name here, an empty list is not "nothing there". */
  missing: string[];
}

/** A long backlog on several machines would otherwise make one answer megabytes long. */
const OTHER_MACHINES_MAX_RECORDS = 100;

/**
 * The records of the other machines beside this machine's own list, read from the copies already here:
 * no call to another machine. The newest word on a record counts: withdrawn = not shown, this machine's
 * own = it stands in the own list already. `wanted` is the question's filter. A record this machine lists
 * for that question is answered with its newer state too, so an action finished elsewhere is seen as finished.
 * Undefined = the copies could not be read at all; the caller still has its own list.
 */
export async function readOtherMachines(
  store: string,
  selfId: string,
  deps: {
    /** Absent while the journal or the sharing of this store is off. */
    streams: () => { readNamingGaps(store: string, machineIds: readonly string[]): Promise<{ records: Map<string, OriginRecord[]>; missing: string[]; ownWhole: boolean }> } | undefined;
    activePeers: PeerMemoryDeps['activePeers'];
  },
  wanted: (data: Record<string, unknown>) => boolean,
): Promise<OtherMachines | undefined> {
  try {
    const asked = deps.activePeers(store);
    if (asked.size === 0) return { records: [], total: 0, missing: [] };
    const streams = deps.streams();
    if (!streams) return { records: [], total: 0, missing: [...asked] };
    const read = await streams.readNamingGaps(store, [...asked]);
    // Asked again after the wait: a machine dropped or revoked meanwhile is neither shown nor named.
    const still = deps.activePeers(store);
    const active = new Set([...asked].filter((id) => still.has(id)));
    if (!read.ownWhole) { // a withdrawal of this machine may be lost in it, and an older copy would look like news
      console.warn(`[peer-memory] ${store}: this machine's own stream cannot be read in full, so the other machines' records are not shown`);
      return { records: [], total: 0, missing: [...active] };
    }
    const found: Array<{ last: OriginRecord; known: boolean }> = [];
    for (const all of read.records.values()) {
      const last = newest(all.filter((r) => r.origin === selfId || active.has(r.origin)));
      if (!last || last.origin === selfId || last.envelope.op === 'delete') continue;
      const own = all.find((r) => r.origin === selfId && r.envelope.op !== 'delete');
      if (own && isDeepStrictEqual(own.data, last.data)) continue;
      if (wanted(last.data) || (own && wanted(own.data))) found.push({ last, known: own !== undefined });
    }
    found.sort((x, y) => Number(y.known) - Number(x.known) || HybridLogicalClock.compare(y.last.envelope.hlc, x.last.envelope.hlc));
    const records = found.slice(0, OTHER_MACHINES_MAX_RECORDS).map(({ last }) => ({ ...last.data, machine: last.origin }));
    return { records, total: found.length, missing: read.missing.filter((id) => active.has(id)) };
  } catch (err) { // @silent-fallback-ok: said in the log; the answer keeps this machine's own list and leaves the field out
    // The kind of failure only: a message could quote a record.
    console.warn(`[peer-memory] ${store}: the other machines are left out (${(err as NodeJS.ErrnoException)?.code ?? (err as Error)?.name ?? 'error'})`);
    return undefined;
  }
}
