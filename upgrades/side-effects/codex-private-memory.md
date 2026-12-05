# Side-Effects Review — Codex Private Conversations

**Version / slug:** codex-private-memory
**Date:** 2026-12-02
**Author:** Echo / Easy Setup
**Second-pass reviewer:** Independent artifact review concurs with the corrected source-evidence and release-limit descriptions. Identity and Engine source/guard concurrence reaches 295e2777; this supplies no native or release approval.

## Summary of the change

Tier 3: privacy, credential and durable delivery boundaries. Codex member conversations gain an isolated Linux serving runtime, framework-specific readiness and a fixed-destination reply broker. Existing audience resolution, grants and channel authorization remain authoritative. The Chief authorized six ordinary design rounds, one bounded recovery reopening as round seven, and one additional bounded single-host design round as round eight. Design, source and guard review converged through 295e2777. At this observation the change spans 95 files, 11,362 added lines and 788 removed lines; refresh these counts before commit. Two historical prechecks failed on source issues, and no new full precheck has yet run. There have been zero commits, pushes or pull requests. The isolation, custody and signer-compatible topology defects explain the review effort. <!-- tracked: ACT-1767 -->

**Change class:** correction — corrects: observed: Codex privacy readiness accepts a Claude version probe without a scoped Codex runtime — surface: private member admission and replies on Codex agents.

## Decision-point inventory

The signer-compatible custody correction adds an explicit single-host provisioning boundary. Its immutable seal and separate expected-generation pin share a cross-process exclusion with identity, registry, pairing, lease, pool, graph and conflicting configuration publication. Ordinary boot does not establish authority. Existing ordinary queues are inspected read-only; retained scoped rows and handoff intents refuse a guessed fresh generation. Sessions and canonical inputs capture the generation, and current generation is required at preparation, submission and the real reply append. Peer enrollment is deliberately unavailable while sealed. Automatic update application must remain disabled for the pinned candidate. Generic writers protect the seal, pin, exclusion and graph-start reservation.

Rollback cannot remove the seal or silently start an older binary that ignores it. Withdraw member admission and stop native sessions first, preserve original inputs and receipts, then use an explicitly reviewed recovery or candidate replacement. There is no automatic unseal or cross-host continuity claim. Deliberate deletion by a trusted host administrator is outside this guarantee. Focused synthetic tests for this boundary now pass across the combined receipts below. Native proof remains blocked, and the full required suite remains outstanding. <!-- tracked: ACT-1767 -->

- Effective-framework readiness — modify: Claude proof no longer certifies Codex.
- Account, platform, executable and native policy — add: unknown or unsupported startup evidence refuses before authenticated serving.
- Audience and grant authorization — pass-through: existing guards run before private input custody and fixed-target delivery.
- Native tool and filesystem authority — add: explicit profile and capability catalogs, with model-directed networking disabled.
- Input custody and reply retry — add: durable publication, immutable native events and private pre-send evidence; ambiguous work never automatically replays.
- Resource capacity — add: bounded pending input and complete serialized representations; full capacity returns backpressure and preserves existing custody.

## 1. Over-block

Mac, managed Linux, unknown account metadata, unsupported protocol versions and unreviewed tools cannot enter this initial Codex lane. They previously had no working Codex member confinement; this does not remove a demonstrated member capability. An otherwise eligible personal account may refuse when the usage endpoint omits its account ID or is unavailable. The diagnostic must describe unavailable proof, not blame the owner or call the account ineligible. Four queued inputs and finite text/control-frame capacities can reject legitimate bursts; upstream retains custody and operational evidence must establish suitability before release.

Sealed mode deliberately refuses peer enrollment, conflicting identity and registry changes, remote leases, pool or graph activation, and incompatible configuration publication. First provisioning refuses retained native rows or handoff intents rather than guessing their generation. An incomplete seal/pin pair refuses admission and peer-authority writes. These restrictions affect legitimate maintenance and recovery; there is no unseal command. Ordinary message monitoring retains its existing authorization and transports independently of private admission. Current focused guard execution passes; that does not establish actual Linux enforcement. <!-- tracked: ACT-1767 -->

## 2. Under-block

Source and fake tests cannot prove the kernel, native file tools, process descriptors, tool catalogs or provider startup ordering. Real Linux serving denial and authorized reply remain release gates. Host administrators and enterprise policy owners remain trusted; this release does not claim confinement against root. An account metadata lookup proves only account binding. A stable canonical-input reservation fences a different native final item after an unknown outcome. Transport deduplication does not substitute for semantic reconciliation of a person's genuinely new request.

## 3. Level-of-abstraction fit

Existing MemoryPrivacy owns audience/grants, SessionManager owns launch and ingress, and existing channel routes own current delivery authorization. The new runtime enforces the native process boundary; its private broker owns the narrow network authority. The generic PathAllowlist data generator alone does not enforce a launch. No parallel owner-role or channel trust system is introduced. The existing FULL-sync pending-inbound store owns original scoped input and pre-effect intent custody; the existing Never-Silent consumer supplies startup inventory, claims and cadence. Private runtime files supply evidence rather than a competing recovery authority.

## 4. Signal vs authority compliance

Required reference: [signal-vs-authority.md](../../docs/signal-vs-authority.md). Version strings and host/account probes are evidence inputs, never sufficient authority to open sharing. Exact account bindings, finite protocol adapters, filesystem grants and current audience checks are deterministic invariants protecting irreversible disclosure. Unknown evidence remains unavailable rather than becoming a confidence score. Runtime capacities are availability choices, not user legitimacy detectors.

## 4b. Judgment-point check

No new static heuristic chooses between competing ownership or relationship signals. Existing authorities supply that decision. The spec classifies exact privacy floors separately from resource judgment candidates. An operator may revise capacities with measured fixture/load evidence and implementation review while preserving custody and refusal on incomplete proof. No arbitrary turn/session lifetime or cumulative discarded-diagnostic cutoff remains.

## 5. Interactions

Readiness feeds the same Team switch and inbound tracker as real session planning. Pinned account pools return no candidates until their resolver is ready; they cannot accidentally fall back to the ambient login. Bootstrap reshaping occurs before scoped launch and reuse so wider owner restoration text does not enter member context. Structured input bypasses the ordinary Codex composer only after current audience/InputGuard checks. Session roots are allocated under durable agent state/codex-memory-sessions, not os.tmpdir. Newly created directory chains are synced before custody. Cleanup retains pending input, work and immutable native events and removes staged access auth; cleanup failure is separate. Private pre-send text and outcomes live separately under state/codex-memory-deliveries, keyed by stable audience/destination/delivery ID, and survive new work/home paths or removal of model-visible queue/receipt files. Explicit evidence cleanup follows resolved custody; no automatic retention expiry is implemented. Native controller failure stops its owned process; it does not restart or replay work autonomously. A separate verified-process heartbeat avoids false unavailability during control RPC waits.

## 6. External surfaces

Readiness and diagnostics now name the configured framework. A bounded read to the fixed official account-usage endpoint precedes authenticated Codex startup; no refresh authority, redirects, custom provider destination or Keychain export is added. Model tools have no network send authority. The trusted controller alone publishes the verified native final answer for the exact current input, thread, turn and item through its private broker capability. Model-writable files, wrappers and visible identifiers cannot send. Persistent audience notes survive session retirement. Private queue, attempt, outcome and recovery records contain conversation text and must remain outside model-readable scopes. No stable npm publication, phone enrollment or owner assignment occurs through this change.

## 7. Multi-machine posture

Audience, grant and routing reuse unified pool mechanisms. Kernel/executable proof is hardware-local. Source account and refresh authority remain in the selected physical account home; a temporary access-only credential copy is staged in that host's private session harness and removed at retirement. Destination hosts must prove their own capability. Pending private runtime work cannot silently migrate or replay on a topic transfer. Cross-host unresolved-work reconciliation and off-host backup/total-loss restore are explicitly unproved and must be exercised before claiming seamless recovery. First admission requires explicit provisioning of the sealed single-host generation with real local signing identity and no verified peers; pooled or unknown topology remains refused until durable custody handoff is proved. A current owner epoch alone cannot clear old-host effects. No new public URL or additional independent notice sender is introduced.

## 8. Rollback cost

Stop new scoped admission and retire the affected native threads. Preserve the seal, separate generation pin and custody evidence. Replace the candidate only through an explicitly reviewed recovery or compatible candidate path that continues enforcing the seal; do not start older code that ignores it or remove authority files to restore apparent availability. Return honest Codex unavailability; never disable privacy to keep members running. Preserve audience notes, pending input, native events and unknown delivery/attempt evidence. Do not delete temporary work that still carries unresolved custody. Actual seal-aware protected-candidate restore evidence is required and remains pending; a source revert alone does not demonstrate operational recovery. <!-- tracked: ACT-1767 -->

## Conclusion

Design, source and guard review have converged through 295e2777, and focused synthetic execution passes. This artifact does not authorize release. Linux-native/serving proof, Linux broker transport checks, full required checks and candidate restore evidence remain outstanding under ACT-1767.

## Second-pass review

**Reviewer:** Identity and Security Levels and Engine Feature Optimization, independent source and guard review; final artifact reconciliation by /root/final_privacy_artifacts. Exact commit-tree review: Identity 66fd02e6 and Engine e161ca26.

The first independent pass identified inaccurate credential-locality and retention descriptions. The code now retains native receipts and allocates session evidence under durable agent state; the artifact discloses the temporary access-only credential copy and unproved off-host recovery. The earlier independent security reviewer concurred on that corrected artifact against the then-inspected source/spec. The later canonical custody, topology, native-final ordering and ordinary-monitoring changes received independent source review; Identity and Engine reviewed the final fallback and symlink checks through 295e2777, whose only final change corrects the privacy-enabled test fixture. This artifact review concurs with the evidence limits and rollback account. Full required checks and live proof remain open under ACT-1767. No prior concurrence is represented as approval of those additions, live confinement, recovery, restore or release.

## Historical evidence pointers

- Driving spec: docs/specs/codex-memory-privacy.md and its ELI16 companion.
- Reopened custody unit batch: 266 passed, 32 Linux-only broker cases skipped on macOS after two test fixture corrections. Current Codex and privacy units: 227 passed, 32 skipped. Mobile conversation and team access HTTP batch: 55 passed. The expanded real-consumer lifecycle passes three tests. Final native runtime passes104 cases, custody wiring13, unsupported-host broker refusal1, and the ordinary-handoff batch176; these batches overlap. The final unknown-lookup and replay-retention regressions pass52 cases. Nineteen actual broker transport cases remain Linux-only and were skipped on macOS.
- Identity's metadata-only runner review is separate from runtime admission; no live lookup was performed by this build session.

## Class-Closure Declaration

**Defect class:** `unbounded-self-action`. **Closure:** `guard`. **Enforcement:** `ratchet`, cited by `tests/unit/self-action-convergence.test.ts`. The existing pending-inbound store durably spends one automatic runtime-preparation attempt per canonical original before invoking the creation callback. Later recovery is lookup-only and may attach an already ready runtime, but cannot renew that creation budget after restart. The shared ratchet invokes the production preparation predicate and checks bounded action counts under sustained pressure, doubled horizons and reconstruction; real-store and lifecycle regressions cover retained custody and the durable-before-effect boundary. This mirrors the trace's guard claim without claiming native proof or a new test run.

No agent-authored prompt/config defect is claimed as the root cause: this fixes missing framework implementation and its readiness wiring. The private queue/broker loops do not retry ambiguous delivery. Automatic recovery now durably spends one empty-runtime creation attempt per canonical original before the effect; subsequent passes can attach an existing ready runtime but cannot create another. Backlog consumption is bounded, stopped brokers remain stopped, and failed preparation retains custody. Existing lifecycle supervision owns termination. The commit's decision audit must record this self-triggered-loop analysis and its actual enforcing-test receipts before commit; the focused current receipts are recorded below, while full-suite and native execution remain pending. <!-- tracked: ACT-1767 -->

## Reopened recovery effects

App intake can return HTTP 202 with pending, recorded-here custody instead of claiming delivery. Terminal answered requires exact same-turn native completion, channel send evidence and an acknowledged app projection. Pre-effect intents remain protected from legacy boot replay and TTL/overflow deletion. Unknown outcomes retain evidence and stay pending; a metadata-only notice says that the result is unknown, it will not automatically resend, and no resolution is promised. Only positively unsubmitted input can resume into an empty runtime. Shutdown first withdraws readiness, aborts and drains the existing consumer, then closes its private store handle. None of these effects establishes off-host loss recovery.

## Native reply provenance revision

Engine found that file scans could associate a late reply with a later active input. Per-input visible spool identifiers corrected the ordinary race but supplied no producer authority because old tools shared the work scope. Identity and Engine approved replacing the writable-file send path with trusted native final-message provenance. The controller buffers an explicit final_answer item, matches the native turn-start response and successful completion, and then uses an in-process broker capability. Identity and Engine reviewed the exact native-only source, including preparation before retirement and unknown-outcome fencing; runtime sequencing and prepared-only recovery fixtures pass. Actual Linux transport and live isolation remain unproved.

## Ordinary monitoring compatibility

Canonical handoff is per original message. Permanent exact-ID fencing prevents native history from being replayed, while unresolved-only conversation state allows later ordinary messages to be monitored. A positive match releases only the old legacy replay text with an explicit delegated disposition, never an answered claim. Unknown lookup retains enabled ordinary intake without authorizing actions. Raw Telegram and Slack transport identifiers are preserved; canonical lookup uses strict platform aliases. Ordinary notice delivery keeps its previous Telegram and Slack paths, including pooled deployments, and does not borrow the native standalone gate.

## Ordinary intent consumer correction

Retained ordinary app handoffs are inspected on the existing Never-Silent cadence even with private memory disabled or pooled conversation ownership. Metadata-only recovery uses the authenticated current conversation owner, serving lease and reply permission; only a reloaded persisted handoff-intent can select it. A lease change does not prove an earlier delivery absent. Unknown results stay pending without body replay, model publication or inferred completion. Native recovery keeps its stricter private-memory and standalone gates. Bounded scan rotation visits newer owned work despite older blocked or foreign-owned cases. Identity and Engine reviewed this source revision and its guard fixtures on exact tree d9cc1d0c. TypeScript, 138 focused unit cases and three lifecycle cases passed under the booked Node 22 wrapper. The final artifact reconciliation below supersedes this historical pending-review note; actual Linux serving evidence remains pending under ACT-1767.

## Proof observation

The optional controller-owned MessagePort emits detached primitive diagnostic events. Runtime source fixes the field allowlist, public fixture-output comparison and 128-event budget. A separate worker receives these events; tests cover receiver errors, rejected promises, mutation and a blocked wait alongside the actual completion helper. Observation has a separate failure disposition: the external fixture requires complete matching evidence, while custody and publication retain their existing checks. The source exposes this interface through trusted runtime options. Rendered command matching supplies presentation evidence; the independent immutable-probe and operating-system/canary checks remain acceptance requirements. Exact synthetic verification passed TypeScript, 137 units and three lifecycle cases, with 19 Linux transport cases skipped.

## App reply authorization after asynchronous checks

Scoped app replies recheck token, exact alias, registered live session/runtime, admission eligibility, current audience/team record and serving authority immediately before append. Revocation during either await refuses publication and the sent-reply note. Committed peer narrowing is read before asynchronous retirement finishes. Scoped file rejection and other scoped-route contracts are preserved. Older or incomplete session bindings can be refused until a fresh session establishes the facts; the broker and canonical custody retain prepared text and uncertain evidence without automatic resend.

The extraction passed TypeScript, 397 units (19 Linux skips), 41 HTTP cases and three lifecycle cases. The receive-boundary tree passed TypeScript, 87 auth/guard units, 78 HTTP cases and three lifecycle cases on the M5. These overlapping batches and compiler emission supply source/initialization evidence. Actual Linux transport, serving denial/reply, deployment, restore and physical member acceptance remain required.

## Automatic preparation budget

The recovery consumer persists its one-use creation marker under the existing exact claim before invoking runtime preparation. Repeated faults and process reconstruction cannot trigger repeated automatic starts for that original. If the process dies between marker and creation, the creation budget stays spent while the original body remains pending; a later ready runtime can still be attached. This conservative availability cost is explicit. Current audience, claim, topology and delivery checks remain separate. The shared self-action registry and real-store regressions are the convergence guard; the focused booked results are recorded below. The final decision audit must preserve that evidence before commit.

## Current revision evidence boundary

Design, source and guard review converged through 295e2777 after eight bounded rounds: six ordinary rounds, the authorized recovery reopening and the authorized single-host round. Identity and Engine reviewed the final fallback and symlink checks. The final revision only corrects the privacy-enabled test fixture and received concurrence. Historical f611 and efa receipts remain valid for their earlier trees and are not counted as current unique coverage.

The focused synthetic evidence combines two receipts, rather than claiming one full run: on 8ea the compiler passed and the 15-file unit batch passed 345 cases with two failures caused by an incomplete bootstrap fixture object; on 295e2777 the compiler passed and the entire changed unit file passed 19 cases. The other fourteen unit files are byte-identical and contribute 328 passing cases, for 347 unique focused unit cases across the combined receipts. The final revision also passed 61 HTTP cases in two files, four lifecycle cases, and compiler emission. The lifecycle uses real signing identity, a held lifetime lock, the seal, the existing coordinator, Never-Silent monitoring and the pending-inbound store; native Codex behavior remains synthetic.

The durable wrapper log records the exact emission label with exit 0 at 07:04:45. The watchdog killed the parent at the same instant before its final summary. Recovery read the durable result without rerunning the checks and verified source identity and compiled-file modification times. Earlier f114 failed with two compiler errors and f1b1 with four unit failures. Those causes were corrected and independently reviewed; their failed receipts are superseded by the corrected checks, not erased.

The latest model-free Linux attempt was refused with `native/native-exit-nonzero`. Binding readback is unknown. Metadata comparison is partial; individual older modification times were observed, but no actual failure cause was recorded. No socket-length diagnosis is established. The Chief requires a disposable Linux reproduction before any further attempt on the development agent. The full account-backed Linux serving fixture remains unexecuted. Its local-signer-only receiving fixture still needs fresh pins for the whole transitive build and fresh driver review. The nineteen Linux broker transport checks, full required suite, actual serving denial and authorized reply, recovery, seal-aware restore and physical handset acceptance remain release gates. These are execution requirements, not unresolved design choices. <!-- tracked: ACT-1767 -->

## Final artifact second pass

Concur with the review. The artifact distinguishes reviewed design and synthetic evidence from blocked native proof, records sealed-mode maintenance costs, requires seal-aware rollback, and retains all unfinished release checks under ACT-1767. This is a source-evidence artifact verdict, not an independent native execution, full-suite result, design-approval stamp or release authorization.

## Push rule check follow-up

The private-member capability row is tracked by the migration parity test. Unexpected runtime, custody, and receiving-authority exceptions now leave a fixed diagnostic before returning the existing refusal. The diagnostics carry no message content, file paths, identity, or credential data. Sandbox failures log a fixed proof stage and reason. The inbound custody inspection still treats a missing queue directory as empty and refuses to infer custody from any other read failure. No fallback limit was changed. The first push stopped at the rule tests, so no publication or native serving evidence came from that attempt.
