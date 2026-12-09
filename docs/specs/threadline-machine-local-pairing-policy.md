---
title: "Threadline machine-local pairing policy"
slug: "threadline-machine-local-pairing-policy"
author: "echo (Gap Fixes Go Live session)"
parent-principle: "Trust Is Earned by Work and Granted Only by the Person"
change-class: "capability — ladder: not applicable: file-gated machine-local hard limit; absence on a never-enrolled host = today's behaviour"
reviewer: "echo-identity-and-security-levels (wrote the acceptance condition, none of the code)"
eli16-overview: "docs/specs/threadline-machine-local-pairing-policy.eli16.md"
approved: true
approved-by: "echo (Gap Fixes Go Live) on 2026-12-08 after reading the round-33 convergence report (rounds 26-33 reconciled design text with the build; codex round 33: none; later notes record the re-base onto CMT-3107 and three codex code findings); self-approval per spec-converge, because the change touches neither the constitution nor a CODEOWNERS path. Identity gave conditional security concurrence for implementation and contained validation (2f9b7d0f); enrollment waits on the downgrade path, rollback and upgrade probes and deployed readback."
review-convergence: "2026-12-08T16:00:52.016Z"
review-iterations: 33
review-completed-at: "2026-12-08T16:00:52.016Z"
review-report: "docs/specs/reports/threadline-machine-local-pairing-policy-convergence.md"
related-work-review-sha256: 3c29e053903d54dbf6dbf49b2cebae7bbcd8cc07855f4032455bd6d364f70397
cross-model-review: "codex-cli:direct (wrapper degraded: timeout, CMT-3104)"
single-run-completable: true
frontloaded-decisions: 16
cheap-to-change-tags: 0
contested-then-cleared: 1
---

# Threadline machine-local pairing policy

## Problem statement

On an agent that runs on several machines, `threadline.encryptToPinned` is enforced while pin
replication (`multiMachine.stateSync.threadlinePairing`) is off. A machine that never made a
pairing holds no pins. If it creates or accepts an invite, or opens the agent's relay socket,
invite peers get the older encryption rule there (the live `Threadline.encryptToPinned`
degradation says exactly this).

Today "pairing off" on such a machine is a preference, not a lock:

- **The pairing switch.** `verifiedPairingRouteEnabled()` (`src/server/routes.ts`) reads
  `threadline.verifiedPairing.enabled` through `resolveDevAgentGate`. On a development agent a
  MISSING key means on. Three bearer callers can change it:
  - `POST /threadline/pairing/enable`, which writes `threadline.verifiedPairing.enabled` and
    `threadline.relayEnabled`, then requests a supervised restart;
  - `PATCH /config`, because `threadline` is in `PATCHABLE_CONFIG_KEYS` and a one-level merge of
    `{threadline:{verifiedPairing:{}}}` deletes the key;
  - the MCP tool `threadline_relay action=enable`, which writes `threadline.relayEnabled` straight
    into `config.json`. The `THREADLINE_RELAY_ENABLED` environment variable also overrides it.
- **The relay.** Ownership follows the serving lease (`relayOwner = holdsLease`, ACT-1306 a).
  Five code paths open a socket:
  - the boot connect;
  - the owner timer on lease gain;
  - the displaced-reclaim rearm;
  - the identity-reload lever (`reloadIdentity`, on identity adoption, install and loss);
  - the relay client's own automatic reconnect.

  A sixth socket lives in a separate process, the standalone listener daemon
  (`src/threadline/listener-daemon.ts`). It is started by `instar listener start` or a
  launchd/systemd unit, and respawned by bearer `POST /listener/restart`.
- **Trust and pin writes.** These have more entry points than the invite routes:
  - `threadline_trust` grant (MCP);
  - a peer's pair-verify receipt (`InboundMessageGate` → `processPairVerifyReceipt` →
    `recordPeerAck`);
  - `recordInviteAccepted`;
  - the handshake control ops;
  - the verified-pairing start and verify routes.

Identity's acceptance condition (f5455677, 314dbccd, 3d61517b, 2f8efc2b):

- one machine-local decision, enforced on the enable route, every pairing-authority write and
  relay acquisition at startup and lease change, effective across restart, with replication off;
- read-only readback;
- kept outside bearer-only mutation;
- required mode, where marker loss stays refused across reads and restarts, and explicit
  unenrollment is distinct from deletion, with persist-before-relax;
- contained negative tests;
- no change to the frozen install console.

Scope: the Mini, the M5 and the Laptop. Identity's own message 2f8efc2b and e6c50dcc speak to all
three, and its 3d61517b says "Scope applies to Mini, M5 and Laptop as already sent to Chief". The Chief ruled one combined
install round on the candidate that carries this change (6c6f0593).

## Threat model (stated plainly)

- **Stopped:** any caller that holds only the agent's bearer token or a tool surface, including
  every HTTP route, every MCP tool, a session or helper using those, and a peer agent's
  messages. None of them can enable pairing, write pairing or trust authority, or open the
  relay on an enrolled host.
- **Made visible, not stopped:** an actor with a shell as the agent's own user. On this
  platform that includes sessions running Bash. Such an actor can also edit the installed code,
  so no file permission inside the agent's own home closes that path. Required-mode loss stays
  refused, every recorded transition is audited and raises a degradation, and the residual
  (deleting the observation, the marker AND the audit file with the server stopped) is
  stated in the reader section. Identity is asked to accept this residual explicitly before enrollment.
- **Out of scope:** root, and a machine whose disk is replaced.

## Proposed design

### Files

| File | Folder | Who writes it | Content |
|---|---|---|---|
| `threadline-pairing-policy.json` | `.instar/machine/` | host shell | `{schema:1, pairing:"refuse"\|"allow", relay:"never-acquire"\|"allow", reason, setAt}` |
| `threadline-pairing-policy.required` | `.instar/machine/` | host shell | `{schema:1, generation:<32 hex>, enrolledAt, by}`: enrollment in required mode |
| `threadline-pairing-policy.unenroll` | `.instar/machine/` | host shell | `{schema:1, generation:<32 hex>, at, by, goId}`: a request to leave exactly that enrollment |
| `threadline-pairing-observed.<seq>.json` | `.instar/state/machine-local/` | the server only | `{schema:1, mode:"required"\|"unenrolled", generation, since, markerByText}` |
| `threadline-pairing-audit.jsonl` | `.instar/state/machine-local/` | the server only | one line per recorded transition (deduplicated) |

- **Why the observation and audit live outside `.instar/machine/`.** Rebuilding the identity
  folder (`recoverLocalIdentity()`) or losing it must not erase the record that the host was
  enrolled. The observation is a series of numbered versions committed by a `link`
  compare-and-swap (see the reader section), so no pair of writes ever has to agree.
- **Fences:**
  - `.instar/machine/` is already in `IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS`. That list is spread
    into the files API's `NEVER_SERVED_PREFIXES` and into git-sync's secret patterns.
  - This change adds `.instar/state/machine-local/` to `IDENTITY_AUTO_ACCEPT_PROTECTED_PATHS`
    (`src/core/IdentityStore.ts`), so the files API (`NEVER_SERVED_PREFIXES`) and git-sync
    (`FileClassifier`) refuse it. It also adds the path to `GITIGNORE_ENTRIES`
    (`src/core/MachineIdentity.ts`).
  - It adds `machine/`, `.instar/machine/` and `state/machine-local/` to `BackupManager`'s
    `BLOCKED_PATH_PREFIXES`.
- **Tests on the fences:**
  - A runtime test covers both folders (`.instar/machine/` and `.instar/state/machine-local/`)
    through every bearer-reachable filesystem surface: the files API, backup restore and
    git-sync. It asserts that read, write, delete and rename are refused:
    - on each file;
    - on each ancestor (`.instar/state`, `.instar/state/machine-local`, `.instar/machine`),
      including a recursive delete, a directory replace and a restore whose tree contains
      the ancestor;
    - through alias paths (`./`, `..` segments, a trailing slash, a different case on
      case-insensitive volumes, a symlink created through the same API).
    The checks run on the resolved target, not the literal string.
  - A test asserts git-sync classifies them as never-synced.
  - A test asserts a backup snapshot with `includeFiles` naming them carries nothing, and a
    restore writes nothing.
  - A source scan, which also resolves the module's own path constants, asserts that only the
    policy module writes the two server files and that nothing writes the three host files.
- **Never-enrolled hosts get no new files.** The server writes the observation only when it
  first sees a valid marker. A host that is never enrolled, which is the whole fleet by default,
  has no new file, no write and no behaviour change.

### The reader

`src/threadline/MachineLocalPairingPolicy.ts` exports:

- `peekPairingPolicy(stateDir)`: pure, never writes. It is used by readback routes, the listener
  daemon and the CLI.
- `enforcePairingPolicy(stateDir)`: used only inside the server process at enforcement points. It
  is the only function that writes the observation or appends the audit line.

A source test asserts that `listener-daemon.ts` and the CLI never import `enforcePairingPolicy`.
Only the server process writes, and its file operations are synchronous, so writes cannot
interleave. Both functions re-read on every call, with no cache for enforcement.

**Path integrity, buildable in Node, which has no `openat`:**

1. `lstat` every component from the state directory to the file, recording device and inode.
   Every parent must be a real directory, and the target must be a regular file or absent.
2. `open` the file with `O_NOFOLLOW` and `fstat` it.
3. `lstat` every parent again.
4. Compare. Any symlink, any non-directory parent, any device or inode change between the walks,
   any mismatch between the opened file and its `lstat`, or a real path outside the expected
   folder makes the read `invalid`.
5. Close descriptors in `finally`. A test runs 1,000 failing reads and asserts the descriptor
   count does not grow.

**Fast path for never-enrolled hosts (no folder, no write).**
- The reader first `lstat`s `.instar/machine/`, `.instar/state/machine-local/` and every parent
  of each.
- It takes the fast path only when each folder is absent (`ENOENT`), or is a real directory
  holding none of the five files, AND `requiredSinceBoot` is unset. The result is then allow
  plus allow, today's behaviour, with no folder created and nothing written.
- Any symlink, non-directory, `EACCES`, `ELOOP` or other error goes to the full evaluation,
  where step 1 refuses. So hiding the files behind a symlink or a `chmod` does not make a host
  look never-enrolled.
- The Studio and the whole default fleet always take this path.

**Commits without a lock: numbered versions.**
- The observation is a series of numbered files, `threadline-pairing-observed.<seq>.json`. The
  current observation is the file with the highest `seq` PRESENT. If that file is invalid,
  step 1 refuses and keeps it. There is never a fall-back to a lower version.
- A commit takes N as the highest `seq` present, which must be valid. It writes and fsyncs a
  temp file with a per-process name (PID plus random), then calls
  `fs.linkSync(temp, ...observed.<N+1>.json)`. `link` fails with `EEXIST` if any process has
  already created N+1. That makes it an atomic compare-and-swap.
  - It is synchronous. It takes no lock, opens no socket, waits for nothing, and does not
    depend on which address the HTTP server binds.
  - A commit that loses the race re-reads and re-evaluates on its next read. Two overlapping
    server processes can never both commit the same step.
- **A linked version is final: it is never rewritten, and is unlinked only by pruning once it is
  more than eight versions behind the head.** After the `link`, the committer fsyncs
  the folder and appends its `committed` line.
- **A commit builds only on a finalized head, and only a legal head is finalized.** If the
  head N has no `committed` line yet (its writer crashed, or is mid-way), the next committer
  first checks that N is a legal transition from N−1: an `intent` line with the same
  `transitionId` exists, and the transition's precondition holds (a latch needs a valid marker
  of that generation; an unenrollment needs a matching unenroll file). Anything else gets
  `source: observation-forged`: refuse, raise a security-class degradation, and leave the
  file in place as evidence. A legal head is finalized: it fsyncs the folder
  and appends `committed(N, transitionId)`. That append is idempotent and keyed, so it is safe
  for any process to do. Only then does it attempt N+1. The head can therefore only grow, and
  every committed line within the kept range (the newest nine versions) names a version that
  exists; older committed lines stay in the audit as history after their versions are pruned.
- The winner unlinks its own temp file, prunes only finalized versions with `seq` below (current − 8), keeping nine, and
  removes temp files older than one minute. Readers always take the highest `seq` present, so pruning never
  changes what they see.
- **A deleted newer version cannot roll the state back.** Each version carries its `seq` and
  the `transitionId` of its transition. Committed audit lines are keyed by (`seq`,
  `transitionId`), and their order is resolved by `seq`, not by line position. A duplicate
  committed line (a reconciler and the original writer both appending) is harmless. If the
  highest committed `seq` in the audit is above the current version's `seq`, or names a
  different `transitionId` for that `seq`, the read refuses with `source: observation-stale`
  and raises a degradation. So deleting the newest version, for example to return to an older
  `unenrolled` version, is caught.
- **Bootstrapping the folder.** Before the first observation write of any kind (a latch on
  first sighting of a valid marker, or a catch-up flag on a policy-only host), the server creates
  `.instar/state/machine-local/` itself, fsyncing its parent.
- Only the server process commits. The daemon and the CLI never call `enforcePairingPolicy`
  (source test).
- **On shutdown,** the server stops its policy tick synchronously before `server.close()`.
- **Tests:**
  - two evaluators committing N+1 at once: exactly one `link` succeeds, and the other re-reads
    and does not commit;
  - interleavings at every step (link, finalize by another process, next commit): the head and
    every unfinalized version stay present, only finalized versions below (current − 8) are
    pruned, and every committed line within the kept range names an existing version;
  - two processes with different HTTP bind addresses on one state directory never both
    commit;
  - deleting the newest version gives `observation-stale` and refuses;
  - first enrollment on a host with no folder: the folder is created and the latch commits;
  - pruning keeps the newest nine versions (`seq` ≥ current − 8) and never changes the result.

**Durability.** Every commit fsyncs its temp file, links it, then fsyncs the folder, then
appends and fsyncs the `committed` line. A reconciler fsyncs the folder before appending a
missing `committed` line. On first
creation it also fsyncs each newly created folder's parent. Every audit append fsyncs the
audit file. A power loss can lose only a write that never returned, and every such case leaves
the host refused (see each step).

**Each transition has an ID, and the audit has two kinds of line.** One sequence applies to
every transition and every reader: append and fsync the `intent` line, commit the observation
version, append and fsync the `committed` line, then clear or set the in-memory witness and
let evaluation follow. If the `committed` append fails, the transition is pending: both readers
keep refusing, and the next tick (or boot reconciliation) appends it.
- Every transition carries a random `transitionId`. It is written into the `intent` audit line,
  into the observation, and into the `committed` audit line.
- The `intent` line comes before the observation write. The `committed` line comes after the
  `link` and the folder fsync.
- Only `committed` lines count as history. The witness and replay checks below read only
  those, so an intent with no matching commit changes nothing.
- **Reconciling after a crash.** At boot, and before any commit, the server compares the
  observation's `transitionId` with the audit.
  - If the observation is durable but has no matching `committed` line, the transition did
    happen, so the server appends the `committed` line.
  - If an `intent` line has no matching observation, nothing happened.
- A relaxation (an unenrollment taking effect) and an enrollment's completion both require
  the matching `committed` line. `peek` treats a relaxation without one as pending.

**The latch, recorded first.** On every enforcement read, before the evaluation below, the
server checks the marker. The latch applies when all of these hold:
- the marker is present and valid (path integrity and schema);
- the observation is absent or valid;
- the marker's generation is neither the current generation nor a retired one. Retired means
  listed in the observation's `retiredGenerations` OR named by any `committed` line in the
  audit that retired it (an unenrollment, or a latch that replaced the marker). So deleting the observation does not erase the history.
  - **Bounded read.** The audit is not scanned on every read. The server keeps an in-memory
    set of retired generations, built once at boot by one streaming pass over the audit and
    then updated by its own commits. Retire transitions are operator-driven (an enrollment or
    unenrollment under a GO), so the set holds a handful of 16-byte entries. Audit growth is
    one line per transition, and transitions happen at operator pace, not traffic pace.

The server then writes an intent line, the observation `required` with that generation, and a
committed line. If the observation was `required` with a DIFFERENT generation (the marker was
replaced without an unenrollment), the same write retires the old generation.
- `retiredGenerations` in the observation keeps the 256 most recent retired generations.
  Enrollments happen at install rounds, so in practice it holds every one. Older generations
  are still checked against the committed audit lines, which are the full history. So the
  observation's list has a ceiling, and nothing is ever refused for reaching it.
- An invalid or unreadable observation is never overwritten: step 1 refuses and keeps the file
  as evidence.

The enrollment operation is complete only when the finish read-back shows
`observation.mode: required` with the marker's generation. That makes the durable latch part
of enrollment.

**What the server also remembers.**
- **In memory:** the server keeps `requiredSinceBoot`, the last `required` generation it read or
  wrote in this process.
- **The audit file as a second witness:** at boot the server reads the PARSEABLE `committed`
  transition with the highest `seq` (order by `seq`, never by file position, so a delayed
  duplicate append of an older transition changes nothing). A torn last line is reported once
  and skipped.

If either says `required` with generation G and neither the observation nor the marker supports
it, the read refuses with `source: observation-missing` and raises a degradation at once. This
covers deletion while the server runs, and the observation alone being deleted while it is
stopped.

There is a deliberate way out: step 3 accepts an `unenroll` file naming G in this state.

**Bounded writes.**
- **Audit appends are deduplicated.** An append is skipped when the last line already records
  the same transition and generation and the observation has not caught up.
- **Failed commits back off:** 5 s, then 30 s, 2 min and 10 min, capped at 10 min, and reset on
  success. Reads in between return refuse without writing.
- **Breaker.** After one hour of failures at the cap, the server stops retrying. The host stays
  refused, and one degradation names the folder and the error for Stewardship. The commit
  logic probes once every 6 hours, and retries at once on a server restart or when any host
  file's modification time changes.
- **Repeated reads.** They are the tick itself, a fixed 5 s of a few `lstat`s and small reads,
  with no retries. A persistent read error refuses each time and is reported once (deduped).

**Evaluation.** It runs top to bottom after the latch, and the first match wins. "Observation"
means the single server file.

1. **Invalid or unreadable.** Any present file is invalid or unreadable (not JSON, unknown
   schema or value, extra keys, path-integrity failure, I/O error). Result:
   refuse plus never-acquire, with `source: invalid|unreadable` and a `problem` string
   naming the file and the cause.
2. **Unenroll request for the live marker.** The `unenroll` file is valid and names the same
   generation as a marker that is still present. Result: refuse plus never-acquire, `source:
   unenroll-with-marker`, one degradation. Unenrollment requires the marker to be removed first,
   so a committed unenrollment can never be followed at once by re-enrollment from the same
   marker.
3. **Explicit unenrollment.** The `unenroll` file is valid, the marker is absent, and
   `unenroll.generation` equals the required generation G. G comes from the observation if it
   is `required`; if the observation is missing, G comes from the memory or audit witness (the
   `observation-missing` way out). Result: the explicit unenrollment below.
   - An `unenroll` file naming any other generation (an old file left behind, a replay or a
     duplicate) is ignored for evaluation, with one degradation `machinePolicy:stale-unenroll`.
     Evaluation then continues.
   - So a leftover `unenroll` file never blocks a later enrollment with a new generation.
4. **Marker present and valid.**
   - If its generation is retired (in `retiredGenerations`, or named by a committed retiring
     audit line, the same check as the latch), the result is refuse plus never-acquire,
     `source: replayed-marker`, with one degradation. Re-enrolling needs a new generation.
     `retiredGenerations` keeps every unenrolled generation: enrollments are a handful over a
     host's life, so the list stays small.
   - Otherwise the latch has already recorded `required`, and the policy file decides. If it is
     missing, the result is refuse plus never-acquire, `source: required-missing`.
   - If the latch write failed, the result is still refuse plus never-acquire, under the
     backoff above.
5. **Marker removed.** The marker is absent and the observation is `required`. Result: refuse
   plus never-acquire, `source: marker-removed`. **The observation is never changed here.** This
   holds across every read and every restart, whether or not the audit append succeeds. Only
   step 3 leaves required mode.
6. **Unenrolled, policy-only or never enrolled.** The marker is absent, the observation is
   absent, `unenrolled` or `policy-only`, and neither memory nor the audit witness says `required`. A valid policy file
   decides. If it is absent, the result is allow plus allow, today's behaviour.

**`peekPairingPolicy` never writes.**
- It runs the same evaluation without the latch and without step 3's commit.
- A marker that is not yet latched reads as refuse with `pendingTransition: "latch"`.
- A valid matching unenroll that is not yet committed reads as refuse with
  `pendingTransition: "unenroll"`.
- So the daemon and the readback relax only after the server has committed.
- The server runs its enforcement tick whenever it runs, including when the relay is configured
  off. A pending transition is therefore committed within one tick.

**Explicit unenrollment** (persist-before-relax, crash-safe):

1. Append the audit line: generation, previous and new mode, the marker's `by` text, the
   unenroll file's `by` text and `goId`. If the append fails, stay refused, under the backoff
   above.
2. Write the observation `{mode:"unenrolled", generation, retiredGenerations: [...previous,
   generation], since: now}` as the next numbered version, through the `link`
   compare-and-swap. Then append and fsync the `committed` line.
3. Clear `requiredSinceBoot`.
4. The catch-up flag, if set, is kept (see Replication). The same write keeps it.
5. Only after the `committed` line is durable does evaluation follow the files.

A crash after step 1 and before step 2 leaves the observation `required`, so the host stays
refused. The next enforcement read finds the same `unenroll` file and repeats the
unenrollment. That is idempotent: the audit dedupe sees the same transition and generation.
There is no window in which the host is relaxed but the record says otherwise.

The server never deletes any host file. A leftover `unenroll` file is inert, by step 3.

**Unenrollment is a widening, and its authority is stated.**
- The server cannot verify a human or an agent from a host-shell file. The `by` and `goId`
  fields are free text, shown as text.
- The authority is procedural: Stewardship writes the `unenroll` file only under an install or
  repair GO that cites Identity's acceptance, plus the Chief's where the availability decision
  changes.
- The readback and the audit line show what happened, and Identity's periodic host checks
  compare them with the GO record.

**The residual, stated.** With the server stopped, a same-user shell can delete the
observation, the marker AND the audit file, then restart. The host then reads as never enrolled.
- While the server runs, deleting any of them is caught (`observation-missing` or
  `marker-removed`).
- Deleting only some of them while it is stopped is caught by whichever survives.
- This is the same class of actor as editing the installed code (see Threat model).
- The deployment readback at each install round, and Identity's periodic host checks, read
  `requiredMode` and would show the change.
- This spec does not claim to stop it.

### One decision, enforced where the effect happens

The policy is NOT folded into boot construction. `relayWanted`, `AgentTrustManager`,
`pairingInvites`, the inbound gate and the relay client are built exactly as today, so the tick,
revoke, downgrade and an unenrollment without restart all keep working. The policy acts only
at the effect points below.

1. **The enable route and config writers.**
   - `POST /threadline/pairing/enable` returns `403 {error: "machine-pairing-policy-refuses"}`
     before the controller runs. No config write, no restart flag.
   - The MCP `threadline_relay enable` action is refused with the same code before it writes.
   - The existing `OPERATOR_ONLY_CONFIG_PATHS` fence (`bearerConfigWrite.ts`) gains a
     policy-conditional rule for `threadline.verifiedPairing` and `threadline.relayEnabled`.
     Under a refusing policy, a patch whose MERGED result would turn either ON (including
     deleting `verifiedPairing.enabled` on a development agent) is refused. A patch that turns
     either OFF is allowed, because narrowing is always safe.
   - Config and the env var therefore cannot drift on. And even if a hand edit did, nothing
     follows from it, because every effect point below refuses.
2. **Pairing and trust authority, direction-aware.** Only writes that GRANT or RAISE authority
   are refused. Revoke, downgrade, decline, not-them, deny, list and inspect stay allowed.
   **Unpin on its own is refused**, because a missing pin lets the older encryption rule apply,
   which weakens transport protection. A revoke that removes the peer entirely, pin included,
   is allowed, because after it nothing is sent to or accepted from that peer.
   Guards sit at the boundary every caller passes through:
   - **A guard proxy.** The `PairingInviteStore` and `InviteTrust` objects that
     `ThreadlineBootstrap` hands to the threadline-core flow and handshake are wrapped. The
     package is external, so the wrapper is where Instar owns the boundary. The proxy covers
     create-invite, approve, finish, own-agent, accepted-invite trust and pin writes.
   - **Raising methods on `AgentTrustManager`** call `assertPairingAllowed` as the first line of
     the same synchronous block as the persisted write. These are `setTrustLevel*` when raising,
     `recordInviteAccepted`, `recordPeerAck`, the pin and pending-pairing writes, and
     `markEncryptedSeen` when it raises. `noteEncryptedChat` catches the refusal, so message
     delivery is never blocked.
   - **Start and verify.** The verified-pairing start and verify routes refuse.
   - **Replication.** Pin replication (`multiMachine.stateSync.threadlinePairing`) is off on this
     agent today. Its design, including how a host catches up after a refused period, belongs
     to the chat-pin-only replication review (Thursday 10 December, CMT-3098). This spec
     therefore keeps the rule minimal:
     - On a refusing host, the apply path for a replicated pairing record is an authority
       write. It is refused and logged with the source machine, and the record is skipped.
       Revocations inside a record are still applied, because tightening is always allowed.
     - **Catching up is not this spec's job, and is gated.** A host that refused any
       replicated grant records `replicationCatchUpRequired: true` in its observation (one
       committed transition per episode). The flag commits BEFORE the skip is acknowledged or
       the cursor advances. If the commit fails, the record is not acknowledged and is retried
       under the commit backoff. Revocations in it may still apply, because they are
       idempotent.
       - **Today, the flag cannot be set.** Pin replication is off on every host of this agent,
         so no replicated grant arrives to refuse and no gap occurs. The flag exists so that
         switching replication on later cannot quietly import trust; it starts to matter only
         when CMT-3098 ships, together with the resync that clears it.
       - Both cursors are saved in the observation (re-applying revocations after a restart
         is safe, but repeated work is avoided). Missing ranges are stored as ONE merged range
         (lowest to highest missing record), so the observation stays a fixed size.
       - **A retention gap sets the flag too** (target behaviour; today's code has no per-kind
         cursor, see Implementation notes). On a restricted host, before any truncation
         skip-ahead on the main cursor, the host checks for a gap. A gap commits the flag and
         the missing range together, then continues on the revocation-only cursor from the
         oldest retained record. On a never-enrolled host, today's skip-ahead behaviour is
         unchanged; that gap belongs to the replication design (CMT-3098, gap d).
       - Every later observation transition (latch, re-enrollment, unenrollment,
         `policy-only` to `required`) carries the flag forward. Only a successful full resync
         clears it, by its own committed transition.
       - **The flag is enforced at runtime, not only when switching replication on.** While it
         is set, even after the policy relaxes and even if pin replication is already on or
         the server restarts:
         - incremental pairing replication pauses: the main cursor does not move and no
           grant is applied (today: grants are skipped and revocations applied on every pass;
           the cursor split below arrives with the per-kind cursor). To avoid re-processing the same batch every sync, the host stops
           fetching on the main cursor and instead fetches revocations only, past a separate
           revocation cursor, logging once per episode. The pause blocks the truncation
           skip-ahead on the main cursor. If retention overtakes the revocation cursor, the
           host durably records the missing range in the observation, moves the revocation
           cursor to the oldest retained record, and keeps applying retained revocations.
           Grants stay refused and the relay stays withheld until the full resync, which
           rebuilds the whole pin state and so covers the missing range;
         - the relay result is an effective `never-acquire`, for both readers (server and
           listener daemon), exactly as if the relay policy said so: an established socket
           is torn down, sends are refused, and dial epochs are invalidated. The
           `relayWithheld` degradation names the catch-up as the reason.
         - **Requirements this places on the full resync** (designed in CMT-3098, not here):
           it serializes with revocation apply; a revocation newer than its snapshot cursor,
           or made locally, survives the install; and the flag clears only after the merged
           pin state and its matching cursor are both durable, in that order. Until that
           design ships, nothing clears the flag, so an affected host stays relay-withheld
           and needs the resync before its relay returns. While that is set, the readback says so, and pin
       replication cannot be switched on for that host until a full pairing resync from the
       source has run. The API also refuses switching pin replication on while the host
       refuses pairing, so a bearer call can never set the flag. The chat-pin-only design specifies that resync. Nothing in this spec
       replays or folds skipped records.
   - **Refusal shape.** The refusal is a typed `MachinePairingPolicyRefusal`. Routes map it to
     403 `machine-pairing-policy-refuses` (a frozen wire value). On the control channel a
     refused inbound op is dropped and logged, with no handshake state; no reply is sent,
     because today's peers do not know a `pair-refused` op and would read it as ordinary chat.
     The op name `pair-refused` is reserved for when peers understand it.
3. **Relay acquisition: one REQUIRED guard inside the socket owner.**
   - `RelayClient`'s constructor takes a required `acquireAllowed: () => boolean`. It is
     checked at the top of `connect()` and before every automatic reconnect attempt.
     `ThreadlineClient`, which builds its own `RelayClient`, passes it through. For toolkit
     users the option is optional on `ThreadlineClient`: when omitted, the client uses the
     same policy read from its `stateDir` (the pure peek), so a machine with no policy files
     behaves as before and an enrolled machine is refused. There is no always-allow default.
   - The one other authenticated relay opener, `RegistryRestClient.authenticate()` (the stdio
     MCP helper), takes the same predicate through the pure peek; the source test names it as
     the single allowed second opener.
   - **In-flight dials.** Each dial carries an epoch number. A policy or lease change bumps the
     epoch. When a socket opens, the client checks the predicate again and checks that its epoch
     is still current. If either fails, it closes the socket before marking it connected or
     sending anything.
   - **Traffic on an established socket.**
     - Outbound sends check the tick's last result, a cheap in-memory read. Up to 5 s of
       staleness is accepted for a socket that is about to close.
     - `connect()` and the epoch check re-read the files on every call.
     - Inbound messages are NOT gated. The relay counts a frame as delivered once written to
       the socket (`RelayServer.handleAck` is informational and nothing is redelivered), so a
       gate would lose messages. Accepting a message grants no authority: pairing, trust and
       pin writes are refused at the trust-manager boundary (item 2).
     - On a change to never-acquire, the socket closes at once, so no further frames arrive.
     - **What happens to messages during the outage.** While no host holds the relay, a
       message sent to the agent follows the relay's existing handling for an offline
       recipient. The sender's own delivery-failure surfaces report it. The `relayWithheld`
       degradation says that inbound agent messages are not arriving during the outage.
   - A client built without the predicate fails to compile, and a runtime test asserts that a
     client given `() => false` opens nothing.
   - A source test asserts nothing in `src/threadline` opens a relay WebSocket except through
     `RelayClient`, with one named exception: `RegistryRestClient.authenticate()`, which takes
     the same predicate.
4. **The listener daemon: wait while refused, re-run its own start-up when allowed.** The daemon
   builds its `RelayClient` with a predicate over `peekPairingPolicy`, and re-peeks every 5 s,
   the cadence of the server's owner tick.
   - **On a never-enrolled host,** each peek takes the fast path: a few `lstat`s, with no
     network call, no lease check and no writes. The daemon otherwise behaves as today. The peek
     is still needed so that a host enrolled later closes an already-connected daemon's socket
     within one peek.
   - **While the result is never-acquire,** the daemon stays running with no socket.
     - An already-connected daemon closes its socket on the first peek that refuses.
     - The existing `listener-health.json` heartbeat is unchanged. The policy state goes in a
       new `policy` field of that file.
   - **When the result turns allow,** the daemon re-runs its normal start-up routine in
     process, the same function a fresh process runs.
     - It never exits for a policy change, so it works the same under launchd, systemd,
       `instar listener start` or `POST /listener/restart`, and no supervisor is needed.
     - This adds no new connect behaviour beyond today's start-up.
   - **Today's limit, stated, not changed.** Today's start-up has no lease awareness. A daemon
     on a standby displaces the lead machine's relay (instar#2122). This spec does not change
     that. So the unenrollment procedure (below) requires either that a host with an installed
     daemon is unenrolled while it holds the lease, or that its daemon is stopped first.
   - **The server's decision about the daemon is unchanged.** `decideDaemonHandlingRelay()`
     still runs at boot and at the reload lever. In addition, on a policy change from refuse to
     allow, the tick re-runs it once, the same as the reload lever does, so the server never
     keeps leaving the relay to a daemon that is no longer there.
   - **The daemon's state is reported, not verified.** The readback's `daemonReported` field
     comes from the health file, which is not fenced. The daemon's own predicate is the
     authority.
5. **Pre-existing state.** On the first enforcement read that refuses:
   - in-memory handshake sessions are cancelled, including resend and finish-grace timers;
   - stored open invites stay in place, but finishing one is refused by enforcement item 2
     (frozen, with the audit trail kept);
   - an open socket is closed (below).

6. **No downgrade below this change while enrolled.** A build without this code ignores the
   host files, so any downgrade would release Identity's hold. On any host whose current result
   is required mode or a refusing policy, or whose observation holds
   `replicationCatchUpRequired` (not a never-enrolled or unenrolled host with only historical
   records and no flag):
   - `UpdateChecker` holds one `downgradeGuard`, and `setBeforeDowngrade` replaces every hook.
     The antigravity wiring already uses both. So this change turns the guard slot into a
     chain: `addDowngradeGuard`, refusing if any guard refuses. `setDowngradeGuard` and
     `setBeforeDowngrade` are kept for compatibility, and each now manages one compatibility
     slot of its own inside the chain, never touching the other entries. The antigravity wiring
     is moved to the `add*` calls in the same change, and
     `tests/unit/antigravity-peer-readings-and-signin.test.ts` (which matches
     `setBeforeDowngrade`) is updated to match `addBeforeDowngrade` and `addDowngradeGuard`. The policy registers only through `addDowngradeGuard` and
     `addBeforeDowngrade`, never through a `set*` call, and the hooks are consulted before
     every downgrade. They refuse any target version older
     than `POLICY_MIN_VERSION`, the first release carrying this code (a constant in the policy
     module). A version number alone is not proof: a development artifact built from a branch
     without this code can carry a higher number. So the target must also declare the
     capability `machine-local-pairing-policy` in its `package.json` `instar.capabilities`,
     which this change adds.
   - **The capability check runs on every path that installs, restores or spawns a build**, not
     only in the downgrade hooks (a lifeline adopting a server that is already running spawns
     nothing and is a stated limit; see Implementation notes):
     in `applySelectedUpdate` (which `applyUpdate` and `applyDevelopmentArtifact` pass
     through), in `rollback()` through the guard chain, and in the supervisor's restore. A
     target without the marker is refused whatever its version. For the supervisor restore,
     it gets the named recovery below rather than a refusal.
   - **The check every install passes through.** `applyUpdate()` (`/updates/apply`) and
     `applyDevelopmentArtifact` (the local-tarball path that puts candidate builds on test
     machines) both skip `prepareDowngrade`. So the policy minimum-version check also sits
     inside `applySelectedUpdate`, beside the existing `belowFence` minimum-build check.
     Every install path goes through it. Together these cover:
     - `POST /updates/rollback`, which then returns 403 `machine-pairing-policy-refuses`;
     - `POST /updates/apply` and a development artifact to an older version;
     - `POST /release-readiness/rollback`;
     - the Line Steward's `recoverAtBoot` rollback and its `applyExactVersion`.
   - **The supervisor's restore** (`ServerSupervisor.spawnServer`, which moves
     `shadow-install.previous` back into place when the active install is missing) reads the
     previous build's `package.json` first. If it lacks the `machine-local-pairing-policy`
     capability (whatever its version) and the host is restricted, by the same fail-closed
     reading described below:
     - **it holds the server rather than starting the older build** (Identity 2f9b7d0f: a
       config-only fallback does not preserve the invariant, because an admitted bearer on
       the older build can switch authority back on, and alerting does not undo that). It
       does not promote `shadow-install.previous`, does not spawn the server, and raises a
       security-class incident to Identity through the lifeline, which keeps running and
       keeps its cold-start Telegram fallback, so the operator channel stays up. The boot
       script's own restore, which runs before any lifeline exists, also holds, but with a
       stricter check (any policy, observation or audit file counts as restricted, so it holds
       even after a committed unenrollment) and can only log the incident (see Implementation
       notes: the boot script has its own restore);
     - on a restricted host it restores a predecessor only when that build carries the
       capability marker. On a host that is not restricted, restore behaves exactly as today,
       whatever the predecessor;
     - the same check runs before EVERY spawn, not only the restoring one: if the build in the
       active slot lacks the capability and the host is restricted, the supervisor holds and
       raises the incident. **"Restricted" is defined once** and used for the supervisor's
       restore and spawn, the downgrade guards and rollback (the boot script alone uses the
       stricter check above, never a looser one): the policy evaluation's current result is not a plain
       allow (required mode, a refusing policy file on any host including a policy-only one,
       an audit witness, unreadable or inconsistent state), or the catch-up flag is set. A host
       is unrestricted only when it has no host files and no flag (never enrolled), or is
       unenrolled with no refusing policy and no flag. A crash after an earlier promotion therefore cannot
       let a later respawn start an older build;
     - recovery is a capability-carrying install from the host shell (Rollback section). An
       unenrollment cannot be the first step, because the server that commits it is the one
       being held; it is done after a capable build is running, if a downgrade is still wanted.
       The other route is a separate outer containment that makes pairing writes and
       relay acquisition impossible on the older process; that containment would be its own
       spec, reviewed separately.
     Losing the server on an enrolled host while its install is missing is the accepted cost:
     Telegram and jobs stop on that host until a capable build is installed, and the incident
     says so in plain words.
   - **The config fence** also refuses, under a refusing policy, any patch whose merged result
     turns `threadline.listener.enabled` back on. Forward updates and `updates.autoApply`
     are not fenced: the target-version guard is the protection, and forward security
     updates must keep flowing.
   - **Activating a build without the capability on a host is allowed only when the host is no
     longer restricted**: a committed unenrollment, no catch-up flag, and nothing unreadable.
     Identity's GO authorizes the steps; it does not itself lift the guard. The order is in
     the Rollback section.

### The policy tick and the open socket

`ThreadlineBootstrap` creates a 5 s policy tick whenever the server runs, including when the
relay is configured off, and whether or not `relayOwner` is configured. With the relay off, it
only commits pending transitions and keeps the readback current. It reads `enforcePairingPolicy` BEFORE the owner logic's early
returns, and keeps its own `withheldByPolicy` state, separate from `relayReleasedForStandby`.

- On a change to `never-acquire`, it bumps the dial epoch and closes the socket at once. It skips the 3-check
  `releaseAfter` damping, which exists for lease flapping and is not needed for an operator
  decision. It also cancels any rearm timer.
- On a change back to `allow`, it hands control to the owner logic, so the relay returns without
  a restart.
- `relayHeld` in the readback reads the live socket. If the policy says never-acquire but
  `relayHeld` is true, the tick raises `machinePolicy:socket-mismatch` and closes the socket.

### What the agent loses, and how it is shown

Relay ownership follows the lease. So while an ENROLLED machine holds the serving lease, the
whole agent has no Threadline relay. This is a consequence of Identity's condition. Identity
ruled to keep it and not to add relay relocation (e6c50dcc). The Studio is the configured
preferred lease holder and the only host not being enrolled.

- **Status (new work, not an existing path).** `resolveAgentRelayStatus`
  (`src/threadline/agentRelayStatus.ts`) probes each peer's `/threadline/health?scope=local`
  without a token and picks the one whose `relay.state` is `connected`. Its state set is
  `reachable | unreachable | unknown`. This change:
  - adds `withheld-by-policy` to the local health `relay.state` values. It is a single
    non-secret enum value on the public route; no policy details are exposed;
  - adds `withheld-by-policy` to the agent state union, chosen when the lease holder (named
    from the local lease coordinator) reports it;
  - updates every caller that branches on the state (`mcp-http-client.ts`, `instarChannels.ts`,
    and the relay-discover and relay-send fallbacks in `routes.ts`), so a withheld agent is
    never treated as reachable or as an unknown outage;
  - shows the state on `/threadline/status` (`agent.state`, `throughMachine` naming the
    holder) and on bearer `/threadline/health` (`agentRelay.state`) from the first tick.
- **Loud, on the first tick (the Chief's condition 1, 55e50c3b).** The
  `Threadline.machinePolicy.relayWithheld` degradation is raised on the first tick on which an
  enrolled host both holds the lease and withholds the relay. Its plain words, with the agent's
  name and the preferred machine's name taken from config, never hard-coded: "Other agents
  cannot reach <agent> right now. The machine currently in charge does not hold the pairing
  keys, so it is keeping the agent-to-agent relay closed on purpose. It reopens by itself when
  <preferred machine> is back in charge."
  - It is raised once per episode (dedupe key `machinePolicy:relayWithheld:<machineId>`).
  - Its lifecycle follows effective withholding, not the lease alone. It clears when this host
    no longer both holds the lease and withholds the relay: the lease moved, or the policy
    relaxed and this host reconnected.
  - The self-restore depends on `multiMachine.leaseSelfHeal.preferredAwakeMachineId` naming
    the Studio, and on `multiMachine.leaseSelfHeal.preferredCaptainHandback` being
    `{enabled: true, dryRun: false}`. The finish read-back checks both.
  - **Worst case, stated.** The handback waits `healthWindowMs` (10 minutes) of Studio health,
    allows `maxPerWindow` 2 handbacks per 6 hours, and stops for `operatorLatchMs` (24 hours)
    after an operator's manual move. Under lease churn or an operator latch, the outage can
    therefore last hours. The degradation and the readback show why the reconciler is currently
    waiting, so the length is never a mystery.
  - Self-heal is the existing lease handback to the preferred holder, and it runs concurrently.
    The Chief chose notify-and-heal over a grace period: silence during the outage is the thing
    to avoid.
  - The audit location is the server's degradation log, metadata only.
- **Severity class.** Availability, recoverable. It is not a security or data-loss class: no
  authority is widened, and the refusal is the security-preserving outcome.
- **Abnormal file states.** `invalid`, `unreadable`, `marker-removed`, `required-missing`,
  `unenroll-with-marker`, `stale-unenroll`, `replayed-marker`, write failure and socket mismatch
  are security-class. So are `observation-missing` and the write breaker.
  - Each raises one degradation per state change, immediately, because each can mean
    tampering.
  - Each clears on the first enforcement read on which its condition no longer holds, and its
    dedupe resets on clear, so a recurrence raises again.
- **Standby.** A standby that withholds the relay is the intended state. The readback shows it,
  with no degradation.
- **Encryption gap.** The existing `Threadline.encryptToPinned` degradation stays. It describes
  the replication gap, which this change contains but does not close (see Foundation gaps).
- **Lease returning.** When the lease returns to the Studio, the Studio's relay comes back
  through the existing owner logic. No enrolled host opens a socket during the transition,
  because every connect checks the predicate. This is tested (Identity e6c50dcc).

### Readback (pure, no writes)

`GET /threadline/pairing/policy` is bearer-only, read-only and machine-scope, and it names the
machine:

```json
{ "machineId": "m_…", "requiredMode": true, "generation": "…", "enrolledAt": "…",
  "enrolledByText": "…", "pairing": "refuse", "relay": "never-acquire", "source": "file",
  "problem": null, "observation": { "mode": "required", "generation": "…", "since": "…" },
  "pendingTransition": null, "relayHeld": false, "holdsLease": false,
  "daemonReported": "absent" | "idle-withheld" | "connected",
  "lastUnenrollment": null | { "at": "…", "byText": "…", "goId": "…", "generation": "…" },
  "readAt": "…" }
```

- `…Text` fields are free text from host-shell files, not verified identities (Know Your
  Principal).
- For `invalid` or `unreadable`, the schema fields are null and `source` plus `problem` name the
  file and the cause, for example `extra-key: note`.
- `/threadline/health` is on the PUBLIC route list.
  - Without a token it gains only the single `relay.state` value `withheld-by-policy`. That
    tells an unauthenticated caller the host is enrolled and holds the lease. This disclosure
    is accepted on purpose: it is non-secret, and the agent-state computation needs it.
  - With a bearer token it gains the same object as `machinePolicy`.
- No secret material appears.

### Enrollment at the combined install round

The Chief ruled one combined round (6c6f0593): the Mini re-staged as MN04, plus the M5 and the
Laptop, on the candidate that carries this change.

1. **Prerequisite (Identity e6c50dcc), met.** The Chief recorded operational acceptance of the
   agent-wide Threadline availability impact (55e50c3b), with three conditions carried in this
   spec: loud, self-restoring, interim. That acceptance is not enrollment authorization
   (Identity 779dd83b). Each host is enrolled only under its install GO, after Identity accepts
   the built change and the same-user-shell residual.
2. **At each host's install GO**, Stewardship writes, as the agent user:
   - the policy (`refuse` / `never-acquire`);
   - then the marker, with a fresh random generation and `by` naming Stewardship and the GO id;
   - and `threadline.listener.enabled: false`, and stops and uninstalls any listener daemon
     (`instar listener stop` and `uninstall`). An older-build daemon reads none of the policy,
     so it must be gone before any rollback could start one.
   - `threadline.relayEnabled` and `threadline.verifiedPairing` are left as they are. The trust
     manager, the invite store and the tightening routes (revoke, decline, list, inspect) need
     them, and so does an unenrollment that brings the relay back without a restart. While
     enrolled, nothing follows from them, because every effect point refuses.
3. **The finish read-back must show:**
   - `requiredMode: true`, `source: file`, `pairing: refuse`, `relay: never-acquire`;
   - `observation.mode: required` with the same generation;
   - `relayHeld: false`, and `daemonReported` `absent`;
   - `threadline.listener.enabled` is off, and no listener plist or unit is installed;
   - independently, no process of the agent user holds a TCP connection to the relay host
     (Stewardship checks with `lsof` at the finish);
   - `/threadline/status` reachable through the Studio;
   - `multiMachine.leaseSelfHeal.preferredAwakeMachineId` names the Studio, and
     `preferredCaptainHandback` is enabled with `dryRun: false`.

The install console is not changed.

### Interim (the Chief's condition 3)

Withholding the relay during a takeover is interim. It ends when reviewed pin replication (the
chat-pin-only design) is live. That review is Thursday 10 December 10:00 PT or sooner. At that
point the policy on each host is re-decided, by audited unenrollment or a changed `relay` value,
under Identity's review.

### Foundation gaps (named, owned, tracked)

- **(c) The Studio stays unenrolled.** A bearer holder there can still switch pairing on. That
  is today's behaviour and outside Identity's hold, which covers the three hosts. Pin
  replication does NOT close it.
  - Its own close condition: at the Thursday review, Identity either records (c) as accepted
    as today's behaviour, or rules that the enable route and the MCP enable action need the
    owner's approval on every host. In the second case, that is a separate spec.
- **(d) `encryptToPinned` is enforced while pin replication is off.** It is closed by the
  chat-pin-only replication design.

Both are owned by Gap Fixes, decided at the review on Thursday 10 December 10:00 PT or sooner,
and tracked as CMT-3098.
<!-- tracked: CMT-3098 -->

> **CMT-3098** — "Close Threadline foundation gaps: encryptToPinned enforced without pin replication, and bearer-only pairing enable on the unenrolled Studio; via the chat-pin-only replication design review"

### No feature switch

Behaviour exists only where the host files exist. A never-enrolled host gets no new files and
no behaviour change.

The maturation path:

- test agent: the contained E2E fixtures, which run a real server init on a throwaway state
  directory. After that, one supervised run on a throwaway test agent through `test-as-self`
  (enroll, refuse, then unenroll and restore, under SBU's contained gate) before any real host
  is enrolled;
- this development agent's three hosts, under Identity review and the Chief's acceptance;
- the fleet only if an operator enrolls a host.

Graduation criteria for any wider default would be a separate spec. Nothing in the fleet changes
by default.

## Implementation notes (found during the build)

These are facts of the code that the design above relies on or is limited by. Each is covered
by a test or stated as a limit.

- **The boot script has its own restore.** `instar-boot.cjs` and `instar-boot.sh` put
  `shadow-install.previous` back on their own, before any lifeline runs. They carry a small
  generated check, stricter than `isHostRestricted` and never looser: any policy file, any
  observation or audit file, any symlink, non-folder or read error counts as restricted. A test
  holds the boot check to never be looser than `isHostRestricted`; it may be stricter. So after
  a committed unenrollment, the supervisor restores an older predecessor while the boot scripts
  still hold it. On a restricted host they do not restore a build without the
  capability, log the incident to `logs/pairing-policy-hold.jsonl`, pause and exit. **Limit:** in
  that case no lifeline runs, so no Telegram message is sent from that host. Identity's periodic
  check (a 404 or no answer from an enrolled host) is the detection. The cost of the stricter check
  is liveness only, on an unenrolled host whose install vanishes mid-update with an incapable
  predecessor; recovery is a capable install from the host shell. Existing agents receive the new
  scripts through a migration.
- **The supervisor holds only at spawn and restore.** When a lifeline starts and adopts a server
  that is already running, nothing is spawned, so the hold check does not apply. Every install
  path that could have put that build there is guarded.
- **A second relay opener.** `RegistryRestClient.authenticate()` (the stdio MCP helper) also opens
  an authenticated relay socket. It takes the same `acquireAllowed` check, read through the pure
  peek. The source test names it as the one allowed second opener.
- **Toolkit default.** `ThreadlineClientConfig.acquireAllowed` is optional for SDK users. When it
  is omitted, the client reads the same policy from its `stateDir`, so a machine with no policy
  files behaves as before and an enrolled machine is refused. There is no always-allow default.
- **Replication has no per-kind cursor today.** The pairing merge re-reads the whole merged view on
  every pass, below a journal applier that serves every kind at once. So "not acknowledged" means
  "not applied, retried on the next pass", and the main-cursor pause and the revocation-only cursor
  of the Replication section are expressed that way: grants are skipped and revocations applied on
  every pass while the flag is set. The cursor fields exist in the observation for the full resync
  (CMT-3098). Pin replication is off on every host today.
- **Version history.** Pruning removes finalized versions with `seq < current − 8`, so nine are
  kept. Each committed audit line carries the full committed state, so the committed line with the
  highest `seq` (order by `seq`, never by line position) is a complete witness. The observation schema is closed and also records `seq`, `transitionId`,
  `transition`, `retiredGenerations`, the catch-up flag, both cursors and one missing range.
- **One re-read before an alarm.** Before calling a head stale or forged, the reader reads once
  more, so a commit landing between the folder listing and the audit read raises no false
  security alarm.
- **Peers are not told.** A refused inbound pairing request is dropped and logged. A `pair-refused`
  reply is not sent, because today's peers would read it as ordinary chat.
- **`POLICY_MIN_VERSION`** is set to the release that ships this change, at publish time.
- **Resume never opens a second socket.** Every change of the relay decision is passed on,
  including the first `allow` (the boot-time read can refuse an uncommitted transition that the
  first tick then commits). The resume path does nothing while the client is active: a socket
  exists, it is connecting, or a reconnect is scheduled. Only a client that is fully idle is
  connected, after the daemon and relay-owner checks. A lease change bumps the dial epoch.
  When the resume sees a newly gained lease before the lease-owner timer does, it records the
  lease change itself, and the timer skips its own connect while the client is active, so the two
  never both connect.
- **The capability check runs after the last wait before promotion.** Install and rollback read
  the restriction again after the wait for the boot wrapper's recovery check, immediately before
  the rename, so a restriction that begins mid-install still refuses. Rollback keeps the
  rollback-keeps-previous behaviour: a validated local copy is restored by swapping, and the check
  runs on that copy; nothing under custody is moved or deleted, and the custody refusals come
  before any policy work.
- **Enrollment needs a capable build already running.** The boot wrapper checks only the restore
  of an interrupted update, not the build in the active slot, because its file-presence check
  cannot tell an enrolled host from an unenrolled one with leftover observation files, and holding
  the active build would stop an unenrolled host that legitimately runs an older build. After
  enrollment, nothing but a same-user shell install (out of scope, as above) can put an incapable
  build in the active slot: install, exact install and rollback all refuse it. So the steward's
  enrollment readback must show a running build that declares the capability before the policy
  files are placed; the readback in the acceptance condition already requires it.
- **`.instar/machine/` is shared.** The folder also holds machine key material (the signing key,
  the secret store's master key, the owner record). The policy check reads only the three policy
  files by name; other files there change nothing. The folder was already left out of backups
  and git as key material.
- **A symlinked policy folder is restricted.** If `.instar/state` or `.instar/machine` is a
  symlink or not a directory, or a directory read fails, the reader treats the host as
  restricted, by the fail-closed rule. A host that relocated its state folder through a symlink
  would see pairing refused and the relay withheld; the recovery is a real directory.
- **Retention gaps today.** With pin replication off on every host, no replicated grant arrives
  and no retention gap occurs, so the gap check of the Replication section has no caller yet. It
  is attached when the per-kind cursor ships with the full resync. <!-- tracked: CMT-3098 -->

## Maturation plan

- **test-agent-live:** the contained E2E fixtures on a throwaway state directory, then one supervised `test-as-self` run on a throwaway agent under SBU's contained gate: enroll, see pairing and relay refused, unenroll, see them return.
- **dev-agent-live:** Echo's three hosts (Mini MN04, M5, Laptop) enrolled at the combined round under Identity's GO, with Identity's periodic check reading `GET /threadline/pairing/policy` on each.
- **fleet:** no fleet default. The behaviour exists only where an operator writes the host files, so a never-enrolled host is unchanged.
- **graduation criterion:** after 14 days on the three hosts, zero relay connections and zero pairing grants on any enrolled host (lsof and audit), zero false refusals on the Studio, and every relayWithheld episode cleared by itself.
- **dark-window:** none; the feature is not dark, it is opt-in per host by design.
- **ladder:** not applicable: no flag, the host policy files turn it on (a file-gated machine-local hard limit)

## Related work

```related-work-json
{
  "observedAt": "2026-12-08T13:05:00Z",
  "paths": [
    "src/threadline",
    "src/core/UpdateChecker.ts",
    "src/core/ServerSupervisor.ts"
  ],
  "keywords": [
    "pairing",
    "relay",
    "machine-local"
  ],
  "semanticScope": "machine-local refusal of Threadline verified pairing and relay acquisition, downgrade guard",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects returned 33 projects; none mention pairing, relay or Threadline",
      "locator": "evidence:get-projects-20261208",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check keyword scan listed threadline specs; closest are standalone pairing, relay standby and paired-send hotfix",
      "locator": "repo:docs/specs",
      "matchCount": 3,
      "matches": [
        {
          "ref": "repo:docs/specs/threadline-standalone-pairing.md",
          "decision": "extend",
          "reason": "This spec adds a machine-local refusal layer in front of the pairing flow it defines; the flow itself is unchanged"
        },
        {
          "ref": "repo:docs/specs/threadline-relay-standby.md",
          "decision": "extend",
          "reason": "Relay acquisition gains an acquireAllowed predicate; standby behaviour is kept and its daemon displacement limit is stated"
        },
        {
          "ref": "repo:docs/specs/threadline-paired-send-hotfix.md",
          "decision": "set-aside",
          "reason": "Concerns send delivery on paired peers, not whether a host may pair"
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "claim-check on the touched paths plus a title search for pairing, relay and machine-local",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4198",
          "decision": "set-aside",
          "reason": "Keeps pairing approvals through relay interruptions; touches the handshake files but not authority; rebase if it lands first"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3873",
          "decision": "set-aside",
          "reason": "Windows relay pairing runtime, dark; the policy guard wraps the same trust stores and applies to it once it ships"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "claim-check merged entries and a title search for pairing merged since 2026-12-01",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4314",
          "decision": "reuse",
          "reason": "Short Unix socket path for the listener daemon; the daemon start-up this spec re-runs already uses it"
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives returned no initiative mentioning pairing or Threadline; the related replication design is tracked as CMT-3098",
      "locator": "evidence:get-initiatives-20261208",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Pairing or trust GRANT allowed? | invariant | basis: external-constraint; evidence: Identity's acceptance condition f5455677 and 314dbccd excludes any judgment or bearer path at this boundary |
| Relay acquisition allowed? | invariant | basis: external-constraint; evidence: Identity f5455677, "ineligible for Threadline relay takeover while pairing pins are unavailable" |
| Abnormal file or observation means refuse | invariant | basis: irreversible-consequence; evidence: a pin or trust grant persisted during an unreadable policy cannot be undone by a later read |
| Marker removed means stay refused until an explicit unenroll | invariant | basis: external-constraint; evidence: Identity 2f8efc2b, "loss of a required marker must stay refused across successive reads and restart" |
| Unenroll bound to one generation; replays and old markers refused | invariant | basis: external-constraint; evidence: Identity e6c50dcc, "bind unenrollment to the specific enrollment generation and describe how duplicate/replayed files are refused" |
| relayWithheld raised on the first tick, notify-and-heal | invariant | basis: external-constraint; evidence: the Chief's operational acceptance 55e50c3b, condition 1, "the withheld state is loud ... never silence" |
| Tightening writes, other than a bare unpin, always allowed | invariant | basis: irreversible-consequence; evidence: blocking a revoke keeps a possibly-compromised peer trusted, the harm the lock exists to prevent |
| A bare unpin refused under refuse | invariant | basis: irreversible-consequence; evidence: a missing pin lets the older encryption rule apply to traffic sent to that peer |
| Commits are a `link` compare-and-swap on the next numbered version | invariant | basis: external-constraint; evidence: `link` fails atomically with `EEXIST`, synchronously, independent of any HTTP bind address (on macOS `SO_REUSEADDR` lets one port bind on two addresses, and Node has no synchronous socket check); no lock, no wait |
| Downgrades refused on an enrolled host | invariant | basis: external-constraint; evidence: a build without this code ignores the host files, so any downgrade releases Identity's hold (Identity's condition: bearer-only callers are stopped) |
| Commit backoff 5 s / 30 s / 2 min / 10 min, breaker after 1 h at the cap, 6 h probe | judgment-candidate | floor: every wait stays refused, so no timing can widen authority; arbiter: the server's commit-retry logic, which resets on success, a restart or any host-file change, with Stewardship as the human escalation from the breaker's degradation; the numbers bound retry noise on a failing disk and are not safety limits |
| Open socket closed at once on a refuse change | invariant | basis: external-constraint; evidence: Identity 3d61517b asks for already-open socket behaviour; the 3-check flap damping applies to lease flapping, not an operator decision |
| The lease itself is not refused | invariant | basis: external-constraint; evidence: Identity e6c50dcc, "keep relay withheld when a restricted host holds the lease; do not add relay relocation to this spec" |

## Signal and evidence

Signal vs Authority: this is an operator-set authority floor read from a closed schema. It is
not a brittle detector given authority.

**Verify the State, Not Its Symbol.**

- The symbol is the policy file's content. The state is "this host may not grant pairing or
  hold the relay". Corroboration is the effect-boundary refusal itself plus the readback's
  `relayHeld` read from the live client.
- When the file is unmeasurable (unreadable, invalid or conflicting), the result is the
  least-harmful action: refuse.
- `relayHeld` reads the socket state, not the policy. A mismatch (policy never-acquire,
  `relayHeld: true`) raises `machinePolicy:socket-mismatch` and closes the socket.

## Multi-machine posture

machine-local-justification: physical-credential-locality impossible-because="governs-this-disk's-key-copy-pins-and-relay-socket; replicating-it-would-let-one-machine-restrict-or-release-another" permanence=permanent

- Policy, marker, unenroll file (in `.instar/machine/`), observation and audit (in
  `.instar/state/machine-local/`): machine-local, for the reason in the justification line
  above.
- `GET /threadline/pairing/policy`: machine-scope, names the machine.
- `/threadline/health` `machinePolicy`: machine-scope.
- `/threadline/status` `agent.state: withheld-by-policy`: agent-scope. It is computed from the
  lease holder's state, through the existing agent-relay status path.
- Degradations are one-voice: only the machine whose state it is raises them.

## Frontloaded Decisions

- The decision lives in `.instar/machine/`, not config, because config is bearer-patchable.
- No feature flag.
- The lease is not refused; only the Threadline socket is withheld. While an enrolled host
  holds the lease the agent has no relay, shown loudly (above). A lease-placement preference
  is not built here: the Studio is already the preferred holder.
- Re-read on every enforcement call; the readback is pure.
- Revoke and downgrade stay allowed.
- Open invites are frozen, not deleted.
- The refusal wire code `machine-pairing-policy-refuses` is frozen; the control op name
  `pair-refused` is reserved (no reply is sent today).
- Enrollment is by Stewardship under each host's install GO, and is part of each install
  round's completion, not of this build run. The build run is complete when the change has
  landed, the contained tests are green, the test-agent run has passed, the acceptance
  request has been sent to Identity, and the rollback-checklist edit has been sent to
  Stewardship.
- No root-owned files, because a same-user shell can edit the code itself. The threat model
  above says so.
- The observation lives outside `.instar/machine/`, as numbered versions committed by a `link`
  compare-and-swap, with no lock and no socket.
- The listener daemon waits under refusal and re-runs its own start-up in process when allowed;
  it never exits for a policy change.
- Never-enrolled hosts take a fast path that checks folder integrity and writes nothing.
- Inbound messages are not gated (the relay does not redeliver); authority is refused at the
  trust boundary.
- The policy is applied at the effect points, not folded into boot construction.
- Identity's rulings: keep the relay withheld while an enrolled host holds the lease, with no
  relocation (e6c50dcc). The Chief accepts the availability impact before enrollment.
- Agent awareness: `src/data/awareness/threadline-machine-pairing-policy.md` says how to read
  the policy, what the refusal code means, and that the agent must never try to work around
  it.

## Acceptance tests (Identity's list, contained)

### Unit tests

- **Evaluation:** every step and every file state. Cases:
  - never enrolled: absent, allow, refuse, and no observation file is ever written;
  - enrolled: policy missing, valid, invalid; first marker sighting writes the observation once;
  - marker removed: repeated reads stay refused, they stay refused across a simulated restart
    (a fresh reader), and they stay refused when the audit append fails;
  - unenroll:
    - valid, matching generation, marker absent;
    - marker still present (`unenroll-with-marker`);
    - a stale or replayed generation (ignored plus one degradation);
    - audit-append failure (stays refused);
    - a crash between the intent line and the `link` (stays refused, then idempotent repeat);
  - old marker put back after unenrollment (`replayed-marker`); a new generation re-enrolls;
  - observation file invalid or unreadable (refuses);
  - a valid marker beside an invalid policy, or beside an unenroll file, is latched first;
  - observation deleted while running, with the marker present or removed
    (`observation-missing`);
  - observation deleted while stopped, with the audit witness present (refuses);
  - G1 enrolled and unenrolled, then G2 enrolled and unenrolled: putting either marker back is
    `replayed-marker`;
  - a leftover G1 unenroll file does not block a G2 enrollment;
  - a persistent write failure: audit lines stay at one per transition, and writes follow the
    backoff;
  - before the commit, a pending latch or unenroll reads as refuse in both readers;
  - a policy-only host whose policy file is removed returns to today's behaviour, with any
    catch-up flag still shown;
  - never-enrolled fast path: no folder created, no write; a symlinked folder, an unreadable
    folder and a non-directory each go to the full evaluation and refuse;
  - an intent audit line with no committed line (a crash in between) changes neither the
    witness nor the replay history;
  - observation deleted, then an old marker G1 put back: refused from the audit's committed
    unenroll lines;
  - the first refused replicated grant commits `replicationCatchUpRequired` once per episode,
    on an enrolled host and on a policy-only host, and a revocation in a record still applies;
  - with the flag set, switching pin replication on for that host is refused until a full
    pairing resync has run; the flag survives re-enrollment and every other transition; a
    failed flag commit leaves the record unacknowledged;
  - with pin replication already on, a host that skipped grants and then relaxes keeps
    incremental apply paused and the relay withheld, across a restart, until the full
    resync clears the flag;
  - setting the flag while a relay socket is open tears the socket down in the server and
    the listener daemon, and refuses sends;
  - a planted unenrolled head with no intent line or unenroll file is refused as
    `observation-forged` and never finalized;
  - a host whose host files were removed but whose required observation or audit witness
    survives neither promotes nor spawns an older build, and the incident is delivered;
  - while the catch-up flag is set, every replication pass skips grants and applies
    revocations, and the readback shows the flag. (The cursor behaviour on a retention gap
    needs the per-kind cursor and is tested when it ships with the full resync, because pin
    replication is off on every host until then. <!-- tracked: CMT-3098 -->)
  - a higher-version development artifact without the capability marker is refused on
    `applyDevelopmentArtifact`, `applyUpdate` and `rollback`, and the supervisor holds
    the server and raises the incident instead of restoring it;
  - an invalid observation beside a valid new marker is not overwritten (step 1 refuses);
  - a marker replaced with a new generation, no unenroll: the old generation is retired in the
    same write;
  - `observation-missing` with witness G: an unenroll naming G commits;
  - a torn last audit line: reported once, the previous line is used;
  - a crash after the unenroll commit: the catch-up flag survives;
  - the write breaker opens after an hour at the cap and resets on a host-file change;
  - `peekPairingPolicy` with a pending latch or a pending unenroll returns refuse with
    `pendingTransition`;
  - fsync is called on the temp file, the folder and the audit file (spied).
- **Path integrity:**
  - the policy file is a symlink;
  - `.instar/machine` is a symlink to an allow folder;
  - a parent is replaced by a file;
  - a parent is swapped between the two `lstat` walks (injected), caught by the inode
    comparison;
  - the real path is out of tree;
  - 1,000 failing reads leak no descriptors.
- **Direction-aware guard:** each raising method refuses under refuse; each tightening method
  (full revoke, downgrade, decline, not-them, deny) succeeds; a bare unpin is refused. `noteEncryptedChat` delivers the
  message when `markEncryptedSeen` is refused.
- **Effect-boundary race:** each raising write is entered allowed, refuse is installed before its
  synchronous block (injected), and nothing is persisted.
- **RelayClient:**
  - given `() => false`, it opens nothing on connect and on every reconnect;
  - a dial started under allow whose epoch is bumped before the socket opens is closed before
    it is marked connected or sends anything;
  - sends are dropped while the predicate is false; an inbound frame arriving in the close
    window is delivered normally, and an authority write it would trigger is refused.
- **Unpin:** unpin alone is refused under refuse; a full revoke succeeds.
- **No writer:**
  - the source scan, including the module's path constants;
  - `listener-daemon.ts` and the CLI never import `enforcePairingPolicy`;
  - the fence test above, for both folders, their ancestors and alias paths;
  - git-sync classifies every file in both folders as never-synced;
  - backup snapshot and restore carry none of them.

### Integration tests (HTTP, temp agent)

Under refuse, with the real bearer token:

- `POST /threadline/pairing/enable` returns 403; config is byte-unchanged and no restart flag is
  written.
- `PATCH /config` returns 403 for each of:
  - `{threadline:{verifiedPairing:{enabled:true}}}`;
  - `{threadline:{verifiedPairing:{}}}` on a development agent;
  - `{threadline:{relayEnabled:true}}`.

  A patch turning either off succeeds, and so does an unrelated `threadline` key.
- MCP `threadline_relay enable` is refused, with config byte-unchanged.
- **Downgrades on an enrolled host:**
  - `POST /updates/rollback`, `POST /release-readiness/rollback` and `POST /updates/apply` to a
    version below `POLICY_MIN_VERSION` return 403 and install nothing;
  - the Line Steward's `recoverAtBoot` and `applyExactVersion`, and `applyDevelopmentArtifact`,
    to an older version are refused;
  - the supervisor restore with a `shadow-install.previous` lacking the capability does not
    promote it and does not spawn the server; the lifeline stays up and the security-class
    incident reaches Identity; a predecessor carrying the capability is restored normally;
  - a supervisor restarted after an earlier promotion of an older build holds instead of
    spawning it, with `THREADLINE_RELAY_ENABLED=true` set in its environment;
  - end to end from the held state: install a capable build, commit the unenrollment, then
    install an older build, which succeeds; the same sequence with the catch-up flag still
    set refuses the older build at every guard;
  - an empty active slot with an older predecessor after a committed unenrollment restores
    normally without the catch-up flag, and holds with it;
  - a policy-only host with a refusing policy file, an empty active slot and a predecessor
    without the capability holds instead of restoring;
  - **downgrade coverage is not claimed** until this path, the rollback and upgrade probes,
    and an exact readback of the deployed build on each enrolled host have all passed
    (Identity 2f9b7d0f);
  - `PATCH /config` turning `threadline.listener.enabled` on is refused; turning
    `updates.autoApply` on is allowed, and a forward update still works;
  - with the policy and antigravity guards AND before-downgrade hooks all registered, in either
    order, each one's refusal still fires;
  - On a never-enrolled host, all of these behave as today.
- Invite create, approve, finish and own-agent return 403, with no store rows. Decline,
  not-them, list and inspect still work.
- Start and verify refuse.
- MCP `threadline_pair invite` and `threadline_trust grant` through the real transport refuse;
  `threadline_trust revoke` succeeds.
- A real signed inbound control op is dropped and logged, with no handshake state and no reply. A real
  pair-verify receipt writes no `recordPeerAck`.
- A replicated pairing record's apply is refused, skipped and logged, and replication continues.
  A mixed record applies its revocations, and the catch-up flag is set.
- The readback is accurate for every evaluation step, and `GET` never writes (a file-mtime
  check).
- Unauthenticated `/threadline/health` carries no `machinePolicy`, only the
  `relay.state: withheld-by-policy` value.

### E2E tests (production init path, contained, in-process fakes for relay, lease and daemon)

- Refuse set before boot: the client, trust manager and tick are still built, and no socket is
  opened, from the boot connect or the identity-reload lever.
- **Forced lease transition to this enrolled machine:**
  - no socket opens;
  - Telegram polling follows the lease;
  - `/threadline/status` reads `withheld-by-policy`;
  - the `relayWithheld` degradation is raised on the first tick, with the plain-words text;
  - the other agent-state callers treat the state as withheld, not as reachable or unknown.
- **The Chief's condition 2:** the lease is forced back to the pin-holding machine (the Studio
  fixture). The Studio's relay returns by itself with no person involved, the degradation
  clears, and the enrolled machine opens no socket at any point in the transition.
- A displaced-reclaim rearm and a forced drop with auto-reconnect open nothing.
- Relay already open, refuse installed: closed within one tick with no reconnect, and the rearm
  is cancelled. This is tested with and without `relayOwner` configured.
- **Listener daemon:**
  - started under refuse, it idles with no socket, with `policy: never-acquire` in its health
    file and the heartbeat unchanged;
  - an already-connected daemon closes within one peek after refuse is installed;
  - after a valid unenroll it re-runs its start-up in process and connects as today, under no
    supervisor at all;
  - on a never-enrolled host it makes no network call and no write beyond today's; a connected
    daemon closes within one peek after the host is enrolled;
  - on allow, the server's tick re-runs its daemon decision once.
- Policy relaxed on the lease holder without a lease change: the holder reconnects and the
  `relayWithheld` degradation clears.
- Relay configured off: a pending unenroll is still committed within one tick.
- **Enrolled host:**
  - policy deleted mid-run: refuse;
  - marker deleted mid-run: refuse, persisting across a real restart;
  - valid unenroll: audit, then allow, and the relay returns without a restart.
- `recoverLocalIdentity()` rebuilding `.instar/machine/` while enrolled: refused, through the
  observation outside that folder.
- Never-enrolled host with the policy deleted mid-run: today's behaviour.
- Helpers restored: the four fenced launchers (window-guard, window-control,
  standing-boot-recovery, local-verify runner) are in place, unchanged, while the above runs.

### Deployment readback on each host (read-only)

The finish read-back listed under Enrollment.

## Rollback

An audited unenrollment (the `unenroll` file) returns that host to today's behaviour, unless
it holds the catch-up flag, which only the full resync clears (CMT-3098).

**Rolling an enrolled host back to a build without this code**, with Identity's GO, in order:
1. If the server is held, install a capability-carrying build first, from the host shell.
2. With that build running, commit the unenrollment.
3. Confirm the readback shows the host not restricted (no `required` mode, no catch-up flag).
4. Only then install the older build. Every guard (route, `applySelectedUpdate`, supervisor)
   lets it through because the host is no longer restricted. Install it through the update
   path: the boot script's own restore is stricter and still holds an older predecessor while
   observation or audit files remain (Implementation notes). If step 3 fails, the older build
   is refused everywhere.

Reverting the code is an ordinary revert. For enrolled hosts:
- **A rollback releases Identity's hold.** A build without this code ignores the host files, so
  a bearer caller could turn pairing or the relay on again. Rolling back an enrolled host
  therefore needs Identity's GO BEFORE it starts.
- **Downgrade paths are closed while enrolled.** The downgrade guard (enforcement item 6)
  refuses every bearer and automatic downgrade below `POLICY_MIN_VERSION`. On a restricted host the
  supervisor restores only a capability-carrying predecessor and otherwise holds the server and
  raises an incident, as in item 6; an unrestricted host restores as today. And
  enrollment removes the listener daemon, so no older-build daemon can start.
- **A rollback that happens anyway is detected.** Identity's periodic host check and each
  install round's read-back call `GET /threadline/pairing/policy` on every enrolled host. A
  404 (an older build), or `requiredMode: false` on a host recorded as enrolled, is treated as
  a released hold and escalated to Identity as security-class. The list of enrolled hosts is
  the install-round record that Stewardship keeps.
- **Where this rule lives.** It is added to Stewardship's rollback GO checklist, which
  Stewardship owns. Sending that edit to Stewardship is part of this build run's completion
  list.
- The install console's rollback path is not changed: it installs through the same steps, so
  the guards above apply to it.

The observation and audit files stay behind and are harmless without the code. No existing
file changes format.

<!-- Resolved earlier: absence on an enrolled host refuses (Identity 3d61517b, 2f8efc2b); scope is the Mini, the M5 and the Laptop; the relay outage while an enrolled host holds the lease is shown loudly and frontloaded above. -->

## Open questions

*(none)*
