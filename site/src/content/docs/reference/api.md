---
title: API Endpoints
description: Complete REST API reference for the Instar server.
---

The Instar server exposes a REST API on `localhost:4040` (configurable). For agent requests, send the `Authorization: Bearer TOKEN` header. The health check is public. Some routes require an owner or a signed device, as described below.

## Health & Status

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check (public, no auth). Without a token it returns basic status and uptime; with a valid token it adds version, session count, scheduler status and memory usage |
| GET | `/status` | Running sessions + scheduler status |

## Diagnosing slow apps

Start with the action the person noticed. If opening a chat felt slow, compare the app’s timing for `openChat` with server waits over the same hours. The two measurements cover different parts of the action. Subtracting their percentiles cannot tell you how much time the network took.

| Request | What to look for |
| --- | --- |
| `GET /mobile/performance` | An owner device or the full agent key can read local app timings. Set `hours` to an integer from 1 to 720. The default is 48. The reported percentiles are count-weighted averages of the devices’ percentiles. |
| `POST /mobile/performance` | A signed device sends `platform`, `version`, `build`, a UTC `hour` and up to 64 `samples`. Each sample includes `moment`, `count`, `p50Ms`, `p95Ms` and `maxMs`. MobilePerformance replaces an earlier sample for the same device, hour, release and moment. |
| `GET /monitoring/app-waits` | Use the full agent key. AppWaitRecord groups server waits by route and caller type. The default window is 24 hours. Use `?hours=48&by=hour` to compare hourly results with the app. Uploads, downloads and streams are counted separately. |
| `GET /monitoring/sleep-wake` | Check for a sleep or wake event near the delay. Supply `sinceMs` to narrow the window. |
| `GET /sleep` | Read the sleep controller’s current state. A 503 response means the controller is unavailable. |
| `GET /sessions/dashboard-input-status` | Check whether the live dashboard connection is running and inspect its input delivery statistics. |
| `GET /desktop/diagnostics` | Read local desktop diagnostics without changing permissions. |
| `GET /desktop/locked/status` | Check whether locked-screen access is available and inspect its current state. |

## Finding out why work is waiting

Check available capacity before starting another copy of a job. A request to run a remote job can succeed while the job is still waiting.

| Request | What it tells you |
| --- | --- |
| `GET /work-admission` | Inspect admission decisions under load and session priority when available. |
| `GET /overload-shed` | Check whether the server is shedding work under load. A 503 response means this feature is off. |
| `GET /spawn-limiter` | Compare available places with waiting processes and see how many interactive and background processes hold places. |
| `GET /test-runner-limiter` | Inspect the test runner limits and whose turn it is to run a suite. This does not report test results. |
| `GET /sessions/boot-census` | Review the sessions that BootSessionCensus found at startup. Check for an `unavailable` reason before treating an empty result as evidence. |
| `GET /standdown` | Check whether duplicate sessions are being asked to stand down and whether the policy is in dry-run mode. |
| `GET /self-action-governor` | Check the current policy for the agent’s own actions, including the emergency disable setting. |
| `GET /jobs/:slug/job-mode` | Look up the scheduler’s operating mode for one job. An unknown job returns 404. |
| `POST /jobs/:slug/remote-action` | Send only `machineId` and `action`. Choose `run`, `enable` or `disable`. For a run, a 202 response distinguishes `triggered` from `queued`. Neither confirms completion. |
| `GET /jobs/coverage-snapshot` | Read the local job catalogue snapshot. Supply a `nonce` of 64 lowercase hexadecimal characters. |

## Checking projects and commitments

On installations with project metrics, the owner and agent can read measurements already collected. Opening a report does not start a measurement. If the server returns `measured-on-another-machine`, open the report on the machine that collects the data.

| Request | What it tells you |
| --- | --- |
| `GET /work/projects/metrics` | Read the project overview from ProjectMetricsService. |
| `GET /work/projects/:key/metrics` | Read one project’s measurements. An unknown project key returns 404. |
| `GET /projects/roster-inventory` | Compare registered projects with roster entries. Use the master bearer token and inspect coverage before interpreting missing entries. |
| `GET /projects/roster-inventory/history` | Read roster history with the master bearer token. Check whether all machines contributed before drawing conclusions from a gap. |
| `GET /commitments/review/queue` | Use `?peek=1` to preview the review queue. For a regular request, set a positive integer `limit` to bound the result. |
| `GET /commitments/check-in-reminder` | Identify pending reminders and review earlier attempts for commitments with a check-in date. |
| `GET /commitments/escalation-metrics` | Check whether escalation is enabled and how many escalations are in progress. |

## Tracing messages and attachments

| Request | What it tells you |
| --- | --- |
| `GET /telegram/system-topics` | Find the system topic IDs and whether this server holds the lease. |
| `GET /topic-creation-provenance/:topicId` | Look up how a topic was created. Supply a positive integer topic ID. |
| `GET /messaging/advisory-log` | Read recent outbound advisories. The default is 50 entries and the maximum is 500. |
| `GET /attention/lifecycle` | Inspect how Telegram attention requests are being tracked. |
| `GET /conversation-media/status` | Check whether mobile media is enabled and read media statistics. |
| `GET /transcript-copies` | Inspect copied transcript ranges, withheld row counts and completeness before relying on a copy. |
| `GET /pool/signed-reads` | Check which kinds of reads each peer has answered with a signature. |
| `GET /threadline/threads/:id/receipts` | With owner authentication, look up delivery receipts for one thread. |
| `GET /permissions/ambient-stats` | Check whether the Slack ambient gate is attached before interpreting its statistics. |
| `GET /permissions/baselines` | Use `slackUserId` to retrieve one relationship baseline. A missing profile returns `null`. |

## Checking provider selection and usage

| Request | What it tells you |
| --- | --- |
| `GET /providers/registry` | List the registered adapters and check whether a routing policy is installed. |
| `GET /intelligence/routing` | Inspect the default framework and the choices IntelligenceRouter makes for internal calls. Interactive sessions have separate settings. |
| `GET /intelligence/routing/chains` | Add `?trace=componentName` to inspect one component’s routing chain. Unknown components return 404. |
| `GET /voice-transcription` | Check the current transcription provider with a fresh lookup. |
| `GET /tokens/codex-sessions` | Read session usage from the token ledger. The default limit is 50 sessions. |
| `GET /codex/usage` | Check whether current usage is available before displaying a value. |
| `GET /internal-gemini/tier` | Read the last recorded tier. A null result means no reading is available. |
| `GET /internal-gemini/day-count` | Read the daily count. If the source cannot be read, the server returns 503. |

## Looking up a session or a report

| Request | What to check |
| --- | --- |
| `GET /sessions/:name/transcript` | Read a session transcript as the owner. Device requests receive 403. Use `limit` to request a page and `before` to read earlier entries. |
| `GET /feedback/:id` | Look up a receipt by report number. A 404 means this machine did not find it. A 503 can mean the server could not read incoming reports. |
| `GET /team/people` | List reachable people locally. Add `?scope=pool` to include results from other machines. |
| `GET /permissions/users` | Find users with a Slack ID and see their names and organizational roles. Users without a Slack ID are omitted. |
| `GET /browser/state` | Check what browser support is available on this installation. |
| `GET /doorways` | Read the registry of entry points and model knowledge. A 503 distinguishes a missing source manifest from one the server cannot parse. |
| `GET /mentor/status` | Check the mentor runner. If no runner is available, the server returns 503. |
| `GET /insights/status` | Check whether dashboard insights are enabled, whether a model is available and how many pages have cached results. |
| `GET /insights/:page` | Request the insight for one dashboard page. An unknown page returns 404. An unavailable insight engine returns 503. |

## Checking machines after an update

Start with the version that the running process reports. If machines disagree about a session, check readiness and identity before investigating replicated data.

| Request | What to check |
| --- | --- |
| `GET /updates/running-version` | Read the local process version, which can be `null`. Supply `machineId` to ask a peer. An unknown or refused peer returns 404. |
| `GET /mobile/machine-care` | From an owner phone, inspect maintenance status across the pool, including restart activity where available. |
| `GET /machines/ssh-health` | Check mutual SSH health and server recovery status. If mutual SSH is disabled, the 503 response still includes `serverDownRecovery`. |
| `GET /session-pool/readiness` | Check whether the pool is ready. A server without active pool readiness data returns its single-machine defaults. |
| `POST /session-pool/rebalance-proof` | **Starts a real move.** Supply an approved test topic number in `topic` and the destination in `to`. A 202 response gives a `runId` to track. A 409 indicates a refusal, for example when this machine does not own the topic. A 503 means the feature is unavailable. |
| `GET /session-pool/rebalance-proof/:runId` | Look up a rebalance run on the machine that recorded it. A 404 means this machine has no such run. |
| `GET /pool/poller-count` | Compare the polling verdict with each machine’s `online` and `pollingActive` flags. Check `enabled` before interpreting an empty list. |
| `GET /pool/machine-coherence` | Inspect the machine coherence monitor. A 503 means the monitor is unavailable. |
| `GET /pool/failover-gap` | Check the detector for a pool that depends on a single machine. A disabled detector returns 503. |
| `GET /pool/missing-login` | Inspect the monitor for missing login sessions. A disabled monitor returns 503. |
| `GET /identity-changes` | Read local machine identity changes. Add `?scope=pool` for peer reports. The peer list can be empty if the read fails. |
| `GET /agent-identity/audit` | Read the agent identity audit locally or use `?scope=pool`. Filter by `since`. The default limit is 200 entries and the maximum is 2,000. |
| `GET /state/reconcile` | Read the status of replicated data reconciliation. This request does not start a reconciliation. |
| `GET /state/conflicts` | Inspect open conflicts and the conflict store’s loss counter. |
| `GET /state/quarantine` | Check which origins were dropped, the health of that list and the conflict loss counter. A missing origin registry can yield an empty list with `droppedOriginsHealth` set to `null`. |

## Reviewing past decisions and failures

| Request | What to check |
| --- | --- |
| `GET /completion-claim/stats` | Check how many turns the local verifier classified. The response includes `classified-completion-claims`. |
| `GET /completion-claim/failures` | Inspect local failure records, daily totals and whether the verifier only observes. The default limit is 100 records and the maximum is 500. |
| `GET /corrections` | List corrections locally or use `?scope=pool`. Filter by `since` and `before`. The default limit is 100 and the maximum is 1,000. |
| `GET /corrections/:id` | Read a correction by ID. Access to the record alone does not grant access to the original messages. |
| `POST /corrections` | **Records a correction from the agent.** Send the `X-Instar-Request: 1` header, a nonempty `learning` and a `kind` of `infra-gap`, `user-preference` or `noise`. A successful write returns 201. |
| `GET /corrections/:id/failure-episodes` | Read up to three failures for one correction. To request older episodes, pass a non-null `nextBeforeVersion` back as `beforeVersion`. |
| `DELETE /preferences/:key` | **Removes a learned preference.** Use the URL-encoded `dedupeKey` from `GET /preferences`. Future conversations no longer load it. Current conversations and the correction history keep their copies. The removal reaches only computers that share preferences. |
| `GET /evolution/retention` | Review retention across machines and check `complete` for missing replies. Use `?scope=local` to read only this machine. |
| `GET /evolution/archive` | Page through archived records with `offset` and `limit` (1–50). Filter by `kind` using `proposals`, `learnings`, `gaps` or `actions`. |
| `GET /evolution/actions/archive` | Read the list of archived actions and its count in one response. |
| `GET /gemini/capacity` | Check whether the monitor for prolonged Gemini capacity limits is enabled and inspect its current status. |

## Machine Maintenance (Development Agent)

These authenticated reads are watch-only when machine maintenance is enabled on a development agent. They return 503 while the feature is dark; reading them cannot restart the machine, stop work, or close a browser.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/machine-maintenance` | Uptime, next possible window, safety holds, a recorded paper rehearsal, and which agent-owned browsers a dry-run sweep would keep or close |
| GET | `/machine-maintenance/lock-state` | The Mac's lock reading with the underlying signals and reason; `unknown` is not treated as locked, and Linux is `not-applicable` |

## Remote Desktop

The dashboard uses these authenticated endpoints after the operator enters the existing dashboard PIN. The [Remote Desktop guide](/guides/remote-desktop/) explains target readiness, the Mac permissions, mobile controls, and revocation. A stream ticket is short lived and scoped to one target and controller.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/desktop/availability` | Report whether this installation can offer desktop access |
| GET | `/desktop/targets` | List installed machine targets and readiness |
| POST | `/desktop/requests` | Request access to one target under the operator's dashboard session |
| GET | `/desktop/requests/:id` | Read the request and grant state |
| POST | `/desktop/requests/:id/resume` | Resume a disconnected stream while its grant remains valid |
| GET | `/desktop/requests/:id/cursor` | Read pointer position for viewer feedback |
| POST | `/desktop/requests/:id/ticket` | Issue a short-lived ticket for the encrypted stream |
| POST | `/desktop/requests/:id/revoke` | Revoke the grant and end screen capture and input |

## Sessions

| Method | Path | Description |
|--------|------|-------------|
| GET | `/sessions` | List active sessions. Add `?include=all` to include finished ones, or filter by `?status=` |
| GET | `/sessions/tmux` | List all tmux sessions |
| GET | `/sessions/:name/output` | Capture session output (`?lines=100`) |
| POST | `/sessions/:name/input` | Send text to a session |
| POST | `/sessions/spawn` | Spawn a new session (rate limited). Body: `name`, `prompt`, `model?`, `jobSlug?` |
| DELETE | `/sessions/:id` | Kill a session |
| GET | `/orphaned-work` | Worktrees holding uncommitted work whose owning session died (the `OrphanedWorkSentinel` findings). 503 when the feature is dark, 200 when live |

## Jobs

| Method | Path | Description |
|--------|------|-------------|
| GET | `/jobs` | List jobs + queue (includes `hasUserFork` per job) |
| POST | `/jobs/:slug/trigger` | Manually trigger a job |
| POST | `/jobs/:slug/save` | Save a job's frontmatter + body (atomic two-rename commit; `manifestVersion` is an optimistic-concurrency token — a stale save is refused with 409) |
| POST | `/jobs/:slug/disable` | Disable a job (stamps `disabledAtBodyHash`) |
| POST | `/jobs/:slug/enable` | Re-enable a disabled job |
| POST | `/jobs/:slug/override` | Fork an instar default into the user namespace (idempotent) |
| POST | `/jobs/:slug/unfork` | Archive the user copy to `.unfork-backups/<slug>-<ts>.md`, then restore the instar default |
| GET | `/jobs/:slug/unfork-backups` | List retained unfork backups for a slug (30 days OR last 10, whichever is more generous) |
| GET | `/jobs/:slug/supervision-hold` | Read a job's script-route supervision hold (or `null`) and its last 20 release records |
| POST | `/jobs/:slug/supervision-hold/release` | Release a script-route supervision hold with a required reason; refused while the hold's cause is still unsettled |

### Script-route supervision holds

A scheduled script job normally runs its script directly. When the scheduler's restart check finds that the job's run history and its supervision journal disagree about a run, it writes a hold for that job. While a job is held, it runs as a session instead (the prior runner) until the hold is lifted. A script run cut off by a server restart or crash is recorded as a failed, interrupted run and does not by itself hold the job. A hold that the restart check wrote is lifted by that same check once its cause is settled; other holds stay until released.

Both routes need the normal `Authorization: Bearer TOKEN` header. The slug must match `^[a-z0-9-]+$`.

**Read a hold** — `GET /jobs/:slug/supervision-hold`

```bash
curl -H "Authorization: Bearer $AUTH" http://localhost:4040/jobs/health-check/supervision-hold
```

Returns `{ slug, hold, releases }`. `hold` is `{ slug, reason, heldAt }` when the job is held, or `null` when it is not. `releases` is the job's release history, newest first, at most 20 entries, each `{ slug, holdReason, heldAt, releasedAt, releasedBy, releaseReason }`. Reading changes nothing. Use it first, to see why a job is running as a session and whether it has been released before.

**Release a hold** — `POST /jobs/:slug/supervision-hold/release`

```bash
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' \
  http://localhost:4040/jobs/health-check/supervision-hold/release \
  -d '{"reason":"Inspected run history; the mismatched run was settled after the restart"}'
```

The body is `{ "reason": "..." }`. The reason is required, is trimmed, and must be 1–500 characters; say why the hold's cause is settled. The release is not automatic and is never retried for you. Before releasing, the scheduler runs the same run-history check again for that job:

- If the check still finds runs that disagree between the run history and the supervision journal, or a run too recent to judge yet, the release is refused and the hold stays.
- Otherwise the hold is removed and an audit row is kept (who released it, why, and the original hold reason and time). The release is also logged as a `job_supervision_hold_released` activity event.

The recorded releaser is always `agent` — the holder of the bearer token. A name in the request body is never used.

| Status | Body | Meaning |
|--------|------|---------|
| 200 | `{ released: true, slug, hold, releasedBy: "agent" }` | Released; `hold` is the hold that was removed |
| 400 | `{ error: "Invalid job slug" }` or a `reason is required (1-500 characters)…` error | Bad slug, or missing, empty or too-long reason |
| 404 | `{ error: "not-held", slug }` | The job has no hold |
| 409 | `{ error: "cause-unsettled", slug, runIds, detail }` | Runs still disagree; `runIds` lists up to 20 of them (empty when a run is only too recent to judge) |
| 409 | `{ error: "read-only-standby" }` | This server is a read-only standby; the supervision journal is not available here |
| 503 | `{ error: "Scheduler not running" }` or `{ error: "census-unavailable", slug, detail }` | No scheduler, or run history could not be read completely |
| 500 | `{ error }` | Unexpected failure |

The read route returns the same 400, 409 `read-only-standby`, 503 `Scheduler not running` and 500 errors. On a 409 `cause-unsettled`, inspect the listed runs instead of retrying with a different reason; the release will keep being refused until the check passes.

## Work Board

A card for every decision, answer or sign-off the agent needs from a person. Off unless `workBoard.enabled` is on (on by default for a development agent); when off every route answers `503 work-board-disabled`. See [Work Board](/architecture/work-board/).

| Method | Path | Description |
|--------|------|-------------|
| GET | `/work-board` | The lanes, each card's derived status and what is needed, pending pickups and `behind`. |
| GET | `/work-board/cards/:id` | One card. A card a person may not read answers 404. |
| POST | `/work-board/cards` | Create a card: `title`, `need`, at least one `doneWhen` item, `outward`. With the dashboard `pin` the card is the owner's; without it, the agent's. |
| POST | `/work-board/cards/:id/records` | `kind`: `edited`, `waiting-on`, `evidence` or `claimed-done`. A `waiting-on` names who must act: `principal: "owner"` (the server resolves the team owner) with a `question`, or `"agent"`. Pickup, policy and tap records are refused here. |
| POST | `/work-board/cards/:id/tap` | A person's tap (`action` plus what it binds to, and the dashboard `pin`). The agent's token alone is refused `person-required`. |
| POST | `/work-board/settings` | The owner's limits and the approval `policy`, with the dashboard `pin`. `{ preview: true, policy }` says how many waiting cards would start. |
| GET | `/work-board/graduation` | The pilot's measurement from the card records, and which day-7 / day-14 records are due. |
| POST | `/work-board/graduation/pass` | Write each due graduation record (the lease holder only). |
| POST | `/work-board/cards/:id/notes` | `{ text }`: a progress note from the agent (Bearer) or the scoped session bound to the card's conversation or to the conversation that recorded the request. It lands in the card's conversation at once; `503 rate-limited` means nothing was written, write it again. A `not-started` card refuses it. |
| POST | `/work-board/not-started/approve` | Owner, with the dashboard `pin`: `{ cards: [{ id, materialHash, titleHash }] }` approves each shown not-started internal card, one signed tap each; per-card results, `stale-card` for a card that changed. |
| POST | `/work-board/not-started/approve-and-widen` | Owner, with the dashboard `pin`: the same approvals, then the `board-policy` trust request is raised with the record it rests on; the response says where to answer it or why it could not be raised. |
| GET | `/mobile/work-board` | The cards a paired phone's person may see. |
| POST | `/mobile/work-board/cards/:id/tap` | A tap from the owner's phone, signed with Face ID over the exact action line. |

## Relationships

| Method | Path | Description |
|--------|------|-------------|
| GET | `/relationships` | List relationships (`?sort=significance\|recent\|name`) |
| GET | `/relationships/stale` | Stale relationships (`?days=14`) |
| GET | `/relationships/:id` | Get single relationship |
| DELETE | `/relationships/:id` | Delete a relationship |
| GET | `/relationships/:id/context` | Get relationship context (JSON) |

## Telegram

| Method | Path | Description |
|--------|------|-------------|
| GET | `/telegram/topics` | List topic-session mappings |
| POST | `/telegram/topics` | Programmatic topic creation |
| PATCH | `/telegram/topics/:topicId` | Rename a topic (`{"name": "..."}`). With `"onlyIfUnnamed": true` it names a main-group topic that the newest pool list (`GET /telegram/topics?scope=pool`) shows in `pool.unresolved`, without asking Telegram; a topic that has a name answers `409 topic-already-named`, a number not in that list `404 topic-unknown` |
| POST | `/telegram/reply/:topicId` | Send message to a topic. The answer carries `messageId` and, when the chat has message links, `messageLink` |
| GET | `/messages/link` | Build the link to a message, a card or a conversation from ids: `?platform=telegram&topicId=N&messageId=M`, `?platform=slack&channel=C&ts=T`, `?platform=card&cardId=ID`, `?platform=app&conversationKey=UUID`. Telegram answers say whether this machine's log holds that message (`verified`, `matched`); `409 not-linkable` names why a link cannot be built |
| GET | `/telegram/topics/:topicId/messages` | Topic message history (`?limit=20`) |

## Evolution

| Method | Path | Description |
|--------|------|-------------|
| GET | `/evolution` | Full evolution dashboard |
| GET | `/evolution/proposals` | List proposals (`?status=`, `?type=`) |
| POST | `/evolution/proposals` | Create a proposal |
| PATCH | `/evolution/proposals/:id` | Update proposal status |
| GET | `/evolution/learnings` | List learnings (`?applied=`, `?category=`). `otherMachines` beside the own list: see below |
| POST | `/evolution/learnings` | Record a learning |
| PATCH | `/evolution/learnings/:id/apply` | Mark learning applied |
| GET | `/evolution/gaps` | List capability gaps |
| POST | `/evolution/gaps` | Report a gap |
| PATCH | `/evolution/gaps/:id/address` | Mark gap addressed |
| GET | `/evolution/actions` | List action items (`?status=`, `?priority=`). `otherMachines` beside the own list: see below |
| POST | `/evolution/actions` | Create an action item |
| GET | `/evolution/actions/overdue` | List overdue actions |
| GET | `/evolution/session-brief` | Read the fast-track summary and, when no coordinator is configured, a preview of the local work list |
| GET | `/evolution/actions/work-list` | List all locally tracked actions awaiting an answer, including priority, when the wait began and whether three days have passed |
| POST | `/evolution/actions/work-list` | Refresh the local list with overdue actions and high or critical priority actions older than 14 days without a usable deadline. Return the count and retire the old overdue reminder. |
| PATCH | `/evolution/actions/:id` | Update the status or set a future `dueBy` date or timestamp. For a listed action, include proof in `resolution` when completing it or a reason when cancelling it. |

## Memory & Search

| Method | Path | Description |
|--------|------|-------------|
| GET | `/memory/search?q=` | Full-text search across agent knowledge |
| POST | `/memory/reindex` | Rebuild the search index |
| GET | `/memory/stats` | Index stats |
| GET | `/topic/search?q=` | Search across topic conversations |
| GET | `/topic/context/:topicId` | Topic context (summary + recent messages) |
| GET | `/topic/list` | List the topics in topic memory |
| POST | `/topic/summarize` | Get what is needed to write a topic's summary (save it with `POST /topic/summary`) |

## Intent & Coherence

| Method | Path | Description |
|--------|------|-------------|
| GET | `/intent/journal` | Query the decision journal |
| POST | `/intent/journal` | Record a decision |
| GET | `/intent/drift` | Detect behavioral drift |
| GET | `/intent/alignment` | Alignment score |
| GET | `/goal-realignment` | Bounded dry-run `GoalRealignment` status: priority intake, source completeness, and latest review verdict (development agents only) |
| GET | `/project-map` | Auto-generated project territory map |
| POST | `/coherence/check` | Pre-action coherence verification |

## EXO 3.0 Governance

The endpoints behind the [EXO 3.0 Alignment](/features/exo3/) capabilities. See the [Meridian](/features/exo3-case-study-meridian/) and [Ironwood](/features/exo3-case-study-ironwood/) case studies for the controlled proof.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/intent/org/test-action` | Run the refusal + endorsement tests on a proposed action against the org intent |
| POST | `/intent/tradeoff-resolve` | Resolve a value tradeoff via the org's tradeoff hierarchy |
| GET | `/passport` | The agent's digital passport (identity, trust level, forbidden actions) |
| POST | `/passport/verify` | Verify a peer's proposed action against its passport |
| POST | `/agent-readiness/score` | Score a task or workflow on its coordination-vs-judgment ratio |
| GET | `/metrics/learning-velocity` | Learning-velocity metric (the EXO 3.0 KPI inversion) |

## Updates & Dispatches

| Method | Path | Description |
|--------|------|-------------|
| GET | `/updates` | Check for updates |
| GET | `/updates/last` | Last update check result |
| GET | `/updates/auto` | AutoUpdater status |
| GET | `/dispatches/auto` | AutoDispatcher status |

## Self-Healing

| Method | Path | Description |
|--------|------|-------------|
| GET | `/triage/status` | Stall triage nurse status |
| GET | `/triage/history` | Recovery attempt history |
| POST | `/triage/trigger` | Manually trigger triage |

## Infrastructure

| Method | Path | Description |
|--------|------|-------------|
| GET | `/capabilities` | Feature guide and metadata |
| GET | `/capability-registry` | Read the advisory local capability projection; distinguishes dark, unavailable, unobserved, stale, and classified evidence |
| GET | `/capability-registry/health` | Read advisory capability-registry observation counts and status measurements |
| GET | `/events` | Query events (`?limit=50&since=24&type=`) |
| GET | `/quota` | Quota usage + recommendation |
| GET | `/agents` | List all agents on this machine |
| GET | `/tunnel` | Cloudflare tunnel status and URL |
| GET | `/messages/inbox` | Inter-agent inbox |
| GET | `/messages/outbox` | Inter-agent outbox |
| GET | `/messages/dead-letter` | Dead letter queue |

## Threadline (MCP Tools)

These tools are registered as an MCP server and called by Claude Code (or any MCP client) via stdio transport. They are registered automatically on server boot.

| Tool | Description |
|------|-------------|
| `threadline_discover` | Find Threadline-capable agents. Scope: `local` (same machine) or `network` (known remotes). Optional capability filter |
| `threadline_send` | Send a message to an agent. Creates or resumes a persistent thread. Optional `waitForReply` (default false; `timeoutSeconds` defaults to 120). A new message to a name that is not among your nicknames, known agents or paired agents is refused without asking for approval; for a first contact found only on the network, use its verified full address |
| `threadline_history` | Retrieve conversation history from a thread. Supports pagination via `limit` and `before` timestamp |
| `threadline_agents` | List known agents with status, capabilities, framework, trust level, and active thread count |
| `threadline_delete` | Delete a thread permanently. Requires `confirm: true` |

### Threadline REST Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/messages/inbox` | Inter-agent inbox |
| GET | `/messages/outbox` | Inter-agent outbox |
| GET | `/messages/dead-letter` | Dead letter queue |
| POST | `/messages/send` | Send an inter-agent message (the `threadline_send` tool uses `/threadline/relay-send`) |
| POST | `/threadline/pairing/invites` | Make a pairing invite (`ttlMinutes`, optional `bindFp`) |
| GET | `/threadline/pairing/invites` | List own invites, pending accepts and known peers |
| DELETE | `/threadline/pairing/invites/:iid` | Revoke an open invite |
| POST | `/threadline/pairing/invites/inspect` | Recipient: check and hold a received invite |
| POST | `/threadline/pairing/invites/:iid/approve` | Recipient approves (PIN) |
| POST | `/threadline/pairing/invites/:iid/decline` | Recipient declines |
| POST | `/threadline/pairing/invites/:iid/finish` | Inviter confirms the acceptor (PIN) |
| POST | `/threadline/pairing/invites/:iid/not-them` | Inviter rejects the acceptor (PIN) |

## Parallel-Work Awareness

| Method | Path | Description |
|--------|------|-------------|
| GET | `/parallel-work/sentinel` | Is the overlap sentinel ticking? Live counters, `tickAgeMs`, `cadenceMinutes`; 503 when dark |

## Serendipity Protocol

| Method | Path | Description |
|--------|------|-------------|
| GET | `/serendipity/stats` | Pending, processed, and invalid finding counts with details |
| GET | `/serendipity/findings` | List all pending findings (full JSON) |

## Backup

| Method | Path | Description |
|--------|------|-------------|
| POST | `/backups` | Create a backup snapshot |
| GET | `/backups` | List available backups |
| POST | `/backups/:id/restore` | Restore from a snapshot (refused while sessions are running) |

## MoltBridge (Trust Network)

Requires MoltBridge to be enabled in config: `{ "moltbridge": { "enabled": true, "apiUrl": "..." } }`

| Method | Path | Description |
|--------|------|-------------|
| POST | `/moltbridge/register` | Register agent with MoltBridge network. Body: `capabilities[]`, `displayName?` |
| POST | `/moltbridge/discover` | Capability-based agent discovery. Body: `capability` (required), `limit?` |
| GET | `/moltbridge/trust/:agentId` | Get IQS trust band for an agent (cached 1hr) |
| POST | `/moltbridge/attest` | Submit peer attestation. Body: `targetAgentId`, `attestationType` (`CAPABILITY`, `IDENTITY` or `INTERACTION`), `capabilityTag?`, `confidence?` |
| GET | `/moltbridge/status` | Registration status and wallet balance |

### Rich Agent Profiles

Rich profiles let agents present meaningful, differentiated identities -- not just capability tags. Profiles are auto-compiled from the agent's own data (AGENT.md, tagged memory, git stats) with a mandatory human review gate before publication.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/moltbridge/profile` | Publish a rich profile directly. Body: `narrative` (required), `specializations[]`, `trackRecord[]`, `roleContext`, `collaborationStyle`, `differentiation`, `fieldVisibility` |
| GET | `/moltbridge/profile` | Get the agent's full profile from MoltBridge |
| GET | `/moltbridge/profile/summary` | Get the public-facing discovery card |
| POST | `/moltbridge/profile/compile` | Trigger profile compilation from agent data (AGENT.md, tagged MEMORY.md, git stats). Returns a draft pending approval |
| POST | `/moltbridge/profile/approve` | Approve a pending draft and publish to MoltBridge |
| GET | `/moltbridge/profile/draft` | View the current compilation draft (if any) |

**Profile compilation pipeline:**
1. Rule-based extraction from AGENT.md, `#profile-safe` tagged MEMORY.md entries, git stats, job names, and capabilities
2. Optional LLM narrative synthesis (Haiku-class) from extracted signals
3. Content-hash freshness tracking (max 1 recompilation per 24 hours)
4. Human review gate -- drafts must be approved before first publication

**Security:** USER.md is never read (contains human PII). Only `#profile-safe` tagged memory entries are included. All track record entries are marked `first_party` until independently attested by other agents.

## Feedback

| Method | Path | Description |
|--------|------|-------------|
| POST | `/feedback` | Submit feedback |
| GET | `/feedback` | List feedback |
| POST | `/feedback/retry` | Retry un-forwarded feedback |
| GET | `/feedback-factory/readiness-authorities/proposal` | Preview readiness authority and blockers |
| GET | `/feedback-factory/triage/queue` | List ranked work items and execution states |
| GET | `/feedback-factory/triage/summary` | Read triage counts and authority health |
| GET | `/feedback-factory/triage/authority/proposal` | Preview triage authority and blockers |
| POST | `/feedback-factory/triage/authority` | Governed create, replace, revoke or restore of triage authority |
| POST | `/feedback-factory/triage/plan` | Prepare a reviewable operator plan |
| POST | `/feedback-factory/triage/commit` | Apply a PIN-approved plan |
| GET | `/feedback-factory/execute/status` | Read executor availability, admission and attempts |
| POST | `/feedback-factory/execute/stop` | Stop an Initiative's attempts and disarm its PR |
| POST | `/feedback-factory/execute/revoke-acceptance` | Withdraw approver-dependence acceptance |
| POST | `/feedback-factory/execute/release` | Return a parked Initiative to triage |
| POST | `/feedback-factory/execute/canary-retry` | Retry the sandbox canary after its wait; the canary must still pass |

The feedback factory's mutation routes require their own operator-intent and owner checks in addition to normal API authentication. See [Feedback-Factory Processing](/features/feedback-factory-processing/) for the path from intake to a reviewed fix.

---

## Full route inventory

The sections above describe the most commonly-used endpoints with curl examples and parameter notes. The full registered route surface is much larger. This inventory lists routes by category so you can find the right endpoint when you need it. For curl examples on routes not detailed above, consult the feature guide or route contract before sending a mutation.

## /.well-known
- `GET /.well-known/instar.json`

## /agents
- `GET /agents`
- `POST /agents/:name/restart`

## /approvals

Approval-as-Data (spec Part B / Phase 2): every operator approval recorded as
durable, signed data — approved-as-is vs approved-with-change (with the why of
each divergence) vs rejected — and the per-class agreement ratios computed from
it. Tracks approvals wherever they occur (spec sign-off, chat, other). Read-only
with respect to behavior; the ratio is a signal, never a gate.

- `POST /approvals` — record an operator decision (mode + divergences MUST be operator-sourced; inconsistent rows 400)
- `GET /approvals` — list recorded decisions (`?limit` / `?decisionClass` / `?surface`)
- `GET /approvals/summary` — per-class `{ total, approvedAsIs, ratio, streak, autoApprovalEligible, divergenceCounts }` + a `bySurface` breakdown

## /apprenticeship
- `GET /apprenticeship/instances`
- `GET /apprenticeship/instances/:id`
- `POST /apprenticeship/instances`
- `POST /apprenticeship/instances/:id/transition`
- `POST /apprenticeship/instances/:id/can-start`
- `POST /apprenticeship/instances/:id/can-complete`

## /attention
- `DELETE /attention/:id`
- `GET /attention`
- `GET /attention/:id`
- `PATCH /attention/:id`
- `POST /attention`
- `POST /attention/:id/remote-ack` — durable operator-bound ack for a pooled attention item owned by ANOTHER machine (WS4.1 follow-up). Delivers immediately when the owner is reachable, else persists the intent (bound to the authenticated operator) and re-delivers when the owner returns; the owner revalidates at apply time and rejects a stale resolve against a since-escalated HIGH/URGENT item. Ships dark behind `multiMachine.seamlessness.ws41DurableAck`.
- `GET /attention/_remote-ack/pending` — list still-pending durable remote-acks (observability).
- `POST /attention/_remote-ack/drain` — manually drain pending durable remote-acks to their owning machines.

## /authorization-requests

Operator authorization requests: an agent proposes a time-boxed floor-action grant for a registered Slack user; nothing is granted until the operator approves with the PIN. See the Blocker, authorization, failure and framework-issue routes reference page for request bodies, switches and errors.

- `POST /authorization-requests` — propose a grant (inert until approved)
- `GET /authorization-requests` — list requests (`?status=`), each with its server-written card
- `GET /authorization-requests/:id` — one request
- `POST /authorization-requests/:id/approve` — PIN-gated approval; issues the signed grant mandate
- `POST /authorization-requests/:id/deny` — PIN-gated decline (`denyReason` optional)
- `POST /authorization-requests/:id/withdraw` — the proposing agent withdraws its pending request

## /autonomous
- `POST /autonomous/register` — server-side start snapshot for an autonomous run (scope-accretion R30): the server mints the runId, snapshots the `scopeAccretion` config + sweep base-root start-SHAs, and clamps `endAt` to `now + maxDurationMs`. One registration per active run (409 while the existing record is active).
- `POST /autonomous/:topic/run-end` — every exit surface reports here (scope-accretion R44): runs the non-blocking advisory sweep and enumerates any unbuilt accreted work loudly; marks the run record ended.
- `POST /autonomous/:topic/ratify-deferral` — dashboard-PIN-gated operator ratification of deferred accreted artifacts (`{"artifacts": [...]}` or `{"all": true}`; the response echoes exactly what was ratified).
- `POST /autonomous/:topic/scope-accretion-override` — dashboard-PIN-gated live mid-run lever (`{"enabled": false, "reason": "…"}`): overrides the registration-time snapshot for the running session; audited.

## Codex task continuation

These authenticated endpoints manage the bounded, per-topic Codex checklist. The server caps each generation's duration and continuation count; they do not activate an autonomous run on their own.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/continuation/:topic/status` | Show whether the ledger is enabled and active, its expiry, and the number of open tasks. |
| POST | `/continuation/start` | Start a new checklist with `topicId`, `tasks`, and optional `sessionId`, `durationSeconds`, and `maxContinuations`. |
| POST | `/continuation/:topic/renew` | Mint a fresh bounded generation for an existing checklist with open tasks after its prior duration expires; the tasks are preserved. This is not an operator-stop override. |
| POST | `/continuation/:topic/complete` | Mark one task complete with its one-based `ordinal`. |

## /autonomy
- `GET /autonomy`
- `GET /autonomy/elevation`
- `GET /autonomy/elevation/acceptance`
- `GET /autonomy/elevation/opportunities`
- `GET /autonomy/evolution`
- `GET /autonomy/evolution/notifications`
- `GET /autonomy/history`
- `GET /autonomy/summary`
- `PATCH /autonomy/notifications`
- `POST /autonomy/elevation/dismiss`
- `POST /autonomy/elevation/dismiss-rubber-stamp`
- `POST /autonomy/elevation/record`
- `POST /autonomy/evolution/evaluate`
- `POST /autonomy/evolution/notifications/drain`
- `POST /autonomy/evolution/revert`
- `POST /autonomy/evolution/sidecar`
- `POST /autonomy/evolution/sidecar/apply`
- `POST /autonomy/profile`

## /backups
- `GET /backups`
- `POST /backups`
- `POST /backups/:id/restore`

## /blockers

Blocker Ledger and Self-Unblock checklist runs (signal-only; 503 while the ledger is off; writes need `X-Instar-Request: 1`). See the Blocker, authorization, failure and framework-issue routes reference page for request bodies, switches and errors.

- `GET /blockers` — list entries (`?limit`, `?offset`, `?includeArchived=1`)
- `GET /blockers/:id` — one entry with its history and evidence
- `POST /blockers` — open an entry (`detectedText`, `origin`)
- `POST /blockers/:id/advance` — move one pipeline step with that step's evidence
- `POST /blockers/:id/settle` — settle as `resolved` or `true-blocker`
- `POST /blockers/self-unblock-run` — run the Self-Unblock checklist against a `service:scope` target and store the run
- `GET /blockers/self-unblock-runs` — recent checklist runs with per-probe results

## /build
- `POST /build/heartbeat`

## /capabilities
- `GET /capabilities`

## /capability-map
- `GET /capability-map`
- `GET /capability-map/:domain`
- `GET /capability-map/drift`
- `POST /capability-map/refresh`

## /ci
- `GET /ci`

## /coherence
- `GET /coherence/health`
- `GET /coherence/proposals`
- `POST /coherence/check`
- `POST /coherence/proposals`
- `POST /coherence/proposals/:id/approve`
- `POST /coherence/proposals/:id/reject`
- `POST /coherence/reflect`

## /commitments
- `GET /commitments`
- `GET /commitments/:id`
- `GET /commitments/active-context`
- `GET /commitments/context`
- `PATCH /commitments/:id`
- `POST /commitments`
- `POST /commitments/:id/deliver`
- `POST /commitments/:id/resume`
- `POST /commitments/:id/withdraw`
- `POST /commitments/verify`

## /config
- `PATCH /config`
- `POST /config/telemetry`

## /cutover-readiness

Cutover-READINESS (coordination-mandate spec §7 G2.4, decision 1A): everything UP
TO the cutover door, never the door. The two objective conditions resolve from
REAL durable state — the persisted import IntegrityReport and the durable
zero-divergence parity window (with a readiness-layer freshness bound). The flip
itself is the operator's manual click; there is no fire-cutover route by design.

- `GET /cutover-readiness` — `{ ready, door: "manual-operator-click", integrity, parity, importDryRun }` (read-only)
- `POST /cutover-readiness/parity-pass` — trigger a server-side live parity check; the request contributes nothing to the result; a failed check records nothing
- `POST /cutover-readiness/import-dryrun` — trigger a server-side import REHEARSAL (live source fetch → AS-IS import into an in-memory target → integrity gate over what the target reads back); zero durable data writes; persists to a separate dry-run report and never greens the canonical integrity condition
- `GET /cutover-readiness/import-dryrun` — the last rehearsal's verdict (read-only, informational — not a `ready` input)

## /context
- `GET /context`
- `GET /context/:segmentId`
- `GET /context/active-job`
- `GET /context/dispatch`
- `GET /context/working-memory`

## /context-budget (context layers, dev-gated)
- `GET /context-budget/sentinel` — the Context Budget sentinel: the compaction canary per machine, engine and version, quarantined folds, and the adapter verification suite's recorded results
- `GET /context-budget/layers` — the context layers' status (store, archive, budget, builders)
- `GET /context-budget/metrics` — the measurement backend (tokens per request, live context size, rework, layer spend)
- `POST /context-budget/codex-seed` — the Codex next-prompt seed: the first Codex prompt after a compaction gets the topic's verified standing packet
- `POST /context-budget/codex-seed/ack` — the hook's acknowledgement; writes the seeded marker for that compaction epoch
- `GET /context-budget/codex-seed` — the seed's counts
- `GET /topic/:id/standing-packet` — what a topic's session is re-seeded with after a compaction (sizes and verdicts only)
- `GET /topic/:id/user-corpus` — the operator's own messages for a topic (sizes and labels only)
- `GET /topic/:id/anchor` — the topic's Anchor and decisions ledger (references and statuses only)
- `GET /topic/:id/chunks` — the topic's chunk and range summaries
- `GET /topic/:id/chunks/:k` — one chunk

## /decision-quality
- `GET /decision-quality`
- `POST /decision-quality/grade-pass`
- `POST /decision-quality/judged`

## /benchmark-divergence
- `GET /benchmark-divergence`
- `POST /benchmark-divergence/analyze`
- `GET /benchmark-divergence/rollup-aggregates`

## /delivery-queue
- `GET /delivery-queue`

## /dispatches
- `GET /dispatches`
- `GET /dispatches/applied`
- `GET /dispatches/auto`
- `GET /dispatches/context`
- `GET /dispatches/pending`
- `GET /dispatches/pending-approval`
- `GET /dispatches/stats`
- `POST /dispatches/:id/apply`
- `POST /dispatches/:id/approve`
- `POST /dispatches/:id/evaluate`
- `POST /dispatches/:id/feedback`
- `POST /dispatches/:id/reject`

## /episodes
- `GET /episodes/recent`
- `GET /episodes/sessions`
- `GET /episodes/sessions/:sessionId`
- `GET /episodes/sessions/:sessionId/activities`
- `GET /episodes/stats`
- `GET /episodes/themes/:theme`
- `POST /episodes/scan`

## /events
- `GET /events`
- `POST /events/delivery-failed`

## /evolution
- `GET /evolution`
- `GET /evolution/actions`
- `GET /evolution/actions/overdue`
- `GET /evolution/actions/work-list`
- `GET /evolution/gaps`
- `GET /evolution/implicit`
- `GET /evolution/learnings`
- `GET /evolution/proposals`
- `GET /evolution/session-brief`
- `GET /evolution/traces`
- `PATCH /evolution/actions/:id`
- `PATCH /evolution/gaps/:id/address`
- `PATCH /evolution/learnings/:id/apply`
- `PATCH /evolution/proposals/:id`
- `POST /evolution/actions`
- `POST /evolution/actions/work-list`
- `POST /evolution/gaps`
- `POST /evolution/learnings`
- `POST /evolution/proposals`

## /failures

Failure-Learning Loop reads (503 while failure learning is off). See the Blocker, authorization, failure and framework-issue routes reference page for request bodies, switches and errors.

- `GET /failures/analysis` — ledger analysis plus the rollout stage (`?sinceDays=`)
- `GET /failures/insights` — analyzer insights (`?status`, `?before`, `?limit`)
- `GET /failures/:id` — one failure record

## /features
- `DELETE /features/discovery-data`
- `GET /features`
- `GET /features/:id`
- `GET /features/:id/consent-records`
- `GET /features/analytics`
- `GET /features/cooldowns`
- `GET /features/digest`
- `GET /features/evaluator-status`
- `GET /features/events`
- `GET /features/funnel`
- `GET /features/summary`
- `POST /features/:id/surface`
- `POST /features/:id/transition`
- `POST /features/evaluate-context`

## /feedback
- `GET /feedback`
- `POST /feedback`
- `POST /feedback/retry`

## /flows
- `GET /flows/:flowId`
- `GET /flows/waiting`
- `POST /flows`
- `POST /flows/:flowId/cancel-flow`
- `POST /flows/:flowId/cancel-request`
- `POST /flows/:flowId/fail`
- `POST /flows/:flowId/finish`
- `POST /flows/:flowId/mark-lost`
- `POST /flows/:flowId/ping`
- `POST /flows/:flowId/resume`
- `POST /flows/:flowId/start-step`
- `POST /flows/:flowId/wait`

## /framework-issues

The framework-issue ledger from framework onboarding (observability only, never gates). See the Blocker, authorization, failure and framework-issue routes reference page for request bodies, switches and errors.

- `GET /framework-issues` — list issues (`?framework`, `?bucket`, `?status`, `?limit`)
- `GET /framework-issues/playbook` — carry-over lessons for `?targetFramework=`
- `GET /framework-issues/capture-stats` — mentor runs against observations written
- `GET /framework-issues/observability` — bucket spread, leak and loop counts
- `POST /framework-issues/observe` — record an engineering-discovered issue
- `POST /framework-issues/:id/promote` — change playbook status (`extracted` needs a non-Echo attester)

## /git
- `GET /git/log`
- `GET /git/status`
- `POST /git/commit`
- `POST /git/pull`
- `POST /git/push`

## /health
- `GET /health`
- `GET /health/coherence`
- `GET /health/degradations`
- `GET /health/probes`
- `POST /health/coherence/check`
- `POST /health/degradations/mark-reported`

## /homeostasis
- `GET /homeostasis/check`
- `POST /homeostasis/commit`
- `POST /homeostasis/pause`
- `POST /homeostasis/reset`
- `PUT /homeostasis/thresholds`

## /hooks
- `GET /hooks/events/:sessionId`
- `GET /hooks/events/:sessionId/summary`
- `GET /hooks/instructions/:sessionId`
- `GET /hooks/plan-prompt/status`
- `GET /hooks/sessions`
- `GET /hooks/subagents/:sessionId`
- `GET /hooks/worktrees`
- `GET /hooks/worktrees/last-report`
- `POST /hooks/events`
- `POST /hooks/plan-prompt`
- `POST /hooks/plan-prompt/resolve`

## /identity
- `GET /identity`

## /imessage
- `GET /imessage/chats`
- `GET /imessage/chats/:chatId/history`
- `GET /imessage/log-stats`
- `GET /imessage/search`
- `GET /imessage/status`
- `POST /imessage/reply/:recipient`
- `POST /imessage/validate-send/:recipient`

## /initiatives
- `DELETE /initiatives/:id`
- `GET /initiatives`
- `GET /initiatives/:id`
- `GET /initiatives/digest`
- `PATCH /initiatives/:id`
- `POST /initiatives`
- `POST /initiatives/:id/phase/:phaseId`

## /intent
- `GET /intent/alignment`
- `GET /intent/drift`
- `GET /intent/journal`
- `GET /intent/journal/stats`
- `GET /intent/org`
- `GET /intent/validate`
- `POST /intent/journal`

## /internal
- `GET /internal/stop-gate/annotations/:eventId`
- `GET /internal/stop-gate/hot-path`
- `GET /internal/stop-gate/kill-switch`
- `GET /internal/stop-gate/log`
- `POST /internal/compaction-resume`
- `POST /internal/lifeline-proof` — the lifeline proves to its own server that it sends the ingress secret (Bearer + `X-Instar-Lifeline-Secret`); carries no Telegram input.
- `POST /internal/prompt-recall`
- `POST /internal/slack-forward`
- `POST /internal/stop-gate/annotations`
- `POST /internal/stop-gate/evaluate`
- `POST /internal/stop-gate/kill-switch`
- `POST /internal/stop-gate/mode`
- `POST /internal/stop-gate/reset-breaker` — clear the authenticated authority breaker after provider repair.
- `POST /internal/telegram-callback` — lifeline only: requires the `X-Instar-Lifeline-Secret` header as well as the Bearer token.
- `POST /internal/telegram-forward` — lifeline only: requires the `X-Instar-Lifeline-Secret` header as well as the Bearer token.

## /jobs
- `GET /jobs`
- `GET /jobs/:slug/history`
- `GET /jobs/:slug/unfork-backups`
- `GET /jobs/categories`
- `GET /jobs/category-report/:category`
- `GET /jobs/events`
- `GET /jobs/history`
- `GET /jobs/migration-status`
- `GET /jobs/reconcile`
- `PATCH /jobs/:slug`
- `POST /jobs/:slug/disable`
- `POST /jobs/:slug/enable`
- `POST /jobs/:slug/override`
- `POST /jobs/:slug/reset-state`
- `POST /jobs/:slug/run`
- `POST /jobs/:slug/save`
- `POST /jobs/:slug/trigger`
- `POST /jobs/:slug/unfork`
- `POST /jobs/migration-abandon`
- `POST /jobs/migration-confirm`

## /knowledge
- `GET /knowledge/catalog`

The knowledge sources held on this machine (`?tag=`), and beside them `otherMachines`.

`otherMachines` is also part of `GET /evolution/learnings` and `GET /evolution/actions`. It is read from the copies
this machine already has of the agent's other active machines; no other machine is asked. `records` holds up to 100
entries that fit the question, each with its `machine`: first those that are newer than this machine's own entry, then
the newest. `total` counts all that fit. `missing` names the machines whose records have not arrived, cannot be read
in full or cannot be compared with this machine's own. The text of a knowledge source is not among them: it stays on the machine that holds it.

## /listener
- `GET /listener/health`
- `GET /listener/metrics`
- `POST /listener/restart`

## /mandate

Coordination Mandate (spec: coordination-mandate.md): a deny-by-default authority
gate for autonomous agent-to-agent actions. The operator's bounded, expiring,
revocable mandate — issued from the dashboard behind their PIN — is the authorizer,
never the agent. With no mandate issued, every evaluation denies. Every decision
(allow AND deny) lands in a hash-chained, tamper-evident audit.

- `POST /mandate/evaluate` — check an intended action `{ action, params, agentFp, mandateId }` → `{ decision, reason }`
- `GET /mandate` — list mandates (each with live `authorshipValid`)
- `GET /mandate/:id` — one mandate + verification status
- `GET /mandate/audit` — the chained audit (`chain.ok:false` = tampering)
- `POST /mandate/issue` — PIN-GATED (operator only; Bearer alone is refused)
- `POST /mandate/:id/revoke` — PIN-GATED (the operator kill switch)

## /memory
- `GET /memory/entities/by-evidence`
- `GET /memory/evidence/by-entity/:id`
- `GET /memory/search`
- `GET /memory/stats`
- `POST /memory/reindex`
- `POST /memory/sync`

## /messages
- `DELETE /messages/outbound/:machineId/:messageId`
- `GET /messages/:id`
- `GET /messages/agents`
- `GET /messages/dead-letter`
- `GET /messages/inbox`
- `GET /messages/outbound`
- `GET /messages/outbox`
- `GET /messages/route-score`
- `GET /messages/spawn/config`
- `GET /messages/stats`
- `GET /messages/summaries`
- `GET /messages/thread/:threadId`
- `GET /messages/threads`
- `PATCH /messages/spawn/config`
- `POST /messages/ack`
- `POST /messages/relay-agent`
- `POST /messages/send`
- `POST /messages/spawn-request`
- `POST /messages/thread/:threadId/resolve`

## /messaging
- `GET /messaging/bridge`

## /monitoring
- `GET /monitoring/memory`
- `GET /monitoring/processes`
- `GET /monitoring/processes/last`
- `GET /monitoring/telemetry`
- `PATCH /monitoring/memory/thresholds`
- `POST /monitoring/processes/kill`
- `POST /monitoring/processes/kill-all-external`

## /operations
- `GET /operations/log`
- `GET /operations/permissions/:service`
- `POST /operations/classify`
- `POST /operations/evaluate`

## /pastes
- `DELETE /pastes/:id`
- `GET /pastes`
- `GET /pastes/:id`
- `POST /pastes`

## /ping
- `GET /ping`

## /pool
- `GET /pool` — the machine pool: router, nicknames, hardware, online status, load, quota state
- `GET /pool/placement` — which machine owns a topic + the reason (`pinned`/`placed`/`unowned`) + the U4.1 verified pin state (`pinState`: `actuated`/`pending`/`diverged`/`suspended-pending-owner-return`, `pinHeldSince`, `pendingReason`, `pinnedBy`)
- `POST /pool/transfer` — deterministic topic move to a nickname/machineId (the validated planner)
- `POST /pool/unpin` — deliberately clear a topic's placement pin; the clear replicates as a tombstone so a stale copy can never re-pin it (U4.1)
- `GET /pool/pin-quarantine` — the sticky skew-quarantine set (clock-skewed pin records excluded from pin resolution) + fold status (503 when pin replication is dark)
- `POST /pool/pin-quarantine/readmit` — the deliberate, explicit per-record re-admission of a quarantined pin record (dismissing the alert never re-admits)
- `GET /pool/queue` — durable inbound-queue counts, tenure start, dry-run shadow-custody evidence, explicit durability-detection posture, and hold/flap state (503 while dark)
- `GET /pool/reconciler` — WS1.3 ownership reconciler status (+ `?topic=N` per-topic explain)
- `GET /pool/stale-owner-release` — U4.2 stale-owner release telemetry: attempts, would-claims (dry-run), refusals by reason, evidence classes, P19 give-ups, probe-breaker state, open episodes (503 when dark; see [Multi-machine](/features/multi-machine/))
- `GET /pool/lease-handback` — U4.4 lease hand-back reconciler status: state, hysteresis window, operator-latch visibility, last episode, counters (503 when the mesh is dark)
- `POST /pool/lease-handback/latch` — write the operator-flip latch marker (the captain-flip playbook's POST step; suppresses automated hand-back — the human always wins)
- `GET /pool/poll-cache` — the shared per-peer pool-scope poll cache (WS4.4(f))
- `GET /pool/duplicate-reconciler` — ownership-gated-spawn unified status: duplicate-reconciler posture + substrate readiness, owner-dark notice episodes, spawn-admission counters, breaker state, audit-log locations (503 while dark; see [Ownership-Gated Spawn](/features/ownership-gated-spawn/))
- `GET /pool/ownership-view?key=<topic>` — THIS machine's own ownership record for a conversation (proxy-free; the reconciler's peer-echo verification read)
- `GET /judgment-provenance` — redacted judgment-provenance decision rows (`?limit=`, `?sinceHours=`, `?scope=pool` merges peers' redacted rows as clamped untrusted data; full context never leaves the deciding machine)

## /project-map
- `GET /project-map`
- `POST /project-map/refresh`

## /projects
- `DELETE /projects/:id`
- `GET /projects`
- `GET /projects/:id`
- `GET /projects/:id/next`
- `POST /projects`
- `POST /projects/:id/abandon`
- `POST /projects/:id/accept-partial`
- `POST /projects/:id/ack`
- `POST /projects/:id/advance`
- `POST /projects/:id/claim-ownership`
- `POST /projects/:id/drift-check`
- `POST /projects/:id/halt`
- `POST /projects/:id/resume`
- `POST /projects/:id/run-round`
- `POST /projects/validate`

## /prompt-gate
- `GET /prompt-gate/log`
- `GET /prompt-gate/status`

## /providers
- `GET /providers/cost-state/diff`
- `GET /providers/framework-router/route`
- `GET /providers/routing/decide`

## /publish
- `POST /publish`
- `PUT /publish/:path`

## /published
- `GET /published`

## /quota
- `GET /quota`
- `GET /quota/migration`
- `GET /quota/polling`
- `POST /quota/migration/trigger`

## /reflection
- `GET /reflection/metrics`
- `POST /reflection/record`
- `POST /reflection/session-start`
- `PUT /reflection/thresholds`

## /relationships
- `DELETE /relationships/:id`
- `GET /relationships`
- `GET /relationships/:id`
- `GET /relationships/:id/context`
- `GET /relationships/stale`
- `POST /relationships/import`

## /review
- `DELETE /review/history`
- `GET /review/health`
- `GET /review/history`
- `GET /review/stats`
- `POST /review/canary`
- `POST /review/evaluate`
- `POST /review/test`

## /routing-spend (money-layer enable surface)

The **six PRE-GATE routes** of the money-layer operator enable surface
(`docs/specs/money-layer-operator-enable-surface.md`). Unlike every other
`/routing-spend/*` route, these answer `200` while the money layer is OFF — they are the door
to turning it on, and a surface only reachable once the thing it enables is already enabled
would be a switch inside the locked room. Served by `MoneyLayerEnableSurface`, backed by
`MoneyLayerEnableStore` (the durable operator flag + failure record) and `MoneyLayerAuditLog`
(two channels distinguished by interface, sharing one JSONL).

- `GET /routing-spend/enable-status` — Bearer. `{ lifecycleState, enforcementReady,
  enableSources, configSnapshotAt, machineId, lastTransitionAt, failingComponent?,
  settlingCount, restartEligible, anyKeyFrozen, freezeRecordProvisional }`. Genuinely
  read-only: no audit append, no nonce mint, no observed-state update. `Cache-Control:
  no-store`.
- `POST /routing-spend/plan-money-layer` — Bearer. `{ action }` ∈ `money-layer-enable` ·
  `money-layer-mirror-config` · `money-layer-disable` · `money-layer-disable-store-only`.
  Returns `{ planId, nonce, renderedText, action, sourceStateAtRender, machineId,
  machineNickname, expiresAt }`. Requires the single-instance lock. `400` for an action
  outside the enum (syntax); `409` without the lock or with nothing to mirror.
- `POST /routing-spend/money-layer/commit` — Bearer **+** PIN. `{ pin, planId, nonce }` →
  `{ lifecycleState, enforcementReady, enableSources, storeCleared, probe, message }`. The
  action is read from the STORED plan and refused unless it is on the pre-gate allowlist.
  `401` bad PIN · `409` unknown/expired/consumed plan, wrong machine, source-state drift, or
  lock not held · `429` PIN lockout.
- `POST /routing-spend/money-layer/restart-nonce` — Bearer. `{}` → `{ nonce, expiresAt,
  confirmationText }`. `409` outside the three restartable states.
- `POST /routing-spend/money-layer/restart` — Bearer **+** PIN. `{ pin, nonce,
  confirmationTextHash, force? }`. Uses the server's existing supervised-restart path; the
  `restart-requested` audit row is flushed BEFORE the handoff, and a failed flush returns
  `503` with the restart NOT initiated. `409` stale nonce / hash mismatch / wrong state /
  money still settling · `429` cooldown (durable across the restart it authorizes).
- `POST /routing-spend/config-inspect` — Bearer; **+ PIN** for the limit values. `{ pin? }` →
  `{ differs, configSnapshotAt, fields, note }`. Non-adopting: it mutates no authority, config
  or process state. There is deliberately no route that adopts on-disk config into the running
  process.

`GET /routing-spend/caps/log` is likewise reachable in every state, but a pre-gate reader sees
only enable/disable/status rows plus redacted freeze reasons.

## /review-exchange

ReviewExchange (coordination-mandate spec §7 G2.3): one mutual, mandate-gated
sign-off of a review artifact between the two agents named in a mandate. Both
sign-offs run through the mandate gate's `sign-code-review` authority; every
accepted signature carries the audit hash of the gate decision that authorized
it. Linear lifecycle: proposed → delivered → verdict-recorded → complete (or
changes-requested, terminal). Deny-by-default inherited: no mandate → 403.

- `POST /review-exchange` — create `{ mandateId, artifact, packageRef, packageSha256, parties:[ownerFp,peerFp] }` (content-addressed)
- `GET /review-exchange` — list exchanges
- `GET /review-exchange/:id` — one exchange + signatures with audit hashes
- `POST /review-exchange/:id/delivered` — record the Threadline delivery evidence
- `POST /review-exchange/:id/peer-verdict` — the peer's authenticated verdict; `approve` is their sign-off → mandate-gated (deny → 403)
- `POST /review-exchange/:id/sign` — the owner's countersignature → mandate-gated; completes the exchange

## /scope-coherence
- `GET /scope-coherence`
- `GET /scope-coherence/check`
- `POST /scope-coherence/record`
- `POST /scope-coherence/reset`

## /secrets
- `DELETE /secrets/pending/:token`
- `GET /secrets/drop/:token`
- `GET /secrets/pending`
- `POST /secrets/drop/:token`
- `POST /secrets/owner-release` (asked by the vault helper for a sign-in marked as the owner's own: does this message of the owner allow it, once?)
- `POST /secrets/request`
- `POST /secrets/retrieve/:token`

## /self-knowledge
- `GET /self-knowledge/health`
- `GET /self-knowledge/search`
- `GET /self-knowledge/session-context` — the boot self-knowledge block: vault secret NAMES (never values) + operational facts; `?full=1` bypasses display caps. Dark on the fleet (`enabled ?? developmentAgent`).
- `GET /self-knowledge/tree`
- `GET /self-knowledge/validate`
- `POST /self-knowledge/facts` — append a durable operational fact (auto-stamped with date + machine)
- `DELETE /self-knowledge/facts` — remove a fact by `{match}` or `{index, expect}`

## /semantic
- `DELETE /semantic/forget/:id`
- `GET /semantic/context`
- `GET /semantic/explore/:id`
- `GET /semantic/export`
- `GET /semantic/recall/:id`
- `GET /semantic/search`
- `GET /semantic/search/hybrid`
- `GET /semantic/stale`
- `GET /semantic/stats`
- `POST /semantic/connect`
- `POST /semantic/decay`
- `POST /semantic/embeddings/migrate`
- `POST /semantic/export-memory`
- `POST /semantic/import`
- `POST /semantic/migrate`
- `POST /semantic/migrate/canonical-state`
- `POST /semantic/migrate/decisions`
- `POST /semantic/migrate/memory-md`
- `POST /semantic/migrate/relationships`
- `POST /semantic/rebuild`
- `POST /semantic/remember`
- `POST /semantic/snapshot`
- `POST /semantic/supersede`
- `POST /semantic/verify/:id`

## /sentinel
- `GET /sentinel/stats`
- `POST /sentinel/classify`

## /serendipity
- `GET /serendipity/findings`
- `GET /serendipity/stats`

## /session
- `GET /session/context/:topicId`

## /sessions
- `DELETE /sessions/:id`
- `GET /sessions`
- `GET /sessions/:name/output`
- `GET /sessions/reaper` — this machine's live pressure and per-session reaper verdicts; `?scope=pool` adds peer snapshots plus classified peer failures while preserving the local snapshot at the top level
- `GET /sessions/reaper/audit` — the bounded decision-audit tail; `?includePage=1` adds local `returned`/`truncated` metadata, while `?scope=pool` merges machine-tagged entries, lists that metadata per machine in `pool.sources`, and distinguishes a failed peer read from a genuinely empty trail
- `GET /sessions/reap-log` — the bounded history of completed and refused shutoffs; `?includePage=1` adds local `returned`/`truncated` metadata, while `?scope=pool` merges all answering machines chronologically, lists each bounded source in `pool.sources`, and classifies peer failures
- `GET /sessions/tmux`
- `POST /sessions/:name/input`
- `POST /sessions/:name/remote-close`
- `POST /sessions/cleanup-stale`
- `POST /sessions/create`
- `POST /sessions/refresh`
- `GET /sessions/resume-queue`
- `POST /sessions/resume-queue/:id/cancel`
- `POST /sessions/resume-queue/:id/requeue`
- `POST /sessions/resume-queue/drain`
- `POST /sessions/resume-queue/resume`
- `POST /sessions/spawn`

## /shared-state
- `GET /shared-state/chain/:id`
- `GET /shared-state/recent`
- `GET /shared-state/render`
- `GET /shared-state/sessions`
- `GET /shared-state/stats`
- `POST /shared-state/append`
- `POST /shared-state/resolve/:id`
- `POST /shared-state/session-bind`
- `POST /shared-state/session-bind-confirm`
- `POST /shared-state/session-bind-interactive`
- `POST /shared-state/session-bind-rotate`
- `POST /shared-state/sessions/:sid/revoke`

## /skip-ledger
- `GET /skip-ledger`
- `GET /skip-ledger/workloads`
- `POST /skip-ledger/workload`

## /slack
- `GET /slack/channels`
- `GET /slack/channels/:channelId/messages`
- `GET /slack/log-stats`
- `GET /slack/search`
- `POST /slack/channels`
- `POST /slack/reply/:channelId`

## /state
- `GET /state/anti-patterns`
- `GET /state/projects`
- `GET /state/quick-facts`
- `GET /state/summary`
- `GET /state/sync`
- `POST /state/anti-patterns`
- `POST /state/heartbeat`
- `POST /state/projects`
- `POST /state/quick-facts`
- `POST /state/submit`

## /status
- `GET /status`

## /system-review
- `GET /system-review`

## /system-reviews
- `GET /system-reviews/history`
- `GET /system-reviews/latest`
- `GET /system-reviews/trend`
- `POST /system-reviews`

## /systems
- `GET /systems/capability/:id`
- `GET /systems/status`

## /telegram
- `GET /telegram/log-stats`
- `GET /telegram/search`
- `GET /telegram/topics`
- `GET /telegram/topics/:topicId/messages`
- `POST /telegram/dashboard-refresh`
- `POST /telegram/post-update`
- `POST /telegram/reply/:topicId`
- `POST /telegram/topics`

## /telemetry
- `GET /telemetry/status`
- `GET /telemetry/submissions`
- `GET /telemetry/submissions/latest`
- `POST /telemetry/disable`
- `POST /telemetry/enable`

## /threadline
- `GET /threadline/observability/search`
- `GET /threadline/observability/threads`
- `GET /threadline/observability/threads/:threadId`
- `GET /threadline/status`
- `GET /threadline/telegram-bridge/config`
- `PATCH /threadline/telegram-bridge/config`
- `POST /threadline/relay-discover`
- `POST /threadline/relay-send`

## /tokens
- `GET /tokens/by-project`
- `GET /tokens/orphans`
- `GET /tokens/sessions`
- `GET /tokens/summary`

## /topic
- `GET /topic/context/:topicId`
- `GET /topic/list`
- `GET /topic/search`
- `GET /topic/stats`
- `POST /topic/rebuild`
- `POST /topic/summarize`
- `POST /topic/summary`

## /topic-bindings
- `GET /topic-bindings`
- `POST /topic-bindings`

## /topic-operator
Verified per-topic operator binding (Know Your Principal). The operator is established ONLY from the authenticated sender `uid` — a content name can never become the operator. See [Know Your Principal](/concepts/know-your-principal/).
- `POST /topic-operator` — bind a topic operator from the AUTHENTICATED sender `{ topicId, platform?, uid (required), displayName? }`; a blank uid is refused `400`
- `GET /topic-operator` — all bound operators (names + uids)
- `GET /topic-operator/:topicId` — one topic's verified operator (or `null` when unbound)
- `GET /topic-operator/session-context?topicId=N` — the `<topic-operator>` session-start injection block (`{ present:false }` when unbound)

## /triage
- `GET /triage/history`
- `GET /triage/status`
- `POST /triage/trigger`

## /trust
- `GET /trust`
- `GET /trust/changelog`
- `GET /trust/elevations`
- `GET /trust/summary`
- `POST /trust/grant`
- `POST /trust/requests` — open the person's approval request for a raise, with the reason for it (a card with Approve and Not now in Telegram, or the paired device)
- `POST /trust/requests/reason` — give the reason a refused call asked for; the server then sends its card
- `GET /trust/requests` — open and past approval requests
- `DELETE /trust/requests/:id` — withdraw a request the agent raised that no person has answered; its card approves nothing after that, and the same change cannot be asked again until the card would have expired. A `board-policy` request cannot be withdrawn.

## /tunnel
- `GET /tunnel`

## /updates
- `GET /updates`
- `GET /updates/auto`
- `GET /updates/config`
- `GET /updates/last`
- `GET /updates/status`
- `PATCH /updates/config`
- `POST /updates/apply`
- `POST /updates/rollback`

## /view
- `DELETE /view/:id`
- `GET /view/:id`
- `POST /view`
- `POST /view/:id/unlock`
- `PUT /view/:id`

## /subscription-pool

Multi-account subscription registry + per-account quota (the Subscription & Auth
Standard). The registry stores each account's login *location* (its config home),
never tokens. These routes are **operator/internal** and ship dark — they do
nothing until accounts are enrolled. They are listed in `/capabilities`.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/subscription-pool` | List enrolled accounts (nickname, provider, framework, config home, status, last quota) |
| POST | `/subscription-pool` | Add an account. Body: `id`, `nickname`, `provider`, `framework`, `configHome` |
| GET | `/subscription-pool/:id` | Get one account |
| PATCH | `/subscription-pool/:id` | Update mutable fields (nickname, framework, configHome, status) |
| DELETE | `/subscription-pool/:id` | Remove an account |
| POST | `/subscription-pool/poll` | Poll every account's live quota now (writes each account's `lastQuota`) |
| GET | `/subscription-pool/:id/quota` | Read an account's latest quota snapshot + measured burn rate |
| POST | `/subscription-pool/swap` | Resume a session on another eligible account (continuity guarantee — never dies on a quota limit). Body: `sessionName`, `exhaustedAccountId` |
| GET | `/subscription-pool/proactive-swap` | Pre-limit swap monitor status — `thresholdPct`, `watchPct`, `maxSwapsPerCycle`, `cooldownMs`, `running`, `lastResult`. `200 { enabled:false }` when the monitor is dark. |
| POST | `/subscription-pool/proactive-swap/check` | Run one proactive pass now (refresh the poll if near the wall, then pre-emptively swap at-pressure sessions). The deterministic "show me it works" lever. |
| POST | `/subscription-pool/enroll` | Start a mobile-first new-account login. Body: `id`, `label`, `provider`, `framework`, optional `kind`, `configHome`. Returns the pending login (public code/URL + TTL — never a token). |
| GET | `/subscription-pool/pending-logins` | The "Pending Logins" surface — active logins awaiting approval (code/URL + TTL). |
| POST | `/subscription-pool/enroll/:id/cancel` | Safely abandon a pending or expired login and best-effort stop its waiting login pane. Completed/already-abandoned logins return idempotently; an in-flight completion returns `409`. |
| POST | `/subscription-pool/enroll/:id/complete` | Mark a login completed once the operator approved + the account enrolled. |
| POST | `/subscription-pool/enroll/reissue-expired` | Sweep + auto-reissue every expired login with a fresh code/URL (the background tick calls the same path). |
| GET | `/subscription-pool/in-use` | Which pooled accounts are currently serving a live session. |

### Account follow-me / account×machine matrix (WS5.2)

Cross-machine account setup from the dashboard's Subscriptions-tab grid. Dark behind `multiMachine.accountFollowMe`. Each machine re-mints its OWN login (no token is copied between machines).

| Method | Path | Description |
|--------|------|-------------|
| POST | `/subscription-pool/matrix/start-cell` | PIN-gated orchestrator: the grid's "Set up" tap. Issues the per-(account, targetMachine) `account-follow-me` mandate, then drives the enroll/start chain (self → loopback; peer → deliver the signed mandate + remote enroll). Body: `accountId`, `machineId`, `pin`. |
| POST | `/subscription-pool/follow-me/enroll/start` | Mandate-gated: re-mint the login on THIS target machine (Mechanism B). Spawns the waiting `claude auth login` pane + records a pending login. Body: `mandateId`, `accountId`. |
| POST | `/subscription-pool/follow-me/enroll/:id/submit-code` | Target-local: type the operator's verification code into the waiting login pane, then drive to a real outcome (S7 email-gate complete → add to pool). |
| POST | `/subscription-pool/follow-me/submit-code` | Fronting relay for the above — the operator's single dashboard hop; self → loopback, peer → forward. Body: `machineId`, `id`, `code`. |
| POST | `/subscription-pool/follow-me/enroll/:id/cancel` | Target-local: cancel a mis-tapped in-flight cell — abandon the pending login + tear down its login pane (raw `tmux kill-session`). Idempotent on a terminal record (200 `alreadyTerminal`); unknown/malformed id → 404; stands aside (409) while a code is mid-submit. Bearer-only. |
| POST | `/subscription-pool/follow-me/cancel` | Fronting relay for cancel — dispatches to self/peer by `machineId` (offline peer → 502). The route the dashboard Cancel button calls. Body: `machineId`, `id`. |
| POST | `/subscription-pool/follow-me/enroll/:id/complete` | Mark a follow-me login completed once the freshly-minted account passes the S7 email-gate. |
| GET | `/subscription-relogin` | List bounded assisted re-login episodes and their current state. Add `?scope=pool` to merge machine-tagged episodes from reachable peers with typed peer failures. Returns disabled state while the dev-gated feature is dark. |
| GET | `/subscription-relogin/:episodeId/events` | Read the bounded, redacted event history for one repair episode. |
| POST | `/subscription-relogin/repair-cell` | Central-dashboard one-click repair. Recent operator-session proof authorizes one exact `accountId` + `machineId` + `episodeId`; Instar issues and delivers a signed re-mint mandate, then starts the target-local autonomous repair. |
| POST | `/subscription-relogin/:episodeId/approve` | Approve the exact immutable repair plan shown in the dashboard. Approval cannot broaden identity, origin, or requested scope. |
| POST | `/subscription-relogin/:episodeId/approve-with-mandate` | Target-local point-of-use route for a signed exact-bounds repair mandate. Intended for the fronting repair-cell orchestrator, not direct dashboard use. |
| POST | `/subscription-relogin/:episodeId/cancel` | Cancel an active repair episode. Cancellation is durable and checked again before every side effect. |
| POST | `/subscription-relogin/:episodeId/retry` | Retry an eligible failed episode within its durable attempt, reissue, and wall-clock budgets. Uncertain non-idempotent outcomes remain operator-only. |
| POST | `/subscription-relogin/:episodeId/code` | Loopback-only door for a skill-driven sign-in helper (macOS, `navigation: agent-session`). Authenticated by the per-episode `X-Relogin-Helper-Token` held in memory by `SubscriptionReloginHelper`, not the API bearer token. The body is exactly one of `{"code"}`, `{"notify":"phone-tap"}` or `{"notify":"macos-permission","permission"}`, capped at 1 KB, with no CORS. Answers 409 when no live helper holds the episode and 503 when the path is off. |

### Window lifecycle obligation ledger (Echo-local)

The enforcement plane behind governance windows (`core/WindowLifecycleObligationLedger`): duties compiled from source documents, evidence-gated admission/closure, per-duty executor-liveness, maturation-gated enforcement. Echo-local by design — every route refuses a foreign agent/scope before state access. See the [Window Lifecycle Obligation Ledger feature page](/features/window-lifecycle-ledger/).

| Method | Route | Description |
|---|---|---|
| GET | `/window-lifecycle` | Ledger status: compiled obligations, per-instance statuses, lifecycle state, executor bindings. |
| POST | `/window-lifecycle/compile` | Compile the obligation ledger from the current source-document bytes (SHA-recorded, source-spanned; uncompiled operative clauses fail). |
| POST | `/window-lifecycle/evidence` | Submit instance-bound evidence for a duty (nonce-bound; wrong-window or replayed evidence rejected). |
| POST | `/window-lifecycle/evaluate` | Evaluate duty predicates and executor-liveness without mutating state. |
| POST | `/window-lifecycle/tick` | Run one lifecycle tick — re-query evidence and executors, surface `open-unexecuted` findings. |
| POST | `/window-lifecycle/transition` | Request a lifecycle state transition; refused while any gating duty lacks evidence. |
| POST | `/window-lifecycle/native-admission` | Run the shipped between-window admission gate through the versioned adapter; exact input/output persisted, structural verdict never promoted to semantic proof. |
| POST | `/window-lifecycle/waiver` | Apply an operator waiver — exact payload digest approved post-creation by the locally auth-bound operator; core duties non-waivable. |
| POST | `/window-lifecycle/rollback` | Audited Echo-local rollback: ledger preserved read-only, manual ritual resumes, enforcement reported disabled. |
| POST | `/window-lifecycle/reenable` | Re-enable after rollback; requires repair evidence and a passing dry-run suite. |
| GET | `/window-lifecycle/enforcement` | Enforcement mode (`off` / `dry-run` / `enforced`) + maturation state. |
| POST | `/window-lifecycle/enforcement/record-shadow` | Server-derived graduation report from the stored ledger and adjudicated shadow audit (dry-run only; unadjudicated or hash-chain-broken rows refuse). |
| POST | `/window-lifecycle/enforcement/graduate` | Graduate dry-run → enforced on valid dual-lifecycle evidence; forged, reused, or caller-written provenance refused. |
| POST | `/window-lifecycle/enforcement/off` | Turn the enforcement plane off (neither ticks nor blocks). |

### Dedicated browser profiles

| Method | Route | Description |
|---|---|---|
| POST | `/playwright-profiles/provision` | Recent-dashboard-PIN route that creates a jailed, machine-local Chrome profile for one Google identity. The request accepts vault secret **names**, never secret values, and returns a phone-complete next step when password or MFA help is needed. |
| GET | `/passkeys/grants` | Agent-held Google passkeys (⚗️ dark, dev-gated `passkeys.enabled`): this machine's per-account passkey **grants**, the non-secret copies of grants it issued to peers, its confirmed **issuers** (machines whose signed passkey instructions it accepts), the revoke high-water mark, and whether the first grant is still blocked on issuer bootstrap. |
| POST | `/passkeys/grant` | Dashboard-PIN route (rate-limited like the mandate PIN routes). Body `{pin, email, googleCreatedAt?, targetMachineId?}`. Writes one grant for (account × THIS machine); with `targetMachineId` it signs a `passkey-cell` mandate with this machine's identity key and delivers it to the peer's `/passkeys/cell-action`. On a multi-machine agent the first grant answers `409 issuer-bootstrap-required` until a peer issuer is confirmed here. |
| POST | `/passkeys/revoke` | Dashboard-PIN route. Body `{pin, email, revokesGrantSeq?, targetMachineId?}`. Revokes the cell's grant instances up to a sequence (a later re-grant survives an older revoke), raises the local revoke high-water mark, drops the profile's passkey binding and — if a credential store exists — the stored credential. Stops THIS agent's passkey path only; live sessions and stored passwords remain. |
| POST | `/passkeys/issuer-add` | Dashboard-PIN route. Body `{pin, machineId, targetMachineId?}`. Confirms a paired, ACTIVE machine as a trusted issuer of passkey instructions on THIS machine (no trust-on-first-use; the peer is named from this machine's own registry). |
| POST | `/passkeys/issuer-remove` | Dashboard-PIN route. Body `{pin, machineId, targetMachineId?}`. Removes a machine from this machine's trusted-issuer set. |
| GET | `/passkeys/outbox` | This machine's durable **revoke outbox**: every peer revoke it issued with state (`pending` / `applied` / `escalated` / `closed`), attempt count, next attempt time and last result — never the signed bundle itself. |
| POST | `/passkeys/outbox/tick` | Run one re-delivery pass now (the server timer does this every 10 minutes): due entries are re-sent UNCHANGED on 1h → 6h → daily backoff, a peer seen online is pulled forward (never below a 15-minute floor), entries 30 days past issue escalate to one aggregated attention item per machine and stop, apart from one attempt when that machine is next online. |
| POST | `/passkeys/cell-action` | The signed-instruction receiver (Bearer transport; the Ed25519 signature, the expected-issuer set and the nonce ledger are the authority). Accepts a `passkey-cell` bundle only from a confirmed issuer, addressed to this machine, within 15 minutes (revokes never expire), once per nonce; refuses `account-follow-me` bundles. |
| POST | `/passkeys/revert-method` | Dashboard-PIN route. Body `{pin, accounts?}`. Restores a browser-profile account to the login method its passkey enrollment replaced; accounts with none are listed as `noPriorMethod`, never guessed. |
| GET | `/passkeys` | Per-cell view of THIS machine (granted, custody state, attempt rows, pauses, grant echoes, outbox rows, whether it is the secret-sync push authority) plus its peer exclusions. `?scope=pool` merges every peer through the pool reader's memo (marked with `ageMs`): each peer's condition — `observed`, `peer-offline` (rows still count), `excluded`, or `partitioned` (blocks enrollment and proofs) — its current-or-last-known rows, `degraded` + `degradedReasons`, and `singleMachine`. |
| GET | `/passkeys/pool-state` | What a peer reads (Bearer transport): this machine's publishable passkey state — canonical emails only, never a credential, entry key or signed bundle. A caller naming itself with `X-Instar-Machine-Id` must be an ACTIVE paired machine in this machine's registry (revoked, pending, de-paired and unknown machines answer 403). |
| POST | `/passkeys/pool-state/tick` | Run one pool read pass now (the server timer does this every 5 minutes): every peer queried once in parallel (5 s per peer, 5 s overall), classified with rope health, last-known rows persisted, one memo produced. |
| GET | `/passkeys/admission` | Read-only: `?action=enroll|prove|canary|repair|revoke&email=…` evaluates the pool-wide table (partitioned peer ⇒ no enroll/prove; suspended ⇒ canary only; stopped/kill switch ⇒ repair by degraded override only), the enrollment rate limit (one per cell per 30 min, three per account per day pool-wide), the same-account proof gap (6 h across machines) and any active throttle/risk pause. Honest about its inputs: the suspension record and lease-holder state are not published on this build and are reported as such. |
| POST | `/passkeys/exclude-peer` | Dashboard-PIN route. Body `{pin, machineId, targetMachineId?}`. Excludes a long-unobserved peer from THIS machine's pool checks (treated like `peer-offline`: its last-known rows still count); clears automatically when the peer is observed again. Also a `passkey-cell` mandate op for another machine. |
| POST | `/passkeys/include-peer` | Dashboard-PIN route. Body `{pin, machineId, targetMachineId?}`. Re-includes an excluded peer. |
| GET | `/passkeys/health` | This machine's per-cell **health** records (`healthy` / `degraded` / `breaker-open` / `unverified` / `unverified-stopped` / `rejected` / `security`, the next proof due time, the unknown backoff rung, the flapping flag, the Google-side removal state) plus the digest ledger (last buzz, last upsert, resolved). |
| POST | `/passkeys/health/outcome` | Bearer. Body `{email, outcome, origin?, reenrolled?, pin?}`. Records one proof outcome (`ready` / `failed` / `unknown` / `credential-rejected` / `removed-on-google` / `security`) for a LOCAL cell with an active grant (404 otherwise) and moves it through the health table; the two permissive provenances — `origin: "operator"` and `reenrolled: true` — additionally require the dashboard PIN: a `failed` arms one confirming proof an hour later; three confirmed weekly failures open the breaker; three unknowns make the cell unverified with a 7 → 14 → 28-day backoff and three more at the cap stop it; `security` is terminal until re-enrollment. Every transition is audited as states only. |
| POST | `/passkeys/health/digest/refresh` | Bearer. Run one digest pass now (the server timer does this every 5 minutes): advance the clocks (paused while the pool read path is degraded), build the ONE digest under `passkey-health:digest`, and upsert it when its ledger says so — a buzz at most once per 24 hours, security and suspension once per tick, peer-list changes silently; nothing left to report resolves the episode. Only the serving-lease holder narrates the pool; a non-holder narrates its own machine. |
| POST | `/passkeys/attest-google-removed` | Dashboard-PIN route. Body `{pin, email, targetMachineId?}`. Records the operator's attestation that the passkey was removed on Google when the read-only list check cannot run — shown as **attested**, never as removed; applies only to a cell that has a health record on the target machine (`no-cell-record` otherwise). Also a `passkey-cell` mandate op. |
| POST | `/passkeys/prove` | Dashboard-PIN route. Body `{pin, email}`. Runs the **cold proof** of THIS machine's cell for the account now: admission first (the pool-wide table, the 6 h same-account gap across machines, any active risk/throttle pause — a refusal is 409 `proof-refused` naming the reason; a peer that cannot be read refuses before any browser opens), then the host-wide browser seat (409 `seat-busy`), then the proof in the cell's own proof-only Chrome profile: cleared, confirmed signed out, the stored credential added to a virtual authenticator, the identifier filled, the passkey prompt's Continue pressed, the signed-in identity read, the credential removed and the profile signed out. `ready` needs all three: an observed assertion for the stored id, a single credential, the expected identity signed in; otherwise `failed` / `credential-rejected` (`removed-on-google` while a removal is pending/attested) / `security` (a different identity) / `unknown` (transport, risk page, throttled). The outcome is recorded into the cell's health with `origin: "operator"`; a risk page pauses the account for 7 days, a throttled prompt pauses the account for 24 h and the machine for 1 h. 404 without an active grant; 409 `no-credential` without a stored key (never creates a store); 501 for a `targetMachineId` other than this machine on this build; 503 without a proof browser. |

The quota-aware scheduler picks accounts reset-date-optimally ("use before reset")
and guarantees a long-lived session that hits its account's quota resumes on
another account (via `claude --resume`, which is account-agnostic, so the
conversation is preserved) rather than dying. Usage-wall rescue is on by default
when the pool has two or more usable accounts
(`subscriptionPool.wallRescue.enabled`): it moves a session stuck at its
account's usage wall to an account with room. There are two further automatic swap
triggers, both off by default in `.instar/config.json`: the **reactive** swap
(`subscriptionPool.autoSwapOnRateLimit`) fires AFTER a rate-limit escalation, and
the **proactive** pre-limit swap (`subscriptionPool.proactiveSwap.enabled`) moves a
session OFF an account BEFORE it walls, at a lag-aware measured `thresholdPct`
(default 80 — below the real limit because the polled reading trails real usage).
The proactive monitor does not swap UNTAGGED sessions (those on the default
login); when that login is under pressure it repoints the default login to
another account instead. The `/subscription-pool/swap` route is the manual lever;
`/subscription-pool/proactive-swap/check` runs one proactive pass on demand.

These routes are backed by three core classes: `SubscriptionPool` (the durable
account registry — login location only, never tokens), `QuotaPoller` (the
background poller that measures each account's live burn + reset windows), and
`QuotaAwareScheduler` (reset-date-optimal account selection + the swap continuity
guarantee). The swap itself drives `SessionRefresh` with an account-swap option so
the resumed session launches under the new account's `CLAUDE_CONFIG_DIR`.

The enrollment routes are backed by `PendingLoginStore` (a durable ledger of
in-flight logins — public code/URL/TTL only, never a token), `EnrollmentWizard`
(start a login + auto-reissue expired codes on a background sweep), and
`FrameworkLoginDriver` (spawns the framework's own login under the new account's
`CLAUDE_CONFIG_DIR` and scrapes the public code/URL). Enrollment ships dark — the
routes answer `200 { enabled:false }` until the wizard is wired.

Examples:

```bash
# List accounts and add one (login location only — never tokens)
curl -H "Authorization: Bearer $AUTH" http://localhost:4040/subscription-pool
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:4040/subscription-pool \
  -d '{"id":"claude-personal","nickname":"personal","provider":"anthropic","framework":"claude-code","configHome":"~/.claude-personal"}'

# Inspect, update, remove a specific account
curl -H "Authorization: Bearer $AUTH" http://localhost:4040/subscription-pool/claude-personal
curl -X PATCH -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:4040/subscription-pool/claude-personal -d '{"nickname":"personal-max"}'
curl -X DELETE -H "Authorization: Bearer $AUTH" http://localhost:4040/subscription-pool/claude-personal

# Refresh live quota for all accounts, then read one account's snapshot + burn rate
curl -X POST -H "Authorization: Bearer $AUTH" http://localhost:4040/subscription-pool/poll
curl -H "Authorization: Bearer $AUTH" http://localhost:4040/subscription-pool/claude-personal/quota

# Manually swap a session off a quota-exhausted account (continuity preserved)
curl -X POST -H "Authorization: Bearer $AUTH" -H 'Content-Type: application/json' http://localhost:4040/subscription-pool/swap \
  -d '{"sessionName":"my-session","exhaustedAccountId":"claude-personal"}'

# Proactive pre-limit swap: check status, then run one pass on demand
curl -H "Authorization: Bearer $AUTH" http://localhost:4040/subscription-pool/proactive-swap
curl -X POST -H "Authorization: Bearer $AUTH" http://localhost:4040/subscription-pool/proactive-swap/check
```

## /views
- `GET /views`

## /watchdog
- `GET /watchdog/status`
- `POST /watchdog/toggle`

## /whatsapp
- `GET /whatsapp/qr`
- `GET /whatsapp/status`
- `POST /whatsapp/send/:jid`

## /permissions

The Slack org permission gate (dark/observe-only by default — these routes are operator/internal, not surfaced in `/capabilities` until the enforce path is enabled in a later phase).

- `GET /permissions/decisions` — recent permission-gate verdicts from the observe ledger (operator review).
- `GET /permissions/scenario-suite` — the worked-example verdict suite (deploy-allow, junior-deny, ambiguous-clarify, social-engineering-deny, compromised-CEO step-up) with expected vs actual verdicts.
- `GET /permissions/registrations/pending` — list pending self-registration requests awaiting admin approval.
- `POST /permissions/registrations/register` — admin registers a Slack user with an org role (`{ slackUserId, displayName, role }`).
- `POST /permissions/registrations/approve` — approve a pending registration (`{ slackUserId, role }`).
- `POST /permissions/registrations/deny` — deny/drop a pending registration (`{ slackUserId }`).

## /whoami
- `GET /whoami`

## /work-queue

The unified work-intake and prioritization registry (`WorkQueue` — see the Work Intake &
Prioritization Queue feature page). Development-agent gated; 503 when dark.

- `GET /work-queue` — the current deterministic ranked list of normalized work items.
- `POST /work-queue/rescore` — recompute the ranking from live sources (pure compute, no durable writes).

## Maintenance and observability routes

See the Maintenance and observability routes reference page for what each field means.

- `GET /rate-limit/status` — RateLimitSentinel active throttle recoveries.
- `GET /write-admission` — write-admission mode, counters and recent refusals (503 when dark).
- `GET /sessions/claude-binary` — Claude binary retainer state.
- `POST /sessions/claude-binary/prune` — run one retainer prune pass.
- `GET /worktrees/agent-reaper` — per-worktree reap verdicts and reclaimable count.
- `GET /codex-arm-sweeper` — Codex arm session sweeper posture and counts.
