# Side-Effects Review — A Reserve Machine Can Lead the Test Line

**Version / slug:** `group-lead-without-checkout`
**Change class:** correction — corrects: observed: on 26 December 2026 the reserve machine held the lead for several minutes in an exercise, and a look at it the same day showed that it could not test, report or land any change while leading, because its agent folder is not a source folder — surface: the verifier, the status loop and the merge watcher ask one function which machine may lead

## What this change holds

Harm. When the main machine is away, the reserve takes the lead. It answered messages then, but the test line stood still: three places in the program built the leading part only on a machine whose agent folder is a source folder, and the reserve has the installed package. So every landing waited for the main machine, and the settings prepared for this case would have changed nothing.
Smallest change. One small function says whether a machine may lead the test line: a source folder, as before, or the lead at server start together with a list of test machines. The three places call it. The source folder was only looked at and never used: the line works in its own copy and runs the installed merge script.
Left out. No new setting: only a leading machine has a list of test machines. A stop of merging and the holds set on the main machine are not known to the reserve yet; that is S1519, by the author of this change. Until it is installed, the settings that let the reserve merge stay off, except for the exercise of 30 December, right after a look at both.

## Decision points

Which machine may build the leading part of the test line. Which machine leads, and what may land, is decided as before.

## Over-block and under-block

Less than before: a reserve that leads and has test machines is no longer shut out. A machine that leads without test machines is refused as before, because it would have nobody to hand the work to. A machine that has test machines but did not lead at start stays a helper until its restart after the change of lead, which comes at most once in 15 minutes.

## Failure modes

If the role or the list cannot be read as expected, the answer is no and the machine stays a helper. If the machine loses the lead later, it posts and merges nothing, because each act reads the live lead; the restart after the change of lead makes it a helper again. A server that runs without its job scheduler does not restart after a change of lead: it keeps the role it was built for, and without the lead it still does nothing of its own.

## Self-action

A leading reserve now does what the leading main machine does. It starts nothing while it does not lead. A full run of its own on the reserve can be kept off with the existing limit for free space.

## Class-Closure Declaration

`claim-vs-evidence`: closure guard (ratchet, `tests/e2e/local-verify-lifecycle.test.ts`). The reserve was counted as able to take over although nothing had shown that it can test and land. The case "leading at start" builds a machine without a source folder through the same functions as the server and fails if one of them builds only the helper.

## Signal vs authority

The answer decides only what is built at server start. It gives no permission: posting a result, handing out a test and merging each read the live lead at that moment. It is computed from the folder, the role and the settings, never from text.

## Multi-machine posture

machine-local BY DESIGN: the answer is about this machine, its role at server start and its own list of test machines. Which machine leads is decided as before by the shared lead. Results, holds and merges stay on the signed-in routes and the landing account they use today; no person sees or may do more or less.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version, or empty the list of test machines on the reserve and restart its server. Nothing is stored.

## Seen before

- **Searched:** every place that looks for a source folder before it builds a part of the test line, every use of that folder in them, the plan for a peer without a source folder, and the restart after a change of lead.
- **Found:** the plan of 26 October let a machine without a source folder be a peer and left leading to the source folder, because at that time only one machine was meant to lead. The restart after a change of lead is there already.
- **Differs:** the peer role stays as planned. New is only that such a machine may also lead, when it has the lead.

## Constitutional review

One run on 26 December 2026, 113 standards, four findings:

- **A hold set after the look on 30 December could be missed (Cross-Store Coherence).** True for the minutes between the look and the moment the main machine is switched off; afterwards nobody can set a hold there, because it is off. So the look is the last step before switching it off, and whoever wants to stop a change that morning puts the hold mark in its title, which every machine reads. This change switches nothing on: the settings that let the reserve merge stay off until S1519 is installed, except for that exercise.
- **At most one restart in 15 minutes after a change of lead (Judgment Within Floors).** An older rule, not touched here. In that time the reserve stays a helper and lands nothing, so the harm is a delay. In the exercise of 26 December it restarted 41 seconds after taking the lead.
- **The guard shows that the leading parts are built, not that a change really lands (Verify the State).** Partly true. Three more cases use the real merge watcher on a machine without a source folder: it lands a change while it leads, and nothing once the lead is lost. Only the program that merges is replaced there. The whole way on the real machines is shown by a dry run on the reserve after the installation and by one real change in the exercise of 30 December.
- **Team.** Nothing changes in who may see results, set a hold or merge. The reserve uses the same signed-in routes and the same landing account as the main machine.

## Second-pass review

**simplestRobustRoute** Outcome: when the main machine is away, changes keep landing. Failure prevented: a reserve that takes the lead and can land nothing. The simpler route, putting a source folder on the reserve, needs no program change but would switch on a dozen other parts there that look for the same folder, such as the git backup. Guard: cases for a machine that does not lead, that leads, and that has lost the lead, all built by the functions the server uses.

**Reviewer:** Ladder Operations, who did not write this change, read the whole difference on 26 December 2026: passed. One function serves all three builders. A machine that does not lead is built as the helper it is today. The merge watcher asks for the live lead before each round and again before the merge, so there are never two that merge. A second reader, Increasing Throughput, asked for the case of a machine that has lost the lead and showed that two tests proved less than they said; all three were put right before the seal. It also found that a stop of merging does not move with the lead; that is S1519.
