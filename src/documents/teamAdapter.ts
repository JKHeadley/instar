/**
 * Instar Documents — the bridge to the team model (spec §3.2, §3.4 standing, §6).
 *
 * `teamView` answers the questions access.ts asks, from the live team log. `standingCheck`
 * re-checks a received row's standing against the immutable team rows its `access` vector names,
 * so every machine reaches the same answer whatever order the team rows arrived in: the vector
 * selects a prefix of the team log, that prefix is folded, and the person's standing on the
 * document's primary conversation is read from it. A vector naming team rows this machine doesn't
 * hold yet means "pending", re-checked when the team log advances.
 */
import { foldRows, type TeamAccessRow, type TeamAccessState } from '../core/TeamAccessLog.js';
import { mayDoAsTeam, tierOfRole } from '../permissions/TeamAccess.js';
import type { OrgRole } from '../permissions/types.js';
import { placeMatches } from '../server/memorySessionGuard.js';
import { topicPlaceKey } from '../users/TeamConfinement.js';
import type { TeamView } from './access.js';
import { foldDocument } from './fold.js';
import type { ConversationRef, DocRow, Vector } from './rows.js';

/** What the documents bridge needs from the pairing service (kept narrow so it can be faked). */
export interface TeamDeps {
  /** The live log's rows and verifier, or null when there is no team log. */
  rows(): ReadonlyArray<TeamAccessRow> | null;
  verify(row: TeamAccessRow): 'verified' | 'unknown' | 'failed';
  /** The live folded state's answers. */
  personMay(personKey: string, ref: string, op: 'read' | 'send'): boolean;
  isConfined(ref: string): boolean | null;
  teamOn(): boolean;
  teamRefusal(): string | null;
  /** A person's own app conversation, decided from its record (§3.2: never from which machine checks). */
  ownsConversation(personKey: string, ref: string): boolean;
  /** Owner-only: no grant to anyone and not a team person's own conversation. True only on positive proof. */
  ownerOnly(ref: string): boolean;
  /**
   * Who can read this conversation, as the live team model can prove it (CMT-2752). `unknown` when the
   * team is in use but its log is missing, unreadable, has gaps, is being re-checked, or its confined
   * list cannot be read: nothing may treat that as owner-only. Absent on an older fake: derived from ownerOnly.
   */
  audience?(ref: string): Audience;
}

/** Who can read a conversation: proven owner-only, proven shared, or not provable right now (CMT-2752). */
export type Audience = 'owner-only' | 'shared' | 'unknown';

/** What the live team model says about one conversation, read by the server wiring (all from the pairing service). */
export interface AudienceFacts {
  /** `teamOn()`; `'error'` when the read threw. Off means a team was never used here: owner-only. */
  teamOn: boolean | 'error';
  /** Is the team log open? (null log with team on = signs of team use but no log to read) */
  logOpen: boolean;
  /** `teamLog().healthState()`. */
  health: 'absent' | 'ok' | 'unreadable';
  /** `teamLog().gaps().length`. */
  gaps: number;
  /** `teamPuller.refusing()`. */
  pullerRefusing: boolean;
  /** A team person created this conversation (`ownerOf`). */
  ownedByPerson: boolean;
  /** `isConfined(ref)`: null when the confined list cannot be read. */
  confined: boolean | null;
  /** A team person's own app conversation (`appConversationOwner`). */
  appOwned: boolean;
}

/**
 * Decide a conversation's audience from what the team model can prove (CMT-2752). Positive evidence of
 * sharing wins (it only narrows what an owner-reach caller may do). Owner-only needs the team confirmed
 * off, or a healthy, gap-free, readable log that names no owner, confinement or own app conversation
 * (a granted conversation is on the confined list). Anything in between is `unknown`, never owner-only.
 */
export function resolveAudience(f: AudienceFacts): Audience {
  if (f.teamOn === 'error') return 'unknown';
  // Positive history first: a member-owned, confined or member-created conversation stays shared even after
  // the team is switched off (confined.json and the owned map survive team-off), so a once-shared
  // conversation never reads as owner-only.
  if (f.ownedByPerson || f.confined === true || f.appOwned) return 'shared';
  // Team off with no log that can open: no sign of a team was ever used (teamOn() checks that). The confined
  // list is still read on its own; only a readable one that names no one is owner-only.
  if (!f.teamOn && !f.logOpen) return f.confined === null ? 'unknown' : 'owner-only';
  // 'absent' is TeamAccessLog's verified never-used state: no log file and no last-good snapshot (a lost log
  // with a snapshot loads as 'unreadable'). With the team off it is complete history; with the team on it
  // cannot occur, and is unknown.
  const complete = f.health === 'ok' || (!f.teamOn && f.health === 'absent');
  // Team on, or team off with an open log: owner-only needs a complete, readable, gap-free history that names no one.
  if (!f.logOpen || !complete || f.confined === null || f.gaps > 0 || f.pullerRefusing) return 'unknown';
  return 'owner-only';
}

/** The audience a TeamView answers, for a view built before `audience` existed (a test fake). */
export function audienceOf(team: TeamView, ref: ConversationRef): Audience {
  return team.audience ? team.audience(ref) : team.ownerOnly(ref) ? 'owner-only' : 'shared';
}

export function teamView(deps: TeamDeps): TeamView {
  return {
    personMay: (k, ref, op) => deps.personMay(k, ref, op),
    ownerOnly: (ref) => (deps.audience ? deps.audience(ref) === 'owner-only' : deps.ownerOnly(ref)),
    audience: (ref) => (deps.audience ? deps.audience(ref) : deps.ownerOnly(ref) ? 'owner-only' : 'shared'),
    sessionInPlace: (placeKey, ref) => {
      // A shared Telegram topic is its own place; only that topic's session is in it (spec §3.3).
      // An unshared topic belongs to the group's place. memorySessionGuard's reply rule is looser
      // (a group session may reply into any topic) and is NOT the documents rule.
      if (ref.startsWith('telegram:')) {
        const shared = deps.isConfined(ref) === true;
        if (shared) return placeKey === topicPlaceKey(ref);
        return placeKey.startsWith('telegram:') && !placeKey.startsWith('telegram:topic:');
      }
      return placeMatches(ref, placeKey);
    },
    teamRefusal: () => deps.teamRefusal(),
    sendReachesOwner: (k, ref) => {
      if (!deps.teamOn()) return false;
      if (deps.ownsConversation(k, ref)) return false;
      return deps.isConfined(ref.replace(/^app:/, '')) !== true && deps.isConfined(ref) !== true;
    },
  };
}

const streamKey = (r: TeamAccessRow): string => `${r.origin ?? r.machineSig.machineId}/${r.incarnation ?? 'v1'}`;

/** The team state as a vector saw it: fold the prefix of the log the vector names. */
export function teamStateAt(rows: ReadonlyArray<TeamAccessRow>, vector: Vector, verify: TeamDeps['verify']): TeamAccessState | 'pending' {
  const held: Record<string, number> = {};
  for (const r of rows) held[streamKey(r)] = Math.max(held[streamKey(r)] ?? 0, r.seq);
  for (const [stream, seq] of Object.entries(vector)) if ((held[stream] ?? 0) < seq) return 'pending';
  const prefix = rows.filter((r) => (vector[streamKey(r)] ?? 0) >= r.seq);
  return foldRows(prefix, verify);
}

/**
 * The store's standing re-check. Agent, machine and owner-phone rows rest on their signatures
 * (the accepting machine checked the session's place; the owner phone's device signature is
 * checked by the signature verifier); person rows are re-decided here from the team prefix.
 */
export function standingCheck(deps: TeamDeps, docRows: (docId: string) => ReadonlyArray<DocRow>) {
  return (row: DocRow): 'ok' | 'denied' | 'pending' => {
    if (row.actor.type !== 'person') return 'ok';
    const teamRows = deps.rows();
    if (!teamRows) return 'pending';
    const state = teamStateAt(teamRows, row.access, deps.verify);
    if (state === 'pending') return 'pending';
    const p = state.people.get(row.actor.personKey);
    if (!state.on || !p) return 'denied';
    const tier = tierOfRole(p.role as OrgRole);
    if (tier === 'owner') return 'denied';
    // The primary in force when the row was decided.
    const primary = primaryAt(docRows(row.docId), row);
    if (!primary) return 'pending';
    const ref = primary.replace(/^app:/, '');
    const own = state.owned.get(ref) === row.actor.personKey || state.owned.get(primary) === row.actor.personKey;
    const grant = state.grants.get(row.actor.personKey)?.get(primary) ?? state.grants.get(row.actor.personKey)?.get(ref) ?? null;
    // Every person write needs the right to speak in the place (guests are refused: read-only).
    const op = 'send' as const;
    return mayDoAsTeam(tier, op, { own, grant: grant as never }) ? 'ok' : 'denied';
  };
}

function primaryAt(rows: ReadonlyArray<DocRow>, row: DocRow): string | null {
  if (row.eventKind === 'created') return row.primary;
  if (!row.primaryRow) return null;
  const at = rows.find((r) => `${r.origin}/${r.incarnation}#${r.seq}` === row.primaryRow);
  if (!at) return null;
  if (at.eventKind === 'created' || at.eventKind === 'primary-set') return at.primary;
  return foldDocument(row.docId, rows, { kind: 'owner' }).primary;
}

