---
title: "Agent-speed deadlines"
slug: "agent-speed-deadlines"
author: "echo"
parent-principle: "Agent Awareness"
eli16-overview: "agent-speed-deadlines.eli16.md"
review-convergence: "2026-12-02T01:53:33.965Z"
review-iterations: 3
review-completed-at: "2026-12-02T01:53:33.965Z"
review-report: "docs/specs/reports/agent-speed-deadlines-convergence.md"
related-work-review-sha256: 0d644504fc650f034d616d4b006fc5a95b31d9a27576f92e3a57a5f77e2359ff
cross-model-review: "codex-cli:gpt-6.2-astra"
approved: true
approved-by: "echo (agent self-approval of the reviewed guidance delivery. The constitution proposal is separate and awaits Justin.)"
---

# Agent-speed deadlines

## Problem

On December 1 an agent gave a 25-hour deadline for notes it wrote in two minutes. Justin asked to “start documenting every time we set deadlines that are ridiculously far off” and said, “I want all Instar agents to be aware of their own ability to fetch and relay data or take actions.” [December 1, message 152682](https://t.me/c/3742343280/141385/152682) · [message 152685](https://t.me/c/3742343280/141385/152685)

## Design

Add an always-loaded section asking agents to check relevant history and tool state, do routine authorized work promptly, name genuine waits, and record material overestimates. When there is no reliable end time, give a next check-in. Preserve the original estimate and record actual completion for finished work. Update the deadline for open work through the existing commitment process.

Use one shared Markdown body in `generateClaudeMd`, the reference layout core, and the non-Claude identity renderer. Migration adds it to existing full Claude files and existing AGENTS.md and GEMINI.md, including installations without Claude. The normal reference refresh regenerates the Claude core. Preserve a same-title section already present in an existing full file or shadow, and keep existing bytes when inserting it. The updater restores the section when it is absent. For a legacy full Claude file, defer the insertion when an unfinished code block or other Markdown structure would hide an appended heading. The operator’s original bytes stay at the start of the file, and the next update can insert the guidance after the Markdown is repaired. This is a core instruction for active agent roots, including a root with an operator-written instruction file. The reference layout keeps operator-authored text separately from the generated core. The capability-note registry puts text behind a reference link on default Claude installs and its migration skips Claude-free agents, so it cannot deliver this core instruction on every turn. The proposal for a governing article can be reviewed separately.

The section is guidance. It leaves gates, estimation, records, and authority to their existing owners.

## Decision points touched

*(none)*

## Multi-machine posture

All machines on the same release ship the same instruction. The work record remains the one the agent already uses for that project or conversation.

## Verification

Test the rendered section in the full template and on fresh Claude and non-Claude installs. Verify reference updates and a full migration on a Claude-free legacy install. Check preservation of operator text and repeat-update idempotency. A rollback removes the generated section from fresh and reference output. Previously appended text in full or non-Claude files can be removed by deleting the exact generated section.

## Maturation plan

- **test-agent-live:** Exercise Claude and Codex initialization on temporary agents and the production migration across full Claude, reference-layout Claude, and Claude-free installs.
- **dev-agent-live:** Check Echo's generated core and framework instruction files after it installs the approved release.
- **fleet:** The next release containing this correction carries the guidance on normal installs and updates.
- **graduation criterion:** Verify that the section is visible in the intended instruction files and that rerunning an update preserves it and operator text.
- **dark-window:** None. This guidance introduces no runtime switch or action.
- **ladder:** not applicable: core instruction correction

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T01:29:11Z",
  "paths": [
    "src/data/awareness",
    "src/scaffold/templates.ts",
    "src/core/PostUpdateMigrator.ts"
  ],
  "keywords": [
    "deadline",
    "estimate",
    "commitment",
    "awareness"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "Native projects returned 28 entries. Inspected titles for design, momentum, alignment and pacing.",
      "locator": "evidence:agent-speed-native-project-survey",
      "matchCount": 3,
      "matches": [
        {
          "ref": "Project Momentum",
          "decision": "reuse",
          "reason": "Existing work records and project checkpoints are adequate for recording corrected estimates."
        },
        {
          "ref": "Project Alignment",
          "decision": "reuse",
          "reason": "Works from existing project updates. The guidance adds no new monitoring job."
        },
        {
          "ref": "Design Standards",
          "decision": "set-aside",
          "reason": "This workflow does not change how a design is reviewed."
        }
      ],
      "limit": "Name screening of returned projects. Private handoffs were not enumerated."
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "Tracked specs screened for deadline, commitment, beacon and awareness titles.",
      "locator": "repo:docs/specs/awareness-entry-registry.md",
      "matchCount": 5,
      "matches": [
        {
          "ref": "Awareness entry registry",
          "decision": "set-aside",
          "reason": "Feature notes move to reference files in default Claude installs. This rule must be in core instructions, including when Claude is absent."
        },
        {
          "ref": "Dated commitment reminder",
          "decision": "reuse",
          "reason": "Use the existing commitment workflow if a date needs correction."
        },
        {
          "ref": "Promise Beacon",
          "decision": "set-aside",
          "reason": "This change sets expectations for estimates without adding an alert or modifying reminder cadence."
        },
        {
          "ref": "src/data/awareness/overdue-promise-follow-through.md",
          "decision": "reuse",
          "reason": "Existing PromiseBeacon guidance covers follow-through after a promise; this companion section addresses the initial estimate and material corrections."
        },
        {
          "ref": "docs/specs/claude-md-reference-layout.md",
          "decision": "extend",
          "reason": "Use its existing core heading list and refresh path so the section stays available during every session."
        }
      ],
      "limit": "Tracked-title and relevant document review. Untracked draft specs may be absent."
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "GitHub open PR title queries for deadline and awareness returned one deadline match.",
      "locator": "https://github.com/JKHeadley/instar/pull/4111",
      "matchCount": 1,
      "matches": [
        {
          "ref": "JKHeadley/instar#4111",
          "decision": "set-aside",
          "reason": "A Telegram transport test deadline is unrelated to estimates an agent gives a person."
        }
      ],
      "limit": "Title-only query."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "GitHub merged PR title query on deadline for the past seven days returned eight technical deadline changes.",
      "locator": "https://github.com/JKHeadley/instar/pull/3948",
      "matchCount": 1,
      "matches": [
        {
          "ref": "JKHeadley/instar#3948",
          "decision": "set-aside",
          "reason": "A test-discovery timeout is an example of time spent waiting for verification. This guidance does not set or change it."
        }
      ],
      "limit": "Title-only query; the other results were operational deadlines in transport and tests."
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "The local project registry was read and contains one agent-root entry, echo.",
      "locator": "evidence:agent-speed-local-project-registry",
      "matchCount": 0,
      "matches": [],
      "limit": "Agent-root registry is not an inventory of active project work. The separate native project search above covers those titles."
    }
  }
}
```
