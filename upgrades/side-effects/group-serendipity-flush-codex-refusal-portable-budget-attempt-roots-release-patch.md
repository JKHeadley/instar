# Side-Effects Review — Group: the serendipity capture flushes only its own file, a message a Codex session refused before typing is reported as refused, a portable job restore keeps to its time budget, verify attempts get private roots and a sweep, and stable publication resumes with a disclosed upgrade risk

**Version / slug:** `group-serendipity-flush-codex-refusal-portable-budget-attempt-roots-release-patch`

**Change class:** capability — ladder: not applicable: two are dormant attempt groundwork that nothing calls yet, grouped with three corrections and a release tier change each named in its own record

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The serendipity capture script flushes only its own patch file instead of every mounted volume, so a busy external drive no longer stalls it past the test's wait and turns main red; the update step swaps only the exact shipped line | serendipity-flush-own-file-only.md | the six members in one union screen on the Mini on the group B head, with the standing static test list, every test that names a hook template and the update-path test set |
| A message a Codex session refused before anything was typed reaches its sender as refused before typing, not as possibly arrived | codex-refusal-reported-as-refused.md | the six members in one union screen on the Mini on the group B head, with the standing static test list, every test that names a hook template and the update-path test set |
| A verify run given an attempt id gets its own run and report roots, so two runs on one head would no longer remove each other's checkout; nothing passes an attempt id yet | local-verify-attempt-isolation.md | the six members in one union screen on the Mini on the group B head, with the standing static test list, every test that names a hook template and the update-path test set |
| A run with an attempt id sweeps attempt roots that no live run holds during set-up, so failed or cut-short attempts do not pile up; nothing passes an attempt id yet | local-verify-attempt-sweep.md | the six members in one union screen on the Mini on the group B head, with the standing static test list, every test that names a hook template and the update-path test set |
| A portable job restore checks the shared ten-second budget before every file, retries included, so a run of slow restores can no longer start a file after the budget is spent, and skipped files are reported | job-portable-restore-budget.md | the six members in one union screen on the Mini on the group B head, with the standing static test list, every test that names a hook template and the update-path test set |
| Stable publication resumes: the release tier moves from hold to patch, and the tier reason and the upgrade guide carry the disclosure that a legacy updater which cannot launch the migration can remove custom commands in shared Instar hook groups, with the recovery path | release-hold-lifted.md | the six members in one union screen on the Mini on the group B head, with the standing static test list, every test that names a hook template and the update-path test set |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** stacked on the published group B head, by readiness; the serendipity flush fix leads because main went red on it, the attempt sweep is stacked on the attempt isolation as its author built it, and the release tier change rides this group on the Chief of Staff decision instead of a separate run
- **Composition:** the restart status change moved to a later group to make room for the release tier change, by the Chief of Staff plan of 15 Dec
- **Before READY:** the six members in one union screen on the Mini on the group B head, with the standing static test list, every test that names a hook template and the update-path test set
- **Record fixes:** two member records drop a semicolon inside a not-applicable reason so their Change class lines parse

## Self-action
unbounded-self-action: none; none added: the serendipity script flushes only the file it just wrote, the refusal change only reports, the portable restore only stops earlier inside its existing budget and keeps the incomplete job blocked, the attempt sweep removes only attempt roots that no live run holds, inside a run that has an attempt id, which nothing passes yet, and the release tier change is one setting that the existing publish workflow reads once per landing.

## Signal vs authority
No authority added: the flush is a write-durability step, a refused message stays refused and is only reported so, the restore budget only limits how long a restore may run, and the attempt roots and the sweep are groundwork that no run reaches yet. The release tier change lifts a hold the Chief of Staff set on 2 Dec, on that decision lifted 15 Dec with Identity concurrence on the evidence and the disclosure wording.

## Multi-machine posture
Each machine gets the code changes with its next update, and the update step replaces only the one shipped sync line in each agent's own serendipity script; the restore and the attempt roots read only this machine. The release tier is read by the publish workflow, not by any machine: with tier patch, the landing push of this group publishes the next stable release, which every off-machine agent then installs by its normal update.

## Rollback cost
Revert the commit: the serendipity script again flushes every volume for new agents, while an agent that took the per-file flush keeps it until its next update, which is harmless; a Codex refusal before typing reads as possibly arrived again; a portable restore can again start a file after its budget is spent; and attempt roots the sweep would have removed stay until a person removes them. A revert sets the release tier back to hold, which stops later stable publishes, but a stable already published by this landing stays published, so the recovery for that release is a further patch, and the disclosed recovery path for lost custom hook commands stays in its release notes. Merging needs no restart; installing needs the normal restart. The only migration is the one-line serendipity script swap, which needs no undo.

## Framework generality

Framework-generality for src/messaging/MessageDelivery.ts (member f74b94d1): the change routes through the framework abstraction and holds for all current and future frameworks. MessageDelivery only reads an optional flag, consumeRefusedBeforeTyping, which SessionManager.rawInject sets when it refuses before typing into the pane. The confined-pane and shutting-down refusals apply to every framework, claude-code, codex-cli and gemini-cli alike; the journal and verify refusals are on the codex-cli path. A session manager or future framework without the optional method keeps the earlier outcome-unknown report, and nothing is retried differently for any framework.

## Seen before

- **Searched:** each member record, the serendipity capture script and its update step, the Codex injection refusal path, the portable job restore loop, the release tier file and the publish workflow that reads it, and the main history of the touched files
- **Found:** 14 Dec 2026: main went red when the serendipity flush waited on a busy external drive, a refused message read as possibly arrived, a slow portable restore started a file past its budget, and two verify runs on one head would remove each other's checkout. 2 Dec 2026: stable publication was put on hold over the legacy updater fallback, lifted 15 Dec on evidence and disclosure
- **Differs:** each member closes the one gap its record names, and no member changes another member's behaviour

## Second-pass review

**Reviewer:** Identity (non-author of all six): CONCUR on the six-member composition on 35e0870a, union tree 75678315; attempt cleanup respects active verification attempts, delivery reporting keeps uncertain outcomes, the file flush and the restore budget stay independent, and the landing publishes a stable patch with the migration entry unchanged and the custom hook loss and recovery warning in both release records
