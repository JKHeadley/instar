---
title: "Green pull request auto-merge: the fleet rung"
slug: "green-pr-automerge-fleet-rung"
date: 2026-12-18
author: echo (maturation build session, CMT-5089)
parent-spec: docs/specs/green-pr-automerge-enforcement.md
parent-principle: "Maturation Path — Test Agent → Development Agent → Fleet"
eli16-overview: green-pr-automerge-fleet-rung.eli16.md
review-convergence: "2026-12-21T10:25:50.589Z"
review-iterations: 6
review-completed-at: "2026-12-21T10:25:50.589Z"
review-report: "docs/specs/reports/green-pr-automerge-fleet-rung-convergence.md"
related-work-review-sha256: be48094bec4f13fc13a61d60ce31907cd5db53d4d4070bbe6e024ad9bc8d88cd
cross-model-review: "codex-cli:gpt-6.3-astra"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (agent approval under Rule 82: amends neither the constitution nor a CODEOWNERS path), on Ladder Operations' handback 37b30dce asking for a converged governing fleet amendment; re-approved 2026-12-20 after the correction in the convergence report (an unsaved stop fails closed; a stop holds on the machine that set it); re-approved 2026-12-21 after one wording change (see Edit after convergence in the report)"
approved-date: 2026-12-21
---

# Green pull request auto-merge: the fleet rung

This amends docs/specs/green-pr-automerge-enforcement.md (converged 2026-06-13, approved by Justin on
2026-06-12). That approval stays on the parent as history; it is not carried over to this amendment.
The amendment changes only the switch's default, one detector's consequence, the boot rule, guard
posture and how existing agents receive the default. Everything else in the parent stands.

**Governing standards:** Maturation Path (Test Agent → Development Agent → Fleet), the feature ladder's
fleet rung (src/data/feature-ladders.json, `monitoring.greenPrAutoMerge`); Signal vs. Authority (the
detector's only new authority is to stop); Structure over Willpower (the parent's single-agent
precondition moves from a checklist line into code).

## Problem statement

Scope note: the watcher merges pull requests in the instar repository that the agent itself authored.
Only an agent that develops instar has such pull requests, so on every other agent the fleet default
is on and there is nothing to merge. The fleet rung here is the default; who may merge stays bound to
the credential the parent names.

The watcher that merges an agent's own green pull request (`monitoring.greenPrAutoMerge`) has been
off for the fleet and switched on by hand for Echo only. Its ladder entry reached its fleet rung on the
2026-12-18 reading: 186 merges against a target of 50, 84.2% of 221 attempts merged against 60%, and
zero merges at an unexpected head across 32,658 checks against a harm ceiling of zero. Both model
families reviewing the promotion (docs/research/feature-maturation/reviews/2026-12-14, 2026-12-16 and
2026-12-18) recommended it, each asking that an unexpected-head merge halt the watcher by itself.

Two constraints shape the change:

1. The parent calls the operator-token phase "the single-dev-agent phase" and requires the credential
   to be "migrated to a scoped GitHub App before any second agent is armed" (parent, threat model).
   No such credential exists (src/core/githubRuntime.ts has none). Until it does, at most one agent may
   merge.
2. Existing agents carry the old default `enabled: false` on disk, written by the add-missing
   defaults. A saved `false` cannot be told apart from an operator's deliberate off.

## Proposed design

1. **Default on.** ConfigDefaults sets `monitoring.greenPrAutoMerge.enabled: true`. The key leaves
   `DARK_GATE_EXCLUSIONS` (src/core/devGatedFeatures.ts) and the dark-gate golden list.
2. **The single-agent precondition enforced in code.** `greenPrBootDecision` (greenPrAutomergeWiring.ts)
   builds the watcher only when ALL hold: the install has an analyzable instar checkout with the
   installed safe-merge; `config.developmentAgent === true`; and the agent's resolved namespace
   (`agentNamespace`, else `projectName`) equals `GREEN_PR_OPERATOR_TOKEN_AGENT` (`'echo'`, the parent's
   single development agent). `developmentAgent` alone is a per-agent flag that any number of agents
   may set, so it cannot stand for "one agent". The pin is a configuration guard, not an identity
   proof: the agent's own config supplies the name. What actually limits merging is GitHub: merging a
   pull request in the instar repository needs a credential with merge rights there, and the only one
   in use is the operator token on Echo's machines. The pin keeps the new default from arming any
   other agent by accident; it does not claim to stop someone who copies Echo's name and credential,
   which the parent's threat model already treats as credential compromise. Anywhere else no watcher is built and the routes answer
   503, as on a plain install today. An agent other than the pinned one that was armed by hand loses its
   watcher on this update. Any GitHub auto-merge request it had armed stays on GitHub with no watcher
   reconciling it; GitHub's `expectedHeadOid` is checked when the request is enabled, not held as a lock,
   so a later push by someone with write access could land an unverified head. The release note tells
   the operator of such an agent to turn off auto-merge on its open pull requests before updating. No
   agent other than Echo is known to be armed. Arming still needs the per-agent `expectedGhLogin`; the pinned
   agent without it is built, not started, and logs one dim "not armed" line instead of a red error
   (`greenPrStartOutcome`). Widening the pin belongs to the scoped GitHub App change the parent names;
   this amendment does not plan or schedule it.
3. **The harm metric stops merging.** (In dry-run, nothing is written or disarmed: the watcher audits
   `would-halt-on-unexpected-head` only, since a dry-run watcher merges nothing.) When reconciliation finds a pull request merged at a head the
   watcher did not arm (`merged-at-unexpected-head`, compared exactly as the auto-arm handoff spec
   defines: the PR's final head against the armed head, never the squash commit), it sets the
   existing rollback latch (`GuardLatchStore.set('rollback', reason)`, the same latch the manual stop
   route sets), disarms every other armed pull request on the tick's own state through the existing
   disable-auto path, and ends the tick with `disabled:rollback` before discovery, so nothing else is
   armed or landed in that pass. It audits the event and raises one attention line. An arm already
   running when the stop lands can finish after the disarm sweep; when an arm returns, the watcher
   re-checks the fence and the latch and, if merging is stopped, disarms that pull request at once
   (`disarmed-after-halt`, or `disarm-failed` plus an attention line naming it).
   - Each `set()` mints a fresh latch id. The stop carries no origin, so it reads as operator-class;
     `POST /green-pr-automerge/release` refuses any stop that is not agent-class (403 `operator-stop`),
     so only the operator's PIN clears it. An agent-class stop already present stays a separate id.
   - A disarm that fails is audited (`disarm-failed`) and the stop's attention line names that pull
     request ("could not disarm #N, which may still merge on GitHub"). While the stop is set no tick
     runs reconciliation (the parent's latch-gated tick), so that pull request is not re-read until the
     operator re-enables merging; the attention line is the hand-over. `GuardLatchStore.set()` logs a failed disk
     write instead of throwing, so the production `haltMerging` asks the store whether the write was saved
     (`lastWriteSaved()`) and throws when it was not. When `haltMerging` throws, the failure is audited
     (`halt-failed`), the tick that detected it returns `disabled:halt-failed`, the watcher stops its
     own tick loop (its guard row reads `off-runtime-divergent` from then on), and every later tick in that process, the
     manual `POST /green-pr-automerge/tick` and the local-verify handoff included, returns
     `disabled:halt-failed` without acting (fail closed until restart). A tick already running is caught too: a handoff tick re-checks the fence
     after waiting for an attempt in flight, and every merge attempt re-checks the fence and the latch
     gate immediately before the merge step (`skipped:halted-before-merge`). In this case the attention
     line says the stop could not be written, that merging resumes on restart, and asks the operator to
     set the stop by hand. A restart therefore resumes merging without a PIN in this one case; a
     durable fallback marker was not added because a disk that refuses the latch file would most likely refuse
     a marker too (accepted risk, recorded in the convergence report). This fence is per process, and a peer
     that takes the lease is not stopped by it; the attention line is what reaches the operator. The disarms still run.
4. **Guard posture that can fail.** The watcher registers its guard runtime (`guardStatus()`) whenever
   it is BUILT, that is on the pinned development agent only. There a built watcher that did not start
   (broken invariant, configuration issue) reads `off-runtime-divergent`, and a running one reads
   `on-confirmed` when its tick is fresh, `on-stale` when it is not, and `on-dry-run` in dry-run. The tick keeps
   running while the rollback stop is set (it only skips), so the row can read `on-confirmed` with
   merging stopped; that is why the graduation criterion checks the stop separately. The pinned agent with
   no `expectedGhLogin` (for example a standby machine) also reads `off-runtime-divergent`; that is
   intended, since config says on and nothing merges there. The manifest entry becomes `defaultEnabled: true`, `expectRuntime: false`: every other
   agent has the switch on and correctly builds nothing, and `expectRuntime: true` would show it as
   `missing` (Echo already read `missing` before this change). Two existing states follow, both
   accepted as true descriptions: an agent with the default on and no watcher reads `on-unverified`
   with `runtimeReason: not-instrumented` ("config on, nothing running here"), and an agent that kept a
   saved `false` reads `off` with `offClass: diverged-from-default`, because it now differs from the
   default. Neither raises a notice.
5. **Existing agents: no migration code.** An agent with no saved `enabled` receives `true` from the
   existing add-missing defaults on update (`applyDefaults` with `getMigrationDefaults`). A saved value
   is never changed, `false` above all: the update cannot prove a saved `false` is an old default, and a
   login added later would turn a silent flip into live merging. (Attempt 1's one-time flip was
   withdrawn after Ladder Operations' handback 4b8f7328.)
6. **Wiring stays out of startServer.** server.ts is at the TypeScript control-flow limit, so the boot
   rule, start rule and boot log lines live in greenPrAutomergeWiring.ts; startServer only calls them.

## Decision points touched

- Build the watcher only on the single pinned development agent with an instar checkout — invariant; basis: external-constraint; evidence: the parent spec's threat model allows the operator token only in "the single-dev-agent phase" and requires a scoped GitHub App "before any second agent is armed"; no such credential exists in src/core/githubRuntime.ts, and GitHub refuses a merge from any credential without merge rights on the repository, so the pin is the config-side guard and the credential is the floor.
- Start a built watcher only when its timeout invariant and configuration hold (login and namespace set) — invariant; basis: irreversible-consequence; evidence: a merge to main cannot be undone by the watcher, and without expectedGhLogin it cannot confirm a pull request is the agent's own.
- Stop all merging when a pull request merged at an unarmed head — invariant; basis: irreversible-consequence; evidence: that merge already landed code on main at a head this watcher's green floor and safe-merge verification did not check (it may have been verified some other way, for example by a maintainer; the stop does not assume otherwise, it waits for a person to look), the ladder's harm ceiling for this event is zero, and continuing to merge would compound an unexplained event; the stop is reversible by the operator's PIN.
- Keep every saved `enabled` value on update — invariant; basis: enumerable-domain; evidence: the saved state is one of true, false or absent, and absent is the only state that provably carries no operator choice.
- Guard manifest `expectRuntime: false` with a runtime registered whenever the watcher is built — invariant; basis: enumerable-domain; evidence: the watcher is built exactly where greenPrBootDecision returns build, so a runtime row exists exactly where a watcher could run, and nowhere else.

## Detector declaration (verify the state, not its symbol)

- **Symbol:** on the merged read, the PR's final head (`autoMergeRequest.expectedHeadOid`, else
  `headRefOid`) differs from the episode's `armedHead`.
- **State claimed:** the pull request merged at a head this watcher did not arm.
- **Corroboration:** the final head comes from GitHub's own record of the merged pull request and the
  armed head from the watcher's persisted arm record; the comparison is exact equality (the auto-arm
  handoff spec's squash precision rule), not a heuristic. The audit row keeps both heads and the merge
  commit for review.
- **Unmeasurable:** a merged read with neither head field, or an episode with no recorded `armedHead`,
  is unknown, not confirmed. The watcher stops on it anyway: for an authority that merges, stopping is
  the least-harmful action, and the operator's PIN reopens it after a look at the audit row. A failed
  read is also unknown: the merge outcome is not known, so nothing is stopped or reaped, the episode
  stays armed and is re-read every tick, and the parent's armed-overdue surfacing applies after 24 hours.

## Escalation class

The unexpected-head merge is class **irreversible** (code already on main), so it escalates on the
same tick (one attention line) while the stop is set; no heal-first delay applies. The stop itself is
the remediation; it is the existing rollback latch. No new watcher or recurring notice source is added.

## Multi-machine posture

- Default and boot rule: per machine, applied on update. A machine that kept a saved `false` stays off
  while a peer that had no saved value turns on; that is the parent's R7 per-machine arming, unchanged.
- Rollback latch: effective on the machine that set it. The store writes each stop to the replicated
  journal, but no machine reads its peers' stops yet (`readPeerLatches: () => []` in server.ts, noted there
  as a read surface not built yet, and the same before this change). A machine that takes over the lease is
  therefore not stopped, whether the stop was automatic or manual. The alert says so. This amendment does
  not wire that read: stops recorded in the past on other machines could then start blocking merges, which
  is a change of behaviour with its own review.
- Guard runtime: proxied-on-read. Each server registers the watcher it built; the merged read is the
  existing `GET /guards?scope=pool`, which lists every registered machine's posture.
- Watcher tick, armed episodes and merging: lease-serialized and per-machine as in the parent; unchanged.

## Frontloaded Decisions

- Saved `false` values are kept, not flipped (Ladder Operations 4b8f7328, 2026-12-18).
- Exactly one agent may merge until a scoped GitHub App credential exists (parent spec); pinned in code.
- The automatic stop is operator-class and PIN-only, the same as the manual stop.
- The stop fires on an unknown head as well as a confirmed mismatch (least-harmful direction).
- Tier 2, with this amendment as the governing spec (Ladder Operations, 2026-12-18).

## Open questions

*(none)*

## Maturation plan

- **test-agent-live:** covered by the parent's earlier rungs; this amendment's own pieces are proven by the e2e lifecycle test (plain install inert, non-development and second development agents not built, unarmed agent not started, armed agent alive with its halt seam).
- **dev-agent-live:** Echo, armed since the parent shipped; the 2026-12-18 ladder reading is the evidence.
- **fleet:** this change: default on for every agent, merging only on the single armed development agent.
- **graduation criterion:** after 14 days on release (the ladder entry's own window and thresholds), the ladder still reads merged-at-unexpected-head 0, prs-merged at least 50 and merge-success-share at least 60%; Echo's `GET /guards` row for this watcher reads `on-confirmed`; no rollback stop is set (`GET /green-pr-automerge` shows the latch clear on every machine that held the lease in the window); and `logs/green-pr-automerge.jsonl` on every machine that held the lease in the window holds no `halted-on-unexpected-head` or `halt-failed` row inside the window (either one resets the window).
- **dark-window:** none.
- **ladder:** monitoring.greenPrAutoMerge

## Rollback

- Per agent: `monitoring.greenPrAutoMerge.enabled: false`, which no later update changes, or the
  existing rollback stop.
- Whole change: do NOT revert greenPrBootDecision. A plain revert would keep the `true` the default
  wrote to disk while removing the single-agent rule, so any agent with an instar checkout and a login
  would start merging. Roll back with a forward change that sets the default back to `false` and keeps
  the boot rule; agents that already hold `true` stay inert unless they are the pinned, armed agent.
- Installing an earlier release on an agent: the earlier code has no boot rule and reads the saved
  `true`. It starts only with an instar checkout AND an `expectedGhLogin` set (the fleet default leaves
  the login empty), and it still needs a credential GitHub accepts for merging. Because a login could be
  added after the downgrade, and a checkout could be cloned later, set `enabled: false` before
  installing an earlier release on any agent other than the pinned one, whatever it has today.

## Related work

```related-work-json
{
  "observedAt": "2026-12-18T19:47:52Z",
  "paths": [
    "src/monitoring/GreenPrAutoMerger.ts",
    "src/monitoring/greenPrAutomergeWiring.ts",
    "src/core/devGatedFeatures.ts",
    "src/monitoring/guardManifest.ts",
    "src/config/ConfigDefaults.ts",
    "src/core/PostUpdateMigrator.ts"
  ],
  "keywords": [
    "greenPrAutoMerge",
    "green-pr-automerge",
    "merged-at-unexpected-head",
    "fleet rung",
    "deliberate-fleet-default"
  ],
  "semanticScope": "Turning the green pull request auto-merge watcher on by default for every agent (maturation fleet rung) and making a merge at an unarmed head stop merging by itself.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent (35 items) read 2026-12-18 19:48Z; no project names green pull request auto-merge or its fleet rung.",
      "locator": "evidence:get-projects-20261218-1948",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep -l -i -E 'greenPrAutoMerge|green-pr-automerge|merged-at-unexpected-head' under docs/specs on origin/main 67d70bf5 (28 files); read the ones that define the watcher, its rollback and its dark-gate status.",
      "locator": "repo:docs/specs",
      "matchCount": 5,
      "matches": [
        {
          "ref": "docs/specs/green-pr-automerge-enforcement.md",
          "decision": "extend",
          "reason": "The approved parent design; this spec is its fleet-rung amendment and keeps its scoped GitHub App precondition."
        },
        {
          "ref": "docs/specs/mergerunner-auto-arm-handoff.md",
          "decision": "extend",
          "reason": "Defines merged-at-unexpected-head as an audited signal; this spec turns that signal into an automatic stop."
        },
        {
          "ref": "docs/specs/green-pr-agent-stop-release.md",
          "decision": "reuse",
          "reason": "Defines agent-class versus operator-class stops; the automatic stop here carries no origin, so it stays operator-class and PIN-only."
        },
        {
          "ref": "docs/specs/DEV-AGENT-DARK-GATE-TEETH-SPEC.md",
          "decision": "reuse",
          "reason": "Defines the dark-gate exclusion list this switch leaves; no change to the list's rules."
        },
        {
          "ref": "docs/specs/feature-maturation-ladder.md",
          "decision": "reuse",
          "reason": "The ladder whose fleet rung this change advances; its metrics are read as they are."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "The 100 newest open pull requests, checked by changed file path for the green-PR watcher files, devGatedFeatures.ts and guardManifest.ts.",
      "evidence": "gh pr list --state open --limit 100 with files, 2026-12-18 19:48Z: six open pull requests touch devGatedFeatures.ts or guardManifest.ts for other features; none touches the green-PR watcher.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4394",
          "decision": "set-aside",
          "reason": "Adds its own subscription-pool entries to devGatedFeatures.ts and guardManifest.ts; a text overlap in shared lists only."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4166",
          "decision": "set-aside",
          "reason": "Adds an app-conversations entry to devGatedFeatures.ts; unrelated feature, shared list only (as are #4068, #4026, #3832, #3831)."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-12-11 (134 pull requests), checked by changed file path, 2026-12-18 19:48Z; the merges touching the watcher are on main 67d70bf5, which this change is built on.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Apr+is%3Amerged",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4713",
          "decision": "reuse",
          "reason": "Failed GitHub calls explained in the watcher journal; already on the base, untouched here."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4690",
          "decision": "reuse",
          "reason": "A failed pull request read is retried rather than taken as vanished; the reconciliation this change adds a stop to depends on it."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4665",
          "decision": "reuse",
          "reason": "Paged open pull request list for discovery; already on the base, untouched here."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives (3131 items) read 2026-12-18 19:48Z, filtered for auto-merge, green pull request and maturation terms.",
      "locator": "evidence:get-initiatives-20261218-1948",
      "matchCount": 3,
      "matches": [
        {
          "ref": "initiative:green-pr-automerge-enforcement",
          "decision": "extend",
          "reason": "The active initiative for the watcher; this is its fleet rung."
        },
        {
          "ref": "initiative:mergerunner-auto-arm-handoff",
          "decision": "extend",
          "reason": "Owns the arm-and-reconcile path where the new stop fires."
        },
        {
          "ref": "initiative:feature-maturation-recurring-evaluation",
          "decision": "reuse",
          "reason": "The recurring review that read the fleet-rung numbers and opened CMT-5089."
        }
      ]
    }
  }
}
```
