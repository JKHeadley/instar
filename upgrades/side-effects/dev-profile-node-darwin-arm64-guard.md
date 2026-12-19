# Side-Effects Review — dev:profile-node refuses on Apple Silicon without --force

**Version / slug:** `dev-profile-node-darwin-arm64-guard`
**Date:** `2026-12-18`
**Author:** `echo (Gap Fixes builder session on the Studio); code and test first written by the feedback executor in PR #3432`
**Second-pass reviewer:** `Small Failures (non-author; CONCUR ac5c635a on r1 6191d36e; r2 and r3 change records wording only)`

**Change class:** correction — corrects: observed: feedback item feedback-4a1fdfc2-f88d-43fe-895e-ecb61db4855a (instar dev:profile-node, the documented way to CPU-profile a live agent server, reportedly killed the server with SIGILL on SME2-capable Apple Silicon while the embedding model ran: the V8 sampler signal landed in onnxruntime SME2 kernels), first fixed in PR #3432 and re-cut on main 7ebf6d92 — surface: instar dev:profile-node on Apple Silicon

## Summary of the change
1. **src/commands/devProfileNode.ts.** runDevProfileNode reads the host (opts.host, else the new optional deps.host(); productionDeps returns process.platform and process.arch). On darwin-arm64 without force it prints why and returns 1 before resolving or signalling any process. Everything after the check is unchanged.
2. **src/cli.ts.** dev:profile-node gains a --force option, passed through as force.
3. **tests/unit/devProfileNode.test.ts.** Three cases: refusal on darwin-arm64 (exit 1, no SIGUSR1, no capture, the message names SIGILL and --force); --force on darwin-arm64 profiles; linux-x64 profiles without the flag.
4. **upgrades/next/dev-profile-node-darwin-arm64-guard.md.** The release note, rewritten in plain words. The executor's generic note is dropped.

## Decision-point inventory
- Refuse on darwin-arm64 unless --force — invariant; basis: the host check is exact (platform and arch). It is deliberately broader than the hazard (M4+ with onnxruntime loaded), because proving either from outside the target needs fragile probing in a diagnostic tool; the cost of a false refusal is one flag.

## 1. Over-block
An M1 to M3 Mac, or a target without onnxruntime, is refused although profiling would be safe. The message says when --force is appropriate.

## 2. Under-block
The check reads process.platform and process.arch of the Node running the command, not of the target. An Intel (x64) Node under Rosetta on an Apple Silicon Mac reports x64, so it is not checked, and it can still signal a native arm64 target without --force. Probing the target's architecture is not added (it would need platform-specific inspection of another process). Other platforms are not known to have this hazard and are unchanged.

## 3. Level-of-abstraction fit
At the command's entry, before the target is touched.

## 4. Signal vs authority compliance
A refusal with an explicit override, on an exact host fact; no judgment is encoded.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
None: the check runs only in runDevProfileNode. A script that profiled on Apple Silicon now exits 1 and must add --force.

## 6. External surfaces
The command's output on darwin-arm64. The generated CLAUDE.md line that tells agents to run dev:profile-node (src/scaffold/templates.ts 1409) is unchanged on purpose: changing it needs a migration for every installed agent, and the refusal itself names --force and when it is safe, so an agent following the line gets an actionable answer.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
The refusal says what it refused, why, and how to proceed.

## 7. Multi-machine posture (Cross-Machine Coherence)
Machine-local by design: it reads the host it runs on.

## 8. Rollback cost
Revert. Nothing is stored.

## Migration parity
None: no installed file changes.

## Seen before

- **Searched:** "profile-node", "SIGILL", "SME2", "onnxruntime" and the history of src/commands/devProfileNode.ts in merged changes and open PRs (18 Dec 2026).
- **Found:** PR #3432 (feedback executor, 18 Nov 2026), this fix, open and never landed. dev:profile-node itself came from #730 (June 2026).
- **Differs:** none on main guards the profiler on any platform.

## Evidence
- main 7ebf6d92: devProfileNode.ts has no host check; runDevProfileNode signals the target directly.
- The executor's record on #3432: the refusal test failed on the old code (exit 0, expected 1) and all 15 tests in the file passed after.

## Checks
- Narrow type check on the three files: 0 errors in them; the two errors reported (src/commands/slack-cli.ts 35, src/messaging/slack/SocketModeClient.ts 219, both TS2769, reached through cli.ts imports) are identical on 7ebf6d92.
- Fixed-wait count 0 in the test file, as on 7ebf6d92; destructive lint clean.
- Tests not run on this cut: the Studio refuses vitest; the first run is the Mini screen.
