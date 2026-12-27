# Side-Effects Review — Group: a slow test run is not stopped as hung, and test cases that repeat another one go

**Version / slug:** `group-slow-is-not-hung-and-repeated-tests-go`

**Change class:** correction — corrects: observed: between 20 and 27 December 2026 the fixed limit of 60 minutes ended 6 of 61 checks of main, the last three of them slow and not hung; on 26 December 2026 a count found test cases that ran on a copy of the code, repeated another test or waited for real seconds — surface: the time limit of a test lane and our own test files

1. **Harm, one per member:** (1) A test lane is stopped after 60 minutes, whatever it is doing. On our own computer that ended 6 of 61 checks of main in a week. The last three were still finishing files; each threw away an hour of tests. (2) Some test cases repeat a check that another test already makes, and every landing pays for both.
2. **Smallest change:** (1) At the limit the program looks at when a test file or a single case last reported. If that was less than ten minutes ago, the lane gets ten minutes more and is asked again. If nothing moves, it is stopped as before. LIVE: on with the installation. (2) The repeated cases go; the test that covers each of them stays. A table in the record of the change names what still covers each removed case. LIVE: on with the next test run.
3. **Left out:** (1) The limits themselves, and the last limit of 120 minutes for the whole run. (2) Every test that alone guards data, money, access or messages, and every case for which no other test makes the same check.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A slow test run is not stopped as hung | group-slow-is-not-hung-and-repeated-tests-go.md | upgrades/side-effects/slow-is-not-hung-and-repeated-tests-go.eli16.md |
| Repeated tests go, part one | group-slow-is-not-hung-and-repeated-tests-go.md | upgrades/side-effects/slow-is-not-hung-and-repeated-tests-go.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a slow test lane finish and still stops one that hangs, and one takes out test cases that repeat another test, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the time limit a revert does. For the tests a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A lane in which one file hangs while others go on is ended later than before: ten minutes after the last other file. A removed case could have been the only one for a fault nobody thought of; the table names the cover of each.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** More time for a test gives no right. A test gives no right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The limit of the whole run still ends every lane, and a stopped run is still an error and never a pass. Tests decide nothing in the running program.
6. **External surfaces:** A lane at its limit may go on ten minutes at a time, never past the limit of the whole run; Fewer test cases run before a change lands.
7. **Multi-machine posture:** Each machine watches its own test process. Tests hold no state on a machine.
8. **Rollback cost:** revert the commit, or one member's files. A lane is stopped at its fixed limit again; nothing is stored. The removed cases come back; nothing is stored.

## Framework generality

The test runs do not depend on a framework. The removed cases do not depend on a framework.

## Self-action

unbounded-self-action: no job is added and nothing starts by itself; a lane that is still finishing files goes on ten minutes at a time, never past the limit of the whole run.

## Tests

- The time limit, on 27 December 2026: 2,944 of 2,944 cases pass on a machine of GitHub and 1,795 of 1,795 on a Mac, joined with main, none skipped. With the change taken out exactly the two planned cases fail.
- The repeated cases, on 27 December 2026: 468 of 468 cases pass on a machine of GitHub and 397 of 397 on a Mac, joined with main; the one test file that got seven checks back afterwards passes with 43 of 43.

## 6b. Operator-surface quality

The time limit has no screen. The tests have no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added: at its limit a lane may go on ten minutes at a time, never past the limit of the whole run. A lane at its limit is asked again every ten minutes, never past the limit of the whole run. No test starts anything outside its own run.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The limit was raised twice before; this change looks at whether the lane moves instead of taking a larger number. The cases that stay are the ones that were there before.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the time limit; one run for the repeated cases), every run completed; every point is answered in the member's record: One run on 27 December 2026, 113 standards, three possible findings, each answered in the record of the change, One run on 27 December 2026 over a wider version of the change, 113 standards, five possible findings; four were about a file that is no longer part of it, the fifth is answered.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A slow test run is not stopped as hung

### What this change holds

Harm. A test lane is stopped after 60 minutes, whatever it is doing. On the Studio that ended 6 of 61 checks of main in a week. The last three were still finishing files; each threw away an hour of tests.
Smallest change. At the limit the program looks at when a test file or a single case last reported. If that was less than ten minutes ago, the lane gets ten minutes more and is asked again. If nothing moves, it is stopped as before.
Left out. The limits themselves stay, and so does the last limit of 120 minutes for the whole run. No setting is added.

### Decision points

One: whether a lane at its limit goes on. It is decided by one time stamp the test process writes every few seconds. No stamp, or one that cannot be read, means stop, as before.

### Over-block and under-block

A lane in which one file hangs while others go on is ended later than before: ten minutes after the last other file. In exchange a lane that moves is lost only at the limit of the whole run.

### Failure modes

If the time stamp is missing or too large to read, the lane is stopped at its limit as today. If a lane never ends, the limit of the whole run ends it; the record then still names the lane's limit as the step.

### Self-action

A lane may go on ten minutes at a time, never past the limit of the whole run.

### Class-Closure Declaration

`unbounded-self-action`: guard, a lane that moves for 500 minutes is still ended by the limit of the whole run (tests/unit/localVerify/orchestrator.test.ts).

### Signal vs authority

Unchanged. A stopped run is still an error and never a pass.

### Multi-machine posture

machine-local BY DESIGN: each machine watches its own test process. The result travels as before.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** the notes on the limits since November and the setting for slow helper machines.
- **Found:** the limit was raised twice, from 45 to 60 minutes, each time after a run was lost near its end; a slow helper may have a larger fixed limit.
- **Differs:** no larger number; the program looks at whether the lane moves.

### Constitutional review

One run on 27 December 2026, 113 standards, three possible findings, each answered:

- **A missing or unreadable time stamp ends the lane.** True, and it is what happens today to every lane at its limit. The change can only give more time, never less. A stopped lane is an error that is repeated, never a failed or a passed test.
- **The numbers are chosen.** Ten minutes are eight times the slowest test file, 71 seconds. The 60 and the 120 minutes are older and stay; the 120 keep the machine free for the next change.
- **"No lane that moves is lost" was too much.** Right, and corrected: a lane that moves can still be ended by the limit of the whole run.

### Second-pass review

**simplestRobustRoute** Outcome: a slow check of main ends with a result. Failure prevented: an hour of tests thrown away shortly before the end. Simpler route: a limit of 90 minutes would also let a hung lane stand for 90 minutes, and would void all kept results. Guard: a lane that moves goes on, a quiet one is stopped, and the whole run keeps its limit.

**Reviewer:** No Security Stalls, who did not write it, read the whole change on 27 December 2026: CODE PASS on 5a527e0a. In the first version the extra time was not bounded by the limit of the whole run; it was repaired and read again.

## Member: Repeated tests go, part one

### What this change holds

Harm. Some test cases repeat a check that another test already makes, and every landing pays for both.
Smallest change. The repeated cases go; the test that covers each of them stays. 53 case titles go, 3 come in (a case with a list of inputs counts once). A table in the review file names what still covers each removed case.
Left out. No test that alone guards data, money, access or messages goes. Tests that were suspected and turned out to be needed stay as they were.

### Decision points

None. Tests decide nothing in the running program.

### Over-block and under-block

Named and accepted: a removed case could have been the only one for a fault nobody thought of. The table names the cover of each.

### Failure modes

A removed case could have been the only one for a fault nobody thought of. Every removed case was therefore compared with its cover by a second reader, and each group is one commit that can be taken back alone.

### What still covers each removed case

"In place" means: the same file now runs the real code, or one case holds the assertions of several.

| test file | cases out / in | what still covers it |
|---|---|---|
| e2e/compaction-recovery.test.ts | 2 / 0 | "committed plan file survives the recovery invocation (durability evidence)"; "handles the "autonomous session mid-plan" scenario without crashing" |
| e2e/converging-audit-precommit-report-backing.test.ts | 1 / 0 | "env UNSET: a timestamp-tagged + approved spec with NO report COMMITS cleanly (byte-identical to today)" |
| e2e/discovery-agent-integration.test.ts | 1 / 1 | In place. Collaborative case removed; supervised case kept, renamed 'reaches the LLM for supervised profile' and its always-true expect made exact (callCount is 1), since no other case covers supervised. Also: tests/e2e/discovery-evaluator.test.ts: "returns recommendation when LLM finds a match" |
| e2e/memory-exporter-lifecycle.test.ts | 2 / 0 | tests/integration/memory-exporter.test.ts: "respects minConfidence filter"; tests/integration/memory-exporter.test.ts: "respects custom agentName" |
| e2e/threadline/collaboration-surfacing-wiring.test.ts | 1 / 0 | tests/unit/CollaborationSurfacer.test.ts: "posts a parentless warranted first contact to the dedicated topic" |
| e2e/whatsapp-message-routing-e2e.test.ts | 4 / 0 | tests/unit/whatsapp-setup-issues.test.ts: "requestPairingCode is called in the QR event handler, NOT inside connection open"; tests/unit/whatsapp-setup-issues.test.ts: "uses _pairingCodeRequested flag to prevent duplicate requests"; tests/unit/whatsapp-setup-issues.test.ts: "resets _pairingCodeRequested on failure to allow retry"; "wireWhatsAppRouting calls whatsapp.onMessage"; "tags messages with [whatsapp:JID] format"; "installWhatsAppRelay writes to .instar/scripts/whatsapp-reply.sh"; tests/unit/launchd-restart-confirm.test.ts: "waits for the bootout and confirms the job runs instead of a fixed sleep"; tests/unit/systemd-killmode.test.ts: "`instar server restart` stops the server tmux session, not just the unit"; tests/e2e/whatsapp-full-stack-e2e.test.ts: "GET /whatsapp/status returns connected state"; tests/e2e/whatsapp-full-stack-e2e.test.ts: "GET /whatsapp/qr returns QR state" |
| unit/CoherenceGateHook.test.ts | 5 / 1 | In place. Five text cases removed; the builtinHooks one is replaced by a case that runs the flat-layout migration. Also: tests/unit/stop-hooks-block-exit0.test.ts: "migrate() rewrites both hooks with the exit-0 block over an old copy"; "generates a valid response-review.js hook"; tests/unit/stop-hooks-block-exit0.test.ts: "a failed review still blocks: the decision and reason are on stdout and the exit is 0"; tests/unit/autonomous-skill-deployment.test.ts: "registers the response review, claim intercept and scope checkpoint Stop hooks" |
| unit/IdentityRenderer.test.ts | 2 / 0 | "writes AGENT.md from CLAUDE.md content for legacy installs"; "re-renders an existing shadow when the relay block is missing and the caller asks for it" |
| unit/PostUpdateMigrator-changeClassProducers.test.ts | 1 / 0 | "upgrades stock copies (even ones carrying older markers) and is idempotent" |
| unit/PostUpdateMigrator-guardsCapabilitySection.test.ts | 1 / 0 | "migrated section is byte-identical to the generateClaudeMd (fresh init) section"; "adds the section when CLAUDE.md does not contain it" |
| unit/PostUpdateMigrator-layerBalance.test.ts | 1 / 0 | "the INSERT branch does not fire on a bare file (the full section add supplies the line instead)" |
| unit/PostUpdateMigrator-maturationBoardSection.test.ts | 1 / 0 | "adds the section once and is idempotent" |
| unit/PostUpdateMigrator-peerHomebaseRefresh.test.ts | 1 / 0 | "replaces a card that predates the §2.6 routing rule (binding decides) in place, once"; "replaces a §2.6 card (routing marker, no per-message judging) in place, once (§2.7)" |
| unit/PostUpdateMigrator-remoteCloseAwareness.test.ts | 1 / 0 | "migrated bullet is byte-identical to the generateClaudeMd (fresh init) bullet"; "adds the bullet when the pool section exists but the remote-close marker is missing" |
| unit/PostUpdateMigrator-threeStandardsReviewChecks.test.ts | 1 / 0 | "the spec-converge SKILL instructs the integration reviewer on Standard A (undefended machine-local = MATERIAL FINDING)"; "the integration-reviewer TEMPLATE carries both review-checks (the prompt actually spawned)" |
| unit/ResumeValidator.test.ts | 2 / 0 | tests/unit/bounded-judgment-input.test.ts: "writes the disclosure INTO the value, naming the direction of the loss"; "uses IntelligenceProvider.evaluate when evaluateFn not provided" |
| unit/TunnelManager.test.ts | 8 / 0 | tests/unit/tunnel-manager-rewrite.test.ts: "ignores a corrupted state file and starts fresh"; tests/unit/tunnel-manager-rewrite.test.ts: "persists the lifecycle snapshot to tunnel.json on success"; tests/unit/tunnel-manager-rewrite.test.ts: "start() returns the same URL on repeat calls while running"; tests/unit/tunnel-manager-rewrite.test.ts: "skips an unavailable provider and falls through to the next"; tests/unit/tunnel-manager-rewrite.test.ts: "rejects a provider whose URL does not pass /health and falls through"; tests/unit/tunnel-manager-rewrite.test.ts: "tears down the failed provider before trying the next"; tests/unit/tunnel-manager-rewrite.test.ts: "getExternalUrl returns the absolute URL when up, null when down" |
| unit/WizardCompleteness.test.ts | 7 / 0 | tests/unit/setup-wizard-completeness.test.ts: "setup-wizard SKILL.md exists"; tests/unit/setup-wizard-completeness.test.ts: "identity phase exists and comes before secret management"; tests/unit/setup-wizard-completeness.test.ts: "Messaging phase exists and comes after secret management"; tests/unit/Discovery.test.ts: "all 8 input combinations produce distinct scenarios"; tests/integration/discovery-pipeline.test.ts: "empty system produces fresh install context" |
| unit/autonomous-skill-deployment.test.ts | 0 / 1 | In place. Five text checks of the stop hook removed; one case added that reads the Stop hooks a real init wrote, because the removed init order text was the only sign of the claim-intercept registration. Also: tests/unit/autonomous-stop-hook-topic-keyed.test.ts: "mismatched session id with a LIVE recorded owner allows exit (no steal)"; tests/unit/autonomous-stop-hook-topic-keyed.test.ts: "expires a run whose millisecond timestamp is past its duration"; tests/unit/autonomous-stop-hook-completion-discipline.test.ts: "legacy promise path still works unchanged (blocks until the promise token appears)"; tests/unit/autonomous-stop-hook-completion-discipline.test.ts: "legacy promise exit still fires when the token appears (P13 allows)"; tests/unit/autonomous-stop-hook-topic-keyed.test.ts: "matching session id (no tmux) still BLOCKS" |
| unit/autonomous-stop-hook-notify.test.ts | 1 / 0 | "delivers the message to the report topic via telegram-reply.sh" |
| unit/autonomous-stop-hook-topic-keyed.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/bench-refresh-job-template.test.ts | 1 / 0 | "ships OFF by default — a bench run is cost-bearing, so it must be deliberate opt-in" |
| unit/benchmark-divergence-job-template.test.ts | 1 / 0 | "ships OFF by default (enabled:false fleet-wide — FD13; the rollout step enables it on the dev agent only)" |
| unit/bootstrap-file-threshold.test.ts | 3 / 0 | "threshold is set to 500 characters" |
| unit/codex-model-swap-wiring.test.ts | 1 / 0 | "returns the requested model unchanged for a non-codex framework" |
| unit/config-version.test.ts | 1 / 0 | tests/unit/stale-version-prevention.test.ts: "health endpoint does NOT read version from config directly" |
| unit/dashboard-initiativesTab.test.ts | 1 / 0 | "fetches both /initiatives and /initiatives/digest" |
| unit/dashboard-prPipelineTab.test.ts | 1 / 0 | "loadPrPipeline handles HTTP 404 with a phase=off placeholder" |
| unit/dashboard-remoteClose.test.ts | 1 / 0 | tests/unit/dashboard-sessionMachineBadge.test.ts: "remote rows are CLICKABLE → stream from the owning machine (Pool Dashboard Streaming §2.2); close button renders too" |

### Cases that came in with the repair of a real bug

Looked up case by case: the commit that first brought each removed case, and whether it names a repair. A case written for a real bug goes only if another test turns red for the same bug. Where that was not shown, the case is back in its file, word for word.

**Not dropped but moved: every check stands, with the same input, inside another case.**

- e2e/converging-audit-precommit-report-backing.test.ts: "Part D: the success diagnostic surfaces the cross-model-review value (observe-only)" -> in 'env UNSET: ... COMMITS cleanly'
- e2e/discovery-agent-integration.test.ts: "allows evaluation for supervised profile" -> renamed 'reaches the LLM for supervised profile', expect stronger
- unit/IdentityRenderer.test.ts: "does NOT append the relay block when option is false (back-compat)" -> in 're-renders an existing shadow when the relay block is missing...' (the `before` check, same input)

**Could never turn red, whatever happens to our code:**

- unit/bootstrap-file-threshold.test.ts: "messages at or below 500 chars stay inline". arithmetic on a local constant; reads no product code. `const threshold = 500;` is declared inside the case and no product file is read, so `expect(shortMessage.length > threshold).toBe(false)` is 500 > 500, fixed.
- unit/bootstrap-file-threshold.test.ts: "messages over 500 chars trigger file redirect". arithmetic on a local constant; reads no product code. `const threshold = 500;` is declared inside the case and no product file is read, so `expect(longMessage.length > threshold).toBe(true)` is 501 > 500, fixed.
- unit/bootstrap-file-threshold.test.ts: "typical CONTINUATION context (19KB) triggers file redirect". arithmetic on a local constant; reads no product code. `const threshold = 500;` is declared inside the case and no product file is read, so `expect(typicalBootstrap.length > threshold).toBe(true)` is 19000 > 500, fixed.

### Self-action

None.

### Class-Closure Declaration

`unbounded-self-action`: n/a, only tests change and no action is added.

### Signal vs authority

Unchanged. No check and no permission of the program changes; only tests.

### Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

### Team posture

There is no new permission.

### Rollback cost

Reinstall the previous version. Nothing is stored.

### Seen before

- **Searched:** open and landed changes that remove tests, and the reader notes of the second lane.
- **Found:** earlier single removals of copied tests; an earlier cut had once taken sign-in tests out by mistake, so each cover is named here.
- **Differs:** the covers are listed case by case.

### Constitutional review

One run on 27 December 2026 over a wider version of this change, 113 standards, five possible findings. Four of them were about a program file that is no longer part of it. The fifth asked for a true declaration on self-action: this change touches tests only and says so.

### Second-pass review

**simplestRobustRoute** Outcome: each fault is caught once, by a test of the real code. Failure prevented: a green copy beside broken code, and minutes of every landing spent on repetition. Simpler route: deleting without naming covers would be shorter and unsafe. Guard: the named covers stay in the full run.

**Reviewer:** A reader who had not written the change read every changed file against its old version. One missing check was named and added. PASS on 3ed86d98 on 27 December 2026.
A second reader then compared each removed case with the cover named for it. For seven cases of the setup guide the named cover did not check the same, so all seven are back, word for word (3e20fca3). Nothing else changed after the first reading.
