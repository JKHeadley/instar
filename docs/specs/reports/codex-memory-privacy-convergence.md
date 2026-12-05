# Convergence Report — Codex private-memory confinement

Status: design, source and guard review converged through 295e2777 after eight bounded rounds. Focused synthetic checks pass across the combined receipts below. Native proof is blocked and release gates remain open; no release or member-admission approval is claimed. <!-- tracked: CMT-2610 -->

## Cross-model review: codex-cli:gpt-6.2-astra

Real external Codex reviews ran successfully in rounds 3, 5 and 6. One oversized round-6 attempt truncated context and timed out; a smaller retry completed. Gemini was unauthenticated, Grok was disabled and Claude was unavailable. This names the reviews that actually ran rather than attributing fictional opinions to unavailable providers. The reopened recovery delta has Identity and Integration source reviews under the Chief’s explicit bounded reopening; Engine subsequently found reply-provenance and durable-final ordering defects. Identity and Engine reviewed the native-only replacement and closed those source findings.

## ELI10 Overview

Codex must keep a member’s messages away from the owner’s files and other conversations. A version number cannot prove that separation. The new route starts a private native process, checks its effective settings and external tools, blocks tool networking, and sends replies through a bridge limited to the current conversation.

Messages also need to survive interruptions honestly. A saved message is not necessarily an answered message. Existing durable intake and recovery infrastructure now retains the original message, checks real completion and reply records, and reports uncertain outcomes as pending without resending them. The first release admits only positively verified standalone Linux installations; moving unresolved work between hosts needs a separate proved handoff.

## Original vs Converged

The original repair touched framework checks and launch configuration. Review expanded the implementation to the actual serving process, account-policy ordering, native denial proof, exact tool catalogs, private reply transport and durable input/outcome evidence. The version-only stand-in no longer establishes readiness. Persistent audience notes are separate from session work. Unknown delivery never becomes permission to replay.

At the six-round cap, review identified that retaining private files did not supply an operated recovery consumer. The Chief explicitly reopened the bounded design to use the existing pending-inbound queue and Never-Silent monitor. That implementation now has synthetic lifecycle evidence. A later Engine review identified that reply files were attributed at scan time instead of their originating turn; the final design removes model-writable sending entirely and delivers only a confirmed native final answer. A preliminary visible-spool approach was rejected rather than certified as authority.

## Iteration Summary

| Iteration | Material changes | Standards-Conformance Gate | Disposition |
| --- | --- | --- | --- |
| 1 | Actual framework confinement, network boundary and runtime proof required | Ran; report retained | Revised |
| 2 | Real serving process and startup authority before credentials | Invocation evidence not found in retained records; ceremony evidence incomplete | Revised; no invented gate success |
| 3 | Explicit protocol catalogs, complete serialized bounds, immutable events and required audience-memory binding | Attempt timed out; recorded degraded | Revised |
| 4 | Private original reply text before POST, expanded reply representation, durable working state and no arbitrary lifetime kills | Invocation evidence not found in retained records; ceremony evidence incomplete | Revised; no invented gate success |
| 5 | Stable delivery ledger across new sessions, heartbeat during RPC, explicit MCP termination, durable ancestor sync | Request failed; recorded degraded | Revised |
| 6 | Required memory binding, same-ID text comparison, cross-process queue writer; operated recovery and cross-host custody still missing | Ran against 103 standards; six possible violations; not degraded | Reached cap; escalated rather than stamping approval |
| Reopened | Chief-authorized canonical recovery consumer; current-audience fencing; app pending/terminal projection; standalone admission; shutdown drain | Worktree-path request refused with 400; corrected markdown request timed out after 90 seconds; recorded degraded | Identity, Integration and Engine source findings closed; native reply and durable-final regressions added |
| Single-host, round 8 | Chief-authorized bounded signer-compatible sealed generation, separate pin, instance-lock verification, cross-process mutation exclusion and receiving generation checks | No new positive conformance result claimed | Design/source/guard converged through 295e2777; focused synthetic checks pass; native proof blocked; tracked ACT-1767 |

The first six rounds used security, adversarial, scalability, integration, decision-completeness and lessons perspectives. The bounded recovery review was round seven under the Chief’s explicit direction. The Chief subsequently authorized one additional bounded single-host design round, round eight; its source and guard review has converged through 295e2777; release evidence remains open under ACT-1767. No unavailable gate is described as a clean result.

## Proportion

Tier 3 security-sensitive change. Six ordinary rounds reached the cap; explicit Chief decisions authorized a bounded recovery review as round seven and one bounded single-host design review as round eight. Round-eight design, source and guard review has converged through 295e2777. The current observation is 95 files with 11,362 added lines and 788 removed lines, two historical failed prechecks, no fresh full precheck, and zero commits, pushes or pull requests. Final counts must be refreshed before commit. The work now spans native runtime, account and reply boundaries plus existing durable intake and recovery integration.

## Left behind

- macOS and managed startup policy remain unadmitted; no platform proof is inferred.
- Pooled or unknown topology refuses until durable custody handoff is proved. Standalone recorded-here is not an independent copy or shared commitment.
- Total-host-loss recovery, off-host backup and restoration of authority are unproved.
- Generic headless, fold and system-job Codex confinement, iMessage, and unproven Threadline provenance remain outside the admitted route.
- Resource capacities are operator-revisable availability judgments, not legitimacy rules; current synthetic boundary tests do not establish optimal host budgets.
- Actual Linux native/serving denial, authorized reply, candidate restore and physical handset evidence remain release acceptance requirements.

These are explicit scope and evidence limits, not accepted security defects inside the admitted path. The reply-publication and final-retirement defects were corrected and independently reviewed; they are not accepted exceptions.

## Historical findings catalog

Except for the explicitly reopened topology entry, this catalog summarizes findings retained from earlier reviewed trees; it does not invent exact per-reviewer counts or quotations missing from that record.

- Startup and identity: selected-account cloud-policy eligibility before authenticated process startup, exact isolated auth home, immutable snapshot and effective serving configuration. Resolved in source; live evidence pending.
- Tool boundary: same-process fixed thread and explicit feature/notification/item catalogs; complete paginated empty MCP result; tool networking disabled with provider connectivity separate. Resolved in source; live evidence pending.
- Filesystem: exact working and persistent audience-memory grants; credentials outside readable roots; inherited descriptor, symlink and unrelated socket denial. Source and synthetic tests complete; native Linux evidence pending.
- Delivery: private pre-send original text, stable audience/destination ledger, same-ID text comparison, durable channel outcome and no unknown retry. Resolved in reviewed source; actual Linux delivery evidence remains pending.
- Persistence: private durable work/evidence, fsynced ancestor chains, separate native acceptance/completion/cleanup failure, retained interrupted input. Resolved in source and synthetic tests.
- Queue concurrency: exclusive cross-process publisher and bounded complete input representations; no arbitrary turn/session kill. Resolved in source and focused tests.
- Operated recovery: existing FULL-sync pending-inbound SQLite owns canonical input and pre-effect intents; existing Never-Silent supplies startup and periodic inspection. Only positively unsubmitted input may continue. Exact same-turn native completion plus broker send and acknowledged app projection closes answered. Resolved in bounded source review and synthetic lifecycle.
- Topology: current owner epoch cannot prove old delivery absent. The earlier standalone guard and its reviewed synthetic tests are historical evidence. The replacement keeps the real Team signing identity and requires an explicitly provisioned immutable single-host seal, separate generation pin, held instance lock, read-only prior-custody inventory and shared mutation exclusion. Normal startup cannot provision. Current source and guard review has converged through 295e2777, and focused synthetic execution passes across the combined receipts below. Actual Linux proof remains blocked. <!-- tracked: CMT-2610 -->
- Ambiguity: retaining body with an owned due cadence and a clear unknown/no-resend/no-resolution notice is a governed pending disposition, per Identity. No fabricated loss or revocation is inferred. Resolved in bounded review.
- Reply publication: scanning a file after an active-turn transition can attach the wrong input or refuse a legitimate delayed reply. Engine identified this after the recovery review. An attempted per-input spool fixed the ordinary race but Engine correctly contested its visible UUID as self-asserted authority: an old producer could read a later identifier. Identity and Engine concurred on trusted native final-message provenance instead, with no tool-writable send path. Engine also identified a crash window between native completion/input retirement and final-text journaling. The final implementation durably prepares the exact final and destination before retiring input or awaiting policy checks. Identity and Engine concurred on Runtime d18b4b5c and Broker 146a99c5. Current runtime tests pass 104 cases, including real production-sequencing interruption cases. Thirteen custody wiring cases pass, including prepared-only restart retention. Nineteen actual broker transport cases require Linux and are skipped on macOS; they remain required checks, not passing evidence.

## Historical verification

Successful booked Node-22 checks reported in the build record: 266 focused custody unit tests with 32 Linux-only broker cases skipped on macOS; 227 current Codex/privacy unit tests with 32 skips; 55 app/team HTTP tests; 77 standalone/ingress/WorkBoard/shutdown/wiring tests; three expanded production-consumer lifecycle tests; and TypeScript checking. These batches overlap and must not be summed as distinct coverage.

Two unit fixture defects and a lifecycle fake-clock construction defect were corrected without weakening assertions. The final lifecycle initializes real custody, existing monitor cadence and app stores; it tests pending-to-delivered settlement and restart retention without replay. Its Codex process/receipts are synthetic, so this is not native confinement or live member evidence.

## Convergence verdict

Eight bounded rounds have completed: six ordinary rounds, the Chief-authorized recovery reopening and the Chief-authorized single-host round. Design, source and guard review converged through 295e2777. Identity and Engine reviewed the final fallback and symlink checks; the final revision changes only the privacy-enabled test fixture and received concurrence. Historical conformance invocation gaps and advisory timeouts remain disclosed and supply no positive conformance verdict. The latest focused synthetic receipts below do not establish native denial, account-backed serving or member admission. No unresolved user design decision is claimed. Full required execution and native acceptance remain open under ACT-1767. <!-- tracked: CMT-2610 -->

Current decision-completeness counts match the eleven listed frontloaded decisions, including the sealed authority refinement within the topology decision: 11 frontloaded decisions; 0 cheap-to-change tags; 0 contested cheap tags. Zero unresolved user decisions.

related-work-review-sha256: 9afa6be67a7fede87ebca82c3322876206799eaa46626b6757714fb8f1a04a4e

Historical staged-review follow-through: canonical exact-original fencing survives ordinary receipt pruning and legacy terminal-row retention. New ordinary messages remain monitored even beside ambiguous native work, and pooled Telegram/Slack notices keep their existing transport. That reviewed tree's focused ordinary-handoff tests pass176 cases, the lifecycle3, and the final unknown-intake/retention tests52; batches overlap. These source-test batches used synthetic artifacts. The separate account-metadata receipt is recorded below; native and model-serving acceptance remain pending.

## Ordinary intent recovery follow-through

Fresh review found that retaining an ordinary app handoff intent was insufficient when private memory was disabled or the agent used pooled ownership: the native-only consumer was not operated there. The production initialization now constructs the same custody adapter independently of native admission. Its existing Never-Silent cadence stays active from an empty boot so a later intent is discovered. Only reloaded persisted handoff intents may use the ordinary current app conversation owner and serving lease; native admission remains gated by private memory and positively verified standalone topology. The metadata notice rechecks the durable claim, current owner epoch and reply permission immediately before its idempotent append. It cannot submit a body, invoke a model or infer an answered result.

Independent bounded pages and per-kind scan cursors prevent blocked native work or older foreign-owned intents from hiding newer locally owned intents. These cursors schedule inspection only and confer no authority. Identity and Engine concurred on exact tree d9cc1d0c70b8d9b91e1cd0fab75220003460bc37, including the guard fixtures. The booked Node 22 Studio run passed TypeScript, 138 focused unit tests and three lifecycle tests on that exact tree. Independent staged review also closed the same-kind starvation finding. These are synthetic source and lifecycle receipts, not native or member-admission evidence. The preceding exact tree passed TypeScript, 123 intent/queue/dispatch unit cases and 41 team-access HTTP cases on the M5 using Node 24. These results overlap earlier batches.

## Serving-proof observation evidence

Runtime's audit factory uses a controller-owned MessagePort, an explicit primitive-field allowlist, exact comparison to pinned public fixture output and a 128-event limit. Independent review inspected the factory and production event call sites; the filtering and receiver tests exercised the actual factory and completion helper. The blocked-worker test sets a distinct value after its wait, allowing its assertion to prove completion while the receiver remains blocked. Exact tree d69b06ea03f77b58c9fee6ab8d0d389920f99320 passed TypeScript, 137 unit cases and three lifecycle cases. The 19 Linux transport cases were skipped and remain required evidence. Rendered command matching remains presentation evidence; independent operating-system/canary checks must establish actual denial.

The fixture operator reported the separately reviewed single account-metadata lookup as allow, exit 0 after prerequisite path checks. This establishes the reported account/plan receipt. This historical account receipt supplies no successful native sandbox proof. The latest refused native attempt is recorded below; actual serving denial and reply, member admission, candidate restore and physical handset acceptance remain unproved.

A final advisory standards request against the current source design timed out again. It is recorded as degraded in the build evidence and supplies no positive conformance verdict. Independent source, guard and artifact reviews remain the available review evidence.

## Precheck and receive-boundary findings

The first full precheck found engine behavior outside the adapter layer, duplicate identity-claim namespace literals caught by the inference-HTTP lint, a historical search description parsed as a deferral, and an expanded certification closure. The real probe, repair, custody and transport strategy now lives in the provider adapter. The unchanged app-forward parser and sender type are separated from broad dispatch dependencies. At that historical extraction revision, official checks reported 1,112 framework literals (the reviewed baseline was lowered from 1,120), a clean direct-inference-HTTP lint and the then-original 156-member certification closure with unchanged certified files and manifest. That historical closure count is not a current precheck result. The corrected extraction passed TypeScript, 397 units with 19 Linux transport skips, 41 HTTP cases and three lifecycle cases, followed by compiler emission.

Actual route inspection found cached authentication could survive revocation during outbound or origin checks. The receiving route now rechecks token/session/place, the exact alias, live runtime and admission eligibility, current team projection and serving ownership after all reachable awaits and immediately before append. The existing scoped-files wall makes the initially reported media-await case unreachable; that finding was withdrawn. Identity and Engine reviewed source and guards. Exact tree ed92ccdc04f4841382a6f91037762e2f17cc769a passed M5 Node 24 TypeScript, 87 auth/guard units, 78 HTTP cases, three lifecycle cases and compiler emission. Cases include a valid native shape, both revocation waits, peer narrowing before retirement, runtime/heartbeat replacement, alias drift, eligibility withdrawal and unknown authority. These controlled HTTP/filesystem fixtures do not supply kernel or live-member evidence.

Rendered ELI16 review, verified HTTP 200: https://echo-studio.dawn-tunnel.dev/docs/01da8027-9b7e-41e6-91c1-2d126639dfe1

## Automatic preparation convergence

A later commit precheck required the self-action convergence declaration. Inspection found that an unbound canonical original could repeatedly request runtime preparation under a persistent startup fault. The existing store now durably marks its one automatic creation attempt before the effect. Later passes and reconstructed consumers perform lookup-only recovery and can attach a runtime that becomes ready. The real production predicate is exercised by the shared self-action registry; real SQLite restart and authority-loss fixtures verify its durable boundary. Identity and Engine concurred on the source and guard cases. The current focused receipts below exercise the corrected boundary. Final decision-audit reconciliation and full required execution remain pending under ACT-1767. <!-- tracked: CMT-2610 -->

## Current sealed identity revision

The new boundary preserves a real local Team signing identity with no verified peers. An authorized foreground CLI request alone may establish the immutable seal and separate generation pin after checking the held lifetime instance lock, identity history, membership and retained custody. Normal boot reads only. Cross-process exclusion covers authority mutations and publication, and sessions, canonical inputs and the receiving reply route must agree on the sealed generation. Automatic update application remains disabled for the pinned candidate. There is no unseal, generation advance or automatic cross-host handoff. A rollback withdraws admission and stops native scopes while preserving authority and custody; replacement code must continue honoring the seal.

Historical f611 passed TypeScript, 135 unit cases and compiler emission. Historical efa passed 1,081 unit cases and three lifecycle cases. Those earlier receipts are not counted as current unique coverage.

The focused synthetic evidence combines two receipts, rather than claiming one full run: on 8ea the compiler passed and the 15-file unit batch passed 345 cases with two failures caused by an incomplete bootstrap fixture object; on 295e2777 the compiler passed and the entire changed unit file passed 19 cases. The other fourteen unit files are byte-identical and contribute 328 passing cases, for 347 unique focused unit cases across the combined receipts. The final revision also passed 61 HTTP cases in two files, four lifecycle cases, and compiler emission. The lifecycle uses real signing identity, a held lifetime lock, the seal, the existing coordinator, Never-Silent monitoring and the pending-inbound store; native Codex behavior remains synthetic.

The durable wrapper log records the exact emission label with exit 0 at 07:04:45. The watchdog killed the parent at the same instant before its final summary. Recovery read the durable result without rerunning the checks and verified source identity and compiled-file modification times. Earlier f114 failed with two compiler errors and f1b1 with four unit failures. Those causes were corrected and independently reviewed; their failed receipts are superseded by the corrected checks, not erased.

The latest model-free Linux attempt was refused with `native/native-exit-nonzero`. Binding readback is unknown. Metadata comparison is partial; individual older modification times were observed, but no actual failure cause was recorded. No socket-length diagnosis is established. The Chief requires a disposable Linux reproduction before any further attempt on the development agent. The full account-backed Linux serving fixture remains unexecuted. Its local-signer-only receiving fixture still needs fresh pins for the whole transitive build and fresh driver review. The nineteen Linux broker transport checks, full required suite, actual serving denial and authorized reply, recovery, seal-aware restore and physical handset acceptance remain release gates. These are execution requirements, not unresolved design choices. <!-- tracked: CMT-2610 -->

Independent artifact second pass: Concur with the review. The three final artifacts distinguish source/design convergence and synthetic passes from blocked native evidence, preserve seal-aware rollback and track remaining release requirements. This verdict is not a native execution, approval stamp or release authorization.

ACT-1767 remains the implementation action. CMT-2610 carries its unfinished release acceptance, unresolved design-audit evidence gaps and failed probes. It also records the excluded Mac, managed-account and cross-host extensions without promising their delivery. Other unsupported routes listed under “Left behind” remain explicit scope limits, not delivery commitments created by this report. Admission stays closed until the required reviewed evidence passes; no scope or release waiver is granted. <!-- tracked: CMT-2610 -->

## Frozen acceptance carrier

The generated carrier ledger records CMT-2610 as pending, owned by the agent, with blockedOn recorded as none. That registry field does not establish native readiness; the actual probe refusal and outstanding evidence remain documented above.

> **CMT-2610** — "I own ACT-1767 acceptance: full checks, Linux broker and serving denial/reply, recovery, seal-aware restore and handset proof. Admission stays closed until reviewed evidence passes. I retain unresolved design-audit gaps and failed probes, and track excluded Mac, managed-account and cross-host extensions without claiming delivery. I report blockers and dates through the Chief."

The frozen excerpt is copied exactly from the generated ledger. Semantic coverage was reviewed separately from mechanical resolvability.
