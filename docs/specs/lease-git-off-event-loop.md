---
title: "Lease and sync git work off the server's main thread: Spec"
slug: "lease-git-off-event-loop"
author: "echo"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: "lease-git-off-event-loop.eli16.md"
status: "draft"
approved: false
tier: 2
parent-spec: "docs/specs/lease-lapse-deferred-role-restart.md; related: docs/specs/relay-asof-holder-skew.md (unrelated mechanism, same night)"
lessons-engaged:
  - "P19 No Unbounded Loops: every git step gets a per-command timeout and the whole lease write a total budget below one lease cycle; a step past the budget is a failed write, never a longer wait."
  - "P20 Verify the State, Not Its Symbol: the Studio's '44s sleep' log line is a label; this spec makes git waits visible to the sleep/stall classifier instead of trusting the label."
  - "lease-lapse write-up 2026-11-29 (docs 2b57cade): two lapse triggers, a server freeze or a failed confirmation path; synchronous git is a candidate freeze source."
  - "Studio restart 2026-11-29 09:05:43Z: a 44 s freeze classified as sleep while the process burned little CPU, which is the signature of an unmarked synchronous subprocess wait."
---

# Lease and sync git work off the server's main thread

## 1. Problem

The lease, the registry sync and the startup sync run git synchronously on the server's only JavaScript thread. `GitSync.gitExec` calls `SafeGitExecutor.run`, which calls `execFileSync('git', …)` with a 30-second timeout per command. While a command waits on the network, nothing else on the server runs: no lease renewal, no health check answer, no Telegram, no scheduler.

One lease write can run several commands in a row. `GitLeaseStore.casWrite` runs a pull-rebase, an add, a commit, a push, a second push with an explicit upstream if the first fails, and another pull-rebase. On a slow or dead network that is up to about two minutes of frozen server, against a lease that lasts 60 seconds and a supervisor that restarts the server after about 60 seconds of failed health checks.

The synchronous call sites in long-running server code:

| Call site | When it runs | Commands |
|---|---|---|
| `GitLeaseStore.casWrite` (src/core/GitLeaseStore.ts) | every lease claim | pull-rebase, add, diff, commit, push (+ push -u), pull-rebase |
| `GitLeaseStore.refresh` | renewal, only when no tunnel medium is configured | pull-rebase, add, diff, commit, push |
| `RegistrySyncDebouncer` commitAndPush (src/core/RegistrySyncDebouncer.ts, wired in server.ts) | after every role change and lease epoch change, debounced | add, diff, commit, push (+ push -u) |
| `KeyedLease` (src/core/KeyedLease.ts) | keyed lease operations | up to four pull-rebases per operation |
| skill-learning fence `pullRebase` (server.ts) | skill learning sentinel | pull-rebase |
| boot `gitSync.sync()` (server.ts) | startup on the awake machine | pull, push and status commands |

The registry sync is the most worrying one. It fires after a lease epoch change, which is exactly when the network may be bad. If its push freezes the server past a lease cycle, the next renewal is missed, which changes the epoch again: a loop that can feed itself.

A second gap hides the problem. `SleepWakeDetector` tells a sleep from a stall in two ways: by the CPU the process burned through the gap, and by an in-flight marker (`withSyncOp`) that tmux calls set while they wait. Git calls through `SafeGitExecutor` do not set the marker, and a process waiting on a subprocess burns almost no CPU. So a git freeze is logged as "Wake detected after ~Ns sleep". On 2026-11-29 the Studio froze from 09:04:32 to 09:05:14Z, logged exactly that line, failed six health checks and was restarted at 09:05:43Z. Lease calls on several network paths failed the moment it woke. That fits a git wait, but nothing proves it, because nothing records which synchronous call was running. It fits CPU starvation equally well: at 01:04 the Studio was running a full verify with 12 test workers plus browser work (Pipeline Strategy, 0234e595), and a starved process also burns little CPU. Section 2.1 separates the two next time, because a marked git wait is labelled a stall and named. The Studio kept the lease through this freeze, but a Laptop gate script read the frozen server as idle, removed the Laptop from the peer list, and a test run was abandoned. So a freeze does damage even when the lease survives.

Three seconds before that freeze, a session spawn on the Studio had finished. The Chief of Staff asked that the spawn path be checked for the same class of problem (CoS ea5bedff). Its tmux calls are marked, carry five-second timeouts except two spawn calls with none (src/core/SessionManager.ts, the interactive and headless `new-session` calls), and none of them was in flight when the detector fired, or it would have logged a stall. So the spawn is not the direct cause on current evidence, but its two untimed calls are a latent version of the same risk.

## 2. Design

### 2.1 Make every synchronous git wait visible (ships first, not gated)

`SafeGitExecutor.execSync` and `readSync` wrap their `execFileSync` in `withSyncOp`, as the tmux calls already do. A freeze inside git is then classified as a stall, not a sleep. This changes only labelling, so it ships on for everyone.

Each synchronous git call that takes longer than 2 seconds also logs one line naming the git verb, the calling operation (the existing `operation` field), and the duration. That turns the next freeze into a named one.

### 2.2 Async git for the lease, registry sync and keyed lease

Add `SafeGitExecutor.runAsync(args, opts)`: the same argument guards, audit entry and credential handling as `run`, but through `execFile` with a promise and a required `timeout`. It holds a per-repository async mutex, so two async git commands never touch the same index at once, and a synchronous command started while an async one holds the mutex waits for it through the same lock file git already uses.

Add async twins to `GitSync`: `pullRebaseAsync()` and `commitAndPushAsync(message, paths)`. Their behaviour matches the synchronous versions step by step, including the explicit-upstream retry, and they return the same booleans.

Then switch the callers:

- `GitLeaseStore.casWrite` and `refresh` become async and return promises. `LeaseCoordinator.acquireIfEligible`, `renew` and every other caller are already async, so they add an `await`. The compare-and-swap logic, epoch checks and step order do not change.
- `RegistrySyncDebouncer` awaits `commitAndPushAsync`. Its debounce and authoritative-machine check do not change.
- `KeyedLease` awaits `pullRebaseAsync`.
- The skill-learning fence uses `pullRebaseAsync`.
- The boot `gitSync.sync()` keeps its place in the boot order but uses the async commands, so a slow network delays boot readiness without freezing the server's own health answers.

### 2.3 Time limits below one lease cycle

Each async git command gets a timeout of 10 seconds. A whole lease write (`casWrite` or `refresh`) gets a total budget of 20 seconds, a third of the 60-second lease. When the budget runs out, the write is abandoned and reported as a failed compare-and-swap with the observed state re-read from the local registry, which is the same result the caller already handles for a rejected push. A killed git process can leave `.git/index.lock` behind. Nothing clears stale locks today (checked: no `index.lock` handling in `SafeGitExecutor`), so `runAsync` does it for its own kills only. When it kills a timed-out command, it removes `index.lock` if the lock's modification time falls inside that command's run window, through `SafeFsExecutor`. It never removes a lock it did not create, so a concurrent CLI git command is never disturbed.

### 2.4 No overlapping lease writes

Because the event loop now keeps running during a lease write, the next lease tick could start a second claim while the first is still waiting on git. The coordinator holds a single-flight guard: while a claim or renewal is in flight, a new tick does not start another one and logs `lease tick skipped: write in flight` once per stretch. The guard is released in `finally`. This keeps today's guarantee that one machine runs at most one lease write at a time.

### 2.5 The two untimed spawn calls

The interactive and headless `new-session` calls in `SessionManager` get the same 5-second timeout as every other tmux call. A timeout there fails the spawn with the existing "Failed to create tmux session" error. This is a small, separate commit in the same PR, because it is the same class of fix the Chief of Staff asked for.

### 2.6 What stays synchronous

Short local git reads that never touch the network (`rev-parse`, `status` on the local index, `symbolic-ref`) stay synchronous. With section 2.1 they are now marked and logged when slow, so a slow disk shows up too. One-shot CLI commands are out of scope.

## 3. Security and lease safety

- **No new authority.** The async path runs the same git commands with the same guards and the same credential resolution; nothing new is pushed, and nothing new is trusted.
- **Two holders still cannot both write.** The epoch compare-and-swap is unchanged, and the git remote still rejects a non-fast-forward push. The single-flight guard (2.4) prevents one machine from racing itself.
- **Abandoned writes are safe.** A write abandoned at the budget is reported as a failed compare-and-swap. The lease code already treats that as "someone else may have advanced"; it re-reads and retries or yields. A push that actually landed after the budget is seen on the next read as this machine's own lease at the new epoch, which the coordinator already handles by renewing (verified in the 2026-11-29 code reading of `acquireIfEligible`).
- **The registry sync cannot run on a standby.** Its existing `isAuthoritative` check is unchanged.

## 4. Tests

- **Unit, SafeGitExecutor:** `runAsync` applies the same argument guards as `run`, enforces its timeout, and serialises two concurrent calls on one repository. `execSync` and `readSync` set the in-flight marker during the call and clear it on throw.
- **Unit, GitLeaseStore:** `casWrite` with a fake GitSync whose push never returns finishes within the 20-second budget (fake timers) and returns a failed compare-and-swap; with a push that fails offline it returns its own candidate as observed, and the coordinator's next pass renews and exits (the case ruled out on 2026-11-29).
- **Unit, LeaseCoordinator:** a second lease tick during an in-flight write does not start a second write; the guard is released after a throw.
- **Unit, SleepWakeDetector:** a gap during a marked git call is classified as a stall, not a wake.
- **Integration:** a real git repository with a remote that is a local directory; `casWrite` succeeds, a lost race is detected, and an unreachable remote (a path that does not exist) fails within the budget while a timer on the event loop keeps firing every 100 ms.
- **Source scan (ratchet):** `GitLeaseStore.ts`, `RegistrySyncDebouncer.ts` and `KeyedLease.ts` contain no reference to the synchronous `pullRebase(` or `commitAndPush(`; a new synchronous call there fails the test.
- **Live proof before merge:** on two throwaway agents sharing a git remote, block the remote (point it at an unroutable address) for 90 seconds while one holds the lease. The holder's `/health` keeps answering throughout, its event-loop window shows no gap longer than 2 seconds, and its lease outcome is recorded in `logs/lease-lapse.jsonl`.

## 5. Rollout and observation

- Section 2.1 (marking and slow-call lines) and 2.5 (spawn timeouts) ship on for everyone: they change only labelling and add a bound to two calls that had none.
- Sections 2.2 to 2.4 are behind the dev-gated switch `multiMachine.asyncLeaseGit` (omitted means live on a development agent, dark on the fleet). With the switch off, the synchronous code runs exactly as today. The switch is read at boot, because swapping the git path under a running lease write is not worth the risk.
- Observation: on the Studio, slow-call lines and stall classifications before and after; lease-lapse episodes whose event-loop window shows a git-named stall; supervisor health-check restarts.

## Decision points touched

| decision point | classification | detail |
|---|---|---|
| Per-command git timeout | invariant; basis: external-constraint; evidence: the lease lasts 60 s and the supervisor restarts after about 60 s of failed checks, so one command must stay well under both | 10 s |
| Total lease-write budget | invariant; basis: external-constraint; evidence: same; a third of the lease leaves two renewal chances | 20 s, then a failed compare-and-swap |
| Overlapping lease ticks | invariant; basis: irreversible-consequence; evidence: two concurrent writes from one machine could advance the epoch twice | single-flight, skip and log |
| What counts as slow enough to log | judgment-candidate | 2 s, a fixed rung; it only adds log lines |

## Multi-machine posture

- machine-local-justification: hardware-bound-resource — this changes how one server process waits on its own git subprocesses; there is no new shared state.
- The lease and registry stay unified through git and the tunnel, unchanged.

## Frontloaded Decisions

1. Marking git waits and the spawn timeouts ship ungated. Decided.
2. The async path is dev-gated and read at boot. Decided.
3. Budget 20 s per lease write, 10 s per command. Decided.
4. Short local git reads stay synchronous but marked. Decided.
5. The spawn's two untimed calls get a 5 s timeout in the same PR. Decided (CoS ea5bedff asked for the spawn path to be covered).

## Open questions

*(none)*

## Maturation plan

- **dark-window:** fleet dark until graduation; development agents live from release.
- **test-agent-live:** the two-agent blocked-remote drill in section 4 before merge.
- **dev-agent-live:** Echo's Studio for at least 7 days.
- **graduation criterion:** no git-named stall over 5 s on the Studio in 7 days; no supervisor health-check restart whose stall is git-named; every lease write finishes or is abandoned inside its budget.
- **ladder:** multiMachine.asyncLeaseGit

## 6. Applicability, alternatives and sunset

- **A worker thread instead of async subprocesses.** Rejected: git already runs in a separate process, so the only thing to stop is the parent waiting synchronously. An async subprocess does that with less machinery.
- **Shorter synchronous timeouts only.** Rejected as the whole fix: even 10 seconds of synchronous waiting per command still stacks past a lease cycle across five commands. Kept as the per-command bound inside the async path.
- **Sunset:** the synchronous `pullRebase` and `commitAndPush` stay for CLI use. The switch is removed one release after graduation.

## 7. Readers and handoffs

- The lease-lapse attribution records (PR 4106) gain a git-named stall when one happened; Post-Mortem reads them for the weekly lease report.
- Throughput owns the test line; the live drill uses throwaway agents and no shared test-line slot.
