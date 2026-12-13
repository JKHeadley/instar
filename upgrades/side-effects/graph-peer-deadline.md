# Side-Effects Review — graph test peer calls tolerate a loaded machine

**Version / slug:** `graph-peer-deadline`

**Change class:** correction — corrects: observed: the Studio main check on a53ed93f (12 Dec 2026 11:50 PT) failed 8 integration tests in 5 files; six threw graph-peer-unavailable or graph-bootstrap-peer-unavailable because the fixed 5 s per-address peer call to an in-process test peer ran out under load 68 s after an install, while the same head passed on the second machine — surface: the graph replication test fixture's peer-call deadline

Ladder rung: failed full runs.

## Summary of the change

- `src/server/ConversationGraphReplicationRuntime.ts`: adds an optional `peerRequestTimeoutMs` runtime option and `GRAPH_PEER_REQUEST_TIMEOUT_MS = 5000`. `request()` uses the option, falling back to 5000. Production never sets it, so its behaviour is byte-for-byte the same.
- `src/server/ConversationGraphDefault.ts`: the bootstrap peer call (`peerRaw`) uses the same option from its native deps, again falling back to 5000.
- `tests/helpers/conversation-graph-runtime.ts`: the shared fixture passes `GRAPH_FIXTURE_PEER_REQUEST_TIMEOUT_MS = 30_000` by default. A test can pass its own value. The option is taken out before the rest of the options reach the witness enrollment.
- `tests/integration/graph-peer-replay-coalesce.test.ts`: its cases are about the production 5 s deadline, so they pass it explicitly. A new case shows that under the fixture deadline a 6.5 s peer answers on the first address.

The fixture reaches the bootstrap path too: `graph-default-planned-transition.ts` hands the fixture's options to `ConversationGraphDefault` as its native deps.

Also in this car, by the Chief's 12:02 ruling, two test-only lines that make the next failure name its cause:
- `tests/integration/passkey-cold-proof-fixture.test.ts`: before the full match, the outcome/reason pair is checked with the proof's own log as the message. On a53ed93f this test failed as `unknown` and the reason was not kept.
- `tests/integration/conversation-groups-phone.test.ts`: the Accept status check carries the response body, so a 202 `working` names the step and the machines it waited on.
Neither changes what the tests accept. The 15 s Accept budget is not lengthened unless the screen shows this fix did not cure the 202.

Harm prevented: a busy test machine reading as an unavailable peer, which turns a main check red with no defect and holds every merge behind it.

## Look-back
Red main checks since Sat 6 Dec 2026 00:00 PT: 10. This class explains 1 for certain (a53ed93f: 6 of its 8 failures). One more is likely: adc2966c at 23:12 on 10 Dec, a single failure in conversation-graph-replication-contexts, a fixture user. Its failure message was not kept where I could read it, so that one is unverified. The other 8 are other causes: lint (2), e2e (2), unit (2), lane report or exit (2).

## Decision points
- **Tests only, not production:** production's 5 s per address, tried across every resolver address, is the real transport bound. Nothing shows production needs more, and a longer production wait would slow a real fail-over. Only the fixture, whose peers share the test process, changes.
- **30 s:** six times production, below the graph tests' 120-180 s per-test timeouts, and well above the slowest peer call a loaded run has needed.
- **A dead peer still fails fast:** a stopped listener refuses the connection at once. Only a peer that is connected and slow waits longer.

## Self-action
unbounded-self-action: not applicable. No new action; a test deadline only.

## Signal vs authority
No change.

## Multi-machine posture
Production unchanged. Test-only effect.

## Rollback cost
Revert the commit. No state, schema or config.

## Seen before

Searched: graph-peer-unavailable | fixed 5 s peer call | graph-peer-replay-coalesce (this week's red main checks, my class table, the replay-coalesce change)
Found: the replay-coalesce change (the second copy of a slow request through another address gets the first copy's answer); the 10 Dec red on conversation-graph-replication-contexts
Differs: that change made a slow peer survive the 5 s deadline in production by coalescing copies. This change stops the tests' in-process peers from hitting the deadline at all under load.

## Screen 779 (12 Dec 2026, 12:57 PT): fixed-wait ratchet

The screen was red on tests/unit/test-fixed-wait-ratchet.test.ts only. The new case's simulated slow peer waits 6.5 s inside its handler, which the ratchet counts as a fixed wait. It is the slow peer being simulated, not a wait for work to finish: the test awaits the peer's answer, not the clock. That line now carries the ratchet's own `fixed-wait-ok:` marker with that reason, so the file's count is back at its baseline. No other change; the reviewed code is unchanged.

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line), an independent session that wrote none of this change, 12 Dec 2026 12:01 PT: CONCUR on exact tree 37d259f5.

> Both production call sites retain the 5000 ms default, with no non-test writer of the override. Fixture-only 30 s is per address; the explicit two-address regression fits within 120 s, and coalescing keeps the 5 s behavior explicitly. The grep of fixture users found no additional fixed 5 s assertion. A hung multi-address path still has the enclosing test deadline. Diff check clean; no runtime tests run by me.

Scaling the Test Line, 12:05 PT, on the two diagnostic lines (exact tree fc68c733): "CONCUR on exact test-only delta fc68c733: the passkey outcome/reason repeats existing requirements, and the phone-route status predicate remains 200; the added fixture context aids diagnosis. Diff check clean; screen 778 remains the runtime check."
