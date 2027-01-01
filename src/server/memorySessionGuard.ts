/**
 * memorySessionGuard — what a session inside the memory boundary may ask the
 * server. Spec: docs/specs/memory-privacy.md §5.
 *
 * Default deny: a session token reaches only the routes listed here, so a new
 * route is closed until someone decides otherwise. This is deliberately a short
 * allow-list rather than a list of memory stores, because the same facts sit in
 * logs, transcripts, session output and the file viewer. There are no history
 * routes here: a session gets its place's history in its bootstrap message, and
 * the history routes also return other places' rows and assembled memory.
 */

import type { SessionTokenRecord } from '../users/MemoryPrivacy.js';
import { PEER_PLACE_PREFIX } from '../users/peerPlaceAdmission.js';
import { FOLD_PROBE_PLACE_PREFIX } from '../users/MemoryPrivacy.js';

type Limit =
  /** No further check: the route carries no remembered content. */
  | 'any'
  /** Replies and delivery: the path's place must be the session's own. */
  | 'own-place';

interface Rule {
  method: 'GET' | 'POST';
  pattern: RegExp;
  limit: Limit;
  /** Turns the captured path part into a place key. Absent means the route binds the session itself. */
  place?: (part: string) => string;
  /** Refused for a session whose place key starts with this (memory-privacy-agent-places §6). */
  denyPlacePrefix?: string;
  /** Allowed only for a session whose place key starts with this. */
  requirePlacePrefix?: string;
  /**
   * Open to a fold-probe place (context-budget §10 shadow answerer). A `fold-probe:` session reaches
   * ONLY rules marked this way; every other rule, `any` included, refuses it.
   */
  foldProbe?: true;
}

const slack = (id: string) => `slack:${id}`;
const imessage = (id: string) => `imessage:${id}`;
const whatsapp = (id: string) => `whatsapp:${id}`;
/** Every Telegram topic is one place, the group, unless a team shares it (see placeMatches). */
const telegram = (topicId: string) => `telegram:${topicId}`;
/** The shadow answerer's synthetic place for one topic. */
const foldProbe = (topicId: string) => `${FOLD_PROBE_PLACE_PREFIX}${topicId}`;

export const MEMORY_SESSION_ROUTES: readonly Rule[] = [
  // Replies, one per channel.
  { method: 'POST', pattern: /^\/telegram\/reply\/([^/]+)$/, limit: 'own-place', place: telegram },
  { method: 'POST', pattern: /^\/slack\/reply\/([^/]+)$/, limit: 'own-place', place: slack },
  { method: 'POST', pattern: /^\/imessage\/reply\/([^/]+)$/, limit: 'own-place', place: imessage },
  { method: 'POST', pattern: /^\/imessage\/validate-send\/([^/]+)$/, limit: 'own-place', place: imessage },
  { method: 'POST', pattern: /^\/whatsapp\/send\/([^/]+)$/, limit: 'own-place', place: whatsapp },
  // Another agent's place speaks only to that agent: never into Slack or the app.
  { method: 'POST', pattern: /^\/slack\/session-reply$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'POST', pattern: /^\/app\/session-reply$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // Another agent's place replies to that agent only; the handler takes the recipient from the token.
  { method: 'POST', pattern: /^\/threadline\/session-reply$/, limit: 'any', requirePlacePrefix: PEER_PLACE_PREFIX },
  // An earlier file of this conversation: the route's own bind check holds it to the session's conversation.
  { method: 'GET', pattern: /^\/app\/media-path\/[^/]+$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // Work Board (work-board-asks §4): a scoped session reads, and writes records on, the ONE card whose
  // conversation is its own. The handler checks that binding (`placeKey === app:<the card's conversation>`);
  // no lanes read, no create, no tap.
  { method: 'GET', pattern: /^\/work-board\/cards\/wc_[0-9a-f]{16}$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'POST', pattern: /^\/work-board\/cards\/wc_[0-9a-f]{16}\/records$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // agent-work-cards-default §2: a progress note from the session doing the work — the card's own conversation OR the
  // conversation that recorded the request (a Telegram topic session, most often). The handler checks the binding.
  { method: 'POST', pattern: /^\/work-board\/cards\/wc_[0-9a-f]{16}\/notes$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // needs-you-owner-source-adapters §6: a project's own session puts its question on its Chief of Staff wait card. The
  // handler checks that the session's binding names that project's conversation, and runs only on the lease holder.
  { method: 'GET', pattern: /^\/chief-of-staff\/projects\/[^/]+\/question$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'POST', pattern: /^\/chief-of-staff\/projects\/[^/]+\/question$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // cos-measured-done-items §2.1: each route itself checks the session's binding (project / distinct reviewer / Chief root).
  { method: 'POST', pattern: /^\/chief-of-staff\/projects\/[^/]+\/items\/[^/]+\/(agent-report|review|classify|designate|move-notice|agent-wait)$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // The end of a park the program made: the route checks that the session is the project's own or the Chief of Staff's.
  { method: 'POST', pattern: /^\/chief-of-staff\/projects\/[^/]+\/unpark$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // agent-work-cards-default §3: a scoped session records a commitment; the conversation is derived from its binding.
  { method: 'POST', pattern: /^\/commitments$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'POST', pattern: /^\/messaging\/preflight$/, limit: 'any' },
  { method: 'POST', pattern: /^\/events\/delivery-failed$/, limit: 'any' },
  { method: 'POST', pattern: /^\/telegram\/origins\/operations\/[^/]+\/outcome$/, limit: 'any' },
  // Hooks and session plumbing (no remembered content; a fold-probe session's hooks report too).
  { method: 'POST', pattern: /^\/hooks\/(events|native-events)$/, limit: 'any', foldProbe: true },
  { method: 'GET', pattern: /^\/internal\/stop-gate\/hot-path$/, limit: 'any', foldProbe: true },
  { method: 'POST', pattern: /^\/internal\/stop-gate\/evaluate$/, limit: 'any', foldProbe: true },
  // context-budget §10: the shadow answerer reads its OWN topic's chunk lookups (the mediated
  // lookups a `retrievable` grade counts), and nothing else. Only a fold-probe place reaches these.
  { method: 'GET', pattern: /^\/topic\/([^/]+)\/chunks$/, limit: 'own-place', place: foldProbe, requirePlacePrefix: FOLD_PROBE_PLACE_PREFIX, foldProbe: true },
  { method: 'GET', pattern: /^\/topic\/([^/]+)\/chunks\/[^/]+$/, limit: 'own-place', place: foldProbe, requirePlacePrefix: FOLD_PROBE_PLACE_PREFIX, foldProbe: true },
  // A peer place must not write to the maintainers as this agent.
  { method: 'POST', pattern: /^\/feedback$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // Asking the owner for something: the requester comes from the session, and it gives nothing by itself.
  // A peer place must not put a request in front of the owner that reads as a person's.
  { method: 'POST', pattern: /^\/team\/proposals$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // Instar Documents (instar-document-viewer §3.3): the documents router checks, per request, that the
  // document's conversation is this session's own place (route-level, because this guard is a pure path
  // check). A peer agent's place never reaches documents.
  { method: 'GET', pattern: /^\/docs(\/[^/]+(\/(data|versions|compare|comments|links))?)?$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'GET', pattern: /^\/docs\/session-context$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'POST', pattern: /^\/docs(\/[0-9a-f-]{36}\/(versions|links|comments\/[^/]+\/replies))?$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  // Document decisions (document-decisions §3.1, §3.5): the session asks and reads; the router checks
  // standing per document, and the waiting list answers owner-reach sessions only.
  { method: 'GET', pattern: /^\/docs\/[0-9a-f-]{36}\/decision$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'GET', pattern: /^\/docs\/decisions\/waiting$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'POST', pattern: /^\/docs\/[0-9a-f-]{36}\/decision-ask$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
  { method: 'POST', pattern: /^\/docs\/[0-9a-f-]{36}\/decision-ask\/close$/, limit: 'any', denyPlacePrefix: PEER_PLACE_PREFIX },
];

const REPLY_ROUTE = /^\/(?:(telegram|slack|imessage)\/reply\/[^/]+|(whatsapp)\/send\/[^/]+|(slack|app|threadline)\/session-reply)$/;

/** The channel when this request is a reply reaching a person, else null. Preflights and hooks are not replies. */
export function memoryReplyChannel(method: string, path: string): string | null {
  if (method !== 'POST') return null;
  const m = REPLY_ROUTE.exec(path);
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
}

/** Is a session whose place is `own` the session for the conversation `expected`? Shared by documents (§3.3). */
export function placeMatches(expected: string, own: string | null): boolean {
  if (!own) return false;
  if (!expected.startsWith('telegram:')) return expected === own;
  // A topic shared with a team has its own place, and its session is held to that topic.
  const topic = /^telegram:topic:(.+)$/.exec(own);
  if (topic) return expected === `telegram:${topic[1]}`;
  return own.startsWith('telegram:');
}

/** The decision for one request. A refusal names no store, so it reveals nothing. */
export function memorySessionAllows(method: string, path: string, session: SessionTokenRecord): boolean {
  for (const rule of MEMORY_SESSION_ROUTES) {
    if (rule.method !== method) continue;
    const match = rule.pattern.exec(path);
    if (!match) continue;
    const own = session.placeKey ?? '';
    if (own.startsWith(FOLD_PROBE_PLACE_PREFIX) && !rule.foldProbe) return false;
    if (rule.denyPlacePrefix && own.startsWith(rule.denyPlacePrefix)) return false;
    if (rule.requirePlacePrefix && !own.startsWith(rule.requirePlacePrefix)) return false;
    if (rule.limit === 'any') return true;
    if (rule.place) return placeMatches(rule.place(decodeURIComponent(match[1] ?? '')), session.placeKey);
    return Boolean(session.placeKey);
  }
  return false;
}
