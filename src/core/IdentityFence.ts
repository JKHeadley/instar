/**
 * Numbers the updates to a machine's stored identity, so that they complete in order.
 * Governed by: Verify the State, Not Its Symbol.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export class IdentityFenceRefusal extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'IdentityFenceRefusal';
    this.code = code;
  }
}

export interface IdentityFenceTicket {
  version: 1;
  generation: number;
  id: string;
  kind: string;
  machineId: string;
}

export interface IdentityFenceState {
  /** 0 when no change has ever been fenced on this install. */
  generation: number;
  settled: boolean;
  open: IdentityFenceTicket | null;
}

const FILE_RE = /^([1-9][0-9]{0,14})\.(open|done)\.json$/;
export function identityFenceDir(stateDir: string): string {
  return path.join(stateDir, 'state', 'identity-fence');
}

function readJson(file: string): { state: 'absent' } | { state: 'ok'; value: unknown } | { state: 'unreadable' } {
  let raw: string;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (err) {
    // @silent-fallback-ok — Distinguish missing records from unreadable ones.
    return (err as NodeJS.ErrnoException).code === 'ENOENT' ? { state: 'absent' } : { state: 'unreadable' };
  }
  try { return { state: 'ok', value: JSON.parse(raw) }; } catch {
    // @silent-fallback-ok — The caller reports an unreadable record.
    return { state: 'unreadable' };
  }
}

function syncDirectory(directory: string): void {
  const fd = fs.openSync(directory, fs.constants.O_RDONLY);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

/** Create a file that must not exist yet, and make it and its directory entry durable. */
function createDurably(file: string, content: string): void {
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o600);
  try { fs.writeSync(fd, content); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  syncDirectory(path.dirname(file));
}

function validTicket(value: unknown, generation: number): value is IdentityFenceTicket {
  const t = value as Partial<IdentityFenceTicket> | null;
  return !!t && t.version === 1 && t.generation === generation && typeof t.id === 'string' && t.id.length > 0
    && typeof t.kind === 'string' && typeof t.machineId === 'string';
}

export function readIdentityFence(stateDir: string): IdentityFenceState {
  const dir = identityFenceDir(stateDir);
  let names: string[];
  try { names = fs.readdirSync(dir); } catch (err) {
    // @silent-fallback-ok — Existing stores start at generation zero.
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { generation: 0, settled: true, open: null };
    throw new IdentityFenceRefusal('identity-fence-unreadable', 'Identity fence folder is unreadable');
  }
  let top = 0;
  let topDone = 0;
  for (const name of names) {
    const m = FILE_RE.exec(name);
    if (!m) continue;
    const n = Number(m[1]);
    if (m[2] === 'open') top = Math.max(top, n); else topDone = Math.max(topDone, n);
  }
  if (topDone > top) throw new IdentityFenceRefusal('identity-fence-unreadable', 'Identity fence has a settlement without its opening record');
  if (top === 0) return { generation: 0, settled: true, open: null };
  const openFile = readJson(path.join(dir, `${top}.open.json`));
  const open: unknown = openFile.state === 'ok' ? openFile.value : null;
  if (!validTicket(open, top)) throw new IdentityFenceRefusal('identity-fence-unreadable', 'Identity fence opening record is unreadable');
  const doneFile = readJson(path.join(dir, `${top}.done.json`));
  if (doneFile.state === 'absent') return { generation: top, settled: false, open };
  if (doneFile.state !== 'ok' || !validTicket(doneFile.value, top) || doneFile.value.id !== open.id
    || doneFile.value.kind !== open.kind || doneFile.value.machineId !== open.machineId) {
    throw new IdentityFenceRefusal('identity-fence-unreadable', 'Identity completion record is unreadable');
  }
  return { generation: top, settled: true, open };
}

/** Store writers replace files by rename. Check all history inputs, including legacy identities.
 * A pending journal always goes through recovery. Never enumerate generations on a cache hit. */
export function identityFenceGeneration(stateDir: string, machineId: string): string | null {
  const dir = path.join(stateDir, 'state');
  try {
    if (fs.statSync(path.join(dir, 'identity-transaction.json'), { throwIfNoEntry: false })) return null;
    if (fs.statSync(path.join(dir, 'identity-writer.lock'), { throwIfNoEntry: false })) return null;
    const ownerPath = path.join(dir, 'identity-owner');
    const receipt = fs.statSync(ownerPath, { throwIfNoEntry: false });
    if (receipt && (!receipt.isFile() || receipt.size > 128)) return null;
    const owner = receipt ? fs.readFileSync(ownerPath, 'utf8') : 'legacy';
    const files = [
      path.join(dir, 'identity-epochs.json'),
      path.join(stateDir, 'machines', machineId, 'identity.json'),
      path.join(stateDir, 'machine', 'identity.json'),
    ];
    return owner + '|' + files.map(file => {
      const st = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
      return st ? [st.dev, st.ino, st.size, st.ctimeNs, st.mtimeNs].join(':') : '-';
    }).join('|');
  } catch {
    // @silent-fallback-ok — Read the history directly when metadata is unavailable.
    return null;
  }
}

/**
 * Take generation `expectedGeneration + 1`. The exclusive create is the compare-and-set: a writer
 * that planned its change against an older generation, or a second writer racing for the same one,
 * is refused before it writes anything. The record is durable before this returns.
 */
export function commitIdentityFence(
  stateDir: string, expectedGeneration: number,
  change: { kind: string; machineId: string; id?: string },
): IdentityFenceTicket {
  const current = readIdentityFence(stateDir);
  if (!current.settled) throw new IdentityFenceRefusal('identity-fence-pending', 'Identity generation is unfinished. Inspect the pending journal before resuming.');
  if (current.generation !== expectedGeneration) throw new IdentityFenceRefusal('identity-fence-conflict', 'Machine identity changed since this change was planned');
  const dir = identityFenceDir(stateDir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const ticket: IdentityFenceTicket = Object.freeze({
    version: 1 as const, generation: expectedGeneration + 1, id: change.id ?? crypto.randomUUID(), kind: change.kind, machineId: change.machineId,
  });
  try { createDurably(path.join(dir, `${ticket.generation}.open.json`), JSON.stringify(ticket)); } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') throw new IdentityFenceRefusal('identity-fence-conflict', 'Another machine identity change took this generation');
    throw err;
  }
  syncDirectory(path.dirname(dir));
  return ticket;
}

/** Throws unless `ticket` is still the newest, unsettled generation. Call immediately before each local write. */
export function assertIdentityFenceCurrent(stateDir: string, ticket: IdentityFenceTicket): void {
  const state = readIdentityFence(stateDir);
  if (state.generation !== ticket.generation || state.settled || state.open?.id !== ticket.id) {
    throw new IdentityFenceRefusal('identity-fence-stale', 'A newer machine identity change superseded this one');
  }
}

export function settleIdentityFence(stateDir: string, ticket: IdentityFenceTicket): void {
  assertIdentityFenceCurrent(stateDir, ticket);
  createDurably(path.join(identityFenceDir(stateDir), `${ticket.generation}.done.json`), JSON.stringify(ticket));
}
