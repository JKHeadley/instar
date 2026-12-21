# Side-Effects Review — green-pr-automerge-fleet-default

**Change class:** capability — ladder: entry: monitoring.greenPrAutoMerge

**Governing spec:** docs/specs/green-pr-automerge-fleet-rung.md (this change's amendment; ELI16
companion green-pr-automerge-fleet-rung.eli16.md; convergence report
docs/specs/reports/green-pr-automerge-fleet-rung-convergence.md). It amends
docs/specs/green-pr-automerge-enforcement.md (converged 2026-06-13, approved 2026-06-12; that approval is
kept on the parent as history). The parent allows the operator token only in "the single-dev-agent phase"
and needs a scoped GitHub App "before any second agent is armed"; this change enforces that in code (item 6).

**Change:** maturation fleet rung for `monitoring.greenPrAutoMerge` (briefs
docs/research/feature-maturation/briefs/2026-12-16-greenprautomerge-fleet.md and 2026-12-18-greenprautomerge-fleet.md;
commitment CMT-5089).
(1) ConfigDefaults `enabled: true`; the entry leaves DARK_GATE_EXCLUSIONS and the dark-gate golden list.
(2) The harm metric becomes the rollback signal: a `merged-at-unexpected-head` event sets the absorbing
rollback latch (new optional dep `haltMerging`, wired to `GuardLatchStore.set('rollback')`) once per
pass, disarms the other armed PRs on the tick's own state, and ends the tick (`disabled:rollback`) before
discovery, so nothing else is armed or merged in that pass.
(3) Guard posture: the watcher registers a runtime (`guardStatus()`) wherever it is BUILT, so a built
watcher that did not start, or stopped itself after a failed halt, reads `off-runtime-divergent`; manifest
`defaultEnabled: true`, `expectRuntime: false` (it was `true` with no registration, so Echo already read
`missing`, checked live 2026-12-16; a fleet default would have spread that phantom row to every agent).
(4) Boot: `greenPrBootDecision` builds the watcher only on THE single development agent
(`developmentAgent` and the resolved namespace equal to `GREEN_PR_OPERATOR_TOKEN_AGENT`, 'echo') with an
instar checkout; a second development agent gets `not-authorized-agent`.
`greenPrStartOutcome` decides whether a built watcher starts and which boot line it prints: a
development agent whose only configuration issue is an empty `expectedGhLogin` logs a dim "not armed"
line instead of the red "configuration invalid". `greenPrInertLine` names why a watcher was not built.
All three live in greenPrAutomergeWiring.ts; `startServer` only calls them (server.ts is at the
TypeScript control-flow limit).
(5) Migration parity: no migration code. An agent with no saved `enabled` gets `true` from the
existing add-missing defaults on update. A saved value is never changed: a saved `false` cannot be told
apart from an owner's deliberate off (a missing login proves nothing, and a login added later would turn
a silent flip into live merging), so it is kept.
(6) Awareness entry, CapabilityIndex text and the migrator's CLAUDE.md section wording. An agent whose
section is current in every other respect gets only its opening sentence rewritten in place (the old
"Off fleet-wide" sentence becomes the new one); nothing else in the file is touched, and a hand-edited
sentence is left alone and reported. A whole-section replace is not used for this case: when the section
is last in the file its pattern runs to the end and would drop lines after it, both a line appended
earlier in the same run (the single-entry provision line) and the owner's own (Ladder Operations
reproduced that on draft4 485b5fa4, d0d5f034). Unit cases in PostUpdateMigrator-mergeRunnerAutoArm:
section last, provision line appended in the same run and an owner line after it, all kept, and a
second pass changes nothing; a hand-edited sentence is left alone. Agents older than the stop-release
marker still take the existing whole-section replace, unchanged from main.
(7) Halt hardening from the spec review: the latch store logs a failed disk write instead of
throwing, so it now remembers whether its last write was saved (`lastWriteSaved()`) and the production
`haltMerging` throws when it was not; a throwing halt fails closed in process (every tick
entry, the handoff wait and a last check before any merge or arm); an arm that completes after a stop
is disarmed at once; a dry-run watcher writes no stop; the alert names PRs it could not disarm and says
when the stop could not be saved.

**Tier and proportion:** Tier 2, governed by the amendment spec above (converged in 6 of 6 rounds,
approved by echo under Rule 82: no constitution or CODEOWNERS path). Ladder Operations (2026-12-18)
judged that a fleet default for an authority that merges, and its handling of saved opt-outs, warrant
Tier 2; attempt 1's Tier 1 declaration is withdrawn. Size: 24 files:
10 source files (the awareness entry included), 7 test files, 7 record files (spec, overview, convergence
report, side-effects pair, group record, release note). Effort: one non-author round on 2026-12-16, two Ladder Operations
handbacks on 2026-12-18, six spec review rounds (internal + Codex + Standards-Conformance Gate each),
and targeted non-author reads of the start wiring and the late-arm disarm. Six rounds is high for a
default flip; the rounds kept finding real behaviour around merge authority (pin, fail-closed halt,
races), not wording.

1. **Over-block:** the new halt stops ALL merging on the first unexpected-head merge, including merges
   that would have been fine. Intended: both promoting reviews named it as the stop condition, it would
   have fired 0 times in 32,658 checks (ladder reading 2026-12-18), and the operator's PIN reopens it.
   A merge whose GitHub record lacks both `autoMergeRequest.expectedHeadOid` and `headRefOid` reads as
   unexpected (finalHead null) and halts: the fail-safe direction for an authority that merges.
   Keeping every saved `false` means an agent whose `false` is only an old default stays off until its
   operator turns it on; that agent is not a development agent with a login, so it would merge nothing
   either way.
2. **Under-block:** the halt is post-hoc (the merge already happened); prevention is still safe-merge's
   head pin and GitHub's expectedHeadOid. If `haltMerging` throws, the event is audited (`halt-failed`)
   and surfaced, and the watcher fails closed: it stops its own tick loop, every later tick in that
   process (manual /tick and the local-verify handoff included) returns `disabled:halt-failed`, a
   handoff tick re-checks after its in-flight wait, and every merge attempt re-checks the fence and the
   latch gate right before the merge step. Its guard row reads `off-runtime-divergent` until a restart;
   the attention line says the stop could not be written and asks for it to be set by hand. A disarm
   that fails is named in the stop's attention line (no tick re-reads it while stopped).
   An unarmed checkout agent is not watched at all (no tick), which is the point.
3. **Level-of-abstraction fit:** the halt uses the existing rollback latch, the same authority the
   manual stop route sets, effective on the machine that set it; no parallel mechanism. Arming stays where it was
   (expectedGhLogin per agent). The default reaches existing agents through the existing add-missing
   defaults, not a new migration.
4. **Signal vs authority:** the detector is exact (final head vs armed head, both from GitHub), not a
   heuristic; its only new authority is to STOP merging, the safe direction, reversible by PIN. The
   default flip adds no authority because arming still needs the per-agent login on the single pinned
   development agent. The pin is a configuration guard (the agent's own config names it); the floor is
   GitHub, which refuses a merge from any credential without merge rights on the repository.
5. **Interactions:** reconcileArmed now skips an episode a halt in the same pass already disarmed, so
   a disarmed PR is not re-read as a second unexpected merge; a failed disarm keeps the episode armed
   (watched as before) and cannot set a second latch in that pass. The tick's own save persists the
   disarmed fields; no second load/save races it (disarmAllArmed is not called from the tick). The
   rollback route, PIN enable, the latch's journal write and the agent-stop surfacer are unchanged;
   an automatic halt is operator-class (no agent origin), so only the PIN releases it. The local-verify
   status mirror reads the same `expectedGhLogin`; a non-development agent that sets it for the mirror
   gets no watcher (greenPrBootDecision).
6. **External surfaces:** the fleet config default changes for new agents and for existing agents with
   no saved value; plain installs and non-development agents stay inert (no watcher, routes 503 as
   before). No scoped GitHub App credential exists (checked src/core/githubRuntime.ts), so this change
   does not cross the spec's precondition: the watcher is built only on the single pinned development
   agent. A non-development agent, or a second development agent, that an
   operator armed by hand (on, login set) loses its watcher with this release; the boot log says so in
   one dim line and the release note names it.
7. **Multi-machine posture:** a stop holds on the machine that set it. It is written to the replicated
   journal, but no machine reads its peers' stops yet (`readPeerLatches: () => []` in server.ts, the same
   on main before this change and true of the manual stop too), so a machine that takes over the lease is
   not stopped. The alert says so. Not wired here: stops recorded in the past on other machines could then
   start blocking merges. The guard runtime is proxied-on-read: each
   server registers the watcher it built, and `GET /guards?scope=pool` is the merged read. Defaults apply
   per machine on update (parent R7 per-machine arming). Non-built agents read `on-unverified` with
   `runtimeReason: not-instrumented`; agents that kept a saved false read `off`, `diverged-from-default`.
8. **Rollback cost:** per agent `monitoring.greenPrAutoMerge.enabled: false` (never changed by a later
   update), or the rollback stop. Whole change: NOT a plain revert. A revert would remove the
   single-agent boot rule while the `true` the default wrote stays on disk, so any agent with a checkout
   and a login could start merging. Roll back with a forward change that sets the default to false and
   keeps greenPrBootDecision. Installing an earlier release on an agent with a login set: set its
   `enabled: false` first (the earlier code has no boot rule).

## UX Impact

The only user-visible surface is the server boot log. On a development agent that is not armed it
prints a dim "not armed" line instead of the red "configuration invalid" line; on any other agent with
a checkout it prints the "only on the single development agent" line. server.ts now reads those lines through
`wiring.greenPrStartOutcome(greenPrAutoMerger)` and `wiring.greenPrInertLine(gpBoot)`. No route,
message or dashboard text changes; the status route still answers 503 where no watcher is built.

## Seen before

Searched: merged-at-unexpected-head, haltMerging, greenPrAutoMerge fleet, deliberate-fleet-default (upgrades/side-effects, docs/specs, PR titles).
Found: 2026-06-13 #1131 retired the deliberate-fleet-default catch-all and put this switch on the action-bearing dark list; docs/specs/mergerunner-auto-arm-handoff.md made `merged-at-unexpected-head` an audited signal with one attention line and no halt. 2026-12-16 attempt 1 of this change (staged, never committed). 2026-12-18 Ladder Operations returned draft 1fa526a8: its one-time flip of a saved false could not tell an old default from a deliberate off.
Differs: this takes the switch off the dark list at the fleet rung, turns that signal into the automatic stop both promoting reviews asked for, and never changes a saved value; arming stays per development agent.

## Verification and review

**First non-author review (reviewer subagent, 2026-12-16 11:50 PT):** Concern raised, three items, all
fixed: (1) the halt did not end the tick, so the same tick could still arm or merge another PR;
reconcileArmed now returns whether it halted and the tick saves and returns `disabled:rollback` (unit case
with an eligible candidate plus its control). (2) the change-class line had "Change class:" doubled;
fixed. (3) the spec's GitHub App precondition covers any fleet promotion beyond the dev agent, and a login
set for the status mirror would have armed merging; now enforced by greenPrBootDecision, with unit and e2e
cases. Minor notes taken: the misplaced disarmAllArmed doc comment was moved back; an armed agent may read
`on-stale` for its first 10 minutes after a cold start with no saved tick (better than the old permanent
`missing`).

**Ladder Operations handback (2026-12-18, message 4b8f7328):** (1) the one-time flip of a saved false
without a login removed; the real config migration is now tested for a saved false kept with and without
a login, after a login is added later, and through repeat migrations. (2) the size line above now counts
the real 17 files. (3) Tier 2 with the governing spec. (4) the start wiring moved out of startServer got a
second non-author read (below). (5) the push-rule set (tests/rule-tests.json, 12 files) is listed with the
six feature tests for the booked run.

**Second non-author read (reviewer subagent, 2026-12-18 ~11:44 PT, start wiring + migration, read only):**
Concur, no blocking defect. The start rule, the narrowing of the boot decision, the picocolors level and the
field types check out; nothing in src assigns `greenPrAutoMerge.enabled`, so a saved false survives every listed
case. Three minor notes: (1) a hand-armed non-development agent loses its watcher silently: now named in item 6
and the release note; (2) a new or long-down development agent reads `on-stale` until its first tick: already
noted above, accepted; (3) the automatic stop carries no origin: checked GuardLatchStore.ts 243-244, a missing
origin reads as operator-class, so only the PIN clears it, as item 5 states.

**Spec convergence (2026-12-18):** the amendment spec went through review rounds with an internal
non-author reviewer, Codex (GPT, direct `codex exec`; the reviewer module misreported a 6-second failure as
a timeout) and the Standards-Conformance Gate over the whole text each round. Round findings and what
changed are in the convergence report; the code changes they produced are the single-agent pin, the
guard runtime registered at build, and the fail-closed halt.

**Targeted non-author read of the late-arm disarm (reviewer subagent, 2026-12-18 ~12:08 PT, read only):**
OK, no defect: the disarm runs only on an `armed` outcome after the bookkeeping, the caller saves the
state, `settle` is still returned, a throwing gate read counts as stopped. Its two weak assertions were
tightened and the failed-disarm branch got its own unit case.

**Correction after convergence (2026-12-20):** a non-author review of the group record (reviewer subagent)
found two claims here and in the spec that the source contradicts; both were checked in the source and fixed.
(1) A failed disk write never reached the fail-closed path, because the latch store swallows it; the unit
test passed only because its fake threw. Now the production seam throws, with tests on the real store and a
real disk. (2) A stop was said to apply on every machine; it does not (item 7), and the spec, overviews,
release note, awareness entry and alert now say so. The manual stop route still answers success when its
own disk write fails, as on main; not changed here. Older wording on main that
also says pool-wide is left as it is and disclosed here: the migrator's CLAUDE.md section, the comment above
the rollback route, and the GuardLatchStore header.

**Non-author read of that correction (reviewer subagent, 2026-12-20, read only):** code and tests sound, no new
way to merge behind a stop; four false sentences, all fixed. Notes: after a failed save, the PIN route answers
enabled while the process stays fenced until restart; a later good write also saves the earlier stop, so a
restart then stays stopped although the alert said merging would resume (the safe direction).

Tests: none run on any machine yet for this revision; they run only in the pipeline's booked turn.
