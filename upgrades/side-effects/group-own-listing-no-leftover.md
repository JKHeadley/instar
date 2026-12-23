# Side-Effects Review — The leftover check knows its own listing

**Version / slug:** `group-own-listing-no-leftover`

**Change class:** correction — corrects: observed: on 20 and 21 December 2026 two full test runs (#4864, #4920) failed only because a check for leftover processes reported one, and on 22 December the same check reported a leftover where the test starts none — surface: the check knows its own process listing in both forms of its name, and names what is left

## Three questions

1. **Harm removed, and how often:** two full runs of about 20 minutes each (#4864 on 20 December, #4920 on 21 December) failed in this check alone. The same test also needed a second try in at least four other runs since 13 December.
2. **Smallest change:** one more accepted form of the name in `realExec`, and the leftover's program name in the result. No setting does this.
3. **Left out on purpose:** a second look at the list, a longer wait and a retry of the test. Each would also hide a real leftover.

## What is known and what is inferred

- Known: in the failure of 22 December the final listing showed a member of the group, although the test's only child had ended. The macOS `ps` program holds the text `(%s)` as a form of a name.
- Inferred: that the member was the listing's own `ps` in that form. 2,986 listings on a calm Mac all said `ps`. If the inference is wrong, the next failure prints the name.

## What changes

A row that this program started, in its own group, named `(ps)`, is treated like `ps`. The result carries `groupLeftover` when the final listing still shows members.

## 1. Over-block

Less than before: a finished step is no longer refused for its own listing.

## 2. Under-block

A leftover would have to be a direct child of the test program and be named `(ps)`. The same was already true for the name `ps`. A `(ps)` with another parent still counts as a leftover, and a test case covers it.

## 3. Level-of-abstraction fit

The name is compared in the one place that reads the listing.

## 4. Signal vs authority compliance

The check decides as before; `groupLeftover` only informs.

## 4b. Judgment-point check

No judgment: a fixed comparison of a parent number and a name.

## 5. Interactions

The same reading decides what the cleanup signals. A `ps` in brackets was a target of that signal until now; it no longer is.

## 6. External surfaces

None. The added text holds program names only, never arguments, and at most 200 characters.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Fewer finished test runs are thrown away.

## Self-action
unbounded-self-action: no new loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it. Knowing the listing by its process number would be more general, but needs another way to start `ps` and changes to three groups of tests for the same result.

## 7. Multi-machine posture
machine-local BY DESIGN: it reads the processes of the machine it runs on.

## Team posture
No person's content is stored or shown, and who may act on the test line does not change.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** changes to this test and to the final reading of the process list
- **Found:** #4877 (a second look when the list is unreadable) and #4924 (the test prints why it failed)
- **Differs:** those treat an unreadable list; here the list was readable and showed an entry. The reason printed since #4924 is what led to this change.

## Second-pass review

**Reviewer:** Operations (non-author). Asked for on 2026-12-22; the answer is recorded in the pull request's description.
