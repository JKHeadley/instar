# Side-Effects Review — Local Approval Request Delivery

Version / slug: approval-request-delivery. Date:2026-11-22. Author: echo. Second-pass reviewer: n78_security_r1 (actual independent code/artifact review).

## Summary of the change

The exact original nested GitHub fetch_pr name is classified as read by one source table reused for generated-hook and fallback fast paths. The local governed approval path writes requests before physical cards, verifies actual current owner chat/app surfaces before reporting waiting, uses a protected owner-decision Telegram sender and emits typed truthful failures through the route/hook. Authenticated acceptance replaces mismatching previous-account evidence. One shared initializer is used by production and lifecycle fixtures. Existing forwarding is untouched. No new grants, retry controller, coordination lane, deadline or custody mechanism.

## Decision-point inventory

Modify exact read classification, local proposal ordering and presentation, notification producer, current-account acceptance binding and generated-hook output. Pass through existing trust admission, proof/receipt validation, dispatch and app presence authority. Add safe local refusal observation; it never admits an operation.

## 1. Over-block

Anchorless duplicates and unsupported old ask responses refuse without claiming the owner was asked. This may block a genuinely delivered old remote card until actual approval is consumed; the Chief explicitly narrowed distributed changes out of this repair. No automated resend or invented proof resolves that uncertainty. Current owner or acceptance changes can make an old card unconfirmed. These are explicit presentation limits, not permission withdrawal.

## 2. Under-block

Physical sends and storage are not atomic. The hook timeout can expire while the server still awaits a platform acknowledgement; it refuses and no automatic tool admission follows. Existing shared acceptance concurrency and cross-machine history gaps remain, explicitly authorized as recorded distributed work. No global delivery-once or fleet-wide truth guarantee is claimed. Controlled tests are not live owner proof.

## 3. Level-of-abstraction fit

Effect contracts describe physical operations in the existing table. Admission and receipt owners retain sole execution authority. AccountPathService owns actual local request/surface evidence; the route and canonical hook project that finite evidence without inventing permission. Protected messaging uses the existing NotificationSelectivityGate owner-decision capability, not a generic quiet bypass.

## 4. Signal vs authority compliance

Reference docs/signal-vs-authority.md. Local delivery/status fields are observations consumed to avoid misleading wait claims. Structural version/status/surface validation is an enumerable output contract, never permission. Exact raw read matching describes an evidenced read contract, not heuristic inference from user intent. Existing deterministic trust policy remains authority. No new brittle intent filter or competing-signals judgment point is added.

## 4b. Judgment-point check

No new static heuristic at a competing-signals point. Existing capacity/expiry/timeouts remain policy; missing delivery evidence is explicitly unknown. Hardcoded effect name is finite known contract, not a connector exemption.

## 5. Interactions

Card storage moves before accepted-chat delivery. Old post-send card anchor remains required for reply approval. Current accepted devices remain available even after chat failure; final presentation rechecks request liveness. The acceptance-sent marker uses already-known accountId, legacy unbound markers do not prove current-owner delivery. Current owner's exact authenticated acceptance replaces wrong-account acceptance only after durable success. Hook8second abort stays active through JSON body before installed12second handler kill. Existing holder forwarding remains unchanged, including its limitations. Refusal tracing may fail when disk is unavailable; that returns block with truthful trace-unavailable text.

## 6. External surfaces

Asking sessions receive versioned actionable approval evidence or a plain local refusal, with no newly serialized code or internal requestId. Internal service results retain existing code-bearing lookup semantics for owner proof; new presentation does not expose them. Dedicated Telegram sender addresses configured owner only; ordinary direct reports remain quiet. No real owner card is sent by build fixtures.

## 6b. Operator-surface quality

Agent proposes, operator approves: the server constructs the exact change card and only an actual authenticated owner receipt or accepted-device proof authorizes it. The operator never authors authority JSON. Current-owner acceptance is a real exact authenticated receipt, never inferred from config. Existing phone-completable chat/app actions remain the primary approval surfaces; no new approval page or layout is added. Human-facing refusal sentences lead with the actual delivery result and omit internal identifiers. The existing approve code is actionable support on the card, not a UUID headline. No destructive button or markup changes are made, so phone-width layout remains the existing card/app renderer; this review does not claim a new screenshot-based UI validation.

## 6c. Delight the user

`approvalPresentation.ts` is named like a screen file, but it draws nothing a person sees. It builds the short result that the operations gate hands back to the asking agent session (ask or block, a fixed status, a one-line reason), and its only change in this pull request bounds the refusal trace file at 1 MiB with one `.1` copy. The owner's approval card, the Instar app's "Changes to approve" screen, the Telegram card and every dashboard page keep their current layout and wording.

- Screenshots: no visible change — the file only shapes the asking agent's gate result and caps the refusal log's size; no screen, card or page a person sees is drawn or reworded by this change.

## 7. Multi-machine posture

Existing request/acceptance records remain unified via trust-journey committed replication. No machine-local permission state is introduced. Per Chief827882b3, the repair guarantees only local handling/delivery; successor, remote forwarding and shared-prerequisite recovery remain recorded beside trust source-head gap7196f945. No credential copying, URL generation or distributed guarantee is added.

## 8. Rollback cost

Normal release revert restores old read misclassification and misleading waits. No grant migration/deletion or custody schema needs reversal. AccountId is already a known reader field. Older hooks/servers do not provide new output corroboration. Verify actual updated installs before making availability claims.

## Amendment, 3 December 2026 (rebuilt on current main)

The branch is merged with main 79f16491, and the Chief of Staff's two additions (97f33cbd) are built. Answers to the eight questions for what changed:

- **Over-block:** at the gate, a request on a machine whose app approvals are still in setup is now refused (with the setup instruction) rather than reported as waiting; the request is still saved. With the server unreachable, the hook now refuses the GitHub pull-request read like any other call, because the offline read list is gone (main keeps it empty and classifies reads on the server through its verb rules, #3700). With the server up, every form of `fetch_pr` is a read and opens no request.
- **Under-block:** none added. The raising session is a label and gates nothing; a missing or failed origin record changes no decision.
- **Level of abstraction:** read classification stays where main put it, the server's verb rules. The origin is stored in the trust journal next to the request, as its own record type.
- **Signal versus authority:** `raisedBy` is caller-supplied evidence only. It is never consulted by admission, delivery, caps or approval.
- **Interactions:** a device-route request now counts toward the three-request allowance only while an accepted device can show it, and never takes a chat undelivered place; setup-state device requests have their own bound of three, and a unit test proves the fourth is refused. The device lookup is read once before the flush and passed into `sendCard`, so the reservation check and the reservation run with no await between them (no duplicate card on a repeated acceptance). The presentation recheck runs only on the gate's `proposeForAdmission`; `propose` keeps main's answers for the app setup flow, `POST /trust/requests` and the board-policy ask. At the gate a setup-state request is a plain refusal that keeps main's setup instruction as its reason. A device answer is claimed only for a device-route request. Main's integration tests that expected a wait for an unreachable owner were updated to the refusal. The route output still carries no request id or code.
- **External surfaces:** a new trust record type, `request-origin`. Older readers ignore an unknown record type (as with `request-carrier`). It is not a field on the request record, because the reader rule treats a record with an unknown field as absent for permission, which would hide every new request from an older machine in the same pool.
- **Multi-machine posture:** unified, through the existing replicated trust journal. First record per request wins, so a duplicate raise from another session or machine never overwrites it.
- **Rollback:** revert the merge commit's additions; `request-origin` records left behind are ignored by any build without the case.

## Verification

Final source build exited0. All55 actual lint checks passed before the final small reason/fixture corrections; normal commit gates recheck final staged bytes. Final exact ea180774 changed-file batch passed16 unit,10 HTTP and6 lifecycle tests with zero failures under actual normal admissions. Previous unchanged-file cohorts and two captured fixture/assertion failures remain separate evidence; no whole-suite pass on the final head is claimed. The supported current-dist test-as-self --no-roundtrip smoke passed, CLIexit0, and independent checks found no target PID or listener. After privately preserving its report/logs, SafeFsExecutor removed only the exact guarded throwaway home; absence verified. Complete normal LocalVerify remains required after draft push. Controlled platform callbacks and no-bot startup do not prove live Telegram or Slack delivery.

## Independent second-pass review

Actual review raised one stale-request race across awaited device lookup. The code now re-reads live status, pending consumption and expiry after the lookup, with a controlled regression. Reviewer returned Concur after inspecting the correction; no test or live pass was claimed.

## Class-Closure Declaration (display-only mirror)

The change is one local request-driven delivery/presentation action, not a self-triggered controller. The unbounded-self-action class will carry a negative n/a declaration in the supported trace host: no loop, autonomous retries, schedule or recovery re-drive is introduced. The defect is ordinary source/hook outcome reporting, not a prompt output/parser contract or injection finding; no protected class-registry semantics are changed.

## Conclusion

The independent code review concurred after the request-status recheck correction and final local refusal/fixture amendments. The focused local behavior and throwaway startup checks are green. This is ready for a draft pull request and complete normal LocalVerify, not a live-deployment claim. Distributed forwarding, successor and shared prerequisite recovery remain explicitly outside Chief827882b3 scope and recorded in the failed design report.

## Evidence pointers

Final focused result: .instar/recovery/n78/n78-local-final-result.json (runtime evidence, not a shipped source file). Actual test files: tests/unit/approval-request-delivery.test.ts, tests/integration/trust-governed-effects-routes.test.ts, tests/e2e/approval-request-delivery-lifecycle.test.ts. Earlier failure stdout retained privately under .instar/recovery/n78. Startup report/teardown proof: .instar/recovery/n78/startup/. Normal full verification must bind the eventual pushed head.

## Review follow-up (2026-12-03, before the first push)

A fresh reviewer concurred on the earlier tree with three minor notes; two are fixed here:
- The refusal trace is now bounded as the spec says: past 1 MiB, `logs/approval-refusals.jsonl` moves to `.1` (one older copy is kept) and a new file starts. Unit test added.
- Only refusals are traced, as the spec says ("before local approval refusal returns"). A real wait (`ask` with an actionable approval) no longer writes the trace, so a failed trace write can no longer turn a real wait into a refusal. The two tests that read the trace after a wait now accept an absent file and still check that no approval code appears.
- Not changed: the hook embeds `isActionableApproval.toString()`. Only an istanbul coverage build would alter that text; this repository uses vitest's default v8 coverage, which leaves it intact.
