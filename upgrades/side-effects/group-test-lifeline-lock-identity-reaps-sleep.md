# Side-Effects Review — Group: the lifeline lock identity test leaves no sleep behind

**Version / slug:** `group-test-lifeline-lock-identity-reaps-sleep`

**Change class:** capability — ladder: not applicable: no config flag, the lifeline lock identity unit test starts its foreign-shaped process as one idle node with no sleep child and checks no child outlives the test

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/unit/lifeline/lifeline-lock-identity.test.ts: the foreign-shaped process is one idle node whose arguments name the lifeline (no shell, no sleep child), and afterEach fails if any child it started is still alive; no src change | test-lifeline-lock-identity-reaps-sleep.md | the touched test file through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** this file's other child helpers
- **Found:** withReaper already uses an idle node (setInterval) as its stand-in process
- **Differs:** uses the same stand-in for the foreign-shaped process

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for 460d54d8 (Ladder Operations 5020daac): one idle node replaces the shell and its sleep child, and each test fails if a child it started is still alive. Minor follow-up noted: clear the losing 5 s timer on child exit.
