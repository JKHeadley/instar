---
title: "A recreated session is not sent back to an account the proactive swap is moving it off"
slug: "respawn-keeps-last-account"
author: "echo (token-pacing)"
eli16-overview: "respawn-keeps-last-account.eli16.md"
parent-principle: "Structure beats Willpower"
lessons-engaged: "P2 Signal vs. Authority (the record only chooses among accounts the resolver accepts); P20 Verify the State, Not Its Symbol (same-conversation check, unmeasurable = normal pick); L7 bug-fix evidence bar (reconstructed sequence tested, no live replay, stated)"
status: "draft"
approved: true
approved-by: "Echo (Token Pacing), the author's own spec, after one non-author review by Ladder Operations: HOLD on round one (an unmeasured preferred account could override the normal pick), fixed, then PASS on the corrected diff; unit, integration and type checks pass on that diff; re-approved after one wording change in Known limit 6 (one word reworded, no change in meaning) and a re-stamp"
review-convergence: "2026-12-20T11:01:42.438Z"
review-iterations: 6
review-completed-at: "2026-12-20T11:01:42.438Z"
review-report: "docs/specs/reports/respawn-keeps-last-account-convergence.md"
related-work-review-sha256: ef114c8bddccfd6d44aeb2088010bbc28c7dcf0446f739e16a58e0449a40504d
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "cross-model script returned timeout after about 6 s in all six rounds (direct codex exec succeeds; manual gpt-6.3-astra passes ran rounds 2-6 as supplementary)"
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 3
---

# A recreated session is not sent back to an account the proactive swap is moving it off

Parent principle: Structure beats Willpower. The spawn path itself avoids re-placing a resumed conversation onto an account the running proactive swap moves sessions off, instead of relying on a later swap to repair it.

## Problem statement

Reported by the operating session (the records were not re-read for this spec): a topic session on a development agent was moved from one subscription account to another by an account swap, and the swap ledger recorded the move. About an hour later its tmux session was recreated under the same name and came back on the account it had been moved away from, with no swap row for that second change. Whether the first account was inside the band this change addresses at that moment is not established.

Mechanism, reconstructed from origin/main cf646c965d (the incident's swap-ledger row and placement records were not read for this spec):

- The topic respawn in `src/commands/server.ts` (`spawnSessionForTopic`) calls `SessionManager.spawnInteractiveSession` without an account unless the caller is the swap path itself (`accountSwap`).
- With no caller-supplied config home, `spawnInteractiveSession` asks the wired spawn-account resolver for an account (`poolAccountForSpawn`), passing only the model and the session name.
- Both resolvers are fresh choosers with no memory of the conversation: the default `UsageWallRescue.spawnAccount`, and the resolver used when `subscriptionPool.pinSessionsToPool` is true (in `server.ts`). They sort by soonest weekly reset, then by room, and accept any account under the soft threshold (default 90%).

The operating session reports that Echo runs with `pinSessionsToPool: true`, which would make the second resolver the one that chose.

Soonest-reset-first is a recorded pacing rule (cited in the comment on `compareWeeklyReset` in `src/core/windowAwareChoice.ts`), and returning to the first account is correct when that account has room again. The harm this change addresses is narrower. When the proactive swap is enabled (`subscriptionPool.proactiveSwap.enabled`; it is opt-in), it moves a session off an account whose binding utilization reaches its line (`thresholdPct`, default 80%). The spawn resolvers accept accounts up to the soft threshold (default 90%). So when the account a session was moved off is still between those two lines at recreation, the resolver puts the session back on an account the proactive swap moves sessions off, and it is moved again once that swap's brakes allow: a move with no ledger row, followed by another kill and move.

## Proposed design

- **Placement context.** `SpawnPlacementContext` (`src/core/windowAwarePlacement.ts`) gains one optional field, `preferAccountId?: string | null`.
- **Who sets it, and when.** Only the interactive Claude path in `spawnInteractiveSession`, and only when the spawn resumes a conversation (`options.resumeSessionId` is set) and the previous session record for that tmux name belongs to that conversation (`record.claudeSessionId === resumeSessionId`). The new record is saved later in the same function, so `state.findSessionByTmux(tmuxSession)` returns the previous record (a running record if one exists, else the newest). The lookup is fail-open: an error, a mismatch or a missing id means no preference. An explicit caller-supplied config home (the swap path, a session refresh) still wins and skips the resolver, as today.
- **The keep rule.** Each resolver first makes its normal pick. It keeps the previous account instead only when all hold: the proactive swap is running on this machine; the normal pick is at its line by the swap's own predicate (`accountAtPressure(account, line)`, the check `ProactiveSwapMonitor` uses to pick a source); and the previous account passes the resolver's own filters and is under the line by the same predicate. The line is read from the running monitor (`ProactiveSwapMonitor.swapLinePct`, a new one-line getter); with no monitor there is no line and nothing is kept. The monitor is created once at server start when the proactive swap is enabled and is not stopped or replaced while the server runs, so its presence means the swap is running. A placement before the monitor is created (during server start) reads as no line and keeps nothing. In every other case, soonest-reset order decides exactly as today.
- **Policy, stated.** Being at the line is taken as sufficient reason to avoid the account for a resumed conversation that already has an account under the line: it is the account the swap is built to move sessions off. A move is not claimed to be immediate. The per-session dwell or other brakes can delay it, and a falling reading can cancel it.
  - Shared window-aware decision (`decideWindowAwarePlacement`, both resolvers when `subscriptionPool.pacing.windowAwareChoice` is on): a new `proactivePct` argument; the top-ranked account must be at the line, and the previous account must be in `ranked` in the same tier as the top one, under the line, and the ranking must not be a Fable no-room fallback. Without `proactivePct` it never keeps.
  - Default resolver, switch off (`UsageWallRescue.spawnAccount`): the eligible list is built with today's filters (usable for Claude, not the excluded default login, not known walled, a fresh reading, under the soft threshold) and sorted as today; the keep rule is applied to its first entry. The line comes from a new optional dependency `proactiveSwapLinePct`, wired in `server.ts` to the running monitor.
  - Pinned resolver, switch off (`server.ts`): calls a new exported helper `selectAccountKeeping(accounts, opts, preferId, proactivePct)` in `src/core/QuotaAwareScheduler.ts`: `selectAccount` on all accounts, and only if that pick is at the line, `selectAccount` on the previous account alone, kept if under the line. No line, no keep.
- **Shadow row.** `executed` is the account selected for launch (the session record confirms the launch); `newPick` stays the ranking's own pick; `oldPick` stays today's rule (the shadow old rule never applies the preference). A kept pick therefore shows `executed` different from `newPick`, and its `reasons` gain `kept-previous`. Every row where a preference was offered also records `preferredAccountId`, whether it passed the filters in the top tier (`preferredInTopTier`), and the `proactiveLinePct` then in force (optional fields on `PlacementShadowInput`), so missed keeps can be counted as well as kept ones. `differs` stays the ranking against the old rule; kept picks are counted by the `kept-previous` reason and by `executed`, not by `differs`. Rows exist only where the window-aware switch is on.
- **Exclusion gate composition.** The previous account is only chosen from a list that has already passed the resolver's filters, so any filter added to those choosers later (in particular the account-exclusion gate under Related work) applies to it without further change.

The session record is a signal here. It only chooses between the normal pick and an account the resolver already accepts; it grants no authority to launch on an account the resolver would reject.

### Known limits

1. **No live replay.** The move-then-recreation sequence is reproduced in an integration test with a real `SubscriptionPool`, a real `SessionManager` (mocked tmux) and the pinned resolver's switch-off pick (`selectAccountKeeping`); it has not been replayed against a running server, and the switch-on path a development agent runs (`decideWindowAwarePlacement`) is covered by unit tests only. The server closures themselves are not under test.
2. **The incident's cause is reconstructed, not read.** If the first account had dropped under the proactive line by the recreation, returning to it was the operator's rule working, and this change leaves that case as it is.
3. **Resume, same conversation and same name required.** A recreation without a resume id, with a different Claude session id on the previous record, or under a different tmux name picks normally. A stale record still marked running for an older run of the same conversation would be chosen over a newer completed one. Codex placement and the headless `spawnSession` lane are unchanged.
4. **Corroborated walls on the pinned path.** The pinned resolver filters on the reading only; it does not consult the wall rescue's observed-wall memory, for the kept account or for any pick. A kept account that walled with a stale reading costs one wall bounce, as any pick there would.
5. **Fable room.** Neither switch-off path passes the model to its utilization checks, so neither a kept nor a ranked pick is checked for Fable room there. If a model is passed later, `selectAccountKeeping` needs the Fable check before keeping.
6. **Predicate, not the swap's whole decision.** The keep uses the swap's legacy source predicate (`accountAtPressure`) and its line only. It does not replay the swap's target search, dwell, held moves or brakes; with the anti-thrash brakes live the swap's source check (`sourceEligible`) also requires a valid, fresh reading, which the keep does not check. So a kept pick avoids an account that reads at the swap's line, not a proven imminent move. On the window-aware path the top pick's tier and eligibility come from the window-aware ranking, while "at the line" uses the swap's own utilization reading (weekly and five-hour, no Fable window).

## Related work

```related-work-json
{
  "observedAt": "2026-12-20T10:24:21Z",
  "paths": [
    "src/core/SessionManager.ts",
    "src/core/UsageWallRescue.ts",
    "src/core/windowAwarePlacement.ts",
    "src/commands/server.ts"
  ],
  "keywords": [
    "respawn account",
    "spawnAccount",
    "poolAccountForSpawn",
    "account placement",
    "subscriptionAccountId",
    "account exclusion"
  ],
  "semanticScope": "Which subscription account a recreated or respawned interactive session launches on, and whether it keeps the account it was last moved to.",
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Echo agent (35 projects) searched for account, pacing, swap and placement terms; only the token pacing project matched.",
      "locator": "evidence:echo-server/projects-2026-12-20T10:24Z",
      "matchCount": 1,
      "matches": [
        {
          "ref": "token-pacing",
          "decision": "extend",
          "reason": "This change is a placement fix inside the token pacing project: a session moved for pacing must not drift back to the old account on recreation."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs on origin/main cf646c965d listed for account, pacing, pin, swap, resume and wall names.",
      "locator": "repo:docs/specs",
      "matchCount": 4,
      "matches": [
        {
          "ref": "docs/specs/quota-pacing-account-choice.md",
          "decision": "extend",
          "reason": "Both spawn resolvers share the window-aware placement decision defined there; the preference is applied inside its eligible ranking, so its filters and shadow row are kept."
        },
        {
          "ref": "docs/specs/usage-wall-rescue.md",
          "decision": "extend",
          "reason": "The default spawn resolver UsageWallRescue.spawnAccount keeps its usable, not-walled, fresh and soft-threshold filters; the preference only chooses among accounts that pass them."
        },
        {
          "ref": "docs/specs/resume-follows-account.md",
          "decision": "reuse",
          "reason": "Resume placement already follows whatever login the spawn picks; keeping the last account means the transcript is usually already in that login folder."
        },
        {
          "ref": "docs/specs/swap-continuity-antithrash.md",
          "decision": "reuse",
          "reason": "Its per-session dwell decides when a running session may be moved again; this change does not move sessions, it only stops a recreation from re-placing a resumed conversation, and leaves every later move to that brake."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Open pull requests on JKHeadley/instar listed (200) and filtered for account, exclusion, pool, swap, placement, respawn, pacing and wall; none changes the interactive spawn resolver or the respawn account choice.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4017",
          "decision": "set-aside",
          "reason": "Keeps the placement shadow log through a restart; does not change which account is picked."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4394",
          "decision": "set-aside",
          "reason": "Proves a conversation can resume before an account move stops it; the move itself, not a later recreation."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3877",
          "decision": "set-aside",
          "reason": "Explicit account pin for Codex session refresh; this change is Claude placement on recreation without an explicit pin."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Pull requests closed since 2026-11-20 (300) filtered for account, pool, swap, placement, respawn, pacing, wall and pin.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Aclosed",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4611",
          "decision": "reuse",
          "reason": "Fable-aware swap pick: the swap path that sets the account this change keeps."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4596",
          "decision": "reuse",
          "reason": "Counts the Fable window when a Fable session walls so it is moved; the spawn resolvers pass no model to their utilization checks, so the kept account is not checked for Fable room on the switch-off paths (a known limit)."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives on the Echo agent (3239 items) searched for account choice, placement, respawn, swap, pacing and exclusion; the token pacing steps and the account-choice spec matched; no item already covers keeping a moved account on recreation.",
      "locator": "evidence:echo-server/initiatives-2026-12-20T10:24Z",
      "matchCount": 2,
      "matches": [
        {
          "ref": "quota-pacing-account-choice",
          "decision": "extend",
          "reason": "The shared placement decision gains an optional preferred account that is honoured only among its eligible ranked accounts."
        },
        {
          "ref": "token-pacing-5",
          "decision": "set-aside",
          "reason": "Steering by forecast is a separate later step; this change only stops recreation from undoing a move already made."
        }
      ]
    }
  }
}
```

Separate change in progress: every account chooser is to be gated on the operator's account-exclusion record. This change keeps the preferred account inside the existing chooser filters, so that gate applies to the preferred account as well, with no extra wiring.

Smallest useful result: a resumed conversation whose session is recreated is not put back on an account the running proactive swap moves sessions off. Simpler routes considered and the requirement each fails:

- Keep the previous account whenever it is eligible (the first draft): stops the churn, but overrides soonest-reset order for every resumed conversation, leaving expiring room on the sooner-resetting account unused, against the recorded pacing rule. On agents where the proactive swap is off it prevents no churn at all.
- Read the threshold from config regardless of whether the swap runs: keeps conversations on agents where nothing would move them, with the same pacing cost.
- Make every spawn avoid accounts at or over the proactive line: removes the band for fresh spawns too, but changes placement for all sessions and needs its own pacing review; recorded under Left behind.
- Pass the account only from `spawnSessionForTopic`: other recreation paths reach `spawnInteractiveSession` with the same tmux name. Reading the record at the single spawn point covers all of them.
- Pass it as an explicit config home: bypasses every resolver filter, so a walled or excluded account would be forced.

If one step is held, the resolver changes stand alone: an unset preference is a no-op.

Existing code paths this change touches or relies on:

- `src/core/SessionManager.ts` `spawnInteractiveSessionUnlocked`: the pool pin for the interactive Claude lane, and the later `state.saveSession` of the new record.
- `src/core/StateManager.ts` `findSessionByTmux` (`pickSessionByTmux`): running record first, else the newest by start time; read through the 1-second session-list cache.
- `src/core/TopicResumeMap.ts`: the 24-hour resume entries that supply `resumeSessionId`, keyed to the Claude session id reported by hooks.
- `src/core/ProactiveSwapMonitor.ts`: the proactive threshold (`thresholdPct ?? 80`) whose band this change avoids.
- `src/core/UsageWallRescue.ts` `spawnAccount`: the default resolver and its filters.
- `src/core/windowAwarePlacement.ts` `decideWindowAwarePlacement`, `src/core/windowAwareChoice.ts` `rankAccounts` and `ChoiceReason`: the shared tiered ranking and the shadow-row reasons.
- `src/commands/server.ts` pinned resolver and `src/core/QuotaAwareScheduler.ts` `selectAccount` / `selectAccountKeeping`.
- `src/monitoring/AccountChoiceShadowLog.ts` `PlacementShadowInput`: three optional fields for the keep rule's inputs; every reader (read, page and summary routes) passes or ignores them unchanged.

## Decision points touched

| Decision | Classification | Floor, arbiter and rationale |
|---|---|---|
| Whether a recreated interactive Claude session of a resumed conversation launches on its previous account instead of the normal first-ranked account | judgment-candidate | Floor: the previous account is chosen only while the proactive swap is running, when the normal pick is at its line by the swap's own predicate, and the previous account passes the resolver's own deterministic filters and is under that line (top tier, no Fable fallback on the window-aware path); an unreadable record, a different conversation, an unknown id or an ineligible account falls back to the normal pick; an explicit caller home still wins. Arbiter: the existing resolver and, when on, the shared window-aware ranking; later moves stay with the proactive swap and the wall rescue under their brakes. Conservative default: no preference. No new fixed limit: the proactive line is read from the running monitor, and the soft threshold, freshness window and 24-hour resume expiry are existing configured values, reused at the same meaning. |

## Frontloaded Decisions

1. Read the previous account from the session record at the single interactive spawn point, not from each caller.
2. The preference never bypasses a filter: it is applied only inside each resolver's eligible list, never as an explicit config home.
3. Keep only while the proactive swap runs and only against its line: the normal pick at the line, the previous account under it, both by the swap's own predicate. Everything else, and every agent without the proactive swap, follows soonest-reset order as today.
4. The previous record must be the same conversation (`claudeSessionId` equals the resume id).
5. Shadow row: `newPick` is the ranking, `executed` the launch, `oldPick` today's rule; kept picks carry `kept-previous`.
6. Scope is the interactive Claude lane; Codex placement and the headless lane are unchanged.
7. No feature flag: an unset preference, or a machine without the proactive swap, leaves account selection unchanged (a shadow row may gain the optional fields), and rollback is a revert.

## Multi-machine posture

- No new state surface. The preference reads this machine's existing session record and chooses among this machine's pool logins. machine-local-justification: physical-credential-locality — a pool account's Claude login (its config home) lives on the disk of the machine that launches the session, and placement is decided there. A conversation moved to another machine has no previous record there and is placed by that machine's pool as today (left behind below). No replication or cross-machine action is added.

## Evidence (symbol versus state)

- Symbol: the `subscriptionAccountId` on the previous session record for this tmux name, read only when the spawn resumes a conversation and the record's `claudeSessionId` equals the resume id; and the accounts' recorded quota readings.
- State it stands for: the account the conversation's previous session last launched on, and whether the normal pick is an account the running proactive swap moves sessions off.
- Corroboration: the record is written by the spawn that launched the session under that account's config home and rewritten by the swap respawn; the Claude session id comes from hook events, independently of the account tag; the swap ledger records moves independently; the readings are the same ones the proactive swap acts on.
- Unmeasurable (no resume id, a different or missing session id, an unreadable record, an unknown account, no running proactive swap, or a previous account outside the eligible list): no preference, normal pick.

## Maturation plan

- **dark-window:** none. A bounded fix to existing placement; an unset preference is the current behaviour.
- **test-agent-live:** unit tests drive the real `spawnInteractiveSession` with a mocked tmux (first spawn, fresh respawn, other-conversation respawn, resumed respawn), the default resolver with the window-aware switch off and on (kept only against the proactive band; walled, over-threshold, pressured, stale, other-framework and unknown previous accounts ignored), the shared decision (no keep without a threshold; an unmeasured previous account loses to a measured one; the shadow row), and `selectAccountKeeping`. An integration test reproduces the incident sequence with a real pool.
- **dev-agent-live:** Echo's machines from release; only machines with the proactive swap enabled give evidence (not checked for this spec). Development agents run with the window-aware switch on by the development-agent gate, so the placement shadow log is the evidence: `kept-previous` rows, with the session records and swap ledger.
- **graduation criterion:** on development agents, every row that carries `preferredAccountId` is judged both ways against its own recorded `proactiveLinePct` and account readings, using every condition the implementation applies: a keep is required exactly when the `newPick` account reads at or over the line, `preferredInTopTier` is true (the preferred account passed the resolver's filters, including observed-wall memory on the default resolver, and ranks in the same tier), the preferred account reads under the line, and the row's reasons do not include `fable-no-room`. "Reads" means the larger of the row's recorded `fiveHour` and `sevenDay` values (not `fable`), the same windows the swap's predicate uses; a null in either relevant window reads unknown. Such a row must be a kept pick (`executed` = preferred, reason `kept-previous`); every other row must not be. At least one kept row is required; the session record must show each kept launch on the `executed` account; and for kept recreations only, no proactive move of the same session follows within the swap's dwell window unless the kept account's reading crossed the line after placement. "Walled" in this criterion means a recorded reading at 100%; wall bounces from observed walls with stale readings are counted separately. A row whose relevant reading is null or not valid reads unknown, not failed (the row stores only measured or idle readings, so rows with rolled or stale windows are expected to read unknown), and a row without `proactiveLinePct` reads unknown. Rows are also checked for preferences that should have been offered: from the session records, a recreation whose new record has the same tmux name and the same `claudeSessionId` as the previous record must have a placement row carrying that record's account as `preferredAccountId`; one without it counts as failed, and a recreation that cannot be matched to a row reads unknown. No qualifying row in 24 hours reads unknown and extends the window; an agent with the window-aware switch off or the proactive swap off gives no evidence and reads unknown, not passed.
- **fleet:** ships to the fleet with the next release, as built fixes do; rollback is a revert.
- **ladder:** not applicable: a bug fix in existing account placement with no feature flag or ladder entry

## Left behind

- Whether every spawn (not only a resumed recreation) should avoid accounts between the proactive and soft thresholds, and whether the proactive swap's target ranking and spawn placement's reset order should agree, are pacing questions for the token pacing project.
- A conversation moved to another machine does not carry its previous account there; the session pool's move path would need to pass it.
- A conversation moved by hand or by an explicit pin is kept on recreation only under the same rule; no separate memory of manual moves is added.
- Accepted at the review cap (round 6 of 6): the outside model's last design note, that graduation must also catch preferences that were never offered, is folded into the graduation criterion (reconciling recreations from the session records) without a further review round; it is an evidence rule, not a placement, safety or data-loss issue.
- The related-work search did not page exhaustively through every pull request or search the words "session affinity" or "login continuity"; no overlap was found in what was searched.
- Owner for the items above: the token pacing project; this change opens no tracked item itself (handed to the coordinating session with this report).

## Open questions

*(none)*

## Testing

- `tests/unit/window-aware-placement.test.ts`: the keep rule with the window-aware switch off and on; soonest reset wins when the normal pick is under the proactive line; a first spawn and a null preference pick as before; walled, over-threshold, pressured, stale, other-framework and unknown previous accounts are ignored; no keep without a threshold; an unmeasured previous account loses to a measured one; the shadow row (`executed`, `newPick`, `oldPick`, `kept-previous`, and the recorded preference and line on kept and missed rows); `selectAccountKeeping`.
- `tests/unit/interactive-session-pin.test.ts`: a first spawn, a fresh respawn and a respawn of a different conversation offer no preference; a resumed respawn of the same conversation offers the previous record's account.
- The graduation check itself (reading the shadow log and session records) is an evaluation step done at graduation time, not code in this change.
- `tests/integration/subscription-pin-sessions.test.ts`: the reconstructed incident sequence with a real pool: first placement, swap to the second account, recreation while the first is in the proactive band stays on the second, a fresh conversation follows reset order, and a resumed recreation follows reset order again once the first account is back under the line.
- Neighbouring suites `tests/unit/usage-wall-rescue.test.ts` and `tests/unit/claudeReviewerLogin.test.ts` run unchanged.
