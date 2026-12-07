---
title: "Fast review, never skipped review"
slug: fast-review-never-skipped
author: echo
tier: 1
eli16-overview: docs/specs/fast-review-never-skipped.eli16.md
---

# Fast review, never skipped review

Draft for review. This proposal adds guidance to agent instructions for design work under a short deadline.

## Problem statement

When an owner asks to see a design quickly, an agent can confuse the deadline for showing progress with permission to skip required review. It can also show a draft without stating what the review established.

## Proposed design

Add one entry to the existing agent-awareness registry. Use the registry’s delivery path for fresh installs, upgrades, and each supported generated instruction surface. Preserve adjacent local guidance.

Proposed instruction. **Use the fastest review that applies.** Start the applicable review promptly. Use expedited convergence when the current review rules allow it and preserve every required check and reviewer. If you share a design early, put its actual status at the top, say what remains, and give the next checkpoint. Use “unreviewed draft” before review begins, “draft under review” while it is underway, and “converged” when the delivered revision has the evidence required by the existing process.

## Related work

- The existing spec-convergence skill defines eligibility for expedited review and the evidence required for convergence. Reuse both.
- The awareness registry already delivers guidance across install and upgrade paths. Reuse one entry instead of adding framework-specific text.
- The planned owner-facing status check covers inline designs and document delivery, with direct document delivery wiring under review. That work owns enforcement. This proposal delivers guidance independently.
- Related-work preflight and its early design-review pilot remain separate tracks for discovery and proportionality.

## Decision points touched

This change adds guidance. The current review process determines eligibility and convergence status. Existing publication controls retain their authority.

## Verification

Check the rendered text for fresh and existing installations across supported instruction surfaces. Rerun upgrade and verify the entry appears once and local guidance survives. Replay expedited-review eligibility, a case requiring standard review, an early draft, and a materially changed revision.

## Open questions

None for the guidance scope. Formal convergence remains pending before implementation.
