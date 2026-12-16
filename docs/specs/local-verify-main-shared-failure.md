---
title: "Main gone red without a merge raises an alert"
slug: "local-verify-main-shared-failure"
date: 2026-12-09
author: echo (Small Failures, Big Delays; Chief 2f74698e)
review-convergence: abbreviated-internal-2026-12-09 (one independent harm-only reviewer on the staged tree, under the operator's one-review-round rule)
approved: true
approved-by: "echo (agent approval under Rule 82: no CODEOWNERS path), on the Chief of Staff's assignment 2f74698e and go 821bdffb"
approved-via: "The Chief of Staff assigned the miss (2f74698e) and approved tree e36966c7 (821bdffb); Increasing Throughput gave the harm-only CONCUR (0ff190c9)."
eli16-overview: local-verify-main-shared-failure.eli16.md
parent-principle: "Observability — you can't tune what you can't see"
related-work-review-sha256: 48cf97f05872039d65fe98ddeda459cad2cfb11f98ae99c76823adea290c3418
---

# Main gone red without a merge raises an alert

## Focused checks on a verified head (December 15)

The trigger rules below still apply. For a healthy, already verified current head with a current independent baseline, the coordinator first checks the final failed files on that head in its local suite slot. The journal records main-focus-queued with stale-head or shared and then main-focus-result. An exact clean result ends the diagnostic without changing main health, refreshing any baseline or clearing the change’s failure. A reproduced failure queues a full verification. Inconclusive evidence also queues full verification and raises an alert. Independent full checks take precedence and a change of head discards the old file selection.

## Problem

The test line judges `main` only by a verify of `main` itself. That verify runs when main's head
changes (a merge), as the re-run after a first failure, or once main has gone unverified too long
(`MAIN_HEALTH_LIMITS.unverifiedSuspectMs`, 3 hours). A test that breaks with time, such as a fixed
date running out, or with the environment turns `main` red with no merge. Then no `main` verify
runs, main health stays `healthy`, and every change verified on that head fails.

On 8-9 Dec 2026 `main` stayed at 9652a7e0 and was red from about 22:50 PT until #4452 merged at
00:16 PT, 86 minutes. The verifier log (`logs/local-verify.jsonl`) has no `main-health` transition
in that window, so the daily red-minute count read 0. The verify journal shows the red plainly:
#4446 (06:53Z) and #4450 (07:47Z), both verified on base 9652a7e0, failed finally on
`tests/unit/antigravity-server-wiring.test.ts`, a file neither change touches.

## Design

1. `src/localVerify/sharedFailureWatch.ts` adds `SharedFailureWatch.note(mainHead, {pr, baseSha, files})`.
   It counts, per test file, the different changes verified on the current `main` head that failed
   finally on it. The first time two different changes share a failed file, it returns that file
   and the changes. It fires once per head and resets when the head changes. Changes verified on
   an older base are ignored.
2. `LocalVerifyService` feeds it from the block that already records a change's final failures for
   the likely-failing list (same filter: not `main`, not derived, outcome `failure`, re-run cut-offs
   excluded). On a hit it writes one audit row (`main-shared-failure`) and raises one signal,
   `local-verify:main-shared-failure:<head12>`, which `localVerifyWiring` marks HIGH. It then
   enqueues a `main` verify of the current head when health is `healthy` or an unknown-state
   suspect.
3. Merge admission does not change. The triggered `main` verify takes the existing two-strike path:
   a failure makes main `main-suspect` (repair-only merges), and the re-run failing makes it
   `main-red` with its own signal. A green verify leaves main healthy, and the cost was one verify.

## The one-change case (Chief 821bdffb)

If a fixed date runs out while only ONE change is in the line, one failure is not enough to call
`main` red, because that change may have caused it. The `unverified-too-long` clock does not cover
this case. It starts only when a head is observed that differs from the last green head
(`MainHealth.noteHeadObserved`), so with no merge it never starts, and shortening the 3-hour timer
changes nothing. The case lasts until a second change fails the same file on that head (this
detector fires then), or until the next merge, whose post-merge `main` verify fails. With an idle
line and no merges it is unbounded.

The stale-head trigger bounds it (second car, 9 Dec). `SharedFailureWatch.noteHead` records when this
machine first saw the current `main` head; `LocalVerifyService.noteMainHead` calls it on every head
read. When ONE change fails finally on a head unchanged for at least `STALE_HEAD_MS` (2 hours), the
watcher returns `stale-head` once per head, and the service enqueues a `main` verify with no alert.
If `main` itself then fails, main health's own path alerts. A head newer than 2 hours was verified
when it merged. A restart restarts the head's age, so the verify can only come later, never sooner.
The Chief's first shape, one change failing a file it does not touch, replayed to 81 `main`
verifies in 12 days: 124 of 141 failed change runs fail a file they do not touch, through imports.
Gating on the head's age instead costs 16, and the touched-file test changes nothing at that gate
(the saved result holds no changed-file list), so it is left out. On an idle line the case is now
bounded at 2 hours after the first failure on an unchanged head.

## Replay

Over the 526 journal records from 27 Nov to 9 Dec, the rule fires on 9 Dec at 07:47:22Z (#4450 after
#4446). That is 29 minutes before #4452 merged and well inside the red window. Across the 12 days
it fires 7 times in all, so a `main` verify triggered this way is a rare, bounded cost. The
stale-head trigger fires on 9 Dec at 06:53Z (#4446 alone), 54 minutes earlier, and 16 times in 12
days (9 with a 3-hour gate).
`tests/unit/sharedFailureWatch.test.ts` replays 9 Dec and covers the no-fire cases: one change
failing twice, different files, an older base, no known head.

## Harms checked (one round, one non-author)

Increasing Throughput, CONCUR 0ff190c9: the action is a normal `main` verify and one alert, with
merge admission unchanged. A false positive spends one verifier run. None of the five named harms
applies.

## Rollback

Revert the commit. The watcher holds no state on disk.

## Related work

```related-work-json
{
  "observedAt": "2026-12-09T17:04:11Z",
  "paths": [
    "src/localVerify/LocalVerifyService.ts",
    "src/localVerify/mainHealth.ts",
    "src/localVerify/localVerifyWiring.ts",
    "src/localVerify/likelyFailingList.ts"
  ],
  "keywords": [
    "main-red",
    "main health",
    "main verify",
    "unverified-too-long",
    "likely-failing"
  ],
  "semanticScope": "How the test line notices that main itself is red, and when it verifies main.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent (33 items) read 2026-12-09 17:04Z; projects whose purpose touches the test line were considered.",
      "locator": "evidence:get-projects-20261209-1704",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project:small-failures-big-delays",
          "decision": "reuse",
          "reason": "The owning project; the Chief assigned this miss to it (2f74698e)."
        },
        {
          "ref": "project:pipeline-strategy",
          "decision": "set-aside",
          "reason": "Plans throughput levers; it does not judge main's health."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep -l -i -E 'main-red|main health|mainHealth|main-suspect' under docs/specs on origin/main ca599f69; read the matches about main health.",
      "locator": "repo:docs/specs",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/local-verify-merge-authority.md",
          "decision": "extend",
          "reason": "Defines main health, the post-merge main verify and the two-strike main-red; this adds one more trigger for that verify."
        },
        {
          "ref": "docs/specs/local-verify-main-age-survives-restart.md",
          "decision": "set-aside",
          "reason": "Keeps the unverified-too-long clock across restarts; that clock starts only on a new head, which is why it misses this case."
        },
        {
          "ref": "docs/specs/local-verify-main-red-hold.eli16.md",
          "decision": "set-aside",
          "reason": "What the line does once main is red; this spec only makes the red visible sooner."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "The 100 newest open PRs, checked by file path for src/localVerify mainHealth, LocalVerifyService and mainRedHold.",
      "evidence": "gh pr list --state open --limit 100 with a file-path filter, 2026-12-09 17:03Z: no matches.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged, merged since 2026-12-02, with a file-path filter for src/localVerify mainHealth and mainRedHold, 2026-12-09 17:03Z: no matches.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "The same GET /projects read; no project owns main-health detection besides Small Failures.",
      "locator": "evidence:get-projects-20261209-1704",
      "matchCount": 1,
      "matches": [
        {
          "ref": "project:small-failures-big-delays",
          "decision": "reuse",
          "reason": "Owner of the red-main detector miss."
        }
      ]
    }
  }
}
```
