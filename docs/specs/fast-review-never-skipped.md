---
title: "Fast review, never skipped review"
slug: fast-review-never-skipped
author: echo
tier: 1
eli16-overview: docs/specs/fast-review-never-skipped.eli16.md
origin: "CMT-2520 fix 4. A short deadline on a design was read as permission to show it without its required review."
lessons-engaged:
  - "Structure beats Willpower (guidance only by decision: the costly misuse, an approval request on an unchecked design, already meets the live B25 constitution-check reporting backstop, and this guidance is the only protection this change adds against skipped review; a mislabel seen in the graduation window opens a spec for a structural check)"
review-convergence: "2026-12-08T21:22:41.886Z"
review-iterations: 3
review-completed-at: "2026-12-08T21:22:41.886Z"
review-report: "docs/specs/reports/fast-review-never-skipped-convergence.md"
related-work-review-sha256: 8d994c528552781fa5ccf223585899da674e026ca8b83b4fcb959a911b9841ee
cross-model-review: "codex-cli:gpt-6.2-sol"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 5
approved: true
approved-by: "echo (agent self-approval of its own converged Tier 1 spec; guidance only, touches neither the constitution nor the protected list; convergence report read)"
---

# Fast review, never skipped review

This spec adds one piece of guidance to agent instructions for design work under a short deadline. It is guidance only: it adds no gate, no route, no state and no switch.

## Problem statement

When an owner asks to see a design quickly, an agent can confuse the deadline for showing progress with permission to skip required review. It can also show a draft without stating what the review established, so the owner cannot tell how much to trust it.

## Proposed design

Add one entry, `src/data/awareness/fast-review-never-skipped.md`, to the existing awareness registry. The registry already writes every entry into the `## Feature notes` section for fresh installs, upgrades and the Codex/Gemini instruction copies, and keeps adjacent local guidance. No template or migrator text is added.

The instruction says:

- **Use the fastest review that applies.** Start the review at once and use the fastest review the design's workflow allows, keeping every required check and reviewer. For an instar-development spec that workflow is `/spec-converge` (named in the entry); other designs follow their own workflow. Under spec-converge: abbreviated convergence only where its rules allow, with the lessons-aware and decision-completeness reviewers, the conformance check every round, and the external pass whenever a non-Claude framework was active in the seven-day lookback. If eligibility for the shorter review cannot be confirmed, use the standard one. A deadline sets when to start and report, never what to skip.
- **Every agent-written message sharing a design opens with exactly one status in its first line:** "unreviewed draft" (no review yet, or the reviewable content changed and re-review has not started), "draft under review" (review started on this content and is not finished: running, paused, blocked or awaiting fixes or another pass; say which, what remains and when the next update comes), or "converged" (only when the workflow reached its convergence outcome on this exact content, not merely a recorded run, and the record matches it, such as a spec's convergence tag over the same reviewable body, carrying forward any gap that record discloses, such as an unavailable outside reviewer). The sanctioned spec-review publisher (`publish-spec-review.mjs`) keeps its own format, including when the agent relays its message; the skill runs it only after convergence. The entry says so. If unsure, use the less-reviewed label. Approval and tag lines in frontmatter are outside the reviewable body and do not reset the status.
- **An early draft shows progress only.** Never ask for approval on a design before its required review is done.

The entry title is kept short because every title is listed in the size-limited capability list at the top of the instruction document.

## Related work

```related-work-json
{
  "observedAt": "2026-12-08T21:11:00Z",
  "paths": [
    "src/data/awareness/",
    "skills/spec-converge/",
    "docs/specs/frontier-design-review-standard.md",
    "docs/specs/awareness-entry-registry.md"
  ],
  "keywords": [
    "fast review",
    "expedited convergence",
    "abbreviated convergence",
    "unreviewed draft",
    "draft under review",
    "converged",
    "design review status"
  ],
  "mergedLookbackHours": 240,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "Searched open project specs and docs/specs for review-status and expedited-review work; the frontier design-review standard is the one live design that owns early-draft status wording.",
      "locator": "repo:docs/specs/frontier-design-review-standard.md",
      "matches": [
        {
          "ref": "repo:docs/specs/frontier-design-review-standard.md",
          "decision": "reuse",
          "reason": "It already names an early design shared without review an unreviewed draft and proposes a reviewed-design check on approval requests; this guidance reuses that label and adds no second gate."
        }
      ],
      "matchCount": 1
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "Read the spec-convergence skill (abbreviated convergence, mandatory reviewers, convergence evidence) and the awareness entry registry spec (delivery of one guidance entry to fresh, upgraded and Codex/Gemini instruction documents).",
      "locator": "repo:skills/spec-converge/SKILL.md",
      "matches": [
        {
          "ref": "repo:skills/spec-converge/SKILL.md",
          "decision": "reuse",
          "reason": "It defines which designs qualify for the shorter review, which reviewers can never be skipped, and what evidence makes a revision converged; the guidance points at it instead of restating rules."
        },
        {
          "ref": "repo:docs/specs/awareness-entry-registry.md",
          "decision": "reuse",
          "reason": "One entry file reaches every agent on install and update through the registry, so no template or migrator text is added."
        }
      ],
      "matchCount": 2
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open on JKHeadley/instar filtered for review, converge, draft, design and spec titles.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3362",
          "decision": "set-aside",
          "reason": "The constitution article on frontier models for design and review decides which model reviews; this guidance decides how fast review starts and how status is labelled, and does not depend on the article landing."
        }
      ],
      "matchCount": 1
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-11-24 on JKHeadley/instar filtered for converge, review and design titles; each match read by number.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3787",
          "decision": "reuse",
          "reason": "Related-work preflight before spec review is the discovery step this spec itself runs; the guidance does not change it."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4148",
          "decision": "reuse",
          "reason": "The ratified article that a design composes with shipped and in-progress designs is satisfied by reusing the registry and the convergence skill rather than adding a new mechanism."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4177",
          "decision": "reuse",
          "reason": "The three first-step questions pilot is answered in this spec's related-work section; the guidance adds no review stage."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4054",
          "decision": "set-aside",
          "reason": "Review helper fixes change how the cross-model helper runs, not what status an agent reports; no interaction beyond using the helper."
        }
      ],
      "matchCount": 4
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /projects and GET /initiatives on the Echo server at the observation time returned 2 projects and 2 initiatives; none covers design review speed or status labels.",
      "locator": "evidence:echo-server-projects-initiatives-2026-12-08T21:11Z",
      "matches": [],
      "matchCount": 0
    }
  }
}
```

Decisions and the three first-step questions (pilot, #4177):

- Reuse the spec-convergence skill for eligibility, mandatory reviewers and convergence evidence; reuse the awareness registry for delivery; reuse the "unreviewed draft" label from the frontier design-review standard, which owns the specified (not yet live) reviewed-design check on approval requests. Set aside the open constitution article #3362 (which model reviews) and the helper fixes #4054 (how the helper runs).
- Smallest useful result: one awareness entry. A new gate was considered and rejected: the frontier standard already specifies a reviewed-design check for approval requests (B25 covers only constitution-check reporting today), and a gate on every message sharing a design would duplicate it and police ordinary drafts.
- Simpler route: leaving the rule in the skill alone fails the requirement, because only agents running the skill read it; the registry reaches every agent's instructions.
- If a step is held, the entry still ships on its own; nothing else depends on it.

## Decision points touched

> This change is guidance only. It moves no decision into code and changes no existing gate.

- Which review route a design takes (standard or abbreviated) — judgment-candidate; floor: the existing spec-converge rules are unchanged (never-skippable lessons-aware and decision-completeness reviewers, conformance check every round, external pass mandatory when a non-Claude framework was active in the lookback), and unconfirmed eligibility means the standard route; arbiter: the existing convergence process and its reviewers.
- Whether a design may be called "converged" — invariant; basis: enumerable-domain; evidence: the status is true only when the process's own record exists for the same reviewable content (for a spec, the convergence tag plus the related-work digest written by write-convergence-tag.mjs over the body); no record means not converged.
- Which draft label an early-shared design carries and what it says remains — judgment-candidate; floor: when unsure, the less-reviewed label; an early draft never carries an approval request; arbiter: the sharing agent reports the status it observes, and the owner reads it. The live B25 outbound check covers only approval requests and only that the constitution check result is reported (a truthful "unavailable" passes); it does not verify that required reviewers ran. The approved frontier design-review standard specifies a reviewed-design check at that point, not yet live. Neither arbitrates draft labels; against skipped review this guidance is the only protection this change adds.

## Multi-machine posture

- Stateless shipped content: each machine renders the entry from its installed release, so machines on the same release carry identical text wherever the registry block renders. During a mixed-version window a machine briefly lacks it until its update; a persistent local render error (a malformed instruction document) keeps it stale until repaired, and the registry reports that error. It holds no state, emits no notices and makes no URLs. No status surface is added or changed.

## Frontloaded Decisions

- Delivery: one awareness registry entry, no template or migrator edit.
- Labels: the three status labels above, reusing the existing "unreviewed draft" term.
- No new enforcement: approval requests stay under the live B25 constitution-check reporting backstop (and the frontier standard's reviewed-design check when it goes live); draft labels stay judgment.
- Ships live with the next release (guidance text, no switch).

## Verification

- `tests/unit/awareness-entry-registry.test.ts` accepts the entry (title rules, first line prose, one section).
- The instruction-document size test stays within `CLAUDE_MD_CORE_BUDGET_CHARS`, and `tests/unit/claude-md-core-headroom.test.ts` keeps its required free space with the new title.
- The entry file is committed through the instar-dev pre-commit gate, and `scripts/decision-audit-presence-check.mjs` passes before push.
- After an update on a test agent, the entry appears once in `## Feature notes` and adjacent local guidance is unchanged.

## Open questions

*(none)*

## Maturation plan

- **test-agent-live:** update a throwaway agent and confirm the entry appears once in its instruction document and in its Codex copy.
- **dev-agent-live:** Echo on its next update; the next design Echo shares early opens with one of the three labels.
- **fleet:** every agent with the next release.
- **graduation criterion:** over the next five designs Echo shares early, each opens with its true status label and none is called converged without its stamp.
- **dark-window:** none; guidance text ships live.
- **ladder:** not applicable: guidance text only, no runtime flag or switch.
