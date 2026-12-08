---
title: "Keep the embedding model and the tunnel binary outside the install folder"
slug: "caches-outside-install-folder"
author: "echo (Gap Fixes Go Live)"
eli16-overview: "caches-outside-install-folder.eli16.md"
status: "approved"
approved: true
approved-by: "echo (Gap Fixes Go Live), 2026-12-07 23:16 PT, after reading the convergence report; agent-approved under 2.0 Rule 82 (touches neither the constitution nor a CODEOWNERS path). Approved knowing cross-model review degraded in all six rounds and three round-6 design fixes were made at the cap without a further round; both are stated in the report."
owner-assignment: "Chief of Staff 26229794 (2026-12-07 22:44 PT): owned fix for Gap Fixes Go Live, for the carrier after the 7 Dec carrier"
review-convergence: "2026-12-08T07:14:59.816Z"
review-iterations: 6
review-completed-at: "2026-12-08T07:14:59.816Z"
review-report: "docs/specs/reports/caches-outside-install-folder-convergence.md"
related-work-review-sha256: 01e2070516b6f17beff110764f75df78e7782cc602bcf01b73f27f8b31ff9796
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "timeout"
single-run-completable: true
frontloaded-decisions: 8
cheap-to-change-tags: 0
contested-then-cleared: 3
---

# Keep the embedding model and the tunnel binary outside the install folder

## Problem statement

A running agent writes two large downloads into its own install folder (`.instar/shadow-install/`):

1. **The embedding model** (`Xenova/all-MiniLM-L6-v2`, about 90 MB). `src/memory/EmbeddingProvider.ts` calls
   transformers.js `pipeline(...)` without a cache location, so transformers.js uses its default
   `env.cacheDir = <package>/.cache`, i.e. `node_modules/@huggingface/transformers/.cache/`.
2. **The cloudflared binary** (about 39 MB). `src/tunnel/CloudflareQuickProvider.ts` and
   `src/tunnel/CloudflareNamedProvider.ts` call the `cloudflared` package's `install(bin)` where `bin` is the package's
   default `node_modules/cloudflared/bin/cloudflared`.

Safe Build Updates measured this on the live Studio (proposed allowlist `tree-drift-allowlist.proposed.json` 26d9cba3,
studio-r12j8l draft): 11 added paths plus 3 parent-directory changes after first boot. The 11 include one deliberate
migration marker (`node_modules/.metadata_never_index`, written by `PostUpdateMigrator.migrateNodeModulesSpotlightExclusion`),
which is NOT a cache and is out of scope here.

Two costs:
- **Every update throws both away.** (The operator's words, relayed by the Chief of Staff on 7 Dec 18:06 in topic 154539's record: "We need standars that
  match AI level/exponential rates" and "not the same day, within 30 mins or an hour". The four-Mac finish line, a
  landed change running on all four Macs within 60 minutes and then 30, is the Chief of Staff's statement of that goal
  in the same message, not the operator's own wording.) An update replaces the install folder, so each update re-downloads about 130 MB
  before the machine is fully useful (semantic search and the tunnel). That time sits inside the
  "landed change running on all four Macs within 60 minutes" clock the operator set on 7 Dec 18:06.
- **The installed tree drifts from the staged tree.** The installer verifies the installed tree against the staged one,
  so each of these paths has to be special-cased (the proposed allowlist), widening what the installer must trust.

## Proposed design

Revised after review round 1. The round-1 draft copied an existing cache from the previous install folder; that step is
dropped. `UpdateChecker.applyUpdate` deletes `shadow-install.previous` (`retire-previous`, src/core/UpdateChecker.ts) as
soon as the promotion succeeds, before the new version first loads the model or starts the tunnel, so the copy would
almost never find anything. Consequence, stated plainly: **the first boot of the first version carrying this fix
downloads both once more, exactly as every update does today. From then on the model is never re-downloaded by an
update, and cloudflared is fetched again only when Cloudflare has published a newer release, off the boot path.**

### 1. Where the caches live: `src/core/externalCaches.ts` (new)

```ts
export function externalCacheRoot(stateDir: string): string     // <stateDir>/state/caches
export function modelCacheDir(stateDir: string): string         // <stateDir>/state/caches/models
export function resolveCloudflaredBin(stateDir: string, env = process.env): { path: string; managed: boolean }
//   CLOUDFLARED_BIN set  -> { path: env.CLOUDFLARED_BIN, managed: false }  (operator's binary: never installed, healed or deleted)
//   otherwise            -> { path: <stateDir>/state/caches/cloudflared/cloudflared[.exe on win32], managed: true }
```

- Under `<stateDir>/state/`, which no update replaces and which BOTH git paths already ignore: the agent state repo's
  `DEFAULT_GITIGNORE` lists `state/` (src/core/GitStateManager.ts) and `init` writes `.instar/state/` into the project
  `.gitignore` (src/commands/init.ts). The precedent is `ClaudeBinaryRetainer` (`.instar/state/claude-bin/`, a per-machine
  executable copy). Belt for homes whose project `.gitignore` predates that line: `.instar/state/caches/` is added to
  `DEFAULT_GENERATED_PATTERNS` in src/core/FileClassifier.ts, so `GitSync` excludes it by code, not by an ignore file.
  No `PostUpdateMigrator` step is needed: the classifier change reaches existing agents with the code.
- The root is created (or, if present, `chmod`ed) `0700` by our code before any library writes into it, with a
  `.metadata_never_index` marker (same reason as `migrateNodeModulesSpotlightExclusion`). An empty `CLOUDFLARED_BIN` is
  treated as unset.
- The rule "no sync fs" covers our code; the `cloudflared` package's own `install()` does some synchronous work on
  darwin (`execSync` tar), which runs outside the lock in the background and is accepted as today's.
- **Every delete goes through `SafeFsExecutor`** (async `safeRm` / `safeUnlink`, with an `operation` label), per the
  destructive-tool containment lesson (L12). All other file work is async (`fs.promises`); no sync fs on the event loop.
- **One per-process async lock** (`externalCaches.withLock(kind)`, one module-level lock per cache shared by every
  instance in the process) serialises the short steps that change the cache's files: model loads (which read and write the model folder),
  renames into place (install, per-version re-install, heal) and the temp sweep. Downloads and their probes never hold
  it: cloudflared's `install()` has no timeout of its own (a bare `https.get` in lib/install.js), so a stalled download
  inside the lock could block every tunnel restart. A download and its `--version` probe run in a pid-named temp folder
  outside the lock; only the final rename takes it. At most one cloudflared download is in flight per process (a start
  or heal that finds one running does not start another). A download is abandoned only when it STALLS: its temp file
  has not grown for 2 minutes. A slow but progressing download (a fresh machine on a poor link) is never abandoned, so
  it still completes as today's unbounded install does. On abandonment its request is destroyed where reachable, its
  name leaves the in-flight set and the slot is freed at once, and a late completion that finds itself abandoned renames
  nothing; its temp folder (now outside the set, with a live own pid) is removed by the next sweep under the
  own-pid-not-in-set rule. Basis: a stalled transfer makes no progress by definition; the outcome is today's for a
  machine that has a binary (it keeps working) and an honest `binary-missing` plus a retry at the next start for one
  that has none. Model
  loads take it too: the server builds two `EmbeddingProvider` instances (server.ts and buildEcosystemIdeas.ts) on one
  cache folder, and an unlocked load during another instance's heal would find the folder set aside and stay text-only
  for the process. The lock is not re-entrant: one critical section covers
  the whole load attempt, so a failed load, its heal and the heal's retry all run inside the section the load already
  holds, calling the unlocked inner load (`loadModelUnlocked`), never re-acquiring. The lock is held only around the
  load call and the file steps, never around embedding. A download's temp name enters this process's in-flight set before its folder is created and leaves it after its
  `finally`; the sweep reads that set under the lock, so it never removes a folder a running download is filling. The
  heal budget is read and recorded under the lock BEFORE a download starts, so
  two providers reaching a heal at once start one download, not two. Temp folders are
  named `<name>.tmp-<pid>-<random>` beside the target (same disk, so `rename` is atomic) and are removed in a `finally`
  after any failure. A sweep removes a `*.tmp-*` sibling only when the pid in its name is not a live process
  (`process.kill(pid, 0)` fails with `ESRCH`), or is this process's own pid and the folder is not in this process's
  in-flight set (an orphan from a failed step whose `finally` did not run); a live or unparseable pid is left alone. A
  reused pid can only spare a dead writer's folder until that pid exits (a leaked folder, never a wrong delete). That is cross-process evidence the
  writer is gone, not an age guess.
- **Heal budget: once per instar version per machine.** One record per kind in the cache root (`heal-model.json`,
  `heal-cloudflared.json`, each `{ version: instarVersion }`) is written when a heal is attempted. Each record is
  written only under its own kind's lock, so a model heal and a cloudflared heal at the same boot never overwrite each
  other (one shared file under two locks could). Basis: an update used to be the only
  thing that wiped damage, so one heal per version restores today's self-healing exactly and cannot loop across a crash
  loop or restarts. The marker only gates an attempt; it is never trusted as proof of anything. Written via temp + rename;
  unreadable or missing means "no heal yet this version".

### 2. Embedding model

- `EmbeddingProviderConfig` gains `cacheDir?: string`; `getCacheDir()` returns it. When set, `loadModel()` sets the
  library's process-wide `env.cacheDir = cacheDir` AND passes `cache_dir: cacheDir` to `createPipeline(...)`. Both are
  required on `@huggingface/transformers` ^4.3.2: its default is `<package>/.cache/` (`DEFAULT_CACHE_DIR` in src/env.js,
  checked in the Studio's installed 4.3.2), and two lookups drop the call's `cache_dir` (`get_tokenizer_files`,
  `get_config`), as `tests/helpers/realEmbeddingProvider.ts` (343c955e) records.
- `env.cacheDir` is process-global. Both production callers run in the server process and pass the same value,
  `modelCacheDir(config.stateDir)`: src/commands/server.ts and src/ecosystem/buildEcosystemIdeas.ts. A construction
  without `cacheDir` leaves `env.cacheDir` untouched (today's behaviour; tests keep their own save-and-restore).
- **A broken cached model heals itself, without ever losing a good copy.** A cache that survives updates also keeps
  damage an update used to wipe. When a load fails with `cacheDir` set, the model's folder exists and the heal budget for
  this version is unused: record the heal in `heal-model.json`, rename the folder to `<model>.broken`, and retry the load once
  (which downloads). Success: delete `.broken`. Failure (offline, or a cause unrelated to the files, such as the native
  runtime or memory): delete the partial download and **rename `.broken` back**, so the original copy is exactly as it
  was; semantic memory degrades to text-only as today and a `DegradationReporter` event names the cause. **An interrupted heal never blocks later heals.** If a load fails while a `<model>.broken` copy sits
  beside the folder (a crash mid-download left a partial folder, or a successful heal could not delete `.broken`), the
  folder that just failed is the bad one: delete it, put `.broken` back and try it once, with no download and no budget
  spent; only if that also fails does the ordinary heal run. A copy is never deleted unless another copy remains. A load failure
  with the budget already used degrades as today with the event, no rename. This matches today's provider, which never
  retries a failed load within a process (`initialize()` keeps the rejected promise). A first-use model download runs
  inside the model lock (the library writes the folder as it downloads) and transformers' fetch has no timeout; a
  stalled fetch therefore holds the model lock for the process. Accepted as today's behaviour: today a stalled load
  already hangs that instance for the process, and both instances depend on the same network. The tunnel lock is
  separate and unaffected.

### 3. cloudflared binary

- **Every use reads one resolved path.** Instar is ESM and `cloudflared` is CommonJS, so `import { bin }` is a copy taken
  at import time: the package's `use()` does not change it (verified by three reviewers with a live Node probe). Both
  providers therefore hold `this.binPath = resolveCloudflaredBin(stateDir).path` and use it for EVERY existence check,
  `install`, `cloudflaredSupportsTokenFile` check and `spawn` (CloudflareQuickProvider.ts ~108-110;
  CloudflareNamedProvider.ts 102, 120-122, 130, 208, 214). They also call `use(this.binPath)` before constructing the
  package's `Tunnel`, because that class spawns the package's own live binding. The imported `bin` is no longer read
  anywhere (a lint-style unit test asserts no provider reads it). If the token-file check read a stale path the token
  would fall back to the command line, undoing #3104; the test asserts the check receives the state path.
- **Atomic install, never delete first.** The package's `install()` writes straight into its target and checks nothing.
  So, outside the lock: `install(<name>.tmp-<pid>-<random>/cloudflared)`, `chmod 0755`, run `--version` through `execFile`
  (60-second timeout here: a fresh binary on a loaded Mac is slow to first start, and this probe runs in the background,
  not on the boot path), then, under the lock, `rename` over the target only on success and write `cloudflared.json` (temp + rename):
  `{ fetchedAt, installedFor }`. Any failure leaves the existing binary untouched and removes the temp folder. A fresh machine
  with no binary reports `binary-missing` on failure, as today.
- **Damage is an exit error, not a timeout.** At tunnel start the managed binary's `--version` runs (10-second timeout).
  A non-zero exit or `ENOEXEC` is treated as possible damage (`EACCES`
  is not: that is a permission or host restriction, reported, never "healed"): if the heal budget is unused, an atomic
  install replaces it (the tunnel start waits for that install, since a damaged binary cannot start a tunnel; a stall
  abandons it as above and the start reports `binary-missing`); the old binary is overwritten only by a verified new one, so an offline heal changes nothing. A
  timeout is "unknown", never damage: the start proceeds with the binary as today.
- **Config-file named tunnels never download.** In no-download mode (`installIfMissing: false`, named tunnel with a
  config file) the start only checks the binary exists and spawns it: no install, no per-version re-install, no probe,
  no heal, exactly as the old route did (security review 2026-12-08).
- **Freshness by parity: re-installed once per instar version.** cloudflared is re-installed once per instar version
  through the same install path the old package install used (the package's default, the current release; temp folder,
  `--version` probe, atomic rename under the lock), so an update brings the current release exactly as before. The
  claim is recorded in `cloudflared.json` as `installedFor` under the lock BEFORE the download (like the heal budget),
  so a crash loop cannot re-download every boot; a record without `installedFor` re-installs once (the first boot after
  this change, matching the download the update itself used to do). Install-if-missing records `installedFor` too. A
  failed or stalled re-install keeps the working binary untouched, reports one `DegradationReporter` event and the
  start continues normally. Automatic refresh between versions was removed by the 2026-12-08 security review: it
  would run a downloaded binary before any authenticity check. Adding it back needs independently trusted digest or
  signature verification before executing or swapping, and a re-check of the staged bytes at swap. A
  `cloudflared.next[.exe]` left by a build that had the refresh is removed through `SafeFsExecutor` by the temp sweep
  at the next tunnel start; it is never run or swapped in.
- `CLOUDFLARED_BIN` set (non-empty): nothing is installed, healed or deleted; that path
  is used as is.
- Every provider, with or without `stateDir`, calls `use(this.binPath)` before constructing a `Tunnel`; without
  `stateDir`, `this.binPath` is the package default, so existence checks and spawns always agree even though `use()` is
  process-wide. Both production constructions pass `stateDir` (`TunnelManager.buildDefaultPool`).

### 4. Offline first boot

- Unchanged: no network and no cached copy → model load fails, semantic memory runs text-only (existing degradation in
  server.ts); the tunnel reports `binary-missing`. Neither blocks boot. A heal attempt offline restores the original copy and
  is not repeated until the next instar version.
- With a cached copy (every boot after the first on this version line), offline boot keeps semantic search and the
  tunnel, which it did not have after an update before.

### 5. Installer and the tree-drift allowlist

- With this fix installed, a booted install folder gains none of the 13 cache entries SBU measured (10 added paths and
  3 parent-directory changes; the Spotlight marker, the 11th added path, stays). The allowlist can drop them only
  once every rollback target the installer may promote carries the fix too (an older version writes into its own package
  folder again). Owner of the allowlist: Safe Build Updates (r12j8l packet, proposed allowlist 26d9cba3). Completion of
  this work includes a handoff to that session with the shipped version and this condition, and their acknowledgment.
  The commitment is CMT-3000 (registered 2026-12-08, cited in the PR body) <!-- tracked: CMT-3000 --> and closes on SBU's
  acknowledgment.

  > **CMT-3000** — "When the fix lands I will send SBU the shipped version and the condition that the tree-drift allowlist may drop the 13 cache entries only once every rollback target carries the fix; this closes on SBU's acknowledgment."

- Rollback to an older version is safe: it ignores `state/caches/` (left in place, reused on the next upgrade).
  Going forward to a version, back, and forward to the same version again finds that version's heal budget already
  used: damage then waits for the next version, where today a reinstall would wipe it. Accepted; it is reported.

### Tests

- Unit `tests/unit/external-caches.test.ts`: paths on darwin/linux/win32; `CLOUDFLARED_BIN` respected (`managed:false`);
  root created 0700 with the Spotlight marker; `FileClassifier` classifies `.instar/state/caches/models/x.onnx` as
  `exclude`; `DEFAULT_GITIGNORE` ignores `state/caches/...` (via `git check-ignore` in a temp repo).
- Unit `tests/unit/embedding-provider-cache-dir.test.ts`: with `cacheDir`, `env.cacheDir` equals it during creation and
  `cache_dir` is passed; without it, both unchanged; load failure → `.broken`, one retry, `.broken` deleted on success;
  retry failure → original folder restored byte-identical (digest), text-only, one degradation event; budget used → no
  rename on a later failure (also across a simulated restart); every delete goes through `SafeFsExecutor`.
- Unit `tests/unit/cloudflare-bin-path.test.ts`: both providers pass `this.binPath` to the existence check, install,
  token-file check and spawn, and call `use()` with it; no source read of the imported `bin`; a failed `--version` leaves
  the existing binary byte-identical; a `--version` timeout triggers no heal; heal at most once per version across
  restarts; a second download while one is in flight is not started; an abandoned download leaves the binary
  untouched; two instances: a load waits while another instance heals; the sweep spares a temp folder whose pid is live
  and removes one whose pid is dead; an install probe that answers in 30 s is accepted; once-per-version re-install: a
  new instar version re-installs exactly once and records `installedFor`, the same version installs nothing, a failed
  re-install keeps the old binary byte-identical, reports once and does not throw; no automatic refresh:
  `prepareForStart` never contacts a release index and never downloads when the binary exists and `installedFor` is
  current, a leftover `.next` from an older build is removed and never swapped in, and the providers schedule nothing
  after start;
  `CLOUDFLARED_BIN` (non-empty) disables everything, empty means unset.
- Plain-node test of the BUILT providers (`node` on `dist/`, not vitest), because vitest's module interop can hide the
  ESM snapshot: a fake `install` writes a script at the target; the spawned path is the state path.
- Integration with the REAL transformers (asserts `version` starts with `4.`; pinned local model, `allowRemoteModels`
  false, as realEmbeddingProvider.ts): after a load with `cacheDir`, the package folder's tree digest is unchanged and
  `config.json` / `tokenizer_config.json` / `onnx/model.onnx` are under the state cache.
- Integration `tests/integration/install-tree-unchanged-after-caches.test.ts`: temp state + temp install folder; a model
  load and a tunnel start (fake network installer, real provider code) leave the install folder's digest unchanged.
- E2E: the server boot E2E triggers one embed and asserts `/health` 200 and `getCacheDir()` under `<stateDir>/state/caches`.
- **Live evidence BEFORE merge (Bug-Fix Evidence Bar):** `/test-as-self` deploys the PR's dist into a throwaway agent,
  boots it, triggers one embed and starts the tunnel, then replaces the install folder with a fresh copy (what an update
  does) and boots again with every networked feature switched off in the throwaway's config (tunnel, auto-update and update
  checks, Threadline relay, Telegram/Slack, feedback forwarding; the report lists exactly which were off), so no
  legitimate outbound connection is attempted, runs the
  cloudflared start probe and one embed, with ALL outbound network denied (macOS `sandbox-exec` network rules cannot match a hostname, so
  everything outbound is blocked; localhost stays allowed for the server). Pass: semantic search loads and the cloudflared binary passes its start probe on that blocked boot;
  the sandbox's own violation log for that process shows zero denied outbound connections (a fetch attempt that
  failed and fell back to the cache would show a denial, so success alone is not taken as proof); and the install
  folder's digest after boot equals its staged digest. The tunnel is not expected to connect on that boot; the binary's start probe is what is checked.
- Parser fixture is REAL bytes: a captured `cloudflared --version` output from the binary installed by the
  `cloudflared` package (0.7.3 installed on the Studio today; the binary reports its own `YYYY.M.P`), stored under
  `tests/fixtures/cloudflared/`, feeds the parser; hand-written strings are used only for the malformed-input cases.
- **Live evidence, after merge:** on the Studio, with SBU's tree-drift measurement, a booted
  install of the fixed version shows zero of the 10 cache paths, and first-boot time to "semantic search ready + tunnel
  up" is measured before (current version) and after (second update on the fixed line). Both numbers go in the PR.

## Decision points touched

- **Where the caches live** — `invariant`; basis: external-constraint; evidence: `state/` is the only agent-owned folder that both git paths already ignore and no update replaces (GitStateManager `DEFAULT_GITIGNORE`, init.ts project ignore).
- **Heal a broken cached model or binary: at most once per instar version, never destroying the existing copy** — `invariant`; basis: external-constraint; evidence: today an update is the only event that wipes a damaged cache, so one heal per version reproduces today's recovery cadence exactly; the provider today never retries a failed load in a process. The fallback is today's degradation, reported.
- **Re-install cloudflared once per instar version; no refresh between versions** — `invariant`; basis: external-constraint + irreversible-consequence; evidence: today every update re-runs the package install, so one re-install per version through the same path keeps today's freshness; a refresh between versions would run a downloaded binary before any authenticity check (security review 2026-12-08).
- **Start-time `--version` timeout of 10 seconds is "unknown", not damage** — `invariant`; basis: irreversible-consequence; evidence: treating a slow probe as damage would replace or lose a working binary on a loaded Mac; the timeout only bounds how long a start waits, and the outcome on timeout is today's behaviour.

## Multi-machine posture

- No gate, sentinel or authority is added, removed or changed by this spec; `DegradationReporter` events are signals only.

- **No agent state is introduced.** Both items are regenerable downloads of public, versioned bytes, the same class as the
  install folder they move out of (`.instar/shadow-install*`) and `.instar/bin/`, both already sync-excluded with no
  posture marker, and as `.instar/state/claude-bin/` (ClaudeBinaryRetainer: a per-machine executable copy under the
  gitignored state folder). Nothing an agent learned, decided or owns lives here; two machines with different cache
  contents behave identically; a machine without the cache recreates it from the public source.
- Decision (author's, for reviewers to contest): these caches are dependencies, not a feature or state surface, so no
  `machine-local-justification` key is claimed, following the precedents above. They are excluded from git sync by
  `FileClassifier` and the `state/` ignore rule; they are never replicated because replication would carry a platform
  executable to machines of another architecture.
- Standard A denies "an intentional per-machine cache" as a locality reason for agent state. That clause does not reach
  here: the content is not derived from anything the agent did, and every machine converges on identical upstream bytes,
  so there is no divergent state for a machine-local posture to strand.
- No notices, topic state or URLs are introduced.

## Frontloaded Decisions

- Location `<stateDir>/state/caches/` — decided (git-ignored by both paths, update-proof).
- No copy from previous installs — decided (the previous folder is already deleted when the new version first runs).
- Heal once per instar version, restoring the original on failure — decided.
- cloudflared re-installed once per instar version through the old install path (parity); no refresh between versions (security review 2026-12-08) — decided; adding one back needs trusted digest or signature verification first.
- Per-agent copies (two agents on one Mac each keep their own ~130 MB) — accepted cost: a shared OS cache would need new
  ignore, permission and sync handling for a one-time download per agent.
- `CLOUDFLARED_BIN` wins over everything — decided.
- Ships on, no flag — decided: the change only moves where two downloads are written, and nothing durable or external
  is created (the caches are git-excluded by code). Rollback is a code revert; the old location refills on next use.
- PR #3940 overlap (the `bin` reads in CloudflareNamedProvider): whichever PR lands second rebases.

## Maturation plan

- **test-agent-live:** the pre-merge `/test-as-self` run on a throwaway agent (two boots across a replaced install folder, second boot network-denied) passes before merge.
- **dev-agent-live:** ships on; on the Studio the first fixed version is measured (tree-drift: zero of the 13 cache entries; first-boot time to semantic search ready and tunnel up, before and after) within the day of landing.
- **fleet:** on by default for every agent with the release; no switch, because the change only moves where two downloads are written.
- **graduation criterion:** the Studio measurement shows zero cache entries in the booted install folder and no model download on the second update of the fixed line; SBU acknowledges the allowlist condition.
- **dark-window:** none; nothing ships dark.
- **ladder:** not applicable: an on-by-default correction with no switch and no dark phase, so there is nothing to graduate through.

## Change class

`Change class: correction — corrects: observed: SBU tree-drift measurement 26d9cba3 — surface: semantic search and the dashboard tunnel are unavailable until a 130 MB re-download after every update`

Classification note: no new capability is added. cloudflared is re-installed once per instar version through the same
install path, as every update did before; there is no refresh between versions. A failed re-install keeps the working
binary, so it cannot regress a working tunnel.

## Constitutional fit

- **Structure beats Willpower**: the tree-drift allowlist is a list someone must keep right; removing the drift at its
  source removes the list entries instead of maintaining them.
- **Self-Heal Before Notify**: a damaged cache heals with one set-aside and retry before anything is reported.
- **No Silent Degradation to Brittle Fallback** (spirit): every heal failure is reported, never swallowed.

## Related work

```related-work-json
{
  "observedAt": "2026-12-08T07:05:48Z",
  "paths": [
    "src/memory/EmbeddingProvider.ts",
    "src/tunnel/CloudflareQuickProvider.ts",
    "src/tunnel/CloudflareNamedProvider.ts",
    "src/commands/server.ts",
    "src/ecosystem/buildEcosystemIdeas.ts",
    "src/core/FileClassifier.ts",
    "src/core/UpdateChecker.ts"
  ],
  "keywords": [
    "cacheDir",
    "cloudflared",
    "embedding",
    "cache_dir",
    "install folder",
    "tree drift"
  ],
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects: read all 33 project titles by hand, not by keyword (a keyword search would only prove no-literal-match). Two are adjacent: 'Rebuild any machine in one step' and 'Disk Space (All Machines)'.",
      "locator": "evidence:studio-projects-2026-12-08",
      "matchCount": 2,
      "matches": [
        {
          "ref": "evidence:project-rebuild-any-machine",
          "decision": "set-aside",
          "reason": "Rebuilding a machine still downloads both caches once on first boot; this fix neither helps nor conflicts."
        },
        {
          "ref": "evidence:project-disk-space-all-machines",
          "decision": "set-aside",
          "reason": "The caches move folders, not size; Disk Steward may later count state/caches as regenerable, which this spec does not require."
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "Keyword hits via instar dev:claim-check, PLUS a word-filtered title list (update/install/tunnel/model/cache/download) across 2921 spec files, each surviving title judged by hand for meaning. Limit: a spec whose title uses none of those words was not read; the source files touched were searched instead.",
      "locator": "repo:docs/specs",
      "matchCount": 6,
      "matches": [
        {
          "ref": "repo:docs/specs/onnx-idle-unload.md",
          "decision": "set-aside",
          "reason": "Governs when the loaded model is freed from memory, not where its files are cached."
        },
        {
          "ref": "repo:docs/specs/cwa-unify-stores.md",
          "decision": "set-aside",
          "reason": "Unifies memory stores that use embeddings; does not touch model file location."
        },
        {
          "ref": "repo:docs/specs/recall-vector-primary.eli16.md",
          "decision": "set-aside",
          "reason": "Changes recall ranking with vectors; model cache location unaffected."
        },
        {
          "ref": "repo:docs/specs/tunnel-retry-exhaustion-notify.md",
          "decision": "set-aside",
          "reason": "Notification after tunnel retries; binary path unaffected."
        },
        {
          "ref": "repo:docs/specs/disk-steward.md",
          "decision": "set-aside",
          "reason": "Disk Steward clears only the npm cache and Xcode DerivedData; it never touches state/caches, so the two cannot fight."
        },
        {
          "ref": "repo:docs/specs/lifeline-shadow-install-self-heal.md",
          "decision": "set-aside",
          "reason": "Heals a missing install folder; caches outside it are unaffected and survive that heal too."
        }
      ],
      "limit": "Title filter uses fixed words before judgment; specs titled in other terms may be missed."
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check on the touched paths plus gh pr list --state open searching cloudflared/embedding/cache.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3940",
          "decision": "set-aside",
          "reason": "Restart continuity for the named tunnel in CloudflareNamedProvider. This spec rewrites every read of bin in that file (existence, install, token-file check, spawn), so the overlap is several lines; whichever PR lands second rebases."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged, last 30 days, cloudflared/embedding/cacheDir/transformers.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4319",
          "decision": "reuse",
          "reason": "Test model loads with no network via env.cacheDir plus allowRemoteModels false; the same env.cacheDir requirement is reused here for production and its pinned-model harness is reused for the real-library integration test."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4315",
          "decision": "set-aside",
          "reason": "Keeps the test cache env var through the worker env strip; test-only."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3104",
          "decision": "set-aside",
          "reason": "Moves the named tunnel token to a file under the state folder; same state-folder pattern, different file."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives on the Studio agent server: 2 initiatives, neither about caches or the install folder. SBU's tree-drift allowlist 26d9cba3 (studio-r12j8l draft) is the measurement this spec answers.",
      "locator": "evidence:studio-initiatives-2026-12-08",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

- Open PR #3940 (fix/dashboard-tunnel-restart-continuity) touches CloudflareNamedProvider.ts for restart continuity.
  This spec rewrites every `bin` read in that file; whichever lands second rebases.
- Specs matched by keyword, each read: onnx-idle-unload.md (when the loaded model is freed; orthogonal),
  cwa-unify-stores.md and recall-vector-primary.eli16.md (users of embeddings; unaffected), tunnel-retry-exhaustion-notify.md
  (notification after retries; unaffected).
- SBU's proposed allowlist 26d9cba3: can shrink once rollback targets carry this fix (section 5); not superseded.
- Related-work search lookback is 720 hours by default; older merged work on the touched files was reached through the
  source itself (git history of the two providers and EmbeddingProvider.ts was read where relevant, e.g. #3104, #4319).

## Open questions

*(none)*
