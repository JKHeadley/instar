# Convergence Report — CMT-2813: reaped project sessions come back

related-work-review-sha256: 5f9db5a34ca2a54d1c4a185946dda9ccd8042f93e77d32c1bddfd341ef76ff51

## Cross-model review: codex-cli (RAN every round, including round 75; last verdict "serious issues", all in the area cut out below)

## How this converged (read this first)

This spec did not converge by reaching a clean round. It ran 75 review rounds. On 7 Dec 2026 at 17:29 PT the Chief of Staff capped the loop (message 8f5ccd7d): "if round 75 is not clean, stop reviewing the whole, cut the spec to the part no reviewer has disputed in the last three rounds, land that part, and list the disputed remainder as a separate dated item." Round 75 was not clean. Every design-class finding in rounds 73, 74 and 75 fell in one area: what a switched-off queue does, at the moment it comes back, with stops and reaps that arrived while it was off (a pending stop-all, per-topic stop invalidations at re-acquire, the reap reconcile after a runtime re-acquire). That area was cut out to CMT-2934 (owner Echo Bugs, due Thu 10 Dec 18:00 PT); its starting material is handoffs/echo-bugs/cmt2813/spec-round76-precut.md. Everything that remains drew no design finding in rounds 73 to 75. The round-75 findings that touched kept text (the failed load keeps its lock; runtime parse failure raises no owner item; the disabled text never names the awareness entry; a pending stop-all on an enabled queue is settled by the committed state) were applied before the cut.

## ELI10 Overview

When Instar closes an idle session that still had work in it, a revival queue should start it again later. In late November one owner emergency stop paused that whole queue for nine days, and a machine rename then made the queue lock itself out. This change makes an owner stop hold only its own conversation, makes the lock recognise its own machine by hardware ID, and lets a switched-off queue take its lock back without a restart. Owner notices are unchanged. Stops and closed sessions that arrive while the queue is off are handled as today until CMT-2934.

## Original vs Converged

- **Originally**, the change also built a durable stop record, a holding file for reaps made while the queue was off, and a new owner notice. **After review and the Chief's narrowing (855fdf37)**, those moved to CMT-2884.
- **Originally (rounds 60-74)**, the disabled queue gained new owner-notice timing. **After round 74**, owner notices are exactly today's; only the text changed.
- **Originally (to round 75)**, stops made while the queue was off were applied when it came back, and the reap catch-up ran after a runtime comeback. **After the Chief's cap**, both are CMT-2934.

## Iteration Summary

| Iteration | Reviewers | Material findings | Spec changes |
|-----------|-----------|-------------------|--------------|
| 1-6 | full panel + codex | many | narrowed to three changes |
| narrow 1-72 | full panel + codex | 1-3 per round, narrowing | see handoffs/echo-bugs/cmt2813/converge-n42..n72-findings.md |
| 73 | full panel + codex | boot reset widened (reverted) | reverted |
| 74 | codex only (internal panel hit a usage limit) | 3 | owner-notice timing reverted to today's |
| 75 | full panel + codex | 6, all in the disabled-window area except text precision | applied, then cut per Chief 8f5ccd7d |
| Standards-Conformance Gate | ran every round (round 75: see handoffs/echo-bugs/cmt2813/n75-external.txt) | signal only | recorded |

## Experience fit

The person's outcome is that sessions with work in them come back without anyone noticing a problem, and that a stop in one conversation stops only that conversation. The kept part delivers both for the 7 Dec incident shape. The cut part leaves one stated gap: a stop-all given while the queue is off is held only by the stop file, as today.

## Approval

Self-approved by Echo Bugs under the Chief of Staff's cap (8f5ccd7d). The spec amends neither the constitution nor a CODEOWNERS path.
