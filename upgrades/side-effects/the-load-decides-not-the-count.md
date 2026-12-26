# A full session count no longer stops work while the computer has room: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 the number of sessions on one computer stood three below the fixed limit; at the limit every ordinary automatic start is refused before the load is looked at. — surface: at the limit the measured load decides, and without a good fresh measurement the start is refused as before.

Tier 1. Runtime file: src/core/SessionManager.ts, src/core/workAdmission.ts, src/commands/server.ts. Test file: tests/unit/session-manager-behavioral.test.ts, tests/unit/work-admission.test.ts.

- **Harm removed.** A fixed number of sessions decides first whether an automatic session may start. The measured load of the computer is asked only afterwards. So work waits at the limit even when the computer has room. The owner of this agent asked that the real load decides, not a number. On 25 December 2026 the count stood three below the limit. No refusal at the limit was counted in the week before.
- **Smallest change.** At or over the limit, ask the load check that already exists. Start only if its answer is known, fresh and good. Everything else stays refused.
- **Left out on purpose.** Under the limit nothing changes. The one extra scheduled start, the upper limit of three times the count, starts that a person asks for, and all settings stay as they are.
- **Over-block and under-block.** Nothing is refused that was not refused before.
- **Failure.** If the load check fails or is not there, a start at the limit is refused as before the change.
- **Does the server wait?** No. The last measurement is already in memory.
- **Layer and authority.** At the limit the measured load decides instead of the number; every doubt still refuses. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer decides about its own sessions from its own measurement. Nothing is sent to another one.
- **External surfaces.** No page and no message changes. At the limit an automatic session may now start.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** every condition before an automatic session starts, and what the load check answers in practice mode, without a measurement and after an error.
- **Found:** in practice mode it answers allowed and adds that it would have refused. Looking only at allowed would have lifted the limit for no reason.
- **Changed:** one condition at the count, and one question to the load check that accepts only a known measurement of the last minute.

## Constitution check

One completed run, 112 standards, 5 possible points, answered here; the code stays.

- **Statement and source:** right. The record says that this rests on a wish of the owner.
- **No unbounded action of its own:** starts under way are counted at once, the load is measured every 15 seconds, and the first overloaded sample closes the way at the limit. The usual load check runs again directly before each start, and three times the count is the end in any case. After the installation one day is counted: starts over the limit and what the load did then.
- **The number three:** it is the existing upper end, not a new one. This change moves the decision towards the measured load; it does not remove the last stop behind it.
- **One minute:** the existing age after which this program already calls a measurement too old. A new one comes every 15 seconds, so a start that is refused for age means that several measurements are missing.
- **One extra scheduled start:** existing and unchanged. A second urgent job can now start through the measured load.

## Framework generality

How much a computer can carry is measured, not guessed. A number is only a stand-in for a missing measurement.
