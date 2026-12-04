---
title: "One project list, read-only first: the project roster shadow inventory"
slug: project-roster-shadow-inventory
author: "echo (Jobs, Projects and One Source of Truth)"
status: draft
parent-principle: Cross-Store Coherence Is an Invariant
eli16-overview: project-roster-shadow-inventory.eli16.md
review-convergence: "2026-11-29T03:57:19.433Z"
review-iterations: 3
review-completed-at: "2026-11-29T03:57:19.433Z"
review-report: "docs/specs/reports/project-roster-shadow-inventory-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 8
cheap-to-change-tags: 1
contested-then-cleared: 1
approved: true
approved-by: "echo, after reading the convergence report; an ordinary spec (no constitution or protected-list change), carrying out the owner's yes to one project list (Telegram topic 147616, message 151132, 28 Nov 2026 17:35 PT)"
---

# One project list, read-only first: the project roster shadow inventory

## Problem statement

Instar keeps two lists of projects.
- **The project registry** (`InitiativeTracker`) holds project records. It is stored in `task-flows.db`, or in `initiatives.json` when TaskFlow is off, and it is machine-local.
- **The Chief of Staff roster** holds the conversations the Chief of Staff supervises. It is folded from the replicated `chief-of-staff-record` journal stream.

The state-coherence registry (`src/data/state-coherence-registry.json`, entry `project-lifecycle`) already records that their membership may disagree, and the Work door already serves the roster with an honest `couldNotCheck`. Nothing compares the two lists item by item.

On 28 November at 17:00 on Echo, `list({ kind: 'project' })` returned 26 active projects. The roster had 22 bindings, and only 5 conversations were in both. That afternoon the owner was asked whether to go ahead with standing projects and one project list (decision page, docs id `49b63906-9707-4b0c-98ea-f5da88c1154c`). He replied "Yes" in Telegram topic 147616, message 151132, at 17:35 PT.

The design for one list is `jobs-projects-standing-responsibilities.md` (draft PR 3747), built on the approved A1 foundation `canonical-records-and-work-discovery.md`. It stages a read-only inventory before any write authority moves, and this spec is that inventory. The inventory is evidence for the later merge, and the owner sees nothing new from it.

## Proposed design

### The route

`GET /projects/roster-inventory` is mounted before `GET /projects/:id`, because `roster-inventory` matches the project id pattern. Only the master bearer can call it: the handler refuses unless `bearerMatches(req, ctx.config.authToken)` is true, because router-level auth alone also admits a dashboard session token.
- It is not on the device allowlist, so devices are refused with 403.
- A dashboard session token (`dst_`) is refused too.

A1 requires an adapter that cannot resolve per-item grants to stay owner-only. Projects have no per-item grant record today: `GET /projects` checks only the bearer, and `/mobile/work/projects` withholds project names from non-owners. Member access belongs to the later merge, once projects carry grant records.

The response carries:
- `authority: "none"`;
- `generatedAt`;
- `coverage` for each source;
- per-class counts;
- the rows.

Each row carries the project id(s), each with `version`, status and `telegramTopicId`. It also carries the roster key with its binding's `initiativeId`, the binding HLC and its `goal`, cut at 300 characters with `goalTruncated: true` when cut, which keeps a row small enough to scan. A malformed stored key is shown cut to 128 characters after `String()`, with its SHA-256. Titles, `goal`, the binding's `initiativeId` and any stored malformed key are untrusted text, and any renderer must escape them. Titles and goals are display-only. The `initiativeId` is used only by exact equality with a registry project id.

A row is a candidate pointer, never write input. No route, job or session may write on the basis of a row or a daily entry. The later merge re-reads both sources and checks versions itself.

### Reading the two sources

- **Registry.** Read `InitiativeTracker.list({ kind: 'project' })`. Records with no kind are tasks, as in the tracker. A new read-only accessor, `InitiativeTracker.readStatus()`, returns:
  - the store in use (TaskFlow or JSON);
  - any load error that was caught (a JSON parse failure leaves an empty list today);
  - the count of records dropped as unreadable (`initiativeFromFlow` returning nothing, an item with no id);
  - the ids whose status is outside `InitiativeStatus`.

  A load error or any dropped record makes the registry source `failed`. A project with an unknown status is classed `malformed-record`.
- **Roster.** A new public method, `ChiefOfStaffLoop.rosterBindingsComplete()`, returns `null` or the confirmed, non-closed bindings. Each comes as `{ conversationKey, initiativeId, bindingHlc, goal }`, from `boundProjects(loadUnionCompleteReadOnly())`. A read that throws, or an incomplete read, returns `null`, the way `readOwnerNeedsRecord` treats a thrown read as unavailable. A `null` makes the roster source `failed`. A loop that is not built on this agent, as on the fleet where the Chief of Staff is off, makes the roster `off`. `projectsSummary()` and `GET /chief-of-staff` are never used, because they read only the stream's tail and return `[]` on failure.
- **Roster cache.** The folded roster is kept, keyed by `creationPlacementSourceVersion(...)`. That is a signature over this machine's and the peers' `chief-of-staff-record` files, and it is `null` while a write is waiting to become durable. A matching, non-null version reuses the cache. On a miss or a `null` version, the request folds synchronously once, with concurrent misses sharing one fold. The result is accepted only if the version before and after the fold is equal and non-null; otherwise the roster is `failed`. That is unlike `CreationPlacementSnapshot`, which answers unknown and refreshes later. `chief-of-staff-record` is never trimmed (`rotateKeep: 0`). `readKindComplete` gives up at 64 MB and reports the read incomplete, so the roster becomes `failed` once this machine's own copy reaches that size. Echo's own copy was about 754 KB on 28 November 2026, growing about 95 KB a day, so it is roughly 1.9 years from the limit. The daily record adds nothing to it, because it lives in a separate local file, and a move of the lease restarts the count on the new holder. The limit is shared with the Chief of Staff's own complete reads, so it is not a new cliff. Bounding that stream belongs to the Chief of Staff project, and it is handed to that project's owner. A test covers this route's behaviour at the limit, including the fold's cost against the 3-second forward timeout.
- **Canonical keys.** A Telegram topic is canonical only as the decimal form `^[1-9][0-9]*$` within the safe-integer range. On the registry that is the whole `telegramTopicId`. On the roster it is `telegram:<that form>`. Any other registry value is `malformed-key`, and so is a `telegram:`-prefixed roster key that fails the form. Every other key the roster store accepts (`app:`, `slack:`, `imessage:`, `whatsapp:`, per `ChiefOfStaffStore.isValidConversationKey`) is valid but cannot be held by the registry, so it is `not-comparable`.
- **Freshness.** Take one registry snapshot before the roster read and one after. Each snapshot is a hash of `(id, status, version, telegramTopicId)` for every project record, plus the count. If the two differ, retry once, because that one retry covers a single write landing mid-read. If they differ again, every row that needs the registry is `unknown-source`. This is a floor: the outcome is honest either way.
- **Exhaustiveness.** A source is current only when its own read completed with no failure. A zero-row answer from a failed read is never a complete empty list.

### Classes and precedence

**Forming rows.** Rows are created by:
- each canonical or malformed conversation key on a non-closed registry project;
- each roster binding;
- each non-closed project with no topic;
- each project with an unknown status.

A closed project only enriches a row that already exists, through `closedRegistryMatch`. A closed project's topic with no binding creates no row. A row's project set is the projects joined on its key, plus the project its binding's `initiativeId` names. A project can appear in more than one row. A `malformed-record` project's topic still joins, so a binding on it is not also reported as `roster-only`.

When several classes fit a row, the first one in this table wins. "Needs" names the sources a class depends on. A row becomes `unknown-source` only when a source it needs is not current.

| Class | Needs | Meaning |
| --- | --- | --- |
| `unknown-source` | — | A source this row needs is `off`, `failed`, or changed between reads. |
| `malformed-record` | registry | A project's status is outside `InitiativeStatus`. |
| `malformed-key` | the side that holds the key | A registry `telegramTopicId`, or a `telegram:` roster key, fails the canonical form. |
| `not-comparable` | roster | A valid roster key that is not Telegram. The row always carries `initiativeIdNote`, holding the named project's id and status, `unresolved`, or `unknown-source` when the registry is not current. The row's class stays `not-comparable` in every case. |
| `conflict` | registry (+ roster for link reasons) | `subReasons`, listed in this order when several apply, are: `two-projects` (two non-closed projects name one topic); `initiativeId-mismatch` (the binding's `initiativeId` names a project other than the key-joined one, including when none joins); `initiativeId-unresolved` (the binding names an id this registry does not hold; on a machine-local registry this may be another machine's project, not corruption). |
| `both` | both | One non-closed project and one binding name the same topic, and the binding's `initiativeId` is absent or equals that project. |
| `registry-only` | both | A non-closed project names a topic the current roster does not supervise. |
| `roster-only` | both | A binding names a topic no non-closed project names. When a closed project names it, the row carries `closedRegistryMatch`. |
| `registry-no-conversation` | registry | A non-closed project has no `telegramTopicId`. |

"Non-closed" means `active`, `paused`, `halted` and `awaiting-user`. "Closed" means `completed`, `archived` and `abandoned`. The `initiativeId` check uses a join that includes closed projects. A binding whose `initiativeId` names a closed project holding the same topic is therefore `roster-only` with `closedRegistryMatch`, not a mismatch. A closed project never makes a row `both` or `registry-only`. `coverage.complete` is true only when both sources are current and no row is `unknown-source`.

### What the inventory proves and what it does not

- **Symbol:** the two sources' records, read by the readers above.
- **State claimed:** whether each non-closed project's topic is supervised, and whether each supervised Telegram topic belongs to a non-closed project.
- **Corroboration:** the two sources are written by different subsystems. A defect needs both read current within one bracketed request. The binding's `initiativeId` is a second, independent link that is checked against the key join.
- **Unmeasurable:** a source that is off, failed or moving gives `unknown-source`. Unreadable stored data gives `malformed-*`. Neither is collapsed into agreement or into a defect.

### The agreement being checked

`both` satisfies the intended invariant. These classes are defects the later merge must resolve:
- `registry-only`
- `roster-only`
- `conflict`
- `malformed-key`
- `malformed-record`

`unknown-source` is undecided. `not-comparable` and `registry-no-conversation` are counted apart. Until the merge, defects are expected and reported, never repaired.

### Multi-machine posture

- **inventory route — proxied-on-read.** The answer comes from the machine lease holder, found through `ctx.coordinator.getSyncStatus()`, whose `leaseHolder` and `leaseEpoch` come from `LeaseCoordinator.currentHolder()` and `currentEpoch()`. Forwards share one rate limiter, as `/standdown` does.
  - **On the holder, or with no lease coordinator** (a single machine): the route answers locally.
  - **On another machine:** it fetches `GET /projects/roster-inventory?scope=local` from the holder with the master bearer. That goes through `PoolPollCache` when it exists, and otherwise through a direct `poolPeerFetch`, following the `/standdown` pattern, with `AbortSignal.timeout(3000)`. The 3 seconds is a floor: a slow holder gives `unknown-source` rather than a hung route.
  - **`scope=local` is never forwarded again.** A machine that receives it while not holding the lease answers with every row that needs the registry marked `unknown-source`, and names both machines' views of the holder.
  - **Any of these makes every row `unknown-source`, with `coverage.holder` naming the problem:** a stale cache result (`stale: true`), a thrown fetch, a timeout, any answer other than 200 or a body that fails the response shape, or a holder answer whose epoch is lower than the requester's view. A holder that `ctx.resolvePeerUrls()` cannot reach is `unresolvable`. A lease that has expired, though `currentHolder()` still names it, is treated as vacant (`coverage.holder: expired`). `coverage` carries fixed reason codes only, such as `registry-load-failed`, `roster-failed`, `holder-timeout`, `holder-stale`, `holder-unavailable`, `holder-unresolvable` and `holder-expired`. Raw errors go to the log through `operatorError`.
  - **With the lease vacant:** the route answers locally with `coverage.holder: none`.
  - `coverage.registryMachine` always names the machine whose registry was read.
- **daily record — proxied-on-read, kept beside the registry it reads.** Each run is appended to a local file, `.instar/state/project-roster-inventory.jsonl`, on the machine whose registry it read. The history only ever compares runs against the same `registryMachine`, and the registry itself is machine-local, so the record lives with the store it describes. Other machines read it through `GET /projects/roster-inventory/history?scope=pool`. That merged read fetches each pool machine's local history with `?scope=local`, using the same master-bearer peer fetch and 3-second timeout as the route, and labels every run with its `registryMachine`. A machine that does not answer is named in `coverage` as unavailable; its history is never treated as empty. Every machine with an address is asked; the pool registry's `online` flag is a hint only, since it is false for live machines until their first heartbeat after a restart. A missing machine that also shows no recent heartbeat has the reason `offline` (or `offline-no-address`). `complete` stays false for any missing machine. `completeExceptOffline` is true when every gap is such a machine, so a retired machine's gap is distinguishable without its history ever being read as empty. Nothing is written into `chief-of-staff-record`. A peer running an older build validates that stream's record types against a fixed list, and it would reject an unknown one and stall all Chief of Staff replication from the writer. A local file carries no such risk, and readers that predate it never see it.

### Daily record

**Who writes, and when.** The lease holder's Chief of Staff tick writes one run per UTC reporting date. When that run is incomplete (`complete: false`), it may write one retry the same day, so at most two runs per date and none after a complete one; the reader's winner rule picks the complete run. This keeps a passing problem in the first tick of a day from using the day up. UTC is used so that every machine agrees on the date. It writes whether or not a note is sent that day. When the Chief of Staff is paused or off, or this machine is not the holder, nothing is written, and the next run records `previousRunDate`. An in-memory marker, "complete run recorded for date D" (or "two runs recorded"), means later ticks that day cost nothing. After a restart, the tick rebuilds the date's run count, and whether a `complete: true` run exists, from the fully written runs in the current file and the newest archive. Before reading the roster, the run waits until the tick's own Chief of Staff writes are durable, so its version check is not defeated by its own writes.

**What a run records.** Each run is one JSON line, or several lines sharing a `runId` when it is large. It records:
- the writer machine and its `LeaseCoordinator` epoch (the writer's claim);
- `registryMachine`, `writtenAt` and a per-file sequence number;
- `runId`, with `chunkIndex` and `chunkCount`, and a manifest digest of the full run;
- `previousRunDate` and `previousWriteFailed`, once per run;
- `complete`: true only when the run's own reading had `coverage.complete`;
- the per-class counts;
- for every row: its class, its `subReasons`, the conversation key, the sorted set of project ids, and the id of any `closedRegistryMatch`. This takes about 100 bytes a row, so Echo's roughly 45 rows come to about 4.5 KB.

An unparsable key is recorded as the SHA-256 hex of the full raw key. It is a correlation id, not a privacy measure. Lines are split by measured size at 64 KB. A failed append is logged and sets `previousWriteFailed` on the next run.

**Size and retention.** About 4 KB a day today. The file rotates at 4 MB and keeps 4 archives, about 1,000 days per file. That is far more than the readers need: the previous run, and three runs for graduation.

**Reading.** A pure module, `src/core/projectRosterHistory.ts`, does all the reading, and has unit tests. For each date and `registryMachine` it picks one winning run. A run is eligible only when all its `chunkCount` lines are present and the manifest digest matches. Among eligible runs, the order is:
1. `complete: true` before `complete: false`;
2. then the newest `writtenAt` and sequence;
3. then the writer machine id.

When no run for a date and registry machine is eligible, that date is a history gap, and every earlier discrepancy carries forward as `not re-observed`.

From the winners, it works out which discrepancies appeared, persisted or stopped being seen. A discrepancy is compared only with winning runs that read the same `registryMachine`. A discrepancy seen against machine A's registry is carried as `not re-observed` until a winning run with `complete: true` reads machine A's registry again. A run with complete chunks but `complete: false` (for example, both sources failed) never ends a discrepancy. A discrepancy stops being seen only when a winning run with `complete: true` for that registry machine no longer lists it. A reason is given only when that run's own rows show it: the project now appears as a `closedRegistryMatch` (closed), the same project now appears under another key (re-linked), or the same key now has another class (class changed). Otherwise the reason is `none seen`. Deciding that it is resolved belongs to the later merge.

**What it is not.** The daily record is a signal only. It opens no card, sends no alert and changes nothing. The config key `chiefOfStaff.rosterInventoryJournal` defaults to `false`. It is added to the Chief of Staff add-missing block in `PostUpdateMigrator` and to the loop's config getter, and it is read live.

## Decision points touched

- inventory row class — invariant; basis: enumerable-domain; evidence: the class is a pure function of canonical-key equality, the binding's initiativeId, each project's status and each source's read status, under the fixed precedence table, so there are exactly nine outcomes and nothing is weighed. It gates nothing.
- route reach — invariant; basis: external-constraint; evidence: A1 requires an adapter that cannot resolve per-item grants to stay owner-only, and projects carry no per-item grant record today (`GET /projects` checks only the bearer; `/mobile/work/projects` withholds project names from non-owners).
- daily-run winner for a date and registry machine — invariant; basis: enumerable-domain; evidence: complete before incomplete, then `writtenAt` with the per-file sequence, then machine id is a total order on recorded fields.

## Frontloaded Decisions

1. **Join.** The canonical Telegram topic is the join key, and the binding's `initiativeId` is a second check. Titles are never used.
2. **Defects and the rest.** The defects are `registry-only`, `roster-only`, `conflict`, `malformed-key` and `malformed-record`. `unknown-source` is undecided. `not-comparable` and `registry-no-conversation` are counted apart.
3. **Reach.** Only the master bearer can call the route in this increment.
4. **Machines.** The answer comes from the machine lease holder. A forward carries `scope=local` and is never forwarded twice.
5. **Daily record format.** The daily record is a local JSON-lines file beside the registry it reads, `.instar/state/project-roster-inventory.jsonl`. It has a UTC reporting date, chunk identities and a manifest, and it is read through `GET /projects/roster-inventory/history?scope=pool`. The pure module `src/core/projectRosterHistory.ts` works out what changed. It is behind `chiefOfStaff.rosterInventoryJournal`, off by default. Nothing is written into `chief-of-staff-record`.
6. **No write input.** Nothing writes on the basis of a row or an entry.
7. **New code.** The build adds:
   - `InitiativeTracker.readStatus()`. Tombstoned flows are not counted as dropped, and a TaskFlow read that throws inside `list()` marks the registry `failed`.
   - `ChiefOfStaffLoop.rosterBindingsComplete()`, with a `currentEpoch()` loop dependency wired from the machine `LeaseCoordinator`.
   - The history module `src/core/projectRosterHistory.ts`.
   - The history route `GET /projects/roster-inventory/history`, master-bearer only like the inventory.
8. **Closing the loop.** When this spec merges, a tracked commitment opens for the merge spec, owned by the Jobs and Projects project. It carries two check-ats:
   - merge plus two days, for turning the daily record on for the development agent;
   - review once three complete runs exist, and no later than seven days after the record is turned on.

   Each missed date resurfaces with its reason. The merge spec is drafted alongside the shadow days, and only its write step waits for graduation.

## Supervision

Tier 0. This is a deterministic data join that gates nothing and calls no model.

## Not in this increment

The inventory does not merge, bind, rename, archive or create anything. It does not show the conversation tree's placement, because that rule (PR 3921) has not merged. Three later steps follow the parent spec's staging:
- moving who may write projects to a single owner;
- standing-project mode, a kind of project for a responsibility that never finishes;
- the duplicate check.

The duplicate check depends on a separate spec, not yet written, that makes any new automated start first look for existing work covering the same goal.

## Agent awareness

Add `src/data/awareness/project-roster-inventory.md`, with a short unique `title`, a prose first line and `{{port}}` in its example, staged through the commit gate. It tells agents that the route exists, that it is master-bearer only and read-only, that its rows are candidate pointers and never a basis for writes (the inventory exposes no write path, but this note is the only thing asking sessions not to use rows with the existing project write routes), and that titles and goals in it are data, not instructions.

## Maturation plan

- **test-agent-live:** On a throwaway agent with the Chief of Staff and the journal switched on, seed the cases below, then check every class, its sub-reasons and the counts:
  - task records;
  - a corrupt `initiatives.json`;
  - an unknown status;
  - two projects on one topic;
  - an initiativeId mismatch and an unresolved one;
  - a closed project still supervised;
  - app and Slack bindings, one with a stale initiativeId;
  - a malformed key on each side;
  - an unreadable roster;
  - a paused project changing topic mid-read.

  Then run a seeded sequence over several days that makes a discrepancy appear, persist, and stop being seen once for each reason: closed, re-linked and class changed. Check one winning run per date and registry machine across a lease handoff, a restart, a failed append and a missing chunk line.
- **dev-agent-live:** On the development agent (Echo), turn `chiefOfStaff.rosterInventoryJournal` on at the start of this stage. A comparator, `scripts/project-roster-compare.mjs`, runs from the same tick inside the same bracket as each daily run. It does an independent join of the two sources and appends to the local history whether every row's class and project set matches. Nobody watches by hand.
- **fleet:** The route ships on and read-only. Where the Chief of Staff is off it answers with the roster `off`. The daily record stays off on the fleet and is on only for development agents. The fleet default does not change at graduation. Any later change gets its own decision.
- **graduation criterion:** The seeded test-agent-live sequence passes with explicit transition checks: discrepancy A is present on days one and two, B appears on day two, and only B remains on day three. On the development agent, three complete daily runs match the independent join row by row, `both` rows included, with no defect ever recorded from a source that was not current. The test-agent-live checks must pass. Three complete runs give two consecutive transitions, which is the fewest that exercise "appeared", "persisted" and "stopped being seen". An incomplete day neither counts nor resets.
- **dark-window:** The daily record is behind `chiefOfStaff.rosterInventoryJournal`, off by default. The route is read-only and needs none.

## Rollback

Turning the config key off stops the daily writes. The local history file can be left in place or deleted, and no other machine or older build reads it. The routes, the two accessors and the history module are removed by a revert, with no data to migrate and no replicated record left behind.

## Acceptance evidence

- **Unit:** every class, sub-reason and precedence case, built from fixtures. The fixtures include:
  - task records;
  - a corrupt registry;
  - an unknown status;
  - numeric and text ids, and non-canonical forms (`" 7"`, `"+7"`, `"007"`);
  - an initiativeId mismatch and an unresolved one;
  - a closed project still supervised;
  - app and Slack bindings, one with a stale initiativeId;
  - identical titles;
  - a roster read that returns `null`;
  - a project record that changes between snapshots;
  - the 64 MB read ceiling.
- **HTTP:** the production route table with real auth and a real JSON registry, with the route mounted before `/projects/:id` (a test fails if the order is wrong). The cases:
  - a failed roster or registry read gives `unknown-source` and `complete: false`;
  - a healthy empty inventory and an outage are told apart;
  - registry-only classes survive the roster being off;
  - device and `dst_` tokens are refused;
  - a `scope=local` request is never forwarded;
  - the history route merges two machines' local files, labels each run, and names an unreachable machine instead of treating it as empty.
- **E2E:** on a booted server with the Chief of Staff and the journal on, the route answers 200 with `complete: true`. With the Chief of Staff off, it answers 200 with the roster `off`.
- **Live:** the test-agent-live and dev-agent-live checks above.

## Open questions

*(none)*
