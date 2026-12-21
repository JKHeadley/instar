# Side-effects review for Choose a model for new design sessions

**Change class:** capability — ladder: entry: frontier-design-review

## Composition

The single member is recorded in `frontier-design-review-stage-1.md`. When a development agent starts a design task, it can use a model that has already worked on an eligible account with room to run it. Your explicit choices stay in place. If no suitable design account is available, the session uses the usual launch process. Running sessions stay as they are.

## Decision points and self-action

Only new launches are evaluated. The design picker filters excluded accounts before selection. Ordinary unpinned routing still follows its existing policy and can select an excluded account. No running session moves.

## Signal and authority

The change grants no new access. The member record describes the decision boundaries. Shared checks and the independent review must be complete before publication.

## Rollback

Revert this single change to restore the previous behavior and records together. No stored data needs conversion.

## Second-pass review

**Reviewer:** Ladder Operations

The independent conflict review passed on 2026-12-19. The design picker respects explicit choices and filters excluded accounts before choosing a design default. Ordinary unpinned routing remains unchanged.

## Class-Closure Declaration

- **defectClass:** unbounded-self-action
- **closure:** n/a
- **reason:** one-shot user-driven action, not a self-triggered loop: the only added spawn is a single unpinned retry inside the caller request when the session manager refuses the design-lane account pin; it runs at most once per POST /sessions/spawn and behind the existing spawnLimiter
