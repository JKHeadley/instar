- **Harm:** on 27 December 2026 a server hung in its start for seven minutes. It answered every question with “starting”, so its supervisor waited, and the bound for that was thirty minutes. The ordinary end signal did not end it either, for 85 seconds: the lock that keeps a second server away listens to that signal from the first moments on, freed itself, and the process lived on.
- **Smallest change:** the start already tells in which step it is. When the server answers within one second and names the same step for five minutes, the supervisor replaces it, once per episode. And until the server has its own orderly shutdown, an end signal now ends the process.
- **Left out on purpose:** a start that computes and answers late keeps the thirty minutes. The backoff, the circuit breaker, the quiet time after a planned restart, and every rule about which machine leads are as before. The orderly shutdown of a running server is as before.

# Side-Effects Review — Group: a server that hangs in its start is replaced after five minutes

**Version / slug:** `group-a-start-that-hangs-is-replaced`

**Change class:** correction — corrects: observed: a server that hung in its start answered only starting for seven minutes and ignored the ordinary end signal, seen on 27 December 2026 — surface: ServerSupervisor health probe and SingleInstanceLock signal handling

## Summary of the change

ServerSupervisor.probeHealth notes the step the start names, if the answer came within one second. replaceStuckStart counts how long it stays the same and calls the existing handleUnhealthy. SingleInstanceLock ends the process on a signal until the orderly shutdown takes over.

## Composition

The single member is upgrades/side-effects/a-start-that-hangs-is-replaced.md, with its plain record upgrades/side-effects/a-start-that-hangs-is-replaced.eli16.md and its release fragment upgrades/next/a-start-that-hangs-is-replaced.md.

## Decision-point inventory

One: does this start still move? Only the step it names itself and the time of the answer decide; no judgement about content.

## 1. Over-block

A healthy start that waits quietly in one step for over five minutes is replaced once; the next try gets the long bound.

## 2. Under-block

A start that hangs and also answers late keeps the long bound of thirty minutes.

## 3. Level-of-abstraction fit

Simplest sound route: the supervisor that already watches the start and restarts the server; the lock that already listens to the signals.

## Framework generality

It is about the first minutes of a server, when it already answers but is not ready.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It uses the restart that already exists, with its backoff, its circuit breaker and its rule for one restart at a time. A change in the same file that sets how the program is started was joined with this one, and the cases pass on both together.

## 6. External surfaces

No page, button or message. One line in the log says in which step the start hung and that the server is being replaced.

## 7. Multi-machine posture

Each machine watches only its own server. Nothing is sent to another machine, and which machine leads is not touched.

## 8. Rollback cost

Reverting the commit brings back the bound of thirty minutes and the old signal handling. No data is written.

## Conclusion

A start that stands still is told from one that works, by its own words, and is replaced once. To be looked at after the installation: that the lifeline of each machine has been started anew, so that the watching part is in use, and that no healthy start was replaced.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The server that comes up healthy ends the episode. If it never does, the ordinary bounds and reports act.

## Evidence pointers

tests/unit/server-supervisor-respawn-guarantee.test.ts, tests/unit/single-instance-lock.test.ts, tests/e2e/listen-early-boot-lifecycle.test.ts. To be looked at after the installation: that the lifeline of each machine has been started anew, so that the watching part is in use, and that no healthy start was replaced.

## Seen before

- **Searched:** every way the supervisor ends or restarts a server, every listener for an end signal in the server, and what the start answers while it runs.
- **Limit:** after a planned restart the supervisor first keeps its own quiet time of five to ten minutes; the five minutes of this change act only after it.
- **Limit:** a second hang right after the first replacement keeps the long bound, until a server has come up in between. So a fault that hangs every start is not restarted again and again.
- **Limit:** the watching part runs in the lifeline, a program beside the server. It works only after the lifeline of a machine has been started anew once; a server restart alone is not enough. The part for the end signal works with the first start of the new server.
- **Limit:** one wide step, “messaging”, covers most of the start. A step that waits quietly for more than five minutes without computing would be replaced once, although it is healthy.
- **Measured before the seal:** the healthy starts of the last two to four days, from the logs. The part of the start that holds this wide step took 151 seconds at the longest, so five minutes leave about twice that.
- **Limit of that figure:** it does not cover seven days, the steps before that part, or how fast a healthy start answers. The server that hung answered in under a tenth of a second.
- **Limit:** why that server hung is not known. The last line of its log comes from a step that asks other machines; which wait it was, no log says.
- **Limit:** the end signal was looked at in the code and by a test, not on the server that hung.

## Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named 6 points; all are answered here.

- **Verify the State, Not Its Symbol:** right that an unchanged step is not a proof of a hang. Three signs are asked for together: the same step for five minutes, the same process, and an answer within a second at every look. A start that works hard answers late and is left alone. The rest, a healthy step that waits quietly for so long, is named as a limit; the longest healthy start in the logs took 151 seconds.
- **Signal vs. Authority:** the supervisor already ends and restarts a start by time alone, after thirty minutes. This change gives it no new power, only a shorter time for one case that can be told apart. While a server hangs there is nobody else on that machine who could be asked.
- **Judgment Within Floors, one second and five minutes:** both numbers err towards waiting. A hung server that answers in 1.1 seconds keeps the long bound, as today. If a real step is found that comes near five minutes, it gets a mark of its own inside, not a longer limit.
- **Judgment Within Floors, once per episode:** wanted. A start that hangs every time does not get better by more restarts, and an earlier loop of restarts was the reason for the long bound. The first replacement repairs a hang by chance; the second hang waits for the long bound, as today.
- **Capacity Safety:** one replacement leads either to a server that is up, and then nothing is replaced any more, or to a second hang, and that one waits for the long bound. So the supervisor cannot keep itself in a circle. A new five minutes begins only when a server has come up and somebody or something else starts it again. The circuit breaker is not what stops it: it needs twenty failures in an hour, and five minutes each never reach that.
- **No Deferrals:** the measurement of the real steps is done and stands in this record. What stays for after the installation is only a look at the result.

## Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 45f90dd7f1d498892948f29dd1cddd3f4dba74b0

- One second as the limit for an answer: a busy or overloaded start answers later and keeps the long bound, so an error of this number is on the safe side.
- One way to hit a healthy start: a step that waits for longer than five minutes without computing. The harm is one extra start, once per episode. Measured on 27 December 2026 from the logs of healthy starts: 151 seconds at the longest, so no further mark is needed.
- Under a planned restart the replacement is asked again at each look and only suppressed; nothing is sent.

- **Carried:** the same own lines stand on release 1.3.2828 as 1324eed1c0d2cb9b7bc3853c9e50d0b025be8b5c.
