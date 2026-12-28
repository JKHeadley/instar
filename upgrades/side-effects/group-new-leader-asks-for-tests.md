# Side-Effects Review — A New Leader Asks For Tests By Itself

**Version / slug:** `group-new-leader-asks-for-tests`
**Change class:** correction — corrects: observed: on 28 December 2026 the backup machine led for 25 minutes and asked for no test of the one finished change until somebody asked by hand — surface: the landing program after a start or a takeover

## What this change holds

Harm. On 28 December 2026 the backup machine took the lead at 06:54. Its landing program looked for the first time after ten minutes, and it would not have asked for the test then either, because it had no check of main of its own. Somebody asked by hand at 07:05.
Smallest change. The first look comes 30 seconds after the start and the acting one a minute later. A main of which nothing red is known no longer stops the request for a test. The five minutes a change must rest count from GitHub's own time.
Left out. What may land: that rule is untouched. The daily check of main while the backup leads: there is none, as before.

## Decision points

Two. When the watcher looks for the first time: 30 seconds after the test service is attached, instead of after a whole interval. And whether a suspect main stops a request for a test: only if a red head is named or the state is not loaded yet. An unreadable state and a red main stop it as before.

## Over-block and under-block

Less than before: a main that is only unknown no longer keeps a finished change from its test. A change already red under the leader before is not asked for again while main is unknown; it waits for a new version or for a request by hand.

## Failure modes

A test may be asked for on a main that is in truth broken. It then ends red and costs one run; nothing lands by it. The change keeps that red result and needs a new version or a request by hand. A damaged record of main looks like a missing one and asks too. If the leader stops while a test runs, the new one cannot see that run: the test machine takes one at a time, and the same change may be tested a second time afterwards. While the backup leads, main has no daily check of its own; each change is still tested in full on the newest main before it lands.

## Self-action

One that is earlier than before: the machine that leads asks for the test of a waiting change soon after its start. At most ten minutes of early looks per start, at most three requests per look, and the test service keeps one test per change.

## Class-Closure Declaration

`unbounded-self-action`: guard, the early looks end where the usual interval begins, and six starts in a row leave one queued test (tests/integration/green-pr-watcher-paging.test.ts).

## Signal vs authority

The state of main stays a signal with one meaning less: suspect without a red head no longer decides about a test. It still decides about landing, by the rule that was there.

## Multi-machine posture

machine-local BY DESIGN: each machine starts its own early looks, and only the one that holds the lead may act. The lead is read again right before each request.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back. No setting and no stored data depend on it.

## Seen before

- **Searched:** the start of the watcher, its first round after a takeover, every place that reads the state of main, and the request in the test service.
- **Found:** the interval as the only clock, a stop for every main that is not healthy, and the same refusal in the test service for requests that nobody made by hand.
- **Differs:** no new watcher and no new service. The same round runs earlier, and the same request says that main is only unknown.

## Constitutional review

One run on 28 December 2026, before the test results were in: 113 standards, six findings, each answered.
- **Judgment Within Floors** (why 30 seconds, a minute, five and ten minutes): the five and the ten minutes are the existing rest period and the existing interval; nothing new is set there. The 30 seconds let the server finish its start, and an unread state is asked for again. The minute keeps the existing order of a look first and an act second. A change that becomes ready later than ten minutes after the start meets the usual rounds.
- **Judgment Within Floors** (three requests per look): the existing limit, untouched. A fourth change is asked for in the next round, and the test machine takes one at a time anyway.
- **No Manual Work** (a change that was red under the leader before is not asked for again): the same as without a takeover. A red change waits for a new version or for a request by hand under the old leader too. Repeating it only because the leader changed would hide a real fault behind a second try.
- **No Unbounded Self-Action** (many takeovers in a row): each needs a restart of a server and a change of the lead. The test service keeps one test per change, the test machine runs one at a time, and a change with a result on that machine is not asked for again. Written down under the limits.
- **Always a Multi-Machine Entity** (the new leader does not see a running test): true and written down. The run belongs to a leader that has stopped and could not have received the result. Sharing it between machines is a change of its own, decided after the next exercise.
- **Serves a Team** (who may see or start tests): nothing changes. Only the machine that holds the lead asks, for the same changes as before; no person gets or loses anything.

## Second-pass review

**simplestRobustRoute** Outcome: after a takeover a finished change is tested without anybody asking. Failure prevented: a backup that leads and lands nothing for the whole outage, seen on 28 December 2026. Simpler route: only looking earlier was built first; it does not help, because the unknown main stops the request in every round. Guard: a red or named red main stops the request, the lead is read again before it, and the early looks end after ten minutes.

**Reviewer:** No Security Stalls, who did not write it, read the whole change on 28 December 2026: CODE PASS on ad048c45, which holds for 7ea60945. The first version was sent back: main could turn red between the look and the request, so its state is now read again at the request itself. A second point was one more case that runs the server's own line and not only the copy in the fixture. The last correction, a pinned number of queried fields that grows from 15 to 16, was found by the test line and touches only that test. The real paged query was run on both machines that can lead; GitHub answers the new field.
