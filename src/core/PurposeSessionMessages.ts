/**
 * Project Momentum S11: a project session's session-to-session messages and Chief of Staff check-ins, read from this
 * machine's durable message store (docs/specs/project-momentum-s11-purpose-review.md §5 In-progress items; Amendment
 * after PR review, ask 1).
 *
 * This is the built-in form of the prototype's `checkins()` read (`purpose-check-digest.py`), without its two blind
 * spots: it reads the store itself rather than the newest 200 inbox messages, and it reads every message a project's
 * session sent (to the Chief of Staff and to any other session), not only those addressed to Project Alignment.
 *
 * Model-free and read-only: it lists `<messages>/store/*.json` and parses each envelope; it never writes, moves or
 * re-indexes anything. What each case reads as:
 *   - no store directory on this machine, or a listing that fails: a failed read (null);
 *   - an envelope file that cannot be read or parsed: reported by name through the degradation reporter and skipped;
 *     the rest of the store still reads (one bad file never blanks every project);
 *   - a project with no running session and no named session on its topic posts: a known-empty read (it has no
 *     session that could have sent anything), not unknown;
 *   - a conversation another machine owns: unknown for that project only (its session's store is on that machine);
 *   - an app conversation: unknown (no session binding is recorded for one).
 */
import { safeFailureClass } from './safeErrorDetail.js';
import type { SessionMessage, SourceRead } from './PurposeEvidence.js';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';

export interface StoreFs {
  list: (dir: string) => Promise<string[]>;
  read: (file: string) => Promise<string>;
}

export interface StoredMessage { id: string; fromAgent: string; fromSession: string; toAgent: string; toSession: string; subject: string; body: string; at: number }

/** One store snapshot for a window: every readable envelope created inside it (and the files skipped), or a failed read. */
export type StoreSnapshot = { ok: true; messages: StoredMessage[]; skipped: string[] } | { ok: false; failed: true; reason: string };

const BATCH = 16;

/** Read every envelope in the store once; keep the ones created inside the window. */
export async function readStoreWindow(storeDir: string, window: { start: number; end: number }, fs: StoreFs): Promise<StoreSnapshot> {
  let names: string[];
  try { names = (await fs.list(storeDir)).filter((f) => f.endsWith('.json')); } catch (e) {
    return { ok: false, failed: true, reason: `message store not readable: ${safeFailureClass(e)}` };
  }
  const out: StoredMessage[] = [];
  const skipped: string[] = [];
  for (let i = 0; i < names.length; i += BATCH) {
    const batch = names.slice(i, i + BATCH);
    const rows = await Promise.all(batch.map(async (n) => {
      try { return JSON.parse(await fs.read(`${storeDir}/${n}`)) as { message?: Record<string, unknown> }; } catch { return null; } // @silent-fallback-ok: the file is named in `skipped` and reported below
    }));
    rows.forEach((r, k) => {
      const m = r?.message as { id?: unknown; from?: Record<string, unknown>; to?: Record<string, unknown>; subject?: unknown; body?: unknown; createdAt?: unknown } | undefined;
      const at = m ? Date.parse(String(m.createdAt)) : NaN;
      if (!m || typeof m.id !== 'string' || !m.from || !m.to || !Number.isFinite(at)) { skipped.push(batch[k]); return; }
      if (!(at > window.start && at <= window.end)) return;
      out.push({ id: m.id, fromAgent: String(m.from.agent ?? ''), fromSession: String(m.from.session ?? ''), toAgent: String(m.to.agent ?? ''), toSession: String(m.to.session ?? ''), subject: String(m.subject ?? ''), body: String(m.body ?? ''), at });
    });
  }
  if (skipped.length) {
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.purposeReview.sessionMessages', primary: 'Read every envelope in the message store for the purpose review', fallback: 'Skip the unreadable files and read the rest', reason: `${skipped.length} unreadable message file(s): ${skipped.slice(0, 5).join(', ')}`.slice(0, 200), impact: 'A message in a skipped file is not seen by this slot\'s purpose review.' }, `store:${skipped[0]}`);
  }
  return { ok: true, messages: out, skipped };
}

/**
 * The project's messages from one snapshot: those its own session(s) sent, as this agent. `sessions` are the tmux
 * names and session ids bound to the project's conversation (running now, or named on its own topic posts in the
 * window). The recipient is named so the verdict call can class a relay or a routing message for another project.
 */
export function projectSessionMessages(snapshot: StoreSnapshot, agentName: string, sessions: ReadonlySet<string>, cosSessions: ReadonlySet<string>): SourceRead<SessionMessage> {
  if (!snapshot.ok) return null;
  if (sessions.size === 0) return []; // no session that could have sent anything: a known-empty read
  return snapshot.messages
    .filter((m) => m.fromAgent === agentName && sessions.has(m.fromSession))
    .sort((a, b) => a.at - b.at)
    .map((m) => ({
      id: m.id, at: m.at, subject: m.subject.slice(0, 200), body: m.body.slice(0, 2_000),
      to: m.toAgent !== agentName ? `agent ${m.toAgent}` : cosSessions.has(m.toSession) ? 'the Chief of Staff (check-in)' : `session ${m.toSession}`,
    }));
}

/**
 * One project's read, with the per-project rules: an app conversation is unknown; a conversation another machine owns is
 * unknown for that project only (no store is read for it); otherwise this machine's store snapshot, shared by every
 * project in the slot, is filtered to the project's sessions.
 */
export async function projectSessionMessageRead(args: {
  conversationKey: string;
  agentName: string;
  ownerMachine: string;
  selfMachine: string;
  sessions: () => ReadonlySet<string>;
  cosSessions: () => ReadonlySet<string>;
  snapshot: () => Promise<StoreSnapshot>;
}): Promise<SourceRead<SessionMessage>> {
  if (args.conversationKey.startsWith('app:')) return { unknown: 'no session binding is recorded for an app conversation' };
  if (!args.agentName) return { unknown: 'this agent has no name to match its messages on' };
  if (args.ownerMachine !== args.selfMachine) return { unknown: `the project's session messages are kept on ${args.ownerMachine.slice(0, 60)}` };
  return projectSessionMessages(await args.snapshot(), args.agentName, args.sessions(), args.cosSessions());
}
