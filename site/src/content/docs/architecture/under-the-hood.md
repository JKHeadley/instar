---
title: Under the Hood
description: How dozens of background systems keep your agent alive, responsive, and self-healing.
---

Instar exists so that an AI can be an agent you rely on: one that remembers, finishes what it starts and stays the same agent through restarts, updates and moves between computers. In short, your conversations and jobs run as Claude Code or Codex sessions; a server on your computer supervises them, keeps their memory and runs the checks around them.

Your agent isn't just a model in a terminal. Behind every session, **dozens of background systems** work continuously to keep things running — recovering from crashes, delivering messages reliably, syncing state across machines, and cleaning up after themselves.

**None of these were designed upfront.** Every system on this page exists because something actually broke in production. Sessions stalled silently, messages vanished, laptops slept and agents went brain-dead, logs filled disks, orphaned processes ate memory. Each problem showed up during real usage, got diagnosed, and got solved — then the solution became a permanent part of the platform. This isn't speculative architecture. It's dozens of battle scars turned into armor — and the count grows over time as new failure modes show up and earn permanent solutions.

This page gives you the bird's-eye view. Scan the overview, then open any category to look inside the engine.

## The Nine Categories

| Category | What It Does | Processes |
|----------|-------------|-----------|
| [Session Management](#session-management) | Catches crashes, recovers sessions, keeps you from losing work | 4 |
| [Health Monitoring](#health-monitoring) | Watches the agent's own health and alerts when something degrades | 4 |
| [Core Infrastructure](#core-infrastructure) | Updates, config hot-reload, sleep recovery, process integrity | 24 |
| [Messaging](#messaging) | Reliable message delivery, intelligent routing, notification batching | 5 |
| [Agent Network](#agent-network) | Discovery and communication between agents (Threadline) | 18 |
| [Dashboard & Streaming](#dashboard--streaming) | Real-time terminal output and session monitoring in your browser | 3 |
| [Housekeeping](#housekeeping) | Cleans up zombie sessions, rotates logs, prunes old data | 9 |
| [Lifecycle](#lifecycle) | Sleep/wake recovery and graceful shutdown | 2 |
| [Platform Services](#platform-services) | Quota tracking, commitments, evolution, memory monitoring | 9 |

---

## Session Management

**The safety net.** Four systems work together in layers — each catches what the previous one misses.

<details>
<summary>See the 4-layer recovery stack</summary>

### SessionWatchdog
Polls every 30 seconds for stuck bash commands. If a command has been running longer than 3 minutes, it asks an LLM: "Is this legitimately long-running (like `npm install`) or actually stuck?" If stuck, it escalates through Ctrl+C → SIGTERM → SIGKILL, giving the session time to recover at each step. Sessions almost always survive — the nuclear option (killing the whole session) requires a process to survive both SIGTERM and SIGKILL twice.

### SessionRecovery
The fast mechanical layer. Analyzes the conversation JSONL file to detect these failure patterns:
- **Tool stalls** — Claude sent a tool call but never got a result back
- **Crashes** — Process died with an incomplete conversation
- **Error loops** — Same error repeated 3+ times
- **Context exhaustion** — The conversation has run out of context window

When detected, it respawns the session, first truncating the conversation to a safe point for crashes and error loops. No LLM needed — detection is mechanical.

### TriageOrchestrator
The intelligent layer (off unless `monitoring.triageOrchestrator.enabled` is set). Has 9 battle-tested heuristic patterns that run before any LLM call, including:
- Session dead → auto-restart
- Message lost (prompt visible but message pending) → re-inject
- JSONL actively being written → wait and check back in 5 minutes
- Fatal errors (out of memory, segfault) → auto-restart
- Context exhausted (≤3% remaining) → auto-restart

Only when no heuristic matches does it spawn a scoped Claude session to diagnose the problem. Even then, deterministic safety predicates gate every auto-action — the LLM can suggest, but only verified conditions trigger automatic recovery.

### SessionMonitor
The proactive eye. Polls every 60 seconds to classify each session as healthy, idle, unresponsive, or dead. Feeds problems into the recovery stack before users notice. Won't spam you — one notification per issue, with a 30-minute cooldown per topic.

**How they connect:** SessionMonitor detects the problem → SessionRecovery tries a fast fix → if that doesn't work, TriageOrchestrator runs heuristics → if those don't match, it spawns an LLM diagnosis. Meanwhile, SessionWatchdog independently catches stuck commands at the process level.

A scheduled job that fails several times in a row raises an alert: after two failures for a critical or high-priority job, after three for others. The job itself is not switched off.

### Codex wedge self-recovery (StuckInputSentinel escalation)

A codex conversational session can **wedge**: the server is healthy and a message was delivered, but the session sits paused with the injected message stuck at the prompt, never draining into a turn. The **StuckInputSentinel** already detects this (marker-based) and nudges the prompt with keypresses — but live, keypresses weren't always enough; the session needed a full server restart + queue replay.

This escalation lets a codex agent heal itself with no external nudge, across a process boundary: the detector runs in the server process, but the restart authority (`ServerSupervisor` + queue replay) runs in the lifeline process.

- **SessionRecoveryChannel** — the cross-process request/ack channel. The server-side sentinel writes recovery *requests* (sole writer of the request file); the lifeline writes *acks* (sole writer of the ack file) — single-writer-per-file, atomic, so the two processes never race. It also holds a **durable** restart cooldown: a server restart wipes the sentinel's in-memory loop-guard, so the cooldown that prevents a restart loop has to survive on disk.
- **SessionRecoveryConsumer** — the lifeline-side executor. Reads tier-C requests and performs `ServerSupervisor.performGracefulRestart` + queue replay, **dry-run-first**, refusing to restart while the durable cooldown is active and deduping on attempt id. It is the *authority* half: the sentinel only signals; the consumer decides and acts.

For planned restarts, `PlannedRestartVerifyGuard` checks the verifier's durable in-flight marker and live child process before the supervisor or foreground watcher consumes a restart request. It holds an ordinary request for up to three hours while a verification runs; the verifier pauses new starts until that request is consumed. Explicit forced restarts retain their override.

Ships **dark** behind `monitoring.codexWedgeRecovery` (default off, dry-run first) on the Graduated-Feature-Rollout track. With no config it is byte-for-byte the legacy keypress-only behavior.

### PendingInjectStore (queued messages survive restarts)

When a session is spawned for an inbound message, the message is typed in only after the session finishes booting — tens of seconds on codex. That in-flight inject used to be process-local: a server restart in the window silently dropped the user's message while the terminal session survived at an idle prompt. The **PendingInjectStore** makes the in-flight inject durable — one JSON record per pending inject, written at spawn, cleared only after the message is actually injected. On boot, `SessionManager.recoverPendingInjects` sweeps survivors: still-alive sessions get their message re-delivered through the normal readiness path; dead or stale records are reported loudly through DegradationReporter and retired. Delivery is deliberately at-least-once — a rare duplicate beats a silent drop.

</details>

---

### Protected pull request approval

`GreenPrAutoMerger` records the configured GitHub repository and lists pull requests waiting for a code-owner review. Each waiting entry includes the pull request title, the protected paths it changes, and its exact head commit. The Needs-you list uses that information to show what needs approval and link to the changes.

When `github.ownerApproval.enabled` is on, the server verifies the phone's signed request, and `GithubOwnerApproval` checks that the pull request is still open at the displayed head and eligible. It reports success only after GitHub shows a new approval from the owner on that commit. If the approval lands on a different commit, it places the pull request on hold. The phone approval feature is off by default.

## Health Monitoring

If a background check such as an update check or a session poll fails, the server keeps running. The log names the task and records the first error, then reports the same failure at 10, 100, 1,000 occurrences and so on. Counts start over when the server restarts.

**The self-awareness layer.** The agent continuously checks its own health and tells you when something breaks.

`StudioServingTrace` is an incident recorder for investigating periods when an agent's server stops answering. It stays off during normal operation. In an authorized, time-limited capture, it records timing for named server operations so the operator can compare them with an independent health probe. The file stays on the machine and excludes message contents, command arguments and raw paths. A missing event is inconclusive, since a stall or cutoff can prevent buffered events from reaching disk.

<details>
<summary>See the monitoring systems</summary>

### CoherenceMonitor
Every 5 minutes, runs checks across 5 categories: process integrity (is the binary stale?), config coherence (does the file match what's in memory?), state durability (are state files intact?), output sanity (is the agent producing reasonable responses?), and feature readiness (are tokens and credentials properly set?).

### SystemReviewer
Every 6 hours, runs deep functional probes — not just "is this component alive?" but "does it actually work?" Tests session spawning, scheduler health, messaging connectivity, and platform resources. Trends results over a 10-review window to detect persistent failures vs transient blips.

### StallDetector
Monitors message delivery. When a message is injected into a session and gets no response within 5 minutes, it verifies whether the session is truly stalled (not just busy), then triggers the recovery pipeline. Also tracks "promise detection" — when the agent says "working on it" but never follows up.

### DegradationReporter
Event-driven — fires whenever a system falls back from its primary path to a secondary one. For example, if SQLite-backed memory fails and falls back to JSONL, the reporter logs it and files a bug report. A Telegram notification is sent only if `monitoring.degradationReporter.notifyUser` is on (off by default). Ensures no fallback happens silently.

</details>

---

## Core Infrastructure

**The invisible plumbing.** You never think about these until they save you.

<details>
<summary>See the infrastructure systems</summary>

### AutoUpdater
Checks for new versions every 30 minutes. When an update is found, it coalesces rapid-fire releases (waits 5 minutes for additional updates before acting), checks if there are active sessions (defers the restart while any session is actively working), and handles the restart cleanly. Can be disabled in config.

### GitSyncManager
For multi-machine setups, Git-based state synchronization groups commits over 30 seconds. The hourly `git-sync` job runs only when enabled and is off by default. Simple conflicts are merged automatically. A language model can help with complex conflicts, and unresolved cases go to a person.

### CartographerRootRegistry
The project-identity boundary for Cartographer. `CartographerRootRegistry` resolves
each topic through its explicit project binding, keeps a separate map namespace per
checkout, and supplies one root/report pair to navigation, health, and authoring.
`CartographerRootAuthority` verifies the canonical repository and exact revision;
missing proof permits only the free structural map, while contradictory or drifted
proof refuses paid writes. Every eligible bound root is repopulated at boot, and
the machine-local evidence log and inactive cache set remain bounded.

### CoherenceJournal
The multi-machine "diary" writer (P1 of the coherence initiative). Each machine appends per-kind event streams — topic placement (with the reason it moved), session open/close/reap, autonomous runs with their artifact paths — so "what happened where, and where are the files?" is answerable from local disk. Emits are non-blocking memory hand-offs (a background flusher owns all disk I/O), crash repairs are counted, restores-from-backup are detected via incarnation tokens, and a strict per-kind schema keeps free text and secrets out. Signal-only by design: nothing ever kills, spawns, or moves anything based on journal data — the companion `CoherenceJournalReader` (a deliberately separate module, so a lint can ban actuators from importing it) serves the merged bounded read view behind `GET /coherence/journal`. The local journal is on by default; per-kind retention keeps placement history effectively forever.

### JournalSyncApplier
The receive/serve engine of coherence-journal replication (P1.3). On the serve side it reads THIS machine's own durably-flushed stream from a peer-requested sequence number and returns a bounded batch (256KB cap — never a giant single response). On the receive side it durably appends a peer's entries under that peer's machine id, binding every entry to the AUTHENTICATED envelope sender — an entry claiming to be from a machine other than the one that sent it is counted as forged and dropped (first-hop-only trust: no machine can relay or invent another machine's history). Gap detection marks a replica stream `suspect` rather than silently skipping sequence numbers.

### PeerPresencePuller
The 30-second heartbeat that keeps a machine's view of its peers honest. Each tick it pulls every registered peer's session-status over the signed mesh channel, records who answered (feeding "is the Mini actually reachable?" rather than guessing), and piggybacks the coherence-journal advert exchange — a peer's response carries its own stream heads, so delta requests ride an existing cadence instead of a new polling loop. A peer coming back online after an outage is observed HERE, which is what re-arms recovery work that was waiting for it.

### WorkingSetManifest
The pure "what files make up this conversation's workspace on this machine?" computation (P2.1 of the coherence initiative). Candidates come from durable evidence only — the `autonomous/<topic>.*` filesystem convention plus every artifact path the topic's own journal stream recorded — never from anyone remembering to declare anything. Every candidate is canonicalized and jailed (symlinks at the final component refused; escapes counted, never served), hashed (sha256 is the only decision key; mtime is display-only), scanned for credential shapes (flagged files are listed but never transferred — an honest refusal, not a silent skip), and capped (per-file, headline exemption for the topic's own `.local.md`, max 64 files). When the topic's run is still live, every entry is marked "still being written" so a mid-run snapshot is never served.

### WorkingSetPull
Both sides of the "files follow the conversation" transfer (P2.2). The serve side answers a peer's pull from a manifest recomputed FRESH on every request — there is no generic remote file read; a path outside the fresh manifest is refused. Files travel in 1MB slices (one giant response was the laptop's documented freeze root-cause), each slice carrying a cheap consistency anchor so a file rewritten mid-transfer restarts cleanly from zero instead of assembling a Frankenstein copy — bounded retries, then one honest "this file won't sit still." The receive side treats every peer-supplied path as hostile, verifies the whole file's hash before a single byte lands, and NEVER overwrites: a divergent local file keeps its place and the incoming copy lands alongside it (capped at two, idempotent for repeated identical arrivals). A busy producer answers "busy" and the caller backs off without burning recovery budget.

### WorkingSetPullCoordinator
The piece that makes the file transfer FIRE (P2.2). Three triggers share one pipeline: a conversation arriving on this machine (the moment the receiver knows it owns the topic), an explicit "go fetch this topic's workspace" call, and a producer machine coming back online (which drains its written-down pending fetches one at a time — a machine that just woke holding ten topics' files isn't mobbed by ten simultaneous pulls). Producers are nominated from journal evidence — every machine the diary shows actually MADE artifacts for the topic, not just the last owner — capped at three with the excess named, never silent. One pull per topic at a time; a repeat move at the same ownership epoch is deduped through a restart-proof window; everything defers under host pressure.

### PeerVisibilityGuard
The mesh-health rider (P2.2) earned from the Mini's ten invisible hours: a machine revoked with no record of who-or-why gets flagged the moment it's seen (once, across reboots — a crash-loop can't re-spam it), and a machine that should be in the pool but has gone silent past a 30-minute grace produces one calm notice naming it AND naming any topic workspaces stranded on it. A machine that keeps dropping and returning collapses to a single "it's flapping" notice. Hygiene signal only — it detects sloppy state, never judges legitimacy, and clears silently when the machine returns.

### PendingPullLedger
The durable "files I still owe you" notebook (P2.2) — the EXO case, solved. A pull whose producer machine is asleep, unreachable, or wrongly evicted doesn't die at a retry limit; it's written down durably and re-fires the moment that machine returns. All six things that can write to it go through one serialized funnel (the exact lost-update race that caused a notification flood gets closed at birth), a corrupted notebook is quarantined with one honest notice — never silently read as empty — and a record that goes a week unrecovered surfaces once instead of forever.

### AutonomousSessions
The shared helpers behind multi-session autonomy: which topics have an active autonomous job right now (each topic's run lives at `.instar/autonomous/<topicId>.local.md`), the stable run-id derivation that lets monitors and the coherence journal name a specific run, and the parsing of run state (goal, duration, end time) that the can-start gate, the session clock, and the stop hook all share. One source of truth for "what's running" instead of three slightly-different parsers.

### ApprovalLedger
The durable record of operator approvals (PIN-gated decisions like mandate issuance). Every approval is appended with what was approved, when, and under which authority — so "did the operator actually authorize this?" is answerable from disk long after the chat scrolled away. Append-only and signed row by row: a tampered entry fails verification.

### MeshUrlAdvertiser
Keeps each machine's reachable URL fresh in the machines registry. Tunnel URLs rotate (quick tunnels get a new hostname every restart), so peers would otherwise keep dialing a dead address; the advertiser publishes the current URL on a cadence and peers pick it up on their next presence pull. The reason "the Mini moved networks" doesn't mean "the Mini vanished."

### PeerEndpointRecorder
The single chokepoint that records a peer's *fast ropes* (Tailscale/LAN endpoints) into this machine's registry. On a git-less personal 2-machine setup the registry-sync git channel never runs, so each machine only ever learned the other's flaky Cloudflare URL — and the lease, forced onto that one rope, would false-flip `holdsLease` on a Cloudflare hiccup and freeze session revival. `PeerEndpointRecorder` closes that by carrying each machine's validated self-endpoints inside the already-signed lease RPC bodies (broadcast, pull request, and pull *response*) and recording them against the **authenticated** sender — never a self-asserted body field; the pull-response path records only after the responder identity is cryptographically verified. It is idempotent (skips an unchanged set), and absence is a no-op, never a wipe. On by default (`multiMachine.meshTransport.enabled: false` turns it off); the resolver remains the dial-time authority.

### MeshEndpointValidator
The shared, defense-in-depth validator both `PeerEndpointRecorder` (ingest) and `PeerEndpointResolver` (dial-time) run an advertised endpoint set through before trusting it: per-kind host rules (Tailscale `100.64/10` CGNAT, LAN RFC-1918, Cloudflare public HTTPS) with loopback/link-local/metadata addresses rejected, a `MAX_ENDPOINTS` cap, a URL-length bound, and drop-element-and-log on any bad entry (fail-closed). Validation is hardening, not authority — a spoofed endpoint that slips a check still becomes a *failed rope* the resolver demotes, never a trusted one.

### LiveConfig
Watches `config.json` every 5 seconds for changes. When a value changes, it emits events so other systems can hot-reload without a server restart.

### SleepWakeDetector
Ticks every 2 seconds. If the gap between ticks exceeds 10 seconds, your machine slept. On wake, it fires an event that triggers: tunnel and Slack reconnection, a tmux session check, and clean-up of stuck job runs. Without this, opening your laptop would leave the agent looking online but actually broken.

### CaffeinateManager
macOS only. Runs `caffeinate -s` to prevent your Mac from sleeping while the agent is running. Monitors the process every 30 seconds and restarts it if it dies.

### ProcessIntegrity
Freezes the running version at startup and compares it to what's on disk. Detects when `npm install -g` updated the binary but the running process still has old code in memory.

### ForegroundRestartWatcher
When running without a supervisor, watches for restart signals (written by AutoUpdater after an update). Notifies you, waits 3 seconds for graceful shutdown, then exits so the process manager can restart with the new code.

### TickSerializer
Serializes overlapping calls to an asynchronous "tick" without dropping any of them. At most one evaluation runs at a time and at most one more waits behind it; callers that arrive while one is already waiting share it. Every caller therefore receives the result of an evaluation that started at or after its own call, and a failed in-flight evaluation does not reject the callers waiting behind it. It replaced a "skip if already ticking and return the last snapshot" guard, which handed an explicit caller a stale read — `null` before the first save — whenever a background tick happened to be running. Its one method is `run(evaluate)`. `WindowRunLivenessAuthority` and `WindowRunCadenceExecutor` each hold one, so an HTTP tick that races the server's background tick waits for a fresh result.

### CredentialSwapExecutor
Ships dark on the fleet (on a development agent it runs in dry-run). The staged-exchange primitive of live credential re-pointing: it MOVES an account's OAuth credential between two config-home "slots" without restarting the sessions reading them (the `claude` client re-reads its store on the next API call). The `CredentialSwapExecutor` exchanges (never copies) the two slots' credentials through a crash-proof sequence — stage an escrow copy and journal `begin`, exchange keychain-first then config-second, verify each slot on its **account identity** via the profile-endpoint oracle, commit with the escrow retained, then re-verify ~90s later before deleting the escrow. It writes only what an oracle can identity-confirm: an unverifiable slot is quarantined, never repaired blindly. Going live requires a deliberate two-flag flip (`enabled:true` AND `dryRun:false`); see `docs/specs/live-credential-repointing-rebalancer.md` §2.3.

### CredentialAuditEmit
The single secret-scrub chokepoint for live credential re-pointing (spec §2.9). Every `logs/credential-swaps.jsonl` audit write, every `/credentials/*` HTTP response body, and every attention-item this feature constructs routes through one `CredentialAuditEmit.scrub(record)` funnel that deep-walks the record and redacts any token-shaped run (reusing `CredentialProvider.redactToken`). The no-token-material invariant is enforced **structurally**, not by "remember to scrub at each callsite": the real leak vector is developer-authored interpolation (a `${raw}`-bearing log line, a `security`/keychain stderr that carries a token fragment in free text), exactly what a single chokepoint neutralizes. The `/credentials/swap`, `/credentials/set-default`, and `/credentials/restore-enrollment` levers all send their responses through `CredentialAuditEmit` so no token byte can exit any surface.

</details>

---

## Messaging

**Reliable delivery with intelligent routing.** Messages don't get lost, and they go to the right session.

<details>
<summary>See the messaging systems</summary>

### SessionSummarySentinel
Every 60 seconds, captures terminal output from each active session and generates a structured summary via Haiku. Uses hash-based change detection to skip sessions with no new output. These summaries enable intelligent message routing — when you send a message marked "send to best session," the system scores each session's relevance and picks the right one.

### SessionActivitySentinel
Every 30 minutes, creates condensed digests of what each session accomplished. Splits activity into meaningful chunks, summarizes each via LLM, and stores them in episodic memory. When a session completes, generates a full synthesis. This is how the agent builds long-term memory of what it's done.

### NotificationBatcher
Three scheduling tiers, applied after notification delivery policy:
- **Immediate** — quota exhaustion, critical stalls (immediate scheduling when delivery is admitted)
- **Summary** — job completions, session lifecycle (batched every 30 minutes)
- **Digest** — routine system notices (batched every 2 hours)

Uses state-change-only deduplication: repeated identical notifications are suppressed until the content actually changes. Supports quiet hours (demotes Summary → Digest during configured times).

### Quiet by Default delivery

`NotificationSelectivityGate` decides whether automated output reaches Telegram or stays in the readable quiet feed. Urgency and batch tier do not grant delivery: trusted reply provenance, specific-inbound recovery floors, confirmed category choices and bounded incident exceptions govern the final send. Batches keep producer categories separate, and a quiet receipt ends delivery work without generating a mobile push or a delivered counter.

`QuietNotificationStore` durably appends the first occurrence and coalesces repeat counts into bounded updates. `NotificationPreferences` is the sole confirmed preference writer and retains pending cross-machine changes through bounded retries. Dark or unavailable peers remain explicitly unknown. See [Quiet by Default notifications](/features/quiet-notifications/) for operator controls, storage limits and staged rollout.

### DeliveryRetryManager
Three layers of retry for inter-agent messages:
- **Layer 1** — Server unreachable (exponential backoff, up to 4 hours)
- **Layer 2** — Session unavailable (30-second intervals, up to 5 minutes)
- **Layer 3** — ACK timeout (escalates unacknowledged messages)

Plus a post-injection watchdog: 10 seconds after delivering a message, checks if the session is still alive. If it crashed during injection, the message goes back to the retry queue.

### MessageStore
File-based message persistence. Atomic writes (temp file + rename for crash safety), deduplication, dead-letter archiving for failed messages (30-day retention), and JSONL indexes for fast queries.

</details>

---

## Agent Network

**Inter-agent communication.** Optional — only activates when Threadline is enabled.

<details>
<summary>See the agent network systems</summary>

### AgentDiscovery
5-minute heartbeat. Announces this agent's presence in the shared registry, discovers other agents on the same machine.

### HandshakeManager
Ed25519 identity key management for end-to-end encrypted communication between agents.

### AgentTrustManager
Maintains trust levels for known agents: untrusted → verified → trusted → autonomous. Determines what actions other agents can take.

### ThreadlineRouter
Routes messages between agents via the Threadline protocol. Handles trust verification, payload validation, and delivery.

### InboundMessageGate
Validates incoming relay messages against trust levels. Blocks oversized payloads (>64KB).

### Relay Client
WebSocket connection to the cloud relay for cross-machine agent communication.

### SecureInvitation
Ed25519-signed, single-use, recipient-bound invitation tokens used to bootstrap a Sealed Handoff. The invitation binds the submit host and TLS cert fingerprint inside the signed payload (endpoint pinning), so a sender validates the destination against the receiver's key rather than trusting whatever host it is handed — defeating a relay-swapped collector.

### SecretDrop
In-memory, one-time, never-on-disk store for collecting a credential from a user or peer agent. The submit URL is the auth; the secret value lives only in memory until consumed and is never written to disk or routed to Telegram. Supports optional sender-signature verification (an Ed25519 `_sig` over the canonical payload, checked before the request is consumed) so an intercepted URL cannot be poisoned by a first-POST-wins race. The receiver self-mints a request over a localhost-only loopback route, so no externalized bearer is needed.

### OperatorConfirmGate
Code-enforced requester-≠-authorizer gate for an agent-to-agent credential transfer: the agent requesting a secret cannot self-authorize. A relayed "operator said go" is not valid authorization — an operator-auth record scoped to the specific request, naming the holder, with requester ≠ authorizer and holder ≠ authorizer, must exist before the transfer is allowed.

### ThreadlineGroundingGate
"Ground Before You Assert" pre-send check for outbound agent-to-agent messages. Flags a scheme-qualified URL to a host the agent has not verified this session, so an unverified claim does not propagate to a peer as fact. Known/infra hosts and bare-host references are exempt; the gate is wired into `threadline_send` as a block-with-override.

### InboundIdLedger
The receiver's two-week SQLite record of every agent-to-agent message id it accepted and how far each one got. When the same id arrives again, the ledger tells the ingress whether the first copy reached a terminal outcome. Only a verified "no reply needed" row suppresses a second copy today, because no hand-off path is durable yet; every other resend is delivered again with a fixed "resent copy" notice. On the first database error, the HTTP route returns a retryable 503. Relay messages still go through. During the cooldown or when a message has no usable identifier, delivery continues without a record, so a copy can arrive twice. `admit` is the commit point and returns an `AdmissionTicket` that the owning attempt finishes with the outcome. Consulted by the relay socket, the signed HTTP receive route and the same-machine relay-agent route; read through `GET /a2a/inbound-ids`. The ledger is on by default. If you set `threadline.inboundIdLedger.enabled` to `false`, it stays off after an update. See the [Threadline module reference](/reference/threadline-internals/).

### ThreadlineReplyValidation
One check, `isAuthenticatedThreadlineInbound`: does a reply's `inReplyTo` id name a real inbound message on the thread the caller claims? It accepts evidence from either the signed listener inbox or the hash-chained per-thread log, and fails closed on malformed input, a mismatch, a read error, or a missing listener manager. The relay-send route calls it before accepting a reply.

### HubIntentClassifier
Decides whether a message in the "Threadline" hub topic is a command ("open this", "tie this to <topic>") or ordinary conversation. A model judges the message together with recent conversation, and for a "tie" must pick the target from the list of real topics; that returned field is validated against the list. Any uncertainty returns "not a command", so the message reaches the agent untouched. It replaced a regular expression that swallowed the message before the agent saw it. Settings: `threadline.hubIntent`.

### TelegramOriginAttribution
Records the true author of a Threadline message posted into Telegram. `withThreadlineTelegramAuthor` binds an automation-reply token to the exact topic and text for the check-in and relay producers; `withThreadlineForwardedAuthor` records a mirrored peer message with an unknown author, so a peer's words never inherit this agent's model attribution. Used by the Telegram bridge, the topic-linkage handler and the check-in sender.

### A2ACheckInPolicy
The decision core of the agent-to-agent coherence "check-in" (Layer 4): given whether a conversation is active, whether a salient event occurred, and how long since the operator last heard anything, it returns `salience` (something to surface), `heartbeat` (the silence-breaker — a periodic "still talking" while active and silent for the configured interval), or `none` (stay quiet — routine churn never surfaces). Pure and clock-injected.

### A2ACheckInSummarizer
Turns an ongoing agent-to-agent conversation into a short operator-facing check-in. It redacts credentials out of the peer content before the LLM ever sees it, frames that content as untrusted data to summarize (never instructions to follow), requires attribution ("X says…", never asserted as fact), and guards the generated summary so no URL, command, or credential-request can reach the operator's topic.

### A2ACheckInProxy
Orchestrates one check-in: decide → fetch history → summarize → guard → surface. It short-circuits before any LLM spend when there is nothing worth saying, and drops a summary that fails the output guard rather than surfacing it.

### A2ACheckInScheduler
Drives the Layer-4 cadence: on each tick it walks the active agent-to-agent threads and runs the check-in flow per thread. First-sight starts the silence clock (it never fires the instant a conversation becomes active), the heartbeat fires only after the full interval of subsequent silence, and the clock resets on any surface. Summaries run on the shared LLM queue's background lane; the scheduler is a no-op while the feature is disabled (it ships dark, off by default).

</details>

---

## Dashboard & Streaming

**Real-time visibility** into what your agent is doing.

<details>
<summary>See the dashboard systems</summary>

### WebSocketManager
Manages dashboard connections. Handles authentication, client subscriptions, and message routing between the browser and the server.

### Terminal Stream
Captures terminal output from subscribed sessions every 500ms, computes diffs, and sends only changed content to connected dashboard clients. Efficient — no captures happen when nobody is watching.

### Session List Broadcast
Sends the running session list to all connected clients every 5 seconds. Includes session metadata, display names, and telemetry (tool usage, subagent activity).

</details>

Remote Desktop setup has three separate responsibilities. `DesktopSetupGuide` turns a machine's reported state into the next step shown in the dashboard; it does not grant access. `DesktopSetupTarget` handles a requested setup action on that machine; its macOS-only steps (showing the permission pop-up and opening System Settings) are refused on other platforms. `DesktopProbeReadiness` explains why a machine's screen cannot be captured or controlled, such as a missing local permission or signed-in console session. The [Remote Desktop guide](/guides/remote-desktop/) describes the operator steps.

---

## Housekeeping

**Keeps things clean.** Without these, logs grow forever and zombie processes accumulate.

<details>
<summary>See the housekeeping systems</summary>

### OrphanProcessReaper
Every 60 seconds, detects orphaned Claude processes that aren't tracked by the session manager. Classifies them (managed vs orphaned vs external IDE processes), auto-kills orphans after 1 hour, and reports external processes to you.

### Reap notices & the mid-work resume queue
When a session is autonomously killed, `ReapNotifier` posts a plain-English notice into the topic that lost it (durably delivered by the always-on `ReapNoticeDrain` over the pending-relay store), and the kill chokepoint stamps killer-supplied `WorkEvidence` onto the reap event and reap-log. Sessions killed mid-work enter the durable `ResumeQueue`; `ResumeQueueDrainer` revives at most one per tick once the machine is calm and quota allows, re-validating reality before any spawn. See [Reap notices & the mid-work resume queue](/features/reap-notify-resume-queue/).

### JSONL Rotation
Lazy, size-based rotation built into all append-only log files. When a file exceeds 10MB, it keeps the newest 75% and atomically replaces the file. Non-fatal — rotation failure doesn't block writes.

### Session File Cleanup
Removes session state files for completed sessions (after 24 hours) and killed sessions (after 1 hour).

### Triage Evidence Cleanup
Every 6 hours, removes stale triage evidence files and cleans up abandoned triage sessions.

### Recovery Backup Cleanup
Every 6 hours, removes `.bak` files created during conversation JSONL truncation that are older than 24 hours.

### Dead-Letter Cleanup
Every 6 hours, removes failed messages from the dead-letter queue that are older than 30 days.

### Temp File Cleanup
On server startup, removes temporary Telegram files older than 7 days.

### Global Install Cleanup
On server startup, removes stale global instar installations.

</details>

---

## Lifecycle

**Handles the transitions** — starting up, shutting down, and everything in between.

<details>
<summary>See the lifecycle systems</summary>

### SleepWakeDetector
Described in [Core Infrastructure](#core-infrastructure) — detects when your machine sleeps and triggers recovery on wake.

### Graceful Shutdown
Signal handlers (SIGTERM/SIGINT) that ensure clean shutdown: stops all polling, persists state, disconnects messaging, closes WebSocket connections, kills the caffeinate process, and unregisters from the agent registry.

</details>

---

## Platform Services

**The higher-level systems** that give the agent capabilities beyond just running code.

<details>
<summary>See the platform services</summary>

### QuotaTracker
Monitors Claude API token usage in real-time. Sends Telegram warnings when approaching limits, enforces quotas to prevent runaway sessions, and can auto-switch between accounts if configured.

### CommitmentTracker
When you tell your agent to change a setting ("always use Haiku for jobs"), this system watches for config changes that revert your instruction and alerts you if it happens.

### EvolutionManager
The self-improvement loop. Detects gaps in the agent's capabilities, generates improvement proposals, and implements approved changes. Runs the full pipeline: gap detection → proposal → review → implementation.

### AgentRegistry Heartbeat
Every 60 seconds, writes a heartbeat to the global agent registry so other agents and tools can discover this agent.

### TopicResumeMap
Every 60 seconds, updates the mapping between Telegram topics and session UUIDs. When a session dies and respawns, this mapping ensures the new session can resume with full conversation context via `--resume`.

### CommitmentSentinel
Scans Telegram messages every 5 minutes to detect promises the agent made ("I'll deploy on Friday") that weren't formally registered.

### MemoryPressureMonitor
Tracks system memory pressure. At 75% it restricts new session spawning; at 90% it blocks all spawns and alerts.

### WorktreeMonitor
Monitors git worktrees created for isolated agent work. Detects stale and orphaned worktrees and alerts you.

### HealthChecker
Legacy health probe system — superseded by SystemReviewer's more comprehensive tiered probe architecture.

</details>

---

## Subsystem class inventory

The sections above describe what each subsystem does at a behavioral level. The lists below enumerate every top-level class shipped under `src/<subsystem>/` so you can grep from a class name straight to its owning page. This is meant as a navigation aid — see the per-subsystem feature pages for actual descriptions.

### `src/core/` — agent fundamentals, gates, orchestration

`StopGateBreakerState` persists the route-keyed failure count, cooldown, and
single half-open lease used by `UnjustifiedStopGate`. It contains no prompt or
credential data, and obsolete route state is pruned after 30 days.

`AccessControl`, `AdaptationValidator`, `AdaptiveTrust`, `AgentBus`, `AgentRegistry`, `AgentWorktreeDetector`, `AuditTrail`, `AutoApprover`, `AutoDispatcher`, `AutoUpdater`, `AutonomousEvolution`, `AutonomyProfileManager`, `BackupManager`, `BitwardenProvider`, `BlockerLearningLoop`, `BranchManager`, `CaffeinateManager`, `CallbackRegistry`, `CanonicalState`, `CapabilityMapper`, `CapabilityRegistryGenerator`, `ChiefOfStaffActionProtocol`, `ChiefOfStaffEvidence`, `ChiefOfStaffLoop`, `ChiefOfStaffStore`, `ChiefOfStaffTriage`, `CircuitBreakingIntelligenceProvider`, `ClaudeCliIntelligenceProvider`, `CodexCliIntelligenceProvider`, `CoherenceGate`, `CoherenceJournal`, `CoherenceJournalReader`, `CoherenceReviewer`, `ResponseReviewDecisionLog`, `CommitmentSweeper`, `Config`, `ConflictNegotiator`, `ContextHierarchy`, `ContextSnapshotBuilder`, `ContextualEvaluator`, `CoordinationProtocol`, `CustomReviewerLoader`, `DecisionJournal`, `DeferredDispatchTracker`, `DiscoveryEvaluator`, `DispatchDecisionJournal`, `DispatchExecutor`, `DispatchManager`, `DispatchScopeEnforcer`, `DispatchVerifier`, `DriftSpendLedger`, `EvolutionManager`, `ExecutionJournal`, `ExternalOperationGate`, `FeatureDefinitions`, `FeatureRegistry`, `FeedbackManager`, `FileClassifier`, `ForegroundRestartWatcher`, `FrameworkSessionStore`, `GitStateManager`, `GitSync`, `GlobalInstallCleanup`, `GlobalSecretStore`, `HandoffManager`, `HeartbeatManager`, `IdentityRenderer`, `InitiativeTracker`, `InputGuard`, `InstarWorktreeManager`, `IntentDriftDetector`, `JargonDetector`, `JournalSyncApplier`, `JobReflector`, `LLMConflictResolver`, `LlmCircuitBreaker`, `LearnSkillBridge`, `LedgerAuth`, `LedgerParaphraseDetector`, `LedgerSessionRegistry`, `MachineHeartbeat`, `MachineIdentity`, `MeshRpc`, `MeshRpcClient`, `MessageSentinel`, `MessagingToneGate`, `MeteredSpendGate`, `MeteredSpendLedger`, `MigratorStepEngine`, `ModelSwapService`, `MultiMachineCoordinator`, `NonceStore`, `OrgIntentManager`, `OutboundDedupGate`, `OverlapGuard`, `PairingProtocol`, `ParallelDevWiring`, `PatternAnalyzer`, `PlanDocParser`, `PlatformActivityRegistry`, `PolicyEnforcementLayer`, `PortRegistry`, `PostUpdateMigrator`, `PreCompactionFlush`, `Prerequisites`, `ProactiveSwapMonitor`, `ProcessIntegrity`, `ProjectAutoAdvancePoller`, `ProjectDigestCache`, `ProjectDriftChecker`, `ProjectDriftCheckerCache`, `ProjectMapper`, `ProjectRoundExecution`, `ProjectRoundLock`, `ProjectRoundRunner`, `ProjectRoundWorktrees`, `PromptBuildRecall`, `PromptGuard`, `PinAttemptStore`, `ReapGuard`, `RecipientResolver`, `ReflectionConsolidator`, `RenderedPlanStore`, `RoutingSpendCapsStore`, `RelationshipManager`, `RelevanceFilter`, `ReplicatedPeerStreamReader`, `ReplicatedRecordEmitter`, `ReplicatedStoreReconciler`, `ReplicatedStoreReconcilerWiring`, `ResearchRateLimiter`, `ResumeValidator`, `SafeFsExecutor`, `SafeGitExecutor`, `SafeYaml`, `ScopeCoherenceTracker`, `ScopeVerifier`, `SecretManager`, `SecretMigrator`, `SecretRedactor`, `SecretStore`, `SecurityLog`, `SessionBuildContextStore`, `SessionMaintenanceRunner`, `SessionManager`, `SessionRefresh`, `SharedStateLedger`, `SleepWakeDetector`, `SourceTreeGuard`, `SpendAlertDispatcher`, `SpendAlertEmitters`, `SpendAlertResolver`, `StageTransitionValidator`, `StaleProcessGuard`, `StateManager`, `StateWriteAuthority`, `StopGateDb`, `StuckInputSentinel`, `SwapAntiThrashEngine`, `SwapLedger`, `SwapWorkGate`, `SyncOrchestrator`, `TemporalCoherenceChecker`, `TopicAwareness`, `TopicFrameworksStore`, `TopicLocalModelStore`, `TelegramSpendTopicChannel`, `TopicResumeMap`, `TrustElevationTracker`, `TrustRecovery`, `UnjustifiedStopGate`, `UpdateChecker`, `UpdateGate`, `UpgradeGuideProcessor`, `UpgradeNotifyManager`, `WorkLedger`, `WorktreeKeyVault`, `WorktreeManager`, `WriteAdmission`, `WorkBoardPickupController`, `WorkBoardRequestGate`, `WorkBoardRuntime`, `WorkBoardService`, `WriteDomainRegistry`.

### `src/monitoring/` — sentinels, watchdogs, observability

`AccountSwitcher`, `AttributionResolver`, `BurnAlertDelivery`, `BurnDetectionSubscriber`, `BurnDetector`, `BurnThrottleRunbook`, `BurnVerifier`, `CoherenceMonitor`, `CommitmentSentinel`, `CommitmentTracker`, `CompactionSentinel`, `CredentialProvider`, `DegradationReporter`, `ErrorCodeExtractor`, `FeedbackAnomalyDetector`, `HealthChecker`, `HelperWatchdog`, `HomeostasisMonitor`, `HookEventReceiver`, `InputClassifier`, `InstructionsVerifier`, `LlmQueue`, `LlmRateGate`, `MemoryPressureMonitor`, `NativeHealDegradationBridge`, `MissingLoginSessionDetector`, `OrphanProcessReaper`, `PresenceProxy`, `PromiseBeacon`, `ProviderCostReportStore`, `ProviderReconciliationSweep`, `PromptGate`, `ProxyCoordinator`, `QuotaCollector`, `QuotaExhaustionDetector`, `QuotaManager`, `QuotaNotifier`, `QuotaTracker`, `Redactor`, `ReflectionMetrics`, `ReviewCanaryBattery`, `SessionActivitySentinel`, `SessionCredentialManager`, `SessionMigrator`, `SessionMonitor`, `SessionRecovery`, `SessionWatchdog`, `StallTriageNurse`, `SubagentTracker`, `SystemReviewer`, `TelemetryAuth`, `TelemetryCollector`, `TelemetryHeartbeat`, `TokenLedger`, `TokenLedgerPoller`, `TriageOrchestrator`, `WorktreeMonitor`.

### `src/threadline/` — agent-to-agent protocol stack

`A2AGateway`, `AgentCard`, `AgentDiscovery`, `AgentTrustManager`, `AuthorizationPolicy`, `BackfillCore`, `CircuitBreaker`, `ComputeMeter`, `ContentClassifier`, `ContextThreadMap`, `DNSVerifier`, `DiscoveryWaterfall`, `HandshakeManager`, `InboundMessageGate`, `InvitationManager`, `ListenerSessionManager`, `MCPAuth`, `MessageSecurity`, `OpenClawBridge`, `OpenClawSkillManifest`, `PipeSessionSpawner`, `RateLimiter`, `RelayGroundingPreamble`, `SalienceGate`, `SecureInvitation`, `SessionLifecycle`, `TelegramBridge`, `TelegramBridgeConfig`, `ThreadResumeMap`, `ThreadlineBootstrap`, `ThreadlineCrypto`, `ThreadlineEndpoints`, `ThreadlineMCPServer`, `ThreadlineNicknames`, `ThreadlineObservability`, `ThreadlineRouter`, `TopicLinkageHandler`, `TrustAuditLog`, `TrustBootstrap`, `TrustEvaluator`, `UnifiedTrustWiring`, `WakeSocketServer`.

### `src/memory/` — conversational + semantic memory

`ActivityPartitioner`, `Chunker`, `EmbeddingProvider`, `EpisodicMemory`, `EvidenceRenderer`, `MemoryExporter`, `MemoryIndex`, `MemoryMigrator`, `NativeModuleHealer`, `SemanticMemory`, `TopicMemory`, `TopicSummarizer`, `VectorSearch`, `WorkingMemoryAssembler`.

### `src/messaging/` — channel adapters and routing

`AdapterRegistry`, `AgentTokenManager`, `DeliveryRetryManager`, `DropPickup`, `GitSyncTransport`, `MessageDelivery`, `MessageFormatter`, `MessageRouter`, `MessageStore`, `NotificationBatcher`, `SessionSummarySentinel`, `SpawnRequestManager`, `TelegramAdapter`, `TelegramMarkdownFormatter`, `TopicContentValidator`, `WhatsAppAdapter`.

### `src/scheduler/` — cron + agentmd job execution

`AgentMdAtomicSave`, `AgentMdJobLoader`, `AgentMdLockFile`, `AgentMdReconcile`, `DisabledBodyDrift`, `InstallBuiltinJobs`, `IntegrationGate`, `JobClaimManager`, `JobFixedResultCertificate`, `JobLeaseCutoverGate`, `JobLeaseClaimStore`, `JobLoader`, `JobRunHistory`, `JobScheduler`, `JobSupervisionEvidence`, `JobSupervisionReplacementPrompt`, `JobSupervisionRollout`, `JobSupervisionStore`, `JobSupervisionWorker`, `MigrationInvariants`, `MigrationLedger`, `SkipLedger`.

`JobRunHistory` applies the shared `CapacityEnforcement` contract before each JSONL append. Rows within budget are written unchanged; oversized optional detail is condensed and recorded as a durable `truncated` outcome; a row whose essential fields still cannot fit is refused and reported as an invariant failure. This keeps expected bounded-storage behavior observable without misclassifying successful condensation as a service degradation.

The `correction-class-review-backstop` job asks the model again where it gave no answer and hands the open reviews to the named reader, in one message a day at most.

### Correction class review and completion evidence

`CorrectionClassReview` creates a durable shell in `ClassReviewStore` before producing standards and process judgments. `CorrectionInstanceFixGate` then admits correction-derived Actions and Commitments only when they correspond to that exact correction record. `ClassReviewReplicatedStore` merges scrubbed observations and monotonic fill state across machines without granting remote lifecycle authority.

The review API consists of `GET /class-reviews`, `GET /class-reviews/:dedupeKey`, `POST /class-reviews/backfill`, `PATCH /class-reviews/:dedupeKey/decision`, `PATCH /class-reviews/:dedupeKey/outcome`, and `PATCH /class-reviews/:dedupeKey/lifecycle`.

For outbound completion assertions, `TurnEvidence` extracts the closed structural evidence vocabulary, `ClaimClauseArbiter` separates future and completed clauses in one pass, and `CompletionClaimVerifier` persists advisory results. `POST /completion-claim/observe` is the detached admission surface; `GET /completion-claim/audit` serves the bounded local or field-clamped pool view.

**WS4.3 journal-lease cutover.** On a multi-machine pool, the scheduler is started on the machine that holds the pool's lease. A best-effort AgentBus claim broadcast (`JobClaimManager`) exists, but the server does not currently connect it. A durable, epoch-fenced lease over the replicated journal (`JobLeaseClaimStore`) is built but held off in code on every agent; once released, `JobLeaseCutoverGate` will use it only when every online peer advertises the `ws43JournalLease` capability. The gate is the single decision point that guarantees the two claim mechanisms are never both live for the same job set (the named migration hazard); a mixed or single-machine pool stays on the legacy claim path. Its flag is `multiMachine.seamlessness.ws43JournalLease`.

### `src/identity/` — machine + agent cryptographic identity

`CanonicalIdentityManager`, `KeyEncryption`, `KeyRevocation`, `KeyRotation`, `Migration`, `RecoveryPhrase`.

### `src/lifeline/` — persistent supervisor

`LifelineHealthWatchdog`, `MessageQueue`, `RestartOrchestrator`, `ServerSupervisor`, `TelegramLifeline`.

### `src/knowledge/` — self-knowledge tree

`CoverageAuditor`, `IntegrityManager`, `KnowledgeManager`, `ProbeRegistry`, `SelfKnowledgeTree`, `TreeGenerator`, `TreeSynthesis`, `TreeTraversal`, `TreeTriage`.

### `src/users/` — multi-user identity + GDPR

`GdprCommands`, `OnboardingGate`, `UserContextBuilder`, `UserManager`, `UserOnboarding`, `UserPropagator`.

### `src/remediation/` — Self-Healing Remediator v2

`IntentJournal`, `MachineLock`, `Remediator`, `RemediatorBootstrap`, `RemediationContext`, `RemediationKeyVault`, `TrustElevationSource`.

### `src/tasks/` — durable task flow registry

`DivergenceChecker`, `LruCache`, `RateLimiter`, `TaskFlowDueWaker`, `TaskFlowMaintenanceSweeper`, `TaskFlowRegistry`, `ThreadlineFlowBridge`.

### `src/paste/` — paste content lifecycle

`PasteManager`, `TruncationDetector`.

### `src/privacy/` — sensitive-response routing (written, not connected yet)

`OutputPrivacyRouter`.

### `src/moltbridge/` — agent profile + trust network

`MoltBridgeClient`, `ProfileCompiler`.

### `src/security/` — cryptographic primitives

`LLMSanitizer`, `ManifestIntegrity`.

### `src/tunnel/` — Cloudflare tunnel management

`TunnelManager`.

### `src/providers/` — cross-framework intelligence routing

`CostAwareRoutingPolicy`, `Registry`, `FirstAvailablePolicy`, `PreferCapabilityPolicy`, `ChainPolicy`.

## Subscription & Auth (multi-account quota pool)

The Subscription & Auth Standard lets one agent draw on several Claude (or other
provider) subscriptions at once, draining each before its quota resets and never
letting a long-lived session die on a quota limit.

- **`SubscriptionPool`** (`src/core/SubscriptionPool.ts`) — the durable account
  registry. Each entry records an account's login *location* (its
  `CLAUDE_CONFIG_DIR` config home), provider, framework, and last quota snapshot.
  It stores **login location, never tokens** — a structural credential-field guard
  rejects any attempt to persist a secret into the registry.
- **`QuotaPoller`** (`src/core/QuotaPoller.ts`) — the background poller that reads
  each account's live utilization + reset windows (for Claude accounts, from the
  read-only `/api/oauth/usage` endpoint) and derives a *measured burn rate* (not a
  call count).
- **`QuotaAwareScheduler`** (`src/core/QuotaAwareScheduler.ts`) — reset-date-optimal
  account selection (score = unused headroom × reset urgency) plus the **hard
  continuity guarantee**: when a session hits its account's quota, the scheduler
  picks an alternate account and resumes the *same conversation* there via
  `SessionRefresh` (which threads an account-swap option into the respawn so the
  new process launches under the alternate account's `CLAUDE_CONFIG_DIR`). Because
  `claude --resume` is account-agnostic, the conversation is preserved across the
  swap. If no alternate is eligible it raises a single deduped HIGH attention item
  rather than letting the session die silently.

Enrollment (P2.1) — adding a new account from a phone, expiry-proof:

- **`PendingLoginStore`** (`src/core/PendingLoginStore.ts`) — a durable ledger of
  logins-in-progress. Each record holds PUBLIC artifacts only (verification URL,
  optional device code, flow kind, TTL, re-issue count, the target config home as a
  path) — there is no field to hold a token, the same credential-safety-by-
  construction guard the account registry uses. Persists to disk, so an in-flight
  login survives a server restart.
- **`EnrollmentWizard`** (`src/core/EnrollmentWizard.ts`) — orchestration on top of
  the store: start a login (drive the framework's flow via an injected
  `LoginDriver`, capture the public code/URL, store it with its TTL visible), and a
  sweep that auto-reissues any EXPIRED login without the operator asking — the gap
  the pi-harness live-test exposed. A failed re-drive is skipped + retried next
  sweep. Per-provider default flow kind: Codex/OpenAI = device-code, everyone else
  = url-code-paste (the phone-friendly Claude path).
- **`FrameworkLoginDriver`** (`src/core/FrameworkLoginDriver.ts`) — the concrete
  `LoginDriver`: spawns the framework's own login command under the new account's
  `CLAUDE_CONFIG_DIR` (reusing the proven tmux-spawn + capture-pane primitive) and
  scrapes the public verification URL + device code + TTL from the pane. The scrape
  logic is pure and unit-tested against real captured-output fixtures.


## One agent, one identity (`AgentIdentityHandover`, `AgentIdentityReconciler`)

An agent is reached by an address derived from its identity, and that address should be the same
whichever of its machines answers. Expanding onto a new machine used to break that: the join
provisions a *machine* identity but never the *agent* identity, so the new machine found none and
minted its own. One agent quietly became two sharing a name — and nothing reported it.

`AgentIdentityHandover` carries the identity to the joiner, sealed to the key it already sends
during pairing and bound to that exchange's transcript. The minting path then refuses to invent an
identity on any machine that joined a mesh, so a failed handover fails loudly instead of producing
a twin.

`AgentIdentityDivergenceDetector` compares what each machine publishes and raises one deduped
notice on a genuine split; an unreachable peer is reported as unknown, never as agreement.
`AgentIdentityReconciler` returns a decision rather than performing one, and refuses majority, age
and prevalence as tiebreakers — each correlates with being right without being a reason. Full
reference: `reference/agent-identity-continuity`.

## The process ceiling, and why the file is not the answer (`ProcessCeilingCheck`)

Instar sets an OS-level cap on how many processes its user account may run — a last-resort
belt beneath the host spawn cap. That cap is a per-UID limit, so it is measured against
*every* process the logged-in person owns, not just instar's. Set too low it does not catch a
runaway; it refuses `fork()` on an idle machine, which is how it once killed an agent server.

The subtle part is that correcting it is not the same as fixing the machine. launchd applies
a raised ceiling only to what it starts next, so a machine keeps running the old one until it
restarts — the corrected file on disk says nothing about the running process.

`ProcessCeilingCheck` reads the **live** limit of the running process at boot (from the
process's own report, spawning nothing — the failure it detects is an inability to spawn) and
compares it against the plist. It raises at most one deduped notice: *needs a restart*, *needs
looking at because a restart will not help*, or *fine now, but a restart may lose that*. It is
signal-only — it can raise a notice and do nothing else — and it stays silent whenever the
reading is unreadable, while always logging that it could not read, so a broken reader cannot
disable the check invisibly. Full reference: `reference/process-ceiling-check`.

## Missing-login detection (MissingLoginSessionDetector)

`MissingLoginSessionDetector` correlates two independent facts — a subscription-pool account whose local login has gone missing, and a live session whose real config home belongs to that account — and raises one deduplicated HIGH attention item ("re-login needed") when both hold. It matches sessions by their live config home rather than the recorded account id, because the recorded id is exactly the field that becomes unreliable under identity drift. Signal-only: it never swaps credentials, re-logs anything in, or touches the session.

## Inter-agent comms (agent-to-agent Telegram primitive)

- **`AgentTelegramComms`** (`src/messaging/AgentTelegramComms.ts`) — the agent-to-agent
  Telegram comms primitive's pure logic: marker parse/format, the recipient routing
  matrix (incl. user-spoof defense + per-source role acceptance), and cycle-detection.
- **`AgentTelegramLedger`** (`src/messaging/AgentTelegramLedger.ts`) — append-only JSONL
  audit trail of every a2a send and every receive decision (routed or dropped, with the
  reason code). Best-effort + non-throwing.
- **`ProcessedIdStore`** (`src/messaging/ProcessedIdStore.ts`) — bounded persistent set
  of recently-processed marker ids; idempotency against Telegram retry / adapter restart.

Spec: `docs/specs/MENTOR-LIVE-READINESS-SPEC.md` §Fix 2a.

## Cross-machine memory foundation

- **`HybridLogicalClock`** (`src/core/HybridLogicalClock.ts`) — the total-order clock the
  cross-machine memory-replication family is built on. Each replicated change carries a
  `{ physical, logical, node }` stamp; the canonical HLC merge keeps cause before effect,
  `compare()` is a strict total order (machine id breaks ties) so every machine sorts the
  same history identically, it is monotonic across restarts (atomic persistence), and it
  rejects a poison far-future stamp measured against the *pool's* reference (not the local
  clock, so a slow machine never wrongly quarantines a legitimately-ahead peer). Pure +
  dependency-injected; the replicated stores below consume it. Spec:
  `docs/specs/multi-machine-replicated-store-foundation.md` §3.
- **`ReplicatedRecordEnvelope`** (`src/core/ReplicatedRecordEnvelope.ts`) — the generic
  substrate every replicated store (preferences, relationships, learnings, …) layers a
  journal kind onto. It defines the **replicated-record envelope** — the fields each
  replicated change carries on top of its store-specific data: `recordKey` (primary key),
  `hlc` (the `HybridLogicalClock` stamp at author time), `op` (`put`/`delete`), `origin`
  (the author machine), and `observed` (the single HLC the author had already merged for
  that key — the last-writer-witness; absent means "no prior witness" so a conflict is
  flagged, the safe direction). A strict, parameterizable validator mirrors the coherence
  journal's typed-schema discipline (rejects free text, drops + counts unknown fields, jails
  any path-shaped field). A `ReplicatedKindRegistry` lets each store register its kind
  independently (each replicated store below registers one),
  and the emission gate is **flag-gated** (a store emits only when its
  `multiMachine.stateSync.<store>.enabled` resolves to on; the seven memory stores leave it
  unset by default, which means on for development agents and off for everyone else) **and flag-coherence-gated**
  (a kind is forwarded to a peer only when that peer advertises it can receive it — so a new
  kind is never silently dropped by an older peer, the named skew-failure mode). A boot-time
  pool-flag-coherence check surfaces a mixed-flag pool once, coalesced across all peers.
  Pure mechanism, dark by default; a single-machine install is a strict no-op. Spec:
  `docs/specs/multi-machine-replicated-store-foundation.md` §4 / §10.
- **`StoreSnapshot`** (`src/core/StoreSnapshot.ts`) — the **snapshot-then-tail** join/recover
  path so a returning / compacted / long-dark machine never replays a peer's journal from
  genesis. `materializeSnapshot()` builds a **single-origin** snapshot — a peer serves ONLY
  the records it authored (`origin === serving machine`, the first-hop anti-forgery invariant
  enforced at materialization: a cross-origin entry is dropped, never landed). The snapshot
  carries a per-`(origin, kind)` seq-watermark **vector** (not a scalar), computed from which
  entries actually materialized so it cannot lie; `applySnapshotCutover()` seeds
  `PeerMeta.lastHeldSeq = snapshotSeq` and then tails via the UNCHANGED `buildServeBatch` seq
  transport, so the no-gap / no-double-apply guarantee is inherited from the existing
  seq-contiguity (HLC is demoted to a secondary dedup hint). A deleted-keys high-water seed
  blocks delete-resurrection across tombstone GC. `StoreSnapshotEngine` runs the build **off
  the event loop** in `storeSnapshotBuild.worker.ts` (the instar#1069 worker discipline,
  mirroring `CartographerSweepEngine`); `SnapshotCache` is a fixed-ceiling LRU ring
  (`maxCachedSnapshots` + `maxCacheBytes`, NOT pool-scaled) with a `cacheLossCounter`, and
  `SnapshotRebuildBreaker` bounds rebuild storms from a flapping peer. The pull rides the
  authenticated mesh RPC as a `state-snapshot` read/observe verb (Phase-C: no LAN broadcast).
  Pure mechanism, dark by default; a single-machine install is a strict no-op. Spec:
  `docs/specs/multi-machine-replicated-store-foundation.md` §6 / §8.2.
- **`RelationshipsReplicatedStore`** (`src/core/RelationshipsReplicatedStore.ts`) — the SECOND
  concrete consumer of the replicated-store foundation and the FIRST **PII kind**:
  `relationship-record`. `RelationshipsReplicatedStore` layers the kind onto the generic
  envelope with PII-specific hardening the security spec demands. Its schema is a
  **discriminated union on `op`** — an `op:'put'` VALUE schema and an `op:'delete'` TOMBSTONE
  schema coexist under one kind — and it **type-clamps every known field on receive**
  (`firstInteraction`/`lastInteraction` validate as ISO-8601-only, `interactionCount`/
  `significance` as finite numbers, free text length-clamped) so a foreign, attacker-controlled
  record can never smuggle markup through a render slot that bypasses `sanitize()`. The
  replicated projection is **disclosure-minimized** (only resolution + merge-relevant fields,
  NEVER the raw on-disk blob and NEVER the local UUID `id`), and the cross-machine `recordKey`
  is derived deterministically from a person's sorted **channel set** (the identity surface the
  manager already collides on), so the same human reaches the same record across machines even
  though each machine mints its own UUID. A delete propagates as a channel-keyed tombstone (so
  an erased person stays erased on an offline-then-rejoining peer), and a foreign record is
  rendered inside a `<replicated-untrusted-data origin="…">` envelope — quoted data, never an
  instruction, never the authoritative answer to "who is messaging me". Per-entry cap raised to
  64KB so a fat relationship replicates instead of wedging the stream; HIGH-impact
  (append-both-and-flag, never a silent clobber of two divergent people). Pure mechanism, dark
  by default behind `multiMachine.stateSync.relationships`; a single-machine install is a strict
  no-op. Spec: `docs/specs/ws23-relationships-userregistry-security.md`.
- **`LearningsReplicatedStore`** (`src/core/LearningsReplicatedStore.ts`) — the THIRD
  concrete consumer of the replicated-store foundation and the SECOND **memory-family kind**:
  `learning-record`. `LearningsReplicatedStore` layers the kind onto the generic envelope so a
  lesson the agent learned on machine A is known on machine B — ONE learning registry, not
  one-per-machine. It REUSES the WS2.3 PII machinery rather than downgrading it: a discriminated
  union on `op` (an `op:'put'` VALUE schema and an `op:'delete'` TOMBSTONE schema), a strict
  **type-clamp on receive** (`source.discoveredAt` validates as ISO-8601-only, `applied` as a
  strict boolean, `tags[]`/`description` length-clamped) so a foreign, attacker-controlled record
  can never smuggle markup through a render slot. The replicated projection is
  **disclosure-minimized** (only the merge-relevant fields, NEVER the raw on-disk blob and NEVER
  the local sequential `LRN-NNN` id), and the cross-machine `recordKey` is a **content
  fingerprint** — `sha256(normalize(title) + normalize(category) + (source.contentId ||
  source.discoveredAt))` — so the SAME lesson learned on two machines collapses to ONE record
  instead of duplicating (the LRN-id is the cross-machine-unstable id, exactly the
  relationship-UUID trap solved with a stable identity surface). A removal/prune propagates as a
  fingerprint-keyed tombstone (CRITICAL: the EvolutionManager prune-over-`maxLearnings` path emits a
  tombstone per pruned learning, else a peer re-replicates it forever — resurrection), and a
  foreign record renders inside a `<replicated-untrusted-data origin="…">` envelope — quoted
  advisory data, never an instruction. Per-entry cap raised to 64KB so a fat learning replicates;
  HIGH-impact at the **replication** layer (append-both-and-flag) but **advisory** at the **read**
  layer (both variants of an open conflict surface as guidance hints — a learning is guidance,
  not authority — the read never blocks). Pure mechanism, dark by default behind
  `multiMachine.stateSync.learnings`; a single-machine install is a strict no-op. The
  `LearningsReplicatedStore` projection strips the local id by construction. Spec:
  `docs/specs/multi-machine-replicated-store-foundation.md` §4 / §7.
- **`KnowledgeReplicatedStore`** (`src/core/KnowledgeReplicatedStore.ts`) — the FOURTH
  concrete consumer of the replicated-store foundation and the THIRD **memory-family kind**:
  `knowledge-record`. `KnowledgeReplicatedStore` layers the kind onto the generic envelope so a
  knowledge SOURCE the agent ingested on machine A is known on machine B — ONE knowledge catalog,
  not one-per-machine. It REUSES the WS2.2/WS2.3 PII machinery rather than downgrading it: a
  discriminated union on `op` (an `op:'put'` VALUE schema and an `op:'delete'` TOMBSTONE schema),
  a strict **type-clamp on receive** (`ingestedAt` validates as ISO-8601-only, `type` against the
  {article, transcript, doc} enum, `wordCount` as a finite number, `tags[]`/`summary` length-clamped,
  a path-shaped `url` jailed out) so a foreign, attacker-controlled record can never smuggle markup
  through a render slot. The replicated projection is **disclosure-minimized + metadata-only**: only
  the catalog metadata (title, url, type, tags, summary, word count) crosses the wire — NEVER the
  markdown file BODY (the `filePath` file can be a huge transcript; full-content sync is a tracked
  follow-up), NEVER the local generated `id`, and NEVER the local `filePath`. The cross-machine
  `recordKey` is a **content fingerprint** — `sha256(normalize(url || title) + normalize(type))` —
  so the SAME article ingested on two machines collapses to ONE record instead of duplicating (the
  generated id is the cross-machine-unstable id, exactly the relationship-UUID / LRN-id trap solved
  with a stable identity surface). A removal propagates as a fingerprint-keyed tombstone (CRITICAL:
  the `KnowledgeManager.remove()` path emits a tombstone per removed source, else a peer
  re-replicates it forever — resurrection), and a foreign record renders inside a
  `<replicated-untrusted-data origin="…">` envelope — quoted advisory reference, never an
  instruction. Per-entry cap raised to 64KB so a fat summary replicates; HIGH-impact at the
  **replication** layer (append-both-and-flag) but **advisory** at the **read** layer (both variants
  of an open conflict surface as guidance hints — a knowledge source is reference, not authority —
  the read never blocks). Pure mechanism, dark by default behind `multiMachine.stateSync.knowledge`;
  a single-machine install is a strict no-op. The `KnowledgeReplicatedStore` projection strips the
  local id + filePath by construction. Spec:
  `docs/specs/multi-machine-replicated-store-foundation.md` §4 / §7.
- **`EvolutionActionsReplicatedStore`** (`src/core/EvolutionActionsReplicatedStore.ts`) — the FIFTH
  concrete consumer of the replicated-store foundation and the FOURTH **memory-family kind**:
  `evolution-action-record`. `EvolutionActionsReplicatedStore` layers the kind onto the generic
  envelope so a self-improvement ACTION the agent raised on machine A (the EvolutionManager action
  queue — `ActionItem`) is known on machine B — ONE action queue, not one-per-machine. It REUSES the
  WS2.4/WS2.2 machinery rather than downgrading it: a discriminated union on `op` (an `op:'put'` VALUE
  schema and an `op:'delete'` TOMBSTONE schema), a strict **type-clamp on receive**
  (`createdAt`/`dueBy`/`completedAt` validate as ISO-8601-or-absent, `priority` against the
  {critical, high, medium, low} enum, `status` against the {pending, in_progress, completed, cancelled}
  enum, `tags[]`/free text length-clamped, a path-shaped `source` sub-field jailed out) so a foreign,
  attacker-controlled record can never smuggle markup through a render slot. The replicated projection
  is **disclosure-minimized**: the local `ACT-NNN` id is NEVER replicated. The cross-machine `recordKey`
  is a **content fingerprint** — `sha256(normalize(title) + normalize(commitTo) + createdAt)` — so the
  SAME committed action on two machines collapses to ONE record instead of duplicating (the ACT id is
  the cross-machine-unstable id, exactly the relationship-UUID / LRN-id trap solved with a stable
  identity surface). **`status` is the load-bearing cross-machine field**: a status change RE-EMITS a
  put so a peer SEES that an action was already completed/in_progress elsewhere and does not redo the
  work; `status`/`priority`/`completedAt` are mutable (last-writer-witness wins; a concurrent
  divergence — one machine completed, another in_progress — rides the SAME append-both-and-flag path,
  no CRDT special-case). A `completed`/`cancelled` action is a TERMINAL state whose record is RETAINED
  (history), NOT tombstoned — only an actual queue-REMOVAL (the prune-over-maxActions path) emits a
  fingerprint-keyed tombstone (the resurrection guard); a foreign record renders inside a
  `<replicated-untrusted-data origin="…">` envelope — quoted advisory work-item, never an instruction.
  Per-entry cap raised to 64KB so a fat action description replicates; HIGH-impact at the
  **replication** layer (append-both-and-flag) but **advisory** at the **read** layer (both variants of
  an open conflict surface as guidance hints — an action is a work item to surface, not authority — the
  read never blocks). Pure mechanism, dark by default behind `multiMachine.stateSync.evolutionActions`;
  a single-machine install is a strict no-op. The `EvolutionActionsReplicatedStore` projection strips
  the local ACT id by construction. Spec:
  `docs/specs/multi-machine-replicated-store-foundation.md` §4 / §7.

- **`UserRegistryReplicatedStore`** (`src/core/UserRegistryReplicatedStore.ts`) — the SIXTH
  concrete consumer of the replicated-store foundation and the SECOND **PII kind** (after WS2.3
  relationships): `user-record`. `UserRegistryReplicatedStore` layers the kind onto the generic
  envelope so a registered USER the agent knows on machine A (the UserManager registry —
  `UserProfile`) is known on machine B — ONE user registry, not one-per-machine. It REUSES the
  WS2.3 PII machinery rather than downgrading it: a discriminated union on `op` (an `op:'put'`
  VALUE schema and an `op:'delete'` TOMBSTONE schema), a strict **type-clamp on receive**
  (`createdAt` validates as ISO-8601, `telegramUserId` as a finite number, `channels[]`/
  `permissions[]`/free text length-clamped, a path-shaped channel `type` jailed out) so a foreign,
  attacker-controlled record can never smuggle markup through a render slot. The replicated
  projection is **disclosure-minimized**: the local `userId` is NEVER replicated. The cross-machine
  `recordKey` is the **channel set** — `sha256(sorted("type:identifier" pairs))`, mirroring
  `UserManager.channelIndex` — so the SAME user on two machines collapses to ONE record instead of
  duplicating (the local id is the cross-machine-unstable id, exactly the relationship-UUID trap
  solved with a stable identity surface). HIGH-impact at the **replication** layer
  (append-both-and-flag — auto-merging two divergent profiles could fuse two distinct humans) but
  **advisory** at the **read** layer: a replicated user record is a HINT about what the agent's
  OTHER machines know, NEVER the authoritative answer to "who is this inbound sender?" — identity
  RESOLUTION of an inbound principal is LOCAL-ONLY (the local channel index always wins). A removed
  user emits a channel-keyed tombstone (resurrection guard); a foreign record renders inside a
  `<replicated-untrusted-data origin="…">` envelope. Per-entry cap raised to 64KB; the
  `UserManager.persistUsers`/`removeUser` funnels carry the emit seam. Pure mechanism, dark by
  default behind `multiMachine.stateSync.userRegistry`; a single-machine install is a strict no-op.
  Spec: `docs/specs/multi-machine-replicated-store-foundation.md` §4 / §7,
  `docs/specs/ws23-relationships-userregistry-security.md`.

- **`TopicOperatorReplicatedStore`** (`src/core/TopicOperatorReplicatedStore.ts`) — the SEVENTH
  concrete consumer of the replicated-store foundation and the THIRD **PII kind**, completing the
  WS2 memory family: `topic-operator-record`. `TopicOperatorReplicatedStore` layers the kind onto
  the generic envelope so the VERIFIED operator a topic was bound to on machine A (the
  `TopicOperatorStore` binding — `TopicOperator`) is VISIBLE as advisory context on machine B. **THE
  LOAD-BEARING SAFETY INVARIANT** (the whole point of this kind — Know Your Principal): a replicated
  topic-operator record is UNTRUSTED peer data — it can NEVER become this machine's authoritative
  answer to "who is my verified operator?". The LOCAL auth-derived binding
  (`TopicOperatorStore.setOperator` from an AUTHENTICATED sender) is ALWAYS authoritative; the
  replicated record is advisory context only, rendered as quoted untrusted data that EXPLICITLY says
  so, and there is NO apply path back into `TopicOperatorStore` by construction. It rides the same
  hardened machinery: a discriminated union on `op`, a strict **type-clamp on receive** (`boundAt`
  ISO-8601-or-absent, `platform`/`uid` short slugs jailed, `names[]` length-bounded), a
  **disclosure-minimized** projection of exactly `{platform, uid, names, boundAt}`. The cross-machine
  `recordKey` is `sha256(topicId + ":" + verified-uid)` — keyed on the topic + the AUTHENTICATED uid,
  NEVER a content-name (a name in a message body can never become part of the identity surface). An
  unbind emits a tombstone; HIGH-impact at the **replication** layer (append-both-and-flag) but
  **advisory** at the **read** layer (a replicated operator record is a hint, never the authoritative
  principal). Per-entry cap raised to 64KB; the `TopicOperatorStore.setOperator` funnel carries the
  emit seam (emit the LOCAL binding to peers; never receive one). Pure mechanism, dark by default
  behind `multiMachine.stateSync.topicOperator`; a single-machine install is a strict no-op. With
  `UserRegistryReplicatedStore`, the WS2 memory family is COMPLETE (7 kinds; playbook deferred).
  Spec: `docs/specs/multi-machine-replicated-store-foundation.md` §4 / §7,
  `docs/specs/ws23-relationships-userregistry-security.md`.

## Live Credential Re-pointing (Subscription & Auth Standard)

The machinery that can move a pool account's OAuth credential between config-home "slots" without
restarting the sessions reading them — the "stock-trader" rebalancer. Ships dark/dry-run-first (live on
a development agent in dry-run, dark on the fleet); a real credential write needs a deliberate
`dryRun:false`. Spec: `docs/specs/live-credential-repointing-rebalancer.md`.

### CredentialRebalancerPolicy

The pure §2.4 decision core: `decidePass(snapshot)` computes the zero-or-more credential swaps for one
balancer pass from a read-only snapshot (per-account quota + reset proximity, per-slot tenancy/verify/
activity, cooldown state, resolved config). Objective-0 dead/quarantined-default eviction + the
correlated-oracle-outage floor; objective-1 wall avoidance + the bounded wall-override (fresh-data gate,
`maxForcedSwapsPerPass`, per-window override budget, recency gate); objective-2 use-it-or-lose-it drain
(weekly-only, headroom floor, per-slot drain-in-progress hold); eligibility + hysteresis (per-pair +
per-tenant cooldowns on the account basis, urgency-clamped min-improvement floor, 1 swap/pass). No IO,
no authority — it decides; the actuator routes an accepted decision through the gated executor.

### CredentialRebalancer

The stateful orchestrator that wraps `decidePass()` in a pass loop: on each `tick()` it builds the
read-only snapshot from injected providers, asks the policy for the swaps, and actuates each through the
injected `CredentialSwapExecutor` wrapper — but ONLY under the feature's dark/dry-run gate (dark = a
strict no-op; dry-run actuates the decision but the executor writes nothing). Carries the cross-pass
hysteresis the pure policy cannot (cooldown timestamps) and the §2.4 P19 breaker (N consecutive LIVE
failed swaps opens it; a success resets it; it self-heals by re-probing).

### CredentialRebalancerSnapshot

The pure mappers translating the live system state into the policy's snapshot: `mapAccount` (a
SubscriptionPool account → `AccountState`; a missing quota reading maps to an epoch `measuredAt` so the
account is treated as stale/source-only; `rate-limited` stays eligible so wall-avoidance can rescue its
slot), `mapSlot` (a CredentialLocationLedger assignment → `SlotState`), and `resolveRebalancerConfig`
(clamp the configured knobs + derive the cooldowns from the poll interval). Kept pure so a units/sign
bug that would mis-steer the balancer is unit-testable.

### CredentialRepointingLivetest

The §5 livetest battery as testable orchestration — the dry-run→live PROMOTION gate (NOT part of merge
CI; runs only when the operator arms it at enablement, since it exchanges REAL credentials between REAL
accounts). Drives the automatable round-trips (identity-verified exchange-then-restore via the oracle,
always restoring) and surfaces the inherently-manual items (refresher correctness, the §0.c at-expiry
residual via a disposable grant, liveness) without ever auto-passing them. An `armed` guard performs
zero swaps unless explicitly armed, so importing or unit-testing the module can never move a credential.

### POST /credentials/livetest (the promotion gate)

`POST /credentials/livetest` is the reachable entrypoint for the §5 livetest battery (the
`CredentialRepointingLivetest` harness) — the dry-run→live PROMOTION gate. It wires the harness to
the real swap executor + identity oracle and runs the automatable round-trips. Two independent
gates protect it: the harness performs ZERO swaps unless `armed:true` is in the request body (the
operator explicitly arms the battery), and even armed the executor's own `dryRun` keeps writes off
until a deliberate `dryRun:false`. Dark → 503; every named slot is validated against the enumerated
ledger set (→ 400) before the harness runs. The report is scrubbed and carries no token material.

## Mobile people and MSP grants (MobilePeople, MobileMspGrants)

`MobilePeople` maps each paired phone to a person in the user registry (read through a small `PeopleLookup` interface that `UserManager` satisfies) and gives it a role, `owner`, `msp` or `team` (a `team` phone comes only from a signed invite). A device record with neither field is the owner's phone. The module is pure. `MobileMspGrants` holds the owner's per-person grants that open owner conversations or Slack to an MSP phone. It is machine-local, written atomically with mode 0600 to `state/mobile-msp-grants.json` beside the device registry, and keyed by `UserProfile.id`.
