# Side-Effects Review — Keep the embedding model and the tunnel binary outside the install folder

**Version / slug:** `caches-outside-install-folder`
**Date:** `2026-12-07`
**Author:** `echo (Gap Fixes Go Live)`
**Second-pass reviewer:** `concurred 2026-12-08 after two wording fixes (see Second-pass review below)`
**Change class:** correction — corrects: observed: SBU tree-drift measurement 26d9cba3 — surface: semantic search and the dashboard tunnel are unavailable until a 130 MB re-download after every update

## Summary of the change

Spec: `docs/specs/caches-outside-install-folder.md` (approved, converged). The embedding model and the cloudflared binary used to be written inside the install folder (`.instar/shadow-install/node_modules/...`), so every update threw away about 130 MB and the installer's tree check had to special-case 10 added paths and 3 directory changes. They now live under `<stateDir>/state/caches/` (`models/`, `cloudflared/`), which no update replaces and both git paths ignore.

Files: new `src/core/externalCaches.ts` (paths, `CLOUDFLARED_BIN` handling, 0700 root + Spotlight marker, per-process non-re-entrant lock per cache, in-flight temp set, pid-named temp sweep, once-per-version heal budget, atomic cloudflared install with stall-based abandonment, once-per-version re-install through the same install path (`installedFor` recorded before the download), removal of a leftover `cloudflared.next` from an older build). `src/memory/EmbeddingProvider.ts` (`cacheDir` config, `getCacheDir()`, sets `env.cacheDir` and passes `cache_dir`, locked load, set-aside-and-retry heal). `src/tunnel/CloudflareQuickProvider.ts` and `src/tunnel/CloudflareNamedProvider.ts` (one `this.binPath` for every existence check, install, token-file check and spawn; `use(this.binPath)` before every `Tunnel`; the imported `bin` is no longer read). Callers pass `modelCacheDir(config.stateDir)`: `src/commands/server.ts`, `src/ecosystem/buildEcosystemIdeas.ts`. `src/core/FileClassifier.ts` excludes `.instar/state/caches/` from git sync by code.

## Decision-point inventory

- `Where the caches live` — add — invariant: `<stateDir>/state/caches/` (git-ignored by both paths, update-proof).
- `Heal a broken cached model or binary` — add — at most once per instar version per machine, never destroying the existing copy.
- `cloudflared freshness` — unchanged — re-installed once per instar version, as every update did before. No refresh between versions (removed by the 2026-12-08 security review).
- `Start-time --version probe` — add — 10 s; timeout = unknown (start proceeds), non-zero exit/ENOEXEC = possible damage, EACCES = report only.
- `Tunnel start binary-missing` — pass-through — same failure reason string the manager already classifies.

---

## 1. Over-block

No block/allow surface over user input. The only "refusals" are tunnel starts that report `binary-missing`, and they happen exactly where today's code reports it (no binary and the install failed). Two narrowings, both stated in the spec: with `CLOUDFLARED_BIN` set to a path that does not exist, the provider now reports `binary-missing` instead of downloading into the operator's path (the spec says that path is never installed); and config-file named tunnels never download at all: no install of a missing binary, no per-version re-install, no probe and no heal; they spawn the binary that is there, exactly as before (unchanged; Identity 7090ab5f).

---

## 2. Under-block

- A damaged model or binary that appears again after the version's one heal is not healed until the next instar version; it degrades to today's behaviour (text-only search; tunnel start fails) with a degradation event. Accepted by the spec (§5).
- transformers.js may remember failed file lookups within a process; if it does, the heal's in-process retry could re-use a remembered failure. Not verified without running the real library against a damaged cache.
- A stalled first-time model download holds the model lock for the process (transformers' fetch has no timeout). Accepted in the spec as today's behaviour.
- The `cloudflared` package's download request cannot be destroyed from outside on abandonment (its `https.get` is internal); the abandoned request may keep running until the socket dies. Its late completion renames nothing.

---

## 3. Level-of-abstraction fit

The cache rules sit in one module that both providers and the embedding provider use, rather than three copies. Deletes reuse `SafeFsExecutor`; failure reporting reuses `DegradationReporter`; version comes from the existing `getInstarVersion()`. The heal is a self-repair step inside the component that owns the files, not a new monitor.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

Degradation events are signals only. The heal budget gates an attempt; it is never trusted as proof. The once-per-version re-install replaces the binary only after the download passed its own `--version` probe; a failed re-install keeps the working binary.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The thresholds are invariants named in the spec's `## Decision points touched` (once per version; 10 s start probe where timeout means unknown; 2-minute no-growth stall), each chosen so the failure outcome is today's behaviour.

---

## 5. Interactions

- **Shadowing:** the providers' start path now runs `prepareForStart()` before spawning; the TunnelManager's retry/backoff still owns what happens after a rejection. No check is shadowed.
- **Double-fire:** two `EmbeddingProvider` instances (server.ts, buildEcosystemIdeas.ts) share one folder; the per-process module-level lock serialises their loads and heals, and the heal budget is read and recorded under that lock. Quick and named providers share one cloudflared cache and one lock; at most one download is in flight per process.
- **Races:** the temp sweep runs under the lock and spares any temp in the in-flight set; a temp name enters the set before its folder exists. Cross-process: a sweep removes another pid's temp only when that pid is not live.
- **Feedback loops:** none. The heal and the per-version re-install cannot loop: one attempt each per version, recorded before the download.
- **#3104 (token-file):** the token-file check now receives the state path. `forgetTokenFileSupport` was removed; the per-version re-install runs before the first token-file check of a process, and the worst case of a stale cached answer is the token on the command line, the same as before this change.
- **PR #3940:** touches the same `bin` reads in CloudflareNamedProvider; whichever lands second rebases.

---

## 6. External surfaces

- Other agents on the same machine: each agent keeps its own copy under its own state folder (accepted cost, ~130 MB per agent).
- External systems: one cloudflared download per instar version per machine at the first tunnel start (the package's default release), the same as every update did before. No release-index request.
- Persistent state: new files under `<stateDir>/state/caches/` (`heal-<kind>.json`, `cloudflared/cloudflared.json` with `fetchedAt` and `installedFor`, the model and binary). Git-excluded by both ignore rules and by `FileClassifier`.
- The install folder no longer changes after boot (the point of the fix); SBU's allowlist can drop the 13 entries once every rollback target carries this fix (handoff tracked as CMT-3000, per spec §5). <!-- tracked: CMT-3000 -->
- Operator surface: no operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees is touched — not applicable.

- Screenshots: no visible change — the change moves where two downloads are stored; nothing on any screen moves.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local BY DESIGN** — regenerable downloads of public, versioned bytes (same class as `.instar/shadow-install*`, `.instar/bin/` and `.instar/state/claude-bin/`). Replicating them would carry a platform executable to machines of another architecture; every machine converges on identical upstream bytes, so nothing an agent learned or decided is stranded. No user-facing notices are emitted (degradation events go through the existing reporter); no durable agent state; no URLs.

**Status surfaces:** none new or changed. Degradation events surface through the existing `/health` degradation reporting, unchanged.

---

## 8. Rollback cost

Pure code revert, shipped as the next patch. The old location refills on next use (one re-download, as every update does today). An older version ignores `state/caches/`, which stays on disk and is reused on the next upgrade. No migration, no agent notification. Users see one extra download after a rollback, the same as an update today.

---

## Conclusion

Implemented as specified in §1–§4 with the Tests section's suites. One place follows the spec in spirit rather than letter, recorded in the implementation report: the real-transformers integration test fails rather than skips when the pinned model is absent (every existing real-model suite does the same; it is registered with the pre-worker model preparation). The automatic refresh in the converged spec was removed after convergence by the 2026-12-08 security review; cloudflared is instead re-installed once per instar version through the same install path. Focused test runs on the Mac mini passed on the committed code (receipt 12354869: unit 55/55, integration 3/3, e2e 11/11, typecheck clean), and the second-pass review concurred.

---

## Second-pass review (if required)

**Reviewer:** independent general-purpose subagent, 2026-12-08 00:41 PT, read-only, given the diff, this artifact and the spec.
**Independent read of the artifact:** Concern raised on two wording points, then concur. (1) The #3104 line still said `forgetTokenFileSupport` was removed "with the swap"; the swap no longer exists, so the words were dropped. (2) The SBU allowlist handoff said "tracked" without a record; it now cites CMT-3000 here and in spec §5. Otherwise the reviewer found the code matches every answer above: config-file named tunnels return before any install, re-install, probe or heal; no release-index request or `.next` swap remains; probe/heal semantics and per-kind heal records match; the `CLOUDFLARED_BIN` narrowing, multi-machine posture and rollback claims hold; the change class line is valid; and the first boot after upgrade re-downloads both caches into the new folder, as the spec states.

---

## Evidence pointers

- Fixtures: `tests/fixtures/cloudflared/version-output.txt` (real `cloudflared --version` from the installed 0.7.3 package binary).
- Tests: `tests/unit/external-caches.test.ts`, `tests/unit/embedding-provider-cache-dir.test.ts`, `tests/unit/cloudflare-bin-path.test.ts`, `tests/integration/install-tree-unchanged-after-caches.test.ts`, `tests/integration/embedding-cache-dir-real-transformers.test.ts`, `tests/integration/cloudflare-built-provider-bin-path.test.ts`, `tests/e2e/hybrid-search-lifecycle.test.ts` (cacheDir assertion).
- Live evidence (pre-merge `/test-as-self` and post-merge Studio measurement) per the spec's Tests section: not yet run.

---

## Class-Closure Declaration (display-only mirror)

**unbounded-self-action — closure: gap, tracked as ACT-2730** <!-- tracked: ACT-2730 -->. The heal on detected damage and the once-per-version cloudflared re-install are self-triggered actions. Each is bounded to one attempt per cache kind per instar version, recorded under the cache lock before the download, so neither can loop. Registering both in `src/testing/selfActionRegistry.ts` so `tests/unit/self-action-convergence.test.ts` proves they settle is ACT-2730 (due 2026-12-08); the trace closure then moves from gap to guard.

No agent-authored-artifact defect — not applicable. The heal and the per-version re-install are self-triggered steps; their convergence argument: control-loop edge = a failed load/probe (heal) or a new instar version (re-install) triggers one replacement attempt; steady-state bound = at most one heal per cache and one re-install per instar version, each recorded before the download; settling brake = the recorded `heal-<kind>.json` version and `installedFor` in `cloudflared.json`, both read under the per-process lock.
