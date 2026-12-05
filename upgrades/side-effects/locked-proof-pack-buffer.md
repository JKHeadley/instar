# Side-Effects Review — locked-proof test build: npm pack output no longer overruns the buffer

**Version / slug:** `locked-proof-pack-buffer`
**Date:** `2026-12-04`
**Author:** `echo (Remote Access, topic 131439)`
**Second-pass reviewer:** `not required`
**Change class:** `Change class: correction — corrects: observed: Mini locked-proof build 2026-12-04 11:02 PT failed with "spawnSync npm ENOBUFS" at npm pack after the build finished — surface: the locked-screen test build completes and writes its manifest at the normal npm log level`

## Summary of the change

Tier 1 (3 files of code and test, about 30 lines, plus the release note, ELI16 and this review; one review round). `scripts/build-locked-proof.mjs` now calls `npm pack` with options from a new helper, `npmPackOptions(cwd, stderr = 'inherit')`, in `scripts/lib/locked-proof-build.mjs`: stdin ignored, stdout piped (the tarball name), stderr passed through, 16 MB buffer. `tests/unit/locked-proof-build.test.ts` gains one test that runs a child writing about 2.6 MB of notices to stderr and a name to stdout, and checks both sides: the new options return the name, the old piped-stderr shape throws ENOBUFS. Effort: one review round, first commit attempt.

## Decision-point inventory

No decision-point surface. This is a developer script that builds a test package; it gates, filters or blocks nothing.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

---

## 2. Under-block

No block/allow surface — under-block not applicable. Remaining failure mode, unrelated to this fix: a stdout larger than 16 MB from `npm pack` would still fail, but npm pack prints only the tarball name on stdout.

---

## 3. Level-of-abstraction fit

Right layer. The fault is in how this one script spawns one child; the fix is at that call, with the option shape in the script's existing pure-helper module so it is unit-tested like the other helpers there.

---

## 4. Signal vs authority compliance

No decision point, so neither signal nor authority. Nothing here holds blocking authority.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No heuristic added at a competing-signals decision point.

---

## 5. Interactions

The npm notice lines now appear in whatever log the caller keeps (they used to be echoed there as well, since Node also forwards a piped stderr by default), so the visible output is the same. `npm run build` and the helper build already used inherited output. No interaction with other checks, recovery paths or infrastructure.

---

## 6. External surfaces

None at runtime. Only someone running `scripts/build-locked-proof.mjs` sees a difference: the build completes. The package contents, version string, manifest fields and helper signing are unchanged.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a developer build script run on one Mac at a time, with no state, notices or URLs. No status surfaces are added or changed.

---

## 8. Rollback cost

A plain revert. No data, config, migration or agent state is involved.
