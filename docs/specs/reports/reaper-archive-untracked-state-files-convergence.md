# Convergence Report: The worktree reaper archives untracked state-folder files

related-work-review-sha256: e892fa53a971b7561a47c06fe2ded8e24e5b8e373d946624fb794b14f5f5f8f4

## Cross-model review: codex-cli:gpt-6.2-astra (degraded: timeout)

The GPT-tier pass was attempted three times through the codex CLI and timed out each time (recorded flag `degraded: timeout`; the likely cause, `codex exec` waiting on stdin, is tracked separately as CMT-3104). No cross-model opinion is claimed. Internal review carried the weight: three internal reviewers in round 1, security and integration in round 2, and an independent code-reading reader on the final tree four times (rounds 2 to 4), the last of which concurred.

## ELI10 Overview

The agent keeps many copies of its own code for work in progress. A cleanup job removes old ones once their work has landed, but on the Studio it kept almost 300 of them because tools had left small files (reports, logs) in each copy's agent-state folder. Disk space on the Studio is tight, so those kept copies matter.

This change lets the cleanup save those small files first, check every saved copy byte for byte, and only then remove the old checkout. If anything goes wrong partway, the files are put back from the saved copies, and a written record makes sure that happens even if the cleanup is killed in the middle. Files that look like passwords or keys, files changed in the last half hour, and anything else that looks like real work still keep the checkout.

## Original vs Converged

- **Archive scope stayed narrow (option A):** only untracked files under `.instar/`; ignored folders, logs and test caches are left to other work.
- **Copies are safe:** owner-only, never replacing an existing copy, linked or copied exclusively and verified.
- **Each file is re-checked immediately before removal,** so a log written to after its copy is never lost.
- **A put-back record is written before the first removal** and read at the start of every pass, dry run included, so a killed run never strands files.
- **The archive is bounded** by a cumulative cap per checkout, reported as `state-over-archive-cap`.
- **A kept put-back record now blocks a second archive pass** (round 3) and is reported as `putback-journal-kept`. A record for a re-created folder is retired, never deleted (round 4).

## Iteration Summary

| Round | Standards-Conformance Gate | Findings | Outcome |
|---|---|---|---|
| 1 | ran (first call refused for a missing auth header, re-run with auth) | 15 design points from three internal reviewers plus the gate | all addressed in code (see side-effects artifact, round 1) |
| 2 | ran (found the kill-mid-unlink gap) | security 8, integration 2, independent reader 1 concern | put-back journal, validation, recovery on every pass |
| 3 | not re-run (code-only fixes inside the converged design) | reader: 1 MEDIUM (journal overwrite), 1 LOW (mode bits) | refusal on a kept journal; modes masked |
| 4 | not re-run (code-only fixes inside the converged design) | reader: 1 MEDIUM (permanent block), then concurred | gated refusal, retirement, `putback-journal-kept` reason |

## Experience fit

The person this serves is the operator, whose machines must not refuse test runs, pushes or updates for lack of disk. The stated outcome (Chief of Staff, 2026-12-08) is reclaiming space from kept checkouts without losing anyone's work. The ordinary journey here has no human step: the cleanup decides from the files themselves and asks nobody. The contrasting cases are a checkout with real uncommitted work (kept, as before) and one with only tool leftovers (now reclaimed). Evidence limit: the expected yield of about 4 to 7 GiB comes from a dry-run projection, not a live removal; live removal stays behind the existing reaper switch.

## Left behind (accepted, with reason)

- **Two same-user windows** (link walk to open, a writer quiet for over 30 minutes holding a handle): no lock exists that every writer honours.
- **Round-4 LOW edges:** a refused journal for a re-created folder is not retired, though it is reported; a refused journal for a removed checkout adds noise each pass; over-cap wins over journal-kept in the reason. All fail toward keeping.
- **The Disk Steward's posted line** counts only `in-use` and `uncommitted-changes`; the new reasons are visible in the reaper's own status.

## Convergence verdict

Converged after four rounds. The final independent read concurred with no MEDIUM or HIGH open. Approved by the authoring agent under the instar-dev rule that the agent approves its own converged spec: it amends neither the constitution nor a code-owned path.
