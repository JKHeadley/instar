# Side-Effects Review — Provider-wiring e2e test gets its own spawn-cap slot file

**Version / slug:** `provider-substrate-spawn-cap-isolation`
**Date:** `2026-11-29`
**Author:** `echo (Scaling the Test Line, topic 145097)`
**Second-pass reviewer:** `independent fresh reviewer subagent (no author context)`

## Summary of the change

Tier 1, test-only change to one file (`tests/e2e/provider-substrate-live-wiring.test.ts`, 18 added lines). The "force mode (mirroring server.ts's subscriptionPathOption): calls served by the pool" case spies `os.homedir` to a temp directory, resets the host spawn semaphore singleton and the LLM circuit-breaker singleton, asserts the holders path is under the temp home, runs the case unchanged, then restores the spy, resets the singleton again and removes the directory. Same seam as #4064 (Codex account-room) and the gemini-cli alive isolation. Evidence: the Studio verifier journal records this exact case failing with `LlmCapacityUnavailableError: LLM spawn capacity unavailable (acquire-timeout) after 5028ms — host concurrent-spawn cap saturated` on 2026-11-24, 2026-11-26 (twice, once on main) and 2026-11-29 05:57Z, plus per-PR failures on #3580, #4071, #4061, #4080 and #4062 (29 Nov 02:01-04:59Z); seven failures in the last three days by the Chief's journal audit, every one on a Studio whose live agent held the slots.

## Decision-point inventory

None. No runtime code changes, so this has no decision-point surface.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

No block/allow surface — under-block not applicable. The case still proves the production funnel order (factory → router → pool adapter) under the real spawn-cap wrapper; it no longer proves the shared host file, which was never the case's claim.

## 3. Level-of-abstraction fit

Test fixture isolation at the same seam the two earlier fixes used. Giving every test process its own holders file by default is the spawn-cap owner's longer-term decision (noted in the host-wide spawn cap spec's test guidance) and is not widened here.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point.

---

## 5. Interactions

The `os.homedir` spy is scoped to the one case and restored in `finally`; the singleton reset runs before and after so no other case in the file (none of which spawns) sees the private file, and the next test file in the same worker starts from a fresh singleton. With the host-wide shared cap (#4125, in the line, not in this tree yet) the lazily built singleton will also declare into a caps file beside the holders file; under the spied home that file lands in the same temp directory and is removed with it, so the two changes compose. `__resetLlmCircuitBreakerSingleton` is the same outer-funnel reset the gemini isolation needed.

## 6. External surfaces

None. Test-only.

## 6b. Operator-surface quality

Not applicable.

## 6c. Delight the user

Not applicable (no visible surface).

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: test-only, no runtime state.

## 8. Rollback cost

Revert the commit.

## Class-Closure Declaration

The class is "an e2e/integration test that reaches the real spawn-cap funnel against the machine's shared holders file". Known members: codex account-room (#4064, fixed), gemini-cli alive (fixed), provider-substrate live wiring (this change). Journal check 2026-11-29 09:05 PT over 509 Studio runs: no other open row in the machine-dependent table carries the `LlmCapacityUnavailableError` signature (gemini-cli-alive's two sightings in the window, 29 Nov 03:10Z and 05:28Z, pre-date the merge of its isolation fix #4100 at 06:44Z the same day; no sighting since).

## Second-pass review

**Reviewer:** independent fresh reviewer subagent, no author context, read-only on the exact worktree diff (2026-11-29 09:15 PT). Verdict: **Concur with the review.** Verified: the force-mode path is `wrapIntelligenceWithCircuitBreaker(wrapIntelligenceWithSpawnCap(...))` and the spawn-cap wrapper reads `getHostSpawnSemaphore()` at build time, inside the `try`, after the spy and reset, so the singleton's holders path lands under the temp home; nothing else on the force path reads the home directory; the spy is scoped and restored before the directory is removed; `AgentServer` never calls the configure functions, so the reset loses nothing; every e2e/integration file that builds a provider and calls `evaluate()` now carries the same isolation (class closed at code level); `#4064` and `#4100` touched the files the artifact names; lint-safe (SafeFsExecutor, all imports used). Three MINOR notes, all folded: the breaker reset is belt-and-braces rather than load-bearing (kept, and now also reset in `finally` as the gemini model does, so "puts everything back" is true); evidence dates made consistent (UTC) across the test comment, ELI16 and this artifact; the caps-file sentence now says the file arrives with #4125, not that it exists in this tree.
