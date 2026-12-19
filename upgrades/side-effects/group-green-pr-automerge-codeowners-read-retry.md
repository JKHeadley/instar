# Side-Effects Review — Group: one retry of the code-owner GitHub reads

**Version / slug:** `group-green-pr-automerge-codeowners-read-retry`

**Change class:** correction — corrects: observed: on 18 Dec 2026 #4759 passed on current main at 21:31:54 PT and its hand-off answered code-owners-unverifiable at 21:32:07 because a single GitHub read of CODEOWNERS or the PR file list failed once, so the PR waited a watcher pass and the M5 run in flight was spent on a base about to move — surface: merge watcher code-owner check (greenPrAutomergeWiring codeOwnedPaths)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| One more try of the CODEOWNERS read and the pull request file-list read in the merge watcher's code-owner check; a 404 is never retried; two failures still answer unverifiable | green-pr-automerge-codeowners-read-retry.md | screened on the Mini on main 5ac5911d (focused route); the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 5ac5911d (release v1.3.2240), the code commit's only parent.
- **Before READY:** the Mini focused route runs the change once, with no retry. These records change no code or test file.

## Self-action
unbounded-self-action: none; none added: each of the two reads gets at most one more attempt inside the existing watcher pass; nothing starts, schedules or repeats on its own, and two failures still stop at unverifiable.

## Signal vs authority
No authority added: the retry only lets the existing check reach an answer; GitHub's ruleset remains the authority at merge.

## Multi-machine posture
Not a verifier change: greenPrAutomergeWiring.ts is not in the hashed verifier import graph (the second-pass reviewer read the installed 1.3.2240 graph from the seven verifier roots: 99 files, none of them this one). No paired install; each machine picks it up with its ordinary update.

## Rollback cost
Revert the commit. There is no state, config or migration to undo.

## Seen before

- **Searched:** upgrades/side-effects for code-owner, GitHub read retry and transient read reviews
- **Found:** 2026-11-06 (safe-merge-ruleset-code-owner-approval)
- **Differs:** that change fixed what the check concludes from a good read; this one lets a failed read be tried once more before the check gives up

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. Review 3a64198f verified diff 70c8d25b and the commit message b195c52a. This is a harness path (harnessClassifier.ts:33), and that review is its recorded independent second pass.
