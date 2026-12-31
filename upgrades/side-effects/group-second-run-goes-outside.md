# Side-Effects Review — A Second Test Run Goes Outside While the First One Is Still Being Tested

**Version / slug:** `group-second-run-goes-outside`
**Change class:** capability — ladder: dark: monitoring.localVerify.routineMainDispatch.secondLaneOutsidePeer

## What this change holds

Harm. While our fastest test computer is without power, only one change is tested at a time, and every finished change behind it waits. On 30 and 31 December 2026 a full test took about 28 minutes on the computer that stood in, and 13 to 20 minutes with a rented one.
Smallest change. A second computer may lead one more run on a rented computer at the same time, and only for the change that builds on the one being tested. It lands only after the first one. Off until its setting names that computer.
Left out. Any other change for the second computer, a third run at a time, and a second run beside a first change that has to stay on our own computers.

## Decision points

Two. Whether the second machine is offered a run: only for the change that is asked for on the one being tested here, while the preferred peer rests, no pause of the runs outside stands, both changes together may be tested outside, and the machine has room. Whether an answer is taken: a result from outside counts only when this machine had asked for a run outside, and the second change lands only behind the first, by the proof every stacked start already needs.

## Over-block and under-block

Over-reach: a second run that ends green is thrown away when the first one fails; that costs the time of the rented computer and nothing else. Under-reach: beside a first change that has to stay on our own computers because of its files there is no second run, because the second one holds those files too.

## Failure modes

No answer from outside for the run of this machine: both kinds of run pause, as before. No answer for the run of the second machine: only that machine pauses, the first change lands alone and the second is tested again. The first change fails or is given back from outside: the second run is ended. This machine restarts: the second run goes on and its result is still taken. The second machine names no program for runs outside: it refuses and never tests the change whole instead.

## Self-action

One more action of the test line, bounded: while a run goes on here, at most one second run is started on the named machine, for the one change that was asked for on top.

## Class-Closure Declaration

`unbounded-self-action`: guard, one second run at a time, only for the change that builds on the one being tested, and none during a pause (tests/unit/localVerify/stackedOutside.test.ts).

## Signal vs authority

A result from outside stays what it was: it can only help to say that all tests passed. It is now also taken from a second machine, but only when it was asked for. No check becomes weaker, and no permission is added.

## Multi-machine posture

The setting is read on the machine that hands out the work. The second machine needs the version with this change and a program of its own in `secondLaneOutside`; without them it refuses. A machine with an older version does not know the new field in the signed request and refuses it as unreadable, so nothing is tested in a wrong way.

## Team posture

There is no new permission.

## Rollback cost

Take `secondLaneOutsidePeer` out of the settings; it is read live and no new second run starts. Nothing is stored.

## Seen before

- **Searched:** every place where a change is handed to another machine, the second lane, the stacked start and the runs outside, and the open changes of our own to the same files.
- **Found:** a second lane on another machine exists, but it takes only changes that share no file and tests them whole; a stacked start on the preferred peer exists, but only when that peer works; runs outside exist, but only one at a time and led by this machine.
- **Differs:** the stacked start now also works with a second machine that has its tests run outside. No new way to land was added.

## Constitutional review

One run on 31 December 2026: four findings, each answered.
- **Maturation Path** (no day by which it is decided whether the setting stays): true. The paper names it now under Install: the first real pair on 2 January 2027, and after ten pairs, at the latest on 16 January 2027, the count decides whether the setting stays on or setting and code go again.
- **Judgment Within Floors** (at most one more run at a time): it is the smallest step, not a limit for ever. The second run is worth something only if the first one goes in. A third one on top would be worth something only if both do. How often a second run is thrown away is counted first.
- **No Feature May Require a Purchased Service** (the second run needs a rented computer): the setting is absent by default, and without it every change is tested on one's own computers as before, whole and with the same result. Nobody has to rent anything. The second machine does not test the change whole instead, because it may be too small for that; the change then goes back into the ordinary line.
- **An Instar Agent Always Serves a Team** (who may start such a run, and what of a private change reaches the rented computer): both unchanged. Whoever may ask for a stacked test today may ask for this one, and nobody else. Both changes are open pull requests, so their code already stands at the code host; a second one that is not open is refused. The rented computer gets that code and no secret.

## Second-pass review

**simplestRobustRoute** Outcome: two changes are tested at the same time while the fast machine is away. Failure prevented: finished changes wait although a computer could be rented. Simpler route: let this machine lead both runs; it fails because one machine leads one run at a time, and everything that keeps a landing safe is built on that. Guard: the cases of the two machines, with pause, restart, red and silence.

**Reviewer:** A second session, which did not write this change, read it on 30 December 2026 in three rounds against the program. Twice it sent it back. First: a small machine that is on trial for whole changes would have refused every such request; a first change that stays here for its files can have no second; and a pause of the runs outside did not hold back the second one. All three are repaired, each with a case of its own. Then CODE PASS on 1320c35d. The change on its final base, 9fd846eb, holds the same lines in program and tests, and one more sentence in the document: the second change is accepted only behind an open request.

The reader named one thing to watch, without asking for a change: the free memory of the small machine during the first real pair. It is written down there.
