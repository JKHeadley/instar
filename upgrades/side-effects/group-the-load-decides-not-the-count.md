- **Harm:** A fixed number of sessions decides first whether an automatic session may start. The measured load of the computer is asked only afterwards. So work waits at the limit even when the computer has room. The owner of this agent asked that the real load decides, not a number. On 25 December 2026 the count stood three below the limit. No refusal at the limit was counted in the week before.
- **Smallest change:** At or over the limit, ask the load check that already exists. Start only if its answer is known, fresh and good. Everything else stays refused.
- **Left out on purpose:** Under the limit nothing changes. The one extra scheduled start, the upper limit of three times the count, starts that a person asks for, and all settings stay as they are.

# Side-Effects Review — Group: a full session count no longer stops work while the computer has room

**Version / slug:** `group-the-load-decides-not-the-count`

**Change class:** correction — corrects: observed: on 25 December 2026 the number of sessions on one computer stood three below the fixed limit; at the limit every ordinary automatic start is refused before the load is looked at. — surface: at the limit the measured load decides, and without a good fresh measurement the start is refused as before.

## Summary of the change

WorkAdmission.checkForOverflow answers only from a known sample at most LOAD_REPORT_MAX_AGE_MS old. spawnSession asks it at or over maxSessions and lets an ordinary automatic start pass if it is allowed, would not refuse, memory pressure is neither high nor critical and the count is under three times maxSessions.

## Composition

The single member is upgrades/side-effects/the-load-decides-not-the-count.md, with its plain record upgrades/side-effects/the-load-decides-not-the-count.eli16.md and its release fragment upgrades/next/the-load-decides-not-the-count.md.

## Decision-point inventory

A good measurement can be up to a minute old. Several starts within that minute rest on the same one. The usual load check directly before the start and the upper limit stay behind it.

## 1. Over-block

None new.

## 2. Under-block

If the load rises within a minute after a good measurement, a few more sessions can start than would be ideal. Before the change none could.

## 3. Level-of-abstraction fit

Simplest sound route: The question stands at the one place where the count refused.

## Framework generality

How much a computer can carry is measured, not guessed. A number is only a stand-in for a missing measurement.

## 4. Signal and authority

At the limit the measured load decides instead of the number; every doubt still refuses. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A start that is under way counts at once, and the load check closes at the first overloaded sample, taken every 15 seconds. The scheduled extra start is asked first and unchanged. The observer that notes refusals sees the new answer. The later load check still runs for every start.

## 6. External surfaces

No page and no message changes. At the limit an automatic session may now start.

## 7. Multi-machine posture

Each computer decides about its own sessions from its own measurement. Nothing is sent to another one.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

At the limit the measurement decides; without one, the number does. Read on 25 December 2026: the count stood three below the limit. No refusal at the limit was counted in the seven days before; the harm follows from the order of the two questions in the code: at the limit the measured load was never asked.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The two questions stood in the wrong order at one place; this is that place.

## Evidence pointers

tests/unit/session-manager-behavioral.test.ts, tests/unit/work-admission.test.ts. Read on 25 December 2026: the count stood three below the limit. No refusal at the limit was counted in the seven days before; the harm follows from the order of the two questions in the code: at the limit the measured load was never asked.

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

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and did not write the code. Machine Stewardship, which looks after the load check, read it too and passed it. Two earlier versions were sent back. The package reader reads it independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof is the run named in this record, not this reading.

1. Under the limit no new question is asked. At the limit the new check is asked once for each start.
2. In practice mode the load check answers allowed with a note that it would have refused. That note refuses here, so practice mode does not lift the limit.
3. Unknown, older than a minute, an error, no check at all: each refuses as before, and a test shows each.
4. The start for a scheduled job is decided by the same old condition and does not depend on the new check.
5. Starts at the same moment are counted before the first waiting step, so three at once with room for two give two.
6. Limit: a good measurement can be up to a minute old. The record says so.
