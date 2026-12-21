# Side-Effects Review — Group — Local Verification Disk Space

**Version / slug:** `group-local-verify-start-disk-floor`

**Change class:** correction — corrects: observed: automatic local verification could start without checking the disk reserve enforced for consecutive manual runs — surface: the local verification coordinator and its startup wiring

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Wait for disk space before local verification | local-verify-start-disk-floor.md | Local selection, peer eligibility and recovery |

## Decision points

The coordinator checks the available blocks on the verification filesystem. Before the working directory exists, it tries the nearest existing parent. Only a missing directory permits that lookup. Other errors, invalid samples and readings below the effective minimum decline local placement. Equality allows a start. The scheduler checks again after an asynchronous main-branch read.

The coordinator reads `monitoring.localVerify.localStartMinFreeKiB` at boot. The default is 33,386,660 KiB for consecutive runs. A coordinator on a smaller disk may need a different positive integer. This check cannot reserve space against unrelated writers.

## Self-action

unbounded-self-action: none added. The existing scheduler samples space on its next pass. Repeated declines for the same head and reason are logged once until recovery or a change of reason. No new timer, cleanup or retry worker is introduced.

## Signal vs authority

The check defers only local selection. It leaves the entry, its attempt budget and peer eligibility intact. It cannot stop a running check, release a hold or approve a merge. There is no new endpoint. The boot event records the minimum. The local-start-declined event distinguishes below-floor from space-unreadable.

## Multi-machine posture

LocalVerifyService.ts contributes to the verifier hash. Deploy matching builds to the coordinator and peers together. Peer-only workers keep their existing policy. After installation read localStartMinFreeKiB on the coordinator boot event or observe a declined start. That live proof is still outstanding.

## Rollback cost

Revert the group and install matching verifier builds together. No queue conversion is required. Restore the manual space check before relying on the earlier scheduler.

## Seen before

- **Searched:** The consecutive-run disk policy and the automatic start path.
- **Found:** On 2026-12-18 a review found that automatic verification could start without the free-space check. The 28 GiB filing threshold serves a different purpose.
- **Differs:** The automatic coordinator now enforces the consecutive-run reserve at local selection.

## Evidence

The earlier implementation passed focused checks on December 18. The current revision also covers the case where the coordinator reserves a main-branch check for itself. Low or unreadable space leaves that work queued locally. A peer remains eligible for other work under the existing policy. The new test checks that the reserved run starts once space reaches the minimum. The current revision requires its own verification.

## Second-pass review

**Reviewer:** private_design, independent Codex reviewer

The reviewer found that the path for a reserved main-branch check returned before the disk check. After the correction, the reviewer confirmed that both initial selection and the check after reading the branch apply the same minimum. The reviewer checked the peer reservation and the recovery test and concurred with draft checks. This was a static review.
