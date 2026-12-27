/**
 * The owner's yes to restarts a machine starts by itself (docs/specs/machine-self-maintenance.md, Part C).
 *
 * The record on disk only POINTS to evidence; whoever can write the file cannot give the right
 * with it. Every use checks the evidence again: the machine, the agent and the owner now on
 * file, then either the owner's tap on this machine's card or his own logged messages. What a
 * message means is read by a model together with everything the owner wrote since, so a later
 * "leave it running tonight" counts as much as the first yes. The model can only refuse.
 *
 * Taking it back is one file, written under the host lock before anything is cleaned up. All
 * evidence older than that moment is dead for good, whatever record cites it again.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteFileSync } from '../../core/hostSemaphoreCore.js';

export const RESTART_PERMISSION = 'restart-by-itself';
const MAX_REFS = 8;

export interface GrantBasis { kind: 'tap' | 'owner-messages'; refs: string[] }
export interface RestartGrant {
  grantId: string;
  permission: typeof RESTART_PERMISSION;
  machineId: string;
  agent: string;
  ownerId: string;
  basis: GrantBasis;
  recordedAt: number;
}
export interface RestartWithdrawal { at: number; by: string; machineId: string }

/** One message of the owner, with what the agent had last said in that conversation. */
export interface OwnerWord { id: string; at: string; conversation: string; before: string | null; text: string }

/** `bearing`: a digest of the messages it was decided on. `too-long`: more to read than one look takes. */
export type GrantReading = { answer: 'yes' | 'not-now' | 'withdrawn' | 'unclear'; reason: string; bearing?: string } | null;
export type GrantReader = (input: { grantId: string; machine: string; agent: string; cited: OwnerWord[]; later: OwnerWord[]; tapText: string | null }) => Promise<GrantReading | 'too-long'>;

/** Why the owner's words gave no yes. Only the first three may ask him with a card. */
export type WordsWhy = 'unread' | 'too-long' | 'unclear' | 'not-now' | 'withdrawn';

export interface GrantWho { machineId: string | null; agent: string; ownerId: string | null }

export interface GrantEvidenceDeps {
  hostDir: string;
  who: () => GrantWho;
  machineName: () => string;
  /** The owner's logged message behind a marker, with its real time; or why it does not count. */
  source: (marker: string) => Promise<{ ok: true; id: string; at: string } | { ok: false; reason: string }>;
  /** The owner's tap on this agent's own card for this machine: when, and what the card said. Null when this host has no such tap. */
  tap: (nonce: string, machineId: string) => { at: number; text: string } | null;
  /**
   * Everything the owner wrote from a moment on, in every conversation, and which machines were
   * read in full. `missing` names the machines that may hold a word written since `confirmed`,
   * the newest message or tap the yes rests on, that nobody read.
   */
  wordsSince: (at: string, confirmed: string, grant: RestartGrant) => Promise<{ words: OwnerWord[]; answered: string[] } | { missing: string[] } | null>;
  read: GrantReader | null;
  now?: () => number;
}

export type GrantCheck =
  | { ok: true; grant: RestartGrant; /** For the check in the lock. */ stamp: string; confirmed: string; /** Grant, sources and later words together. */ seen: string; from: string; /** Whose words are now read, and up to when. */ answered: string[]; readAt: number; taps: string }
  | { ok: false; reason: string; /** Set when his words, not the record, stand against it. */ why?: WordsWhy; seen?: string; reading?: NonNullable<GrantReading> };

const recordPath = (dir: string) => path.join(dir, 'restart-grant.json');
const withdrawnPath = (dir: string) => path.join(dir, 'restart-withdrawn.json');
const digest = (v: unknown) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

/** Absent is null; there but not readable is `unread`, which refuses everywhere. */
function readFile<T>(file: string): T | null | 'unread' {
  let raw: string;
  try { raw = fs.readFileSync(file, 'utf-8'); } catch (err) { return (err as NodeJS.ErrnoException)?.code === 'ENOENT' ? null : 'unread'; } // @silent-fallback-ok — absent is absent; anything else refuses
  try { return JSON.parse(raw) as T; } catch { return 'unread'; } // @silent-fallback-ok — a damaged record gives no right
}

export function readWithdrawal(hostDir: string): RestartWithdrawal | null | 'unread' {
  const w = readFile<RestartWithdrawal>(withdrawnPath(hostDir));
  return w === null || w === 'unread' ? w : Number.isFinite(w.at) ? w : 'unread';
}

/**
 * What can be read without waiting, for the check inside the host lock: the record names this
 * machine, this agent and today's owner, and nothing was taken back since `seen` was made.
 */
export function readGrant(hostDir: string, who: GrantWho): { ok: true; grant: RestartGrant; withdrawnAt: number; stamp: string } | { ok: false; reason: string } {
  const g = readFile<RestartGrant>(recordPath(hostDir));
  if (g === null) return { ok: false, reason: 'the owner has not said yes to this for this machine' };
  if (g === 'unread') return { ok: false, reason: 'the owner\'s yes could not be read' };
  const refs = g.basis?.refs;
  if (g.permission !== RESTART_PERMISSION || typeof g.grantId !== 'string' || (g.basis?.kind !== 'tap' && g.basis?.kind !== 'owner-messages')
    || !Array.isArray(refs) || refs.length === 0 || refs.length > MAX_REFS || refs.some((r) => typeof r !== 'string')) return { ok: false, reason: 'the record of the owner\'s yes names no evidence' };
  if (!who.machineId || g.machineId !== who.machineId) return { ok: false, reason: 'the owner\'s yes is for another machine' };
  if (g.agent !== who.agent) return { ok: false, reason: 'the owner\'s yes is for another agent' };
  if (!who.ownerId || g.ownerId !== who.ownerId) return { ok: false, reason: 'the yes is not from the owner on file' };
  const w = readWithdrawal(hostDir);
  if (w === 'unread') return { ok: false, reason: 'whether the owner took it back could not be read' };
  // Whatever it rests on, a record from before the withdrawal is over.
  if (w && !(g.recordedAt > w.at)) return { ok: false, reason: 'the owner took this back; it needs a new yes' };
  return { ok: true, grant: g, withdrawnAt: w?.at ?? 0, stamp: digest([g, w]) };
}

/** The whole check, with everything that takes time. The same one for giving the yes and for every use of it. */
export async function checkGrant(deps: GrantEvidenceDeps, grant?: RestartGrant, held?: (seen: string) => GrantReading): Promise<GrantCheck> {
  const who = deps.who();
  const local = grant ? localCheckOf(grant, deps.hostDir, who) : readGrant(deps.hostDir, who);
  if (!local.ok) return local;
  const g = local.grant;
  const times: number[] = [];
  const ids: string[] = [];
  const taps: unknown[] = [];
  let tapText: string | null = null;
  if (g.basis.kind === 'tap') {
    for (const nonce of g.basis.refs) {
      const t = deps.tap(nonce, g.machineId);
      if (!t || !Number.isFinite(t.at)) return { ok: false, reason: 'the owner\'s tap is not on record here' };
      times.push(t.at); tapText = t.text; taps.push(t);
    }
  } else {
    for (const marker of g.basis.refs) {
      const s = await deps.source(marker).catch(() => ({ ok: false as const, reason: 'unreadable' }));
      if (!s.ok) return { ok: false, reason: `a message of the owner could not be confirmed (${s.reason})` };
      const at = Date.parse(s.at);
      if (!Number.isFinite(at)) return { ok: false, reason: 'a message of the owner has no certain time' };
      times.push(at); ids.push(s.id);
    }
  }
  const from = Math.min(...times);
  if (from <= local.withdrawnAt) return { ok: false, reason: 'the owner took this back; it needs a new yes' };
  if (from > (deps.now ?? Date.now)()) return { ok: false, reason: 'the time of the owner\'s yes lies ahead' };
  // What he wrote is read from the first of them, so a limit in between still counts; a later no can only have come after the last.
  const confirmed = new Date(Math.max(...times)).toISOString();
  const readAt = (deps.now ?? Date.now)();
  const got = await deps.wordsSince(new Date(from).toISOString(), confirmed, g).catch(() => null);
  if (got === null) return { ok: false, why: 'unread', reason: 'what the owner wrote since could not all be read' };
  if ('missing' in got) return { ok: false, why: 'unread', reason: `what the owner wrote since could not all be read: ${got.missing.join(', ')}: no answer, or its message log starts too late` };
  const words = got.words;
  if (words.some((x) => !Number.isFinite(Date.parse(x.at)))) return { ok: false, reason: 'a later message of the owner has no certain time' };
  const cited = words.filter((x) => ids.includes(x.id));
  if (cited.length !== ids.length) return { ok: false, reason: 'a cited message is not in the owner\'s conversations' };
  if (!deps.read) return { ok: false, reason: 'nothing here can read what the owner\'s words allow' };
  const later = words.filter((x) => !ids.includes(x.id));
  const seen = seenOf(local.stamp, words);
  const r = held?.(seen) ?? await deps.read({ grantId: g.grantId, machine: deps.machineName(), agent: g.agent, cited, later, tapText }).catch(() => null);
  if (r === 'too-long') return { ok: false, why: 'too-long', reason: 'his words are too long to read in one look' };
  if (!r) return { ok: false, why: 'unread', reason: 'what the owner\'s words allow could not be read' };
  if (r.answer !== 'yes') return { ok: false, why: r.answer, seen, reading: r, reason: r.answer === 'not-now' ? 'the owner asked to leave it alone for now' : r.answer === 'withdrawn' ? 'the owner took this back' : 'the owner\'s words do not clearly allow it' };
  return { ok: true, grant: g, stamp: local.stamp, confirmed, seen, from: new Date(from).toISOString(), answered: got.answered, readAt, taps: JSON.stringify(taps) };
}

const seenOf = (stamp: string, words: OwnerWord[]): string => digest([stamp, words.map((x) => [x.id, x.at, x.text]).sort((a, b) => (a.join() < b.join() ? -1 : 1))]);

const tapsOf = (deps: GrantEvidenceDeps, g: RestartGrant): string => JSON.stringify(g.basis.kind === 'tap' ? g.basis.refs.map((nonce) => deps.tap(nonce, g.machineId)) : []);

/** The tap a yes rests on is still the one that was checked: its card can be removed or answered anew. Without waiting. */
export function tapsStand(deps: GrantEvidenceDeps, check: Extract<GrantCheck, { ok: true }>): boolean { return tapsOf(deps, check.grant) === check.taps; }

/** The history a reading was made of, for reuse at dispatch: same grant, same sources, same later words. */
export async function grantUnchanged(deps: GrantEvidenceDeps, before: Extract<GrantCheck, { ok: true }>): Promise<boolean> {
  const local = readGrant(deps.hostDir, deps.who());
  if (!local.ok || !tapsStand(deps, before)) return false;
  const got = await deps.wordsSince(before.from, before.confirmed, local.grant).catch(() => null);
  return got !== null && !('missing' in got) && seenOf(local.stamp, got.words) === before.seen;
}

function localCheckOf(g: RestartGrant, hostDir: string, who: GrantWho): ReturnType<typeof readGrant> {
  if (!who.machineId || g.machineId !== who.machineId || g.agent !== who.agent || !who.ownerId || g.ownerId !== who.ownerId) return { ok: false, reason: 'the yes does not fit this machine, agent and owner' };
  const w = readWithdrawal(hostDir);
  if (w === 'unread') return { ok: false, reason: 'whether the owner took it back could not be read' };
  return { ok: true, grant: g, withdrawnAt: w?.at ?? 0, stamp: digest([g, w]) };
}

export function writeGrant(hostDir: string, grant: RestartGrant): void {
  fs.mkdirSync(hostDir, { recursive: true });
  atomicWriteFileSync(recordPath(hostDir), JSON.stringify(grant, null, 2), { mode: 0o644, operation: 'RestartGrant.write' });
}

/** Never earlier than a withdrawal already on file: an older one must not wake old evidence. */
export function writeWithdrawal(hostDir: string, w: RestartWithdrawal): RestartWithdrawal {
  fs.mkdirSync(hostDir, { recursive: true });
  const old = readWithdrawal(hostDir);
  const next = old && old !== 'unread' && old.at > w.at ? old : w;
  atomicWriteFileSync(withdrawnPath(hostDir), JSON.stringify(next, null, 2), { mode: 0o644, operation: 'RestartGrant.withdraw' });
  return next;
}

/** What `checkGrant` stamped a grant with that is not written yet, read again. Null when it no longer fits. */
export function stampOfNewGrant(hostDir: string, grant: RestartGrant, who: GrantWho): string | null {
  const r = localCheckOf(grant, hostDir, who);
  return r.ok ? r.stamp : null;
}
