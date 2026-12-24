# Side-Effects Review — Group: sync skips are counted, and settled questions can be withdrawn

**Version / slug:** `group-sync-counts-and-settled-questions-withdrawn`

**Change class:** correction — corrects: observed: on 2026-12-24 a review grouped 51 open reports of files that stay on one machine on purpose but were recorded as faults; and on the same day the owner's Needs You list still held a question of 2026-12-07 whose own note says nothing is needed, and the server refused its withdrawal — surface: sync logging and the health report, and the Needs You list

1. **Harm, one per member:** (1) A review on 24 December 2026 grouped 51 open reports under one cause: a file that is kept on this machine on purpose was reported as a fault, once for each file. (2) One of nine rows on the owner's Needs You list on 24 December was a question that had needed nothing since 7 December; the server refused its withdrawal.
2. **Smallest change:** the report for each file becomes one line in the server log with the number of files; a card that sends nothing outward can be taken back by the agent that opened it when a person carries it and no person has acted on it.
3. **Left out:** which files are synced, deletions, credentials and every report of a real failure; the closed withdrawal route for project questions, any automatic withdrawal, and the agent's own inward work cards. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One line with a count for each scan | group-sync-counts-and-settled-questions-withdrawn.md | upgrades/side-effects/sync-counts-and-settled-questions-withdrawn.eli16.md |
| The agent can take back its own question while no person has acted on it | group-sync-counts-and-settled-questions-withdrawn.md | upgrades/side-effects/sync-counts-and-settled-questions-withdrawn.eli16.md |

The two members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves both. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head, and once the tests that read whole source folders.
- **Interactions between the members:** none. One counts files in the sync, the other narrows one condition for a card.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** less than before. Any act of a person on a card still refuses its withdrawal.
2. **Under-block:** a skipped file loses its own entry on the health page; a failed attempt to recover from a detached branch still reports a fault. An agent can take back a question the owner has not seen yet; the reason is required, stays in the card's history, and one call puts the card back. All sessions of one agent count as the same agent, as before.
3. **Level of abstraction:** the staging scan already knows which paths are left out; the card rule sits in the one function that the reader on every machine and the writer share.
4. **Signal vs authority:** the count is a signal. A person's authority is unchanged: an earlier act refuses the withdrawal, a later one overrides it. See docs/signal-vs-authority.md.
5. **Interactions:** the refusal to finish such a card without the owner's confirmation is unchanged: a withdrawn card is not done.
6. **External surfaces:** the Needs You list can lose a settled question. The log line names no file. No new call to anything outside.
7. **Multi-machine posture:** counts describe only the machine itself. Withdrawals travel with the existing card records; a machine on an older version goes on showing the card until it updates.
8. **Rollback cost:** revert the commit, or one member's files. A card taken back under the new rule then shows again.

## Framework generality

Framework-agnostic: neither member has a branch on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no loop, timer or retry. One line for each scan, and one call withdraws one card.

## 6b. Operator-surface quality

No page or button changes.

## 6c. Delight the user

The list asks fewer things that are already settled.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-24).
- **Found:** the feedback rate limit addresses repeated reports after they exist; #4575 brought the withdrawal of a card by the agent that opened it.
- **Differs:** the first repair works where the reports begin; the second narrows one condition of the existing withdrawal.

## Constitution check

Checked once for each change on 24 December 2026, both runs completed. Sync count: one point, the evidence for the repair; partly open, and said so: the sync is switched off on the machine that was looked at, so the test uses a controlled Git answer. Withdrawal: one advisory note on the 500-character limit of the reason, which exists since #4575 and is not part of this change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Files kept local on purpose are counted, not reported as faults

- Harm was 51 reports associated with ordinary exclusions. That is a report count, not a count of affected machines.
- The smallest change replaces the individual report in syncEligibleDirtyPaths with one count at the end of the scan.
- This leaves policy, staging, deletion handling, credentials and real error reporting unchanged.

### Review

The focused run covers 20 files including GitSync.test.ts. The package retains the broader screening list. The separate commit check covers types.

- Over-blocking. The change adds no restrictions. The same files stay local.
- Under-reporting. An intentional skip loses its individual fault entry. A failed attempt to recover from a detached branch still reports a pull fault. Existing failure paths are unchanged.
- Layer. The staging scan already knows which paths are distinct, excluded and present.
- Authority. The count is a signal. The classifier decides what to stage exactly as before. See docs/signal-vs-authority.md.
- Observability. One positive count appears in the server log per scan. No file names or file contents enter that line. Zero produces no entry. Older health entries can persist until they age out.
- Interactions. Duplicate paths count once. Rename handling and the deletion exception remain untouched.
- External effects. No new network call, file write or Git command.
- Multiple machines. Counts describe only the current machine.
- Migration and rollback. An update ships the correction. Reverting restores the old reporting without changing any file selection.

### Seen before

The health issues catalog already labels GitSync.gitHygiene as files deliberately kept local. The feedback rate limit addresses repeated reports after they exist. This fixes their origin in GitSync.ts. Health rendering for historical entries remains available.

### Constitution check

The December 24 check covered 112 standards and raised the bug-fix evidence question. Git Sync is disabled on the Studio. The regression invokes commitAndPush with controlled Git output, a classifier and a reporting spy. It can verify the decision to report without running live Git operations. Verification on an updated machine with Git Sync enabled remains outstanding. Check a scheduled batch with intentional exclusions for one count and no new gitHygiene fault. Existing historical entries can still be visible.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: A settled question can leave the Needs You list

### Three questions

1. **Harm removed, and how often:** one of the nine rows on the owner's Needs You list on 24 December 2026 was a question that had needed nothing since 7 December, seventeen days. The server refused its withdrawal.
2. **Smallest change:** one condition in `agentArchiveBar`. A card that sends nothing outward is refused only when the agent itself carries it, no longer when a person carries it.
3. **Left out on purpose:** the closed route `POST /needs/withdrawals` for project questions; any automatic withdrawal; the agent's own inward work cards.

### What changes

- `src/core/WorkCardStore.ts`: the condition, one comment.
- `src/core/WorkBoardService.ts`: the words of the refusal, one comment.
- `src/data/awareness/agent-withdraw-own-card.md`: the agent's own note on when it may do this.
- `tests/unit/work-card-agent-withdraw.test.ts`: one new case; three titles or inputs follow the new rule.

### 1. Over-block

Less than before. Any act of a person on the card still refuses the withdrawal.

### 2. Under-block

An agent can take back a question the owner has not seen yet. The reason is required and stays in the card's history, one call puts the card back, and the daily count on `GET /work-board` includes it. All sessions of one agent count as the same agent, so one can take back a card another opened; that was already so.

### 3. Level-of-abstraction fit

The rule sits in the one function that the reader on every machine and the writer share.

### 4. Signal vs authority compliance

A person's authority is unchanged: an earlier act refuses the withdrawal, a later one overrides it.

### 4b. Judgment-point check

No new judgment point: one fixed condition inside an existing rule. Whether a question is settled is the agent's judgment, written down as the reason.

### 5. Interactions

The refusal to finish such a card without the owner's confirmation is unchanged: a withdrawn card is not done.

### 6. External surfaces

The Needs You list can lose a settled question.

### 6b. Operator-surface quality

No page or button changes.

### 6c. Delight the user

The list asks fewer things that are already settled.

### Self-action
unbounded-self-action: no loop, timer or retry. One call withdraws one card.

### Simplest robust route
simplestRobustRoute: this is it: the existing withdrawal, with one condition narrowed.

### 7. Multi-machine posture
Replicated through the existing card records. A machine on an older version reads the same record and rejects it without harm: it goes on showing the card until it updates.

### Team posture
The rule names no person: it holds for any person who carries the card.

### 8. Rollback cost
Revert the commit. A withdrawal made under the new rule is then read as rejected, and the card shows again.

### Seen before

- **Searched:** the history of the withdrawal rule, its change record and tests, and the closed withdrawal route for project questions
- **Found:** #4575 of 11 December 2026 built the withdrawal and refused every card that sends nothing outward, without a stated reason
- **Differs:** this changes that one condition

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Its answer is recorded in the pull request's description.
