- **Harm:** An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.
- **Smallest change:** Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.
- **Left out on purpose:** The rules about who may change a card and all checks for other records stay the same. A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.

# Side-Effects Review — Group: let an agent withdraw its own card while another computer sleeps

**Version / slug:** `group-work-card-reader-report`

**Change class:** correction — corrects: observed: An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change. — surface: On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns.

## Summary of the change

An agent can take back or restore its own Work Board card while another computer that supports the change is asleep.

## Composition

The single member is upgrades/side-effects/work-card-reader-report.md, with its plain record upgrades/side-effects/work-card-reader-report.eli16.md and its release fragment upgrades/next/work-card-reader-report.md.

## Decision-point inventory

- Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.
- A version from another pairing cannot establish support. An actual report always takes priority over the version.
- If the list cannot be read or the evidence is missing, the card stays as it was.

## 1. Over-block

A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.

## 2. Under-block

If the list cannot be read or the evidence is missing, the card stays as it was.

## 3. Level-of-abstraction fit

Simplest sound route: A version from another pairing cannot establish support. An actual report always takes priority over the version.

## Framework generality

Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.

## 4. Signal and authority

A version from another pairing cannot establish support. An actual report always takes priority over the version. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The existing Work Board rules still determine whether this agent may change this card.

## 5. Interactions

The rules about who may change a card and all checks for other records stay the same.

## 6. External surfaces

On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns.

## 7. Multi-machine posture

Version 1.3.2216 first included this reader. The existing machine registry remembers the last direct version for this pairing.

## 8. Rollback cost

Revert the change to the reader check. The records and stored versions require no migration.

## Conclusion

On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns. The tests cover an hour asleep, eight days away, the seven-day boundary, a returning old reader, a server restart, a changed pairing and an unreadable registry.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The Work Board reads the registry again on each withdrawal or restoration.

## Evidence pointers

tests/e2e/agent-work-cards-alive.test.ts, tests/unit/work-card-agent-withdraw.test.ts. The tests cover an hour asleep, eight days away, the seven-day boundary, a returning old reader, a server restart, a changed pairing and an unreadable registry.

## Seen before

An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.

## Constitution check

The review of the clarified description on 30 December 2026 at 13:31 Pacific checked 113 standards and raised one question about the age of a report.

The example raised in both readings is a computer with a working reader that sleeps for eight days. The proposed check accepts that report. The fifteen-minute refusal is removed. Only a report that lacks support blocks the action through day seven. An older reader can reject a new record and stop copying later changes. The same seven-day limit is already used for computer rows and document decisions. A direct report from a returning computer takes priority. After a restart the server cannot infer support from an old version and waits for a report instead.

## Second-pass review

**Reviewer:** Jobs and Projects

**Verdict:** PASS on code and meaning

The first review identified a problem after a server restart. Capability reports are held in memory. The reviewer checked the second revision and verified that version 1.3.2216 was the first release with the reader. The test uses the machine registry and a temporary evidence store. The reviewer read the changes and left test execution to the build team.
