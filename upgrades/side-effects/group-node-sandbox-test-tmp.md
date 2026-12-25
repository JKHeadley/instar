# Side-Effects Review — The Node sandbox test names its folder by the real path

**Version / slug:** `node-sandbox-test-tmp`

**Change class:** correction — corrects: observed: on 24 December 2026 the sandbox test for a Node install under home failed twice in a check run whose temporary folder lies under /tmp, and stopped an unrelated change — surface: tests/integration/feedback-execute-dns-sandbox.test.ts

- Harm and count: one test case failed twice in one check run on 24 December 2026 and a third time in a run without the change under test. It stopped one unrelated change. It is red in every run whose temporary folder is reached through the link /tmp.
- Smallest change: the test resolves its temporary home to the real path. One line, and one comment line that says why.
- Left out: any change to the sandbox rules. Denying /tmp is intended (src/feedback-factory/execute/executePolicy.ts), and a real Node install does not lie under it.

## What this composition holds

| Part | What it does |
|---|---|
| tests/integration/feedback-execute-dns-sandbox.test.ts | the pretend home is named by its real path |

## Decision points
None.

## Cause, measured
On 24 December 2026 the same steps were run outside the test, with the installed program. With the temporary folder at /tmp/…, Node was not found. Taking entries out of the deny list one at a time, only the entry /tmp brought it back. With the same folder named /private/tmp/…, and with one under /var/folders, Node was found with the full list.

## Signal vs authority
No authority added (docs/signal-vs-authority.md). No product file changes.

## Interactions
The case still proves that Node is found only when its install is allowed again, that the install's npm settings stay unreadable, and that without the permission Node is not found.

## Self-action
unbounded-self-action: none.

## Multi-machine posture
None: a test file.

## Rollback cost
Revert the commit.

## Seen before
- **Searched:** the history of this test file and the check runs of that computer that are kept
- **Found:** three earlier repairs of the same test file for other causes; no earlier run of it on that computer
- **Differs:** this one repairs only where the test puts its folder

## Constitution check
One completed run on 24 December 2026, 112 standards, one finding: the first text gave no proof that the repaired test had been run again. That run is done: with the repair both cases of the file pass on the computer where it was red (receipt scr-js822fix1-00a399f1).

## Second-pass review
**Reviewer:** Ladder Operations (non-author), code pass on 24 December 2026, on condition of that run.
