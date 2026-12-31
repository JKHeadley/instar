---
title: Job Scheduler
description: Cron-based task execution with priority levels and model tiering.
---

Define tasks as JSON with cron schedules. Instar runs them: most in an agent session, script jobs as plain shell commands.

## Job Definition

```json
{
  "slug": "check-emails",
  "name": "Email Check",
  "description": "Check email and summarize anything urgent",
  "schedule": "0 */2 * * *",
  "priority": "high",
  "enabled": true,
  "execute": {
    "type": "prompt",
    "value": "Check email for new messages. Summarize anything urgent and send to Telegram."
  }
}
```

## Job Types

| Type | Description |
|------|-------------|
| `prompt` | Spawns a Claude Code (or Codex) session with the given prompt |
| `script` | Runs a shell command |
| `skill` | Executes a slash command |
| `agentmd` | Resolves to `.instar/jobs/<origin>/<slug>.md` whose markdown body is the job spec. Lets job definitions live as full markdown files with YAML frontmatter instead of inline JSON. The built-in default jobs ship as markdown files. |

## Priority Levels

Jobs have `low`, `medium`, `high`, or `critical` priority. Higher priority jobs are executed first when multiple jobs are due simultaneously.

## Model Tiering

Each job can specify a model:

- **opus** -- Complex reasoning, analysis, long-form work
- **sonnet** -- General tasks, moderate reasoning
- **haiku** -- Quick checks, simple tasks, high-frequency jobs

A job with no `model` uses your agent's default model. `instar job add` writes `opus` unless you pass `--model`.

```json
{
  "slug": "health-check",
  "name": "Health Check",
  "description": "Run health diagnostics",
  "schedule": "*/5 * * * *",
  "priority": "critical",
  "enabled": true,
  "model": "haiku",
  "execute": {
    "type": "prompt",
    "value": "Run health diagnostics and report any issues."
  }
}
```

## Supervision tiers

Jobs can declare a `supervision` field that records how each step is meant to be validated. The field is a label: the scheduler does not add a validator because of it.

- **`tier0`** — Raw programmatic. No LLM validation. Fast, cheap, silent failures.
- **`tier1`** — LLM-supervised. A lightweight model (Haiku) validates each step. Observed failures.
- **`tier2`** — Full intelligent. A capable model (Sonnet/Opus) handles reasoning end-to-end. Handled failures.

The supervision tier is independent of the execution model — `tier1` may use Haiku for validation while the job runs on Sonnet, for instance. See [`docs/LLM-SUPERVISED-EXECUTION.md`](https://github.com/JKHeadley/instar/blob/main/docs/LLM-SUPERVISED-EXECUTION.md) for the design.

## Quota-aware backpressure

With quota tracking on (`monitoring.quotaTracking`, on by default for standalone agents), the scheduler checks a shared `QuotaTracker` before starting a job and drops lower priorities as quota tightens. The weekly usage percentages are set in `scheduler.quotaThresholds`:

| Weekly usage at or above | Jobs that still start |
|------|------|
| `normal` (default 75) | `medium`, `high`, `critical` |
| `elevated` (default 85) | `high`, `critical` |
| `critical` (default 92) | `critical` |
| `shutdown` (default 95) | none |

The 5-hour limit is checked too: at 80% only `critical` jobs start, and at 95% none do. Script jobs use no model quota, so these limits do not stop them. See the [observability page](/features/observability#quota-tracking) for how the underlying quota tracker works.

## Wake-time job reaper

When the host wakes from a sleep of at least a minute, the scheduler ends job runs that have been active for more than twice their `expectedDurationMinutes`, not counting time asleep. A run whose process is still doing work is kept.

## Gate retries

Job gates (preconditions evaluated before the job body runs) can fail transiently. The scheduler tries a gate up to 3 times, 5 seconds apart. If it still does not pass, the run is skipped and the skip is recorded with the gate's exit code.

## Default jobs

Instar ships built-in jobs that install on `instar init` and refresh on every update. See the [default jobs reference](/reference/default-jobs) for the complete list with schedules and supervision tiers.

When enabled, `guardian-activity-report-script` writes a plain-text report to `.instar/reports/guardian/`. The report shows whether each guardian job is enabled and separates unavailable run counts from zero runs. The script runs without a model and leaves interpretation of the findings to the guardian review.

## Legacy quota helper

`instar add quota` turns quota tracking on for an agent that has it off. Standalone agents have it on already.

## Managing Jobs

```bash
# Add a job
instar job add --slug daily-summary --name "Daily Summary" \
  --schedule "0 9 * * *" --priority medium

# List jobs
curl localhost:4040/jobs \
  -H 'Authorization: Bearer YOUR_AUTH_TOKEN'

# Trigger a job manually
curl -X POST localhost:4040/jobs/daily-summary/trigger \
  -H 'Authorization: Bearer YOUR_AUTH_TOKEN'
```

## The Schedule page

The "Schedule" page in the web console lets you manage jobs without typing commands. "Needs a look" lists jobs
that are late, failing or running long. "Coming up" shows what runs next, and "Everything else" holds
the rest, with a search. "Setup issues" names jobs that are not set up correctly, and "Runs and skips"
says why a run did not happen.

Tap a job to open it:

- "Run now" starts it once.
- The switch turns it off or on. Turning a job off stops scheduled runs. The page asks
  you first only when you switch off a job of high or critical priority.
- "Edit" changes a job of your own.
- "Make my own copy" lets you change a job that ships with Instar. From then on Instar no longer
  updates that copy. "Go back to the default" undoes this, and your version is kept for 30 days.

If Instar ships a new version of a job you switched off, the job stays off, and the change can be shown
to you. Switches and "Run now" act on the machine whose page you have open.

## When another machine takes over

When you use [several machines](/features/multi-machine), one computer holds the lease to run the schedule. If it goes away and
another takes over, some jobs may not be able to run there. Your agent looks for that. Every five
minutes the machines compare signed lists of their jobs. The lists hold names, schedules and switches,
not the contents of files.

If something is missing you get one notice, "Scheduled jobs need review after lease handoff", with the
reason for each job:

| Reason | It means |
|---|---|
| missing | The job does not exist on this machine. |
| disabled | It is switched off here. |
| pinned | It is set to run only on another machine. |
| dependency | A file it needs is not here. |
| conflict | The two machines have different versions of it. |

The same notice is not repeated more than once in 24 hours and clears itself when the jobs are
covered again. A machine that does not answer is reported as uncertain, not as fine.

For a run that was missed during the change, each job can say what to do with `catchUpPolicy`: `skip`
it, `run-once`, or `ask`. Without a setting it asks.

## Copying a job to another machine

A job you wrote yourself can be copied to another of your machines, so it is there when that machine
takes over. This is off until you set `multiMachine.jobDefinitionSync.enabled` to `true`, and with `dryRun` left on it
only shows what would be copied.

1. **Mark the job.** It needs `portable: true` and a list `requiredPaths` of the files it uses. The list
   may be empty. Paths that look like secrets or settings, such as `.env`, `credentials` or `config.json`, are refused.
2. **Approve sending** on the machine that has the job, with your dashboard PIN.
3. **Approve receiving** on the other machine, also with your PIN.

You approve exactly the content you saw. If the job changes, it needs a new approval. The copy is
encrypted for the receiving machine and never replaces a job that already exists there. If a copied file
is changed later, the job no longer runs. A job set to run only on one machine is not copied, and a copy
holds at most 64 files, 256 KiB each and 2 MiB in total.

You can take one copied job back, or take all copied jobs out of service at once.

## Telegram Topics

Jobs are quiet by default: a job reports only when a run fails or flags something that needs your attention. Set `telegramNotify` to `true` to hear from a job every time; it then gets its own topic in your Telegram group. Set it to `false` to hear nothing.

## For developers

One job:

| What | Route |
|---|---|
| Turn it on or off | `PATCH /jobs/:slug` with `{"enabled": false}`, or `POST /jobs/:slug/disable` and `POST /jobs/:slug/enable` |
| Start it now | `POST /jobs/:slug/trigger`, `POST /jobs/:slug/run` (refused while it is already running) |
| Save a change | `POST /jobs/:slug/save` (refused if somebody else saved in between, and for built-in jobs) |
| Own copy of a built-in job, and back | `POST /jobs/:slug/override`, `POST /jobs/:slug/unfork`, `GET /jobs/:slug/unfork-backups` |
| See why a script job was taken off its script, and put it back with a reason | `GET /jobs/:slug/supervision-hold`, `POST /jobs/:slug/supervision-hold/release` |
| Clear its saved state | `POST /jobs/:slug/reset-state` |
| Past runs | `GET /jobs/:slug/history` for one job, `GET /jobs/history` for all jobs and `GET /jobs/events` for live updates |
| Does it start with the short set of instructions? | `GET /jobs/:slug/job-mode`. `DELETE /jobs/:slug/job-mode-check` lets it try again after a failed check |

The whole schedule: `GET /jobs?scope=pool` holds the gaps under `pool.coverage`, `GET /jobs/reconcile` the
setup issues, `GET /jobs/categories` and `GET /jobs/category-report/:category` the jobs by group.
`GET /jobs/migration-status`, `POST /jobs/migration-confirm` and `POST /jobs/migration-abandon` belong to
the move from the old `jobs.json` file: look, confirm that it is complete, or roll it back.

Copying a job:

| What | Route |
|---|---|
| Look at, approve or stop sending | `GET /jobs/portable/export/:slug`, `POST /jobs/portable/export/:slug/approve`, `POST /jobs/portable/export/:slug/revoke` |
| Look at or approve receiving | `GET /jobs/portable/import/:source/:slug`, `POST /jobs/portable/import/:source/:slug/approve` |
| Take one copy back | `POST /jobs/portable/import/:slug/revoke` |
| Take all copies out of service, and allow copying again | `POST /jobs/portable/rollback`, `POST /jobs/portable/rearm` |

Machines ask each other through `GET /jobs/coverage-snapshot` and `POST /jobs/portable-bundle`. These calls run automatically.

The parts behind it:

- `JobCoverage` compares the job lists, and `JobCoverageMonitor` does it on a timer and sends the notice.
- `JobDependency` checks the files a job says it needs.
- `JobPortableBundle` packs a job for copying, `JobPortableSync` handles approvals and transfer,
  `JobPortableFs` reads and writes the files safely, and `JobPortableIntegrity` refuses a copied job
  whose files were changed.
- `AgentMdJobLoader` reads jobs from their files, `InstallBuiltinJobs` installs the ones that ship with
  Instar, and `JobCatalogReconcile` adds a missing one back.
- `JobRunHistory` records job runs, `SkipLedger` keeps why a run was skipped, and `JobReflector` writes a
  short look back after a job when `livingSkills` is on.
- `JobGateReceipt` hands the session what the job's check let through. `JobModelRoute` applies a model
  choice only when it is known to work. `JobCostReport` shows cost per job.

For [script jobs](/features/job-result-supervision) a second look at results is built. `JobResultTriage`
decides whether a result needs a real session, `JobTriageStateStore` keeps the limits on that, and
`JobTriageBackupCheck` reads a sample of the results that were called routine again. `ScriptJobSupervisor`
is one review a day across all script jobs. `JobAnomalyEpisodeStore`, `JobAnomalyNarrator` and
`JobAnomalyPusher` keep, word and send a finding. The model calls stay closed while `JobCostAuditReadiness` says no, which it does
for all jobs today.
