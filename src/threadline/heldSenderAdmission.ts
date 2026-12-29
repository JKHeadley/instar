/**
 * May the sender of a message that waited still send it (heldForRun.ts)? The rule of the door the message
 * came in by is asked again, with the switches and the trust record of now. A door that only observes lets
 * the message through as it would let a new one through.
 */
import type { AgentTrustLevel, AgentTrustManager } from './AgentTrustManager.js';
import { decideHttpPeerAdmission, type HttpPeerTrustDeps } from './httpPeerTrust.js';
import { resolveLocalRouteTrust, statedLocalTrustLevel, type LocalRouteTrustInput, type LocalRouteTrustMode } from './localRouteTrust.js';
import { isRelayUnknownSenderTrustEnforcing, resolveRelayUnknownSenderTrust, type RelayUnknownSenderTrustMode } from './relayUnknownSenderTrust.js';
import { trustMeetsFloor } from './ThreadlineRouter.js';

/**
 * `relay`: the relay gate. `relay-plain`: relay text of a sender whose key this agent does not know.
 * `local`: another agent on this machine. `http`: the direct signed route.
 */
export type SenderDoor = 'relay' | 'relay-plain' | 'local' | 'http';

export interface HeldSender extends LocalRouteTrustInput {
  /** One, when the message kept its door. A message from before that was kept names every door it may have used. */
  doors: SenderDoor[];
}

/** `admit` without a level: the door states none. Null: nobody can say now. */
export type HeldSenderAnswer = { admit: true; level?: AgentTrustLevel } | { admit: false } | null;

export interface HeldSenderRules {
  trustManager: () => AgentTrustManager | null;
  localMode: () => LocalRouteTrustMode;
  plainMode: () => RelayUnknownSenderTrustMode;
  http: HttpPeerTrustDeps;
}

/** Every door named must admit the sender, and the lowest level counts. One refusal is enough; else one "not now" is. */
export function askHeldSender(rules: HeldSenderRules, sender: HeldSender): HeldSenderAnswer {
  const answers = sender.doors.map((door) => askDoor(rules, door, sender));
  if (answers.some((a) => a?.admit === false)) return { admit: false };
  let level: AgentTrustLevel | undefined;
  for (const a of answers) {
    if (!a?.admit) return null;
    if (a.level && (!level || !trustMeetsFloor(a.level, level))) level = a.level;
  }
  if (answers.length === 0) return null;
  return level ? { admit: true, level } : { admit: true };
}

function askDoor(rules: HeldSenderRules, door: SenderDoor, sender: HeldSender): HeldSenderAnswer {
  const fingerprint = sender.registryFingerprint ?? '';
  const answer = (v: { allowed: boolean; level: AgentTrustLevel }): HeldSenderAnswer => (v.allowed ? { admit: true, level: v.level } : { admit: false });
  if (door === 'http') {
    const verdict = decideHttpPeerAdmission({ deps: rules.http, fingerprint, wireType: 'message' });
    if (verdict.admit) return verdict.level ? { admit: true, level: verdict.level } : { admit: true };
    return verdict.reason === 'no-trust-source' ? null : { admit: false };
  }
  if (door === 'local') {
    const mode = rules.localMode();
    if (!mode.enabled || mode.dryRun) return { admit: true };
  }
  if (door === 'relay-plain' && !isRelayUnknownSenderTrustEnforcing(rules.plainMode())) return { admit: true };
  const trust = rules.trustManager();
  if (!trust) return null;
  if (door === 'local') {
    const verdict = resolveLocalRouteTrust(trust, sender);
    return answer({ allowed: verdict.allowed, level: statedLocalTrustLevel(verdict.level) });
  }
  if (door === 'relay-plain') return answer(resolveRelayUnknownSenderTrust(trust, fingerprint, 'message'));
  return answer({
    allowed: trust.getAllowedOperationsByFingerprint(fingerprint).includes('message'),
    level: trust.getTrustLevelByFingerprint(fingerprint),
  });
}
