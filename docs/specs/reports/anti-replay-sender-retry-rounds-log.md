# anti-replay-sender-retry: rounds log

## Round 1 (2026-11-29 09:13 to 09:37 PT)

Inputs:
- Standards-Conformance Gate: ran (7 possible-violation flags).
- Internal reviewers: security+adversarial; integration+scale+decision-completeness+tests.
- Cross-model: codex-cli gpt-6.2-astra, verdict SERIOUS ISSUES.

Material findings and dispositions:
1. Forged 403 could make an executed request run twice (standards P20, cross-model) -> revision 2: the receiver signs the sequence refusal, bound to sender, nonce, body hash and sequence; the sender retries only on a verified signature.
2. A replay of an accepted request could earn a signed refusal (cross-model) -> the nonce check precedes the sequence check; nonces are persisted before the handler and kept 60 s (window 30 s). Pinned by tests.
3. A held refused request could run after a receiver restart (security) -> the receiver persists the refused nonce.
4. The CLI's own counter, and the server counter lagging the clock (security, integration) -> sequence = max(now, previous + 1).
5. build() returned signed headers while signRequest went private (integration, cross-model) -> the helper signs; build() returns the body.
6. The module-global key resolver did not cover the CLI (integration, cross-model) -> expectedPeer is passed per call.
7. Removing the public export (integration) -> signRequest stays exported and deprecated; an import scan enforces no bypass.
8. The WebSocket exclusion reason was wrong (integration) -> restated; under check in round 2.
9. The graduation check could not be run (cross-model, integration, standards) -> retry records with a correlation id on both sides; zero eligible counts as unmeasured.
10. Test gaps (integration) -> expanded section 3.

Edge findings taken:
- typed refusal code;
- the v2 branch is signed too;
- the refused body is cancelled;
- the handoff gets a 15 s timeout;
- the lease hedge skips the retry once a winner exists;
- poolPeerFetch adapter;
- desktop builder;
- the body hash uses one JSON.stringify;
- the cost claim is bound to the M5;
- the 1 KiB cap was dropped, since the signature removes the need to parse the body;
- the one-retry justification is a load bound;
- the live user-channel case was added to the maturation plan.

## Round 2 (2026-11-29 09:38 to 09:45 PT)

Inputs:
- Standards-Conformance Gate: ran (5 flags).
- Internal reviewer: verified the round 1 fixes and looked for new problems.
- Cross-model: codex-cli gpt-6.2-astra, verdict SERIOUS ISSUES.

Round 1 fixes: 8 of 9 verified closed in code. The WebSocket exclusion reason was false (the target checks the ticket only after machine auth).

Material findings and dispositions (revision 3):
1. Another process's burst or a corrected fast clock can leave the retry below the receiver's high mark (cross-model, standards, internal) -> the signed refusal carries lastSeen; the retry's sequence is nextMachineAuthSequence(lastSeen + 1), with a safe-integer check.
2. A failed nonce write must not produce a signed refusal (cross-model) -> appendFileSync completes or throws before signing; a throw sends the refusal unsigned. Tested.
3. The helper could not see the hedge winner or set a per-attempt timeout (cross-model) -> mayRetry and attemptTimeoutMs hooks. Tested.
4. The WebSocket stream gets a same-ticket retry within the handshake (internal) -> row 13 and frontloaded decision 5 changed.

Edge findings taken:
- an empty body is {} (Express 4 hashes "{}");
- the desktop rope walk becomes fetchImpl, keeping one signature across ropes;
- a whole-word token scan with fixtures for dynamic, namespace and re-export forms;
- a 30 s handoff attempt timeout, matching the other transports;
- the signing key falls back to loadSigningKey;
- a retry-error terminal event;
- message id on relay records;
- the number of retries is classified with its load-bound basis.

## Round 3 (2026-11-29 09:46 to 09:50 PT)

Inputs:
- Internal reviewer: verified the round 2 fixes in code.
- Cross-model: codex-cli gpt-6.2-astra, verdict SERIOUS ISSUES.

Material findings and dispositions (revision 4):
1. A peer-supplied lastSeen could push the process-wide counter near MAX_SAFE_INTEGER and break sends to every peer (internal and cross-model) -> the floor is used only if lastSeen <= now + 60 s; otherwise no retry, recorded as lastseen-out-of-range. Tested with a second peer.
2. The durability guarantee was undefined (cross-model) -> defined against a server process restart (within the 30 s window); a host crash outlasts the window, so held requests are refused on their timestamp. The accepted-nonce write is unchanged and rests on the same reasoning.
3. A bodyless fetch could not be represented (cross-model) -> the helper is POST only; every migrated sender uses POST.

Edge findings taken:
- the desktop rope walk gets an absolute deadlineAt and the helper's signal, and returns .response;
- the WebSocket redial removes the first socket's listeners, destroys the refused request, re-points pendingEntry and uses the remaining handshake time;
- the hedge uses its controller signal (hasWinner does not exist);
- the snapshot race and same-millisecond allocation are stated as residual, and the fall in refusals is a hypothesis.

## Round 4 (2026-11-29 09:49 to 09:51 PT)

Inputs:
- Standards-Conformance Gate: ran (5 flags).
- Internal reviewer: verified the round 3 fixes. 0 material findings against revision 4.
- Cross-model: codex-cli gpt-6.2-astra, verdict SERIOUS ISSUES.

Material findings and dispositions (revision 5):
1. A floor applied to the process-wide counter leaked one peer's high mark into sends to other peers, even inside the 60 s bound (cross-model, standards) -> per-destination floors: a peer's signed lastSeen sets only peerFloor[that peer]; the shared counter is never raised by a peer value. The 60 s bound is no longer needed (which also removes the "large backward clock correction" edge); a safe-integer bound remains. Tested with two peers and two processes.
2. Durability rested on a timing assumption (cross-model, standards) -> the refused nonce is appendFileSync plus fsyncSync before signing. Accepted nonces are unchanged; a fast host crash can forget one, but that pre-existing property is never turned into a signed refusal (the high mark restarts empty too), so the retry adds no double-execution path.
3. A correct out-of-range refusal could fail graduation (cross-model) -> a refusal-verified event is followed by exactly one of retried, lastseen-out-of-range or skipped-aborted.

Precision findings taken:
- the rollout measures sequence refusals per signed request by reason code, not raw counts;
- the retention comparison is stated as 60 s against 30 + 30 s;
- the supervisor's 5 s restart shows the refused-nonce write is necessary;
- the ws relay calls its own fail() on non-retry paths once it listens for unexpected-response.

Standards flags judged not design-changing:
- one-retry ceiling: a load bound, classified with its basis;
- 30 s handoff timeout: a new bound where none existed, matching the other transports, and the handlers are synchronous;
- the token scan may reject a comment: a false positive only, caught at commit.

## Round 5 (2026-11-29 09:51 to 09:53 PT)

Inputs:
- Internal reviewer: verified per-destination floors against every sender.
- Cross-model: codex-cli gpt-6.2-astra, verdict SERIOUS ISSUES.

Material findings and dispositions (revisions 6 and 7):
1. An accepted nonce lost in a fast host crash could earn a signed refusal once traffic refills the high mark (cross-model) -> a startup grace: no signed sequence refusal for 60 s after the process starts (monotonic clock), which covers the timestamp window in both directions. Tested, including a recovery case.
2. The new 30 s handoff timeout could create an unknown outcome (cross-model) -> dropped; the handoff keeps its no-timeout behavior and only gains the retry.
3. The WebSocket relay does not know its target machine or key (internal) -> consumeTicket returns machineId; the relay gets a registry key lookup.

Edge and precision findings taken:
- peer floors expire after 10 minutes without renewal;
- the flush is open, write, fsyncSync, close;
- the macOS fsync and power-loss limit is stated, relying on reboot time beyond the 60 s validity;
- the fsync cost is measured in the drill, not assumed;
- the CLI drill checks recovery and reports first-attempt refusals separately.

## Round 6 (2026-11-29 09:53 to 09:55 PT), the final round (Tier 2 cap)

Inputs:
- Internal reviewer: 0 material findings against revision 7; all round 5 fixes verified in code.
- Cross-model: codex-cli gpt-6.2-astra, verdict SERIOUS ISSUES.

Material findings and dispositions (revision 8):
1. The startup grace used the monotonic clock while validity uses wall time; a clock set backwards across a restart could reopen the window (cross-model; the internal reviewer named the same case as residual) -> the grace also requires the wall clock to be 60 s past the newest pre-restart record (the newest surviving nonce entry or the process start). Tested with independent clocks.
2. A failed retry preparation had no outcome (cross-model) -> the retry is prepared before the first body is cancelled; on a throw, the original response returns untouched with retried false and a retry-prepare-failed record. Tested.

Precision findings taken:
- the CLI lag is stated in sequence steps (3.24 million), not as an hour;
- the fall in refusals is a hypothesis about drift-caused refusals;
- grace-withheld refusals are logged with their own reason;
- floor expiry costs about one extra refusal per peer every 10 minutes.
