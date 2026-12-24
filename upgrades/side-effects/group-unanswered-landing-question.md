# Side-Effects Review — One Unanswered GitHub Question No Longer Parks a Landing

**Version / slug:** `group-unanswered-landing-question`
**Change class:** correction — corrects: observed: on 24 December 2026 the landing of pull request #5071 was refused after one GitHub timeout and was not offered again — surface: the second offer of a green change after a failed read

## What this change holds

On 24 December #5071 was green, but GitHub did not answer in time which pull requests build on its branch; the landing was refused and waited three minutes for the ordinary round.
That refusal now joins the existing list of failed reads that are offered again, only when the GitHub call itself failed; a definite answer is still refused.
Left out: any new retry, timer or setting; the three offers per change that exist are used.

## Decision points

None is added. The existing rule "a failed read before the merge call is offered again" gets one more name.

## Over-block and under-block

Nothing more is refused. Offered again are a timeout, a network error, a GitHub server error and any other failed call without a status. Not offered again are a 403 or 404 and every definite reason of the same refusal: the head, base or draft state changed, a dependent pull request changed, the list was malformed, or dependents remain.

## Failure modes

A failed call is told from a definite reason by its own wording, "gh ... exited", which the landing script writes in one place. If that wording changes, the refusal has no category and waits for the ordinary round, as today. If the script had already moved a dependent pull request to main before the call failed, the next offer reads the list again and finds it moved. No merge call is sent before this refusal.

## Self-action

The existing one: at most three further offers for each change, shared by all failed reads, started only when GitHub is readable again. The merger now also counts this refusal as a failed read: the first four for each head use up no attempt and set no wait, otherwise the second offer could come too early. That limit stays as it is.

## Class-Closure Declaration

`unbounded-self-action`: closure guard, the shared limit of three offers (`HANDOFF_READ_RETRY.budgetPerHead`), held by tests/unit/localVerify/handoffReadRetry.test.ts and tests/unit/self-action-convergence.test.ts.

## Signal vs authority

Unchanged. Each further offer passes every check of the landing again.

## Multi-machine posture

The landing runs on the coordinator. It takes effect when the coordinator is updated.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the landing log since 17 December and the history of the list of failed reads.
- **Found:** six landings stopped on a GitHub timeout. Two were landed by the existing second offer, one offer ran out before GitHub was readable, one refusal has since been added to the list (#4845), one came after the merge call and must not be repeated, and #5071 was not in the list. #4940 added the last name in the same way.
- **Differs:** nothing new is invented; one more name in the same list.

## Constitutional review

The review of 112 standards, run once on 24 December 2026 on this record, raised two points. Judgment Within Floors: why exactly three offers. The limit exists since 14 December and is not changed here; after it the ordinary round still lands the change. Verify the State, Not Its Symbol: a failed call is told by its wording. The wording is written in one place of the same landing script, and a change of it only brings back the wait of today, never a wrong landing.

## Second-pass review

**simplestRobustRoute** Outcome: a green change lands as soon as GitHub answers again. Failure prevented: a finished change waits for the ordinary round after one unanswered question. The simpler route, waiting for that round, cost three minutes on 24 December and can cost ten. Cost: one name in a list and one condition. Guards: a replay of #5071, and a test that definite reasons get no second offer.

**Reviewer:** the Small Failures session (echo-small-failures-big-delays, not the author) read draft e7640448 on 24 December 2026 and passed it: the wording of a failed call is written in one place, the refusal always comes before the merge call, and a dependent already moved is no longer in the list. It asked for the sentence on the merger's count of failed reads, which was added.
