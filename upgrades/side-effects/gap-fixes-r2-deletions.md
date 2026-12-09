# Side-Effects Review — Gap fixes round 2, car A: delete seven switches, gates and relays that guard no real harm

**Version / slug:** `gap-fixes-r2-deletions`
**Date:** `2026-12-08`
**Author:** `echo (echo-gap-fixes-go-live)`
**Second-pass reviewer:** `echo-bugs-codex-sessions-refuse-agent-me (peer session), 8 Dec 2026 22:03 PT, CONCUR`
**Change class:** `correction — corrects: observed: switches and gates that do nothing or hold ordinary work and messages with no named real harm, a relay that sent a person a low-level terminal prompt, and an audit that sent job output off the machine — surface: commitmentCustodyTransfer, prGate.classClosure, the parallelDev enforce phase, the PromptGate relay, the responseReview enforce path, the apprenticeship stall gate and the Jev job-completion audit are deleted`

## Summary of the change
Round 2 of the gap-fixes sweep, deletion half (Chief of Staff approved the deletions at 21:30 and 21:45 PT, 8 Dec). Base origin/main 9652a7e03a, tree 893d2b386573cade9285461ddbe2348e2ef89cca (patches r2-delete + r2-delete-jev). KISS rule: each removed step named no real harm it prevents.
1. `multiMachine.sessionPool.commitmentCustodyTransfer`: no runtime code read the flag. Default block, type field, DEV_GATED_FEATURES row and coherence-manifest row deleted.
2. `prGate.classClosure`: the flag never reached CI. Config default, type and DARK_GATE_EXCLUSIONS row deleted. The enforcing exit in `class-closure-lint.mjs` and `lint-no-unregistered-self-action.js` is deleted, so both always exit 0 and still list findings.
3. `parallelDev.phase: 'enforce'`: removed from the type. No runtime code treated it differently from 'shadow' (server.ts and ParallelDevWiring only check `!== 'off'`). 'shadow' stays because session worktree isolation uses it.
4. `monitoring.promptGate` relay branch: the branch that sent low-level terminal prompts to a person on Telegram or Slack is deleted, with its settle module. A prompt that is not auto-approved or auto-dismissed is now only logged. `enabled` stays (it also gates auto-dismiss and safe-reject on fleet agents).
5. `responseReview` enforce path: the server always builds CoherenceGate observe-only and the canary battery's `isObserveOnly` is fixed true. The deterministic policy layer (PEL) still hard-blocks credential leaks. The fleet default was already `observeOnly: true`.
6. `apprenticeship.stallCoverageGate`: ApprenticeshipProgram never refuses on the stall matrix. The verdict comes back as a can-complete warning and the stallMatrix report, and the decision row is still written.
7. `intelligence.jevJobCompletionAudit`: the module (762 lines), its boot wiring, the scheduler capture calls, `POST /jev-audit/batch`, the `jev-completion-audit` built-in job, its config type and migrator default block, the CLAUDE.md card, the ladder row and the site pages are deleted. The spec gets a "Removed" note.

## Decision-point inventory
- Items 2, 5 and 6 each remove a point that could refuse or hold: CI class-closure exit, LLM response-review hold, apprenticeship 409. Nothing new decides.
- Item 4 removes a send to a person. No decision point added.

## 1. Over-block
None. Every change removes a block or a send; nothing new can refuse.

## 2. Under-block
- Response review (item 5): an agent that had set `responseReview.observeOnly: false` no longer has its messages held by the LLM reviewers. Credential leaks are still held by the PEL, which runs first and is unchanged. The LLM hold had zero graded outcomes and would have held about 35% of owner messages (g7-gates.md:12-15).
- Class closure (item 2): a hard structural class-closure finding no longer fails CI. It was never enforcing anywhere (the flag did not reach CI). Findings are still printed.
- Stall gate (item 6): a framework onboarding can complete with an incomplete stall matrix. Zero apprenticeship instances have ever run, and the verdict is still reported.
- Prompt relay (item 4): a blocking terminal prompt that the gate neither approves nor dismisses is no longer shown to a person. It is logged. The person was never the right one to answer it.

## 3. Level-of-abstraction fit
Each deletion is made where the switch lived. No new code paths. The response-review change is made at the one server seam that builds the gate, so the class and its tests are untouched.

## 4. Signal vs authority compliance
Authority removed, none added. Observe output that other readers use (decision log, /review/history, counterfactual review, canary battery, apprenticeship decision rows) is kept.

## 4b. Judgment-point check
No static heuristic added.

## 5. Interactions
- Existing config keys (`prGate.classClosure`, `sessionPool.commitmentCustodyTransfer`, `intelligence.jevJobCompletionAudit`, `responseReview.observeOnly: false`, `parallelDev.phase: "enforce"`) load fine. Config has no strict-key check. They are unread.
- The installed `jev-completion-audit` job is retired by InstallBuiltinJobs once its template is gone (moved to retired-defaults, `enabled: false`). It was dark by default.
- The job-manifest fields `completionAudit`, `declaredEffects` and `conditionalEffects` stay: the loader refuses unknown frontmatter keys, so removing them would stop existing jobs that declare them.
- `jobTranscriptEvidence.ts` stays (other code uses it). `readJobTranscriptEvidence` is unused outside its test and stays because the framework-name ratchet pins a count on that file.
- `.github/workflows/worktree-trailer-sig-check.yml` never read the parallelDev phase and is untouched.
- Tests: six Jev test files deleted. Class-closure integration tests now assert exit 0 even with a stale enforcing config on disk. Stall-gate integration and e2e tests assert 200 plus the named rule in warnings or decision rows. ParallelDevWiring asserts a stale 'enforce' still wires like 'shadow'. lint-dev-agent-dark-gate line map renumbered.
- Leftovers (none is one of the five harms), owner echo-gap-fixes-go-live:
  - commitmentCustodyTransfer: the feature-ladders.json row (disposition already retire) and spec prose remain. <!-- tracked: CMT-3418 -->
  - classClosure: the report-only lint, the declare script, the registry and the `prGate.classClosure` ladder row (move to disposition retire) remain. <!-- tracked: CMT-3418 -->
  - promptGate: the TelegramAdapter/SlackAdapter relayPrompt answer plumbing, the relaySettleMs/relayTimeoutSeconds types and the classify call spent on 'relay' remain. <!-- tracked: CMT-3418 -->
  - responseReview: CoherenceGate rows 4-15 and the capacity and external fail-closed holds are unreachable from the server, about 8 test files still build the class directly, and the ladder row's dryRunPath is inert. <!-- tracked: CMT-3418 -->
  - stallCoverageGate: ApprenticeshipStallGate still reads enabled/dryRun (its rows can say allow:false under a stale dryRun:false), and the guardManifest row, ladder row and class header prose remain. <!-- tracked: CMT-3418 -->
  - Jev: a deprecation pass for the job-manifest fields `completionAudit`, `declaredEffects`, `conditionalEffects`, and removal of `readJobTranscriptEvidence` with its ratchet count. <!-- tracked: CMT-3418 -->

## 6. External surfaces
- `POST /jev-audit/batch` is gone (404). Its only caller was the deleted built-in job.
- No more PromptGate relay messages on Telegram or Slack.
- When on, the Jev audit sent scrubbed job output to a third party (TypeSafe). That send is gone.
- CLAUDE.md awareness text updated for response review and the stall gate. The Jev card is no longer added by the migrator.

## 7. Multi-machine posture
machine-local BY DESIGN: every change is per-server code or config. Leftover local files (`.instar/jev-supervision-evidence/`, `logs/jev-job-completion-audit.jsonl`) stay git-ignored on each machine and are inert.

## 8. Rollback cost
Revert the commit. No data migration. A reverted build re-adds the Jev job template; the job was dark by default, so a retired copy changes nothing.

## Conclusion
Ship as an ordinary member. Net about -2,800 lines. Config after landing: none.

## Evidence pointers
- Findings: .instar/state/handoffs/gap-fixes-go-live/tonight-20261208/round2/r2-delete.md and r2-delete-jev.md (agent home), and the round 1 group files g1-commitments.md and g7-gates.md.
- Approvals: Chief of Staff, 21:30 and 21:45 PT, 8 Dec 2026.

## Second-pass review
**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me (a peer session, not a subagent of the author). Date: 8 Dec 2026, 22:03 PT. One round, harm-only, on tree 893d2b386573cade9285461ddbe2348e2ef89cca.
Verdict: CONCUR, no real harm. Every removal takes away a hold or a message, never a protection the five harms rely on: class-closure lint and stall-coverage gate become report-only; response review is pinned observe-only; the Jev audit (dark, observe-only), its config backfill and CLAUDE.md card go; commitmentCustodyTransfer goes (the duplicate keeps escalating instead of auto-closing, the safe side); a stale parallelDev 'enforce' still loads and runs as shadow. PromptGate: a prompt not auto-approved or auto-dismissed is now only logged, not sent to a person; the auto-reject of execution approvals and the PermissionPromptAutoResolver are unchanged, so nothing new gets approved.
- Leftover (not a harm): a session can sit at an unanswered terminal prompt longer, until stall triage handles it (a stall with a way back).
