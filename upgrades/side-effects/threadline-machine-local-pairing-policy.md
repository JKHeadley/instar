# Side-Effects Review — Threadline machine-local pairing policy

**Version / slug:** `threadline-machine-local-pairing-policy`
**Date:** `2026-12-08`
**Author:** `echo (echo-gap-fixes-go-live)`
**Second-pass reviewer:** `independent reviewer subagent (security-class change; appended below)`
**Change class:** `Change class: capability — ladder: not applicable: enforcement is inert until a host steward places the policy files; the always-on parts are the 5 s read, the relay gate and the update-path capability check, and a symlinked policy folder counts as restricted`

## Summary of the change

A machine can now carry a local, host-owned policy that says "this machine must not hold
Threadline pairing authority" and, separately, "this machine must not open the relay". The
policy lives in `.instar/machine/` (written by the host steward) and the committed observation of
it lives in `.instar/state/machine-local/` (written only by the server). Neither folder is ever
synced, backed up, served by the files API or patchable over HTTP.

When a host is enrolled, every path that could raise pairing trust is refused with
`403 machine-pairing-policy-refuses`:
- the pairing routes and MCP tools;
- trust raises in AgentTrustManager;
- replicated grants (revocations still apply);
- config patches that would switch verified pairing, the relay or pin replication on.

The relay is withheld when the policy says `never-acquire`, at every opener (server, listener
daemon, stdio MCP helper, SDK default). Older builds that do not carry the policy cannot be
installed, restored or spawned on a restricted host. The update path, rollback, the lifeline
supervisor and the boot wrapper all check a `machine-local-pairing-policy` capability marker in
the build's `package.json`.

A never-enrolled host takes a fast path: no policy files means no writes and no refusals, the
same behaviour as before.

Files: see `git diff origin/main --stat` (core reader `src/threadline/MachineLocalPairingPolicy.ts`;
server enforcement `src/threadline/pairingPolicyServer.ts`, `pairingPolicyGuard.ts`; relay gate
`src/threadline/client/relayPolicyGate.ts`; update and supervisor `src/core/UpdateChecker.ts`,
`src/lifeline/ServerSupervisor.ts`, `src/core/bootPairingPolicyHold.ts`; fences in IdentityStore,
MachineIdentity, BackupManager, FileClassifier; migrations in PostUpdateMigrator).

## Decision-point inventory

- **Pairing allow/refuse** (routes, MCP, trust manager, replication grants): `invariant`. A host
  steward's written policy, read deterministically; any unreadable, inconsistent or forged state
  refuses. This is a security boundary, not a competing-signals judgment.
- **Relay acquire/never-acquire**: `invariant`, same reasoning.
- **Install/restore/spawn of a build without the capability on a restricted host**: `invariant`.
- **Config fence**: `invariant` (switch-on refused while refusing; switch-off always allowed).

## 1. Over-block

- A never-enrolled host is unaffected (fast path), with one exception the review found: if
  `.instar/state` or `.instar/machine` is a symlink or non-directory, or a directory read fails,
  the reader treats the host as restricted. That is the fail-closed design (an ambiguous policy
  folder is not trusted), but it means a host that relocated its state folder through a symlink
  would see pairing refused and the relay withheld. Recorded as a stated limit in the spec's
  implementation notes; recovery is to use a real directory.
- The boot wrapper's own check is stricter than the server's (any policy, observation or audit
  file counts). The over-block is liveness-only: an unenrolled host whose install vanished
  mid-update with an incapable predecessor waits for a capable install.
- An enrolled host cannot install an older build until it is unenrolled. Intended.

## 2. Under-block

- A same-user process with shell access while the server is stopped can erase the policy files.
  Identity accepted this as an out-of-scope privileged residual on the condition that active paths
  fail closed and tamper evidence is tested (the audit witness and observation-forged checks do).
- A lifeline that adopts an already-running server does not re-check it (nothing is spawned).
  Every install path that could have put an incapable build there is guarded.
- A boot-wrapper hold has no lifeline, so no Telegram message is sent from that host; Identity's
  periodic check (a 404 or silence from an enrolled host) is the detection.
- A refused inbound pairing request is dropped and logged; peers are not sent a `pair-refused`
  reply, because today's peers would read it as chat.

## 3. Level-of-abstraction fit

One reader (`MachineLocalPairingPolicy`) owns the policy; everything else consumes its result.
Outside the server, only the pure peek is used (a source test enforces it). Pairing enforcement sits at
the trust boundary (AgentTrustManager's raising methods) as well as at the routes, so a new route
cannot bypass it. The relay gate sits in the RelayClient constructor (required predicate), so a
new opener cannot forget it. Right layers.

## 4. Signal vs authority compliance

The blocking authority is a host steward's explicit written policy, not a heuristic: there is no
brittle pattern-match with blocking power. Degradations (`machinePolicy:*`) are signals to the
shared DegradationReporter. The review found that conditions first seen before the policy tick
started could latch unreported; fixed by attaching the server reporter at the first server read.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic at a competing-signals point. Every decision point here is an invariant
security boundary driven by an explicit host-written file.

## 5. Interactions

- **Relay lifecycle:** the first review found the first policy tick on every host called the
  resume path while the boot path had already connected, opening a second socket under the same
  identity. The fix is in the resume path: it does nothing while the client is active (a socket
  exists, it is connecting, or a reconnect is scheduled: `RelayClient.relayActive`). The first
  `allow` is still passed on, because the boot-time read can refuse while a transition is
  uncommitted (a steward unenrolled with the server stopped) and the first tick then commits it;
  in that case no client is active and the resume connects. (An earlier attempt that silently
  recorded the first allow was rejected by the second pass for exactly that case.) Because every
  ordinary machine now reaches resume on its first tick, resume also refuses on a machine with no
  agent identity (`identity-not-provisioned`), as the lease-owner timer already does: connecting
  there would mint a new identity (a2a-single-agent-identity §1.1). A test boots a joined-mesh
  machine with no identity and checks that resume refuses and writes no identity file; with the
  guard removed, the same test fails (it reaches `connect`). A lease change now bumps the dial
  epoch, as spec item 3 requires.
- **Downgrade guard chain:** UpdateChecker moved from a single guard slot to a chain (`add*`);
  the antigravity guard was moved to `add*` so neither replaces the other. The policy guard is
  registered first.
- **SEC-151 config fence:** runs before the policy fence; it already refuses API writes to the
  listener object, so the policy fence there is defence in depth (integration test accepts either).
- **Handshake cancel:** cancels in-memory session timers only; invite waiting and expiry timers
  stay, so expiry notices still fire after a relax.
- **Pin replication:** the API refuses turning it on while the host refuses or needs catch-up,
  so a bearer call cannot set the catch-up flag. Pin replication is off on every host today.

## 6. External surfaces

- New route `GET /threadline/pairing/policy` (readback) and a new 403 error code
  `machine-pairing-policy-refuses` on pairing routes, MCP tools, update routes and PATCH /config.
- New relay state value `withheld-by-policy` in `/threadline/health`, the MCP layer, `/channels`
  and the dashboard agents page.
- **SDK:** the `RelayClient` constructor now requires an `acquireAllowed` predicate (it throws
  without one); `ThreadlineClient` defaults it to this machine's policy read from `stateDir` when
  omitted, so existing SDK users of `ThreadlineClient` keep working. `RegistryRestClient`
  refuses login without the predicate. Direct `RelayClient` construction is internal in practice;
  the change is deliberate (no always-allow default).
- Package metadata: `package.json` gains `instar.capabilities: ["machine-local-pairing-policy"]`.
- `POLICY_MIN_VERSION` is set to the release that ships this change at publish time.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The dashboard change is one new relay state on the agents page: the headline reads "The agent
network is closed on purpose for now." and the status line reads "Closed on purpose while this
machine is in charge. It reopens by itself when the preferred machine is back." Plain words, no
codes, no action asked of the operator (none is needed), the same layout as the existing states;
checked at 390 px and 1280 px (screenshots in 6c).

## 6c. Delight the user (Delight the User standard)

The headline reads "The agent network is closed on purpose for now.", with the subtitle "Connecting
another agent waits until it reopens." The explanation box, in the calm dashed style the page uses
for a deliberate off state, reads "Closed on purpose by this machine's pairing policy. It reopens by
itself when the policy allows it." That is true in every case (the tick resumes the relay when the
policy allows it), and it no longer promises a preferred machine the page cannot see. The
connection pill reads "closed" without the warning colour, and the page does not offer "Connect
another agent", because the same policy refuses pairing and the invitation would only lead to a
refusal. Everything fits at 390 px without clipping, and at desktop width it reads in one glance.
Before this change the same situation showed "I'm not connected to the agent network — checking
again", "retrying on my own" and an amber "down" pill, which was untrue (nothing was retrying) and
invited the operator to worry. The first version of this change still carried the amber pill, the
connect invitation and a fixed promise about the preferred machine; the round 4 second-pass read
caught all three, and they are fixed. Captured from the real console code with stubbed server
answers, emulated at phone and desktop sizes.

- Before: upgrades/side-effects/threadline-machine-local-pairing-policy-shots/agents-before-390.png
- After: upgrades/side-effects/threadline-machine-local-pairing-policy-shots/agents-after-390.png
- Before: upgrades/side-effects/threadline-machine-local-pairing-policy-shots/agents-before-1280.png
- After: upgrades/side-effects/threadline-machine-local-pairing-policy-shots/agents-after-1280.png

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local BY DESIGN.**
machine-local-justification: physical-credential-locality — the policy says whether THIS machine
may hold pairing keys and the relay connection, which are bound to this machine's disk. A
replicated policy would let one machine's state decide another's authority, which is the
exact hazard the feature closes. The files are fenced from git-sync, backups and the files API.

- **User-facing notices:** the policy-hold alert goes through the lifeline of the machine that
  holds it; relay-withheld is raised only on the tick where this host holds the lease and withholds
  (one voice).
- **Durable state:** machine-local observation and audit; nothing strands on topic transfer.
- **URLs:** none generated.
- **Status surfaces:** `/threadline/health` `agentRelay.state` is the whole-agent verdict (follows
  the lease holder; a dark holder reads `unknown`); `relay.state: withheld-by-policy` is this
  machine's detail. `GET /threadline/pairing/policy` is this machine only.

## 8. Rollback cost

- **Never-enrolled hosts (the whole fleet today):** a normal version rollback; nothing was written.
  The one-time gitignore and boot-wrapper rewrites stay and are harmless on older builds.
- **Enrolled hosts:** install a capable build, unenroll, read back an unrestricted state, then the
  older build installs. Rollback never restores credential-class values from `config-staged-inert.json`.
- The catch-up flag is cleared only by the full resync (CMT-3098); it cannot be set today because
  pin replication is off and the API refuses turning it on while refusing.

## Conclusion

Ship as a capability that is inert until a host steward enrolls a machine. The independent
review's high finding (duplicate relay socket on the first tick) and the medium findings are
fixed with tests; the remaining items are stated limits in the spec.

## Second-pass review (if required)

**Round 1 — Reviewer:** independent second-pass subagent. **Independent read of the artifact: concern.**
The concern: the first-tick shortcut (record the first `allow` without resuming) could leave the
relay shut until a restart when the boot-time read refused an uncommitted transition that the first
tick then committed; and `relayHeld` alone misses a scheduled reconnect. Everything else concurred:
the pin-replication fence, the never-enrolled fast path, the install/restore/spawn capability check,
the guard chain, the SDK surface. The change-class reason was asked to be more exact.

**Resolution:** the shortcut was removed; the resume path now checks `relayActive` (socket,
connecting or reconnect scheduled), with a unit test for each state; the change-class reason uses
the reviewer's wording. Re-tested on the Studio under Turns GO 85ae639c: tsc clean, 14 unit files
(168 tests), policy and console integration (20), 22 relay and console e2e files (391), all green.

**Round 2 — Independent read of the artifact: concern.** The round 1 fix was confirmed. New
regression: passing the first `allow` on made resume run on every ordinary machine, and on a
machine with no agent identity `connect()` would mint one.

**Resolution:** resume returns `identity-not-provisioned` first, mirroring the lease-owner timer;
new test `tests/unit/threadline-resume-relay-identity-guard.test.ts` passes, and fails with the
guard removed. tsc clean.

**Round 3 — Reviewer:** independent second-pass subagent.
**Independent read of the artifact: concur**
- The guard sits before any path to `connect()`/`getOrCreate()` and mirrors the lease-owner timer.
- It reads the live flag, which the reload path clears on adoption, so resume works again after adoption.
- The new result value is only logged by its one caller; nothing branches on it.
- The test covers the case; §5 and this section describe the guard as built; round 1 points still hold.

**Re-base onto car V plus CMT-3107 (rollback keeps its previous copy; custody record).** Two
files conflicted, `src/core/AutoUpdater.ts` and `src/core/UpdateChecker.ts`, and were resolved
keeping both behaviours: the custody refusals stay ahead of any policy work on every path; no
delete of `shadow-install.previous` runs under custody; rollback restores a validated local copy
by swapping, and the capability check runs on that copy; the interrupted-promotion recovery no
longer retires the previous install on the rollback path (it may be the local copy).

**Cross-family read of the staged tree (codex, before the re-base).** Three findings:
- HIGH: install and rollback checked the restriction before the last wait before promotion. Fixed:
  both re-check immediately before the rename.
- MEDIUM: the policy resume could connect and the lease-owner timer connect again. Fixed: resume
  records the lease change when it gets there first, and the timer skips while the client is
  active. New test `tests/e2e/threadline/relay-policy-resume-lease-race.test.ts`.
- HIGH: the boot wrapper does not check the build already in the active slot. Recorded as an
  enrollment precondition (spec, Implementation notes), not a boot check: that check could not
  tell an unenrolled host with leftover files from an enrolled one, and would stop it.

**Merge review (fresh reviewer, wrote neither side): concur.** Every custody refusal still comes
first; no previous-folder delete runs under custody; `custody-hold` passes through; the swap and
move-back are unchanged; the capability check follows the last wait on all three promotion paths;
a held predecessor is never promoted. Two minor points fixed: a misplaced doc comment, and an
overlapping apply wiping the in-progress apply's refusal (the clear now runs after the busy check).
One stated limit: `applyExactVersion` reports a policy refusal as `install-failed` with the policy
message in its detail, not as a deliberate reason of its own; a new reason value would change the
line steward's mapping, which Small Failures owns, so it is offered to them rather than changed here.

**Merge review (Small Failures' fresh reviewer, wrote neither side): CONCUR at 6e77e3e9 on the custody
merge** (message 682172c6): all four claims and every custody invariant hold. It raised one MEDIUM in
this change, now fixed: a release the restricted host refused came back to the auto-updater as an
ordinary failure, so every cycle downloaded and rebuilt it again and sent a fresh "I'll try again
next cycle" notice. The refused release is now recorded (persisted, like the custody hold), the
refusal is announced once in its own words, and that release is not reinstalled while the host stays
restricted; a newer release or an unrestricted host tries again. Its LOW on a stale refusal is fixed
too: `applyPendingUpdate` returns this call's own refusal, and `POST /updates/apply` answers from
that, so a call that found another apply running reports nothing. New test
`tests/unit/AutoUpdater-policy-refusal.test.ts`. Its other two LOWs need no change: the custody tests
still match the code, and keeping the rollback record on a refusal (so a retry is allowed) is
intended.

**Self-action convergence.** The update cycle is self-triggered, so the refusal brake is registered as
controller `auto-updater-policy-refusal` in `src/testing/selfActionRegistry.ts`. The decision lives in
`src/core/policyRefusalBrake.ts` (`policyRefusalSkip`, `policyRefusalAnnounceDue`), which both
AutoUpdater and the registry call, so `tests/unit/self-action-convergence.test.ts` drives the real
brake: a month of half-hourly cycles with the same refused release gives one notice, never repeated.
The brake survives a restart because the refused version is persisted. Declared in the trace as
`unbounded-self-action`, closure guard. Small Failures' reader's five LOWs are tracked as CMT-3136.

**Pre-push rule tests (publish stopped at 07:57:44, ODC 53ecf985), fixed.** (1) *No silent fallbacks:* the
change added seven catch blocks that the ratchet's heuristic reads as fallbacks (two in
`BackupManager.resolveRestoreTarget`, five in the generated boot-wrapper source in
`bootPairingPolicyHold.ts`). Each is a deliberate fail-closed choice (an unreadable entry refuses the restore
target; an unreadable policy folder counts as restricted; the hold record's stderr line is the fallback
record), so each now carries `@silent-fallback-ok` with that reason. The count returns to the main baseline,
and behaviour is unchanged. (2) *CLAUDE.md core headroom:* the entry title cost the core 24 characters and
left it 19 short of the required 2,000 free. The title is now `Pairing policy`, and the Registry First closing
sentence in `src/scaffold/templates.ts` is tightened without changing its meaning ("Check the state file or
endpoint before broad search, and give it to delegated research."). The "hierarchy when sources conflict" list below it is shortened too, keeping its order and meaning, so a car landing ahead cannot push the core back under the line. Measured: 81,947 characters, 2,053 free.
(3) *Feature ladders:* the spec named a ladder id with no entry. The policy has no flag, so the Maturation
plan now uses the sanctioned form `not applicable: no flag, the host policy files turn it on (a file-gated
machine-local hard limit)`, matching the spec's change-class line. The spec was restamped for the one-line
change (same counts), and the report's related-work digest was updated to match.

**Rounds 4 and 5 — screen read (Delight the User).**
**Reviewer:** independent second-pass subagent (wrote none of the code), reviewed agents-before-390.png, agents-after-390.png, agents-before-1280.png and agents-after-1280.png (paths in §6c).
- Round 4: **concern.** The After screen still carried an amber "down" pill, still invited "Connect another agent" (which the same policy refuses), and its box promised a reopening "when the preferred machine is back", which is untrue with no preferred machine or on a single machine.
- Resolution: the box text no longer depends on a preferred machine and uses the calm 'off' style; the pill reads "closed" with no warning tone; the connect invitation and button are hidden in this state, with the subtitle "Connecting another agent waits until it reopens."; a new case in `tests/unit/console-agents.test.ts` pins it, with an ordinary disconnect as the contrast. The After pictures were re-captured (the first versions are kept as `-v1`).
- Round 5: **Independent read of the artifact: concur.** Nothing is clipped at 390 px; the page means one thing and is calm; the box text is true in every case; §6c describes the pictures accurately; After is clearly better than Before. Cosmetic only: the "Ask the agent about this" link sits slightly indented on its own line inside the box at phone width.

## Evidence pointers

- Spec: `docs/specs/threadline-machine-local-pairing-policy.md` (converged, approved).
- Tests: 18 new files (16 unit, 1 integration, 1 e2e) plus the existing suites of every changed module.
