# Side-Effects Review — Antigravity CLI as a full framework (`antigravity-cli`)

**Version / slug:** `antigravity-cli-framework`
**Date:** `2026-12-01`
**Author:** `echo`
**Second-pass reviewer:** `required: session lifecycle, a permission-prompt answer path, credential handling, pool-authority change. Echo runs a fresh reviewer subagent on the integrated tree before the commit slot`
**Change class:** `Change class: capability — ladder: dark: enabledFrameworks contains antigravity-cli`

## Summary of the change

This change makes Google's Antigravity CLI (`agy`) Instar's sixth framework at parity with
Claude Code and Codex. The spec is `docs/specs/antigravity-ai-pro-lane.md`, amended
2026-12-01 21:00 PST to the full-parity scope. It supersedes the earlier phased plan, in which
jobs were a later spec and interactive sessions were declined. Slice 1 (data shapes and pure
functions) is folded in. Files, by piece:

- **Slice 1 (already green on 2026-12-01 20:47):**
  - `src/core/subscriptionEnums.ts`: framework `antigravity-cli` and quota source
    `antigravity-usage-page`.
  - `src/core/SubscriptionPool.ts`: `AccountQuotaSnapshot.groups` with
    `{ utilizationPct, resetsAt? } | { unknown: true }` windows.
  - `src/core/SubscriptionAccountMetaReplicatedStore.ts`: strict `groups` validator.
  - `src/providers/adapters/antigravity-cli/usagePage.ts` (parser and snapshot mapping) and
    `admission.ts` (admission decision).
- **Framework census:** `antigravity-cli` in `IntelligenceFramework` and every exhaustive
  Record and hand-written framework list (spec §2), plus the adapter's `config.ts`,
  `policy.ts`, `index.ts` and `capabilities.ts`. `BUILDERS` in
  `intelligenceProviderFactory.ts` gets a refusing entry. `Config.ts` gets `detectAgyPath`.
  The drift-test fixtures and lint lists are updated, as is `routes.ts` `sessionFramework`
  (the slice-1 exclusion is removed).
- **Interactive sessions:** `transport/agyInteractive.ts`, `control/` (pane patterns),
  `observability/sessionId.ts`, and the `PermissionPromptAutoResolver`, process and activity
  signal, `SessionReaper` and stall-class entries.
- **Headless jobs and the review lane:** `errors.ts` (`classifyAgyFailure`),
  `transport/agyHeadless.ts`, the job-runner glue, and the reviewer door in
  `crossModelReviewer.ts` (family `gemini`; order antigravity → gemini-api → gemini-cli).
- **Quota and failover:** `SubscriptionPool` admits `antigravity-cli` rows.
  `SubscriptionPoolAuthority.parseAccountsAuthority` skips unknown-framework rows instead of
  rejecting the file, and the rollback hold is added (`downgradeHold.ts`, `frameworkPinHold.ts`: pool rows and
  topic pins in a git-ignored local overlay; job files are never edited). There is no enrolment guard: it was removed in round 6
  (`enrolmentGuard.ts`, its wiring and tests deleted), because the pool authority is per
  machine and replicated metadata already drops an unknown framework per record. Also: the
  45-minute `AntigravityQuotaReader` (one reader per account across machines), the
  peer-readings pull (`peerReadings.ts`), Accounts rendering of `groups`, and placement and failover through
  `QuotaAwareScheduler` / `windowAwarePlacement` using `admission.ts`.
- **Antigravity-only agents:** `src/providers/adapters/antigravity-cli/internalProviderRoutes.ts`
  holds the agent-facing route order and `planAgyOnlyInternalSource`. The one order (spec
  §5.3, D49) is: a held non-Claude engine already enabled (Codex; pi or OpenRouter with a
  non-Anthropic model; `gemini-cli`), then the internal Gemini free key
  (`gemini_api_key_internal`), then the deterministic floor. Jev is not a general route; the
  existing Jev-backed detectors keep using it wherever its key is held. There is never a
  Claude route. The module also holds the one-sentence owner asks and the setup line. The
  internal Gemini API provider and the agy setup-wizard driver come from the census piece.
  Setup-wizard step 4j asks the key question as a yes/no and never shows a list. Test:
  `tests/unit/antigravity-only-routes.test.ts`.
- **Two homes and admission gates (rounds 6 and 7):** `config.ts` `resolveAgyHome(agentId,
  slot, purpose)` (`review` → `toolless`, `work` → `tools`); `workHomeMcp.ts` rewrites
  Instar's MCP entries in the `tools` home at boot and on `refreshHooksAndSettings`;
  `ensureAgyHomes` signs in any missing home (boot, framework enabled, after upgrade, after
  follow-me; 1 h → 24 h back-off); `admission.ts` gates run cheapest first (owner-work, home,
  config, version cached against the binary's `stat`, quota, identity for the chosen account
  only, 15 s probe timeout), with no account-touching `agy` call before the version check; the
  `toolless` home's instruction and config paths are hashed against a manifest (a named
  runtime-state set is not hashed; any other path is drift) and each review's runtime files
  are removed after the pass; the child env is built from an allowlist (`env -i` for tmux; no
  `INSTAR_*` variables for review, canary and probe launches); `useG1Credits:false` in every
  launch builder, with spend checked through the AI-credit balance (`agy -p /credits`) read in
  the background with the identity probe and booked as owner use only when every machine's
  complete run history clears the gap, otherwise a precautionary pause (agy never logs the
  setting); log parsers match only `agy`'s anchored record format; all run logs
  under `<slot>/run-logs/` (live logs never pruned, probe ring of 5, 7 days / 200 MB). The MCP
  writer also runs before every work-lane spawn. An Antigravity-only setup runs a pre-wizard
  step in `setup.ts` (signature check, one Google sign-in, slot 1 signed in) before the wizard.
- **Internal Gemini provider and the one ask (rounds 6 to 8):** free tier only, verified by
  the agent against the project id and the displayed key suffix, expiring after 24 h,
  re-checked daily by the lease holder and on any 429; a paid tier at creation is retried once
  in a fresh project, then the floor with no owner re-ask; no `MeteredSpendGate` path for
  internal calls; a lapsed key runs the deterministic floor. Only owner-side text reaches it
  (the owner's messages and the agent's replies in an owner-only conversation, nothing quoted
  or fetched). The pacer lives in `LlmQueue`'s priority lanes (outbound gate first), takes the
  caller's deadline, and never trips the shared breaker; a refusal is a provider error, so
  gating calls swap or fail closed and only advisory calls take the floor. With no provider the
  outbound gate is still built around a throwing stand-in and runs with `advisoryMigration` on:
  leak rules are recorded nudges, B15 still blocks, the credential guard is unchanged (D107).
  10/min and 1000/day are pacing targets: over them only advisory calls are shed (1 in 10
  probes while no 429 in the last hour), gating calls on any lane go on to Google's 429
  (D104). The per-minute target is split across live machines; the daily target uses
  local plus peers' counts. Consent and provenance are one record replicated with the key. The
  ask is first a yes/no in wizard step 4j; otherwise one agent-wide card sent by the lease
  holder, approvable only by the verified owner, expiring after 7 days. There is no Secret
  Drop path.
- **Docs and awareness:** the spec and its plain-English overview,
  `src/data/awareness/antigravity-cli.md`, and this artifact and the release note.

## Decision-point inventory

- `decideAntigravityAdmission` (`admission.ts`): **add**. It gates placement of every
  Antigravity run. Floors: known evidence first, the time-scaled agent-wide reserve (clamped
  at 50 %) on a fresh non-suspect reading, the admission formula (remaining − reserve −
  outstanding) ÷ machines with the framework enabled and signed in, reservations from local and fresh peer data
  with a margin for stale peers, and the exhaustion wall. Estimates are seeds until 5
  isolated samples, then the measured 75th percentile. Arbiter: the agent, through
  config with a logged reason.
- Owner-work check (spec §3.2 gate 1): **add**. This is an invariant from clause 6. It refuses
  to place a different team member's conversation on the owner's account, and the
  conversation is then placed on another framework.
- Identity, config and version drift checks (spec §3.2): **add**. They refuse a spawn on that
  account, and the run falls back. Each has a self-heal path; an identity mismatch is healed
  by re-signing the home in as the recorded identity. Agent-fixable outcomes go to the repair
  queue, never Needs-you; an owner item is raised only for a physical step.
- `useG1Credits:false` (every launch builder): **add**. Invariant: the flag on every launch.
  No credit exposure is accepted (D117–D120): an account above 0 or never read is refused in
  every lane until the override is verified (record keyed by code-signature hash, account and
  launch mode, proxied-on-read, D121). Verification is one turn, fixed prompt, 30 s timeout,
  ceiling at most $0.05 through the pay-per-use proof-reservation and spend-ledger path (D124),
  at a reader-confirmed wall with the overflow setting read ON (D121), after every holder ACKs
  a durable 30-minute hold and zero live runs by direct pool request (D122), authorised by a recorded standing spend grant or
  one Face ID owner card, never a repair item. After it, the 5-minute watch is a tripwire that
  cancels the record on any overlapping drop. A drop with no overlapping run is booked as the
  owner's own use and the account stays open.
- Config gate on two homes: **add**. The `tools` home: only an MCP entry Instar did not write
  is drift (Instar's entries are rewritten on boot, update and before each work-lane spawn).
  The `toolless` home: its instruction and config paths must match the recorded manifest,
  with no exemption for defaults; a file outside those paths and the named runtime-state set
  is drift.
- Version gate: **add**. Version plus code-signature hash, cached against the binary's `stat`;
  drift runs the upgrade step (signature check, re-probe, canary).
- Canary gate on the review lane: **add**. The review lane runs only on a valid record for
  (code-signature hash, macOS build, review argv hash), reusable from a peer and expiring
  after 7 days (the external-fetch item is always run locally, never reused); otherwise the
  next door. If the external fetch reached its endpoint, the
  pass goes to the next door and `agy` is sent nothing until the record expires or the
  version changes.
- Internal Gemini key gates: **add**. Free-tier verification (no paid path) and owner-side
  text only; otherwise the deterministic floor.
- Fallback target rule (`placeAntigravityWork`): **add**. Only engines explicitly in
  `enabledFrameworks`, installed and signed in; none means wait up to the wall, a capacity wait
  with one notice, or the job's catch-up policy. Never Claude by default.
- Rollback guard (spec §9): **add**. Before a rollback the default engine is pointed away
  from Antigravity; with no other enabled engine the agent rolls forward instead, with one
  owner notice if that fails; holds are a local git-ignored overlay, never an edit of a
  tracked or replicated store.
- `BUILDERS['antigravity-cli']` and the `internalFrameworkDefault` / swap-chain refusal:
  **add**. An invariant from clause 6.
- `PermissionPromptAutoResolver` Antigravity signature: **add**. It answers approve-once only.
  It applies only to prompts `--dangerously-skip-permissions` does not suppress. A menu it
  detects but does not answer goes through the normal stalled-session path.
- Reviewer family selection: **modify**. It adds a first door to the `gemini` family. The
  floor stays one Gemini pass per round.
- `parseAccountsAuthority` unknown-framework handling: **modify**. It used to reject the whole
  file; now it skips the row with a logged note and keeps its text.
- `classifyAgyFailure` (`errors.ts`): **add**. An ordered table over diagnostics only, where
  an unknown shape is never success.

---

## 1. Over-block

- **Owner-work check:** a conversation whose principal cannot be resolved by the server is
  refused for Antigravity. That includes a `self-reported:*` session. It still runs, on
  another framework, with a notice. The cost is quota placement, not lost work.
- **Identity unverified:** a log-format change in a future `agy` would make every probe
  unverified, and every Antigravity run would fall back to Claude or Codex until the agent
  adapts the parser. Visible in the weekly fallback count, and backstopped by a 24 h
  repair-queue record.
- **Thresholds:** 20 % (five-hour) and 15 % (weekly) reserve headroom that jobs and reviews do
  not use, scaled down as the reset approaches. It is one agent-wide value, never above 50 %,
  and at each peer pull each machine takes one share of the headroom that its jobs and reviews
  debit until the next pull; the share subtracts all outstanding local and peer commitments
  (D115, D123). The reserve and reviewer ladder live in a replicated record
  store on `ReplicatedRecordEmitter`, newest generation wins (D114). This is deliberate: the owner's own use shares the windows. The owner's
  own conversations may use the reserve, and with no fallback engine the thresholds give way
  and work runs up to the wall.
- **Canary gate:** a machine with no valid canary record sends its Gemini review pass to the
  next door (possibly the paid one) until the canary passes; a missing record is retried on the
  next reader tick with room, an inconclusive or failed one daily and after a version change,
  and an open external fetch only at expiry or a version change.
- **Suspect readings:** an exhaustion error shortly after a roomy reading, or a page reading
  showing room after a wall and before the reset, counts as unknown until the reset or a CLI
  `/usage` reading agrees within 1 point; runs are then admitted `unmeasured`.
- **Internal key lapse:** if free-tier verification lapses, an Antigravity-only agent's quick
  checks drop to the deterministic floor until the agent re-verifies. Text written by anyone
  but the owner always uses the floor.
- **Pool authority skip:** a row skipped for an unknown framework disappears from that
  release's Accounts view until an upgrade. A logged note names it.

---

## 2. Under-block

- **Stale or missing reading:** the run is admitted as `unmeasured`. This removes the earlier
  one-pass-per-five-hours floor, which had no evidence (round 5) and no clause-6 basis. The
  backstop is `agy`'s own exhaustion response (wall, then failover), and the weekly line counts
  `unmeasured` runs so the agent can act.
- **Concurrent use of one home:** like a Claude config directory, one signed-in home serves
  several runs at once. Whether `agy`'s login refresh is safe under that is unverified. The
  stall matrix row and the identity probe watch for it.
- **Session and job permissions:** sessions run with `--dangerously-skip-permissions`, like
  Claude Code and Codex sessions, and jobs run with `--mode accept-edits --dangerously-skip-permissions`. Accept-edits alone
  was measured to deny every shell command silently while still reporting success. This is the
  same posture as Claude Code and Codex jobs. Review passes alone are read-only, in the
  tool-less home. A job result
  that still lists `denied_actions` is booked as not done.
- **Model selection:** the CLI reports only its selected model, so reviews are never counted
  toward cross-family independence (`crossFamily: false`, `familyEvidence: 'selection'`).
- **Same account on two machines:** reservations reach peers through the 10-minute pull, so
  sharing is best effort: at most one admitted reservation per machine per successful pull
  interval can overlap. Walls are pushed to peers at once; a peer silent for more than two
  intervals adds its lane seed as a margin. The exhaustion wall is the backstop.
- **Lane `session`:** the owner's own topic conversation may use the reserve. Only a
  server-confirmed owner topic session started or resumed by an owner message counts; helpers,
  autonomous runs and Threadline-inbound sessions are lane `job`.

---

## 3. Level-of-abstraction fit

The adapter lives in `src/providers/adapters/antigravity-cli/`, beside `grok-build/` and the
Codex adapter, and reuses the shared session, job, reviewer and pool machinery through the
same hook points the other frameworks use. Quota readings reuse `AccountQuotaSnapshot`, the
replicated account projection and `QuotaHistoryLedger`. The parser and admission decision are
pure modules. The reader is an in-process timer, like the other quota pollers. Nothing builds
a parallel path.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] Yes — this change has block/allow surfaces (admission, owner-work, drift checks, the
  internal-provider refusal and the permission auto-answer).

Each surface rests on a measured fact or an external rule, not on interpreting free text:

- **Admission:** a parsed percentage plus reservations.
- **Owner-work:** the server's own session binding.
- **Drift checks:** an exact identity string, a version string and a config set.
- **Internal-provider refusal:** a framework id.
- **Permission auto-answer:** detection of a menu shape, with one fixed approve-once answer.

None of them uses an LLM judgment to block. The failure classifier holds no block authority
beyond marking a run failed or setting a quota wall that a later reading can lift.

## 4b. Judgment-point check (Judgment Within Floors standard)

The thresholds, reservation seeds, reader cadence and identity escalation timing are
agent-adjustable with a logged reason. Their floors are declared in the spec's "Decision
points touched". The fixed "two probes then Attention" rule and the fixed blind-pass limit
were removed in this amendment, in favour of agent judgment within a floor (round 5).

---

## 5. Interactions

- **Shadowing:** Antigravity rows are matched by exact framework in every placement path. A
  unit test asserts that Claude, Codex and Gemini CLI placement never returns one.
- **Double-fire:** one elected reader per account across machines (lowest live id among
  reader-enabled machines, next-lowest on failure; others read only when the newest good
  reading is over 60 minutes old), on-demand reads join an in-flight read, one account at a
  time per machine, and the profile mutex shared with normal-Chrome tasks and
  subscription-signin. There is at most one sign-in hand-off per profile, and the internal-key
  ask is sent by the lease holder only.
- **Races:** reservations are written under an in-process mutex per account, and the
  read-check-reserve step is atomic within the server.
- **Feedback loops:** a quota wall moves work to Claude or Codex, which can raise their use.
  Their own quota brakes are unchanged.
- **Existing readers:** top-level `fiveHour` and `sevenDay` are written only when known, so
  every existing reader keeps its assumptions. `groups` is new and optional.
- **Pay-per-use Gemini:** it becomes the second door of the review family. Its cap and rules
  are unchanged. Its spec's rule about the personal AI Pro is amended (spec §1b), and the
  go-live screen line is updated.
- **Follow-me:** for an Antigravity row it performs the sign-in (both homes) on every pool
  machine by default, never a credential copy.
- **Circuit breaker and outbound gate:** the internal Gemini provider's pacer sits in
  `LlmQueue` with the outbound gate's lane first and never waits past the caller's deadline.
  Over a pacing target only advisory calls are shed to the deterministic floor; gating calls
  on any lane stop only at Google's 429, and a 429 reaches them as a provider error through the
  failure swap. With no provider at all, `server.ts` still builds `MessagingToneGate` around a
  stand-in that always throws, run with `advisoryMigration` on and its own no-provider path:
  leak rules are nudges with a recorded override, B15 still blocks, and a degradation record
  names the gate. It never trips the shared `LlmCircuitBreaker`.
- **Reachability during a full wall:** on an Antigravity-only agent with every account walled,
  no AI session answers until a reset, at parity with a Claude or Codex wall (clause 6, never
  Claude, the D60 consent covers internal checks only). The reachability floor is booked unmet
  with respawn deferred; the deterministic lifeline floor answers (wall status, earliest reset,
  pause jobs); the wall notice goes through the deterministic funnel with retries and is the
  only wall voice (held messages marked covered, `describeQuotaWall` false for Antigravity);
  one one-tap card starts one `FrameworkLoginDriver` sign-in; held messages are replayed on the
  lift by the conversation's lease holder only, deleted only once answered. Cross-engine moves
  go through Never-Silent's `frameworkFallback`, after the other model group. There is no
  AI-credit card: `useG1Credits:false` on every launch has no exception (D103).
- **Config and topic pins on rollback:** older releases resolve an unknown framework to Claude
  Code and drop unknown pins. The default engine is moved off Antigravity first (or the agent
  rolls forward), and pins are held in a local overlay only. Job files are never edited,
  because `jobs.json` is git-synced; if the old job loader would fail the whole load, the
  downgrade is refused and the agent rolls forward.
- **Updates:** Instar's MCP entries in each `tools` home are rewritten on boot and update, so
  a changed MCP set does not refuse sessions; `ensureAgyHomes` signs in a missing `tools` home
  on slots made under the one-home layout.

---

## 6. External surfaces

- **Other agents / install base:** the new framework value reaches every agent on update and
  is inert unless enabled. A peer still on an older release drops a replicated Antigravity
  account record: a stale view, never a wrong value. From this release on, an unknown
  framework row in the pool file is skipped rather than fatal.
- **Persistent state:** these are new:
  - pool rows with framework `antigravity-cli`;
  - per-account slot folder with two homes (`toolless`, `tools`), `quota-state.json` and
    `run-logs/` (0700, outside synced and backed-up trees, excluded from Time Machine);
  - canary records keyed by code-signature hash, macOS build and review argv hash, reused by
    peers through the peer pull;
  - the internal Gemini provider's per-machine day count (served to peers) and the key's one
    consent and provenance record, replicated with the key;
  - `logs/antigravity-quota-reader.jsonl`;
  - the rollback overlay under `state/` (`subscription-pool.antigravity-held.json`, the held
    local topic-pin mirror and profile snapshot), git-ignored and never replicated, which
    exists only during a rollback.
- **Google:** headless and interactive `agy` runs on the owner's AI Pro account, and a 45-minute
  read of the owner's own settings page in his browser profile. Both are within clause 6 as
  read on 2026-12-01.
- **Operator surface:** the Accounts page gains a row with two groups, and pinned topics gain
  fallback notices that name the reason.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The Accounts row shows source, age and "unknown" honestly, never a guessed bar. A fallback
notice names the reason in plain words, for example "Antigravity's 5-hour allowance is below
the reserve, so this answer came from Claude".

## 6c. Delight the user (Delight the User standard)

The Accounts page now shows an Antigravity account the way the owner needs to read it. Google
meters Gemini models and Claude & GPT models separately, so the row gives one short labelled line
per group and window ("Gemini · 5-hour", "Claude & GPT · weekly"). Each line has its bar, its
percent and its reset, lined up with the Claude and Codex rows. The row's big number and the page's
"most used" chip use the tightest window across both groups, so the headline never hides a group
that is nearly out. A window with no reading shows the word "unknown" in a muted style, with no
bar, never a misleading empty or full one. One muted line says where and when the reading was
taken ("Read on Mac Studio, 8 min ago"). One plain extra line appears only when something is not
fine, and it says that the agent is handling it, so the owner has no action to take. The group
heading and kind say "Antigravity", never the internal framework id. On a phone, each group label
sits on its own line above its bar, so nothing wraps mid-word. The full home states and the last
refusal live in the account's details panel. The three other console files only add the word
"Antigravity" to their engine-name maps, with no layout change.

- Screenshots: rendered from the real console code and console.css with the same account data before and after.
- Before: docs/specs/images/antigravity-accounts-before.png
- After: docs/specs/images/antigravity-accounts-after.png
- Before: docs/specs/images/antigravity-accounts-phone-before.png
- After: docs/specs/images/antigravity-accounts-phone-after.png
- Before: docs/specs/images/antigravity-accounts-before.png
- After: docs/specs/images/antigravity-accounts-after-attention.png

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Spec §10 covers each new surface:

- **Machine-local** (`physical-credential-locality`): both account homes and the reader's
  browser profile; never copied.
- **Machine-local** (`hardware-bound-resource`): run logs (under their own key), the binary,
  review workspaces, the held rollback overlay (including the held pool rows and the held
  default framework), the reader audit log, repair-queue records and the per-machine config
  key `antigravityCliPath`.
- **Proxied on read:** `quota-state.json` walls (with setter), suspect status and reservation
  sums; canary records (`canaryRecords`, reused by peers with the same key); the peer-readings
  cache; the internal key's day count; all through `GET /subscription-pool/antigravity/quota`
  and the 10-minute peer pull.
- **Replicated:** pool rows and quota snapshots, through the existing pool and account
  projection; the one agent-wide reserve; the agent-wide `antigravity.reviewerModels`; the
  internal key with its one consent and provenance record.
- **Per machine:** `enabledFrameworks`; placement of pinned work prefers machines where it
  includes `antigravity-cli` and the account is signed in (`/capability-registry`).

A machine gets an account only by signing in itself; the agent does that on every pool machine
where the framework is enabled, by default. Repair-queue records and owner items are keyed per
account and machine; the internal-key ask is keyed agent-wide.

---

### 7b. Write domains for the new routes (standby-write-reconciliation §3.5)

The six new mutating routes are declared under the write-domain registry. Admission there is still
dry-run (`WRITE_SURFACE_INVENTORY_COMPLETE = false`), so nothing is refused today.
- `POST /subscription-pool/antigravity/quota/read`: machine-local. Any machine, a standby included,
  may be the elected reader; peers converge on the 10-minute peer pull, and the newest reading per
  account wins. Its state file is excluded from git sync.
- `POST /subscription-pool/antigravity/reserve`: machine-local. This is the agent-wide reserve on
  the replicated `antigravity-settings-record` store: the newest generation wins, and on a tie the
  stricter reserve is kept.
- `POST /subscription-pool/antigravity/credit-verification/hold` and `.../release`: machine-local,
  per-machine path. A hold lives in this machine's own account home, expires within 30 minutes, and
  must be accepted by every holder, standbys included.
- `POST /subscription-pool/antigravity/quota/wall-notice`: machine-local, with the same peer-merge
  story as the reading route. It starts the peer pull that the timer runs, and that pull persists:
  peer readings, and the reserve merge through `agyReserveStore.mergePeer` (Identity's correction).
- `POST /internal-gemini/verify-tier`: cluster-shared, because it writes the one agent-wide tier
  record. That matches the lease-holder-only daily read.
An agy session's own reservation on a standby is an in-process quota-gate call, not one of these
routes, so placement on a standby is unaffected.

---

### 7c. Keyword-intent ratchet after the main merge

The shared verify failed the keyword-intent decision ratchet. `AGY_TIER_WORDS`, a closed set of
generic tier words checked by whole-value membership against a configured model id, sat inside the
1,500-character window the detector reads after main's existing `CODEX_SIGNIN_TRIGGER_RE`. It now
sits next to the class that uses it. Neither the ratchet nor its baseline changed, and the set reads
no one's text.

---

### 7d. Two e2e failures on the merged tree

- `tests/e2e/context-layer-h3-alive.test.ts` pins the exact `new TopicSummarizer(...)` wiring in
  `server.ts`. This change adds the learning-owner argument (the summary prompt's authorship), so
  the pinned text is updated to the exact new wiring. The test stays strict.
- `tests/e2e/dev-preflight-cli.test.ts` failed because the new `/internal-gemini` route prefix was
  not classified. It now has a `CAPABILITY_INDEX` entry (`internalGemini`), so agents can discover the
  free-tier check. The entry reports which door serves internal calls, and the routes answer 503
  when the Gemini route is not set up.

---

### 7e. The first full unit read of the merged tree (12 files)

The full unit lane on the merge with main found 12 failing files. All were fixed in code, and the
coverage tests were made complete for antigravity-cli:
- **Server error response:** `POST /internal-gemini/verify-tier` returns its error through
  `operatorError`, per the storage-error ratchet.
- **Topic labels:** the two `[telegram→session]` capacity-wait labels use `topicRef`, per the
  topic-ref ratchet.
- **Child-process input:** the agy sign-in tmux exec and the pre-wizard code buffer guard their
  child's stdin with `guardChildStdin`.
- **Slack resume:** the Slack spawn catch puts the resume entry back once, before it branches, with
  the same behaviour; the slack-refused-hold wiring pin is unchanged.
- **Unknown-author catch:** it moves from `TopicSummarizer` into `authorshipOfRowsWithOwner` in
  `textAuthorship.ts`. This way the summarizer's LLM callsite stays an honest reviewed-advisory entry
  in no-silent-llm-fallback.
- **Internal Codex account pin:** the internal-codex-account-room wiring pin now names the
  `CODEX_CLI_FRAMEWORK` constant, because the framework-name ratchet holds at 1109.
- **Short alias:** `antigravity` resolves to `antigravity-cli` in `FRAMEWORK_ALIASES`, alongside `agy`. framework-list-drift's
  one-short-form-per-framework count names `agy` as the single listed extra short form, and the test compares the exact short-form map, so a missing pair or any unlisted copy fails.
- **Process needle:** agy's process grep needle is `[a]ntigravity`, a single token. The `agy`
  wrapper execs `antigravity` at once, and a bare `[a]gy` would match unrelated command lines.
- **Spinner glyphs:** agy's live-activity pattern recognizes the shared braille spinner, so a test
  runner waiting in an agy pane reads as busy.
- **Coverage test lists:** the lists that enumerate every supported framework include
  `antigravity-cli`. The arg-rendering matrix gains an agy stub binary, and it pins the EXACT
  shell-wrapper shape: interactive `set -- '<bin>' …; exec /usr/bin/env -i "$@"`; headless, the agy
  job wrapper script running `"$@" < "$0"`, with the prompt file at argv[3] and the binary at argv[4]
  (Identity's correction: the binary must be the exec target, not just an argument).

---

### 7f. The first shared verify's integration read (setup skill guard)

The M5 shared verify of ebec71d7 passed the whole unit lane and failed two integration files.

- `tests/integration/setup-gemini-dispatch.test.ts` pinned the old one-framework predicate
  `framework === 'claude-code' && !fs.existsSync(skillPath)`. The predicate deliberately covers
  Antigravity too: setup-wizard/agy-driver.ts runs the SAME setup-wizard skill. The test now pins
  the exact two-framework condition and refuses any gemini-cli or codex-cli comparison (literal
  or `*_CLI_FRAMEWORK` constant) on the skill-existence line. The existing Gemini negatives are kept.
  Reviewer and Identity concurred.
- The `src/commands/setup.ts` comment above the check now names both skill-backed paths. This is a
  comment-only change; no behaviour changes.
- `tests/integration/telegram-origin-worker-recovery.test.ts` ('expected 409 to be 200') is the
  known flake. It was seen on main on 2026-11-29 and on PRs 4103 and 4145. The branch only adds
  antigravity-cli to the origin harness-name lists. A focused rerun on this head confirms it.

### 7g. agy 1.5.21's login-method menu (found live)

The first live sign-in attempt, run on a disposable slot (2026-12-02, cleared by Identity and Studio Turns), ended at
`no-url`. No OAuth happened. One cleared, no-browser diagnostic showed why. In a fresh, signed-out home,
agy 1.5.21 first shows a login-METHOD menu ("Select login method: > 1. Google OAuth / 2. Use a
Google Cloud project") and prints no sign-in link until a method is chosen. `runAgyCliSignIn` waited
only for a link.

- `classifyAgyLoginMenu` (deterministic, P15 tier0) recognises the menu. It returns
  'google-oauth-selected' only when all of these hold:
  - there is exactly ONE menu block: one header, directly followed by its numbered option rows;
  - the block is EXACTLY the two observed rows in order: "> 1. Google OAuth" (the sole highlight),
    then an unhighlighted "2. Use a Google Cloud project" (Identity 1eec04e3);
  - no highlighted numbered row appears outside the block.
  Anything else is 'other-selected': both options highlighted, a highlight outside the block, two
  blocks, no options, a one-row partial frame, or an extra or changed option. The Cloud-project route is never chosen (Identity 741c4a91).
- `runAgyCliSignIn` answers the menu with ONE Enter through a new `pressEnter` port. The port sends no text,
  just a bare `send-keys Enter`; the tmux pane ports and the pre-wizard ports implement it. A highlight
  other than Google OAuth fails closed with the new step `login-menu`, but only after TWO frames in a
  row show it, so a partly drawn first frame is not a verdict. After the one Enter the menu is never
  classified again: a transition frame cannot fail a good choice, no second Enter is ever sent, and the
  run ends at `no-url` at the deadline.
- Tests: the captured screen shape, both classifications, the single Enter coming before the code, the
  no-second-Enter bound, the fail-closed path, and the pane-port argv.
- Secrets and terms: unchanged. The token is still never read; the menu answer carries no secret.

### 7h. Google's account chooser (found live)

With the menu fix in place, the next cleared live run (2026-12-02 13:23) opened agy's sign-in link and
stopped within about 4 s on a page matching the challenge list. A cleared, diagnostic-only run
(14:21; no click, no input, no code passed on) reported the fixed match ID M10, "choose an account",
read from accounts.google.com. That is Google's ordinary account chooser. Neither production
browser port (`agyPreWizard`, `agyServerWiring`) could get past it, so a sign-in could never finish
without a person at the screen.

- New shared module `googleCodeFlow.ts`; both ports now call `obtainAgyCodeViaChrome` instead of
  their own loops.
- One monotonic 60 s budget (`performance.now`) covers the whole browser step. The open, every 2 s
  wait and every page read are capped to the time left. The old loops were 30 x (2 s + up to 20 s)
  and had no overall deadline.
- `classifyGoogleAccountsPage` (deterministic, P15 tier0) sorts accounts.google.com text into
  'challenge' (verify or confirm it's you, 2-step, unusual activity, reCAPTCHA, not a robot, check
  your phone, try another way), 'chooser' ("choose an account") or 'other'. A challenge outranks the
  chooser.
- On the chooser, the recorded email must first be a valid address; otherwise the flow stops with no
  click. It then runs ONE origin-pinned script through `chrome-js.sh` (expected origin
  https://accounts.google.com, the same-task origin check, and the account-page safety preflight).
  Because a same-origin navigation could have replaced the page since it was read, the script
  re-checks inside the click's own task (Identity 03f39167, 19e3c504):
  - a SHOWN heading (h1, h2 or role=heading) reads exactly "Choose an account", and the rendered page
    text holds none of the challenge phrases, else `not-chooser`;
  - exactly one candidate qualifies: its `data-identifier` equals the recorded email, ONE complete
    line of its rendered text (innerText only, never textContent, so hidden labels do not count)
    equals the recorded email, so a longer address containing it never matches; it sits in an
    enabled account control (role link or button, a or button: itself or up to 3 ancestors; not
    disabled, not :disabled as inside a disabled fieldset, not inside aria-disabled); and
    neither the candidate, the control nor any ancestor is hidden, inert, aria-hidden, display
    none, visibility hidden or collapse, or opacity 0, and both have client rects. That control is
    clicked.
  It prints `clicked`, `not-chooser`, `absent` or `ambiguous`. The attempt is marked BEFORE the
  call is sent. Any other result, including a thrown call, a wrong-origin refusal or a
  safety-preflight signal, stops at the physical step and is never retried.
- It never clicks twice. A chooser seen again after the click stops. A challenge stops at once,
  with no interaction. It never types or fills anything. The code is still read only from
  codeassist.google.com, exactly as before.
- Any other page (for example a consent screen) is just polled until the budget ends, then stops at
  the physical step. Answering a consent screen is not in this change.
- Tests: the classifier; email validity; the click script run against a fake DOM (exact match,
  near-miss email, a shown superstring address, a hidden label, two shown matches, each hidden,
  inert, disabled or zero-opacity tile or ancestor, no account control, hidden duplicate, missing,
  hidden or different heading, a challenge in the page, quote-safe embedding);
  the same rules against a real DOM (jsdom, with layout stand-ins), including a button inside a
  disabled fieldset and a control 3 versus 4 levels above the account entry; the flow (code first, one chooser click then code, chooser again,
  every non-`clicked` result, challenge first, budget end, read caps); and the `agyServerWiring`
  wiring (own profile id, accounts origin, recorded email in the script).
- Secrets and terms: unchanged. The token is never read. The click carries the recorded email only,
  which is already shown on the page.

### 7i. Google's app sign-in page and Antigravity's callback (found live)

Two more cleared diagnostic runs (2026-12-02 18:34 and 19:10; chooser click only, then fixed-ID reads) showed
that after the chooser Google shows its app sign-in confirmation: a `/signin/oauth/` route with "Sign in to"
text, one Cancel and one Sign in button, footer links and no fields. A URL-only probe (agy started in a
throwaway HOME, no browser, no account touched, the pane killed and the home deleted) read agy 1.5.21's
sign-in link. It carries client `1071006060591-tmhssin2h21lcre235vtolojh4g403ep.apps.googleusercontent.com`,
the redirect to Antigravity's own callback page, `response_type=code`, an S256 challenge, `prompt=consent`,
offline access and seven scopes (cloud-platform, userinfo.email, userinfo.profile, cclog,
experimentsandconfigs, aicode, openid).

- **Bug fixed:** the code page origin was `https://codeassist.google.com`. agy's redirect lands on the
  antigravity.google origin at `/oauth-callback`, so the old flow could never have read the code.
  `AGY_CODE_PAGE_ORIGIN` now names that origin.
- **The link is pinned before any browser step:** `checkAgySignInUrl` accepts only Google's
  `/o/oauth2/(v2/)auth` with exactly the nine reviewed parameters, each once; Antigravity's client and
  redirect; a code response; S256 with a challenge; offline; `prompt=consent`; a state; and exactly the seven
  reviewed scopes, each once, in any order. Anything else stops at the physical step before Chrome opens. A
  future agy that asks for more access is never confirmed silently.
- **One Sign in click, bound in its own task** (`appSignInClickScript`, origin-pinned to
  accounts.google.com through `chrome-js.sh`): the path is `/signin/oauth/` but not a warning, danger or
  unverified route. The page's single `client_id` is Antigravity's, the page shows "Antigravity", "sign in
  to" and the recorded email on one full shown line. No challenge phrase and no unreviewed permission
  wording appear, no shown input of any kind exists, and there is exactly one shown Cancel and exactly one
  shown, enabled, non-inert button reading "Sign in". Every shown button must be Cancel, Sign in, or one of at most three
  naming Antigravity; any other shown button stops. Anything else returns a fixed refusal and the flow
  stops. The click is marked before dispatch and never repeated, and a page shown again stops.
- **The code is bound to this sign-in:** `AGY_CALLBACK_READ_SCRIPT` (no secret embedded, so nothing sensitive
  is in a process argument) returns the live callback path plus the state values and code candidates of the
  document's own navigation entry. `judgeAgyCallback` accepts only the exact `/oauth-callback` path entered by one
  fresh navigation from the exact callback origin, exactly one state equal to the launch link's state, and exactly
  one well-formed code (any code shown in the page must equal it). A reload or back/forward revisit, a missing or
  unbound navigation entry, a mismatch, an error redirect or a second code all stop.
- **Delivery is unchanged:** the code goes once to agy's own pane through tmux `load-buffer` stdin and
  `paste-buffer`, and the pane history is cleared and killed in `finally` (round-7 P11 test). The token file
  is checked for existence only, and the account is confirmed by `agy models`. The token is never read
  (Google terms clause 6).
- **Owner authority:** Justin 2026-12-01 19:57 (topic 145625 message 152809) asked to move forward with the
  recommended path, which was his AI Pro on the Mac Studio (152813). The same client and scope grant was
  made on his account that evening and reported to him (152820). He then asked for full parity at 20:50
  (152843). Each further agy home re-grants that identical request, and the pinned link refuses any other.
- **Tests:** new flow, link-refusal and callback cases in `antigravity-google-code-flow.test.ts`; jsdom
  cases in `antigravity-app-signin-dom.test.ts` (wrong client, repeated client_id, another app name,
  missing Cancel, unreviewed permission screen, shown field, hidden, disabled, inert, duplicate and
  decoy buttons, and the wrong account).

### 7j. The callback page wipes its own address (found live, fixed, proven)

Two cleared live runs (2026-12-02 22:01 and 22:30) passed the chooser and the app sign-in page ("Make sure that
you downloaded this app from Google", `/signin/oauth/v3/firstparty/nativeapp`: Cancel, Sign in, no permission
list, no fields) and reached the callback origin, but the flow never got a code. The public page source shows
why: a synchronous head script on `antigravity.google/oauth-callback` (`sensitiveParams = "*"`) moves every query
parameter out of the address with `history.replaceState` before any outside read can run, then shows the code in
the page. The old judge read `location.search`, always found it empty and waited until the budget ran out.

- **Fix:** the read takes state and code from `performance.getEntriesByType('navigation')[0].name`, the address
  the document was loaded from, which `replaceState` does not change. The state is therefore observed for the
  same navigation that delivered the code (Identity's condition: no binding, no acceptance).
- **Proof without an account:** a headless throwaway browser serving the real page bytes with made-up values:
  the old reader waited in every case; the new one reads the code after a cross-origin 302 and after a fresh
  redirect, stops on a reload, another sign-in's redirect, a back-navigation replay and an error redirect, and
  waits before the callback. A loopback run through the real `chrome-js.sh` (Chrome's isolated world,
  throwaway profile, external loads blocked by CSP) confirmed the navigation entry is visible there and a
  reload reports `reload`.
- **Live proof:** 2026-12-02 23:30, one attended session on the reviewed package: chooser, Sign in, code read
  privately and delivered once, agy signed in, and `agy models` matched the recorded account. Teardown removed
  the throwaway login by design.
- **Tests:** 14 stop fixtures plus the fresh-code path in `antigravity-google-code-flow.test.ts`.

### 7k. Merge with main: one exemption back inside the scanner window

- **Found:** after merging main 0e6428b5, the no-silent-fallbacks ratchet counted 494 against its 493
  baseline (each side alone is 493). This PR's two-line capacity-wait check at the top of the Telegram
  auto-spawn `.catch` pushed that catch's existing `@silent-fallback-ok` past the scanner's 20-line window.
- **Fix:** one in-window `@silent-fallback-ok` comment with its reason. The catch is not silent: the
  capacity hold is logged by `agyHeldInCapacityWait`, and every other error is logged and gets custody or
  the cold-start reply. No behavior change; the baseline is not moved; the merged count is 493 again.

## 8. Rollback cost

- **Turning it off:** removing `antigravity-cli` from `enabledFrameworks` stops the reader and
  every spawn. Pinned topics fall back with a notice. Pool rows stay, shown as disabled.
- **Code revert:** revert and ship a patch. A release from before this change rejects a pool
  file holding an `antigravity-cli` row, resolves an unknown framework to Claude Code and drops
  unknown topic pins. Before any rollback (`PeerSteward`, version-skew recovery,
  `installExactVersion`, or a manual downgrade, which the agent does, never the owner):
  - the default engine is pointed at another enabled engine; with none, the agent rolls
    forward (reinstalls the current version), and sends one owner notice if that fails;
    version skew without a crash and no other engine means no rollback;
  - pool rows and topic pins are held in a git-ignored local overlay under `state/`, stamped
    with a generation number and the hold-time value; synced job files and replicated topic
    profiles are never edited, and a downgrade whose old job loader would fail the whole load
    is refused (roll forward);
  - at the next upgrade's boot, or at once if the install fails, each held field is restored
    only where it still has the hold-time value; a pin set after the hold wins; conflicts go to
    the repair queue.
- **Google side:** local sign-out archives the slot folder. Revoking the app grant at the
  Google account level is the owner's decision.

---

## Conclusion

The change is safe to ship behind the framework switch. The only behavioural differences from
Claude Code and Codex come from Google's clause 6: never an internal provider, never touching
the login outside `agy`, and never placing another person's work on the owner's plan. The
review lane is read-only, which is the same posture as the Codex reviewer, checked by a live
canary. The internal Gemini key has no paid path and receives only owner-side text. The
review findings of rounds 5 to 9 are folded into the spec; their resolution tables are in
`docs/specs/reports/antigravity-ai-pro-lane-findings.md`.
Echo runs one convergence pass on the amended spec before the commit.

---

## Second-pass review (if required)

**Reviewer:** general-purpose subagent (independent read, briefed with the code and not the authors' conclusions; five rounds, final verdict CONCUR)

Required: session lifecycle, permission-answer path, credential-adjacent code, pool
authority. A fresh reviewer subagent, briefed with the code and not with the authors'
conclusions, reviewed the integrated tree on 2026-12-02 over four rounds:

- Round 1 (00:17 PST): OBJECT. It found three fail-open paths in the no-spend floor:
  - the credit-closure repair ran `agy` directly;
  - one owner approval was keyed without the account;
  - the spawn gates admitted everything while still unwired at boot.
  It also listed six should-fix items, among them the identity probe running an unverified
  binary, a per-machine grant cool-off, and a non-stable ledger call id. All were fixed, with
  tests.
- Round 2 (00:36): OBJECT on one further fail-open, an explicit account swap (configHome)
  that launched `agy` without the planner or gates. It was fixed: every agy spawn is
  planned, the scheduler screens swap targets with a silent dry-run peek, and a home that
  is not a pool row is refused.
- Round 3 (00:45): CONCUR, with two polish items: a closure reopens only on a
  verification newer than the closure, and the swap result names the account actually
  used. Both were done.
- Round 4 (00:52): CONCUR. Every edit to a pre-existing test was judged (a)-(d): none
  weakens an assertion or hides a bug. They are fixture or expectation changes tied to a
  named behaviour change (b), several also adding coverage (c).

- Round 5 (01:13): CONCUR on the Accounts page screen change. The reviewer opened and judged
  each picture against spec §6.3 and the Delight questions:
  docs/specs/images/antigravity-accounts-before.png,
  docs/specs/images/antigravity-accounts-after.png,
  docs/specs/images/antigravity-accounts-after-attention.png,
  docs/specs/images/antigravity-accounts-phone-before.png and
  docs/specs/images/antigravity-accounts-phone-after.png.
  The first Delight pass found five real defects before this round, all fixed: the headline
  ignored group windows, labels wrapped, "unknown" overflowed, a dead note, and the source line
  was missing from the row. The lifecycle test's read-count change (8 to 10, 4 to 5) was judged
  (c): one real extra read per render, intent intact. The groups test's headline assertion was
  updated to the tightest-across-groups wording: (b), with "not 'No reading yet'" kept.

- Rounds 6 to 8 (01:26 to 01:33), on the Self-Action Convergence registration: seven Antigravity
  controllers were registered in src/testing/selfActionRegistry.ts as models that call the real
  exported brakes. Modelling them showed that held-conversation replay had no per-conversation brake.
  It got a persisted 1 to 30 minute backoff, recorded before any spawn (Identity's objection).
  The reviewer then found that a lift inside the backoff could be dropped, and that a replay session
  that died unanswered was stranded. Both were fixed: lifts are remembered with a per-row sequence,
  and a dead replay session is pending again. The swap-screening model now calls the real
  agySwapSelectable. Final verdict: CONCUR (round 8).

Identity (echo-identity-and-security-levels) separately judged the tone-gate guard
changes. It objected to B1/B15 precedence on the degraded and provider paths; after the
fix it gave a final CONCUR (00:15), and it concurred on the framework-id ratchet
1120 -> 1109.

---

## Evidence pointers

- Live probes 2026-12-01 on the Mac Studio. The identity log line, the plan-mode
  `--json-schema` pass and its `structured_output`, and the `--disable-slash-commands` /
  plan-mode interaction are recorded in spec §0. TUI captures of the ready, busy and
  permission screens are in the session adapter's fixtures.
- Parser fixture: the owner's Models & Usage page text captured 2026-12-01, with the identity
  redacted.
- Slice 1: tsc clean and six test files green on 2026-12-01 20:46–20:47, under a Studio Turns
  booking.
- Integrated tree, 2026-12-02, on the Mac Studio under Studio Turns bookings (Node 22,
  2 workers):
  - Batch 7 (full set): tsc clean; unit 103/103 files, 1927 tests; integration 80/81; e2e
    8/8 files, 35 tests. The one failure was a fixture gap, fixed and judged by the
    reviewer.
  - Batch 8 (changed files, including every QuotaAwareScheduler test): tsc clean;
    unit 342/342 after one expectation update; integration 7/7 files, 52 tests; e2e 8/8
    files, 22 tests.

---

## Class-Closure Declaration (display-only mirror)

- **`defectClass`**: `unbounded-self-action`
- **`closure`**: `guard`
- **Citation**: `tests/unit/self-action-convergence.test.ts` (ratchet) over seven new registry entries in `src/testing/selfActionRegistry.ts`, each driving the real exported brake:
  - `agy-credit-verification-grant-run`: at most one verification run per (version, account, mode) per 7 days, with a per-UTC-day call id and the $50/day discretionary cap.
  - `agy-credit-verification-owner-ask`: one card per key per week while the owner keeps declining; the cool-off runs from the decline.
  - `agy-quota-reader-read`: a 10-minute floor per account.
  - `agy-sign-in-hand-off`: 1, 2, 4 hours, then every 24 hours; one helper per profile.
  - `agy-repair-event-reemit`: one event per (reason, home) per 30 minutes, single-flight.
  - `agy-held-conversation-replay`: a persisted 1 to 30 minute backoff, recorded before any spawn; at most one fresh-room skip per 10 minutes; bounded at 1011 over the 7-day held TTL.
  - `agy-swap-target-screening`: narrows swap targets through the real `agySwapSelectable` and adds no swaps of its own, so it settles at 0.
- **How caught**: the ratchet drives every model at N and 2N ticks under the pinned sustained-pressure fixture. A fresh reviewer and Identity both concurred on the seven models.
- **Other classes**: no agent-authored-artifact defect, so not applicable.
