---
title: The registered GitHub commit comparison is a read
slug: github-compare-commits-read
author: echo (echo-needs-you-only-real-asks)
parent-principle: "Signal vs. Authority"
eli16-overview: github-compare-commits-read.eli16.md
review-convergence: "2026-12-04T18:32:40.204Z"
review-iterations: 6
review-completed-at: "2026-12-04T18:32:40.204Z"
review-report: "docs/specs/reports/github-compare-commits-read-convergence.md"
related-work-review-sha256: 70119ffbb823102adc98928d2c9bc626cb90842d45b6734353f3f66b62dda78c
cross-model-review: "codex-cli:gpt-6.2-astra"
approved: true
approved-by: "echo (echo-needs-you-only-real-asks), 2026-12-04 10:32 PST, after reading the convergence report; self-approval under 2.0 Rule 82 (no constitution or protected-path change). Source concurred by Identity and Security on staged tree fb04e068 (e02eb26d)."
single-run-completable: true
frontloaded-decisions: 3
cheap-to-change-tags: 0
contested-then-cleared: 4
---

# The registered GitHub commit comparison is a read

## Problem statement

`mcp__codex_apps__github__compare_commits` (flattened spelling `mcp__codex_apps__github_compare_commits`) is the GitHub connector's commit comparison. It takes a repository, a base and a head and returns comparison metadata and per-file stats. It changes nothing. Its verb `compare` is not in the read vocabulary, so `deriveEffect` (src/data/effect-kinds.ts) falls through to the unknown-action rule and classifies it `codex_apps.modify`, and the installed external-operation hook labels it `modify` too.

On 3 Dec 2026 18:21 UTC that produced two device one-action owner cards (tr-fcaa516cc9a1-9TQHY3, tr-a9e531d9f16f-0ZWR02). They sat on the owner's Needs-you list and took two slots in the approval queue until both were withdrawn on 4 Dec at 09:53 PST. While they were pending, the queue refused a real request from another session as full; the two cards were among the pending requests it counted, though the exact count at that moment was not recorded. The classification fix stands either way. A comparison should never ask the owner.

Identity and Security, which owns trust levels, ruled on 4 Dec (messages 0d0e3f1b and 50cca18c): classify this exact action as a read where an action becomes an effect, and mirror it in the installed hook. Match only the two registered full tool-name spellings, before namespace flattening. Enroll no grant route, so same-level grant proof for `codex_apps.read` stays unchanged. Leave `computeRiskLevel` alone. Keep lookalikes, split spellings and generic compare/diff verbs on the unknown-action path.

**Evidence that real sessions emit this name:** the two 3 December trust requests, `tr-fcaa516cc9a1-9TQHY3` and `tr-a9e531d9f16f-0ZWR02` (both now withdrawn), record the raw name `mcp__codex_apps__github__compare_commits` with input `{repo_full_name, base, head}`, emitted by a real session and labelled `codex_apps.modify`. The installed-agent replay in step 4 reconstructs a PreToolUse event from that recorded name and input. The single-underscore spelling comes from the connector contract checked by Identity and Security, not from an observed call.

## Proposed design

1. **Server.** `src/data/effect-kinds.ts` gains an exported `EXACT_READ_TOOL_NAMES`, a frozen array (`Object.freeze`, so no importer can change membership at runtime and drift from the copy serialized into the hook) holding exactly `mcp__codex_apps__github__compare_commits` and `mcp__codex_apps__github_compare_commits`. In `deriveEffect` the operation becomes `signIn ? 'sign-in' : EXACT_READ_TOOL_NAMES.includes(toolName) ? 'read' : (entry?.operation ?? rules.operation)`. The list lives outside `EFFECT_ENTRIES` on purpose. `requiresOwnerProofForSameLevelGrant`, `standingGrantRepositories` and `readToolNames` read only that table, so no grant route, standing repository or legacy read list changes. `matched` stays false, so matched-only paths (the PR-create legacy path among them) are untouched. This is a deliberate exception to Trust Journey decision 2 and §6a, which describe governed reads as table entries: a table entry would enroll the same-level grant-proof route that Identity and Security ruled out (50cca18c), so the two names sit beside the table instead. `decideAdmission` returns `not-gated / read` for any read before it looks at grants or leases, so the comparison raises no card.
2. **Hook.** The external-operation-gate template in `src/core/PostUpdateMigrator.ts` imports `EXACT_READ_TOOL_NAMES` and writes it into the generated hook as `const exactReadToolNames = new Set(${JSON.stringify([...EXACT_READ_TOOL_NAMES])})` (the spread copies the frozen array into a plain literal); it checks `exactReadToolNames.has(toolName)` first, before the delete, write and read-verb tests, which is the same order as `deriveEffect` (exact set after sign-in, before table and verb rules; the hook has no sign-in label). Both the list and its precedence therefore match: a future alias added to the server list reaches the hook on the next update with the same priority, and the hook-agreement test runs over every member of the set as well as the hand-listed names. `toolName` is the raw `input.tool_name` in that scope. On machines that have not imported the trust journey (legacy gate path), this is what stops the hook itself from asking; on imported machines the hook already defers to the server, unless every write, modify and delete kind of the service is still legacy, where reads (these two names included) exit locally without a server call, as every other read already does there. Existing agents receive the template on update because built-in hooks are always overwritten (Migration Parity). No config, flag, state file or data migration is involved.
3. **Tests.** `tests/unit/connector-read-effects.test.ts`: both spellings read and admit `not-gated`; seven lookalikes ask (another service, `_and_merge`, `github_compare`, `github__diff_commits`, a bare `compare_commits`, `github__compare__commits`, `github_compare__commits`); `update_pull_request` and `merge_pull_request` still ask; `requiresOwnerProofForSameLevelGrant('codex_apps','read', log|autonomous)` stays false while `('codex_apps','write','autonomous')` and `('threadline','read','autonomous')` stay true. `tests/unit/connector-read-hook-migration.test.ts`: the generated hook contains exactly the server list (a drift guard); an imported machine whose server is unreachable still refuses both spellings (exit 2), while on a machine whose `codex_apps` kinds are all still legacy the exact names exit locally without consulting the server, and offline a legacy-kind lookalike also passes (both pre-existing behaviour, pinned so the exception is visible); the server list equals exactly the two approved literals and is frozen, asserted independently of the generated hook; it labels both spellings `read` (exit 0) and four lookalikes `modify` (exit 2) on an imported machine, asserted on the hook's own outbound `mutability` field (exit 0 alone would not prove the label, since an imported hook defers to the server); on a machine without the trust journey it lets both spellings through locally (exit 0, where a `modify` label would have gone to the server and been refused); and it agrees with `deriveEffect` for every listed name and every member of the set.
4. **Installed-agent proof before merge.** Unit tests are not the whole evidence. Before merge, on a throwaway agent built from this branch (test-as-self, booked through Studio Turns on the Mini or M5), feed the agent's own installed external-operation hook the exact PreToolUse input a session sends for the comparison (the observed double-underscore spelling with the incident's recorded input, and the single-underscore spelling as a constructed variant with the same input, named as constructed in the receipt), with the hook pointed at that agent's live server. Before the replay, record the fixture state, which makes a failed control interpretable: the trust-journey import is complete, `codex_apps.modify` is governed (not legacy) and no grant covers it, and the request queue has room for both control asks; copy the agent's `trust-legacy-kinds.json` into the receipt, and it must show at least one of `codex_apps.write`, `codex_apps.modify` or `codex_apps.delete` absent from `legacyKinds`, since an all-legacy service exits reads locally and would leave no outbound label or admission to record. Record, for each call: the hook's outbound `tool_name` and `mutability`, the server's admission action and reason (each of the four calls must reach a server evaluation), the hook's exit, the open trust-request count before and after, and whether the agent's Needs-you list (`GET /needs`) gained a row. The exact spellings must go out labelled `read`, receive the server's `not-gated` decision for a read (the admission path from step 1, not some other route to proceed), exit 0, and add no request or row. As negative controls on the same throwaway agent only, `mcp__codex_apps__github__compare__commits` and `mcp__codex_apps__github__compare_commits_and_merge` must go out labelled `modify` and receive an ask with a classification reason (not a generic refusal). The receipt goes in the PR. A real session invoking the GitHub connector itself is not possible on a throwaway agent, which has no connector sign-in; the hook-input replay is the closest real surface and is named as such. What it leaves untested is the session's own hook dispatch and the connector's network call, neither of which this change touches; the replay is a reconstructed PreToolUse event carrying the raw name and arguments a real session produced on 3 December (the full original event was not retained) (see the evidence above). The first real-connector call follows on Echo under dev-agent-live, tracked as CMT-2709.

Identity and Security concurred on the source design (8d6b1967), and an earlier staging of the same rule passed 144 of 144 on the Mini (10:08 PST); the single-source hook change above is re-tested before commit. This spec exists because the change edits the hook template in `PostUpdateMigrator.ts`, which sets the risk floor to Tier 2.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| The two exact registered names classify as read | invariant | basis: enumerable-domain | evidence: the connector registers exactly these two spellings for the comparison, whose contract is repository/base/head in and metadata out (verified by Identity and Security, 0d0e3f1b) |
| Every other name, including split spellings and lookalikes, keeps its existing classification (table entry, verb rules or the unknown-action rule) | invariant | basis: enumerable-domain | evidence: membership is exact string equality on the raw name; seven lookalikes are pinned in tests |
| The hook's list equals the server's | invariant | basis: enumerable-domain | evidence: generated from EXACT_READ_TOOL_NAMES at template build; a drift test pins the generated text |
| Same-level grant proof for codex_apps reads is unchanged | invariant | basis: external-constraint | evidence: Identity and Security scope correction 50cca18c; the list is outside EFFECT_ENTRIES, pinned by a test |

## Fixed limits

None. The two names are an enumerated domain, not a tunable limit, and no count, window or threshold is introduced.

## Signal and evidence (P20)

- **Symbol:** the raw tool name string. **Claimed state:** this call only reads. **Corroboration (design-time):** the registered connector contract for this tool (inputs repository/base/head; output comparison metadata and per-file stats), checked once by Identity and Security. At runtime the classification rests on the exact name alone, the same trust every existing verb-rule read already places on names; a locally misconfigured MCP server calling itself `codex_apps` would be trusted the same way, which needs local config access and is not a new path. This is an accepted residual, not an oversight: the hook receives only `tool_name` and `tool_input` from the session, so no per-call binding to the verified connector is available at this layer, and the `mcp__<server>__` prefix is set by local MCP configuration, which an actor already holding local write access could use to do far more. Identity and Security accepted it on that basis (50cca18c). **Unmeasurable:** a name that is not exactly one of the two continues through the existing classifier (table entry, verb rules, then the unknown-action rule, under which the named lookalikes ask); when the server is unreachable on an imported machine the hook fails closed as it already does for connector reads (`readToolNames` excludes these names). On a machine whose `codex_apps` write, modify and delete kinds are all still legacy, the exact names exit locally without consulting the server whether or not it is reachable, like any other read there; offline, a legacy-kind lookalike also passes. Both are pre-existing.
- No new monitor, watcher or notice source is added (Self-Heal Before Notify does not apply).

## Multi-machine posture

Unified. The name set and the hook branch ship in the build; each machine's hook is regenerated on update, so every machine on the same build classifies identically. No state, notice or URL is involved.

## Frontloaded Decisions

- Scope is the two exact spellings only; no generic compare/diff vocabulary (Identity and Security, 0d0e3f1b).
- No grant-route enrollment (50cca18c).
- Withdrawn cards stay withdrawn with their history; nothing is re-raised or rewritten.

## Open questions

None.

## Maturation plan

- **ladder:** not applicable: no staged rollout of its own, it rides the release train and a revert undoes it
- **test-agent-live:** The two unit files run on the release candidate; the hook migration test generates the real template and runs it.
- **dev-agent-live:** After Echo updates, run the real comparison once through a session on Echo, record which spelling the session emitted and that the session received the comparison result (a call refused before reaching GitHub would also leave the owner-facing counts unchanged), capture the IDs of trust requests naming either spelling before the call and confirm no new ID appears after it (the two withdrawn incident records stay in history), and confirm no Needs-you row tied to that call's request or action was added, both through `GET /needs` and on the dashboard's Needs-you page the owner uses (loaded once at phone and desktop size), which renders the same list (any unrelated row that appears meanwhile is recorded separately, not counted against the check); the replay in design step 4 carries coverage of both spellings. No negative control runs on Echo, because an ask there would message the owner, which is the nuisance this fixes. No status filter is needed: the success condition is zero new matching request IDs and zero new Needs-you rows, compared across the call. This check is tracked as CMT-2709, opened before merge with a follow-through beacon, and closed by the check itself.
- **fleet:** Ships to every agent on update through the always-overwritten built-in hook; no default to flip.
- **graduation criterion:** The installed-agent proof passes all controls and the real comparison on Echo returns its comparison result to the session and adds no new request ID and no new Needs-you row. Evidence is the observed calls, not elapsed idle time.
- **dark-window:** None; the correction is live from the release that carries it.

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T18:30:00Z",
  "paths": [
    "src/data/effect-kinds.ts",
    "src/core/PostUpdateMigrator.ts",
    "tests/unit/connector-read-effects.test.ts",
    "tests/unit/connector-read-hook-migration.test.ts"
  ],
  "keywords": [
    "compare_commits",
    "codex_apps",
    "connector read",
    "exact tool name",
    "effect-kinds"
  ],
  "semanticScope": "Classifying one exact read-only GitHub connector tool so the trust journey stops raising owner approval cards for it",
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Read by meaning: every title of the 31 projects in GET /projects and the 2 initiatives on the Studio server, judged for overlap with trust classification, owner approval cards and the Needs-you list (not a keyword filter)",
      "locator": "evidence:studio-get-projects-2026-12-04T18-15Z",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project identity-security-levels",
          "decision": "extend",
          "reason": "Its owning session (Identity and Security) made the ruling this spec implements (messages 0d0e3f1b, 50cca18c) and concurred on the exact source (8d6b1967); this spec is one exact-read correction inside that project's trust model."
        },
        {
          "ref": "project one-decision-card",
          "decision": "set-aside",
          "reason": "Owns how an owner card looks and behaves on every surface; this change removes a false card by classification and does not change card form."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "grep of docs/specs/*.md at main 41df458a for compare_commits, codex_apps, connector read and effect-kinds",
      "locator": "repo:docs/specs/trust-journey.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "docs/specs/trust-journey.md",
          "decision": "reuse",
          "reason": "Defines deriveEffect, decideAdmission and the hook mirror this change relies on unchanged; the change adds one exact read classification and no new mechanism."
        }
      ],
      "limit": "Literal search only: grep of docs/specs/*.md at main 41df458a for compare_commits, codex_apps, connector read and effect-kinds, plus a read of trust-journey.md; other specs were not read by meaning, so absence elsewhere is no-literal-match, not proof of no overlap; a literal search for tool alias, canonical tool name and connector registry found only docs/specs/standing-computer-use.md, which is about computer-use sessions, not connector names"
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open --limit 320 with file lists: 305 open PRs (below the 320 limit, so this is the whole open set; a count at the limit would have meant paging further), none touch effect-kinds.ts or the two test files; 36 touch PostUpdateMigrator.ts, of which only 4068 and 3645 contain hook-mutability lines; titles of all 305 open and 38 recently merged PRs also read for a connector registration or alias-generation capability that could supply canonical names: none found",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3645",
          "decision": "set-aside",
          "reason": "Draft approval-delivery PR whose own exact fetch_pr read piece records itself as superseded by main's verb rules (#3700); its mutability change is in routes.ts, not the hook read branch or effect-kinds, so no edit collides. Same exact-raw-name principle, consistent with this design."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4068",
          "decision": "set-aside",
          "reason": "Conflicting, last updated 29 Nov; adds send-operation detection for write mutability, which does not intersect a read classification of one exact name."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Full path history on main 41df458a since 2026-11-04 (git log on the four paths, plus -S readVerb on PostUpdateMigrator.ts): that window reaches back past every change to the classifier and the hook read branch since the trust journey stage 0 (#3236, 17 Nov). Also gh merged:>=2026-12-02 titles and files (38 PRs). The 30-day basis: the classifier's whole current shape was built inside it, so anything older is already in main and is read as the code itself. Also a by-meaning title search of all PRs merged since 2026-11-04 for connector, manifest, discovery and alias: matches were #3700, #3979 and #4027 (above) and #3732, which isolates the connected-agent registry tests (agents, not MCP tool names); none generates connector tool names.",
      "locator": "repo:src/data/effect-kinds.ts",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4027",
          "decision": "extend",
          "reason": "Precedent for exact-name reads (Threadline lookup tools) placed in EFFECT_ENTRIES; this change follows the exact-name principle but keeps the names out of the table so it enrolls no grant route, per Identity and Security 50cca18c."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3700",
          "decision": "reuse",
          "reason": "Namespaced read verb rules for GitHub tools across engines; unchanged, and the source of every other name's existing classification."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3979",
          "decision": "reuse",
          "reason": "GitHub connector PR create/update/merge owner-approval policy; unchanged, and pinned by the mutation controls."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4221",
          "decision": "set-aside",
          "reason": "Read-only Needs-you owner-admission replay route; a different surface, no effect classification."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Same registry as open-projects (GET /projects items), read by meaning by title; its matches (Identity and Security, extended; card presentation, set aside) are recorded under open-projects, so this source adds no additional matches",
      "locator": "evidence:studio-project-registry-2026-12-04T18-15Z",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
