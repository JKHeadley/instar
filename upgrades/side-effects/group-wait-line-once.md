On 24 December one repeated line of the session watchdog, about commands that wait on purpose, was 20 percent of the lines in one server's log: 5,963 in 3 hours and 13 minutes (06:08 to 09:21 Pacific).
The line is now written once for each process and reason.
Left out: any change to which commands are left alone or for how long, and a general limit for all log lines.

# The watchdog names a protected wait once

**Change class:** correction — corrects: observed: on 24 December one repeated line of the session watchdog was 20 percent of the lines in one server's log, 5,963 of them in 3 hours and 13 minutes — surface: server log, session watchdog

## Summary of the change

Tier 1. In `src/monitoring/SessionWatchdog.ts` the three places that wrote the line about a protected wait call one method, `noteProtectedWait`. It remembers session, process number and reason, and writes the line only the first time.

## Decision-point inventory

None is added or changed. Each place still skips or returns exactly as before, whether the line is written or not.

## 1. Over-block

Nothing is blocked.

## 1b. Simplest robust route

Removing the line would hide why a long command is left alone. The neighbouring line about a command that is still working is already written once per process; this uses the same form.

## 2. Under-block

Not applicable.

## 3. Level-of-abstraction fit

The rule stands in the class that writes the line.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the line is a signal. The authority of the watchdog does not change.

## 4b. Judgment-point check

No judgment by a model is added.

## 5. Interactions

The memory holds at most about 500 entries and is then emptied, so an early repeat is possible and harmless. It decides nothing but the line. The line's text is unchanged; one e2e test reads it.

## 6. External surfaces

None. The line keeps its text.

## 6b. Operator-surface quality

Unchanged.

## 6c. Delight the user

Unchanged.

## 7. Multi-machine posture

Each machine writes its own log. No message between machines changes.

## 8. Rollback cost

A revert. Nothing is stored.

## Self-action

None.

## Related work

#5074 did the same for two other repeated lines. #5079 changed the same scan in another place; both join without a conflict.

## Seen before

Yes: #5074 this morning, for two other lines of the same log, and S619, on its way, for the line about an unknown program. S614 in #5079 changed the same source file today, in another place.

## Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added; a repeated write becomes rarer.

## Tests

One unit case runs the real scan: twenty looks at a waiting loop give one line, another loop in the same session gives one more, and neither is ever judged. No integration or e2e test is added: no route, setting or stored data changes.

## Constitution check

One run at 09:45 Pacific on 24 December on the side-effects record, 112 standards, one advisory finding, no change to the code made.

- **"Judgment Within Floors", the 500 entries:** the number is the one the neighbouring line in the same class already uses. An entry is a short text, so 500 are a few dozen kilobytes. When the memory is emptied, each wait that still runs is written once more, about 25 lines on our busiest machine, against 5,963 before.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author, 09:45 on 24 December. It passed the code and wanted no change: all three places protect exactly as before, a change of reason stays visible, and the e2e test that reads the line makes a new watchdog, so the line is still there. It asked for the related changes to be named here.
