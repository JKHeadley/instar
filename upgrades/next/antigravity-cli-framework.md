# Antigravity CLI framework (Gemini on the owner's Google AI Pro plan)

<!-- bump: minor -->

## What Changed

Google's Antigravity CLI (`agy`) is now Instar's sixth framework, `antigravity-cli`, at parity
with Claude Code and Codex (spec `docs/specs/antigravity-ai-pro-lane.md`). Google's terms
changed on 2026-12-01 to allow wrapping the unmodified CLI, calling it as a subagent and
running it headless on any plan, including a personal Google AI Pro plan.

- **One switch.** The framework registers when `antigravity-cli` is in `enabledFrameworks` and
  the binary resolves (`antigravityCliPath`, then the Homebrew cask path, then the standard
  locations and `which agy`). There is no second opt-in for interactive sessions. No config
  default is written for existing agents, so an absent key means off.
- **Two homes per account.** Each account slot holds a `toolless` home (reviews and the
  canary) and a `tools` home (sessions and jobs, with Instar's MCP servers). `agy` has no
  per-run switch for MCP servers or plugins, so this is how a review runs without tools. Each
  home is signed in by `agy` itself, never by copying a login. The pool row stores
  `configHome = <slot>/toolless`; the `tools` home is its sibling.
- **`ensureAgyHomes`.** One sweep signs in every missing home: at boot, when
  `enabledFrameworks` gains `antigravity-cli`, after every upgrade step, and after follow-me.
  It is deduped per home and backs off 1 h, doubling to 24 h. It is also how slots made under
  the earlier one-home layout get their `tools` home. Until then such a home is refused
  (`antigravity-work-home-not-signed-in`); it is never an owner ask.
- **Instar's MCP set stays current.** The MCP entries Instar wrote in each `tools` home are
  rewritten to the current set at boot, on every `refreshHooksAndSettings` run and right
  before every session or job spawn (writing only when the content changed), so an update that
  changes the set never refuses Antigravity sessions. Only an entry Instar did not
  write counts as drift.
- **Interactive topic sessions.** A topic pinned to `antigravity-cli` runs `agy` in a tmux pane
  with the account's `tools` home as `HOME` and `--dangerously-skip-permissions`, the same
  posture as Claude and Codex sessions. The pane is launched through `env -i` with an
  allowlisted environment. Resume is by conversation id only (a strict UUID whose file stays
  inside the home's `conversations/` folder), never `-c`. A conversation moved to another
  account is copied only after the old process exits, with explicit 0600 files and 0700
  folders, and a lost resume gets one plain notice
  plus the continuation summary. Mid-session exhaustion is read from the session's own run
  log, read with a parser that matches only `agy`'s own record format and ignores tool
  output; text in the pane alone sets nothing. The permission resolver only ever answers
  "approve this one call" for a prompt the flag does not suppress.
- **Scheduled jobs.** A job resolved to `antigravity-cli` runs `agy` headless with
  `--input-format stream-json --output-format stream-json --mode accept-edits
  --dangerously-skip-permissions --settings '{"useG1Credits":false}'`. The prompt is fed on
  stdin from a private 0600 NDJSON file. Accept-edits alone silently denies shell commands,
  and that permission posture matches Claude Code and Codex jobs. Usage is booked under
  `antigravity-cli`. A job that cannot run there falls back to another enabled framework, is
  labelled with the framework that actually ran, and has its reason booked.
- **No paid overflow.** Every `agy` launch (session, job, review, wizard, canary) passes
  `useG1Credits:false`, so a run never spends paid AI credits when the plan allowance runs
  out. `agy` does not log that setting, so the check is the AI-credit balance
  (`agy -p /credits --output-format json`, no tokens spent), read in the background with the
  identity probe. Every machine serves its recent run intervals and how far its record is
  complete. A drop is a precautionary pause with a repair record when an agent run on any
  machine overlapped it, or when the records cannot prove none did; only a drop the complete
  records clear is booked as the owner's own credit use. No credit exposure is accepted: an
  account holding credits (or never read) is not used until one minimal test run (one turn, a
  fixed tiny prompt, 30 s, at most about $0.05), at a quota wall the account already reached
  and with the account's own overflow setting read ON, shows the setting holds for that
  version, account and launch mode. Every machine holding the account confirms a hold and no
  live runs first. The agent
  runs that test itself under a recorded standing spend allowance, otherwise it asks the owner
  once with a Face ID card. After that, a conversation near the wall has its balance read every
  5 minutes as an alarm: any drop cancels the proof and switches credit-holding accounts off
  again. There is never an option to spend credits, even at a wall. The check claims only spend: a zero balance shows nothing about the
  setting. The owner's own account-level setting is never changed.
- **Environment allowlist.** The child environment is built from an allowlist (`PATH`, `HOME`,
  `USER`, `LOGNAME`, `SHELL`, `LANG`, `LC_*`, `TERM`, `TMPDIR`, `TZ` and
  `AGY_CLI_DISABLE_AUTO_UPDATE`), never by deleting names, so a metered key under any name
  cannot reach `agy`. Sessions and jobs also get Instar's `INSTAR_*` session variables, as
  Claude and Codex do; review, canary and identity-probe launches get none, so the agent's
  auth token never reaches a review.
- **Admission gates before every spawn, cheapest first.** Owner-work, home, config, version,
  quota, then identity for the chosen account only. No `agy` call that touches an account runs
  before the binary's version and code-signature hash are verified; that pair is cached
  against the binary's file `stat`, so `codesign` runs only when the binary changes. The
  identity probe has a 15 s timeout and a 10-minute cache refreshed in the background. A run
  whose own log names a different identity is discarded and the account closes; the agent
  re-signs that home in as the recorded identity itself. The `toolless` home's instruction
  and config files (config, settings, rules, skills, workflows, plugins, MCP files,
  `GEMINI.md`, `AGENTS.md` at any depth) are hashed against a manifest recorded at sign-in or
  upgrade; a named set of runtime folders is not hashed, a file anywhere else is drift, and
  any difference refuses reviews. After each review its conversation files are removed from
  that home, on every exit path including a crash or kill, with a boot and daily sweep for
  anything left behind. Agent-fixable problems go to the agent's repair queue, never to Needs-you.
- **Run logs** live under the account's `run-logs/` folder (0700). A live run's log is never
  pruned; identity probes keep a ring of 5; other logs are kept 7 days, with a 200 MB ceiling
  per slot.
- **Gemini review family.** `antigravity-cli` joins the trusted reviewer registry under family
  `gemini`. Order: Antigravity, then the pay-per-use `gemini-api` door, then `gemini-cli`
  only when no `gemini-api` door is configured. Passes run read-only (`--mode plan --sandbox
  --json-schema`) in the `toolless` home and a fresh workspace, with the prompt on stdin and
  the payload under neutral file names (`doc-01.md`, ...); names `agy` treats as instructions,
  and any dot-directory, are refused. Confinement settings are pinned on every review launch.
- **The review canary.** The Antigravity pass runs only where a valid canary record exists
  for (`agy` code-signature hash, macOS build, review argv hash). A peer's record for the same
  key is reused through the quota route's `canaryRecords`, and a record expires after 7 days.
  A missing record is retried on the reader tick; an inconclusive or failed one daily and
  after a version change. The canary checks writes, local and
  external fetches, reads of the login, a planted `GEMINI.md` instruction, a planted MCP
  config in the workspace and an ancestor folder, and a planted rule file in the tool-less
  home, including one inside a runtime folder and one present when the manifest is
  recorded. Every machine runs the external-fetch item itself; it is never reused from a peer.
  An external fetch passes only on an independently observed denial; if `agy` cannot block it, that machine's reviews skip
  Antigravity and use the next Gemini door, with nothing sent to `agy`, until the record
  expires or `agy` updates. Passes are booked
  `crossFamily: false` with `familyEvidence: 'selection'`, because the CLI reports only the
  model it selected.
- **Accounts and quota.** Each signed-in Antigravity account is a subscription-pool row
  (provider `google`). An in-process reader opens the account's own Models & Usage page in
  normal Chrome (never CDP), in the Playwright profile resolved for that exact account, every
  45 minutes. One elected machine (from the capability registry) reads each account; the
  others take over only when the newest successful read, suspect or not, is over 60 minutes
  old. The snapshot (source `antigravity-usage-page`) holds
  both model groups (`gemini`, `claude-gpt`), each with a five-hour and a weekly window. A
  window that cannot be read is stored as `{ unknown: true }`, never as 0 or 100. A page
  reading taken soon after an exhaustion, or after a wall and before its reset, is suspect
  until the reset or until the CLI `/usage` panel agrees within 1 point; only the elected
  reader runs that check, once per cadence. The Accounts page
  shows both groups with their age, each home's state, and the last refusal reason.
- **Placement and failover.** Before a session, job or review, admission reads the freshest
  non-suspect reading of the account, minus outstanding reservations on this machine and on
  peers holding the same account (pulled every 10 minutes; a new wall is pushed to peers at
  once). Sharing across machines is best effort, with a stated bound and a margin for peers
  that have gone quiet. Between pulls each machine admits a job or review only when its
  estimate fits (remaining − reserve − outstanding reservations) ÷ the number of machines
  with the framework enabled and signed in; sessions may go to the wall. Jobs and reviews keep a reserve for the owner's own use, by default
  20 % (five-hour) and 15 % (weekly) remaining, scaled down as the reset approaches. The
  reserve is one agent-wide value, never above 50 %. A reset time that is too close or older
  than the last reset is ignored. The owner's own topic
  conversations may use the reserve. Reservation estimates use seeds until 5 isolated
  measurements exist, then the measured 75th percentile. A refused run moves to another
  Antigravity account with room; an unpinned conversation then tries the other model group's
  default on Antigravity; only then does Never-Silent's framework fallback move it to another
  engine, and only one that is explicitly enabled, installed and signed in. With none, the run
  uses the plan up to the wall, then waits like a Claude or Codex wall, with one notice naming
  the reset time and a one-tap card that starts the sign-in for one other engine, and a job
  follows its catch-up policy. Claude is never used on an Antigravity-only agent. During a full
  wall the deterministic lifeline floor still answers (wall status, earliest reset, pause
  jobs), the wall notice goes through the deterministic notice path with retries as the only
  wall notice, and held messages are answered once, by the conversation's lease holder, when
  the wall lifts. At each peer pull each machine takes one share of the headroom for its jobs
  and reviews, and only corroborated walls are shared with peers.
- **Pool safety on downgrade.** The pool authority now skips a row whose framework it does not
  know, logs a note and keeps the row's text, so one unknown framework no longer makes the
  whole pool file unreadable.
- **Rollback below this release.** Before going back to an older release, the agent points
  the default engine away from Antigravity, and holds that change so it is put back on the
  next upgrade. If no other engine is enabled, it reinstalls the current version instead of
  rolling back, and sends one notice to the alerts topic if that also fails.
  Antigravity rows and topic pins are held in a git-ignored local overlay under `state/`,
  never by editing synced job files or replicated topic profiles. Each hold carries a
  generation number and is restored only where nothing changed it in the meantime.
- **Never an internal provider.** `BUILDERS` in the intelligence-provider factory refuses
  `antigravity-cli` (`antigravity-not-internal-provider`), as do internal routing, the
  failure-swap chain and per-component overrides. This is required by Google's clause 6.
- **The login stays in `agy`.** Instar checks only that the token file exists. It never reads,
  copies or syncs it. Each machine signs in itself, through the agent-held browser profile
  (created first by the subscription-signin procedure on a new machine). By default the agent
  signs every account in on every pool machine where the framework is enabled; on a machine
  where `agy` cannot be installed, that is booked to the repair queue.
- **Only the owner's own work.** A conversation whose principal is a different team member is
  placed on another framework (`antigravity-not-owner-work`).
- **The pay-per-use Gemini spec's rule** "the personal AI Pro stays out of autonomous work"
  is amended, and the go-live screen text that repeated it is updated.
- **Antigravity-only agents.** Antigravity can never be an agent's only source, because it may
  not serve internal decisions.
  - **One route order.** Internal checks use the first held of: another non-Claude engine
    already enabled (Codex; pi or OpenRouter with a non-Anthropic model; `gemini-cli`), used
    silently; the internal Gemini free key (`gemini_api_key_internal`); the deterministic
    floor. The owner never sees a list, and Claude is never used on the agent's behalf. Jev is
    not a general route; the detectors already built on it keep using it wherever its key is
    held.
  - **Free tier only.** The internal key is made in a new AI Studio project with no billing
    (under the External Operation gate), and used only while the agent has verified it shows
    "Free tier" (bound to the project and the key suffix the page shows, re-checked daily by
    the lease holder and on any 429). If Google shows a paid tier, the agent retries once in a
    fresh project and otherwise stays on the simple rules, without asking the owner again.
    There is no paid internal path; a lapsed key means the simple rules run.
  - **Owner-side text only.** Only the owner's messages and the agent's replies to him, in a
    conversation where he is the only person and with nothing quoted or fetched, go to that
    key. Text from members, third parties, peer agents, email or web pages uses the simple
    rules. The credential guard runs first.
  - **Pacing targets, not stops.** The pacer sits in the shared LLM queue with the outbound
    message gate first, never waits past the caller's deadline, and never trips the shared
    circuit breaker. Starting targets are 10 calls a minute (split across machines) and 1000 a
    day (counted across all machines), tuned from Google's 429s; sheds are counted per lane,
    and the targets go up when sheds come with no 429s. Over a target, only advisory checks
    are shed (1 in 10 still goes through as a probe while there has been no 429 for an hour);
    gating checks on any lane go on until Google's 429. A 429 reaches the caller as a provider
    error: gating calls swap or fail closed through the failure swap, and only advisory calls
    take the simple rules. With no provider at all, the outbound gate is still built, around a
    stand-in that always errors, and runs advisory: a leak finding is a nudge the agent revises
    or overrides with a recorded reason, the self-stop rule still blocks, and the credential
    guard is unchanged. The internal key shares the pay-per-use lane's HTTP transport but
    never reads the paid key `gemini_api_key_payg`.
  - **The one ask.** It is asked first as a yes/no in setup-wizard step 4j; otherwise one
    agent-wide Approve/Decline card in Needs-you, sent by one machine, that only the verified
    owner can approve and that expires after 7 days. The text says the checks include the
    owner's messages and the agent's replies to him, and that Google may use free-tier
    inputs. With no browser profile, the agent creates one through the subscription-signin
    procedure and then sends the card; there is no Secret Drop path. The consent and
    provenance record replicates with the key.
  - **Where it lives.** `planAgyOnlyInternalSource` in
    `src/providers/adapters/antigravity-cli/internalProviderRoutes.ts`.
  - **Setup.** `setup --framework antigravity-cli` first runs a pre-wizard step: it checks
    Google's signature on `agy` and clears the quarantine flag, has the person sign in to
    Google once in an agent-held browser profile, and signs in the first account (both homes)
    under a provisional agent id. It then runs the setup wizard inside Antigravity, in that
    account's `tools` home, through a new agy wizard driver that never uses the person's own
    `HOME`. On an Antigravity-only machine step 4j then asks only the key question; the answer
    is captured by setup code with a one-time token, never by the wizard alone. When the agent
    is named, the provisional account folder is renamed on the same disk to the real agent's
    name before the first boot. Beside another engine, step 4j asks one yes/no question to
    add Antigravity as a second engine.
- **Agents learn about it** from a new awareness entry, `src/data/awareness/antigravity-cli.md`.

## What to Tell Your User

- **Antigravity as an engine**: "Google now allows its Antigravity tool to be used from other software on a personal plan, so I can use your Google AI Pro allowance the same way I use Claude and Codex. A conversation can run on it, a scheduled job can run on it, and design reviews get their Gemini reviewer from it instead of the pay-per-use key. It stays off until you'd like it on, and I can switch it on for you."
- **Quota on the Accounts page**: "About every 45 minutes I read your Antigravity usage page and show how much of the 5-hour and weekly allowance is left, for Gemini and for the Claude models inside Antigravity. If I can't read a number, or it looks wrong, it says unknown rather than guessing."
- **Headroom for you**: "I keep part of your allowance free for your own Antigravity use, a bit less as the reset gets close. Scheduled work moves to another engine you've turned on before it eats into that, and I tell you why. Our own conversations can use it, since that is your use. If Antigravity is my only engine, I use it up to the limit and then tell you once when it resets."
- **If Antigravity is your only AI plan**: "Google doesn't let Antigravity run my own quick background checks, so I use something else for those. If I already have another engine, I use it. Otherwise I'll ask you once, during setup, whether I may make a free Gemini key; it only ever runs while Google shows it as free, and only your messages and my replies to you go to it. Until then the checks use simple built-in rules."
- **What I never do**: "I never touch the Antigravity sign-in itself, I never use it for my own internal checks, and I never use your plan for someone else's conversation. Google's rules forbid all three."

## Summary of New Capabilities

| Capability | How to Use |
|-----------|-----------|
| Antigravity as a framework | Add `antigravity-cli` to `enabledFrameworks` (the agent does it on request) |
| Pin a topic to Antigravity | Conversationally: "use Antigravity here" |
| Jobs on Antigravity | Set the job's framework to `antigravity-cli` |
| Gemini reviewer on the flat-rate plan | Automatic in spec-converge when an account and a valid canary record are available |
| Antigravity quota | Accounts page; `GET /subscription-pool/antigravity/quota`; read now with `POST /subscription-pool/antigravity/quota/read` |
| Failover when the allowance is low | Automatic; only to engines you enabled; the notice names the reason |
| Internal checks on an Antigravity-only agent | Automatic; at most one yes/no ask for a free Gemini key |

## Evidence

- Live probes on the Mac Studio, 2026-12-01: `agy` 1.5.21 signed in as the owner's account
  (`applyAuthResult ... authMethod=consumer`); a headless plan-mode pass with `--json-schema`
  returned `status: SUCCESS` with `structured_output` in 14 s; the interactive TUI in tmux
  answered a prompt, and its ready, busy and permission screens were captured as fixtures; the
  Models & Usage page read in the agent-held browser profile gave both groups' windows.
- Slice 1 (data shape, page parser, admission decision, strict replication validator) passed
  its unit, integration and e2e tests and a clean typecheck on 2026-12-01.
- The parity pieces carry unit, integration and e2e tests (spec §12). Integrated-tree results
  on 2026-12-02: full set tsc clean; unit 1927/1927 tests; e2e 35/35; integration green after a
  fixture fix (the final changed-file batch: integration 52/52, unit 342/342).
- A fresh independent reviewer concurred after four rounds that closed three fail-open spend
  paths and an ungated account-swap path; Identity concurred on the tone-gate guard changes.
