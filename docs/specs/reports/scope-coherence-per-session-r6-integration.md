# Round 6 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (155 lines).

**Verdict: MINOR ISSUES** (two design fixes, both a few lines of spec)

## Round-5 findings
- R5-1 (collector stdout on Codex): **resolved.** The Codex registration is unchanged (item 4), so no new script runs on Codex PostToolUse.
- R5-2 (Codex input shape / reads that only add): **resolved by deferral.** Codex goes quiet, says so, is tested, and has a named follow-up.
- R5-3 (wrong write-surface home / standby guard): **partly resolved.** The routes move to WriteDomainRegistry and the inventory is shrunk; the guard bypass is declared. But see A, and P1 below.
- R5-P1 (Codex `source`, token fallback): **resolved.** No `source` means no reset, and no token means the call is skipped. See P3.
- R5-P2 (no SafeFs file rename): **resolved** by `fs.renameSync`. See P2.
- R5-P3 (no off switch): **resolved as accepted.** It's recorded in Left behind.
- R5-P4 (mixed-version flat file): **resolved as accepted.** It's stated in item 10.

## New findings
A. **DESIGN — the posture's "not synced" basis is contradicted by the code.** The spec rests machine-locality on `.instar/state/` being gitignored by `init.ts`. The codebase deliberately does *not* treat that tree as excluded. `FileClassifier.ts` (~160–167) says "Deliberately NOT the whole `.instar/state/` tree — only the paths whose classification names `git-sync-excluded`". Each machine-local direct-write store is listed there and in `WriteDomainRegistry.MACHINE_LOCAL_DIRECT_WRITE_FILES` (~140), and a test asserts that pairing. The hooks write `.instar/state/scope-coherence/` directly, outside any route. Fix: add the directory (and `scope-coherence.legacy-v1.json`) to the FileClassifier sync exclusions and to `MACHINE_LOCAL_DIRECT_WRITE_FILES`, with a valid story (`fileLevel: 'git-sync-excluded'`). Note that the entry type allows only `justification: 'hardware-bound-resource'`, which per-session nudge state is not. The spec must name the justification it uses under Standard A (likely `operator-ratified-exception` with a checkable ref), or widen the type with that ratification.

B. **DESIGN — Standard B: sweep errors go to DegradationReporter.** `DegradationReporter` sends Telegram alerts to the attention topic and feedback reports (DegradationReporter.ts lines 11–13, 160) unless an event is `internalOnly`. An hourly sweep error is recoverable, because the next sweep retries, so a report on first failure is a first-detection escalation. Fix: report with `internalOnly: true`, or escalate only after N consecutive failed sweeps (state the count, the dedupe key and the latency).

## Precision
- P1: `RouteEntry.method` is `MutatingMethod` (POST/PATCH/PUT/DELETE; WriteDomainRegistry.ts ~72), so the writing `GET /scope-coherence/check` can't be classified there. Say it is noted rather than registered, or make `/check` read-only and record the shown checkpoint elsewhere.
- P2: `SafeFsExecutor` has no async `safeUnlink`. It has `safeUnlinkSync` (line 582) and the async `safeRm` (line 428). Name the real call for the batched async sweep.
- P3: the generated session-start hook parses `source` only when the framework is claude-code and recovery is enabled (PostUpdateMigrator.ts ~21380), and otherwise defaults EVENT to `startup`. The reset must parse `source` on its own, not reuse EVENT, or a missing source would reset.
- P4: "one writer each" isn't strictly true. `POST /record` writes `<key>.json` and `GET /check` writes `<key>.checkpoint.json` beside the hooks. Nothing calls those routes today, but the claim should say "one hook writer".
- P5: the 7-day legacy removal runs only inside the migrator, so it happens at the first update after day 7, not on day 7.

P20: unmeasurable cases (a failed write, a missing or over-length id) all allow or skip, the least-harmful result. Backup: the counts are throwaway.
