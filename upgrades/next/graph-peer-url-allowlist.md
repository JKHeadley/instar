# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The Conversations graph now uses the operator's extra trusted https addresses (`multiMachine.peerUrlAllowlist`), the same list most other machine-to-machine calls already use. That applies both when it reads another machine's signed records and when it sends updates, which carry its access token. Before, both calls ignored the list, so a machine whose only acceptable route was an allowed https address (for example a Tailscale https name on the owner's own tailnet) could not be reached by Conversations at all.

When every route to a machine is refused by this machine's own rule, so nothing is sent, the graph now treats that machine as unavailable, like one that is switched off. Before, it wrote a permanent "reachable but unverified" record that could never clear for a machine that cannot be reached, and that blocked signing for good. A real bad answer from a machine still writes that record, exactly as before.

The member-loss planning step still refuses while our own rule hides any machine it checked (`graph-loss-planning-route-not-allowed`), or when a machine being removed was not probed at all (`graph-loss-planning-target-unprobed`). Planning now decides on the probe it has just run, instead of on a stored record.

## What to Tell Your User

Nothing changes until a trusted https address is set for a machine. Once it is, conversation sync can reach a machine over that address. A machine that your own settings keep me from reaching no longer leaves sync stuck for good, and it is never declared lost by mistake while that is the reason.

## Summary of New Capabilities

`ConversationGraphDefault` and `ConversationGraphReplicationRuntime` honour `multiMachine.peerUrlAllowlist` (read per call from the loaded config; the key is file-only, so a change needs a restart). New errors `GraphPeerPolicyBlocked` and `GraphPeerNoCandidates` (both with the existing message `graph-bootstrap-peer-unavailable`), degradation reason `graph-peer-frontier-peer-unavailable`, and planning refusals `graph-loss-planning-route-not-allowed` and `graph-loss-planning-target-unprobed`.

## Evidence

On 2026-11-29 the Studio logged `graph-peer-call-url-not-allowed` for the M5 (8 lines). The M5's only route the guard could accept from the Studio was `https://sagemind-m5pro.tail064b16.ts.net:8443`, which no built-in suffix covers. The graph's calls passed no operator list (src/server/ConversationGraphDefault.ts peerRaw, src/server/ConversationGraphReplicationRuntime.ts request). A local refusal set `refusal = 'response-unverified'`, and that became a durable row through `noteUnverifiedPeer`. Tests: tests/integration/graph-peer-credential-guard.test.ts (both calls, our tailnet only, a wrong host under the suffix), tests/integration/graph-peer-policy-blocked-planning.test.ts (all refused, mixed, no candidates, a 500, a boot-marked 503), and tests/unit/graph-peer-url-allowlist-wiring.test.ts.
