# Side-Effects Review — The pre-push related listing reads only the test files the import scan reaches

**Version / slug:** `pre-push-candidate-listing`

**Change class:** correction — corrects: observed: on 13 Dec 2026 the pre-push smoke hook spent 159.6 s and 141.3 s discovering 7 and 10 related test files on two publishes (its own PRE_PUSH_SMOKE_DISCOVERY line), because the changed-mode Vitest listing transforms the whole suite's import graph — surface: scripts/pre-push-smoke.mjs and scripts/lib/pre-push-scope.mjs, the related-mode listing only

## What changes

In related mode the hook already runs a static import scan before the exact listing, but only to decide whether to skip. It now also collects the test files that scan reaches from the changed files. It passes them as file filters to the same changed-mode, files-only Vitest listing call. Vitest then walks the import graphs of those candidates instead of the whole suite, and the selected list is still Vitest's own answer, limited to the candidates.

The candidate scan is wider than the skip estimate, so it does not leave out a test Vitest would find:
- it seeds from every changed file, with no types-only pruning;
- it follows relative `vi.mock` / `vi.doMock` / `vi.importActual` / `vi.importMock` paths (79 test files use them);
- it resolves imports of a changed non-source file such as JSON.

It returns no candidates, and the hook lists the whole suite exactly as before, in four cases:
- the scan finds no test;
- the scan throws;
- a changed source lies outside src/, tests/ and scripts/ (for example packages/, reached through a resolve alias);
- the walk reaches a setup file (tests/setup/ or tests/vitest-setup.ts), which every test depends on.

Direct mode, the static skip, the breadth caps, the run step and the failed-file retry are unchanged.

## Decision-point inventory
- Related-mode listing: candidate-limited when the scan vouches for its candidates, whole suite otherwise.
- Static skip, breadth caps, direct mode, run and retry: unchanged.

## 1. Over-block
None: the hook selects the same files and runs them; nothing new can stop a push. A candidate scan error falls back to the whole-suite listing.

## 2. Under-block

The risk is a test the whole-suite listing would select that the scan does not reach, so it is never listed. Measured: on the five newest pushed heads (13 Dec 2026: 84c49027, 3eb03b1a, bec05e05, b6e80b15, a7312e17), old and new listings selected identical paths (missed 0, extra 0), compared as path lists on the Mac Mini. Edges the scan cannot see force the whole-suite listing (outside dirs, setup files). Remaining blind spots: an import built from a template string or variable, and require() through createRequire. Vite's graph cannot see those statically either. The smoke tier is not the merge authority; CI runs the full suite.

## 3. Level-of-abstraction fit
Reuses the hook's existing static import scan; no new parser or seam.

## 4. Signal vs authority compliance
No change: the smoke tier stays advisory to CI, which is the authority.

## 5. Interactions
The candidate list is passed as absolute paths to one Vitest call; at most the static skip threshold (3 x the smoke cap) paths reach the listing, because larger estimates skip first.

## 6. External surfaces
None.

## 7. Multi-machine posture
The same hook runs on every machine that pushes; no state.

## 8. Rollback cost
Revert the two script files and the test.

## Evidence

Offline phase split on the Mac Mini, 13 Dec 2026, related-mode heads 3eb03b1a and 84c49027:
- git diff: 0.04 s;
- static skip scan: 0.7 s;
- candidate scan: 0.8 s;
- whole-suite listing: 120.6 s and 125.9 s;
- candidate listing: 1.7 s and 1.9 s.

On the three wide heads, the real hook skips (static estimate over the cap) or uses direct mode and never lists, so they are unaffected. The publish-time hook line read 159.6 s and 141.3 s; the extra 20-40 s over the offline listing is not in any measured phase. The first publish after landing reads the hook line again.

## Seen before

Searched: pre-push smoke discovery | changed-mode listing | related test selection (scripts and tests on main 4afcaa84, PR #3957, Group 22 records, 2026-12-13)
Found: 2026-11-26, PR #3957 (never landed) proposed its own selector, narrower in scope; 2026-12-13, Group 22 (pre-push-discovery-timing, 3eb03b1a) added the discovery timing line and listed faster discovery as outstanding; 2026-12-05, the static skip scan was added after a 10 min listing on the Laptop.
Differs: keeps Vitest's own exact listing and only narrows the files it reads; proven by identical paths on five pushes.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 10:08 PT: CONCUR on the logic of tree 0581de05 over 046f9f7a (push gate, Chief 09:41). Checked: every case the scan cannot vouch for falls back to the whole suite (sources outside src/tests/scripts, covering root vitest configs and the packages alias target; a setup file reached, covering the supertest alias; non-source-only changes; a caught scan error); Vitest still decides inside the candidate set; no template-string imports or non-relative internal imports on main; the remaining blind spots (createRequire) are shared with Vite's graph. One fix asked: restore scripts/pre-push-smoke.mjs mode 100755, applied in this tree with no other change.
