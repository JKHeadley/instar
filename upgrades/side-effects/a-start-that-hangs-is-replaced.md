# A server that hangs in its start is replaced after five minutes: side effects

**Change class:** correction — corrects: observed: a server that hung in its start answered only starting for seven minutes and ignored the ordinary end signal, seen on 27 December 2026 — surface: ServerSupervisor health probe and SingleInstanceLock signal handling

Tier 1. Runtime file: src/lifeline/ServerSupervisor.ts, src/core/SingleInstanceLock.ts, src/commands/server.ts. Test file: tests/unit/server-supervisor-respawn-guarantee.test.ts, tests/unit/single-instance-lock.test.ts, tests/e2e/listen-early-boot-lifecycle.test.ts.

- **Harm removed.** On 27 December 2026 a server hung in its start for seven minutes. It answered every question with “starting”, so its supervisor waited, and the bound for that was thirty minutes. The ordinary end signal did not end it either, for 85 seconds: the lock that keeps a second server away listens to that signal from the first moments on, freed itself, and the process lived on.
- **Smallest change.** The start already tells in which step it is. When the server answers within one second and names the same step for five minutes, the supervisor replaces it, once per episode. And until the server has its own orderly shutdown, an end signal now ends the process.
- **Left out on purpose.** A start that computes and answers late keeps the thirty minutes. The backoff, the circuit breaker, the quiet time after a planned restart, and every rule about which machine leads are as before. The orderly shutdown of a running server is as before.
- **Over-block and under-block.** Over-block and under-block: a start that honestly waits more than five minutes in one step, while it answers at once, would be replaced once.
- **Failure.** If the answer cannot be read or names no step, nothing is counted and the long bound holds as before.
- **Does the server wait?** No wait is added. A start that hangs is ended after five minutes in one step instead of after thirty.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine watches only its own server. Nothing is sent to another machine, and which machine leads is not touched.
- **External surfaces.** No page, button or message. One line in the log says in which step the start hung and that the server is being replaced.
- **Rollback.** Reverting the commit brings back the bound of thirty minutes and the old signal handling. No data is written.
- LIVE: on with the installation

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

## Framework generality

It is about the first minutes of a server, when it already answers but is not ready.
