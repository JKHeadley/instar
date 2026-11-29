/**
 * graph-owner-groups-recreate §2.5 step 6.1: the supervisor stay-down marker.
 *
 * During set-aside, a stopped server must stay down even though its lifeline keeps running (and keeps holding
 * messages): the lifeline's supervisor would otherwise restart it within minutes and reopen the lease race.
 * The supervisor honours a marker only if it is well formed, names the run that prep.json shows in set-aside,
 * and expires no more than 15 minutes out. Any other marker is ignored and logged. On expiry the lifeline does not
 * decide by itself (Chief of Staff ruling 1c28b2cd): it follows the creator's forward/undo decision, holds the
 * server down until one arrives, and undoes by default 10 minutes after expiry. An undo fences any paused worker
 * and restores every journaled step before the server starts.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GraphOwnerRecreatePrepJournalStore, atomicWrite } from './GraphOwnerRecreatePrepJournal.js';
import { createPrepPorts } from './GraphOwnerRecreatePrepPorts.js';
import { SecretStore } from './SecretStore.js';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { GENESIS_HOLD_FILE, UNDONE_FILE } from './GraphGenesisHold.js';

export const STAY_DOWN_FILE = path.join('state', 'server-stay-down.json');
export const STAY_DOWN_MAX_MS = 15 * 60_000;
/** The capability the running lifeline reports live, so readiness never trusts the installed package version. */
export const STAY_DOWN_CAPABILITY = 'graph-owner-recreate-stay-down-v1';

export type StayDownState = { state: 'none' } | { state: 'active'; runId: string; expiresAt: number } | { state: 'expired'; runId: string; expiresAt: number } | { state: 'ignored'; reason: string };

export function readStayDown(stateDir: string, now: number = Date.now()): StayDownState {
  const file = path.join(stateDir, STAY_DOWN_FILE);
  let raw: unknown;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { return (e as NodeJS.ErrnoException).code === 'ENOENT' ? { state: 'none' } : { state: 'ignored', reason: 'marker-unreadable' }; }
  const m = raw as { v?: unknown; runId?: unknown; expiresAt?: unknown; setAt?: unknown };
  if (m.v !== 1 || typeof m.runId !== 'string' || typeof m.expiresAt !== 'number' || typeof m.setAt !== 'number') return { state: 'ignored', reason: 'marker-malformed' };
  if (m.expiresAt - m.setAt > STAY_DOWN_MAX_MS || m.expiresAt - now > STAY_DOWN_MAX_MS) return { state: 'ignored', reason: 'marker-expiry-too-far' };
  let journal: ReturnType<GraphOwnerRecreatePrepJournalStore['read']> = null;
  try { journal = new GraphOwnerRecreatePrepJournalStore(stateDir).read(); } catch { return { state: 'ignored', reason: 'journal-unreadable' }; }
  // Honoured through set-aside AND after config: the member must stay down until the creator decides.
  if (!journal || journal.runId !== m.runId || (journal.phase !== 'set-aside' && journal.phase !== 'configured')) return { state: 'ignored', reason: 'no-matching-set-aside-run' };
  return m.expiresAt > now ? { state: 'active', runId: m.runId, expiresAt: m.expiresAt } : { state: 'expired', runId: m.runId, expiresAt: m.expiresAt };
}

export function writeStayDown(stateDir: string, runId: string, now: number = Date.now()): void {
  const file = path.join(stateDir, STAY_DOWN_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ v: 1, runId, setAt: now, expiresAt: now + STAY_DOWN_MAX_MS }), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function clearStayDown(stateDir: string): void {
  const file = path.join(stateDir, STAY_DOWN_FILE);
  if (fs.existsSync(file)) SafeFsExecutor.safeUnlinkSync(file, { operation: 'graph-owner-recreate:clear-stay-down' });
}

export const ATTENTION_FILE = path.join('state', 'graph-owner-recreate', 'attention.json');
/** The creator's forward/undo decision for this machine, delivered by `instar graph-recreate decide`. */
export const DECISION_FILE = path.join('state', 'graph-owner-recreate', 'decision.json');
/**
 * Chief of Staff ruling 1c28b2cd (2026-11-29): after a member's stay-down expires, the member stays down and the
 * creator alone decides forward or undo, within 10 minutes; with no decision by then, the member undoes by default,
 * so no machine stays down indefinitely.
 */
export const CREATOR_DECISION_WINDOW_MS = 10 * 60_000;

export type CreatorDecision = 'forward' | 'undo';
export function readCreatorDecision(stateDir: string, runId: string): CreatorDecision | null {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(stateDir, DECISION_FILE), 'utf8')) as { runId?: unknown; decision?: unknown };
    return d.runId === runId && (d.decision === 'forward' || d.decision === 'undo') ? d.decision : null;
  } catch { return null; } // @silent-fallback-ok: no readable decision means none yet; the bounded wait then defaults to undo
}
export function writeCreatorDecision(stateDir: string, runId: string, decision: CreatorDecision): void {
  atomicWrite(path.join(stateDir, DECISION_FILE), { v: 1, runId, decision, at: new Date().toISOString() });
}

/**
 * What the supervisor does with an EXPIRED marker (ruling 1c28b2cd): the creator's decision when one is recorded;
 * otherwise hold the server down, with an agent-facing note (never the owner's Needs-you list), until the
 * decision window ends, then undo by default.
 */
export function expiredStayDownAction(stateDir: string, sd: { runId: string; expiresAt: number }, now: number = Date.now()): 'forward' | 'undo' | 'hold' | 'undo-default' {
  const decision = readCreatorDecision(stateDir, sd.runId);
  if (decision) return decision;
  if (now < sd.expiresAt + CREATOR_DECISION_WINDOW_MS) {
    writeAttention(stateDir, { reason: 'stay-down-expired-awaiting-creator-decision', runId: sd.runId, defaultUndoAt: new Date(sd.expiresAt + CREATOR_DECISION_WINDOW_MS).toISOString() });
    return 'hold';
  }
  return 'undo-default';
}

/** This machine's preparation state, answered to the creator over the signed machine route before genesis. */
export function prepStatusOf(stateDir: string): { runId: string | null; phase: string | null; decision: CreatorDecision | null; undone: boolean } {
  let journal: ReturnType<GraphOwnerRecreatePrepJournalStore['read']> = null;
  try { journal = new GraphOwnerRecreatePrepJournalStore(stateDir).read(); } catch { journal = null; } // @silent-fallback-ok: an unreadable journal answers as no run, which the creator refuses
  const runId = journal?.runId ?? null;
  // undone: this run (or, when unreadable or unnamed, any run) was undone here. Fails closed.
  let undone = false;
  const undoneFile = path.join(stateDir, UNDONE_FILE);
  if (fs.existsSync(undoneFile)) { try { const u = JSON.parse(fs.readFileSync(undoneFile, 'utf8')) as { runId?: unknown }; undone = typeof u.runId !== 'string' || u.runId === runId; } catch { undone = true; } } // @silent-fallback-ok: an unreadable undo record answers undone (fail closed)
  return { runId, phase: journal?.phase ?? null, decision: runId ? readCreatorDecision(stateDir, runId) : null, undone };
}

/**
 * The creator's precondition before genesis (review round 3): every other member answers, for THIS run, that its
 * new config is written, the creator's decision for it is forward, and nothing was undone. A member still held
 * down cannot answer, so genesis waits rather than race a member's default undo.
 */
export function memberReadyForGenesis(status: unknown, runId: string): boolean {
  const s = status as { runId?: unknown; phase?: unknown; decision?: unknown; undone?: unknown } | null;
  return !!s && s.runId === runId && s.phase === 'configured' && s.decision === 'forward' && s.undone === false;
}

/** The attention note is for agents (read by `instar graph-recreate status`), never the owner's Needs-you list. */
function writeAttention(stateDir: string, detail: Record<string, unknown>): void {
  try { atomicWrite(path.join(stateDir, ATTENTION_FILE), { at: new Date().toISOString(), audience: 'agents', serverHeldDown: true, ...detail }); }
  catch { /* @silent-fallback-ok: the supervisor still holds the server down and logs the reason */ }
}

/**
 * On expiry (an overrun: spec §2.5, "an overrun undoes the steps"): take the recovery lease, which fences any paused
 * preparation worker, undo every journaled step from its verified backups, lift this machine's genesis hold, and
 * persist the outcome (phase 'undone') BEFORE the server may start. If the undo cannot finish, nothing is started:
 * the reason is written to the attention file (read by `instar graph-recreate status`) and the call throws.
 */
export function reconcileAfterStayDown(stateDir: string, keys: { encryptionPublicKeyBase64: string; encryptionPrivateKey: crypto.KeyLike }, cause: 'creator-undo' | 'creator-decision-timeout' | 'stay-down-overrun' = 'stay-down-overrun'): 'undone' {
  const ports = createPrepPorts({
    secrets: new SecretStore({ stateDir }),
    ownEncryptionPublicKeyBase64: keys.encryptionPublicKeyBase64, ownEncryptionPrivateKey: keys.encryptionPrivateKey,
    readConfigFile: (f) => JSON.parse(fs.readFileSync(f, 'utf8')),
  });
  const journal = new GraphOwnerRecreatePrepJournalStore(stateDir);
  try {
    const token = journal.takeLease('recovery');
    journal.undoAll(token, ports);
  } catch (err) {
    writeAttention(stateDir, { reason: err instanceof Error ? err.message : String(err) });
    throw err;
  }
  // Record the undo before anything may start, so this machine never admits the run's genesis afterwards.
  const runId = journal.read()?.runId ?? null;
  atomicWrite(path.join(stateDir, UNDONE_FILE), { v: 1, runId, at: new Date().toISOString(), cause });
  const hold = path.join(stateDir, GENESIS_HOLD_FILE);
  if (fs.existsSync(hold)) SafeFsExecutor.safeUnlinkSync(hold, { operation: 'graph-owner-recreate:overrun-undo-hold' });
  clearStayDown(stateDir);
  return 'undone';
}
