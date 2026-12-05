---
title: "Planned gaps: a booked window on a test machine that Local Verify admission can honour"
slug: planned-gap-record
eli16-overview: planned-gap-record.eli16.md
parent-principle: "Structure beats Willpower"
author: echo
created: 2026-12-05
tier: 2
review-convergence: "2026-12-05T21:37:42.375Z"
review-iterations: 6
review-completed-at: "2026-12-05T21:37:42.375Z"
review-report: "docs/specs/reports/planned-gap-record-convergence.md"
related-work-review-sha256: e2f8d1800b780f3096bb24d20d22338d702f808fa2590934328fe2fa3f60cec8
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 8
cheap-to-change-tags: 0
contested-then-cleared: 6
approved: true
approved-by: "echo (the agent approves its own converged spec; no constitution or protected-path amendment, and no CODEOWNERS path is touched; converged in 6 rounds with codex cross-model review, accepted risks listed in the report)"
---

# Planned gaps: a booked window on a test machine that Local Verify admission can honour

## Problem statement

Local Verify starts the next pull-request verify run as soon as a slot is free. It never leaves a gap of its own. Two measurements on 4 December 2026:

- `main` went healthy and the next PR run started 0.624 seconds later.
- A `main` verify finished at 16:50:30; one PR run started at 16:50:33 and another at 16:50:35.

So a booking for a test machine written as "when main finishes" cannot land: the window closes before any person or session can act. That evening three booked windows were lost this way: a quiet reclaim, a fronted PR, and a fixture window together with an archive recheck.

The tools that exist today do not cover it:

- **A PR-roster fence** needs a freshly reviewed packet every time, and cannot stop an automatic `main` verify.
- **The heavy-turn hold** stops the scheduling session's own heavy turns, not verifier admission.
- **The peer drain** (`docs/specs/local-verify-peer-drain.md`) is set now and lasts until lifted, covers only work offered to a peer, and has no future start time.

What is missing is a record that says, ahead of time, "this machine is booked from A to B for this purpose", that admission can read at each decision, that ends by itself, and in which a row nobody booked never binds.

## Proposed design

This change builds the record, its expiry, its approval check, a pure admission function, and a read-only view. The dispatcher that calls the admission function at each decision is a separate change owned by the throughput owner (see "Work carried outside this change"); until it lands, the record is visible but holds nothing.

### 1. The record

One file, `<stateDir>/state/local-verify/planned-gaps.json`, shaped `{ "gaps": [ ... ] }`. Each row:

| Field | Meaning |
|---|---|
| `id` | `PG-` followed by up to 80 of `[A-Za-z0-9._-]` |
| `machine` | the target machine's id (`[A-Za-z0-9_.:-]{1,64}`) |
| `startAt`, `endAt` | the window, ISO times (with `Z` or an offset; numbers and local-time forms make the row malformed); no verify admission inside `[startAt, endAt)` |
| `drainFrom` | ISO time at or before `startAt`; from here only a run expected to finish by `startAt` is admitted |
| `holdsMain` | false by default; true only with the Chief of Staff's recorded basis |
| `purpose` | plain text, up to 300 characters |
| `bookedBy` | the booking session's label |
| `approvalMessageId` | the agent message that booked it |
| `chiefBasisMessageId` | required when `holdsMain` is true; a different message from the approval |
| `durationMinutes`, `durationSource` | the booked job's measured or declared length, and where that number came from |
| `marginMinutes` | the stated margin; `endAt - startAt` equals duration plus margin |
| `drainBasis` | where `drainFrom` came from (for example the measured run times of the PRs queued at booking) |
| `createdAt`, `releasedAt` | creation time; early release time or null |

Writes go through `PlannedGapStore` (`src/localVerify/PlannedGapStore.ts`). The scheduling session calls it in process (a short `node` call against the built module); no HTTP write path exists.

- **`book(input)`** validates every field and refuses:
  - an `endAt` that is not `startAt + durationMinutes + marginMinutes`, or a window longer than 24 hours;
  - a missing `durationSource`, or a `drainBasis` missing when `drainFrom` is given;
  - text longer than its cap (300 characters for `purpose`, 200 for the labels); the text is refused, never cut;
  - a window that already ended, a duplicate id, `holdsMain` without a Chief basis id or with the approval's own id as the basis;
  - a time given as a local-time string (input times are millisecond numbers or ISO strings with `Z` or an offset);
  - a window that overlaps another gap's window on the same machine. A released gap counts only up to its release time, and a gap released at or before its start holds no time. A window that starts exactly when another ends is allowed. The refusal names the conflicting row;
  - a write over a record it cannot read (it refuses rather than overwrite).

  With no `drainFrom`, the drain starts 60 minutes before the window and is recorded as `default-60-minutes`. A window may start at once (its drain then lies in the past). Booking also prunes old rows (below).
- **Writes are atomic:** temp file in the same folder, `fsync`, rename, then `fsync` of the folder.
- **Every change is appended** to `planned-gaps.log.jsonl` beside the record: booked, refused (with reason), released, pruned, and ignored rows (logged once per id and reason per store instance). The log rotates by segment at 1 MB, keeping 3 segments.
- **One writer by design**, the scheduling session's helper, and serialized anyway for callers that use the store: each `book`, `release` and `prune` runs its whole read, check and write under an exclusive lock file beside the record (`planned-gaps.json.lock`). A second call while the lock is held is refused (`record-busy`) and may retry. A lock older than 5 minutes was left by a crashed call and is cleared once (logged). The lock holds a unique token, and a call removes the lock only while it still holds its own token, so a call that stalled past that age never removes a lock another call has since taken. Each write also checks that the file still holds the text it was based on and refuses otherwise (`record-changed`), which covers a writer that ignores the lock.

### 2. Expiry

- A gap stops binding at `endAt` with no action, so a crashed scheduling session cannot hold the queue.
- **`release(id, releasedAt)`** sets `releasedAt`. It takes effect at that time and is clamped to never be later than `endAt`. A second release, an unknown id or an unparseable time is refused.
- A gap whose effective end (the earlier of `endAt` and `releasedAt`) is at or before `startAt` never opens: it has no window and no drain, and the view does not list it. This holds from the moment the release is recorded, even when `releasedAt` is a little later than now: the drain exists only to protect the window, and a window that will not open needs no protection, so a run that would cross `startAt` harms nothing.
- **`prune(now)`** drops rows whose effective end is more than 7 days before `now`.

### 3. The approval check (when a row binds)

A row is read fresh from disk at each decision and binds only when all of these hold:

1. it is well formed (ISO times that parse, `drainFrom <= startAt < endAt`);
2. no other row has the same id (both are then ignored: `duplicate-id`);
3. a booking session is configured (`monitoring.localVerify.plannedGaps.bookerSession`, read live through LiveConfig with the startup config as fallback; absent means no gap binds);
4. `approvalMessageId` resolves in this machine's agent message store (`messages/store/`, then `messages/archive/`, where ended messages move);
5. that message was delivered (phase `delivered` or `read`);
6. it came from the configured booking session. A message whose claimed agent or machine the message router overrode (it carries `from.requested`) names no sender and never counts. When `bookerMachine` is configured, the sender's machine must match it; because messages sent on this machine carry this machine's id, a `bookerMachine` naming another machine means no gap binds here;
7. the window is still the size it was booked at (`endAt - startAt` equals duration plus margin; an edited start or end gives `window-size-mismatch`);
8. every time the message names is one of the row's three times (so a row edited to make two of its times coincide leaves a named time unaccounted for and does not bind), and the message body's first non-empty line is exactly `BOOK <id>` (a message that only mentions the gap, such as a question, a refusal, a cancellation, a reply quoting an earlier decision lower down, or a conditional "BOOK <id> only if ...", does not count), and its subject and body name the exact gap id and machine as whole tokens (`PG-a` does not match inside `PG-ab`, nor `m_peer1` inside `m_peer10` or `rack:m_peer1`) and the window's start, end and drain start times as stored (a time with zero milliseconds may also be written without them). The drain start is named because that is when the hold begins;
9. when `holdsMain` is true: a Chief session is configured (`chiefSession`; absent, or the same as the booking session, means no gap holds `main`), and `chiefBasisMessageId` differs from the approval, resolves, was delivered, came from the Chief session, has `HOLD-MAIN <id>` as its first non-empty line, and names the same id, machine, window and drain start. The Chief message's sending machine is not checked separately: messages sent on this machine carry this machine's id, so the check would add nothing.

Separately, two rows whose windows overlap on one machine are both ignored (`overlapping-rows`): booking refuses that, so it means the file was edited or an older copy restored, and neither row can be shown to be the current one. A row that fails any check does not bind. In the view, malformed rows are always listed under `ignored`; other non-binding rows are listed there while they are live or upcoming. Each is logged once with its reason.

**What this protects against, stated plainly.** The check stops a hand-written row nobody booked, a row pointing at the wrong message, and a booked row whose window, drain start or size was edited from becoming binding. It does not undo every hand edit: clearing `releasedAt` on a released row, or restoring an older copy of the file, revives the original booking unless a later booking overlaps it. It does not stop a holder of the agent's bearer token or of write access to the state directory: either can already write a message with any session name into the same store. That is the same trust boundary as every other write route on the agent. Fields the approval does not name (the sizing fields and `releasedAt`) are trusted as the single writer stored them; the view shows each of them, so an odd value is visible. A release can only shorten a window; clearing `releasedAt` by hand restores the original booking, and if a replacement was booked over the released time, the two rows now overlap and neither binds.

The approval check runs when the row is read, not when it is booked, so the scheduling session may book before its message is delivered. `book` reports whether the row binds at that moment.

### 4. The admission decision (the interface for the dispatcher)

`decideAdmission(gaps, { machine, now, expectedFinishAt?, isMain? })` is pure over the binding gaps:

- Inside `[startAt, effectiveEnd)`: blocked, phase `window`.
- Inside `[drainFrom, startAt)`: blocked, phase `drain`, unless `expectedFinishAt <= startAt`. With no `expectedFinishAt` the run counts as 60 minutes.
- Before `drainFrom`: blocked, phase `drain`, only when the caller supplies an `expectedFinishAt` later than `startAt` (a run known to cross into the window). With no estimate it is admitted.
- At or after the effective end, or for a gap released at or before its start: not blocked.
- Run lengths are predictions. A run that was predicted to finish by `startAt` and overruns still holds the machine into the window; the dispatcher change records such a miss (see the graduation criterion).
- A `main` verify is never blocked by a gap unless that gap has `holdsMain: true`.
- Gaps on other machines are ignored. With several gaps, the first blocking one in start order is named (`gapId`, `startAt`, effective `endAt`, `purpose`).

`PlannedGapStore.isAdmissionBlocked(query)` reads the record, runs the approval check only on rows for the queried machine that have not ended, and calls `decideAdmission`. When the record cannot be read or parsed, it admits and says so: `{ blocked: false, recordError: 'file-malformed' | 'file-unreadable' }`. A broken file must not hold the whole queue, and the failure must not be silent.

### 5. Visibility

`GET /local-verify/planned-gaps` is read-only and behind the ordinary bearer check. It is not lease-gated: each machine answers for its own record. One request reads and classifies the record once (`PlannedGapStore.snapshot`). It returns:

- `gaps`: live, draining and upcoming binding gaps, each with its state, purpose, start, end and effective end, drain start and basis, sizing fields, `holdsMain`, release time, and `heldBackPrs`;
- `ignored`: rows that do not bind, with the reason (text echoed from a malformed row is cut to 100 characters);
- `heldBack`: the dispatcher's held-back rows (event `PLANNED_GAP_DEFERRED_EVENT` in `PlannedGapStore.ts`) for binding gaps, read from the tail (512 KB) of the Local Verify audit log `logs/local-verify.jsonl`, newest 200. The row contract is `{ ts, event, gapId, pr, head }` with that event name, written by the dispatcher;
- `heldBackTruncated`: true when the audit log is longer than the tail read or the row limit was reached, so the held-back counts are a floor rather than a total (the flag is conservative: a large log sets it even when no held-back row was missed);
- `heldBackError`: null, or `audit-log-unreadable` when the audit log exists but cannot be read, so the held-back list is unknown rather than empty;
- `daily`: per machine and per UTC day that any binding gap overlaps, ended gaps included (they are kept for 7 days), the binding gap minutes and `alarm: true` above 240 minutes (reported, never refused). A day's alarm stays visible after its last window ends. Binding is judged now, against the current configuration and messages, so an ended gap whose approval message is gone or whose booking session was renamed drops out of the figure; the `booked` rows in the change log keep the minutes recorded at booking;
- `recordError`: null, or why the record could not be read.

An awareness entry (`src/data/awareness/local-verify-planned-gaps.md`) tells agents what the route is for, in plain words, so a held check never reads as lost.

### 6. Daily alarm

`dailyGapMinutes(machine, day)` counts binding gap minutes inside one UTC day (an optional offset is accepted). Above 240 minutes the result carries `alarm: true`. `book` returns the day's figure and logs it. The alarm never refuses a booking and adds no approval step.

## Related work

```related-work-json
{
  "observedAt": "2026-12-05T21:40:00Z",
  "paths": [
    "src/localVerify/PlannedGapStore.ts",
    "src/localVerify/plannedGapRoutes.ts",
    "src/localVerify/localVerifyRoutes.ts",
    "src/localVerify/peerDrain.ts",
    "src/localVerify/lineSteward/fenceStore.ts",
    "src/localVerify/operatorQueue.ts"
  ],
  "keywords": [
    "planned gap",
    "planned-gap",
    "peer drain",
    "fence",
    "queue hold",
    "booked window",
    "reservation",
    "blackout",
    "maintenance window"
  ],
  "semanticScope": "a declared future window on one test machine during which Local Verify admits no new verify run, with the record, expiry, approval check and a read-only route",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects and GET /initiatives on the agent server, filtered by text for planned gap, booked window, reservation and the throughput effort: no literal match. The work comes from the throughput effort's design note, which is not a registry project.",
      "locator": "evidence:planned-gap-record/related-work-projects.json",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "limit": "text search only; no meaning-based index over docs/specs exists",
      "evidence": "grep over docs/specs for planned gap, drain, fence, hold, booked window, heavy turn, blackout, reservation window, maintenance window; read the hits for Local Verify peer drain, the Line Steward fence records and queue controls. Text search only, so the supported negative is no literal match.",
      "locator": "repo:docs/specs/local-verify-peer-drain.md",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/local-verify-peer-drain.md",
          "decision": "set-aside",
          "reason": "a drain is set now and lasts until lifted; it covers only work offered to a peer, not the coordinator's own local runs, has no future start time and no booking approval, so it cannot reserve a window that opens later"
        },
        {
          "ref": "docs/specs/test-machine-version-self-heal.md",
          "decision": "set-aside",
          "reason": "fence records take a machine out of the line through a config bit, bound to a fence-set hash; they answer 'is this machine in the line', not 'is this window booked', and lifting one is a repair action"
        },
        {
          "ref": "docs/specs/local-verify-queue-controls.md",
          "decision": "set-aside",
          "reason": "holds and front marks act on one pull request, not on a machine for a time window; a gap must stop every new PR run on one machine, including ones not queued yet"
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "GitHub search by title and body text; the first attempt timed out and was retried",
      "evidence": "gh pr list --state open with text searches for planned gap, reservation, blackout, maintenance window and booked window, each with local verify: no literal match builds a planned gap record or a machine time window for verify admission (hits were unrelated: dashboard limits, scheduler slot release, restart listing). PR 3907 was opened to check its changed paths.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "PR 3907 (release a dead job's slot and alert on a stalled job queue)",
          "decision": "set-aside",
          "reason": "it changes the job scheduler's slots (decision records only in its file list), not Local Verify admission; it holds no machine reservation and no shared writer this record could reuse"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "gh pr list --state all with text searches for planned gap, reservation, maintenance window and booked window: the local-verify hits are the planned-restart guards and the Line Steward peer half.",
      "locator": "https://github.com/JKHeadley/instar/pull/3500",
      "matchCount": 3,
      "matches": [
        {
          "ref": "PR 3500 (planned restart waits for a verify result)",
          "decision": "set-aside",
          "reason": "it orders a server restart around a running verify; it never stops a new verify from starting"
        },
        {
          "ref": "PR 2547 (planned restarts wait during active local verification)",
          "decision": "set-aside",
          "reason": "same direction as PR 3500: a restart waits for verification, not verification for a booked job"
        },
        {
          "ref": "PR 4102 (Line Steward peer half)",
          "decision": "set-aside",
          "reason": "a test machine heals itself back into the verify line; it answers whether a machine is in the line, not whether a window is booked"
        }
      ],
      "limit": "text search by title and body; no meaning-based index over pull requests"
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "state-coherence registry entries under state/local-verify/ read in full; no store holds a time-windowed machine reservation. Two new entries are added by this change.",
      "locator": "repo:src/data/state-coherence-registry.json",
      "matchCount": 1,
      "matches": [
        {
          "ref": "local-verify-peer-drain registry entry",
          "decision": "set-aside",
          "reason": "same reason as the peer drain spec: one current record with no future start, written by the machine owner"
        }
      ]
    }
  }
}
```

**The three pilot questions.**

- *Smallest useful result:* a record a dispatcher can consult with one pure call, that ends by itself and in which a row nobody booked never binds. That is this change.
- *Existing route or simpler approach, and the requirement it fails:* the peer drain fails "opens at a future time" and "covers the coordinator's own local runs"; a queue hold fails "covers PRs not queued yet"; a fence fails "ends by itself" (a manual fence needs a person to lift it). A cron job that sets a drain at the window start fails the measured race: the next run is admitted within a second of a slot freeing, so the drain must already be in force before the slot frees, which is what `drainFrom` provides.
- *If one step is held, what useful work is still authorized now:* the record, its view and the pure function are useful before the dispatcher calls them. The scheduling session can book, and the view shows every booked window with its purpose. Nothing is blocked by this change alone.

These answers did not change the first step; they confirmed the dispatcher change stays separate.

## Decision points touched

| Decision | Classification | Basis and evidence |
|---|---|---|
| No admission inside a binding gap's window | invariant | basis: external-constraint; evidence: a booked job (a fixture window, an archive recheck) needs the machine alone for the window, and the 4 December windows were lost when admission ran into them |
| Drain: inside `[drainFrom, startAt)` admit only a run expected to finish by `startAt` | invariant | basis: irreversible-consequence; evidence: a run admitted that crosses `startAt` keeps the machine into the window, and the dispatcher lets a running attempt continue, so the window would be lost with no way to take it back |
| Before the drain, hold a run whose supplied estimate crosses `startAt` | invariant | basis: irreversible-consequence; evidence: the same loss as the drain row, for a run long enough to start before the drain and still cross into the window |
| `main` stays eligible unless the gap holds main | invariant | basis: external-constraint; evidence: holding `main` delays merged work for every author, and the design reserves it to the Chief of Staff's recorded decision attached to the exact record |
| Holding `main` needs a configured Chief session and a basis message different from the approval | invariant | basis: enumerable-domain; evidence: with no Chief session any delivered message, including the booking message itself, would pass the sender check, so the Chief's decision could be stood in for by the booker |
| A row binds only with a delivered booking message from the booking session whose first line is `BOOK <id>` and which names the exact id, machine, window and drain start, and only while the window is the size it was booked at | invariant | basis: enumerable-domain; evidence: the checked facts are a closed set read from the message envelope (resolves, phase, sender session and machine, router override, action line, body tokens); a resolvable id alone was rejected in review because any message id would pass, and a message that only mentions the window (a refusal, a cancellation) was rejected because it decides nothing. The action line is a keyword guarding a structured field the booking helper writes, not an inference about what a message means |
| No booking session configured: no gap binds | invariant | basis: irreversible-consequence; evidence: binding without a named booker would let any delivered message authorize a hold; not binding leaves admission exactly as it is today |
| An approval message that cannot be read or parsed: the row does not bind | invariant | basis: irreversible-consequence; evidence: the same reasoning as an unconfigured booker; the row is listed as ignored with the reason, so the failure is visible |
| An unreadable record admits and reports `recordError` | invariant | basis: irreversible-consequence; evidence: blocking on a corrupt file would stop every verify on the machine with no owner of the file awake, while admitting loses at most the booked window, and the error is shown on the route, on the decision and in the log |
| Overlapping windows on one machine are refused | invariant | basis: enumerable-domain; evidence: two windows that overlap on one machine cannot both have the machine alone |
| Two rows with the same id are both ignored | invariant | basis: enumerable-domain; evidence: an approval names a gap id, so two rows with one id cannot be told apart and neither can be shown to be the approved one |
| A gap ends at `endAt`, or at an earlier `releasedAt` clamped to `endAt` | invariant | basis: external-constraint; evidence: the design rule that a crashed scheduling session cannot hold the queue, and that an early release takes effect at its own time and never extends a window |
| Writes serialized by an exclusive lock file; a held lock refuses the call | invariant | basis: irreversible-consequence; evidence: two short-lived helper processes that interleave a read-modify-write can each report success while one booking or release is lost, and a lost release keeps a machine held; refusing (`record-busy`) is loud and the caller retries |
| A lock older than 5 minutes is cleared once | judgment-candidate | floor: a booking call does one small synchronous file read and write, far under 5 minutes, so an older lock was almost surely left by a crashed call; the clear is logged, a stalled call never removes another call's lock (token check), and the changed-file check still refuses a write based on stale text, so the remaining case (a call stalled more than 5 minutes inside its own write) is best effort; arbiter: the value lives in `PLANNED_GAP_LIMITS.lockStaleMs` and the cost review may change it |
| Two rows whose windows overlap on one machine are both ignored | invariant | basis: enumerable-domain; evidence: booking refuses an overlap, so an overlap in the file means a hand edit or a restored older copy, and neither row can be shown to be current; admitting is the safe direction |
| Longest window 24 hours | judgment-candidate | floor: refused loudly, never cut; a longer need books consecutive windows, each approved; arbiter: the twice-weekly cost review, which also sees the daily alarm; the value lives in `PLANNED_GAP_LIMITS.maxWindowMs` |
| Prune rows ended more than 7 days ago | judgment-candidate | floor: only rows whose window ended a week ago are dropped; the booked, released and pruned events also go to the change log, which holds up to 4 MB (a flood of refused attempts can push older events out, so the log is a help, not a guarantee); two reviews fall inside any 7-day span, so a missed review still leaves one more before a row goes; arbiter: the cost review may change `PLANNED_GAP_LIMITS.pruneAfterMs` |
| Daily alarm above 240 minutes | judgment-candidate | floor: signal only, never refuses, adds no approval; arbiter: the twice-weekly cost review reads the flagged days; the number is the design's stated outlier line |
| 60 minutes for an unknown run length and for a drain with no basis | judgment-candidate | floor: used only when the caller supplies no measured value and is recorded as such (`default-60-minutes`); a supplied estimate always wins, and the hard rule (no run crossing into the window) is applied to it; arbiter: the dispatcher passes its measured median for each PR, and the scheduling session passes a measured `drainFrom` |
| At most 500 rows; a booking past it is refused | judgment-candidate | floor: refusal is loud (returned and logged), never a silent drop; at about one gap per machine per day and 7-day retention the file holds tens of rows, so 500 means something is wrong; arbiter: the cost review may raise `PLANNED_GAP_LIMITS.maxGaps` |
| Text caps: 300 characters for `purpose`, 200 for labels, 80 for the id suffix, 64 for the machine id | judgment-candidate | floor: over-long input is refused with the field named, never cut; ids are used in file names, log lines and message bodies and must stay short enough to read; arbiter: the scheduling session's booking messages show whether a cap bites, and a later change may raise it |
| Log 1 MB times 3 segments, audit tail 512 KB, 200 held-back rows, 100-character echo of malformed rows, 32 days listed per gap | judgment-candidate | floor: these bound what is kept and shown, never what is decided; a held-back read that may be short says so (`heldBackTruncated`), and a 24-hour window spans at most 2 days, so the 32-day list never bites; arbiter: the bounded-accumulation registry entry for each store, which a later change may raise |

## Signal, state and fixed limits

- **Approval message (symbol) and a real booking (state).** The symbol is a message envelope in the message store. The state it claims is that the scheduling session booked this exact window. Corroboration: the delivery phase is written by the messaging layer; the router forces the sender's agent and machine to this agent and this machine and marks an override with `from.requested`, which the check refuses; the body must name the id, machine and window. The session name is the sender's own claim, which is trusted inside the agent's bearer-token boundary (see section 3). Unmeasurable (message missing or unparseable): the row does not bind and is listed as ignored with the reason.
- **Record file (symbol) and booked windows (state).** Unmeasurable (file unreadable): `recordError` on the route and on the decision; admission continues.
- **Held-back rows.** A count of rows the dispatcher wrote, shown as written, with `heldBackTruncated` when the read may have missed some. They are display only and decide nothing.

## Frontloaded Decisions

1. **Approval check at read time, not booking time.** It lets the scheduling session book before its message is delivered, and it catches a hand-edited file. It is cheap to change later: no external surface depends on when the check runs.
2. **Who approves is configuration, not code.** `bookerSession`, `bookerMachine` and `chiefSession` live under `monitoring.localVerify.plannedGaps`, read live. Absent `bookerSession` means no gap binds; absent `chiefSession` means no gap holds `main`. Both fail closed for binding, which leaves admission unchanged.
3. **An unreadable record admits and reports.** Rationale in the decision table.
4. **The record lists gaps for any machine id.** The file sits on the machine where the scheduling session writes it, and each row names its target machine. Admission for a peer is decided by whichever dispatcher reads that file.
5. **Times in the approval body.** The id and machine must match as whole tokens. Times use plain substring matching against the stored form, plus the form without `.000`, because two different ISO times never contain one another.
6. **The route is read-only.** There is no HTTP write path. Booking goes through the store on the machine.
7. **The daily figure counts binding gaps only, per UTC day.** A gap that crosses midnight counts on both days.
8. **The approval states its decision as its first line, `BOOK <id>` or `HOLD-MAIN <id>`.** A row cites one specific message id, and that message must open with what it decides, so a refusal, a question, a cancellation, or a reply quoting an earlier decision lower down never counts, even if a row cites it by mistake. The line is a fixed format the booking helper writes, checked as a guard on structured input, not an inference about what a message means. Cancelling a booking is `release`.

## Open questions

*(none)*

## Multi-machine posture

The record is machine-local: it lives on the machine where the scheduling session writes it, the approval it is checked against lives in that machine's message store, and the route on each machine answers for its own record. Rows name their target machine, so one file can describe gaps on peers.

- machine-local-justification: operator-ratified-exception (the lease-holder-local posture of Local Verify's queue and admission state, ratified in `docs/specs/green-pr-automerge-enforcement.md`, present in the repository at commit ab26b7ca36c1375d855f08c9a6a66e84e2b656e2, and kept by `docs/specs/local-verify-merge-authority.md`; a planned gap is input to that same admission decision on the lease holder)

Unlike the queue, a booking is not derived data that a new holder can rebuild. The stated limits:

- Gaps bind only where the coordinator that reads them runs, so the scheduling session books on the lease holder.
- If the lease moves, the gaps stop binding on the new holder. Admission goes back to today's behaviour, which never blocks work by mistake. The old machine's route still lists the gaps, so the lost booking can be seen and booked again on the new holder.

Copying the record to the new holder is listed under later work. The change log is machine-local for the same reason. No user-facing notice is sent. No generated URL is involved.

## Side effects and risks

- **No behaviour change until the dispatcher calls it.** The route and the store are new. Existing admission code is not edited.
- **Configuration.** One optional block, `monitoring.localVerify.plannedGaps`. No migration is needed: absent means no gap binds.
- **Disk.** One small JSON file, a short-lived lock file beside it during each write, and a rotating log of at most 4 MB.
- **Security.** The route is behind the bearer check and returns gap purposes and PR numbers, which are already visible to anyone holding the token. Message ids are checked with the safe file-id rule before any path is built. The approval check's limits are stated in section 3.

## Tests (both sides of every boundary)

- Unit (`tests/unit/localVerify/PlannedGapStore.test.ts`):
  - booking and sizing: sizing fields stored, size mismatch refused, a window over 24 hours refused and exactly 24 hours allowed, over-long text refused at 301 characters and allowed at 300, overlap refused and adjacent windows allowed, a gap released before its start does not block a replacement, duplicate id refused;
  - writes: atomic write leaves no temp file, a failed rename cleans up, an unreadable record is never overwritten, a write over a record that changed since it was read is refused, a held lock refuses the call and a lock older than 5 minutes is cleared;
  - approval: every failure reason, logged once; a body that names the window but has no `BOOK` line, a conditional action line, a reply quoting the `BOOK` line below its first line, or a body without the drain start does not bind; an edited window size, a drain start moved onto the window start, and two overlapping rows do not bind; the daily alarm compares exact time (240 minutes and 20 seconds alarms); an action line ending in CRLF still counts; a colon before a machine id breaks the token; Chief basis checks, including no Chief session configured, a basis equal to the approval, and a Chief message that names the window without `HOLD-MAIN`; a numeric or local-time start is malformed; a message whose sender the router overrode names no sender;
  - release and prune: release takes effect at its time and is clamped to `endAt`; prune boundary at exactly 7 days;
  - decision boundaries: one minute before and after `drainFrom` with no estimate; a known estimate crossing `startAt` before the drain is held and one ending at `startAt` is not; refused at `startAt`, allowed at `endAt`; a release ends the gap early; a release before start means no drain; `main` unaffected unless `holdsMain`;
  - visibility and daily figures: `recordError` on `list()` and on the decision; one snapshot equals the listed view; duplicate ids; whole-token matching; daily minutes for binding gaps only, the alarm at 240 versus 250 minutes, and days that cross midnight;
  - helpers: the message-store resolver and the held-back row reader, including `truncated` by tail size and by row limit, and `readError` for a log that exists but cannot be read.
- Integration (`tests/integration/local-verify-planned-gaps-route.test.ts`): the route returns 200 with a live gap, its held-back PRs and `heldBackTruncated: false`. Wiring tests check that the route reads the real record and message store and reads the booking session live from `config.json`. Also covered: an unreadable record returns `recordError`, an empty record, and daily rows across midnight.
- E2E (`tests/e2e/local-verify-planned-gaps-alive.test.ts`): on the real AgentServer, 200 with the bearer token and 401 without it; then book a gap, check that the store's own admission answer (`isAdmissionBlocked`, the call the dispatcher will make) blocks a PR run but not `main`, and release early. The dispatcher itself is not exercised here; that proof belongs to the dispatcher change.

## Maturation plan

- **test-agent-live:** the route and the store ship with no configuration; a test agent books a gap with the store (an in-process call) and reads it on the route, with a delivered message from a configured booking session.
- **dev-agent-live:** the development agent sets `monitoring.localVerify.plannedGaps.bookerSession` to its scheduling session, and the first booked window after the dispatcher change lands is the live proof, with its held-back rows read back afterwards.
- **fleet:** inert on fleet agents (no booking session configured, so no gap binds); the route answers with empty lists.
- **graduation criterion:** one booked window on the development agent where the dispatcher held back at least one PR run during the drain or window, the held-back rows read back on the route, and no PR verify run (and no `main` run when the gap holds `main`) was running on the machine at any moment inside the window, read from the run start and finish rows in the Local Verify audit log, so an overrun counts as a miss, not a pass.
- **dark-window:** none: the feature does nothing until a booking session is configured, which is itself the switch.
- **ladder:** not applicable: inert until a booking session is configured, and a revert undoes it

## Work carried outside this change

- **The dispatcher honouring the record** is owned by the throughput owner as a separate change. It rechecks before a local spawn and before a peer reservation, keeps queue order, writes one held-back audit row (`PLANNED_GAP_DEFERRED_EVENT`) per gap, PR and head, and lets running attempts continue. It is reviewed with its owner on Sunday 6 December at 16:00 Pacific. This change exports the function it calls and reads the rows it writes. That change decides whether the store instance moves onto the server context so the dispatcher and the route share one instance.
- **The schedule log entry and the queue-status line for waiting PR owners** belong to the scheduling session's own process and to the dispatcher change respectively.

## Later work (asked for in review, not built here)

Each item was raised by a reviewer, is outside the built scope, and goes to the dispatcher change's review on Sunday 6 December at 16:00 Pacific with its owner:

- copying the record to a new lease holder, so a booking survives a lease move;
- sending the daily alarm to the cost review rather than only showing it on the route;
- a small booking command for the scheduling session, wrapping the in-process call;
- recording who released a gap (release only ever shortens a window, so it carries no approval today);
- checking message-store retention against booking lead time plus window length, so an approval is not removed between booking and the gap's end (booking lead time has no cap today);
- a structured approval field in the message envelope, in place of the first-line format, with each time compared by its role (today each stored time must appear in the message and every time the message names must be one of the row's three, which catches a drain start moved onto the window start but not two times swapped with each other);
- recording each gap's binding state at booking for the 7-day daily report, so a later configuration change cannot remove a past day's minutes;
- skipping the message reads for long-ended rows when the view is built (up to 500 rows read per request today, acceptable for one machine-local reader).

## Left behind

The reviewers' requests that were declined, with the reason, are recorded in the convergence report (`docs/specs/reports/planned-gap-record-convergence.md`).

## Rollback

Revert the commit. The route disappears and the store is no longer called; any `planned-gaps.json` left on disk is ignored. The two registry entries and the awareness entry go with the revert. No data migration and no agent state repair are needed.
