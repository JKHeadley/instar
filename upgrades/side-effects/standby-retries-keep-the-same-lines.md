# Messages added during a retry reach the standby copy: side effects

**Change class:** correction — corrects: observed: the sender could mark new lines delivered on a repeat of an earlier batch. — surface: copying messages to a standby.

Tier 1. Runtime file: src/core/LiveTailSource.ts. Test file: tests/unit/LiveTailSource.test.ts.

- **Harm removed.** If the standby accepted a batch but its reply was lost, a retry could include newer lines under the same number. The standby could discard those lines as a repeat while the sender counted them as delivered. This was found by reading the code. No loss in use was confirmed.
- **Smallest change.** Keep one pending batch per conversation in memory. Retry its exact text and advance only to the saved position and version after acknowledgment.
- **Left out on purpose.** The receiver, signatures, size limit, retry delays and warning about an outdated copy stay unchanged.
- **Over-block and under-block.** A forced handoff checks for newer lines once after the retry succeeds. A normal pass leaves them for the next pass.
- **Failure.** While an attempt fails, the last confirmed position stays put. The pending batch stays in memory and does not survive a restart.
- **Does the server wait?** The existing delay between attempts still applies. A handoff still bypasses that delay.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This change runs on the machine sending the copy. The receiving machine needs no change.
- **External surfaces.** The existing warning about an outdated copy remains. No new notice appears.
- **Rollback.** Reverting restores the earlier retry behavior. There is no stored format to convert.

## Seen before

- **Searched:** how the sender chooses lines, how the receiver treats a repeated number and how a handoff forces a last pass.
- **Found:** the sender could change the text without changing the number.
- **Changed:** finish the previous batch before assigning the next number.

## Constitution check

One completed run on 26 December 2026 at 11:02 Pacific checked 113 standards. The result was four possible concerns. All four are answered below.

- **Rule 26.** The position is a cursor into the source. It does not certify that the receiver retained every earlier line. The cap case checks that only the original capped suffix repeats and that the new text follows separately.
- **Rule 57.** This is a bounded recent copy. The existing size limit favors the newest lines, so an oversized update can omit older lines. Splitting an entire backlog would change that policy and increase the work per pass. This correction preserves the limit.
- **Purpose Rule 2.** Restart discards the pending batch and the earlier sequence and cursor together. The next active pass starts again from the current history under the existing restart rules. It cannot recover lines that have already disappeared from that history. The stale notice reports prolonged failure while running. It cannot detect every loss across restart.
- **Rule 116.** The simplest robust route is to keep one outstanding batch per topic in the sender. Rebuilding it risks changing its meaning. A second queue would require additional retention and recovery rules. Waiting to advance until the same batch succeeds leaves the next suffix eligible. A handoff gets one additional attempt for that suffix. Both sends respect the existing cap.

## Framework generality

One batch number must keep the same text across attempts.
