# Side-Effects Review — Group: One Rule for Both Ways to Land, and a Released Hold Takes Its Mark Along

**Version / slug:** `group-landing-rule-and-hold-mark`
**Change class:** correction — corrects: observed: from 14 to 26 December 2026, 16 changes that had passed the full test on exactly the live main were kept waiting by the merge line because main counted as suspect, and 13 of them were then tested again in full, while the regular watcher round may land such a change — surface: the merge line, the pull request status, the watcher and safe-merge apply one rule while main is suspect or red, and a hold in the verify queue or a lost lead stops both ways; and observed: on 26 December 2026 a hold was released while the server was going down; the hold was gone, its mark stayed in the title of #5345, a second release answered that nothing was held, and four finished changes landed 12 minutes late — surface: a release takes the mark off first and ends the hold only when the mark is gone, so it can be repeated

## What this change holds

Harm: (1) A tested change can land in two ways: at once through the merge line, or in the regular round of the watcher. While main is suspect or red the two ways had different rules. The line kept back a change that was tested on exactly the live main; the watcher landed it. From 14 to 26 December 2026 this kept 16 such changes waiting, and 13 of them were tested again in full. After the lead moves to another machine main always counts as suspect at first, so the line could land nothing there. In the other direction the watcher did not know a hold set in the verify queue, and it asked for the lead only at the start of its round. (2) A hold that also blocks the merge writes a mark into the title of the pull request. A release ended the hold first and took the mark off afterwards. On 26 December 2026 the server went down between the two. The hold was gone, and with it the only note of which mark was ours. The mark stayed, a second release answered "not held", and #5345 with four changes landed 12 minutes late although it was green.
Smallest change: (1) One small function says which change may land while main is suspect or red: one that passed the full test on exactly the live main, or one after whose test only certified releases landed. The line, the status and the watcher call it; safe-merge, a separate script, mirrors it, and one table of cases holds both together. Directly before every merge the watcher asks for a hold, for this rule and for the lead. (2) The two steps change places: the mark goes first, then the hold ends. If the mark cannot be taken off, the hold stays and the answer says so; the same release can be sent again. In the same way a finished change that met a hold in the test queue is now offered again after a short time, as it already is for a hold in the title. Two comments that stood above the wrong function are moved.
Left out: (1) The older way of keeping greens until main is healthy, which is now hardly ever used, stays for a change of its own. Landing with a real change in between while main is not healthy stays refused. (2) The waiting time after a mark has gone (two looks and ten minutes) protects marks set by people and stays. A release is not repeated by itself.

The two members share files, and S1527 builds on S1518.

## Decision points

(1) Which change may land while main is suspect or red, and what is asked directly before a merge. What counts as a passed test and what makes main suspect or red is decided as before.

(2) When a hold ends: only once its own mark is gone from the title.

## Over-block and under-block

(1) Less than before: a change tested on exactly the live main, or with only certified releases since, no longer waits for main. More than before in two cases: a change with a hold in the verify queue is no longer landed by the regular watcher round, and a merge is not started when the lead was lost or taken again since the round began. A change tested on an older main waits as before.

(2) More than before in one case: if GitHub refuses the removal, the change also stays out of the test queue until the release is repeated. It could not have merged with the mark in any case.

## Failure modes

(1) If the live main cannot be read, nothing is admitted. A proof about releases counts only for the main it was made for; when main moves, the change is looked at again. If the server does not answer, safe-merge refuses. A change that is refused for its hold or for this rule does not end the watcher round; the next change gets its turn. A merge is still bound to the head that was tested, and on the merge line also to the main that was read last. In the seconds in which the merge script does its own checks the lead can still move, as before; the new holder starts no merge in its first round.

(2) If the server dies after the mark is gone and before the hold has ended, the change stays held without a mark; a repeated release ends it, and this machine merges nothing on hold. While GitHub answers nothing at all, a hold with a mark cannot be ended; nothing can land then either. If there is no merge watcher on the machine, a repeat could not help, so the hold ends as before and the answer says that the mark could not be removed. If two releases come at once, the second finds the mark gone or the hold ended.

## Self-action

(1) It starts no action that was not started before. It removes full test runs that repeated a proof already there.

(2) A finished change refused for a hold in the test queue is offered to the merge watcher again, within the existing limit of tries per change. The release itself is never repeated by the program.

## Class-Closure Declaration

(1) `unbounded-self-action`: closure guard (ratchet, `tests/unit/localVerify/handoffReadRetry.test.ts`). A second full test although the proof still holds is a costly action nobody needs. The case "a green with only a release in between lands at once" fails if the line keeps such a change back or tests it again.

(2) `instrument-semantic-darkness`: closure guard (ratchet, `tests/unit/localVerify/operatorQueueRoutes.test.ts`). The answer "not held" hid that the mark still stood. The case "the marker goes before the hold ends" reads what a restarted server would find and fails if the hold ends first.

## Signal vs authority

The rule is an authority over landings and stays one: it is computed from the stored test record, the live head of main and the proof about releases, never from text. It replaces two different rules. No permission is added. The second member adds no check and no permission.

## Multi-machine posture

(1) machine-local BY DESIGN: only the machine that holds the lead lands changes, and the rule is computed from what that machine knows about main. After a change of lead the new machine makes its own proof. Nothing is stored.

(2) machine-local BY DESIGN: a hold lives on the machine that runs the test line, and its mark is on GitHub, where every machine sees it. Nothing new is stored.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored; the new proofs live only in memory.

## Seen before

(1) - **Searched:** every place that asks whether main is healthy before a landing, the record of earlier changes to them, and every place that reads a hold.
- **Found:** #5052 (24 December) keeps a green until main is healthy instead of losing it; the exception for a repair in the status and in safe-merge is older.
- **Differs:** #5052 saved the green but not the waiting. This change gives the line the exception that the other places already had, adds releases in between to all of them, and puts the rule in one function.

(2) - **Searched:** every place that sets, reads or removes the mark, and our notes about marks that stayed.
- **Found:** #4543 (10 December) made a release remove the mark its own hold had added. The note of 9 December about a mark that stayed is from before it.
- **Differs:** #4543 removed the mark after the hold had ended; this change turns the order round.

## Constitutional review

(1) One run on 26 December 2026, 113 standards, five findings:

- **The lead could be lost between the last question and the merge (Cross-Machine Coherence).** True, for the seconds in which the merge script does its own checks (up to about 25 on 26 December). Before this change the gap was the whole round of the watcher; now nothing is awaited between the question and the start of that script. It cannot be closed further from here, because GitHub knows nothing of our lead. The next holder starts no merge in its first round, so two machines do not merge side by side.
- **Main could move between the check and the merge in the watcher's round (Verify the State).** Also true for seconds, and as before for a repair. `safe-merge` asks the server again which main is live and refuses if the test was not made on it; the server's knowledge can be half a minute old. Only one merge runs at a time, so what can come in between is a merge made by hand or a release commit; the second changes nothing that was tested.
- **No merge in the first round of a new leader (Judgment Within Floors).** That rule is older and is not touched here. It cost four minutes on 26 December (#5346). Whether it is still needed is on the list for landings after a change of lead, due on 27 December.
- **The older keeping of greens is left for later (No Deferrals).** It has a number and an owner: S1522, by the author of this change, after the exercise of 30 December, once the log shows that the way is no longer used.
- **Team.** Nothing changes in who may see the state, set a hold or merge. A hold is set through the same signed-in route as before; it now also works in the watcher's round.

(2) One run on 26 December 2026, 113 standards, five findings:

- **The two looks and ten minutes after a mark (Judgment Within Floors).** An older rule, not touched here. It exists because a person may take a mark off and put it back. It took about nine of the twelve minutes on 26 December; had the mark gone with its hold at 11:49, there would have been no wait. It is noted; a second time decides whether our own marks get a shorter wait.
- **No merge watcher on the machine (Nothing is silently lost).** Then the hold ends although its mark stays, as before. It is not silent: the answer says that the mark could not be removed. Keeping the hold would make it impossible to end, because no repeat could succeed on that machine.
- **The release has to be repeated by hand (No Manual Work).** Whoever releases waits for the answer and gets a clear refusal, and the hold stays in the list and is reminded of after 24 hours as every hold is. A retry by itself would need a stored intention and a clock for something seen once.
- **A held change without a mark is not known to another machine (Multi-Machine).** Only between the two steps, and only if the server dies exactly there. The hold was being ended anyway.
- **Team.** Nothing changes in who sees, sets or releases a hold; the same signed-in routes are used.

## Second-pass review

(1) **simplestRobustRoute** Outcome: a change that is proved to fit the live main lands, whichever way it takes. Failure prevented: waiting and second full tests while main is suspect, and no landing at all after the lead has moved. The simpler route, only dropping the check in the line, would have left the status and safe-merge refusing a change with a release in between. Guard: cases for both ways with a repair, an older main, a hold, a lost lead and a release in between, and one table for the script and the server.

(2) **simplestRobustRoute** Outcome: after a release neither the hold nor its mark is left. Failure prevented: a finished change that waits for a mark nobody remembers. The simpler route, a second release that searches the title, could not tell our mark from one a person wrote. Guard: cases for a failed removal and its repeat, for the order on disk, and for a machine without a merge watcher.

**Reviewer:** (1) Ladder Operations, who did not write this change, read all nine files, the six test files and the path around them on 26 December 2026: passed. An unreadable main admits nothing in the server, in the watcher and in the merge script. Directly before a merge the order is: last wait, hold, main, lead, stop, start, and nothing is waited for in between. A held change and an unhealthy main let the watcher go on to the next change. The proof is written before the hand-off, and one move of main ends every proof made for a release. Two comments that stood above the wrong function are put right in the change that lands with this one.

(2) Ladder Operations, who did not write this change, read it on 26 December 2026: passed. The mark goes first, and the hold ends only when the mark is removed or already gone; an error and a refusal both keep the hold. When two releases come at once, the slower one is answered with not-held. A release cut off by a restart finds the hold and its mark again. The new reason for a second offer stays inside the existing limit of tries. One residue, accepted: while GitHub answers nothing, a hold with a mark cannot be ended; nothing can land then either.
