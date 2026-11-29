---
title: "Lease git work off the server's main thread: Spec"
slug: "lease-git-off-event-loop"
author: "echo"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: "lease-git-off-event-loop.eli16.md"
status: "draft"
approved: false
tier: 2
parent-spec: "docs/specs/lease-lapse-deferred-role-restart.md; related: docs/specs/relay-asof-holder-skew.md (unrelated mechanism, same night)"
lessons-engaged:
  - "P19 No Unbounded Loops: every network git step runs against a deadline derived from the lease cadence; past it the process group is killed and its exit verified. Every retry, confirmation and poll loop names its bound and backs off."
  - "P20 Verify the State, Not Its Symbol: a push is accepted only when its exact commit is in the remote's history and the remote head still names this holder at that epoch. A gap is attributed to git only when measured blocking time covers it and the gap itself shows no host suspend."
  - "Foundation audit (rounds 1-3): the lease CAS rides the agent's whole working tree, shared with registry sync, auto-commit, the git-sync job and the server's own file writes. Rules adopted: network and object-only git steps run async; working-tree, index and branch steps stay synchronous and local; the authenticated remote snapshot, not the working tree, is the lease authority once fetched."
  - "lease-lapse write-up 2026-11-29 (docs 2b57cade): two lapse triggers, a server freeze or a failed confirmation path; synchronous git is a candidate freeze source."
  - "Studio restart 2026-11-29 09:05:43Z: a 44 s freeze classified as sleep while the process burned little CPU. That fits an unmarked subprocess wait and fits CPU starvation equally well."
---

# Lease git work off the server's main thread

## 1. Problem

The lease runs git synchronously on the server's only JavaScript thread. `GitSyncManager.gitExec` calls `SafeGitExecutor.run`, which calls `execFileSync('git', …)` with a 30-second timeout per command. While a command waits on the network nothing else on the server runs: no health check answer, no Telegram, no scheduler, no lease timer.

`GitLeaseStore.casWrite` runs a `pull --rebase --autostash`, saves the registry file into the working tree, then runs `add`, `diff --cached`, `commit` and `push` (plus `symbolic-ref` and `push -u` when the first push fails), and after a failed push another pull-rebase. On a slow or dead network that is up to about two minutes of frozen server, against a 60-second lease and a supervisor that restarts after about 60 seconds of failed health checks.

Synchronous network git in long-running server code, checked against source on 2026-11-29:

| Call site | When it runs | Network commands | In this spec |
|---|---|---|---|
| `GitLeaseStore.casWrite` | every lease claim (seven coordinator entry points, below) | pull-rebase, push, push -u, pull-rebase | yes, §2.2 |
| `GitLeaseStore.refresh` | renewal when no tunnel medium is configured; `renewToTtlNow`; `renewForReclaim` | pull-rebase, push | yes, §2.2 |
| `GitLeaseStore.syncDown` via `LeaseCoordinator.primeFromDurable` | boot prime | pull-rebase | yes, §2.2 |
| `RegistrySyncDebouncer.flush` → `commitAndPush` | after role and lease-epoch changes, debounced | push, push -u | push only, §2.5 |
| `WriterFence.acquireFence` → `pullRebase` (skill learning) | each skill-learning commit step | pull-rebase | no: follow-up, §6 |
| boot `gitSync.sync()` | startup, while the boot health beacon is already answering | pull, push | no: follow-up, §6 |
| `GitSyncManager.flushAutoCommit` | debounced auto-commit timer | push | no: follow-up, §6 |
| `/git/commit`, `/git/push` routes | on request | push | no: follow-up, §6 |
| `GitKeyedLeaseStore` (KeyedLease) | not constructed anywhere in `src`; fold leases default to `LocalKeyedLeaseStore` | — | no: not live |

The coordinator reaches `casWrite` from `acquireIfEligible`, `advanceEpochForContestedWin`, `acquireOnOwnerDecommission`, `acquireOnConsent`, `acquireOnHandbackConsent`, `renew` and `renewForReclaim`. Lease decisions read the working-tree registry through `GitLeaseStore.read()` → `loadRegistry()`. The presumed-dead-holder check reads machine heartbeats (`lastSeen`) through `identityManager.loadRegistry()`.

A second gap hides the problem. `SleepWakeDetector` tells a sleep from a stall by the CPU the process burned through the gap and by the in-flight marker (`withSyncOp`). Git calls through `SafeGitExecutor.execSync` are not marked today; the only marked git call is one Local Verify `rev-parse`. Marking them would not help anyway. The detector's interval callback can only run after `execFileSync` returns, and by then `withSyncOp`'s `finally` has set the depth back to 0. The marker only serves the supervisor process, which reads its file mirror during the block. So a git freeze is logged as "Wake detected after ~Ns sleep".

On 2026-11-29 the Studio froze from 09:04:32 to 09:05:14Z, logged exactly that line, failed six health checks and was restarted at 09:05:43Z. That fits a git wait. It fits CPU starvation equally well: the Studio was running a full verify with 12 test workers plus browser work (Pipeline Strategy, 0234e595), and a starved process also burns little CPU. Nothing recorded which synchronous call, if any, was running. The Studio kept the lease, but a Laptop gate script read the frozen server as idle, dropped the Laptop from the peer list, and a test run was abandoned. A freeze does damage even when the lease survives.

Three seconds before that freeze, a session spawn finished. The Chief of Staff asked that the spawn path be checked for the same class of problem (CoS ea5bedff). Its tmux calls are marked and carry timeouts, except four `new-session` calls with none (`SessionManager.ts` lines 5345, 5832, 8963 and 9560 at commit fd9fc140d). None was in flight, so the spawn is not the direct cause on current evidence. The four untimed calls are still a latent version of the same risk.

## 2. Design

The rules for everything below:

- **Git steps that wait on the network, or that only write objects** (fetch, push, `hash-object`, `mktree`, `commit-tree` including signing), run async.
- **With the switch on, the lease and registry-sync paths never touch the working tree, the index or the local branch.** The working tree catches up through the existing git-sync job's pull, as today.
- **Lease reads take the newer of the fetched remote snapshot and the remote-tracking ref's lease,** so lease decisions never depend on the working tree having caught up, and never read HEAD or the dirty file.

### 2.1 Record blocking time, and name it

`BlockingIntervalLog`, a new module, keeps two things:

- **Per-tick accumulators.** For each kind (`git-network`, `git-local`, `tmux`), the total time spent in synchronous subprocess calls since the detector's last tick, with no lower threshold.
- **A ring of the 32 most recent named entries over 1 second.** Each entry holds the kind, a caller label, the start and end (monotonic clock, plus wall clock for the log), and the outcome.

`SafeGitExecutor.execSync` and `readSync` are newly wrapped to write both, and the existing tmux `withSyncOp` sites do the same. Async calls write neither, because they do not block the thread.

When `SleepWakeDetector` sees a gap, it does two separate things.

**Diagnosis, always.** It sums the synchronous blocking time recorded inside the gap. It logs the covered fraction and names the ring entries that overlap the gap. This changes nothing the server does. It only makes the next freeze attributable.

**Action, only on positive evidence.** The verdict changes from sleep to stall only when both of these hold:

1. **The host provably did not suspend during the gap.**
   - On Linux: the advance of `/proc/uptime`, which counts suspend, matches the advance of the monotonic clock, which does not.
   - On macOS: `pmset -g log` has no wake entry inside the gap, and its earliest entry is older than the gap's start, so the log provably covers the gap. It is read async with a 2-second limit, only after a gap that would otherwise become a stall. If the read times out or the log does not reach back far enough, suspend is unknown.
   - Anywhere else, or when the read fails: suspend is unknown.
2. **Recorded blocking time covers at least half the gap.**

If suspend is unknown, or the blocking time is under half, the existing CPU test decides, as today. So wake recovery runs whenever there is any doubt.

Per-call durations use the monotonic clock. The action never depends on whether that clock counts suspend: the suspend check comes from the operating system, not from comparing clocks. Whether Node's monotonic clock advances during sleep on macOS could not be measured during review, because the M5 had not slept since boot.

If the ring wrapped since the last tick, the diagnosis records how many named entries were lost. The accumulators lose nothing. If the process started inside the gap, the diagnosis records `blocking-interval: unknown`.

`GitSyncManager.gitExec` passes the same `operation` string for every call today. It now takes a caller label from its caller, for example `lease.casWrite.push` or `registry-sync.push`.

Lines, from the server process only (CLI commands print nothing new):

- A synchronous network git call logs a start line and an end line with its duration, every time, with no rate limit. A call the supervisor kills mid-way still leaves its start line.
- A synchronous local git call logs an end line only when it took longer than 2 seconds.
- Async lease and registry-sync writes log one outcome line per write.

The marker, its file mirror and the supervisor are not touched. Git calls do not set the marker, so the supervisor's restart deferral and its file format are unchanged.

Gating: the accumulators, the ring, the diagnosis and the lines ship on everywhere, because they only add log lines and a record. The action (a stall verdict instead of a sleep verdict) follows the existing `monitoring.tmuxResilience.inFlightMarker.enabled` gate, because it changes whether wake recovery runs.

### 2.2 The lease write

With the switch on (§5), a lease write (`casWrite` or `refresh`) runs these steps inside the store's lock (§2.4). **None of them touches the working tree, the index or the local branch.**

1. **Fetch (async).** Run `git fetch --refmap= --no-write-fetch-head --no-auto-maintenance <remote> +refs/heads/<upstream-branch>:refs/instar/lease-fetch/<bootId>-<seq>`.
   - The fetch writes a fresh ref. It touches no remote-tracking ref, no `FETCH_HEAD` and no maintenance.
   - `<remote>` and `<upstream-branch>` come from the branch's upstream configuration. Without one, they are `origin` and the current branch name, which is what today's `push -u` uses.
   - A detached HEAD refuses the write as a lost compare-and-swap with reason `detached-head`.
   - Success means the fresh ref resolves.
   - The remote has no branch yet when `git ls-remote --exit-code <remote> refs/heads/<upstream-branch>` exits 2. That check runs only after a failed fetch. Git runs with `LC_ALL=C`, and results never depend on parsing message text. In that case the write uses today's working-tree path once: commit, then `push -u`, which creates the branch with the project's history. Every later write takes this path.
   - The fetch runs with `GIT_HTTP_LOW_SPEED_LIMIT` and `GIT_HTTP_LOW_SPEED_TIME` set from the deadline. When the repository has no `core.sshCommand` (global and system config are already `/dev/null` under `SafeGitExecutor`), it also gets an ssh keep-alive through `GIT_SSH_COMMAND`. A configured `core.sshCommand`, such as a deploy key, is left alone, and the deadline kill covers it. Either way, an orphaned transfer ends on its own.
2. **Replace the snapshot (in memory).** The store keeps the fetched commit and its parsed `registry.json` as `remoteSnapshot`. It deletes the previous fetch ref with a synchronous local `update-ref -d`, outside any process group the deadline can kill, unless `pendingCandidate` (below) still needs it, so at most two such refs exist. If a `pendingCandidate` is outstanding, the store checks it against this snapshot at once (see `unconfirmed`).
3. **Read and check (from the snapshot).** The compare-and-swap pre-check uses the snapshot's epoch, exactly as today.
4. **Compose (in memory), with the shared composer** that registry sync also uses (§2.5). Start from the snapshot's `registry.json`, or an empty registry if there is none.
   - **A revoked machine cannot write.** If the snapshot shows this machine as revoked (`status: revoked` or `revokedAt`), the write is refused as a lost compare-and-swap with reason `revoked`.
   - **This machine's own entry** is built from `mergeEntry(snapshot entry, working-tree entry)`. That keeps revocation sticky from either side. On top of it go this machine's heartbeat fields from the working tree (`lastSeen` and the rest), so they still travel with every lease write, as today.
   - **`syncSequence`** is set to the largest of three values, plus one: the store's in-memory published high-water mark, the snapshot's value and the working tree's value. The high-water mark is the highest sequence this store has pushed, including unconfirmed pushes. So peers' replay guard (`registryReplayGuard.ts`) never sees this machine's sequence go backwards, even when the working tree lags for hours.
   - **`authoredUnderEpoch`** is set to the candidate epoch.
   - The lease is set to the candidate.
   - Peers' entries come from the snapshot unchanged.
5. **Build the commit (async, objects only).** The commit's parent is always the fetched commit.
   - Run `hash-object -w`, then `ls-tree` and `mktree` for each directory level from `.instar/machines/` to the root, then `commit-tree`.
   - When `GitSyncManager.isSigningConfigured()` is true, `commit-tree` gets an explicit `-S`, because plumbing ignores `commit.gpgsign` (verified on git 2.50.1 on 2026-11-29). Signing may wait on an ssh agent; that wait is off the thread.
   - No index is used.
   - Plumbing runs no `pre-commit` or `commit-msg` hook. That is intended: the lease commit carries no content those hooks check, and it is signed.
   - The push carries one small commit, never this machine's unpushed local commits, so its size does not grow with local history.
6. **Push with an exact expectation (async).** Run `git push --porcelain --force-with-lease=refs/heads/<upstream-branch>:<fetched-oid> <remote> <commit>:refs/heads/<upstream-branch>`. The porcelain status line decides accepted or rejected, not the error text.
   - The remote accepts only when its branch is still exactly the fetched commit. That is the compare-and-swap, stated explicitly. Because the parent is already the fetched commit, the expectation adds nothing over a fast-forward check in the normal case. It is kept so the rule is written down rather than inferred.
   - The commit's parent is that same commit, so history is never rewritten.
   - The push goes by remote name, so `pushurl`, `insteadOf` and the credential helper resolve as today.
7. **Decide the result** (below). On an accepted push, the store sets `remoteSnapshot` to the pushed commit and its registry **before releasing the lock**. The next `read()` therefore already shows the new lease.

`refresh` is the same sequence with its same-epoch rules. `syncDown` becomes steps 1 and 2 with the boot step's own deadline, and `initializeLease` awaits `primeFromDurable()`.

**The working tree catches up the way it does today, through the existing git-sync job's pull** and its existing registry conflict resolution. Nothing in this spec rebases, stashes or rewrites the working tree. Lease decisions never wait for it, because they read the snapshot.

**Pairs with no remote** keep today's path. When `localCommitIsFinal()` holds, there is no network step to move, so the working-tree commit stays as it is (today's step 4b).

**The result is decided by the remote.**

- **Accepted:** the push succeeded.
- **Rejected:** the expectation failed. The store fetches again within the deadline.
  - If the new snapshot's lease is byte-for-byte the same as the lease the write was composed against, someone changed other entries but left the lease alone (registry sync, for example). The store composes again and retries. Retries wait 250 ms, then double, and all of them stay within the deadline.
  - Any change to the lease, including a same-epoch renewal that only moved the expiry, makes the write a lost compare-and-swap. The observed state is the new snapshot, never the one from before the push.
  - Eligibility is re-decided by the coordinator, never by the store.
- **Unknown:** the push was killed at the deadline, or exited with an unclear error. The result is `unconfirmed`.
- **Not attempted:** the write never ran, because its deadline passed while it waited for the lock, or the store is `wedged` (§2.4). The result is `not-attempted`. The coordinator treats it like `unconfirmed`, but the log and metrics keep the two apart.

**`unconfirmed` is its own result.** The store's result type gains `unconfirmed: true`.

- The coordinator ends its acquire loop and returns false. It does not retry at once, does not yield, and does not install the lease.
- A renewal that comes back unconfirmed is a failed renewal, which already fails closed.
- `recordCasWrite`'s unconfirmed-acquisition alert counts the flag.
- The store keeps the commit id as `pendingCandidate`, and checks it against every new snapshot: each write's fetch, registry sync's fetch, and a confirmation timer while nothing else fetches. That timer starts at the renewal retry interval and doubles after each failed fetch, up to the candidate's remaining lifetime.
  - The write counts as accepted only when the commit is an ancestor of the snapshot head and that head's lease still names this machine at the candidate epoch, unexpired. The store then tells the coordinator, which renews through its normal path.
  - If the head names another holder, a higher epoch or an expired lease, the candidate is dropped and the store reports which.
  - The candidate is also dropped once its own expiry has passed.

### 2.3 What reads see

- `read()` returns the newer of two leases. The first is the one in `remoteSnapshot`. The second is the one at the branch's remote-tracking ref (`@{upstream}`), read with `git show`, local and cached per ref value.
  - "Newer" means a higher epoch, or the same epoch and holder with a later expiry.
  - The remote-tracking ref only ever holds commits the remote confirmed: the git-sync job's pulls and the fence's pull update it. The local HEAD is never used. HEAD can carry an unpushed lease commit from the old path, for example one whose push was rejected just before the switch was turned on.
  - A lease written into the working-tree file by `instar machine claim` (`claimLeaseForSelf`) is not read by the server with the switch on. It reaches the remote only if the git-sync job commits and pushes it, as today, and then counts like any other remote lease.
  - Machines that never write still see fresh leases. A standby, the skill-learning fence after its own pull, and the boot hold all get any newer lease the git-sync job or a pull brings.
  - The dirty, uncommitted file is never read for the lease.
- This machine's own fresh writes are already folded in by the coordinator's `selfIssued` view (`LeaseCoordinator.ts` around 760). The store's `pendingCandidate` covers an unconfirmed write.
- Machine heartbeats for the presumed-dead-holder check take the later `lastSeen` per machine from the working tree and the snapshot.
- If no fetch has succeeded since boot, the first failover decision is deferred until a fetch succeeds or a tunnel heartbeat from the holder arrives. This fails closed on the 2026-05-28 class, where a freshly joined machine took a live holder's lease from a stale `lastSeen`.
  - It does not apply when `hasNoSharedMedium()` is true, because such pairs never fetch.
  - While deferred, one report fires after three renewal intervals and again every hour.
- `syncDurably()` runs a fetch and compares against the new snapshot, so its read-back checks the durable store, which is the remote.

**Same-epoch ties in `mergeRegistry`.** The existing `mergeLease` breaks a same-epoch tie by signature bytes. It is also what the git-sync job's registry conflict resolution uses (`GitSync.resolveRegistryConflict`), so it can keep an older renewal of the same lease. This PR changes the tie rule:

- a same-epoch, same-holder tie keeps the later `expiresAt`;
- a same-epoch tie between different holders keeps today's signature rule, which only needs to be deterministic.

This is a one-line change with its own unit test, because it closes the path by which a merge on any machine could shorten a live lease.

### 2.4 One deadline, one write at a time

**The deadline is derived from the lease cadence.** It uses:

- `renewIntervalMs()`, today `TTL × RENEW_SAFETY_FACTOR`, clamped to 5 to 60 s;
- the renewal retry delay, `interval × RENEW_RETRY_FRACTION`, at least 1 s;
- a kill grace `G` and a scheduling margin `M`.

A renewal that fails at its deadline must leave room before the lease expires for its retry, the retry's deadline, and both kill graces:

`D = min( (TTL − interval − retryDelay) / 2 − G − M , awaitTimeoutMs − G − M )`, with `G = 1 s` and `M = 1 s`.

**Two bounds, stated separately.** Work stops at `D`: the process group is killed then. A result is returned by `D + G` at the latest: by `D` when the push finished, and by `D + G` when the store had to wait for a killed group to exit, or found it wedged.

At today's defaults (TTL 60 s, interval 30 s, retry 7.5 s, tick timeout 20 s), `D` is 9.25 s, and every result is in by 10.25 s. Check: 30 + 2 × (9.25 + 1) + 7.5 + 1 = 59 s, inside the TTL. When `D` comes out under 3 s, which happens with a TTL under about 27 s, the boot check reports that a fast remote is needed for this lease. That is a report only.

- The deadline starts when the write is requested, so time spent waiting for the store's lock counts.
- The network and object steps share the deadline. There is no separate per-command limit.
- A coordinator call that makes several writes (the `acquireIfEligible` retry loop) shares one budget of `awaitTimeoutMs − G − M` across them.

**Kill means stopped.** Network and object commands are spawned in their own process group, so `git-remote-https`, `ssh` and signer children belong to it.

- At the deadline, the store sends `SIGKILL` to the group. None of these steps holds working-tree state, and a push the remote applied stays applied.
- The store then polls `kill(-pgid, 0)` until it returns `ESRCH`, for up to `G`.
- If the group has not exited by then, which means a child is stuck in uninterruptible I/O:
  - the write returns `unconfirmed`, and the store enters a `wedged` state;
  - while wedged, each new write request first re-checks the group, and clears the state if the group has gone;
  - otherwise the request returns `not-attempted` at once;
  - background polling backs off from 1 s to 60 s;
  - one `DegradationReporter` event fires at 10 s, and the state shows on the degradation list;
  - after 10 minutes, background polling stops and one more event says a restart would clear it, but the per-request re-check continues;
  - the lease lapses through the existing self-fence, which is the correct outcome for a machine that cannot confirm writes.

**Leftovers after a restart.** Nothing is killed at boot by process id, because a reused id could belong to an unrelated git job. A leftover transfer cannot block a new write:

- it holds no working-tree or index state;
- each fetch writes a fresh ref;
- the low-speed limits end a stalled transfer.

At boot, the store deletes `refs/instar/lease-fetch/*` refs from earlier boots. Only this store writes that namespace. Objects left by writes and fetches are collected by the git-sync job's existing maintenance, as for any other commit.

**Locks are never removed.**

**One write at a time, inside the store.** `GitLeaseStore` holds an in-process lock around steps 1 to 7, and all seven coordinator entry points and `refresh` go through it.

- A request that arrives while a write is in flight waits.
- A renewal or tick-driven claim whose deadline passes while it waits returns `not-attempted`.
- Request-driven entry points (consent, handback consent, owner decommission, contested win) are not dropped. If their deadline passes while they wait, the coordinator keeps the pending request and retries it with backoff, from one tick doubling to 60 s. It stops only when the request is superseded, withdrawn or past its own expiry, and it reports after three failed attempts.

The guard lives in the store, not the coordinator, because the coordinator's tick guards (`leaseTicking`, `leaseRenewing`) are released by `withTickTimeout` and the tick watchdog while the underlying promise is still running.

**Coordinator state across the await.** Before applying a write's result, the coordinator re-checks the state it read before the await: `relinquishGeneration`, `suspended`, the selected holder, and whether the candidate lease has already expired. If any of them changed, it logs the result and drops it.

This matters because the out-of-scope callers (§6) still run synchronous network git on the same thread. One of them can delay the kill timer and the delivery of a result past `D + G`. The expiry re-check means a late result can never install a lease that is already dead. The deadline bound holds whenever the thread is not blocked by one of those callers, and the follow-up spec removes them.

**Interface.** `LeaseStore.casWrite` and `refresh` return a value or a promise, and the coordinator awaits both. `LocalLeaseStore` stays synchronous. `renewToTtlNow` also stays synchronous: its refresh call becomes fire-and-forget with a `.catch` that logs. That is what its result already was, because it ignored the return value.

### 2.5 Registry sync: the same composer, and lease writes go first

With the switch on, `RegistrySyncDebouncer` stops committing and pushing the working tree. It publishes through the store, which takes the same lock as a lease write:

1. Fetch into a fresh ref.
2. Compose with the shared composer (§2.2 step 4).
   - **Peers' entries** come from `mergeRegistry` of the working-tree file and the snapshot. That is the union of machines, each entry merged by its existing rules, with revocation sticky.
   - **This machine's own entry** is set explicitly, not left to `mergeEntry`'s later-`lastSeen` rule. It uses the same revocation refusal, the same heartbeat fields, the same `syncSequence` high-water rule, and `authoredUnderEpoch` set to the snapshot's epoch.
   - **The lease** is always taken from the snapshot, never from the working tree. `mergeRegistry` breaks a same-epoch lease tie by signature bytes, not by expiry, so merging the lease could publish an older renewal.
3. Build the commit with plumbing, parented on the fetched commit, and push with the same exact `--force-with-lease` expectation as §2.2.

A registry push can never shorten or regress the lease, because the lease it carries is byte-for-byte the remote's. It no longer depends on the local branch being current, so a lagging working tree cannot make it fail.

**A lease write preempts it.** When a lease write asks for the lock while a registry push holds it:

1. The store kills the registry push's process group.
2. It waits up to `G` for that group to exit.
3. It hands the lock to the lease write.

If the registry push's group does not exit, the lease write proceeds anyway, because a stuck push holds no local state the lease write needs. The registry slot then enters its own `wedged` state, with the same re-check, backoff and reports as §2.4.

A registry push is safe to kill. If the remote applied it, it stays applied. If not, the debouncer re-arms and composes again from the working tree after the lease write. A preemption is not a failure: it does not count toward the three failures that flip sync health. After three consecutive preemptions, one report says so.

A registry push's outer bound is 30 seconds, today's per-command limit, so a healthy slow push is never cut off sooner than today unless a lease write needs the lock. A rejected push fetches, composes and pushes once more within the same bound. When a flush finishes with reasons still pending, the debouncer re-arms its timer, so a change that arrived mid-push is not stranded.

With the switch off, registry sync commits and pushes the working tree as today.

### 2.6 The four untimed spawn calls

The four `new-session` calls in `SessionManager` get a client timeout of 10 seconds. When it fires, the spawn does not assume failure. It runs `has-session` and reads the session's creation time (`session_created`, with 1-second resolution):

- **Session present, created at or after the spawn's start time rounded down to the second.** tmux created it slowly, and the spawn continues as a success.
- **Session present but older.** It existed before this spawn. The spawn fails with the existing error, exactly as `new-session` would have failed on the duplicate name today.
- **Session absent.** The spawn checks once more after 1 second. If it is still absent, the spawn fails with the existing "Failed to create tmux session" error.

There is no late `kill-session`. Session names are stable per topic or job (`tmuxNameFor`), so a late kill could hit a legitimate respawn. If tmux creates the session after the failure, the existing duplicate-session handling deals with it on the next spawn for that name, as it does today for any orphan.

This is a separate commit in the same PR, because the Chief of Staff asked for the spawn path.

### 2.7 What stays as it is

- Local synchronous git reads stay synchronous, now with labels and recorded by §2.1.
- With the switch off (§5), the working-tree sequence runs as today.
- The marker, its mirror and the supervisor are unchanged.

## 3. Security and lease safety

- **Grammar change, reviewed.**
  - The async path uses `SafeGitExecutor`'s guards, credential environment and audit log, built on its existing async `spawn`. `readStream` gains the `detached` option that `spawn` already has, so read-shaped async calls can use their own process group.
  - Every verb used is already classified except `mktree`, which is added as a `write` verb beside `commit-tree`.
  - `GIT_HTTP_LOW_SPEED_LIMIT` and `GIT_HTTP_LOW_SPEED_TIME` are not on the environment denylist. `GIT_INDEX_FILE` and the configuration variables stay denied.
- **Signed as before.** `commit-tree -S` when signing is configured. `verifyPulledCommits` is a stub that returns no failures, so the test proves the signature with `git verify-commit` against `state/machine/allowed-signers`.
- **Lease signatures are checked as today.** The coordinator verifies a lease's signature when it reads one, whichever source the lease came from. The snapshot is only the transport.
- **Revocation is sticky.** A revoked machine's writes are refused, and its own entry is always merged with revocation sticky, so a lagging working tree cannot resurrect it.
- **Heartbeats from the snapshot skip the replay guard.** Taking the later `lastSeen` from the snapshot bypasses the guard that filters pulled entries today. A maximum can never make a heartbeat older, so the only effect is fresher liveness. This is the one check this spec changes.
- **Fetched data is checked as today.** Peers' commits reach this machine through a fetch and a rebase, as with today's pull. This spec adds no check and removes none.
- **Two holders still cannot both write.** The pre-check reads the remote snapshot, and the push carries an exact expectation of the remote branch. The store's lock stops one machine from racing itself.
- **No false success.** A write is never accepted without the push succeeding, or, for an unknown result, without its commit being in the remote's history and the remote head still naming this holder at that epoch.
- **No lease regression through registry sync.** Registry sync's composed file carries the snapshot's lease byte for byte, under the same exact push expectation, so it can never publish an older lease than the remote's.
- **No lock deletion, no killing by stale process id.**
- **Registry sync still cannot run on a standby.** Its `isAuthoritative` check is unchanged.

## 4. Tests

Tests that change because they pin today's synchronous shapes: `registry-sync-wiring.test.ts` (a synchronous `commitAndPush` mock), `lease-medium-wiring.test.ts`, `e2e/lease-takeover-wiring.test.ts`, and the `GitLeaseStore` and `LeaseCoordinator` unit files. The PR lists every lease test file it touches.

- **Unit, `BlockingIntervalLog` and `SleepWakeDetector`.**
  - A 44 s gap with 42 s of accumulated `git-network` time is a stall, naming both ring entries.
  - A run of 900 ms calls totalling more than half a gap is a stall, with no named entry.
  - A gap with operating-system wake evidence inside it (fake `/proc/uptime` or power log) keeps the sleep verdict; a power log that does not reach back to the gap's start gives unknown, which keeps today's verdict.
  - A gap with no blocking time goes to the CPU test.
  - A wrapped ring and an empty ring are both reported.
- **Unit, `GitLeaseStore` (fake git).**
  - The pre-check reads from the snapshot.
  - The push carries `--force-with-lease` with the fetched oid and `--porcelain`, and its result is read from the status line.
  - A rejected push re-fetches, retries with backoff when the lease still passes, and is lost with the fresh snapshot when not.
  - A killed push is `unconfirmed`; a write whose deadline passed in the queue is `not-attempted`.
  - `pendingCandidate` is resolved by the next snapshot from any fetch: accepted only when the commit is an ancestor and the head still names this holder at the epoch, unexpired; dropped on a later handoff and at expiry.
  - The parent is always the fetched commit; the push never carries local commits.
  - On an accepted push, `read()` immediately afterwards returns the new lease.
  - The composed own entry carries the working tree's `lastSeen`. `syncSequence` is above the published high-water mark. After N lease writes, a registry-sync publish passes `evaluateRegistryEntry` against a peer that has seen those N writes.
  - A snapshot showing this machine revoked refuses the write with reason `revoked`, and a lagging working tree never un-revokes it.
  - A rejected push whose fresh snapshot carries a same-epoch renewal with a later expiry is lost, not retried.
  - A remote with no branch gets today's working-tree path once, and the next ordinary sync on an existing clone works.
  - Upgrade case: a push rejected on the old path, a restart with the switch on, and the next read and the writer fence see the remote's lease, not HEAD's.
  - A result delivered after the candidate's expiry, because of a simulated main-thread stall, is dropped.
  - No git command in the write touches the working tree, the index or the local branch (asserted on the fake's call log).
  - At most two fetch refs exist at any time.
- **Unit, process group.**
  - A helper that outlives its parent puts the store in `wedged` until `ESRCH`, with backoff.
  - Writes in that window return `not-attempted`, and no git command starts.
- **Unit, reads.**
  - The snapshot's lease is returned when the remote-tracking ref's lease is older or equal.
  - The remote-tracking ref's lease is returned when strictly newer: a standby after a git-sync pull, and the fence after its own pull, which then returns `not-holder` or `aborted` on a peer's higher epoch.
  - The dirty working-tree file is never read for the lease.
- **Unit, `mergeRegistry`.** A same-epoch, same-holder tie keeps the later expiry. A same-epoch tie between different holders is unchanged.
  - A tunnel-medium renewal is still seen through the coordinator's `selfIssued` view, not regressed by the snapshot.
  - Heartbeats take the later `lastSeen`.
  - The first failover decision defers when no fetch has succeeded, reports after three intervals, and does not defer on a pair with no shared medium.
  - `syncDurably` fetches and compares against the new snapshot.
- **Unit, deadline.**
  - Today's defaults give 9.25 s.
  - The arithmetic check stays inside TTL.
  - D under 3 s is reported.
  - A multi-write acquire call shares one budget.
- **Unit, coordinator.**
  - `unconfirmed` ends the acquire loop without yielding.
  - A relinquish during a write drops its result.
  - A handback consent whose deadline passed is retried with backoff, then dropped at its own expiry.
- **Unit, registry sync.**
  - A lease write preempts an in-flight registry push, the debouncer re-arms, and the preemption does not count toward sync health.
  - A preempted push whose group will not exit puts the registry slot, not the lease store, into `wedged`.
  - The composed registry carries the snapshot's lease even when the working tree holds a same-epoch renewal with a different signature, and keeps this machine's heartbeat fields and peers' merged entries.
  - A rejected push fetches, composes and retries once.
  - A change arriving mid-push re-arms the timer.
- **Integration, real git, a bare repository served by a local git HTTP server.**
  - A plumbing-built lease commit verifies with `git verify-commit`.
  - Two stores race, and exactly one wins.
  - A registry push stalled by the proxy while a renewal is due is preempted, and the renewal returns by D + G.
  - A working tree many commits behind the remote: lease writes and registry pushes both land, the lease is never regressed, and the git-sync job's next pull catches the working tree up.
  - A registry change made locally while a lease write is in flight reaches the remote on the registry push that follows.
  - A remote that accepts and then stalls fails at the deadline while a 100 ms event-loop timer keeps firing on schedule.
  - A throttled but working link succeeds when fetch plus push fit.
  - A slow signer (a wrapper that sleeps) delays the write but not the event loop.
  - A pair with no remote still acquires through 4b.
- **Source scan (ratchet).** With the switch on, `GitLeaseStore.ts` calls no working-tree `pullRebase` or `commitAndPush`.
- **Spawn.** A `new-session` timeout with the session present and created after the spawn began continues. Present but older, it fails. Absent twice, it fails, and nothing is killed.
- **Live proof before merge.** Two throwaway agents share a bare remote behind the stalling proxy for 90 seconds while one holds the lease. The holder's `/health` keeps answering, its event-loop window shows no gap longer than 2 seconds, and every write in the window returns accepted, lost, `unconfirmed` or `not-attempted` by D + G. A second run uses the throttled link.

## 5. Rollout and observation

- §2.1 (accumulators, ring, labels and lines) and §2.6 (spawn timeouts) ship on for everyone. The detector's use of the record stays behind its existing gate.
- §2.2 to §2.5 are behind the dev-gated switch `multiMachine.asyncLeaseGit`: omitted means live on a development agent and dark on the fleet. It is read at boot, because swapping the lease write path under a running write is not worth the risk.
- **Rollback, honestly.** The switch selects the git path. The interface change ships either way: store methods return values or promises, and the coordinator awaits them. With the switch off, the git commands are today's, but the surrounding code is not byte-identical to today. A full rollback is a release revert.
- **Not declared load-bearing yet.** The fleet keeps today's blocking path while dark. That exposure is real but not yet shown to cause lapses: the 09:05 freeze is explicitly not attributed to git. The interval record ships live on the fleet, so a fleet freeze or lapse caused by git becomes named and countable. When the record attributes a fleet lapse or supervisor restart to git, the switch is declared load-bearing in the guard manifest, and the operator's acceptance is asked for through the standard one-tap approval, or the switch graduates. Until then, the ladder entry in `feature-ladders.json` carries the dated owner: owner `echo`, review due 2026-12-15.
- Observation:
  - lines and stall verdicts by label, with covered fraction;
  - lease writes by outcome (accepted, lost, `unconfirmed`) and duration;
  - working-tree lag behind the snapshot (commits), as reported by the git-sync job;
  - registry pushes preempted;
  - lease-lapse episodes (PR 4106) whose window holds `git-network` time;
  - supervisor health-check restarts.

## Decision points touched

| decision point | classification | detail |
|---|---|---|
| Lease-write deadline | invariant; basis: external-constraint; evidence: a failed renewal, its retry and both kill graces must finish before TTL expiry, and a write must finish inside the tick timeout, or the tick guard drops mid-write (MultiMachineCoordinator.ts withTickTimeout, renewIntervalMs, RENEW_RETRY_FRACTION) | derived per boot; 9.25 s at defaults; arithmetic in §2.4 |
| Kill grace and margin | judgment-candidate; floor: SIGKILL at the deadline, with exit unverified; arbiter: 1 s to observe ESRCH and 1 s scheduling margin, and past that the store is wedged and reports instead of assuming | each counted in the formula |
| Short-lease report | judgment-candidate; floor: no report; arbiter: D under 3 s, where nearly every write would be unconfirmed | report only; D is still used |
| Push result | invariant; basis: enumerable-domain; evidence: the push succeeded, was refused, its fate is unknown, or it never ran: accepted, lost, unconfirmed, not-attempted | an unconfirmed result is resolved later only by ancestry plus the current head's lease |
| Lease authority | invariant; basis: irreversible-consequence; evidence: acting on a stale or unconfirmed lease can let two machines both act as holder | the newer of the remote snapshot (advanced on every accepted push before the lock is released) and the remote-tracking ref's lease (only remote-confirmed commits); never HEAD or the dirty file; own fresh writes through selfIssued and pendingCandidate |
| Same-epoch lease tie in mergeRegistry | invariant; basis: irreversible-consequence; evidence: the signature-bytes tie can keep an older renewal, shortening a live lease so a peer takes over a live holder | same holder keeps the later expiry; different holders keep the deterministic signature rule |
| First failover without a fetch | invariant; basis: irreversible-consequence; evidence: the 2026-05-28 takeover of a live holder from a stale heartbeat | deferred until a fetch or a holder heartbeat |
| Lease-write overlap | invariant; basis: irreversible-consequence; evidence: two concurrent writes from one machine could advance the epoch twice | one write at a time inside the store; request-driven waiters are retried with backoff |
| Registry push versus lease write | invariant; basis: external-constraint; evidence: a registry push holding the lock for longer than a renewal's deadline would use up the renewal and its retry (28 s against 30 s at defaults) | a lease write preempts a registry push; the registry push re-arms |
| Registry push outer bound | judgment-candidate; floor: preemption by any lease write; arbiter: 30 s, today's per-command limit, so no healthy push is cut off sooner than today | includes one fetch, compose and retry |
| Fetch-ref retention | invariant; basis: enumerable-domain; evidence: only the current snapshot and an unconfirmed candidate can need a ref | at most two refs; earlier boots' refs deleted at boot |
| Lock removal and boot kills | invariant; basis: irreversible-consequence; evidence: deleting another process's lock or killing a reused process id can corrupt or end unrelated git work | neither; fresh fetch refs and low-speed limits instead |
| Registry composition of the lease field | invariant; basis: irreversible-consequence; evidence: mergeRegistry breaks same-epoch ties by signature bytes (mergeRegistry.ts mergeLease), so merging the lease could publish an older renewal | the lease always comes from the snapshot |
| Working-tree writes by the lease and registry paths | invariant; basis: irreversible-consequence; evidence: a rebase or autostash on the shared tree can leave conflict markers with exit 0 (GitSync.ts 798-820) or lose the server's concurrent writes, and a synchronous rebase can block the thread | none; the git-sync job's pull catches the tree up, as today |
| Push expectation | invariant; basis: enumerable-domain; evidence: the remote branch either equals the fetched oid or does not | --force-with-lease with the exact oid; a missing branch takes today's path once |
| Retry after rejection | invariant; basis: irreversible-consequence; evidence: retrying after a same-epoch renewal would take a lease the holder just renewed | retry only when the fresh lease is byte-identical; otherwise lost, and the coordinator decides |
| Revoked self | invariant; basis: irreversible-consequence; evidence: publishing an active entry over a revocation silently reverts a decommission (IdentityStore revocation; mergeEntry keeps it sticky) | refuse with reason revoked; own entry always merged with revocation sticky |
| Own syncSequence | invariant; basis: external-constraint; evidence: peers drop an entry whose sequence does not rise (registryReplayGuard.ts) | max of published high-water mark, snapshot and working tree, plus one |
| Wedged-group handling | judgment-candidate; floor: stay wedged, re-checking on every write request; arbiter: background polling with backoff from 1 s to 60 s, an event at 10 s, background polling stops with one more event at 10 minutes | the lease lapses through the existing self-fence |
| Deadline versus result bound | invariant; basis: external-constraint; evidence: work must stop at D for the lease arithmetic, and exit verification needs up to G more | work stops at D; results by D + G |
| Stall verdict | judgment-candidate; floor: today's CPU test and wake recovery; arbiter: a stall only with positive no-suspend evidence from the operating system and blocking time covering at least half the gap; diagnosis always logged | unknown suspend keeps today's behaviour |
| Registry preemption reporting | judgment-candidate; floor: no report; arbiter: one report after three consecutive preemptions; a preemption never counts toward sync health | the debouncer re-arms and composes again after the lease write |
| Advisory numbers | judgment-candidate; floor: no signal; arbiter: report after three failed request-driven retries; deferral report after three renewal intervals then hourly; macOS power-log read limited to 2 s; rejected-push retry backoff from 250 ms; spawn recheck after 1 s | signal, fallback or pacing only |
| Blocking diagnosis | judgment-candidate; floor: no diagnosis; arbiter: accumulators with no threshold, ring naming entries over 1 s, covered fraction logged | changes nothing the server does |
| Line thresholds | judgment-candidate; floor: no line; arbiter: every synchronous network call (start and end), local calls over 2 s | no rate limit on network lines |
| Spawn client timeout | judgment-candidate; floor: today's unbounded wait; arbiter: 10 s, then the session's actual presence and creation time decide; no late kill | four new-session calls |

## Multi-machine posture

- **The lease and the registry: unified,** through git and the tunnel, unchanged. The plumbing write lands on the same branch and file, and peers read it by their normal pull.
- **Lease-write outcome lines and the interval record: proxied.** They land in each machine's server log and in `logs/lease-lapse.jsonl` episodes, which Post-Mortem already reads across the pool through the signed pool read.
- **Fetch refs and the in-memory remote snapshot: process-internal, not surfaces.** One is a per-clone fetch cache and the other a cache of remote state. No feature reads them across machines.
- **Mixed pool.** Machines with the switch on and off share the remote safely, because both rely on the remote refusing an update that does not match what the writer last saw (the exact expectation on the async side, the fast-forward rule on the synchronous side). Timing differs: an async machine gives up at the derived deadline, while a synchronous peer may wait up to 30 s per command. That is today's behaviour on the synchronous side.

## Frontloaded Decisions

1. Network and object-only git steps run async. Working-tree, index and branch steps stay synchronous and local. Decided.
2. The lease commit is built with plumbing and no index, signed with an explicit `-S`, always parented on the fetched commit, and composed by one shared composer: a revoked machine is refused; its own entry is merged with revocation sticky and carries its heartbeat; `syncSequence` stays above the published high-water mark. It is pushed by remote name with `--porcelain` and an exact `--force-with-lease` expectation, and retried after a rejection only when the lease is unchanged. A missing remote branch takes today's path once. Only `mktree` is added to the git grammar, and `readStream` gains `detached`. Decided.
3. Reads return the newer of the remote snapshot and the remote-tracking ref's lease, never HEAD or the dirty file. The snapshot advances on every accepted push before the lock is released. `mergeLease` keeps the later expiry on a same-holder tie. Heartbeats take the later `lastSeen`. The first failover without a fetch is deferred and reported, except on pairs with no shared medium. Decided.
4. Every fetch writes a fresh ref and touches no remote-tracking ref or maintenance. Locks are never removed, and nothing is killed at boot by process id. Decided.
5. Neither the lease write nor registry sync touches the working tree, the index or the local branch. The working tree catches up through the existing git-sync job's pull, as today. Decided.
6. The deadline is derived from the lease cadence with kill graces included. One budget covers each multi-write coordinator call. Decided.
7. The result is accepted, lost, `unconfirmed` or `not-attempted`. An `unconfirmed` result is resolved only by ancestry plus the current head's lease, checked on every new snapshot and by a bounded confirmation timer. Work stops at D; results come by D + G. Decided.
8. The single-flight lock lives in the store. Lease writes preempt registry pushes; a preemption is not a sync-health failure, and a stuck preempted push wedges only the registry slot. Request-driven waiters are retried with backoff until their own expiry. Decided.
9. Registry sync composes on the snapshot through the same store (`mergeRegistry` of the working tree and the snapshot, lease from the snapshot), with a 30-second outer bound and one fetch-compose-retry. KeyedLease is out of scope because its git medium is not live. Decided.
10. The writer fence, boot sync, auto-commit and the git routes become a follow-up spec. This PR registers that follow-up as a commitment: due 2026-12-08, owned by Echo, and listed on the PR's completion checklist. Decided.
11. The interval record, the diagnosis and the lines ship live. The stall action needs positive no-suspend evidence from the operating system and follows the existing marker gate. The marker, its mirror and the supervisor are untouched. Decided.
12. The four spawn calls get a 10 s client timeout. Session presence and creation time decide success. There is no late kill. Same PR. Decided (CoS ea5bedff).
13. The switch is not declared load-bearing until the interval record attributes a fleet lapse or restart to git. The ladder entry carries owner `echo` and review date 2026-12-15. Decided.
14. The lease store interface takes values or promises. `LocalLeaseStore` and `renewToTtlNow` stay synchronous. Decided.

## Open questions

*(none)*

## Maturation plan

- **dark-window:** the fleet stays dark until graduation; development agents run it live from release.
- **test-agent-live:** the two live drills in §4 (stalled remote, throttled link) run before merge.
- **dev-agent-live:** Echo's Studio and M5 run it from release.
- **graduation criterion:** positive evidence, not quiet days. On development agents, all of the following:
  - at least 50 recorded lease writes, each returning its result by D + G;
  - at least 5 of them meeting a slow or failing network: a kill, an `unconfirmed` result later resolved, a preempted registry push, or a fetch over 2 s;
  - the stalled-remote drill repeated on the Studio itself, passing;
  - no accepted write that a later fetch contradicts;
  - no supervisor health-check restart whose gap is covered by `git-network` time.
- **graduation review:** 2026-12-15, by Echo, recorded on the ladder entry and reported to the Chief of Staff. The review either graduates the switch or extends it with the missing evidence named.
- **release-day positive control:** on the Studio and the M5, a ladder read returns the entry and the switch resolves live; the first lease write's outcome line appears in each log.
- **fleet:** default-on if the graduation review on 2026-12-15 graduates it (owner echo); the working-tree lease path is removed one release after that.
- **ladder:** multiMachine.asyncLeaseGit

## 6. Applicability, alternatives and sunset

- **Async the existing working-tree steps (the first draft).** Rejected in round 1, for five reasons:
  - a per-command lock lets registry sync slip in between steps;
  - a killed `pull --rebase --autostash` leaves rebase state and a stash;
  - in-process registry writes can land mid-rebase;
  - git fails at once on `index.lock` instead of waiting;
  - a local reread after an abandoned write sees this machine's own candidate.
- **A private index file.** Rejected in round 2: `SafeGitExecutor` denies `GIT_INDEX_FILE` from callers, and `mktree` avoids needing an index.
- **Rebase with autostash after every push.** Rejected in round 3: an autostash pop on a dirty `registry.json` conflicts after git has already exited 0, leaving markers.
- **Moving the branch inside the lease write (round 4's step 10).** Rejected in round 4: a file rewrite, an index reset and a branch compare-and-swap cannot be made atomic together.
- **A synchronous local "settle" rebase after each write (rounds 3 to 5).** Rejected in round 5: even outside the write's deadline it blocks the thread for as long as the rebase takes, its registry merge can pick an older same-epoch renewal, and a lagging working tree made registry sync's pushes fail or regress the lease. The working tree is now left to the git-sync job, and registry sync composes on the snapshot.
- **Parenting the lease commit on local HEAD.** Rejected in round 5: the push would carry every unpushed local commit and could miss the deadline on a slow link every time.
- **Killing recorded process groups at boot.** Rejected in round 3: process ids are reused, and fresh refs plus low-speed limits make it unnecessary.
- **A worker thread running today's synchronous sequence.** Rejected: the server keeps running while the working tree is mid-rebase.
- **A dedicated lease file or ref.** This is the cleanest medium. It is not adopted now because it changes what every peer reads, which needs a mixed-version migration across the pool. If the plumbing write shows residual conflicts with registry sync, this is the next step.
- **A private bare clone for lease writes.** It would not change what peers read; it could write the same branch and file. It is not adopted because the plumbing write in the existing repository gives the same isolation (no working tree, no shared index) without a second clone, a second credential path and a second object store to keep in step.
- **Shorter synchronous timeouts only.** Rejected: the steps still stack past a lease cycle.
- **Follow-ups, using the same rules.** These go into one follow-up spec, registered as a commitment by this PR, due 2026-12-08 and owned by Echo:
  - the writer fence, which needs only the remote epoch and can use the store's fetch;
  - boot sync, a 250-line method shared with the CLI;
  - auto-commit and the git routes, which run at low frequency.
- **Sunset:** the working-tree lease path stays behind the switch until graduation. It is removed one release after graduation, together with the switch.

## 7. Readers and handoffs

- The lease-lapse attribution records (PR 4106) gain named `git-network` time when it overlapped the lapse. Post-Mortem reads them for the weekly lease report.
- The Chief of Staff receives the graduation review. If the interval record attributes a fleet lapse to git, the Chief of Staff receives the load-bearing declaration and the operator's one-tap approval request.
- Throughput owns the test line. The live drills use throwaway agents and no shared test-line slot.
