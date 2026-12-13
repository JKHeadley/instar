# Group 2 verifier review

**Change class:** correction — corrects: observed: five ready changes run one by one would hold the test machines for about two hours — surface: no behaviour of its own; members carry their own declarations

Screen 801 passed the five-member union on 5d0d5fc2. The baseline-only re-cut onto 20227e79 has identical source and test changes. The two flagged files are LocalVerifyService.ts and unhandledErrorsReporter.ts. The composition combines the Local Verify handoff corrections with the snapshotSaved worker timeout retry.

## Member review hashes

- `upgrades/side-effects/late-merge-parent-credit.md` `1276b0e200ee531ec2b5524b3c9406fa7f13e1ac65388286cea8598bdd2bddf3`
- `upgrades/side-effects/manual-merge-main-grace.md` `6bf66a3a531a1bc2c7d17aba1870e69b9b005079027bd27aeea36cfeef66ff85`
- `upgrades/side-effects/merge-handoff-main-unhealthy.md` `30ecd27d950b31e3b508cca046d7813282fd9cc4f26f6fcab4d62c71e3cffd0b`
- `upgrades/side-effects/retain-health-declined-green.md` `7cf0671b7eb9cbb97fb4d823369bf5cbe9a4d5c25bd68caf51d954cc16a51e26`
- `upgrades/side-effects/snapshot-saved-retry.md` `995299c93f38767b7cc02facdccb20c5162d09b67bbee2da54c077635941e61c`

The four LocalVerifyService changes were reviewed by One Decision Card. Scaling the Test Line concurred on the snapshotSaved correction, exact tree 8772cafc.

## Second-pass review

**Reviewer:** One Decision Card (echo-one-decision-card)

CONCUR on exact Group 2 composition 432cd38c (screened tree 8f59a8c8), handoff e6d96b62-c46f-4b63-8f4b-00e41b996b83. The reviewer confirmed that the four handoff changes compose without changing the unit-task-update retry path, and that the independent snapshotSaved correction touches only the reporter and its fixtures.

One Decision Card also concurred on the two conflict-resolution hunks in 02f62c28 against 855a90ab (handoff 156339a9-158a-4412-8e51-57bf7b5d99ed). Both resolved filters preserve the existing directional-stack requirement and the manual-merge delay independently.
