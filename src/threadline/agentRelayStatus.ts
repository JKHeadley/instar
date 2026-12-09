/** Agent-wide operational relay read. A failed peer probe is uncertainty, not evidence that Threadline is off. */
export interface AgentRelayPeer { machineId: string; url: string | null; nickname?: string }
/**
 * The agent-wide relay states. `withheld-by-policy` (docs/specs/threadline-machine-local-pairing-policy.md):
 * the machine holding the serving lease keeps the relay closed on purpose under its machine-local pairing
 * policy. It is neither reachable nor an unknown outage: callers must treat it as withheld.
 */
export type AgentRelayState = 'reachable' | 'unreachable' | 'unknown' | 'withheld-by-policy';
export interface AgentRelayStatus {
  state: AgentRelayState;
  throughMachine: string | null;
  throughMachineId: string | null;
  reason: string;
  ifMachineAway: string;
  peersChecked: number;
  peersUnknown: number;
}

export async function resolveAgentRelayStatus(input: {
  localConnected: boolean;
  localUnknown?: boolean;
  /** This machine's pairing policy withholds its relay (the relay client's own read). */
  localWithheldByPolicy?: boolean;
  /**
   * The serving-lease holder named by the local lease coordinator, or null when unknown. A
   * `withheld-by-policy` report counts only from the lease holder; with no holder named, a local
   * withhold counts (a non-standby machine that withholds is the owner) and a single verified peer
   * reporting it counts.
   */
  leaseHolderMachineId?: string | null;
  localMachineId: string | null;
  localName?: string;
  fingerprint: string | null;
  peers: AgentRelayPeer[];
  expectPeers?: boolean;
  fetchHealth?: (url: string, signal: AbortSignal) => Promise<unknown>;
  timeoutMs?: number;
  maxPeers?: number;
}): Promise<AgentRelayStatus> {
  if (input.localConnected) return {
    state: 'reachable', throughMachine: input.localName || input.localMachineId, throughMachineId: input.localMachineId,
    reason: 'This machine holds the live relay connection.',
    ifMachineAway: 'A standby must acquire the relay lease before Threadline is reachable again.',
    peersChecked: 0, peersUnknown: 0,
  };
  const holderId = input.leaseHolderMachineId ?? null;
  const localIsHolder = holderId === null || (input.localMachineId !== null && holderId === input.localMachineId);
  if (input.localWithheldByPolicy && localIsHolder) return {
    state: 'withheld-by-policy', throughMachine: input.localName || input.localMachineId, throughMachineId: input.localMachineId,
    reason: 'The machine currently in charge does not hold the pairing keys, so it keeps the agent-to-agent relay closed on purpose.',
    ifMachineAway: 'The relay reopens by itself when a machine that may hold it is back in charge.',
    peersChecked: 0, peersUnknown: 0,
  };
  const allPeers = input.peers.filter(p => p.machineId !== input.localMachineId);
  const peers = allPeers.slice(0, input.maxPeers ?? 8);
  const unprobed = allPeers.length - peers.length;
  if (peers.length === 0 && input.expectPeers) return {
    state: 'unknown', throughMachine: null, throughMachineId: null,
    reason: 'The sibling roster is unavailable, so a relay holder cannot be checked.',
    ifMachineAway: 'Reachability cannot be confirmed until the sibling roster returns.',
    peersChecked: 0, peersUnknown: 1,
  };
  if (!input.fingerprint) return {
    state: 'unknown', throughMachine: null, throughMachineId: null,
    reason: 'The agent identity could not be verified on this machine.',
    ifMachineAway: 'Reachability cannot be confirmed until identity and a holder are verified.',
    peersChecked: 0, peersUnknown: peers.length,
  };
  let unknown = unprobed;
  const fetchHealth = input.fetchHealth ?? (async (url: string, signal: AbortSignal) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`http-${response.status}`);
    return response.json();
  });
  const results = await Promise.all(peers.map(async peer => {
    if (!peer.url) { unknown++; return null; }
    try {
      const health = await fetchHealth(peer.url.replace(/\/+$/, '') + '/threadline/health?scope=local', AbortSignal.timeout(input.timeoutMs ?? 2000)) as {
        fingerprint?: string; relay?: { state?: string };
      };
      if (health?.fingerprint?.toLowerCase() !== input.fingerprint!.toLowerCase()) { unknown++; return null; }
      if (health.relay?.state === 'connected') return { peer, withheld: false };
      if (health.relay?.state === 'withheld-by-policy') return { peer, withheld: true };
      return null;
    } catch { unknown++; return null; }
  }));
  const holder = results.find((r): r is { peer: AgentRelayPeer; withheld: boolean } => r !== null && !r.withheld)?.peer;
  if (holder) return {
    state: 'reachable', throughMachine: holder.nickname || holder.machineId, throughMachineId: holder.machineId,
    reason: 'A verified sibling machine holds the live relay connection; standby sends forward through it.',
    ifMachineAway: 'The relay connection is interrupted until another machine acquires the lease.',
    peersChecked: peers.length, peersUnknown: unknown,
  };
  // No live holder. A verified lease holder that reports withheld-by-policy names the outage exactly.
  const withheldPeers = results.filter((r): r is { peer: AgentRelayPeer; withheld: boolean } => r !== null && r.withheld).map(r => r.peer);
  const withheldHolder = holderId !== null
    ? withheldPeers.find(p => p.machineId === holderId)
    : (withheldPeers.length === 1 ? withheldPeers[0] : undefined);
  if (withheldHolder) return {
    state: 'withheld-by-policy', throughMachine: withheldHolder.nickname || withheldHolder.machineId, throughMachineId: withheldHolder.machineId,
    reason: 'The machine currently in charge does not hold the pairing keys, so it keeps the agent-to-agent relay closed on purpose.',
    ifMachineAway: 'The relay reopens by itself when a machine that may hold it is back in charge.',
    peersChecked: peers.length, peersUnknown: unknown,
  };
  return {
    state: unknown || input.localUnknown ? 'unknown' : 'unreachable', throughMachine: null, throughMachineId: null,
    reason: unknown || input.localUnknown ? 'No holder was verified; at least one relay connection could not be checked.' : 'No verified machine currently holds a live relay connection.',
    ifMachineAway: 'Threadline is unreachable until a machine acquires the relay lease.',
    peersChecked: peers.length, peersUnknown: unknown,
  };
}
