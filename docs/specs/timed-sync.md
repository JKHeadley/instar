---
title: "timedSync: name slow synchronous work inside the server"
slug: "timed-sync"
author: "echo (Scaling the Test Line, topic 145097; design: Engine, CMT-137)"
eli16-overview: "docs/specs/timed-sync.eli16.md"
commitment: "CMT-2098"
parent-principle: "Observability — you can't tune what you can't see"
lessons-engaged: "P4 (three test tiers), P10 (no untracked remainder), P19 (every queue, retry and file bounded), P20 (what a line proves), P21 (machine-local, with its justification), P25 (a safeguard must leave a benefit)"
review-convergence: "2026-11-30T17:10:54.276Z"
review-iterations: 7
review-completed-at: "2026-11-30T17:10:54.276Z"
review-report: "docs/specs/reports/timed-sync-convergence.md"
related-work-review-sha256: 21abe2e2d0b279ab26e430492d92aacd981bac57d26b06f489a9865f284daf02
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (agent's own approval, 2.0 Rule 82: not a constitution or protected-list change), after reading the convergence report: converged at the round cap by the Chief of Staff's word (1ab97184, 2026-11-30 09:07 PT) with three Codex design findings accepted and named there; both internal readers concurred on tree e41fe8ad. Merge waits for the measured cost gate."
---

# timedSync

## Problem statement

An agent server has one event loop. When a synchronous file read, save or parse takes seconds, every message, page and health check waits. The recorder shipped in #4159 (`src/monitoring/SyncCallRecorder.ts`) writes a line for each slow synchronous child process. It cannot see the server's own synchronous file and CPU work. Two more faults of that recorder matter to anyone who reads its log: nothing reads its fault counter, and an install that fails is silent, so an empty log can mean no slow call, failing writes, or no recorder; and lines waiting behind a hung append have no ceiling.

VERIFIED: the Laptop CPU profiles of 27 November 2026 named places in the server's own code in 13 to 99% of samples each (index: `laptop-server-cpu-profiles-INDEX-145097.md`, inclusive percentages). The M5 froze four times on the night of 29 November (reported by the Chief of Staff, message 8c316161). HYPOTHESIS: work of this kind caused those freezes. This change is how to find out.

## Proposed design

`timedSync(label, fn)` in a new file, `src/monitoring/timedSync.ts`, which imports nothing. The fourteen files import only it; the recorder registers itself there. So an edit to the recorder changes no importer's graph.

- With no recorder installed: `return fn()`. It reads no clock.
- Otherwise it reads a monotonic clock, runs `fn`, and in `finally` reads it again. At the threshold or more it writes one line to `logs/sync-calls.jsonl`: `fn: "fs"`, `cmd`: the label, `ms`, `at` (when the call ended), `pid`, and `caller` (function, source basename, line).
- It shares the recorder's writer, file and switch (`monitoring.syncCallRecorder.enabled`), and its threshold (`thresholdMs`, default 250). One instance per process: the first copy of the module to install registers it under a `Symbol.for` key, and a later copy uses that one.
- A label that does not match the fixed shape is written as `other`. Labels are literals at each site.
- The caller is the code that called a site wrapped inside its own method, else the site.

Changes to the recorder itself, for both kinds of line:

- A cap of 60 lines a minute for each kind, so file work cannot crowd out child processes or the other way round.
- At most 200 lines of each kind waiting for an append; more are dropped. `dropped` on a line is the process's count so far of records that were due and not written: a cap, the ceiling, a record that could not be made, a log that could not be rotated or written. Lines from before this release have no `pid`, and counted drops per line.
- `pid` on every line, the start line too: two servers can share the log during a handover.
- One start line per process (`fn: "recorder"`, `cmd: "start"`); `faults`, the process's running count, on every line once it is above zero; one console warning at the first failed append, one at the first failed rotation and one at a failed install, each guarded: a console that throws reaches neither the write chain nor the boot.
- No trim. The log holds at most 512 KB (about 3,200 lines); a line that would pass it first renames the log to `logs/sync-calls.jsonl.1`, replacing the one before. If the rename fails the line is dropped and counted, and the log is not appended to until a rename works. Nothing is ever read back. Measured on the Laptop on 30 November: 420 child-process lines in 10.5 hours, so one file is about 3.2 days of those; the new lines share the space, and at both caps a file is about 26 minutes.
- Both caps and the waiting ceiling are checked, and the place taken, before a stack is captured, and given back on every path; a label is checked only for a line that is kept.
- The child-process wrapper's clock reads are guarded as `timedSync`'s are; a throwing clock can no longer stop a child process from starting or replace its result.
- A function name in `caller` that is not shaped like one in source, is over 80 characters, or holds five digits in a row or 24 hex characters, is written as `(other)`; so is a file name of another shape.
- An object under the shared key without the recorder's methods counts as none, for `timedSync`, install and uninstall alike; an install replaces it. `timedSync` guards finding the recorder and both calls into it.
- It does not use `maybeRotateJsonlSegment`: that helper is synchronous, and this log is written while the loop may be in trouble.

Added on 24 December 2026, because the log explained 63 of the 630 seconds the Studio's server stood still that day, and a native look showed the main thread waiting in `lstat` and in program starts, which no line named:

- The recorder also wraps twenty `fs.*Sync` functions and `ChildProcess.prototype.spawn`, the start of every asynchronous child. At the threshold each writes a line like a child process does: `fn` is the function, `cmd` is `fs` for a file call, and no path. File calls count against the 60 lines of the labelled places, starts against those of the child processes.
- Every five minutes one line with `fn: "sum"` adds up all wrapped calls: the ten callers with the most time (`top`), the other callers (`rest`) and the calls under 1 ms per function (`short`; naming a caller costs some microseconds, so theirs are not named). The first call after the five minutes writes it; there is no timer. At most 500 callers are held.
- Only the outermost wrapped call counts: Node's own functions call each other (`writeFileSync` calls `openSync`), and forming a line can read a file.

Eighteen calls in fourteen files. "P" = named in a 27 November profile; "S" = chosen by file size or call rate (Engine's list); "fixed" = a later change touched it, and the label says whether it still shows.

| Label | Why |
|---|---|
| `EvolutionArchive.write` | P 13 to 32% |
| `CommitmentTracker.saveStore` | P 37% |
| `TokenLedger.ingestFile` | P 19 to 42% |
| `hostTestRunner.readLedgerTail` | P 46%; fixed (#4165) |
| `hostTestRunner.status` | S, contains the one above |
| `TelegramAdapter.seedTailCacheFromLog` | S, reads the whole message log (30 MB on the Laptop) |
| `TelegramAdapter.seedMessageLogDedupe` | S, the same read |
| `TelegramAdapter.scanLogForTopic` | P (its path, `getTopicHistory`, 99%); fixed (#4020), still a whole pass for a quiet topic |
| `LeaseCoordinator.effectiveView`, `FencedLease.verifyLease` | inferred: the profile names `acceptTunnelLease` (22 to 38%), on this path; fixed in part (#3989) |
| `MessageStore.get` | P 13 to 27%; fixed (#3978, #4057) |
| `MachineHeartbeat.listAll` | S |
| `CoherenceJournal.readTailTolerant` | P 38 to 40%; fixed (#4005) |
| `CartographerTree.realpathSync`, `.readdirSync` | P 79% (`scaffoldChunked`); fixed (#3986) |
| `JournalSyncApplier.persistMeta` | P 38% |
| `StuckInputSentinel.captureOutput` | P 27 to 28%, not traced to a fix |
| `NeverSilentWatcher.resolveSession` | inferred: the profile names `isSessionAlive` (27 to 30%), which it calls; not traced to a fix |

`EvolutionArchive.write` is one part of an archive save: `preserve()` reads and hashes outside it. Where a method is split, its body moves to a private `…Untimed` function reached only through its wrapper. Callbacks are synchronous arrows; none awaits or yields. The emitted type declaration of `HostTestRunnerSemaphore.status()` becomes `any`; the class is not exported from the package.

Not sites, permanently: `MachineIdentity.loadRemoteIdentity` (its file is an excluded member of the Stage-B import closure, so importing even the leaf there would change a certified manifest); `suiteSaturated()` (it reads two small files); `CartographerTree.scaffold` (no code calls it).

## Behaviour on every failure path

| Condition | What the caller sees | What is recorded |
|---|---|---|
| `fn` returns | the same value, by identity | a line if 250 ms or more |
| `fn` throws | the same thrown object, by identity | a line if 250 ms or more |
| the clock throws at the start or end, for a labelled call or a child process | unchanged | no line; the fault is counted |
| the stack formatter throws | unchanged | the line, with `caller: null`; the fault is counted |
| the stack formatter returns something that is not text | unchanged | the line, with `caller: null`; the fault is counted |
| the stack formatter itself reaches a labelled place | unchanged | the place in the cap and the queue is taken before formatting, so the inner call cannot pass the ceiling; each is counted once |
| it returns nothing | unchanged | the line, with `caller: null` |
| the writer throws synchronously | unchanged | no line; the fault and the drop are counted |
| the append rejects (no directory, no permission, full disk) | unchanged; the append is not awaited | no line (a full disk can leave part of one, and the next line then continues it and cannot be parsed); the fault and the drop are counted; one warning; later appends are still tried |
| the log cannot be renamed when full | unchanged | the line is dropped and counted; the fault is counted; one warning; each later line tries once more, so both files keep their size and no file is read |
| the console throws | unchanged | the warning is lost; later lines are written |
| the append never settles (hung disk) | unchanged | at most 200 lines of each kind wait in memory; more are dropped and counted; the other kind keeps its own places |
| `fn` never returns | never returns, as today | no line: a freeze that ends in a kill is not named by that call |
| the process is killed before the append runs | – | the line is lost |
| a cap is reached | unchanged | dropped; every later line carries the process's count so far |
| the wall clock steps back, or forward | unchanged | the minute window closes late (lines may be suppressed until it catches up), or early (more than 60 in a real minute) |
| the switch is off, or the recorder is not yet installed | unchanged | nothing |
| a worker thread, or a process that is not the server | unchanged | nothing: only `startServer` installs the recorder |
| two copies of the module are loaded | unchanged | one writer and one cap |
| the shared key holds an object without the recorder's methods | unchanged: treated as no recorder | nothing, until an install replaces it |
| the shared key holds an object whose properties or methods throw | unchanged | nothing |
| the machine sleeps during `fn` | unchanged | a line whose time may include the sleep, where the monotonic clock counts it |
| the stack is nearly exhausted | `timedSync` adds two frames (three for a moved body), so a call that would just have fitted can throw RangeError | nothing, or a fault |
| many calls each under the threshold | unchanged | no line of their own; wrapped ones are added up per caller in the next `sum` line, calls under 1 ms per function |
| one labelled place inside another, or around a recorded child process | unchanged | a line at each level; never added up |
| two servers on one file (a handover, or two allowed instances) | unchanged | each names its `pid`; each can rotate it, so the previous file can be replaced twice in a row, and a file can pass its limit by one line from each |
| the install throws | the server boots | one warning; nothing after, unless it had already wrapped a function |

## What a line proves (P20)

Symbol: one labelled call took at least the threshold of wall time. State it is read as: this work held the event loop. The symbol can be there without the state (the processor given elsewhere, the machine asleep), and the state without the symbol (unlabelled code, many short calls, a kill, a worker, before install, a dropped line). Corroboration, independent of this recorder: the sleep detector's drift, or `/health` not answering, inside the interval from `at` minus `ms` to `at`, for the server process that `pid` names, matched with its boot time. That shows the server was unresponsive while the call ran. It does not show the call caused it: sleep, or a processor given elsewhere, lengthens the call and delays the check alike. So a freeze is "named" when a recorded call overlapped it, and its cause stays "unknown" unless something that tells those apart is found (the machine's sleep log, its processor load, or the same call slow again with neither). The same holds for #4122's verdict. Unmeasurable: no line means unknown, never "no freeze". The awareness note says so.

## Decision points touched

*(none)*

## Privacy

A line never holds arguments, paths, the names of files the server reads, topic ids or message text. `cmd` is a literal with a fixed shape. `caller` holds a function name of at most 80 characters, a source basename and a line number, or is null. A name made at run time is written as `(other)` unless it looks exactly like one in source and holds no run of five digits or 24 hex characters; that last case is the residual. Both files are gitignored in the instar repository; in an agent's own project they are not.

## Multi-machine posture

machine-local-justification: hardware-bound-resource

The log describes one process on one machine: how long its own disk and processor held its own loop. Replicating it would add writes during the freezes it exists to explain. No other machine reads it and nothing decides on it.

## Pass-through

Nothing reads the log to decide: no code reads it at all, checked by search at the base. Lease evaluation, test-slot status, stuck-input checks, commitment and archive saves and message lookups run the same statements in the same order, with the same result and the same exception.

## Side effects on the test line

`timedSync.ts` enters Local Verify's `verifierVersion` import graph through `hostTestRunnerSemaphore.ts`, and that file is edited, so shipping this rolls the version once: green records made before are not trusted after, and a peer on the other version is skipped until both are updated. The recorder is not in the graph, so later edits to it do not roll it; a test pins that. A revert rolls it once more.

## Cost

Installed: two closures, two clock reads, one slot read and two guarded calls per call. Not installed: one closure and the slot read.

The harness is `scripts/timed-sync-bench.mts` in this change. It times the built files, which are what ships: from a clean built checkout, `npm run build && node --experimental-strip-types scripts/timed-sync-bench.mts`. The pull request carries that command's whole output and the commit it ran on. Three arms, in one process, alternating in random order, 15 rounds of 1,000,000 calls each on Node 24 with nothing else in the heavy-turn slot: `bare` (the function called directly), `off` (through `timedSync`, no recorder) and `on`. It prints each arm's nanoseconds per call, the median of the paired differences `on - bare` and `off - bare`, and their quartiles. It also runs the `write` arm of #4159's bench (a 64 KB save every 50 ms beside 20 workers) bare and on, and prints units of work and event-loop p99; that arm is reported, not gated, because its own noise is about 17%.

Gate, decided by the numbers alone: the upper quartile of `on - bare` is at most 400 ns. Basis: #4159 measured 39 ns for its wrapper; ten times that is the ceiling. The most called sites are the lease reads; at 1,000 calls a second 400 ns is 0.04% of the loop. If it is missed the change does not ship until the wrapper meets it: a further change to the wrapper, read again, measured again. No site is dropped for it, since the number does not depend on the sites. No person is asked.

## Rollback

Set `monitoring.syncCallRecorder.enabled` to false and restart: no recorder is installed, for child processes either; the new sites cannot be switched off alone. Or revert: no state, no migration, no config key. An existing log is kept, and renamed whole if already over the limit. Lines already written stay until deleted (a reverted recorder trims the log to 500 lines and leaves the `.1` file), and a revert rolls `verifierVersion` once more.

## Maturation plan

- **test-agent-live:** no test agent is run for this; the integration and e2e files drive the real writer, a real archive save and a config on disk.
- **dev-agent-live:** Echo's four machines from the release that carries it. The freezes it is for are there, and nowhere else can it be shown to work.
- **fleet:** on for every agent with that release, as the recorder already is. Reason: it decides nothing, writes a bounded local file, is measured against a gate before it merges, and one existing setting switches it off. A period of being off on the fleet would change no risk that the gate and the passthrough tests leave.
- **graduation criterion:** three things, each recorded on CMT-2098 the day it is seen. (1) On the day the release first starts on each of Echo's running machines, the log's start line matches that server's process number and boot time. (2) Within 7 days, on the development agent, one labelled line of real work at least 250 ms long is read while its file still holds it, and its interval and process are matched with an independent reading of the same moment (a sleep-detector drift or a `/health` reply that took as long). (3) In those 7 days each freeze the sleep detector reports is read against the log within the hour and recorded as named (a recorded call overlapped it; the cause is recorded apart, and is unknown unless shown), not named with the log intact, or expired (the lines were gone), with the oldest time each file then held. Expired ones are counted apart and prove nothing. If every freeze in the 7 days was expired, (3) is not met; with no freeze it is met and (2) carries the proof. A freeze read later than an hour with its lines intact counts as read. A freeze not named with the log intact is a result, not a failure.
- **dark-window:** none (0 days): the recorder is already on. If the criterion is not met in 7 days the reason and a new date go on CMT-2098.
- **ladder:** monitoring.syncCallRecorder

## Related work

```related-work-json
{
  "observedAt": "2026-11-30T16:45:00Z",
  "paths": [
    "src/monitoring/timedSync.ts",
    "src/monitoring/SyncCallRecorder.ts",
    "src/messaging/TelegramAdapter.ts",
    "src/core/EvolutionArchive.ts",
    "src/monitoring/TokenLedger.ts",
    "src/core/hostTestRunnerSemaphore.ts",
    "src/core/LeaseCoordinator.ts"
  ],
  "keywords": [
    "stall",
    "freeze",
    "event loop",
    "slow",
    "sync call",
    "profil",
    "timedSync",
    "long task",
    "watchdog",
    "callback duration"
  ],
  "semanticScope": "naming what holds a server's event loop",
  "mergedLookbackHours": 96,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects, 15 projects searched for stall, freeze, event loop, timedSync, latency",
      "locator": "evidence:agent-server-projects-2026-11-30",
      "matchCount": 1,
      "matches": [
        {
          "ref": "cartographer-conformance",
          "decision": "set-aside",
          "reason": "matches on words only; it does not attribute loop holds"
        }
      ]
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "searched by words in docs/specs at 6f631bfb1; files naming event-loop stalls were listed, not all read in full",
      "evidence": "git grep for event loop stall or block, slow callback, stall attribution",
      "locator": "repo:docs/specs",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/tmux-event-loop-resilience.md",
          "decision": "set-aside",
          "reason": "bounds and retries tmux calls; does not attribute holds"
        },
        {
          "ref": "docs/specs/live-tail-event-loop-guards.md",
          "decision": "set-aside",
          "reason": "removes particular holds; names none"
        },
        {
          "ref": "docs/specs/multi-machine-lease-self-heal.md",
          "decision": "set-aside",
          "reason": "reacts to a stall; does not attribute it"
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "titles and bodies were searched, and read in full only for #4122; the long-task and callback-duration searches of open pull requests answered with no rows",
      "evidence": "gh pr list, 100 most recent open, by changed path and title; then GitHub search of titles and bodies for long task, watchdog, callback duration, event loop",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 5,
      "matches": [
        {
          "ref": "#4122",
          "decision": "set-aside",
          "reason": "names the next freeze too, by totalling time inside withSyncOp git and tmux calls on development machines and printing it with the sleep detector's verdict. It covers child processes; this covers the server's own file and CPU work and keeps a line per call. Neither contains the other and they share no file. It is open; once merged, its verdict line is one more independent reading."
        },
        {
          "ref": "#4003",
          "decision": "set-aside",
          "reason": "changes when the evolution archive is written; the label stays on write()"
        },
        {
          "ref": "#4021",
          "decision": "set-aside",
          "reason": "skips ledger reads in hostTestRunnerSemaphore; whichever merges second keeps the wrapper around readLedgerTail and status()"
        },
        {
          "ref": "#4001",
          "decision": "set-aside",
          "reason": "makes TokenLedger's fingerprint read asynchronous; the label wraps only the synchronous ingestFile, so a later merge that makes it async drops the label"
        },
        {
          "ref": "#3694",
          "decision": "set-aside",
          "reason": "records Telegram send timing with event-loop observations around sends; it names no call site"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh search, merged since 2026-11-27, titles with stall, freeze, loop, slow, sync, profil, recorder, timed; then a search of titles and bodies since 2026-11-20 for long task, watchdog, callback duration, event loop",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Apr+is%3Amerged",
      "matchCount": 10,
      "matches": [
        {
          "ref": "#3986",
          "decision": "set-aside",
          "reason": "a fix the site table cites; it removed one hold and names none"
        },
        {
          "ref": "#3989",
          "decision": "set-aside",
          "reason": "a fix the site table cites; it removed one hold and names none"
        },
        {
          "ref": "#3978",
          "decision": "set-aside",
          "reason": "a fix the site table cites; it removed one hold and names none"
        },
        {
          "ref": "#4057",
          "decision": "set-aside",
          "reason": "a fix the site table cites; it removed one hold and names none"
        },
        {
          "ref": "#4005",
          "decision": "set-aside",
          "reason": "a fix the site table cites; it removed one hold and names none"
        },
        {
          "ref": "#4159",
          "decision": "extend",
          "reason": "the recorder this builds on: same file, switch and writer"
        },
        {
          "ref": "#4165",
          "decision": "extend",
          "reason": "rewrote readLedgerTail and status(); its bodies are kept"
        },
        {
          "ref": "#4020",
          "decision": "extend",
          "reason": "rewrote scanLogForTopic; its body is kept"
        },
        {
          "ref": "#3999",
          "decision": "set-aside",
          "reason": "moves usage-ledger parsing off the server thread; names nothing"
        },
        {
          "ref": "#4106",
          "decision": "set-aside",
          "reason": "attributes a lease lapse, not the hold that caused it"
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives, 2062 rows searched for stall, freeze, event loop, timedSync",
      "locator": "evidence:agent-server-initiatives-2026-11-30",
      "matchCount": 2,
      "matches": [
        {
          "ref": "boot-independent-rollout-scan",
          "decision": "set-aside",
          "reason": "moves one scan off the loop"
        },
        {
          "ref": "degradation-is-an-event",
          "decision": "set-aside",
          "reason": "tells the user of a stall; does not name its cause"
        }
      ]
    }
  }
}
```

The boot slow-callback attributor (`monitoring.bootSlowCallbacks`) names callbacks over 1 s in the first two minutes after boot, on development agents; it stays. Its caller extraction was read: it keeps the stack that scheduled a callback, through `async_hooks`, which #4159's evidence measured at 2.3 to 2.8 times slower, so it is not reusable for this. The withdrawn chunked seed (commit 515c76995, never pushed) is not landing.

## Tests

- Unit, `tests/unit/timed-sync.test.ts`: identity of value and error; both sides of the threshold, default and not; label shape; a cap for each kind in both directions; switch off reads no clock; caller naming; a throwing clock (at the start, only at the end), writer and stack, for a call that returns and one that throws, and the clock for a child process too; a stack that is not text; the wall clock stepping each way; a name made at run time; a formatter that reaches a labelled place; a dropped line formats no stack and a fast call reads no label; a failed install, with a console that throws; a foreign object in the slot, with and without methods; two copies; each site's literal label and synchronous callback; that no other file calls it, and that no site's import graph holds the recorder.
- Integration, `tests/integration/timed-sync-log.test.ts`, real writer and file: install writes its start line and a real `EvolutionArchive` save is named with its caller; switched off leaves no file; an unwritable log warns once, never touches the call, and recovers; a hung append holds at most the ceiling across ten rate windows; a stalled append filled by one kind leaves the other its places, both ways; a burst rotated by size into two bounded files with nothing read back; a log that cannot be rotated stays its size, is counted (line by line too) and said once, and a later write failure is still said; a console that throws.
- E2E, `tests/e2e/timed-sync-wiring-alive.test.ts`, which is a source check and a direct install, not a running server: `startServer` installs it first, on the loaded config (read from the source); a config on disk yields a start line and a named line. It starts no server and no program.
- `tests/unit/SyncCallRecorder.test.ts`: its trim test becomes a rotation test; the rest is unchanged.
- The existing unit files of the fourteen modules, unchanged (listed in the pull request). The full suite is the test line's run.

## Frontloaded Decisions

1. The threshold is the recorder's own setting, 250 ms unless set.
2. The cost gate is fixed above; missed means not shipped.
3. Nothing reads the log automatically. A reader is a person.
4. On by default, as the recorder is: it adds no authority, the switch exists, and the freezes are on the live machines.
5. The caps (60 a minute and 200 waiting for each kind, two files of 512 KB) bound a diagnostic, never an agent's action. A dropped line is counted; one in a replaced file is not.

## Open questions

*(none)*
