# Side-Effects Review — #3843 repairs: silent-fallback marker and awareness trim

**Version / slug:** `observe-empty-development-review-repairs`
**Date:** `2026-12-07`
**Author:** `echo (Gap Fixes Go Live session)`
**Second-pass reviewer:** `independent reviewer subagent (fresh context)`

**Change class:** capability — ladder: not applicable: observation-only record behind jobs.observeEmptyDevelopmentReview, off by default, and the scheduled review still launches every run

## Summary of the change

Two narrow repairs on top of pull request #3843 (head 95ce1fbd), found by a full isolated Mac Mini run of #3843 merged onto main ad77c117 (216 test files: unit 1551/1553, integration 496/496, e2e 226/226).

1. `src/server/AgentServer.ts`: one comment line, `// @silent-fallback-ok: ...`, inside the existing token-ledger init catch. The catch already logged a warning and left `this.tokenLedger = null`; its logic is unchanged. It was not counted by `tests/unit/no-silent-fallbacks.test.ts` on main, and became counted (494 > baseline 493) only because #3843 adds four lines right after it, inside that test's 20-line look-ahead. Running the test's own detector on #3843 merged onto main plus this repair gives 493, the unchanged baseline.
2. `src/data/awareness/development-review-observation.md`: the awareness entry is shortened from 494 to 438 bytes with the same facts (setting name, off by default, the history endpoint, the meaning of the two null fields, the review still launching). This restores the generated CLAUDE.md core headroom that `tests/unit/claude-md-core-headroom.test.ts` requires (it was 16 characters short).

Tier 1: two files, +2/-1 lines, fully undone by a revert. Effort: one triage pass, one patch, no spec rounds.

## Decision-point inventory

- None. No gate, filter, block or allow logic is added, removed or changed. The catch block's runtime behaviour is identical; the awareness text is documentation injected into agent context.

## 1. Over-block

No issue identified: nothing is blocked or rejected by this change.

## 2. Under-block

The `@silent-fallback-ok` marker exempts this one catch from the ratchet. If the token ledger fails to start, the server still only logs a warning; that was already the behaviour on main, and the ledger is optional. No new failure mode is hidden.

## 3. Level-of-abstraction fit

The marker is the mechanism the ratchet test itself documents for a reviewed, intentional fallback. The awareness trim is the documented way to keep core headroom (shorten an entry). Both are at the right layer.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added at any decision point.

## 5. Interactions

- **Shadowing:** none. The ratchet baseline stays 493, so other fallbacks are still counted.
- **Double-fire:** none.
- **Races:** none; no runtime logic changes.
- **Feedback loops:** none.

## 6. External surfaces

- Other agents: the generated CLAUDE.md core carries the shorter awareness entry; same meaning, 56 fewer characters.
- Install base, external systems, persistent state, timing: no change.
- Operator surface: no operator-facing action is added or touched.

## 7. Multi-machine posture

Machine-local by design: neither change holds state. The awareness text is rendered per agent from the shipped file on every machine.

## 8. Rollback cost

A plain revert of this commit. No data migration and no agent state repair.

## Second-pass review

Required only by repository discipline here (no high-risk surface). Reviewer verdict appended below.

**Reviewer verdict (independent subagent, fresh context, 2026-12-07 11:18 PT):** Concur with the review.
- The marker sits on the line directly after `catch`, inside the 20-line content the test extracts (`tests/unit/no-silent-fallbacks.test.ts:84`), and `:116` exempts any block containing `@silent-fallback-ok`.
- Runtime unchanged: one comment line; the warning and `this.tokenLedger = null` are untouched.
- The awareness entry keeps every fact; frontmatter intact, first body line is prose; dropping "shipped" loses no meaning.
- The Change class line (capability, ladder not applicable) fits the PR as a whole.
