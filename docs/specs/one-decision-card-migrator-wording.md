---
title: "One Decision Card Tier 1: two agent-instruction asks with no exit (dangerous-command guard, external-hog arm)"
slug: "one-decision-card-migrator-wording"
author: "echo (One Decision Card project session, echo-one-decision-card)"
parent-principle: "The Person Decides; the Agent Does the Rest (docs/STANDARDS-REGISTRY.md) — a person is asked only for a decision that can actually take effect; applied through the one-card standard (Justin, 2 December 2026, topic 141385, message 153084)"
eli16-overview: "one-decision-card-migrator-wording.eli16.md"
status: "draft"
parent-spec: ".instar/state/handoffs/card-standard-audit/plan-v2.md (Tier 1, 'asks that never arrive or cannot be answered'); ledger-v2.md rows D-032 and D-099"
review-convergence: "2026-12-03T00:40:26.326Z"
review-iterations: 4
review-completed-at: "2026-12-03T00:40:26.326Z"
review-report: "docs/specs/reports/one-decision-card-migrator-wording-convergence.md"
related-work-review-sha256: 84f7dcb487dfdfca6ebcffe48418168911d58aa81dfc6e90adfc4b3e76275a95
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 2
approved: true
approved-by: "echo (One Decision Card session), 2026-12-02 16:41 PST, after reading the round-4 convergence report: no constitution or CODEOWNERS path touched (CODEOWNERS covers only docs/STANDARDS-REGISTRY.md and itself), so the agent approves its own converged spec; Tier 2 by the Chief of Staff ruling of 2 December 16:15"
---

# Two agent-instruction asks with no exit

## Problem

The One Decision Card audit (2 December 2026, main at 71a3820434) found two places where Instar's own instructions to the agent create an ask the person can never settle.

1. **D-032, dangerous-command guard.** At safety level 1 the guard blocks a risky command and prints: "Authorization required: Ask the user whether to proceed with this operation. Once they confirm, YOU execute the command." Nothing reads the user's answer. The hook has no allowance, no token and no state; when the agent re-runs the command after a yes, the same pattern blocks it again. The person is asked, says yes, and nothing happens, or the agent looks for another way round the block. The text lives in three guard artifacts and one note the agent reads:
   - `src/commands/init.ts` `installHooks()` writes an inline copy, two level-1 branches (git/file and SQL), each printing a shorter form of the ask: "Ask the user for explicit confirmation before running this command." **This is what a freshly created agent runs** until its first update.
   - `PostUpdateMigrator.getDangerousCommandGuard()`, two branches. Every update overwrites `.instar/hooks/instar/dangerous-command-guard.sh` with it, and Codex reuses that same file (`installCodexHooks.ts`).
   - `src/templates/hooks/dangerous-command-guard.sh`, the reference copy the parity tests run. No runtime code installs it.
   - `ContextHierarchy` writes `.instar/context/safety.md` once and never overwrites it: "At Safety Level 1 (default): ask user before running." Agents read it as instruction.
2. **D-099, external-hog arm instruction.** `EXTERNAL_HOG_CLAUDEMD_SECTION` tells the agent that arming the live kill needs the dashboard PIN and to "point them at the dashboard". No dashboard page calls `POST /external-hog/arm` (audit r2-E N5). The person is sent to a screen that does not exist.

Both were first built as part of a Tier 1 wording pull request. The commit gate's risk floor put that commit at Tier 2, because it changes `PostUpdateMigrator` (a fleet-wide migration surface). The author reported this rather than declare a lower tier, and the Chief of Staff ruled on 2 December (16:15) to split: these two ship at Tier 2 with full review. That is the agent's audited tier declaration under *Tiered Development*, informed by the floor signal.

## Change

1. **D-032.** In all three guard artifacts (init's inline copy, two branches; the migrator's copy, two branches; the reference template, one shared branch), the text after `BLOCKED: Potentially destructive command detected: <pattern>` becomes:
   - `No reply lifts this block: a yes from the user will not let this command run.`
   - `Do not reach the same effect another way (a different command, a script or file, splitting it up, changing the safety level, or editing this guard). Use only a route that destroys nothing; if there is none, stop and tell the user plainly what is blocked and why — never ask them to run it themselves.`
   The second line deliberately forbids equivalents. The guard matches strings, not effects, so "reach the same result" would have pointed the agent at commands the patterns miss (round-1 security and lessons reviewers). The block itself (exit code 2, which patterns match, the safety level read, the force-with-lease carve-out, the SQL literal-data check, level-2 self-verification) is unchanged. Existing agents get the hook text through the existing always-overwrite in `migrateHooks()`.
   Switching the guard off is named because the guard reads its level from config on every run and nothing guards that file (round-2 reviewers). `ContextHierarchy`'s safety line becomes "At Safety Level 1 (default): blocked. No reply lifts the block, and the safety level and this guard are not yours to change; use a route that destroys nothing, or tell the user plainly what is blocked and why." A new migration step of its own, `migrateSafetyContext()`, called from `migrate()` right after `migrateClaudeMd()`, replaces that line in an existing `.instar/context/safety.md`, matching the whole stock line only (any line ending, or end of file) so a `>`-prefixed quotation is left alone (an identical line inside a fenced example would also match; no stock file has one); absent line, no change. The stale header comments in all copies and in `types.ts` are corrected to match.
2. **D-099.** The sentence "NEVER ask the user to paste the PIN into chat — point them at the dashboard." becomes "No dashboard screen arms it yet, so never send the user to one; NEVER ask the user to paste the PIN into chat." The same section's "When to use" answer, "a real kill needs your PIN arm", sent the user toward the same missing arm; it becomes "a real kill needs a PIN arm and no screen offers that arm yet; read `arm.armed` from the status call before saying whether it is armed." The agent reads the real state instead of inferring it from the missing screen (round-1 external review). A new step in `migrateClaudeMd()` replaces each stale instruction in place for existing agents. Each is matched on its own text but only on the line that carries it (the line with the `/external-hog/arm` route; the "only watching" line), so a maintainer's edit to a neighbouring sentence does not stop the fix, and the passkey section's identical pointer (row D-100) is left untouched (round-3 external review). Absent text, no change; idempotent. D-099 touches no decision point: it is instruction wording only, and the PIN-gated arm route and its checks are untouched. This regex step serves agents on the full CLAUDE.md layout; agents on the reference layout get the corrected section when their core and `.instar/reference/` files are regenerated from the updated template on the same update.

## What this does not do (named, tracked)

Both rows are left honest but without a decision path for the person: for D-032 nothing a person says can lift the block; for D-099 the PIN-gated arm route works, but no dashboard screen or decision card offers it to the owner. Their real fix is a card on the shared decision contract (One Decision Card Tier 2), recorded in `.instar/state/handoffs/card-standard-audit/shared-card-rows.md`. Owner: One Decision Card builds the card, Identity and Security rules the proof. Lift: Identity's ruling plus the shared card's first release. Check date 2026-12-04.
- D-032: a single-use allowance bound to the exact blocked command, consumed from an owner approval with a real identity step (the existing `OwnerApprovedActionStore` is the candidate primitive). Identity and Security's ruling pattern for weakening a guard (D-149, D-080: exact-action owner proof, never the dashboard PIN) applies.
- D-099: arming by an owner-approved card with a real identity step; Identity and Security to rule the method.

## Decision points touched

- Dangerous-command guard level-1 block (pass-through: only the text printed after the block changes; patterns, level, exit code unchanged) — invariant; basis: irreversible-consequence; evidence: for most matched classes (hard reset, forced clean, table or database drop, forced push to a protected branch) the command destroys work or data that cannot be recovered, so the guard is a deterministic safety floor by design; its over-breadth (a delete or truncate on disposable test data) is the D-032 shared-card row, and this change does not alter what it decides.

## Multi-machine posture

- Guard hook text — posture **unified by construction**: every machine's update rewrites its own built-in hook from the same generator, so all machines carry identical text. No state, notices or URLs.
- CLAUDE.md sentence — **unified by construction**: each machine's `migrateClaudeMd()` applies the same idempotent replacement on its own update.

## Frontloaded Decisions

1. Wording now, real exit later: the honest message ships now; the owner-approved one-command allowance is designed with the shared card under Identity's ruling (recorded in shared-card-rows.md). Decided by the Chief of Staff's floor ruling and the project plan's Tier order.
2. No new migration for the hook text: the existing always-overwrite of built-in hooks carries it; the parity tests already bind the copies, and the new test runs all three.
3. No feature flag: the old wording is wrong in every configuration.

## Open questions

*(none)*


## Safety and side effects

- **Behaviour change for the agent:** after a level-1 block it no longer asks the person for a yes that cannot work. It uses a route that destroys nothing, or reports the block. It is told in the same message not to reach the same effect by another command, a script or file, splitting it up, changing the safety level, or editing the guard.
- **No weakening:** nothing that was blocked becomes allowed. The tests run all three runnable copies of the guard and assert exit 2 still happens.
- **Migration:** hook text rides the existing overwrite; the CLAUDE.md steps and the separate safety.md step are each guarded by an exact-text check and are idempotent. The safety.md step is its own migration so it also reaches an agent with no CLAUDE.md (a Codex-only agent still runs the guard) and its record is not lost inside content builds. A fresh agent gets the new text directly from init.
- **Multi-machine:** each machine's update rewrites its own hook and CLAUDE.md, as for every built-in hook and CLAUDE.md wording change. No shared state, notices or URLs.
- **Rollback:** revert and ship a patch. The new texts are accurate in either state, so agents that already updated need no repair.

## Tests

`tests/unit/one-decision-card-migrator-wording.test.ts`: all three guard artifacts (the one init installs, read back from `refreshHooksAndSettings`; the migrated; the template) still block a level-1 git command and a level-1 SQL command with exit 2; none prints the old ask; each prints the new text and forbids equivalents; init's source carries the new text in both branches. The safety.md step replaces the stock line once (CRLF case covered) with no CLAUDE.md present, leaves a quoted copy, is idempotent, and is called from `migrate()`; the "only watching" sentence step likewise. The external-hog section text for new agents; the existing-agent migration replaces once, is idempotent, survives an edited neighbouring sentence, leaves the passkey section's pointer untouched, and leaves agents without the sentence alone. Existing guard suites (database rules, SQL parity, force-with-lease, literal credential) must stay green.

## Foundation findings (engaged, not changed here)

The Standards-Conformance Gate (round 1) flagged three properties of what this change sits on. None is introduced or widened by this change; each is named with where it goes.
- **Signal vs. Authority / Judgment Within Floors — the guard blocks on a pattern match.** The level-1 guard is a deterministic floor on irreversible commands (exit 2 on match), and it cannot weigh context such as an authorized drop of a disposable test table. This change keeps that behaviour exactly, because loosening a safety floor is not a wording fix. The contextual exit (an owner-approved, single-use allowance bound to the exact command, with Identity ruling the proof) is the D-032 row on the shared card. It is recorded in shared-card-rows.md and is the place where judgment within the floor gets added.
- **Mobile-Complete Operator Actions — arming has no phone surface.** True before and after this change; the change only stops the agent from claiming a screen exists. The phone-completable arm card is the D-099 row on the shared card (Chief of Staff, 2 December 16:15), with Identity to rule the method.
- **Codex/Gemini shadow files.** `migrateFrameworkShadowCapabilities` has no external-hog entry, so `AGENTS.md`/`GEMINI.md` never carried the D-099 sentence; nothing to change there.
- **Structure beats Willpower — the "not another way" line is an instruction, not a gate.** The guard matches command strings, and its level lives in a writable config file. Naming the bypasses tells the agent what not to do; nothing enforces it. Enforcing it (guarding the config's safety level, or judging effects rather than strings) is a change to the guard's authority, not its wording, and belongs with the D-032 shared-card row, where the guard gains a real, owner-approved exit. Recorded there.
- **The always-blocked branch hands the person a task.** It says the user must run a catastrophic command themselves (*The Person Decides; the Agent Does the Rest*). It is not a question with no answer, so it is outside these two rows; it is added to the shared-card rows as its own entry so the card work weighs it.
- **Known sibling, tracked elsewhere.** The passkey section's "point them at the dashboard" for PIN routes is ledger row D-100, outside this change.
- **Recall by meaning.** The open-spec search was widened to meaning-adjacent terms and is marked partial with its limit in the related-work evidence.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T00:21:50Z",
  "paths": [
    "src/templates/hooks/dangerous-command-guard.sh",
    "src/core/PostUpdateMigrator.ts",
    "dashboard/"
  ],
  "keywords": [
    "dangerous-command",
    "external-hog",
    "Ask the user whether to proceed",
    "external-hog/arm",
    "sentinel controls",
    "process monitoring"
  ],
  "semanticScope": "Wording of the level-1 block message in the dangerous-command guard and the external-hog arm instruction in CLAUDE.md",
  "mergedLookbackHours": 96,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Running project sessions listed via GET /sessions at 15:53; One Decision Card owns this work; Identity and Security rules proof levels",
      "locator": "evidence:get-sessions-2026-12-02T23:53Z",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project one-decision-card",
          "decision": "extend",
          "reason": "This spec is a Tier 1 item of that project's plan-v2"
        },
        {
          "ref": "project identity-and-security-levels",
          "decision": "set-aside",
          "reason": "Rules the later owner-approved allowance; this change adds no proof mechanism"
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "Searched by the old wording, the arm route, and meaning-adjacent terms (destructive command, single-use allowance or approval, guard override, unblock by owner); over 20 hits were screened by title and summary only, not read in full",
      "evidence": "grep of docs/specs by exact and meaning-adjacent terms; none proposes an owner allowance for the dangerous-command guard or an arm screen; dashboard/ searched for any caller of /external-hog/arm (none; only server files reference external-hog)",
      "locator": "repo:docs/specs/external-hog-zombie-autokill-sentinel.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "docs/specs/external-hog-zombie-autokill-sentinel.md",
          "decision": "set-aside",
          "reason": "Defines the PIN-gated arm route; this change only corrects the instruction that pointed to a missing screen"
        },
        {
          "ref": "docs/specs/EXISTING-AGENT-PRETOOLUSE-HOOK-PARITY-SPEC.md",
          "decision": "reuse",
          "reason": "Establishes that built-in hooks reach existing agents by overwrite; this change relies on that path for the hook text"
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "GitHub returns at most 100 files per PR; file lists of very large PRs may be cut short",
      "evidence": "gh pr list --state open over files and keywords; second pass for D-099: open PRs searched for external-hog, sentinel controls, process monitoring, hog (none)",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3899",
          "decision": "set-aside",
          "reason": "Edits the guard's credential-refusal line, not the level-1 ask; different hunk"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4059",
          "decision": "set-aside",
          "reason": "Edits the gh pr merge gate in the migrator copy; different hunk"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged keyword search, last 96 hours and guard history",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged+dangerous-command",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3707",
          "decision": "set-aside",
          "reason": "SQL literal-data check; behaviour this change keeps unchanged"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3288",
          "decision": "reuse",
          "reason": "Its migrated-plus-template test harness is the pattern the new test reuses"
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "GET /projects returned no rows matching card, identity, guard or hog at 16:25",
      "evidence": "GET /projects filtered by keyword",
      "locator": "evidence:get-projects-2026-12-03T00:25Z",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Maturation plan

- **test-agent-live:** the unit test runs the guard exactly as a fresh agent installs it (through `refreshHooksAndSettings`) and as an update writes it, and runs both migration steps on throwaway agent folders.
- **dev-agent-live:** live on the development agent from the release that carries it. On its next update, check that `.instar/hooks/instar/dangerous-command-guard.sh` carries "No reply lifts this block", that `.instar/context/safety.md` no longer says "ask user before running", and that the reference files no longer say "point them at the dashboard" for the stopper.
- **fleet:** the same release; ungated (Frontloaded Decision 3).
- **graduation criterion:** on the development agent, all three checks above hold after one update, and the update's upgrade notes list the safety.md line exactly once; a second update lists it zero times.
- **dark-window:** none — the fix is live on release. If a check fails within 7 days of the release, the reason and a fix date are recorded on shared-card row D-032.
- **ladder:** not applicable: a wording correction with no switch and no dark phase, so there is nothing to graduate through.

## Rollout

Ordinary release. No flag: wording only, and the old wording is wrong in every configuration.
