# Side-Effects Review — Conversations graph honours the operator's https allowlist; a locally refused route is unavailable

**Version / slug:** `graph-peer-url-allowlist`
**Date:** `2026-11-29`
**Author:** `echo (Telegram Parity, Chief of Staff f49a3898 / 7dcb5963)`
**Second-pass reviewer:** `independent read-only reviewer subagent (see the Second-pass review section)`

## Summary of the change

Tier 2: it touches credential egress and custody planning. Spec: docs/specs/graph-peer-url-allowlist.md, converged in 6 rounds and approved. The change touches about 7 files with roughly 60 lines of source; the rest is tests.

- `src/server/ConversationGraphDefault.ts`:
  - New option `peerUrlAllowlist`, passed to the guard in `peerRaw` and into `ConversationGraphReplicationRuntime.open`.
  - `peerRaw`: a URL refused by the guard no longer sets `refusal`. The call ends with `GraphPeerPolicyBlocked` when no candidate produced an observed response and at least one was refused locally. It ends with `GraphPeerNoCandidates` when the resolver gave no candidate. Both carry the existing message `graph-bootstrap-peer-unavailable`.
  - `synchronizeFrontiers` returns a per-machine outcome. It never writes a durable row for those two errors, on the first call or a later page, and it reports `graph-peer-frontier-peer-unavailable` for policy-blocked.
  - `assertMemberLossPlanningFresh(removed)` refuses `graph-loss-planning-route-not-allowed` when any probed machine was policy-blocked, and `graph-loss-planning-target-unprobed` when a removal target has no result or no candidate.
  - New helper `graphPeerUrlAllowlist(config)`. Two codes added to `GRAPH_DEFAULT_ERROR_CODES`.
- `src/server/ConversationGraphReplicationRuntime.ts`: option `peerUrlAllowlist`, passed to the guard in `request`.
- `src/server/GraphOwnerMemberLossPlanning.ts`: passes the removed ids.
- `src/commands/server.ts`: wires the helper.

Effort: 6 spec rounds (at the Tier 2 cap) and 1 build pass. That is heavy for the code size, and most rounds went into the planning check and the separated recovery question.

## Decision-point inventory

- Credential URL guard for graph peer calls — **pass-through** — the existing guard, now given the operator list that most other callers already pass.
- Custody call outcome (unverified vs unavailable) — **modify** — a locally refused URL is no longer an unverified answer.
- Member-loss planning freshness — **modify** — keeps today's refusal for a policy-hidden machine, now from the current probe rather than a durable row. Adds `target-unprobed`.

---

## 1. Over-block

- Planning refuses while any probed machine is policy-blocked, including a machine that is kept. That matches today, where any historical member's row blocks.
- A removal target with no candidate URL is refused as unprobed. A machine whose registry entry lost every endpoint cannot be removed until a route exists. That is deliberate: nothing was tried, so it cannot be judged lost.
- No other new refusal.

## 2. Under-block

- A machine reachable only through routes that time out still counts as unavailable and can be declared lost with the owner's approval. That is the existing member-loss premise and is unchanged.
- Rows already written by a local refusal before this change are not cleared. They clear on the first verified observation, as today.
- The six non-graph callers that omit the list are unchanged (one consistency pull request of their own by 2026-12-04, tracked as CMT-099).

## 3. Level-of-abstraction fit

The guard stays the single credential check. The graph only passes it the same operator list the other callers pass. Outcome classification stays in `peerRaw`, where the request is or is not sent, and the planning gate stays in the planning freshness method that already ran the probe. No new layer is added.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md.
- The guard's suffix check is the existing invariant authority for credential egress, unchanged.
- The planning refusal is a deterministic, fact-based floor: a URL was refused locally and nothing answered. It only adds refusals, never grants. The owner's member-loss approval remains the authority for every real loss.
- No brittle check gains new blocking authority. The part-two change removes a sticky block and puts back a narrower, non-durable one that is decided per call.

## 5. Interactions

- **Bootstrap discovery** (`:240`) already treats `response-unverified` and unavailable alike. The new errors keep the unavailable message, so discovery is unchanged.
- **Source-session status poll** (`:329`): a locally refused route now retries until the existing give-up limit, instead of failing fast. That is bounded.
- **Degradation reporting:** policy-blocked reports a new reason, `graph-peer-frontier-peer-unavailable`, and others keep `graph-peer-frontier-unverified`. The #4104 report throttle keys on the code, so the two are throttled separately.
- **The boot restore code list test** reads every thrown `graph-*` code. The two new planning codes are added to the set.
- **The unreliable `graph-default-peers` test** is owned by Scaling (10eccda6). It asserts on negative role evidence, and this change does not alter that path's codes for contacted peers.

## 6. External surfaces

- With the list set on a machine, graph calls send a signed packet (custody) or the graph's bearer token (replication) over https to any host under the listed suffixes. Nothing binds a registry identity to its advertised hostname, so every device on our tailnet is trusted with the graph token. This is stated in the spec and is the Chief of Staff's boundary. Tested with a wrong host under the suffix (it receives the bearer).
- A machine that already has a list starts using it for graph calls at the update. Each paired machine's list is recorded in the pull request before merge (the M5's is empty).

## 7. Multi-machine posture

- `multiMachine.peerUrlAllowlist` is an existing per-machine key (machine-local-justification: operator-ratified-exception ref=37ac75341). It is set only on the Studio, the one machine that needs it.
- Refusal rows are per-publication signed state on the observing machine, unchanged. The change only stops writing one class of them.
- The planning probe is per call and stores nothing.

## 8. Rollback cost

- Part one: restore the Studio's recorded list (edit plus restart), or revert the commit.
- Part two: revert the commit. No data migration, and no rows are written or removed by this change.

## Tests

- Unit (run on the M5, both files whole): `tests/unit/graph-peer-url-allowlist-wiring.test.ts` (helper behaviour, an existing distinct suffix, wiring, guard, planning aggregation: kept-machine policy-blocked, unprobed, no candidates, pass) and `tests/unit/conversation-graph-default-report-throttle.test.ts` (code list). 15 of 15 pass, and tsc is clean.
- Integration (run on the Studio, because the M5 runs no integration by hand): `tests/integration/graph-peer-credential-guard.test.ts` (custody and replication, our tailnet only, a wrong host under the suffix gets the bearer; the test host refuses with 403, so a proof failure itself is not exercised) and `tests/integration/graph-peer-policy-blocked-planning.test.ts` (all refused, refused plus dead in both orders, no candidates, transport-only control, refused plus 500 writes a row, refused plus boot-marked 503 in both orders), plus the existing planning and refusal files whole.
- Honest limit: the fixture has two machines, so "removing A while kept B is policy-blocked" is proven by the unit aggregation test, not end to end.
- Honest limits after the second pass:
  - `server.ts` wiring is still a source-text check. The helper it calls (`graphPeerUrlAllowlist`) is tested by behaviour, including a pre-existing distinct suffix.
  - The replication case sets the option on the fixture's options object after `open()`, so the graph-to-runtime hand-off is covered by the source check in the wiring test, not by behaviour.
  - Planning as the first action after a restart and a cold baseline still failing `cold-unverified` are not separately tested. Planning stores nothing between calls, so a restart cannot change its input, and the cold-baseline path is unchanged code.

## Second-pass review

**Reviewer:** independent second-pass subagent (Claude Opus 5.5), fresh context, 2026-11-29

Concur with the review. Two rounds: my first pass found two must-fix problems, and the author fixed both. I checked the fixes below.

Fixes verified:

1. **Self-removal and execution after the Native step.** `assertMemberLossPlanningFresh` (src/server/ConversationGraphDefault.ts:308) now checks unprobed targets only among `roster()` minus the local machine. Removing the local machine therefore reaches planning's `member-loss-plan-roster-invalid` again (GraphOwnerMemberLossPlanning.ts:21; tests/integration/graph-owner-member-loss-planning.test.ts:18). A target the Native step already revoked is outside `roster()` and passes this check, so execution and resume (GraphOwnerMemberLossExecution.ts:73) are no longer refused. A survivor that was policy-blocked can still refuse, as intended. Execution allows only one survivor (the local machine), so that case cannot arise during execution. New unit cases cover both paths, and the unit file passes 8 of 8 here.
2. **`beginProbe` throw.** The machine is recorded only when `probing||contacted` is set, so a machine that was never probed stays out of the map. `no-candidates` now reports `graph-peer-frontier-peer-unavailable`.
3. **New integration cases.** The test asserts the reported reason with a spy on the real `report`, and the reason `graph-peer-frontier-unverified` does not appear. It also covers a refused route beside a live allowed one, where planning returns a plan. I did not run it (machine policy).

Earlier checks, unchanged by the fix:
- The policy-blocked rule in `peerRaw` (:357-360) is correct on every branch: boot-marked 503, non-OK answer, missing body, proof failure after `receivedOK`, URL with credentials, and transport error.
- The replication option reaches `request()` through `open()` and the constructor.
- No fixture is over-blocked, because they use private or loopback http and the guard accepts both.
- No brittle check holds new authority: target-unprobed is now limited to the machines this call actually set out to probe.

Remaining notes (not must-fix):
- The server.ts wiring is still a source-text check, and the replication test sets the option on the fixture's options object. Both are disclosed in the Tests section above. A behaviour test that builds the graph from a config object would close this.
- Planning after a restart and the cold baseline are not tested separately. The stated reasons hold: planning stores nothing between calls, and the cold-baseline code is untouched.
- The replication "fails proof" case is a 403 that only checks that the call throws. It documents that the bearer reaches any host under our tailnet suffix, not that proof fails.
- The two integration files that cover the must-fix paths (graph-owner-member-loss-planning and the member-loss execution and surface files) should run whole on the exact head before merge.
