- **Harm:** If the standby accepted a batch but its reply was lost, a retry could include newer lines under the same number. The standby could discard those lines as a repeat while the sender counted them as delivered. This was found by reading the code. No loss in use was confirmed.
- **Smallest change:** Keep one pending batch per conversation in memory. Retry its exact text and advance only to the saved position and version after acknowledgment.
- **Left out on purpose:** The receiver, signatures, size limit, retry delays and warning about an outdated copy stay unchanged.

# Side-Effects Review — Group: messages added during a retry reach the standby copy

**Version / slug:** `group-standby-retries-keep-the-same-lines`

**Change class:** correction — corrects: observed: the sender could mark new lines delivered on a repeat of an earlier batch. — surface: copying messages to a standby.

## Summary of the change

The sender can tell which lines an acknowledgment covers.

## Composition

The single member is upgrades/side-effects/standby-retries-keep-the-same-lines.md, with its plain record upgrades/side-effects/standby-retries-keep-the-same-lines.eli16.md and its release fragment upgrades/next/standby-retries-keep-the-same-lines.md.

## Decision-point inventory

If the history changes underneath a retry, the sender finishes that batch first. The existing rule then sends the rewritten tail. Earlier history already held by the receiver is not erased.

## 1. Over-block

Unchanged conversations still skip work. A pending retry takes precedence over the version check.

## 2. Under-block

The stored position covers the original history, even when the size limit kept only its latest lines. The size limit still applies to each send.

## 3. Level-of-abstraction fit

Simplest sound route: One extra copy of the conversation text is held until success. No new file is written.

## Framework generality

One batch number must keep the same text across attempts.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The transport still accepts success from any reachable peer. This does not guarantee that every peer received the copy.

## 6. External surfaces

The existing warning about an outdated copy remains. No new notice appears.

## 7. Multi-machine posture

This change runs on the machine sending the copy. The receiving machine needs no change.

## 8. Rollback cost

Reverting restores the earlier retry behavior. There is no stored format to convert.

## Conclusion

The sender advances only over the batch that received an acknowledgment. Compare each repeated batch with the first attempt and read the final lines in the receiving buffer.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Check repeated batch numbers and compare the final receiving buffer with the expected lines.

## Evidence pointers

tests/unit/LiveTailSource.test.ts. Compare each repeated batch with the first attempt and read the final lines in the receiving buffer.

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

## Second-pass review

**Reviewer:** No Security Stalls. Source PASS on 8ce3810ec4b9b61f1eda574339ef1caf04ecd09d against 3d740bef8e6a9c90520d7ceab95c79a93430e07a. The reviewer checked the sender, transport, receiver and server wiring. A repeated number retains the same lines. The forced pass attempts the newer lines after acknowledgment. The log count cannot distinguish a lost reply from a failed delivery. Test results are recorded separately.
