# Side-Effects Review — No Second Test Of What Was Just Tested

**Version / slug:** `group-covered-landing-is-not-tested-twice`
**Change class:** correction — corrects: observed: on 28 December 2026 the coordinator began a complete check of main 23 seconds after a run of exactly that content had ended green — surface: the check of main after a landing beside another

## What this change holds

Harm. On 28 December 2026 at 09:13:51 the coordinator began to test the whole of main, although a change on top of the landing in question had just been found green and had landed. Such a check keeps this machine busy for 35 to 50 minutes. It had asked GitHub whether the landing was covered, and began before the answer came 1.3 seconds later.
Smallest change. If a complete green run has ended since the landing, the answer about that run is waited for first. Fifteen lines in one file.
Left out. What counts as covered: that rule is untouched. A landing without such a run gets its check as before.

## Decision points

One. **Is a check of main due for this landing now?** Not while a complete green run that ended after the landing has not been judged yet, and at most until twenty minutes after the landing. Whether that run covers the landing is decided by the rule that was there: the main it ran on must hold the landing.

## Over-block and under-block

Under-check: none is added, because a run counts only by the old rule, and every other answer starts the check. Later than before: a check that is needed although a green run has just ended starts one round later, about half a minute, and at most ten minutes later if GitHub does not answer.

## Failure modes

GitHub cannot say what became of the landing: the check starts in the next round. GitHub does not answer at all: it starts twenty minutes after the landing. A restart in between: the mark is only in memory, so the question is asked again. The list of landings cannot be read: as before, nothing starts and one line says so.

## Self-action

One less than before. The coordinator starts a check of main by itself after a landing beside another; now not when a finished run already covers it. Still once per state of main.

## Class-Closure Declaration

`unbounded-self-action`: guard, a landing that a finished run covers starts no check of its own, also when the answer comes late (tests/unit/localVerify/peerVerifier.test.ts).

## Signal vs authority

A finished green run is a signal that an answer is on its way. The decision stays with the rule that reads whether that run held the landing.

## Multi-machine posture

machine-local BY DESIGN: only the machine that leads decides about checks of main, and the list of landings beside others is its own. After a change of lead the question is asked anew.

## Team posture

There is no new permission.

## Rollback cost

Take the commit back. No setting and no stored data depend on it.

## Seen before

- **Searched:** every place that starts a check of main, the list of landings beside others, and the rule that takes one off that list.
- **Found:** the rule for "covered" exists and gave the right answer 1.3 seconds after the check had begun; both are started in the same round, and nothing made the second wait for the first.
- **Differs:** no new rule, list or setting. The order of the two steps is kept, and the second now waits for the first.

## Constitutional review

One run on 28 December 2026, before the test results were in: 113 standards, three findings, each answered.
- **Judgment Within Floors** (the check starts twenty minutes after the landing even if an answer is about to come): the twenty minutes are the existing longest wait for this check, not a new number. An answer from GitHub usually takes one or two seconds. If it has not come after twenty minutes, nobody can say that it is about to come, and a needed check must not wait without an end.
- **Always a Multi-Machine Entity** (the list of open landings is kept on one machine): unchanged by this. Only the machine that leads lands and checks. After a change of lead the new leader reads main as unknown and starts with a complete check of its own, which covers every earlier landing; it does not need the old list. Written down in the posture.
- **Serves a Team** (who may see or act on the records): nothing changes. No record, page or right is added or taken; the change moves one internal check a few seconds.

## Second-pass review

**simplestRobustRoute** Outcome: no complete check of main for content that has just been found green. Failure prevented: 35 to 50 minutes of a busy coordinator for each landing beside another, seen on 28 December 2026. Simpler route: waiting a fixed minute; it fails when GitHub answers slowly and delays every needed check. Guard: every answer but a clear yes starts the check, and twenty minutes after the landing it starts without an answer.

**Reviewer:** Ladder Operations, who did not write it, read the whole change on 28 December 2026: CODE PASS on fcb6beba. The author's one doubt was answered: a round of questions that began before the newer run ended notes only the older one, the newer waits for the next round, and the twenty minutes end every wait, also after a restart or when GitHub never answers. The number to read two days after the landing: complete checks of main on the coordinator that began although a finished run already covered the landing. On 28 December there was at least one; the aim is none.
