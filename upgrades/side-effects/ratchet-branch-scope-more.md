# Side-Effects Review — standards and headroom ratchets judge a branch only on what it changed

**Version / slug:** `ratchet-branch-scope-more`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures, helper ratchet2)`
**Second-pass reviewer:** Echo (session 'echo', non-author), CONCUR (40ab3739)

## Summary of the change

Stacked on the first ratchet car (700216d3, which adds `tests/helpers/ratchetScope.ts`). Two more tests counted one whole-tree number and so held a pull request red for a change someone else made on main.

- `tests/unit/standards-coverage-ratchet.test.ts`: `expect(report.total).toBe(104 + presentRatifiedAdditions.length)` is a hand-updated article count; two article branches that both bump it left main and every later branch red (the 2026-08-23 incident). `articleCountIsMains(scope)` skips that literal, and the presence check of the newest article, on a branch that did not change `docs/STANDARDS-REGISTRY.md`. Main and any registry-editing branch still check it.
- `tests/unit/claude-md-core-headroom.test.ts`: the core headroom check (core size against 84,000 minus 2,000) is one global number. `coreSizeIsMains(scope)` skips it on a branch that changed nothing under `src/`, since the core is rendered only from `src/` inputs. A branch touching `src/` still runs it. The per-row length check is untouched.

One new test in each file covers the null scope, a branch without the guarded input, and a branch with it. Tests only; no product code.

## Decision-point inventory

None in product code. Two test assertions now run on a branch only when the branch changed their inputs.

## 1. Over-block

A branch that changes `src/` for an unrelated reason is still held by main's low headroom; that is the remaining gap, no worse than today.

## 2. Under-block

The article count's total and population are parsed from `docs/STANDARDS-REGISTRY.md`, so lowering that count requires changing the guarded file, which keeps the assertion active. The generated core is built only from `src/` inputs, so any branch change that can grow it keeps the headroom check active. Shallow CI checkouts without origin/main get the null scope and keep the whole-tree checks. A stale local origin/main makes main's newer changes look like the branch's, giving an extra refusal, never a missed one.

## 3. Level-of-abstraction fit

Both use the shared `ratchetScope` helper from the first car; each test adds one small predicate rather than its own git logic.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

`tests/rule-tests.json` names these files only as strings; two other tests mention them only in comments. No assertion changes elsewhere.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test code only.

## 8. Rollback cost

Revert the commit. No state.

## Dropped: write-domain-conformance-ratchet

The draft also converted the write-domain conformance ratchet. That part was dropped for a named real harm (070f3a3e): a branch could add an unclassified mutating route to `src/server/routes.ts` and put its key in `tests/fixtures/write-surface-inventory.json`; inventory entries count as accepted debt and nothing refuses inventory growth, so a new write would land without WriteDomainRegistry controls. That file is exactly as at 700216d3. Refusing inventory growth comes first, as a separate fix; the same growth hole exists in today's whole-tree check and was not introduced here.

## Screen

mratchet2 GREEN, 682/682.

## Class-Closure Declaration

The class is "a whole-tree ratchet that fails the next pull request to rebase, not the one that caused the regression". The first car closed it for no-silent-fallbacks and added the shared helper. This car closes it for the standards article count and, partially, for the CLAUDE.md core headroom (branches that change nothing under `src/`). Remaining members: write-domain-conformance-ratchet (blocked on refusing inventory growth first, see above), the headroom check for branches touching unrelated `src/` files (a true merge-base render is out of reach in a test), and the other repo-state ratchets named in the first car.

## Second-pass review

**Reviewer:** Echo (session 'echo', a non-author peer session, not the author's subagent). CONCUR, message 40ab3739, harm-only, one round: "The standards article population and hard-coded total are parsed from docs/STANDARDS-REGISTRY.md, so reducing that count requires changing the guarded file and keeps the assertion active. The generated core is built only from src/ inputs; any branch input change that can grow it keeps the headroom check active." An earlier round named the write-domain harm (070f3a3e); that part was removed before this concurrence.
