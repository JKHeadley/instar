/**
 * Project roster shadow inventory (docs/specs/project-roster-shadow-inventory.md).
 *
 * A pure, read-only join of the project registry (InitiativeTracker projects) with the Chief of Staff
 * roster (confirmed, non-closed bindings). It labels every row and decides nothing: authority is "none",
 * no row is ever input to a write, and an unreadable source makes the rows that need it `unknown-source`
 * instead of looking like an empty list.
 */

export type RosterInventoryClass =
  | 'unknown-source'
  | 'malformed-record'
  | 'malformed-key'
  | 'not-comparable'
  | 'conflict'
  | 'both'
  | 'registry-only'
  | 'roster-only'
  | 'registry-no-conversation';

export type ConflictSubReason = 'two-projects' | 'initiativeId-mismatch' | 'initiativeId-unresolved';

export type SourceState = 'current' | 'off' | 'failed' | 'changed';

export interface RegistryProject { id: string; status: string; version?: number; telegramTopicId?: unknown; title?: unknown }
export interface RosterBinding { conversationKey: string; initiativeId: string | null; bindingHlc: unknown; goal: string; title?: string }

import { createHash } from 'node:crypto';

export interface InventoryRow {
  class: RosterInventoryClass;
  subReasons?: ConflictSubReason[];
  conversationKey: string | null;
  projects: Array<{ id: string; status: string; version: number; telegramTopicId: string | null; title: string | null }>;
  binding: { initiativeId: string | null; bindingHlc: unknown; goal: string; goalTruncated: boolean } | null;
  closedRegistryMatch?: { id: string; status: string };
  initiativeIdNote?: { id: string; status: string } | 'unresolved' | 'unknown-source' | 'none';
  /** A malformed stored key, cut to 128 characters after String(); untrusted text. */
  storedKey?: string;
  /** SHA-256 of the whole stored key, so keys that differ past character 128 stay distinguishable. */
  storedKeySha256?: string;
}

export interface InventoryInput {
  registry: { state: SourceState; projects: RegistryProject[] };
  roster: { state: SourceState; bindings: RosterBinding[] };
}

export interface InventoryResult {
  authority: 'none';
  complete: boolean;
  counts: Record<RosterInventoryClass, number>;
  rows: InventoryRow[];
}

export const NON_CLOSED_STATUSES: ReadonlySet<string> = new Set(['active', 'paused', 'halted', 'awaiting-user']);
export const CLOSED_STATUSES: ReadonlySet<string> = new Set(['completed', 'archived', 'abandoned']);
const GOAL_CAP = 300;
const CANONICAL_TOPIC = /^[1-9][0-9]*$/;

/** The canonical Telegram topic number as text, or null when the value is not exactly canonical. */
export function canonicalTopic(value: unknown): string | null {
  if (typeof value === 'number') value = Number.isSafeInteger(value) && value > 0 ? String(value) : '';
  if (typeof value !== 'string' || !CANONICAL_TOPIC.test(value)) return null;
  return Number.isSafeInteger(Number(value)) ? value : null;
}

function rosterKey(key: string): { kind: 'telegram'; topic: string } | { kind: 'malformed' } | { kind: 'other' } {
  if (!key.startsWith('telegram:')) return { kind: 'other' };
  const topic = canonicalTopic(key.slice('telegram:'.length));
  return topic === null ? { kind: 'malformed' } : { kind: 'telegram', topic };
}

function projectView(p: RegistryProject): InventoryRow['projects'][number] {
  const raw = p.telegramTopicId;
  return {
    id: p.id,
    status: typeof p.status === 'string' ? p.status : String(JSON.stringify(p.status) ?? 'undefined').slice(0, 64),
    version: typeof p.version === 'number' && Number.isFinite(p.version) ? p.version : 1,
    telegramTopicId: raw === undefined || raw === null ? null : String(raw).slice(0, 128),
    title: typeof p.title === 'string' ? p.title : null,
  };
}

function bindingView(b: RosterBinding): NonNullable<InventoryRow['binding']> {
  const goal = String(b.goal ?? '');
  return { initiativeId: b.initiativeId, bindingHlc: b.bindingHlc, goal: goal.slice(0, GOAL_CAP), goalTruncated: goal.length > GOAL_CAP };
}

function emptyCounts(): Record<RosterInventoryClass, number> {
  return { 'unknown-source': 0, 'malformed-record': 0, 'malformed-key': 0, 'not-comparable': 0, conflict: 0, both: 0, 'registry-only': 0, 'roster-only': 0, 'registry-no-conversation': 0 };
}

export function buildRosterInventory(input: InventoryInput): InventoryResult {
  const regOk = input.registry.state === 'current';
  const rosOk = input.roster.state === 'current';
  const projects = regOk ? input.registry.projects : [];
  const bindings = rosOk ? input.roster.bindings : [];
  const byId = new Map(projects.map((p) => [p.id, p]));
  const statusOf = (p: RegistryProject): string | null => (typeof p.status === 'string' && (NON_CLOSED_STATUSES.has(p.status) || CLOSED_STATUSES.has(p.status)) ? p.status : null);
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  // Malformed keys from both sides, grouped by their exact stored text (a registry "007" and a roster
  // "telegram:007" are the same key), so one malformed key forms one row.
  const malformed = new Map<string, { open: RegistryProject[]; bad: RegistryProject[]; binding: RosterBinding | null }>();
  const malformedBucket = (k: string) => { let b = malformed.get(k); if (!b) { b = { open: [], bad: [], binding: null }; malformed.set(k, b); } return b; };
  const rows: InventoryRow[] = [];
  const need = (row: InventoryRow, reg: boolean, ros: boolean): InventoryRow =>
    ((reg && !regOk) || (ros && !rosOk)) ? { ...row, class: 'unknown-source', subReasons: undefined } : row;

  // Topic buckets: canonical Telegram topics from both sides.
  const topics = new Map<string, { open: RegistryProject[]; closed: RegistryProject[]; malformedRecord: RegistryProject[]; binding: RosterBinding | null }>();
  const bucket = (t: string) => { let b = topics.get(t); if (!b) { b = { open: [], closed: [], malformedRecord: [], binding: null }; topics.set(t, b); } return b; };

  for (const p of projects) {
    const status = statusOf(p);
    const raw = p.telegramTopicId;
    const hasKey = raw !== undefined && raw !== null && raw !== '';
    const t = hasKey ? canonicalTopic(raw) : null;
    if (status === null) {
      if (t) bucket(t).malformedRecord.push(p);
      else if (hasKey) malformedBucket(String(raw)).bad.push(p);
      else rows.push(need({ class: 'malformed-record', conversationKey: null, projects: [projectView(p)], binding: null }, true, false));
      continue;
    }
    if (!hasKey) {
      if (NON_CLOSED_STATUSES.has(status)) rows.push(need({ class: 'registry-no-conversation', conversationKey: null, projects: [projectView(p)], binding: null }, true, false));
      continue;
    }
    if (t === null) {
      if (NON_CLOSED_STATUSES.has(status)) malformedBucket(String(raw)).open.push(p);
      continue;
    }
    if (NON_CLOSED_STATUSES.has(status)) bucket(t).open.push(p); else bucket(t).closed.push(p);
  }

  for (const b of bindings) {
    const k = rosterKey(b.conversationKey);
    if (k.kind === 'other') {
      const named = b.initiativeId ? byId.get(b.initiativeId) : undefined;
      const note: InventoryRow['initiativeIdNote'] = !b.initiativeId ? 'none' : !regOk ? 'unknown-source' : named ? { id: named.id, status: projectView(named).status } : 'unresolved';
      rows.push(need({ class: 'not-comparable', conversationKey: b.conversationKey, projects: [], binding: bindingView(b), initiativeIdNote: note }, false, true));
      continue;
    }
    if (k.kind === 'malformed') {
      malformedBucket(b.conversationKey.slice('telegram:'.length)).binding = b;
      continue;
    }
    bucket(k.topic).binding = b;
  }

  for (const [stored, m] of malformed) {
    // A malformed key is reported once per stored text; an unknown-status project on it outranks the key defect.
    if (m.open.length === 0 && m.bad.length === 0 && !m.binding) continue;
    const named = m.binding?.initiativeId ? byId.get(m.binding.initiativeId) : undefined;
    const extra = named && ![...m.open, ...m.bad].includes(named) ? [named] : [];
    const namedBad = named !== undefined && statusOf(named) === null;
    // With no registry side, the stored key is the roster's own full key, shown and hashed as stored.
    const shown = m.open.length + m.bad.length === 0 && m.binding ? m.binding.conversationKey : stored;
    const row: InventoryRow = {
      class: m.bad.length > 0 || namedBad ? 'malformed-record' : 'malformed-key', conversationKey: null,
      projects: [...m.bad, ...m.open, ...extra].map(projectView), binding: m.binding ? bindingView(m.binding) : null,
      storedKey: shown.slice(0, 128), storedKeySha256: sha(shown),
    };
    rows.push(need(row, m.bad.length + m.open.length > 0, !!m.binding));
  }

  // When the roster is not current, a topic known only from the registry still forms its row.
  for (const [topic, t] of topics) {
    const key = `telegram:${topic}`;
    const id = t.binding?.initiativeId ?? null;
    const named = id !== null ? byId.get(id) : undefined;
    const onTopic = (p: RegistryProject | undefined) => !!p && [...t.open, ...t.closed, ...t.malformedRecord].includes(p);
    // A binding's named project that lives elsewhere joins the row, so a mismatch shows both sides.
    // A named project joins the row whether it lives elsewhere or is closed on this topic.
    const extra = named && (!onTopic(named) || t.closed.includes(named)) ? [named] : [];
    const views = [...t.malformedRecord, ...t.open, ...extra].map(projectView);
    const base = { conversationKey: key, projects: views, binding: t.binding ? bindingView(t.binding) : null };
    const closed = (named && t.closed.includes(named)) ? named : t.closed[0];
    const closedMatch = closed ? { closedRegistryMatch: { id: closed.id, status: projectView(closed).status } } : {};
    const namedMalformed = named !== undefined && statusOf(named) === null;
    if (t.malformedRecord.length > 0 || namedMalformed) { rows.push(need({ ...base, class: 'malformed-record' }, true, namedMalformed)); continue; }
    const subReasons: ConflictSubReason[] = [];
    if (t.open.length >= 2) subReasons.push('two-projects');
    if (t.binding && id !== null) {
      if (!named) subReasons.push('initiativeId-unresolved');
      // The binding must name the topic's sole active project, or (with none active) a closed project on it.
      else if (t.open.length > 0 ? !t.open.includes(named) : !t.closed.includes(named)) subReasons.push('initiativeId-mismatch');
    }
    if (subReasons.length > 0) {
      const needsRoster = subReasons.some((r) => r !== 'two-projects');
      rows.push(need({ ...base, ...closedMatch, class: 'conflict', subReasons }, true, needsRoster));
      continue;
    }
    if (t.open.length === 1 && t.binding) { rows.push(need({ ...base, class: 'both' }, true, true)); continue; }
    if (t.open.length === 1) { rows.push(need({ ...base, class: 'registry-only' }, true, true)); continue; }
    if (t.binding) { rows.push(need({ ...base, ...closedMatch, class: 'roster-only' }, true, true)); continue; }
    // Only closed projects name this topic and nothing supervises it: a closed project only enriches rows.
  }

  const counts = emptyCounts();
  for (const r of rows) counts[r.class]++;
  return { authority: 'none', complete: regOk && rosOk && counts['unknown-source'] === 0, counts, rows };
}

const CLASSES: ReadonlySet<string> = new Set(Object.keys(emptyCounts()));
const SOURCE_STATES: ReadonlySet<string> = new Set(['current', 'off', 'failed', 'changed']);

const KEYED: ReadonlySet<string> = new Set(['both', 'registry-only', 'roster-only', 'conflict', 'not-comparable']);
const SUB_REASONS: ReadonlySet<string> = new Set(['two-projects', 'initiativeId-mismatch', 'initiativeId-unresolved']);
const HEX64 = /^[0-9a-f]{64}$/;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const nullableText = (v: unknown): v is string | null => v === null || typeof v === 'string';
const idStatus = (v: unknown): { id: string; status: string } | null =>
  isObj(v) && typeof v.id === 'string' && typeof v.status === 'string' ? { id: v.id, status: v.status } : null;

/** Rebuild one row from its allowed fields only, or null when a field or a class requirement is missing. */
function normalizeRow(r: unknown): InventoryRow | null {
  if (!isObj(r) || typeof r.class !== 'string' || !CLASSES.has(r.class)) return null;
  const cls = r.class as RosterInventoryClass;
  if (!nullableText(r.conversationKey) || !Array.isArray(r.projects)) return null;
  const projects: InventoryRow['projects'] = [];
  for (const p of r.projects) {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.status !== 'string' || typeof p.version !== 'number'
      || !nullableText(p.telegramTopicId) || !nullableText(p.title)) return null;
    projects.push({ id: p.id, status: p.status, version: p.version, telegramTopicId: p.telegramTopicId, title: p.title });
  }
  let binding: InventoryRow['binding'] = null;
  if (r.binding !== null) {
    const b = r.binding;
    if (!isObj(b) || typeof b.goal !== 'string' || typeof b.goalTruncated !== 'boolean' || !nullableText(b.initiativeId)) return null;
    const hlc = b.bindingHlc;
    let bindingHlc: unknown = null;
    if (hlc !== null) {
      if (!isObj(hlc) || typeof hlc.physical !== 'number' || typeof hlc.logical !== 'number' || typeof hlc.node !== 'string') return null;
      bindingHlc = { physical: hlc.physical, logical: hlc.logical, node: hlc.node };
    }
    binding = { initiativeId: b.initiativeId, bindingHlc, goal: b.goal, goalTruncated: b.goalTruncated };
  }
  const row: InventoryRow = { class: cls, conversationKey: r.conversationKey, projects, binding };
  if (KEYED.has(cls) && typeof row.conversationKey !== 'string') return null;
  if ((cls === 'both' || cls === 'registry-only' || cls === 'registry-no-conversation') && projects.length === 0) return null;
  if ((cls === 'both' || cls === 'roster-only' || cls === 'not-comparable') && !binding) return null;
  if ((cls === 'registry-only' || cls === 'registry-no-conversation') && binding) return null;
  if (cls === 'conflict') {
    if (!Array.isArray(r.subReasons) || r.subReasons.length === 0 || !r.subReasons.every((x) => typeof x === 'string' && SUB_REASONS.has(x))) return null;
    row.subReasons = r.subReasons as ConflictSubReason[];
    // Each reason needs the records that make it true.
    if (row.subReasons.includes('two-projects') && projects.length < 2) return null;
    if (row.subReasons.some((x) => x !== 'two-projects') && !binding) return null;
    // A mismatch is told apart from an unresolved id only by the named project being in the row.
    if (row.subReasons.includes('initiativeId-mismatch') && !projects.some((p) => p.id === binding?.initiativeId)) return null;
  } else if (r.subReasons !== undefined) return null;
  if (cls === 'malformed-record' && projects.length === 0) return null;
  if (cls === 'malformed-key' && projects.length === 0 && !binding) return null;
  // A key-less malformed-record row whose project stores a topic came from a malformed key, so it needs one.
  const keyed = cls === 'malformed-key' || r.storedKey !== undefined || r.storedKeySha256 !== undefined
    || (cls === 'malformed-record' && row.conversationKey === null && projects.some((p) => p.telegramTopicId !== null));
  if (cls === 'malformed-key' || (cls === 'malformed-record' && keyed)) {
    if (typeof r.storedKey !== 'string' || typeof r.storedKeySha256 !== 'string' || !HEX64.test(r.storedKeySha256)) return null;
    row.storedKey = r.storedKey; row.storedKeySha256 = r.storedKeySha256;
  }
  if (cls === 'not-comparable') {
    const n = r.initiativeIdNote;
    if (n === 'unresolved' || n === 'unknown-source' || n === 'none') row.initiativeIdNote = n;
    else { const v = idStatus(n); if (!v) return null; row.initiativeIdNote = v; }
  }
  if (r.closedRegistryMatch !== undefined) { const v = idStatus(r.closedRegistryMatch); if (!v) return null; row.closedRegistryMatch = v; }
  return row;
}

export interface NormalizedInventory extends InventoryResult {
  generatedAt: string;
  coverage: {
    holder: { code: string; machineId: string | null; epoch: number | null };
    registryMachine: string | null;
    registry: { state: SourceState; store: string | null; reason: string | null };
    roster: { state: SourceState; reason: string | null };
  };
}

/**
 * Rebuild a whole inventory answer from its allowed fields, or null when anything required is missing.
 * Counts and completeness are recomputed from the rows and the source states and must equal the claims.
 */
export function normalizeInventory(body: unknown): NormalizedInventory | null {
  if (!isObj(body) || body.authority !== 'none' || typeof body.complete !== 'boolean' || typeof body.generatedAt !== 'string') return null;
  if (!Array.isArray(body.rows) || !isObj(body.counts) || !isObj(body.coverage)) return null;
  const rows: InventoryRow[] = [];
  for (const r of body.rows) { const n = normalizeRow(r); if (!n) return null; rows.push(n); }
  const counts = emptyCounts();
  for (const r of rows) counts[r.class]++;
  for (const k of CLASSES) if (body.counts[k] !== counts[k as RosterInventoryClass]) return null;
  const c = body.coverage; const h = c.holder; const reg = c.registry; const ros = c.roster;
  if (!isObj(h) || typeof h.code !== 'string' || !nullableText(h.machineId) || !(h.epoch === null || typeof h.epoch === 'number')) return null;
  if (!('registryMachine' in c) || !nullableText(c.registryMachine)) return null;
  if (!isObj(reg) || typeof reg.state !== 'string' || !SOURCE_STATES.has(reg.state) || !nullableText(reg.reason ?? null) || !nullableText(reg.store ?? null)) return null;
  if (!isObj(ros) || typeof ros.state !== 'string' || !SOURCE_STATES.has(ros.state) || !nullableText(ros.reason ?? null)) return null;
  const complete = reg.state === 'current' && ros.state === 'current' && counts['unknown-source'] === 0;
  if (body.complete !== complete) return null;
  return {
    authority: 'none', complete, counts, rows, generatedAt: body.generatedAt,
    coverage: {
      holder: { code: h.code, machineId: h.machineId, epoch: h.epoch as number | null },
      registryMachine: c.registryMachine,
      registry: { state: reg.state as SourceState, store: (reg.store ?? null) as string | null, reason: (reg.reason ?? null) as string | null },
      roster: { state: ros.state as SourceState, reason: (ros.reason ?? null) as string | null },
    },
  };
}

/** Kept for callers that only need a yes or no. */
export function isWellFormedInventory(body: unknown): boolean { return normalizeInventory(body) !== null; }

/**
 * Whether a forwarded answer may be relayed, checked before any cache keeps it. A full answer from the
 * holder itself, naming its own registry, at the expected epoch is 'ok'. One from a machine that lost
 * the lease is 'handoff' only when it carries roster facts alone: no registry read, no project, and no
 * registry-derived note on any row. Anything else is unavailable or stale.
 */
export function checkForwardedInventory(status: number, body: unknown, expectedEpoch: number | null, stale: boolean): 'ok' | 'handoff' | 'holder-unavailable' | 'holder-stale' {
  if (status !== 200) return 'holder-unavailable';
  if (stale) return 'holder-stale';
  const n = normalizeInventory(body);
  if (!n) return 'holder-unavailable';
  const h = n.coverage.holder;
  if (h.code !== 'self' && h.code !== 'holder-not-self') return 'holder-unavailable';
  if (expectedEpoch !== null && (h.epoch === null || h.epoch < expectedEpoch)) return 'holder-stale';
  if (h.code === 'self') {
    return typeof n.coverage.registryMachine === 'string' && n.coverage.registryMachine === h.machineId ? 'ok' : 'holder-unavailable';
  }
  const rosterOnly = n.coverage.registryMachine === null && n.coverage.registry.state === 'failed' && n.coverage.registry.store === null
    && n.rows.every((r) => r.projects.length === 0 && r.closedRegistryMatch === undefined
      // Every handoff row comes from a roster binding, and a malformed key is the roster's own full key.
      && r.binding !== null
      && (r.class === 'unknown-source' || (r.class === 'malformed-key' && typeof r.storedKey === 'string' && r.storedKey.startsWith('telegram:'))
        || (r.class === 'not-comparable' && (r.initiativeIdNote === 'unknown-source' || r.initiativeIdNote === 'none'))));
  return rosterOnly ? 'handoff' : 'holder-unavailable';
}
