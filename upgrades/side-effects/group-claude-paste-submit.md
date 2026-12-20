# Side-Effects Review — Group: Claude Code paste submission

**Version / slug:** `group-claude-paste-submit`

**Change class:** correction — corrects: fb-3675796e-061 — surface: a bracketed paste into a Claude Code session whose first Enter is dropped gets exactly one recovery Enter, and an answered turn no longer draws recovery keys or an unsubmitted report

## Summary of the change

One runtime file changes, src/core/SessionManager.ts. A Claude Code bracketed paste now waits 1000 ms instead of 500 ms before its single submit Enter, and the stuck-marker check reads Claude's current composer (left-edge role glyphs, multi-line drafts, a later answer bounds the search) before it decides whether a recovery key is sent. Spec: docs/specs/claude-paste-submit.md (converged, approved). Tier 2.

## Composition

The single member is upgrades/side-effects/claude-paste-submit.md, with its plain record upgrades/side-effects/claude-paste-submit.eli16.md and its release fragment upgrades/next/claude-paste-submit.md.

## Decision-point inventory

- Claude post-paste settle (`postPasteDelayMs`) — modify — 1000 ms for Claude Code, unchanged for Codex and other frameworks.
- `isMarkerStuckAtPrompt` — modify — a Claude branch reads the current composer; any other layout falls through to main's generic reader.
- `verifyInjection`, `injectPasteNotificationObserved`, `watchQueuedInjection` — pass-through — they pass the framework to the check.

## 1. Over-block

The reader needs visible marker text before it sends a recovery key. A collapsed paste shows no marker, so this reader cannot see it, as on main; the monitor tick's stuck-paste retry stays its recovery path.

## 2. Under-block

A slower Claude can still eat the Enter after one second; the existing recovery ladder and the persistent sentinel catch it. Known limit: in a bordered composer the generic reader matches only a single-line marker, so a stranded multi-line draft there is missed, as on main. A marker that wraps on a pane narrower than about 42 columns reads as submitted.

## 3. Level-of-abstraction fit

The change sits in the one function that already decides whether a marker is stranded, and in the one place that chooses the settle time.

## 4. Signal and authority

Pane evidence stays a signal. It decides whether a recovery key is sent and the `submitted` verdict of two observed-delivery paths. It grants no new authority to admit a message or claim a reply. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The 1000 ms settle is a fixed constant chosen from the old first-recovery time, with the bounded recovery ladder as its floor. The composer reading defaults to "not stranded" when the composer is visibly empty or a later answer is visible.

## 5. Interactions

The wait is an awaited timer inside the per-pane injection sequencer, so a burst of pasted messages to one Claude pane drains up to half a second later per message; other panes are unaffected. Recovery keeps its busy, incarnation, in-flight and shutdown fences.

## 6. External surfaces

No API, configuration or data-format change. Fewer spurious keypresses and unsubmitted warnings are expected on answered turns.

## 7. Multi-machine posture

Each machine reads and writes its own local tmux pane. No durable state or cross-machine action is added.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A bounded fix on the existing injection path, covered by unit, integration and end-to-end fixture tests. Live Claude timing is unmeasured; the tests use a simulated composer and a fake clock. The cross-model review was degraded: the codex CLI timed out on both attempts and gemini is not signed in on this machine.

## Evidence pointers

tests/unit/claude-paste-submit.test.ts, tests/integration/claude-paste-submit-http.test.ts, tests/e2e/claude-paste-submit-lifecycle.test.ts, with tests/helpers/claudePasteSubmit.ts; updated tests/unit/paste-stuck-detection.test.ts and tests/unit/session-inject-async-submit.test.ts. Convergence report: docs/specs/reports/claude-paste-submit-convergence.md.

## Seen before

- **Searched:** main's history and source for the paste submit timing, `isMarkerStuckAtPrompt`, the recovery ladder and the stuck-paste retry.
- **Found:** #4708 (2026-12-14, stuck paste recovered every time) and CMT-2537 (2026-11-30, the post-paste wait became an awaited timer), plus the earlier live-prompt-only reading (CMT-2795) and the incarnation fence on the recovery ladder; none read Claude's answered history or changed the Claude settle time.
- **Differs:** the first Claude-specific composer reading and the first change to the Claude paste settle.

## Second-pass review

**Reviewer:** echo-ladder-operations (Ops), the non-author independent checker recorded in docs/specs/reports/claude-paste-submit-convergence.md

Ops held the change before the review round (banner-led and bullet-led messages were misread) and again after it (marker normalization, the generic fallback bounded to the current composer, a blank row after a banner-only first line). Every listed case was fixed together and is kept as a regression test. The convergence report records these holds and their fixes; it does not record a separate final concurrence by Ops.
