# Convergence Report — Retry once after an out-of-order anti-replay refusal (CMT-103)

## Cross-model review: codex-cli:gpt-6.2-astra

The GPT reviewer read every round (1 to 6) through the agent's own codex login. Each round it answered SERIOUS ISSUES, and each round fewer and narrower design points remained. Every one was taken into the spec (see Iteration Summary). Its round 6 points were taken in revision 8.

## ELI10 Overview

Echo's computers send each other signed requests that carry a number that goes up each time. The receiver turns away any number lower than the last one it accepted. Requests sometimes arrive out of order, and a second program on the same computer counted from its own start, so real requests were turned away (about 1,300 a day), and some messages were lost.

The fix has three parts. Every program now counts close to the current time. When the receiver turns a request away only for its number, it signs a note saying so and writes the request down as used. The sender then tries once more, but only if the note is genuine and names exactly the request it sent. The receiver accepts nothing new.

## Original vs Converged

- **Retry trigger.** Round 1 matched the refusal text in the 403 body. Converged: a receiver-signed refusal bound to the sender, nonce, body hash and sequence, because the body text can be forged on the plain-HTTP LAN path.
- **Receiver.** Round 1 left it unchanged. Converged, with two changes, both stricter and neither looser:
  - it signs the sequence refusal;
  - it records the refused nonce as used (flushed to disk) before signing, and signs nothing during a startup grace.
- **Sequence numbers.** Round 1 left them as they were. Converged: the shared counter is `max(now, previous + 1)`, and a peer's signed high mark sets a floor for that peer only, expiring after 10 minutes.
- **Senders.** Round 1 excluded the WebSocket stream and had build() return signed headers. Converged: every sender, including the WebSocket stream with a same-ticket redial, goes through one helper. The helper signs every attempt itself and takes the peer key per call.
- **Exports.** Round 1 made `signRequest` private. Converged: it stays exported (it is a published API) and is deprecated, with a whole-word token scan enforcing no bypass.
- **Handoff.** A 30 s timeout was proposed in revision 3. Converged: dropped, keeping today's no-timeout behavior, because a timeout could create an unknown outcome.
- **Observability.** Round 1 had counters with no route. Converged: per-machine retry records with a refused-nonce correlation id and terminal events, plus message ids for relays.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| R1 | all (2 internal, codex) | 10 | — | signed refusal; refused nonce persisted; sequence = max(now, prev+1); helper signs; expectedPeer per call; export kept; records |
| R2 | all | 4 | — | lastSeen in the signed refusal; failed persist means unsigned; mayRetry and attemptTimeoutMs hooks; WebSocket same-ticket retry |
| R3 | internal, codex | 3 | — | lastSeen bounded; durability defined; POST only |
| R4 | codex (internal 0) | 3 | — | per-destination floors; fsync before signing; refusal-verified terminal events |
| R5 | codex, internal | 3 | — | startup grace; handoff timeout dropped; WebSocket relay learns its peer id and key |
| R6 (cap) | codex (internal 0) | 2 | 1 residual (below) | grace also waits on the wall clock; retry prepared before the first body is released |

Standards-Conformance Gate, per round:
- R1: ran (7 flags).
- R2: ran (5 flags).
- R3: not run separately; revision 4 was checked in R4.
- R4: ran (5 flags).
- R5 and R6: covered by the final check on revision 8, which ran with 5 flags (dispositions below).

The full per-round catalog is in `docs/specs/reports/anti-replay-sender-retry-rounds-log.md`.

## Proportion

The change is Tier 2: machine authentication is a security surface, and the receiver gains a signing output. It used all six rounds. The design findings shrank each round (10, 4, 3, 3, 3, 2), and the two internal rounds on revisions 4 and 7 found nothing design-level. The effort matched the surface: round 1's simple design would have let a forged refusal make a request run twice.

## Left behind

These are recorded with their dispositions and are not iterated on.

- **Residual: fast host crash, a clock set backwards, and a held request together.** Suppose an accepted nonce was lost in an unflushed write just before a host crash, and the newest surviving nonce entry is older than that acceptance. A clock set backwards could then let the held copy pass the timestamp check after the grace ends. This needs four things at once:
  - a host crash within seconds of the acceptance;
  - a reboot inside about a minute;
  - the wall clock coming back behind;
  - an on-path party holding the exact request.

  The same state already lets that held request be *accepted directly* today, which is worse, so the retry adds no new exposure. Closing it fully would mean flushing every accepted nonce on the request path, a separate performance decision.
- **Standards-check threshold judgments (final check, 5 flags):**
  - The one-retry ceiling is a load bound, classified with its basis in the decision table, and the records measure whether a second retry would ever have helped.
  - The 10-minute floor expiry costs at most one extra refusal per peer every 10 minutes.
  - The safe-integer headroom (2^32) keeps the counter far from the representable limit; it rejects only absurd values.
  - The token scan can reject a comment, a false positive caught at commit.
  - The crash-and-clock residual is the one above.
- **Removing the public `signRequest` export** is a separate major-version decision.

## Full Findings Catalog

See `docs/specs/reports/anti-replay-sender-retry-rounds-log.md`, which lists every round, reviewer, finding and disposition.

## Experience fit

There is no person-facing screen. The intended outcome comes from Machine Stewardship's report (8e464dae) and the Chief of Staff's assignment (f72179a2): messages and machine requests between Echo's machines should stop being lost to out-of-order refusals, without loosening what a receiver accepts. The converged design delivers that:
- the cross-process drift that kept a whole machine refused is removed;
- each remaining out-of-order refusal gets one safe retry;
- the user-channel drill sends a real message from session to session through the delay before release.

No approval or trust surface for a person is added.

## Convergence verdict

Converged at the six-round cap. The two round 6 design points were taken in revision 8, and the internal reviewer found no design-level problem in revision 7. No design finding is open. One residual risk is recorded with its reasoning, and the standards-check items are threshold judgments with written dispositions. The spec is ready for approval, and Identity and Security Levels reviews the PR as owner of machine authentication.
