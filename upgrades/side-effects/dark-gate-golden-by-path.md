# Side-Effects Review — the dark-gate golden check is keyed by path, not line number

**Version / slug:** `dark-gate-golden-by-path`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** no-behaviour-change — tests only: the dark-gate golden check compares hand-authored dotted paths in source order and checks each attributed line holds `enabled: false`, instead of pinning line numbers; no lint, product or config code changes

## Summary of the change

`tests/unit/lint-dev-agent-dark-gate.test.ts`, Assertion C (e), compared the attributor's `{ line → dotted path }` output with a hand-authored map keyed by line number in `src/config/ConfigDefaults.ts`. Any insertion above a mapped row shifted every key, so the test failed on changes that add no dark default. That is what turned the group screen 1024 red at 14:53 on 13 Dec 2026 (ledger B49). The file carried over 200 lines of renumbering history.

Now:

- `goldenPathProblems(file, expected)` runs the same real attributor. It returns a problem when: the attributed paths, sorted by line, differ from the hand-authored list; an attributed line holds no `enabled: false` literal in the file; or two paths share a line.
- The golden test holds the same 31 dotted paths, hand-authored in source order (moved from the map, not regenerated), and expects no problems. Built on group 38's tree (eedc1e5c), which adds the two signed-placement dark defaults; One Decision Card found at 17:05 that a build on 0132ab83 would miss them and conflict on this file.
- A new test, Assertion C (e) insertion, inserts seven lines (comments, an `enabled: true` default, a nested block) at the top of `SHARED_DEFAULTS` in a temp copy and expects no problems. Inserting a multi-line `enabled: false` default fails by name (`unexpected [shiftProbeDark.enabled]`).

## Decision-point inventory

None. The lint and its attributor are unchanged. This is the test that guards the attributor.

## 1. Over-block

None. The test stops failing on insertions that change no dark default.

## 2. Under-block

- An addition, removal, rename or reorder of a dark default still fails: the ordered path list differs.
- An attributor that points at the wrong line still fails if that line holds no `enabled: false`. If it pointed at a different real `enabled: false` line with the same path order, that would no longer fail. The old map caught that as a line mismatch. That needs two attribution errors that cancel out exactly, and the lint's real decision is by path, not line, so the guard keeps what the lint relies on.
- A one-line `key: { enabled: false }` is attributed as `.enabled` by the current attributor, as before. That is unchanged, and the insertion test uses the multi-line form ConfigDefaults uses.

## 3. Level-of-abstraction fit

Right layer. The brittleness was in the test's key, not in the attributor or the lint.

## 4. Signal vs authority compliance

Not applicable: tests only.

## 5. Interactions

- Changes that insert above the mapped rows no longer need to renumber this file. That removes the renumber step and its late-red risk from every ConfigDefaults change.
- The insertion test writes only a temp copy, which it removes in `finally`.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: test file only.

**Status surfaces:** none changed.

## 8. Rollback cost

One revert.

## Conclusion

The same hand-authored canary, keyed by what the lint decides on (dotted paths) instead of where they sit. Harmless insertions stop failing joint screens.

## Seen before

Searched: specs and records naming the dark-gate golden map or its line numbers (lint-dev-agent-dark-gate.test, line map, pinned line numbers)
Found: 2026-12-13, mentor-spend-cap-default-retired (shaped its edit so the line numbers pinned by this test would not shift); 2026-12-13, reaper-orphan-ppid-and-closeout-gate-default (screen 1024 red on this map, fixed by renumbering by hand); keyword-intent-conversions-1-and-3 (lists this golden as a file to renumber)
Differs: those worked around the pinned lines one change at a time; this removes the line numbers from the check, so no future change has to.

## Second-pass review

**Reviewer:** One Decision Card, 13 Dec 2026 17:07 PT: CONCUR on B49 (tree f240bd91 on group 38's eedc1e5c; differs from it only in the dark-gate test and its three records): the golden check now compares dotted paths in source order (31, including both signed placement switches before the lease self-heal rows), requires every attributed line to hold a literal enabled: false and no line to be attributed twice, and an insertion test shows a harmless block passes while a new dark default fails by name; the one narrowing (two cancelling misattributions onto real dark lines in the same order) is named in the record.

## Evidence pointers

- Compass ladder item for Gap Fixes, 13 Dec 2026 16:56:47 PT (ledger B49; serves rung 3 and alarm A1). Adopted by the Chief at 16:57:35.
- Hand replica on the Studio (no test runner there), with `goldenPathProblems` and `EXPECTED_PATHS` taken verbatim from the edited file and the real attributor:
  1. Real ConfigDefaults on group 38's tree eedc1e5c: no problems (31 paths).
  2. After the seven-line insertion: no problems.
  3. The OLD line-keyed map after the same insertion: not equal, which is the failure screen 1024 hit.
  4. With a multi-line dark default inserted: `unexpected [shiftProbeDark.enabled]`.
- Before the change, group 38's map equalled the attributor's output on group 38's ConfigDefaults exactly (31 entries, already in source order, every line a real `enabled: false`), so the 31 paths were moved, not regenerated. The same check held on 0132ab83 with 29.
