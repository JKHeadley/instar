# Let an agent withdraw its own card while another computer sleeps: side effects

**Change class:** correction — corrects: observed: An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change. — surface: On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns.

Tier 1. Runtime file: src/core/WorkBoardService.ts, src/server/routes.ts. Test file: tests/e2e/agent-work-cards-alive.test.ts, tests/unit/work-card-agent-withdraw.test.ts.

- **Harm removed.** An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.
- **Smallest change.** Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.
- **Left out on purpose.** The rules about who may change a card and all checks for other records stay the same. A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.
- **Over-block and under-block.** A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.
- **Failure.** If the list cannot be read or the evidence is missing, the card stays as it was.
- **Does the server wait?** A report without the reader blocks the operation for seven days, including the exact boundary.
- **Layer and authority.** A version from another pairing cannot establish support. An actual report always takes priority over the version. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Version 1.3.2216 first included this reader. The existing machine registry remembers the last direct version for this pairing.
- **External surfaces.** On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns.
- **Rollback.** Revert the change to the reader check. The records and stored versions require no migration.
- LIVE: after installation on the computer changing the card

## Seen before

An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.

## Constitution check

The review of the clarified description on 30 December 2026 at 13:31 Pacific checked 113 standards and raised one question about the age of a report.

The example raised in both readings is a computer with a working reader that sleeps for eight days. The proposed check accepts that report. The fifteen-minute refusal is removed. Only a report that lacks support blocks the action through day seven. An older reader can reject a new record and stop copying later changes. The same seven-day limit is already used for computer rows and document decisions. A direct report from a returning computer takes priority. After a restart the server cannot infer support from an old version and waits for a report instead.

## Framework generality

Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.
