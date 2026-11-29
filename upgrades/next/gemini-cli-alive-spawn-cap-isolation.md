<!-- internal-only -->
# Gemini alive test gets its own spawn-cap slot file

## What Changed

`tests/e2e/gemini-cli-alive-lifecycle.test.ts`: the "a REAL one-shot" case now points the host-wide spawn-cap semaphore at a private holders file under a temporary home (an `os.homedir` spy), and resets the semaphore and circuit-breaker singletons before building the provider. It asserts the holders path, and restores everything afterwards. This is the same isolation #4064 gave `internal-codex-account-room`. Test-only; no runtime code changes.

## Evidence

On 2026-11-28 at 21:57:38 PT, the main verify of e7dc1469 failed on this file alone, with `LlmCapacityUnavailableError: LLM spawn capacity unavailable (acquire-timeout)`. The live agent's sessions on the Studio held the shared `~/.instar/host-spawn-holders.json`, and the named-flake retry did not recover it. With the change, the file passes on the Studio: 2 of 2 tests, `tsc` clean. The new holders-path assertion passes inside the case. The smoke reaches its existing environmental skip here (no Gemini credentials), as before.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).
