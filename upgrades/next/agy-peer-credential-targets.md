# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Antigravity's calls to the agent's own other machines now meet the same credential address rules as the rest of the server. Spec: `docs/specs/agy-peer-credential-targets.md`.

- The new `src/providers/adapters/antigravity-cli/peerTargets.ts` chooses where those calls go: the mesh resolver's machines when it returns any; otherwise only the last-known addresses that `isPeerUrlAllowedForCredentials` accepts. `src/commands/antigravityWiring.ts` uses one selection function for all three call kinds.
- A refused address is reported: one warning per machine, reason and source for each incident, naming the machine id and the guard's reason, never the address or the token.
- A failed read of the machine list is its own outcome, never treated as "no other machines".
- Token-carrying requests (peer quota readings, wall notices, the credit-verification handshake and the internal Gemini day counts) no longer follow redirects. The handshake reads a status before its body: a redirect counts as an unreachable holder, and "not held here" counts only on a success answer.

## What to Tell Your User

For most setups nothing changes. When Antigravity checks your other machines, it now uses the same address safety rules as everything else. If one of your machines can only be reached at an address those rules refuse, a paid Antigravity run that needs that machine's confirmation now waits instead of going ahead, and the agent's log names that machine.

## Summary of New Capabilities

None. This tightens where an existing feature sends the agent's credentials, and makes a refusal visible.

## Evidence

`tests/unit/agy-peer-targets.test.ts` covers target selection, refusal reporting, discovery failure, the handshake's status handling and its admission outcomes, and real local sockets: a redirect is not followed, a refused address gets no request, and baseline cases show the old behaviour on the same fixtures.
