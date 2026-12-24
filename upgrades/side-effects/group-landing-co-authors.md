# Side-Effects Review — A Group Landing Keeps Its Co-Authors

**Version / slug:** `group-landing-co-authors`
**Change class:** correction — corrects: observed: on 23 December 2026 the landed commit of pull request #5042 no longer named the outside author whose work it carried — surface: the commit text of a group landing

## What this change holds

Since 4 December every group landing dropped the co-author lines of its commits: the three outside authors whose work landed on 23 December (#1605, #133, #124) are not named on main.
The group path reads the lines from the group's own commits, with the function an ordinary landing already uses, and every landing writes them into the last block of its text, the only one GitHub counts; if the read fails it lands without them, as before.
Left out: any new check or refusal, and rewriting history; the three authors are named in the release note instead.

## Decision points

None is added. Whether a group may land does not depend on the names.

## Over-block and under-block

Nothing more is refused. A failed or rate-limited read of the commits gives an empty list, and the group lands as before. After a rate limit on a member the commits are not read at all.

## Failure modes

The read returns at most 100 commits; names in later ones would be missing. A group has one combined commit today. Every co-author line is kept, also those of our own agents and of the model, because an ordinary landing does the same. The landed commit's text changes its order: the co-authors now stand at the end of the last block instead of in a paragraph of their own at the top. The two readers of that text, the landed-fix recorder and git, find each field by its name. Without co-authors the text is the same to the byte.

## Self-action

None. One more read for each landing, no timer, retry or loop.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats and no action is added.

## Signal vs authority

Unchanged. The names are text in the commit and decide nothing.

## Multi-machine posture

The landing runs on the coordinator. It takes effect when the coordinator is updated.

## Team posture

There is no new permission. The names and addresses written are those already public in the pull request's own commits.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the history of the landing step's commit text and of the group path, and all pull requests by outside authors.
- **Found:** #4070 wrote the text and passes the co-authors on for a single change; the group path of 4 December was added beside it with a fixed empty list.
- **Differs:** nothing new is invented; the group path uses the existing function, and the existing lines move to where GitHub reads them.

## Constitutional review

The review of 111 standards, run once on 23 December 2026 on the first draft, raised one point, Judgment Within Floors: names after the hundredth commit would be left out. No landing is refused for it, and a group is one combined commit today, so there is nothing to page through.

## Second-pass review

**simplestRobustRoute** Outcome: the people who wrote landed work are named in its commit. Failure prevented: work of outside authors without their name. The simpler route, naming them by hand, was forgotten three times in one evening. Cost: one read for each landing. Guards: tests for a kept name in the last block, for two kinds of failed read and for one single block.

**Reviewer:** the No Security Stalls session (echo-no-security-stalls, not the author) read draft 266a961a on 23 December 2026 and passed it. It had found that GitHub does not count a name above the last block, measured on three landings. Open until the first landing: that GitHub counts it beside our own field names. After that reading only this line was added.
