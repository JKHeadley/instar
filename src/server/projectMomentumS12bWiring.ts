/**
 * Project Momentum S12b server wiring (docs/specs/project-momentum-s12-states.md §0, §2a, §3).
 *
 * Builds the edges the S12b pass needs from the server's own handles, outside server.ts so its boot function stays
 * within the compiler's control-flow analysis limit:
 * - the held-access inventory readers: every pool machine's `GET /playwright-profiles?view=accounts` (the agent's own
 *   bearer, the existing sibling-machine listing; service names and masked identities only), the local profile
 *   registry's vault reference NAMES (never values), the capability registry and the subscription accounts held;
 * - the Chief of Staff recipient resolved BY ROLE at send time (the Chief of Staff conversation, else the operator-facing
 *   one), mapped to whichever session and machine hold it now in the pool session list;
 * - the agent-message sender (type `request`) and the fix and release wake admission (the receiving side's
 *   Momentum gate on this machine; another machine's session gets the wake through the agent-message route).
 *
 * E2E-PAIRING: EXEMPT — no route here; the S12b acknowledgement routes are exercised by tests/e2e/project-momentum-alive.test.ts and the edges by tests/unit/projectMomentumS12bWiring.test.ts.
 */
import { signedPoolRouteGet } from './poolPeerFetch.js';
import { maskIdentity, type HeldAccessReaders, type InventoryItem, type MachineListing } from '../core/MomentumHeldAccess.js';
import type { Recipient } from '../core/MomentumOwnerFixService.js';
import type { SourceReading } from '../core/MomentumWaitCheck.js';
import { isPeerUrlAllowedForCredentials, type PeerEndpointSelection } from './peerUrlGuard.js';

export interface S12bRuntimeDeps {
  assessmentLetters?: import('../core/MomentumCaptureService.js').AssessmentLetters;
  inventoryReaders: HeldAccessReaders;
  resolveChiefOfStaff: () => Promise<Recipient | null>;
  resolveAlarm?: (route: 'chief' | 'diagnosis', diagnosticsKey?: string | null) => Promise<Recipient | null>;
  resolveConversation: (conversationKey: string) => Promise<Recipient | null>;
  sendRequest: (to: Recipient, msg: { subject: string; body: string }) => Promise<{ delivered: boolean; uncertain?: boolean; messageId?: string; reason?: string }>;
  wake: (conversationKey: string, text: string, kind: 'fix-wake' | 'release-wake', maySend?: () => boolean) => Promise<{ sent: boolean; reason?: string }>;
  /** A registered resource's typed probe (`resource:<id>` evidence); absent: couldn't-check. */
  readResource?: (resourceId: string) => Promise<SourceReading>;
  bindingScope?: (conversationKey: string) => { repos: string[]; branches: string[]; writeAccess: string[] } | null;
  projectTitle?: (conversationKey: string) => string;
}

export interface S12bServerHandles {
  port: number;
  authToken: string;
  projectName: string;
  selfMachineId: string;
  /** Every pool machine (this one included), with its last known URL and when it joined, when known. */
  poolMachines: () => Array<{ machineId: string; lastKnownUrl?: string | null; joinedAt?: number | null }>;
  /** Peer URLs the pool reaches now (the sibling-machine path). */
  peerUrls: () => Array<{ machineId: string } & PeerEndpointSelection>;
  peerUrlAllowlist?: readonly string[];
  /** The Chief of Staff conversation (by role), or null when this agent has none. */
  chiefOfStaffConversation: () => string | null;
  /** The operator-facing conversation (the fallback recipient). */
  operatorConversation: () => string | null;
  /** The local session holding a Telegram topic, if it is alive. */
  localSessionForTopic: (topicId: number) => string | null;
  /** The agent-message router's send (MessageRouter.send). */
  routerSend: (from: { agent: string; session: string; machine: string }, to: { agent: string; session: string; machine: string }, type: 'request', priority: 'high', subject: string, body: string) => Promise<{ delivered?: boolean; phase?: string; messageId?: string; failureReason?: string }>;
  /** The local inject behind the Chief of Staff executor's Momentum gate (gateInject). */
  localInject?: (session: string, topicId: number, text: string, beforeInject?: () => boolean) => Promise<{ delivered: boolean; dropped: string | null }>;
  subscriptionAccounts: () => Array<{ provider: string; email: string }>;
  fetchImpl?: typeof fetch;
}

const SERVICE_RE = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,79}$/;
const service = (s: unknown): string | null => { const t = String(s ?? '').trim().slice(0, 80); return SERVICE_RE.test(t) ? t : null; };

async function getJson(fetchImpl: typeof fetch, url: string, token: string, timeoutMs = 5_000): Promise<unknown | null> {
  try {
    const r = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` }, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } // @silent-fallback-ok: an unreadable source is null; the inventory then reads incomplete, never "nothing held"
}

/**
 * A peer's account list over the signed mesh (pool-route-get; machine tokens are not shared). Undefined
 * when this read does not go signed (no mesh here), so the caller keeps its bearer read; null when it fails.
 */
async function signedAccounts(machineId: string): Promise<unknown | null | undefined> {
  try {
    const r = await signedPoolRouteGet(machineId, '/playwright-profiles?view=accounts');
    if (!r) return undefined;
    return r.ok ? await r.json() : null;
  } catch { return null; } // @silent-fallback-ok: an unreadable source is null; the inventory then reads incomplete, never "nothing held"
}

function accountsToItems(body: unknown, machineId: string): InventoryItem[] | null {
  const b = body as { profiles?: Array<{ accounts?: Array<{ service?: unknown; identity?: unknown }> }> } | null;
  if (!b || !Array.isArray(b.profiles)) return null;
  const out: InventoryItem[] = [];
  for (const p of b.profiles) for (const a of p.accounts ?? []) { const s = service(a.service); if (s && typeof a.identity === 'string') out.push({ source: 'profile', service: s, name: maskIdentity(a.identity), machineId }); }
  return out;
}

export function buildS12bDeps(h: S12bServerHandles): S12bRuntimeDeps {
  const f = h.fetchImpl ?? fetch;
  const local = `http://127.0.0.1:${h.port}`;
  const peerUrl = (selected?: PeerEndpointSelection, lastKnownUrl?: string | null): string | null => {
    const peer = selected ?? (lastKnownUrl ? { url: lastKnownUrl, kind: 'last-known-url' as const } : null);
    return peer && isPeerUrlAllowedForCredentials(peer, h.peerUrlAllowlist).ok ? peer.url : null;
  };
  const resolveConversation = async (conversationKey: string): Promise<Recipient | null> => {
    const m = /^telegram:(\d+)$/.exec(conversationKey);
    const topic = m ? Number(m[1]) : null;
    if (topic !== null) { const s = h.localSessionForTopic(topic); if (s) return { conversationKey, machineId: h.selfMachineId, session: s }; }
    const pool = await getJson(f, `${local}/sessions?scope=pool`, h.authToken) as { sessions?: Array<Record<string, unknown>> } | Array<Record<string, unknown>> | null;
    const list = Array.isArray(pool) ? pool : Array.isArray(pool?.sessions) ? pool!.sessions! : [];
    for (const s of list) {
      const t = typeof s.telegramTopicId === 'number' ? s.telegramTopicId : (s.platform === 'telegram' ? Number(s.platformId) : NaN);
      const key = typeof s.conversationKey === 'string' ? s.conversationKey : null;
      if ((topic !== null && t === topic) || key === conversationKey) {
        const session = String(s.tmuxSession || s.name || '');
        if (!session) continue;
        return { conversationKey, machineId: typeof s.machineId === 'string' ? s.machineId : h.selfMachineId, session };
      }
    }
    return null;
  };
  return {
    inventoryReaders: {
      profileListings: async () => {
        const out: MachineListing[] = [];
        const peers = new Map(h.peerUrls().map((p) => [p.machineId, p]));
        const machines = h.poolMachines();
        const ids = new Set([h.selfMachineId, ...machines.map((m) => m.machineId)]);
        for (const id of ids) {
          const meta = machines.find((m) => m.machineId === id);
          const url = id === h.selfMachineId ? local : peerUrl(peers.get(id), meta?.lastKnownUrl);
          // pool-route-get: a peer's list is read signed when the mesh is wired (tokens are not shared).
        const signed = id === h.selfMachineId ? undefined : await signedAccounts(id);
        const body = signed !== undefined ? signed : url ? await getJson(f, `${url}/playwright-profiles?view=accounts`, h.authToken) : null;
          const items = body ? accountsToItems(body, id) : null;
          out.push({ machineId: id, ok: items !== null, items: items ?? [], joinedAt: meta?.joinedAt ?? null });
        }
        return out;
      },
      vaultItemNames: async () => {
        const body = await getJson(f, `${local}/playwright-profiles`, h.authToken) as { profiles?: Array<{ accounts?: Array<{ service?: unknown; vaultRefs?: unknown }> }> } | null;
        if (!body || !Array.isArray(body.profiles)) return null;
        const out: InventoryItem[] = [];
        for (const p of body.profiles) for (const a of p.accounts ?? []) { const s = service(a.service); if (s && Array.isArray(a.vaultRefs)) for (const n of a.vaultRefs) if (typeof n === 'string') out.push({ source: 'vault', service: s, name: n }); }
        return out;
      },
      capabilityRegistry: async () => {
        const body = await getJson(f, `${local}/capability-registry`, h.authToken) as { capabilities?: Array<Record<string, unknown>> } | null;
        if (!body || !Array.isArray(body.capabilities)) return null;
        return body.capabilities.map((c) => ({ source: 'capability' as const, service: service(c.capability ?? c.id ?? c.name) ?? '', name: String(c.state ?? c.status ?? 'listed').slice(0, 40) })).filter((i) => i.service);
      },
      accessHeld: async () => {
        try { return h.subscriptionAccounts().map((a) => ({ source: 'access' as const, service: service(a.provider) ?? 'subscription', name: maskIdentity(a.email) })); } catch { return null; } // @silent-fallback-ok: unreadable is null (incomplete)
      },
    },
    resolveConversation,
    assessmentLetters: {
      send: async (key, step, count, current) => {
        const target = step === 'owner' ? key : h.chiefOfStaffConversation();
        if (!target || target === h.operatorConversation()) return { phase: 'missing' };
        const to = await resolveConversation(target);
        if (!current()) return { phase: 'cancelled' };
        if (!to) return { phase: 'missing' };
        const result = await h.routerSend(
          { agent: h.projectName, session: 'project-momentum', machine: h.selfMachineId },
          { agent: h.projectName, session: to.session, machine: to.machineId === h.selfMachineId ? 'local' : to.machineId },
          'request', 'high', 'Project progress could not be assessed',
          'The progress assessment for ' + key + ' could not be completed on ' + count +
          ' consecutive checks. Please check the evidence source. Keep this internal.');
        return { phase: result.phase ?? 'unknown', messageId: result.messageId };
      },
    },
    // These are internal requests. In particular a missing Chief never selects the lifeline.
    resolveAlarm: async (route, diagnosticsKey) => {
      const chief = h.chiefOfStaffConversation();
      const operator = h.operatorConversation();
      const key = route === 'chief' ? chief : diagnosticsKey;
      if (typeof key !== 'string' || !key || key === operator || (route === 'diagnosis' && key === chief)) return null;
      return resolveConversation(key);
    },
    resolveChiefOfStaff: async () => {
      // By role, at send time: the conversation bound to the Chief of Staff role, else the operator-facing one.
      const key = h.chiefOfStaffConversation() ?? h.operatorConversation();
      return key ? resolveConversation(key) : null;
    },
    sendRequest: async (to, msg) => {
      try {
        const r = await h.routerSend({ agent: h.projectName, session: 'project-momentum', machine: h.selfMachineId }, { agent: h.projectName, session: to.session, machine: to.machineId === h.selfMachineId ? 'local' : to.machineId }, 'request', 'high', msg.subject, msg.body);
        const delivered = r.delivered !== false && r.phase !== 'failed';
        return { delivered, ...(r.messageId ? { messageId: r.messageId } : {}), ...(delivered ? {} : { reason: r.failureReason ?? 'not-delivered' }) };
      } catch {
        // The router may already have accepted this letter before the connection failed.
        return { delivered: false, uncertain: true, reason: 'delivery-unknown' };
      }
    },
    wake: async (conversationKey, text, _kind, maySend = () => true) => {
      const m = /^telegram:(\d+)$/.exec(conversationKey);
      const topic = m ? Number(m[1]) : null;
      const s = topic !== null ? h.localSessionForTopic(topic) : null;
      if (s && topic !== null && h.localInject) {
        // S5: only a delivered inject is sent. A wake dropped because a turn is running (or as a duplicate) is not
        // delivered: it is retried at the next pass, never counted.
        if (!maySend()) return { sent: false, reason: 'authority-changed' };
        const g = await h.localInject(s, topic, text, maySend);
        return g.delivered ? { sent: true } : { sent: false, reason: g.dropped ?? 'dropped' };
      }
      const to = await resolveConversation(conversationKey);
      if (!to) return { sent: false, reason: 'no-session' };
      // S6: a wake for another machine's session goes out only when that machine has Project Momentum switched on.
      if (to.machineId !== h.selfMachineId) {
        const url = peerUrl(h.peerUrls().find((p) => p.machineId === to.machineId),
          h.poolMachines().find((machine) => machine.machineId === to.machineId)?.lastKnownUrl);
        const on = url ? await getJson(f, `${url}/work/projects/momentum/enrolled`, h.authToken) as { enabled?: unknown } | null : null;
        if (!on || on.enabled !== true) return { sent: false, reason: 'remote-momentum-off' };
      }
      if (!maySend()) return { sent: false, reason: 'authority-changed' };
      try {
        const r = await h.routerSend({ agent: h.projectName, session: 'project-momentum', machine: h.selfMachineId }, { agent: h.projectName, session: to.session, machine: to.machineId === h.selfMachineId ? 'local' : to.machineId }, 'request', 'high', 'Project Momentum wake', text);
        // Really delivered only: a cross-machine send the target accepted, or a delivery phase. A bare `received` (or any
        // other phase without `delivered: true`) is not a delivered wake; it is retried at the next pass.
        const really = r.phase !== 'failed' && (r.delivered === true || r.phase === 'delivered' || r.phase === 'read');
        return really ? { sent: true } : { sent: false, reason: r.failureReason ?? `not-delivered:${r.phase ?? 'unknown'}` };
      } catch (e) { return { sent: false, reason: (e as Error)?.message ?? 'send-failed' }; } // @silent-fallback-ok: an unsent wake is retried by the pass
    },
  };
}
