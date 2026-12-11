# Side-effects review — signed candidate publish retry and provenance wait

**Date:** 2026-12-11
**Author:** Echo, Safe Build Updates

Change class: correction — corrects: https://github.com/JKHeadley/instar/actions/runs/48787955868 — surface: signed candidate build no longer needs a hand re-run after one transparency-log or provenance-lag error

## Summary

`.github/workflows/publish.yml` only. The two halves are separate, as the Chief ordered (025e036a).

**(A) Publish retry, in publish-candidate's "Publish only the verified tarball under the fixed candidate tag" step: the risky half.** Run 48787955868 failed here with `TLOG_CREATE_ENTRY_ERROR` (a 500 from the transparency log); its version never reached the registry. The `npm publish` command is unchanged and now runs at most 3 times, 15 s then 30 s apart. Before every retry, never before the first try, it reads `npm view instar@<exact version> version --prefer-online`. If that version is present, the step exits 0 without publishing again. After a third failure it exits with npm's status. The version comes from the tarball name the ready step built (`instar-<version>.tgz`).

Why "present" counts as success: npm accepts a version only as a whole tarball. verify-candidate then checks that registry entry's sha512 against the verified artifact, along with its provenance and the unchanged stable tags. A present version that is not our bytes therefore still fails, in verify, and is never trusted here.

**(B) Provenance wait, in verify-candidate's "Verify registry integrity, provenance and unchanged stable tags" step: the safe half, reads only.** Evidence from two runs:

| Run | Publish reported | Registry `time` for the version | Lag |
|---|---|---|---|
| 48780601170 | 12:21:13Z | 12:30:34Z | 9 min 21 s |
| 48787426547 | 13:05:17Z | 13:14:35Z | 9 min 18 s |

- Each run logged 18 E404 version reads, 30 s apart.
- The existing version wait (90 × 30 s = 45 min) already covered that lag. It was not what failed.
- Run 48780601170 failed on the next read: `Could not retrieve npm provenance bundle: 404` at 12:30:49Z, 15 s after the version was listed.
- So `registry-evidence` is now retried only on that exact provenance-404 message, every 30 s for up to 10 minutes (21 tries). Any other evidence failure fails at once, as before.

**Recovery after a timeout.** Both waits now end with a line that names the published version and says to re-run the failed verify-candidate job only and not to republish. GitHub's "Re-run failed jobs" (`gh run rerun <id> --failed`) re-runs only failed jobs and keeps the succeeded jobs and their outputs. So publish-candidate does not run again. If it did, the existing "Candidate version already exists" guard would stop it.

## 1. Over-block

None added. (B) can take up to 10 minutes longer before failing on a provenance bundle that never appears.

## 2. Under-block

- **(A):** the read before a retry can miss a version that was published but is not yet readable. Tonight's runs show about 9 minutes of read-after-write lag, longer than the 15 s and 30 s waits.
- **The registry still refuses a second publish of the same version** (E403). So there can never be two publishes, but a lagging read can turn a real success into a red publish job. That run would need a human, as today.
- **The failure we saw:** in run 48787955868, TLOG failed before any upload, which is the case this retry repairs.
- **(B):** reads only. The checks that follow (pack, sha512 verify, smoke install, version) are unchanged.

## 3. External surfaces

No new route, config, secret or permission. The publish token and its use are unchanged. Each retry prints a GitHub warning or error line.

## 4. Rollback

Reverting the commit restores the single publish try and the immediate evidence failure.

## Second-pass review

**Reviewer:** Echo, Identity

**CONCUR (A, publish retry):** After a publish error, the retry checks the registry for this exact candidate version and exits without publishing if present; verify-candidate still checks the exact artifact digest, provenance and tags. A lagging read can still make a previously successful upload end red when npm rejects a repeat, but it cannot make a second publish succeed or bypass verification.

**CONCUR (B, verify wait):** registry-evidence is repeated only when its provenance fetch returns HTTP 404; the same verification reruns and all other errors fail immediately. The 21 attempts at 30-second intervals cap this wait at 10 minutes. Neither half widens what is trusted.
