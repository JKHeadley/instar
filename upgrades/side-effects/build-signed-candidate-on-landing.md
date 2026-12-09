# Side effects: a signed candidate build on every landing

## What changes

`.github/workflows/publish.yml` gets one new job, `dispatch-candidate`, plus a split concurrency group. On each push to `main`, while `.instar/release-tier.json` says `hold`, the job starts the existing signed-candidate run (`workflow_dispatch` with `source-sha` = the pushed commit). If the tier is not `hold`, or `main` has already moved past the pushed commit, it does nothing. Candidate runs now queue in their own concurrency group (`publish-candidate`), so a later push run cannot cancel a waiting candidate.

Why: while the tier is `hold`, the push path publishes nothing, so a landing had no installable build until someone dispatched one by hand. On 2026-12-08 that cost about 60 minutes between a landing and the Studio install. The Chief approved one hosted build per landing (message 46292756).

## Side effects, by real harm

- Machine down with no way back: none. The workflow installs nothing on any machine.
- Data lost: none.
- Owner item or credential: none. The job uses `github.token` with `actions: write` and `contents: read`; its script is fixed and takes no outside input (`head_commit.message` appears only in the `if:`).
- Wrong message or wrong version to a person: none. The candidate publishes only to the `signed-candidate` dist-tag, never `latest`; `require-hold` and the source-sha check stop a stale candidate before publishing.
- Money: none. Public repository; standard hosted runners. Each landing adds one candidate run.
- Loop: none. The job runs only on `push`; the only job that pushes to `main` adds `[skip ci]`, which the job skips, and it does not run while the tier is `hold`.
- The `npm-publish` environment was read on 2026-12-09 00:06 PT: no required reviewer, no wait timer, deployment branch policy `main` only. A dispatched candidate on `main` does not park.

## Rollback

Revert this one commit. Nothing else depends on it.

## Second-pass review

**Reviewer:** independent general-purpose review subagent (non-author), 2026-12-09 00:08 PT

Verdict: no real harm. Checked against the full file: no loop, no wrong version to users (candidate only on `signed-candidate`, `latest` checked before and after), no injection, no widened permission in practice, no money (public repo runners). Noted: while the tier is `hold`, the push run still builds the macOS desktop host, so each landing now runs two macOS builds; free on a public repository.
