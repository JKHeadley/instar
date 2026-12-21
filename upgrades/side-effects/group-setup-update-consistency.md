# Setup and update consistency

**Change class:** correction — corrects: observed: new and updated installations could differ in how they applied the same settings — surface: setup and update consistency

## Summary
This is a Tier 2 correction. It changes installed copies, so restoring source alone cannot undo an update.

## Over-block and under-block
A custom installation may require review. An unsupported result leaves the configured choice in place. Keep the existing defaults. Check the installed files after interruption instead of relying only on the recorded version.

## Interactions
Setup and update use the same managed template. The scheduled job retains its normal admission and retry rules. The ordinary configured model remains in effect when no recognized classification is available.

## Signal vs authority
Classification is advisory. It cannot start a job. The existing permission checks remain in place.

## Multi-machine posture
Verify each installation separately. An update on one machine does not establish another machine’s readiness.

## Rollback cost
Keep affected operations inactive while restoring compatible installed copies and their matching package. Preserve user changes, repeat the disposable recovery check and verify the prior enablement before resuming.

## Verification
The previous revision passed 92 focused checks and eight additional checks in a separate test-only rehearsal. Wider verification found five failing unit files. The replacement adds these files to the focused checks and awaits verification. The rehearsal reconstructed the scheduler and restored installed copies against unchanged package inputs. Verification of the combined release remains outstanding.

## Seen before
The setup and update paths previously maintained separate copies. This revision uses one packaged version and checks both prior installation formats.

## Second-pass review
**Reviewer:** private_design, independent Codex reviewer

The reviewer requested coverage of managed copies, local edits, retries and interrupted recovery. After reviewing the implementation, the reviewer verified the candidate revision, tree and test report digests. The reviewer also confirmed that the recovery revision added only the test fixture and verified its eight passing results.

The reviewer concurred with ordinary queue preparation for the previous revision. The rehearsal used simulated work and compared normalized shell diagnostics. It did not cover a full server restart, a package downgrade or live device recovery. Wider deployment still requires shared verification and a separately authorized device rehearsal.

The same reviewer checked the replacement and concurred with draft checks. Setup and migration keep the same framework selection rules. Missing configuration produces a skipped step with a repair instruction. Other read, parse and installation failures remain errors. The earlier results cover the previous revision only.
