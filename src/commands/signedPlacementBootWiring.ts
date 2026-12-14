/**
 * signed-helper-placement: the receive-side boot wiring for startServer.
 *
 * Lives outside src/commands/server.ts because that file's startup function is at the
 * TypeScript compiler's control-flow limit (TS2563), like antigravityWiring.ts and
 * recoveryMainWiring.ts. server.ts calls it at the point where the code used to sit, so the
 * boot order, the dependencies, the defaults and every refusal path are unchanged: the
 * receiver is still built on first use, and it still refuses while the RECEIVING switch is
 * off and for any verified origin or work weight this machine has not listed.
 */
import path from 'node:path';
import { forwardHeavySpawn } from '../core/heavyWorkPlacement.js';
import { sign as signEd25519 } from '../core/MachineIdentity.js';
import { HelperPlacementLedger, HelperPlacementReceiver, signedPlacementReceivePolicy } from '../core/signedHelperPlacement.js';
import type { StateManager } from '../core/StateManager.js';
import type { InstarConfig } from '../core/types.js';

export interface SignedPlacementReceiverBootDeps {
  config: InstarConfig;
  /** This machine's mesh id (the verified recipient of every placement command). */
  meshSelfId: string;
  /** This machine's mesh identity; its signing key is loaded only when a receipt is signed. */
  meshIdMgr: { loadSigningKey(): string };
  state: Pick<StateManager, 'listSessions'>;
}

/**
 * Returns the receiver getter. Admission is this machine's own POST /sessions/spawn over
 * loopback with its own bearer and X-Instar-Placed: 1, so the ordinary validation, rate
 * limit, caps and resource admission apply and nothing is re-forwarded. Built on first use;
 * refuses while the RECEIVING switch is off, and for any verified origin or work weight this
 * machine has not listed (Identity ruling 03:46).
 */
export function signedPlacementReceiverOnFirstUse(d: SignedPlacementReceiverBootDeps): () => HelperPlacementReceiver {
  const { config, meshSelfId, meshIdMgr, state } = d;
  let receiver: HelperPlacementReceiver | null = null;
  return (): HelperPlacementReceiver => {
    if (receiver) return receiver;
    const selfHost = config.host && config.host !== '0.0.0.0' && config.host !== '::' ? config.host : '127.0.0.1';
    receiver = new HelperPlacementReceiver({
      policy: () => signedPlacementReceivePolicy(config as never),
      selfMachineId: meshSelfId,
      bootId: `${meshSelfId}:${process.pid}:${Date.now()}`,
      // Bound to this machine id: a copy from another machine is never read as this one's outcomes.
      ledger: new HelperPlacementLedger(path.join(config.stateDir, 'state', 'helper-placement-requests.json'), meshSelfId),
      // Terminal answers carry a receipt signed with this machine's mesh key, bound to the
      // origin, recipient, request id and payload; the origin releases a held name only on it.
      signReceipt: (canonical) => signEd25519(canonical, meshIdMgr.loadSigningKey()),
      admit: (payload) => forwardHeavySpawn({
        url: `http://${selfHost.includes(':') ? `[${selfHost}]` : selfHost}:${config.port}`,
        authHeader: `Bearer ${config.authToken}`,
        headers: { 'X-Instar-AgentId': config.projectName ?? '', 'X-Instar-Placed': '1' },
        body: { ...payload },
        // Under this server's own 30 s request timeout, so the loopback call ends first
        // (a 408 from that timeout is read as unknown by the receiver, never a refusal).
        timeoutMs: 25_000,
      }),
      findSession: (name, sinceMs, untilMs) => {
        const rows = state.listSessions().filter((s) => {
          const began = Date.parse(s.startedAt);
          return s.name === name && began >= sinceMs && began <= untilMs;
        });
        if (rows.length === 0) return null;
        const pick = rows.find((s) => s.status === 'running' || s.status === 'starting')
          ?? rows.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
        return { id: pick.id ?? null, tmuxSession: pick.tmuxSession ?? null };
      },
      log: (line) => console.log(line),
    });
    return receiver;
  };
}
