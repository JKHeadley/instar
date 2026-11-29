# Side-Effects Review — Gemini alive test gets its own spawn-cap slot file

**Version / slug:** `gemini-cli-alive-spawn-cap-isolation`
**Date:** `2026-11-28`
**Author:** `echo (echo-increasing-throughput)`
**Second-pass reviewer:** `independent fresh reviewer subagent (no author context)`

## Summary of the change

This is a Tier 1, test-only change to one file (`tests/e2e/gemini-cli-alive-lifecycle.test.ts`, about 25 lines). It took one Studio focused run. The "a REAL one-shot" case spies `os.homedir` to a temp dir, then resets `_resetHostSpawnSemaphoreForTest()` and `__resetLlmCircuitBreakerSingleton()` before `buildIntelligenceProvider`, so the spawn-cap holders file is private to the case. It asserts that path, and in `finally` restores the spy, resets both singletons again, and removes the temp dir. It does not touch a decision point.

## Decision-point inventory

None. No runtime code changes, so this has no decision-point surface.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

---

## 2. Under-block

No block/allow surface — under-block not applicable. The test still proves the production funnel order and a real one-shot through the spawn cap. It no longer proves the shared host file, which was never its subject.

---

## 3. Level-of-abstraction fit

This is test fixture isolation, the same seam #4064 used. The longer-term fix, giving every test process its own holders file by default, belongs to the spawn-cap owner and is not in scope here.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point.

---

## 5. Interactions

The `os.homedir` spy is limited to this case and restored in `finally`. The smoke helper sets `process.env.HOME` for the child only during the call. The spy affects only in-process `os.homedir()` readers, which the singleton resets re-read. Other test files run in their own workers.

---

## 6. External surfaces

None. Test-only.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: test-only, with no runtime state.

---

## 8. Rollback cost

Revert the commit.

## Second-pass review

**Reviewer:** independent fresh reviewer subagent with no author context, on the exact worktree diff (2026-11-28 22:11 PT). Verdict: CONCUR. It checked spy timing (os.homedir is read only when the singleton is built, after the reset), no homedir use on the Gemini path, a balanced try/finally with complete restore, no weakened assertion, and valid imports. One nit: the try body was not indented; fixed before commit.
