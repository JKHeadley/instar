# Design rule: a design composes with Instar's shipped and in-progress designs

<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The constitution gains one ratified article, *A Design Composes With Instar's Shipped and In-Progress Designs*, a child of *Occam's Razor — Simplest Robust Route* in `docs/STANDARDS-REGISTRY.md`. The operator ratified its rule on 2026-11-29 (topic 144201, 13:43 PST): "A design composes with Instar's shipped and in-progress designs. Finding the ones it touches is part of the design, and the review is given them."

The second book, `docs/INSTAR-DESIGN-PRINCIPLES-AND-LESSONS.md`, gains the matching principle P27. The spec-converge lessons-aware reviewer gains Q7: it looks for the shipped and in-progress designs a spec touches (specs on main, open and draft spec pull requests, project design files, the project registry including standing projects), and says whether the spec extends them, composes with them, or builds parallel machinery. Parallel machinery without a stated reason is a design-class finding. No runtime change; no automated inventory of related designs is built here.

## What to Tell Your User

Nothing changes in how your agent behaves day to day. Designs for new Instar features are now checked against the other Instar designs already shipped or still being built, so a new design does not quietly duplicate or contradict one in progress.

## Summary of New Capabilities

| Capability | How to Use |
|---|---|
| Design review checks that a new design fits the shipped and in-progress Instar designs it touches | Automatic in every spec review |

## Evidence

The article is in `docs/STANDARDS-REGISTRY.md`, the principle is P27 in `docs/INSTAR-DESIGN-PRINCIPLES-AND-LESSONS.md`, and the reviewer question is Q7 in `skills/spec-converge/templates/reviewer-lessons-aware.md`. The registry hierarchy block was regenerated, and the registry lints were run with plain node (results recorded in the side-effects review).
