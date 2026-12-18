# Side-Effects Review — Group: the feedback inbox and CLI e2e tests report clues when they miss

**Version / slug:** `group-inbox-cli-e2e-diagnostics`

**Change class:** correction — corrects: observed: PR #4739 run 78fd02f3 on head 4b9b1a92 over 64311b97 (16 Dec 2026) failed in e2e-1: feedback-factory-drain-lifecycle (setup's 30 s inbox wait ended at drained 0 of 6, the first test then read 0) and feedback-triage-lifecycle (the same wait threw in setup; the cause text was withheld from the summary and no cause file was kept), and cli-unknown-command (status 1 with empty output after 5130 ms against a 5000 ms spawn limit) (Chief c414b4a3, d3a5f02b) — surface: three e2e test files, two test helpers and their unit tests

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The feedback tests report inbox counts and error categories when available. The CLI test reports exit status, signal, error category, elapsed time and output sizes. These clues may not establish a cause. | inbox-cli-e2e-diagnostics.md | The added summaries carry only allowlisted counts, fixed categories, numbers and sizes: never raw error text, a URL or a path |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 35bcb73b. The member's files are those preserved in #4748, applied by path to this base, with one revision: the CLI outcome function moved to tests/helpers/cliOutcome.ts (formatting logic unchanged; now exported as cliOutcome, with a narrowed parameter type) with its own unit test, and URL and synthetic-token cases were added to the inbox unit test, after an independent read found those two paths uncovered.
- **Scope:** the three e2e files, tests/helpers/inboxDrainDiagnostics.ts, tests/helpers/cliOutcome.ts, tests/unit/inbox-drain-diagnostics.test.ts and tests/unit/cli-outcome.test.ts, plus the member's release note, record and plain overview. The factory test's config fixture is now fully typed, and its backup trigger label is corrected to the production 'feedback-failover' (the old 'feedback-failover-e2e' is not a member of the trigger type). The native-hook backlog member of #4748 is not here; it was published separately as #4750.
- **Reviewers:** diagnostics: Increasing Throughput (non-author, held r1, CONCUR on r2 01bc718c for the original files; the revision awaits its fresh review, no verdict yet); this composition: Jobs and Projects, independent non-author, no verdict yet.

## Self-action
unbounded-self-action: none; none added: the member changes test files only and adds no loop, retry or wait

## Signal vs authority
The member adds no decision authority. Its helpers only format a failure message.

## Multi-machine posture
None: the member changes test files only, with no effect on any machine's running agent.

## Rollback cost
Revert the commit: the three tests return to their earlier failure messages. No state, config or stored data changes.

## Seen before

- **Searched:** the member record: failure records, kept-failed.json, test comments and merged changes for the three tests
- **Found:** the two deadline changes to the inbox wait, #4088 (triage, 28 Nov 2026) and #4115 (factory drain, 29 Nov 2026); separately, #4612 (12 Dec 2026) covered the execute lifecycle, not the inbox wait
- **Differs:** the two deadline changes altered how long the tests wait; this changes nothing about waiting and makes the next miss report its counts and error category when available, which may not establish a cause

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, reviewer of this one-member group on 35bcb73b; no verdict given on this revision yet. The member's code review: Increasing Throughput, non-author, CONCUR on r2 01bc718c for the original files; the revision awaits its fresh review.
