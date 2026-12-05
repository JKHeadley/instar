---
title: Codex private-memory confinement
slug: codex-memory-privacy
author: echo
status: converged-design
approved: true
approved-by: "echo — agent self-approval after independent design, source, guard and artifact review; native, full verification and member release gates remain required"
approved-date: "2026-12-02"
parent-principle: "Know Your Principal — An Unverified Identity Is a Guess"
eli16-overview: codex-memory-privacy.eli16.md
review-convergence: "2026-12-02T15:32:27.755Z"
review-iterations: 8
review-completed-at: "2026-12-02T15:32:27.755Z"
review-report: "docs/specs/reports/codex-memory-privacy-convergence.md"
related-work-review-sha256: 9afa6be67a7fede87ebca82c3322876206799eaa46626b6757714fb8f1a04a4e
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 11
cheap-to-change-tags: 0
contested-then-cleared: 0
---

## Problem and release scope

Codex-only Wren 1.3.2214 reports a missing Claude binary and cannot run member conversations. A version-only stand-in cleared readiness and Team switches, while the actual session planner and inbound tracker still refused Codex. This change must provide genuine confinement rather than remove those checks.

The first supported route is an unmanaged Linux host, the exact Codex 0.173.0 protocol, and a selected file-backed personal account proved ineligible for managed cloud configuration under that pinned upstream implementation. Mac management policy is not proved and macOS is not admitted. Other versions, managed hosts and unsupported credential stores remain unavailable. This is a deliberately bounded first implementation, not evidence that all Codex platforms are supported.

## Isolation and memory

Reuse existing audience resolution, grants, scope folders, retirement and audience-limited mps session tokens. Each session has a separate working directory; the same audience also has a distinct persistent memory directory. A native named filesystem profile denies root reads, permits minimal system runtime reads, and permits writes only in those exact two directories. Account credentials, owner memory and other audiences remain outside the tool-readable boundary. Per-session work, private input, native events and broker ledgers live under the agent's durable state/codex-memory-sessions directory rather than the host temporary directory. Audience memory survives session retirement separately. Retirement removes the staged access credential and revokes session authority while retaining native receipts and unresolved custody for explicit cleanup/reconciliation. Do not conflate either directory with a wider project or prior transcript. Durable local files do not establish off-host backup or total-loss restore.

An isolated CODEX_HOME outside both readable directories contains clean configuration and only a staged access token for the selected account. It copies no global settings, skills, MCP configuration, transcripts or history. It copies no refresh token or source ID token. Unsupported storage is an explicit refusal; never export Keychain material. The staged token cannot refresh itself. Expiry or source reauthentication requires fresh staging and a new verified session, not silent mutation of an active thread.

Reconstruct invocation arguments from a closed allowlist, discarding resume, bypass, legacy sandbox flags, extra directories and conflicting configuration. The trusted bridge and child receive separately constructed environments. Only the trusted bridge retains the audience-limited Instar reply credential and private target. The Codex child and model-directed tools receive no Instar or bind credential, owner bearer, GitHub, cloud, database or environment provider credential. Provider authentication stays in the trusted harness.

Disable global memory, automatic project documents, apps, browser/computer tools, plugins, multiagent, hooks, MCP and other unproved integration paths. This is the Codex boundary being introduced; it is not a claim that Claude has an identical tool surface or that Claude's existing tool and network behavior proves Codex isolation. A future scoped integration needs its own demonstrated boundary before it can be enabled.

## Proof before serving

Before any authenticated Codex startup, refuse unsupported host policy and verify the selected account. Local JWT claims are only candidate metadata. The exact bearer must authenticate against the fixed OpenAI usage endpoint, and its returned account ID and personal plan must match the staged credential. Endpoint failure, absent account ID, expiry or mismatch is unavailable proof. It is not proof that the person has an ineligible account. The check establishes account eligibility under the pinned upstream cloud-policy rules; it does not prove the runtime filesystem, tools or network boundary.

Readiness requires two further independent forms of evidence. The actual executable's model-free native sandbox must demonstrate allowed scoped effects and denied outside, credential, symlink and unrelated TCP/Unix access. Then a real serving app-server process must expose a verifiable effective configuration, requirements, fixed thread and empty MCP catalog. No model turn is needed for these checks. An empty map in another invocation or a successful version command cannot substitute for them.

The bridge starts one app-server process and one fresh fixed thread. In that serving process, read effective configuration and requirements, start the thread, verify actual permission-profile identity, roots, instruction sources and approval policy, then read configuration again and require the policy unchanged. Enumerate every page of that thread's MCP catalog; configured servers and active tools must be empty. The pinned schema requires an explicit nextCursor, null at termination; omission is incomplete evidence. Before each turn, repeat effective-policy and catalog checks. Effective feature keys, notification methods and item types use explicit catalogs pinned to 0.173.0; missing or unfamiliar item types, added features, dynamic tools and unreviewed notifications refuse. Policy/settings drift or an unverifiable frame stops the runtime. The checked process and fixed thread handle the member input.

The native sandbox proof uses fresh known-existing synthetic sentinels and an unpredictable receipt, so a version-only or exit-zero stand-in cannot pass. Bound subprocess runtime/output and clean up only owned probe artifacts. Recheck executable and staged policy at launch. Each host proves its own executable and OS boundary; one machine's or framework's result never certifies another.

## Input custody and replies

Server routes retain existing audience and grant authorization. Authorized member input enters a private, atomically published filesystem queue outside model-readable directories. Publication syncs both file contents and the containing directory before acknowledging custody. Queue custody is not native acceptance. The bridge records a native acceptance receipt only after turn/start returns its turn ID. Accepted, completed and failed events occupy distinct immutable records. Cleanup failure has its own event and cannot overwrite a completed native turn. Terminal bytes and model output cannot become bridge RPC.

Model-directed tool networking is disabled. Only the trusted controller may pass a bounded native final answer and its captured provenance to the fixed-destination broker. The model chooses answer text, never a destination, URL, credential, path or attachment. SessionManager fixes the target and private transport authority. The broker posts only to its fixed loopback endpoint with audience/session credentials and current server authorization. Channel-specific receipts distinguish sent, refused and unknown; HTTP success alone is insufficient. Native turn completion does not itself establish message delivery.

Attempt markers and original bounded reply text live outside model-readable scope and are durable before a send. The shared private ledger under agent state/codex-memory-deliveries is keyed by stable audience and fixed destination plus delivery ID, independent of session work/home paths and rotating credentials. An ambiguous delivery is never automatically retried as known unsent. Unknown text and operation metadata are retained for reconciliation. The guarantee concerns one delivery ID for that stable audience and destination; generating a new ID is not reconciliation. Neither a new session nor a new work-directory path authorizes replay of an unresolved reply.

Reply delivery uses trusted native provenance rather than a model-writable file or wrapper identity. The controller captures a bounded completed agentMessage item whose phase is explicitly final_answer, exact thread and actual turn agree with the turn-start response, and immutable accepted input is still current. Missing phase, distinct conflicting final items, failed or interrupted turns and stale or foreign events refuse. Exact duplicate notifications are idempotent. The controller buffers text and releases it only after successful matching native completion. Before retiring the original private input or awaiting another policy check, it durably prepares the exact final text, canonical input, native provenance and fixed destination without sending. Native completion and delivery outcome remain separate durable facts; interruption cannot discard the only final-answer copy or authorize rerunning the turn. Only the trusted in-process controller can invoke the fixed-destination broker. Model-writable queues and reply wrappers cannot initiate delivery. An old tool process that learns a later visible identifier still has no send capability. The private ledger binds stable canonical input plus captured native item, persists exact text and attempt before POST, and fences a different item after an unknown result. Native transport isolation and inherited-descriptor denial remain actual runtime proof requirements.

The same live thread retains conversation across messages. A new pane starts fresh because earlier Codex transcripts have no verified account/audience/policy provenance. This removes no previously supported member resume. Do not import unlabelled or wider transcripts. A mechanically verified same-audience resume can extend this later. Audience changes retain existing retirement behavior. Normal member inbound routes use spawnInteractiveSession; unrelated generic headless/system/fold confinement remains refused for Codex until equivalent support exists. iMessage remains explicitly unsupported.

The app receiving route captures the authenticated token's original session, place and audience. After outbound screening and origin lookup, it synchronously rereads token validity, exact alias mapping, the registered live session, unchanged runtime identity, current audience, committed team authority and current serving ownership immediately before append. The private-RPC lane also requires fresh admission and operated-custody readiness. A committed peer narrowing affects this read before asynchronous retirement finishes. Unknown or changed authority refuses publication. The text-only wall remains: scoped app replies cannot attach files. Other scoped routes retain their existing contracts.

## Capacity, failure and recovery

Filesystem roots, account binding, empty tool catalogs, disabled tool networking, fixed reply destinations and refusal of ambiguous replay are enumerable privacy/transport invariants. A missing or failed proof refuses admission or stops serving. Queue counts, input sizes, frame sizes and request deadlines are resource limits, not judgments about a person's legitimacy.

The canonical store currently allows 100 scoped inputs per conversation and 1,000 total; each pass inspects at most sixteen due rows per kind, up to thirty-two total through the existing five-second startup and fifteen-second review cadence. These are scheduling and backpressure choices, with measured fixture evidence and the service operator as arbiter; unresolved accepted rows are never expired merely to satisfy a capacity. Metadata-only notices begin after two minutes. A turn retains compact digests of at most 4,096 completed native items for exact duplicate checks; this is an operator-revisable resource bound, not evidence of legitimacy. Completed turn fences are privately durable and checked by exact identifier without enumerating prior history. Current private input capacity is four queued inputs, at most 256 KiB of text each. The persisted representation accommodates sixfold JSON escaping plus metadata, and the native-frame parser accommodates 2 MiB, so a full-limit quoted/control-character input is not accepted and then rejected merely because JSON expands it. A full queue rejects admission with backpressure; it must not report native acceptance or discard previously queued input. Protocol requests time out at 20 seconds, and MCP enumeration allows sixteen pages. Incomplete/truncated evidence never becomes a positive proof. These limits must be validated against the pinned finite protocol and communicated as capacity or proof availability failures. There is no arbitrary ten-minute turn kill or six-hour session kill. An independent liveness heartbeat continues during bounded control RPC waits, so waiting for policy/catalog/turn acceptance does not expire an otherwise healthy runtime or prevent queued custody.

On failure, retain pending input and available native receipts. A failed receipt alone cannot establish that the model never processed the input. Restart rejects pending input from an old runtime and does not replay it. A permanent exact-original lookup fences terminal native history against legacy replay; unresolved-only conversation classification never suppresses later ordinary messages. Existing retention does not prune canonical native rows. If lookup is unavailable, enabled ordinary monitoring retains the original as held intake and performs no judgment, replay or reply-based closure until ownership is known. Telegram and Slack keep their existing ordinary notice transports; native standalone checks govern only native custody. Canonical recovery uses the existing FULL-sync pending-inbound SQLite store and the existing Never-Silent startup inventory and review cadence. Canonical rows preserve the original platform, conversation, message identifier, body and sender separately from shaped model input. The serving writer records a submission binding before private publication. Claims, owner epochs and current audiences fence every awaited effect. Only a positively known unsubmitted row can prepare an empty replacement runtime and submit once; begun or uncertain work never automatically resubmits. Immutable native completion and a verified broker send for the exact same turn, followed by successful application projection, are required to close a row as answered. Pre-effect handoff intents without an exact child remain explicit ambiguous cases. An unknown outcome remains pending with retained evidence and a metadata-only notice to the current authorized conversation; it is not automatically resent and no resolution is promised. This governed hold is not proof of successful recovery or continuity across a new thread. Live restart and ambiguity evidence remain release gates.

The reply broker retains unknown-delivery records and attempt ledgers outside temporary work state. Retention, reconciliation and eventual cleanup must preserve these records until outcomes are resolved. No retention duration or automatic reconciliation is claimed by this draft.

Automatic recovery may spend one runtime-creation attempt per canonical original. The existing FULL-sync store commits that marker under the exact live claim before the creation callback. Restarting the consumer cannot renew the budget. Later passes may inspect and attach an existing ready runtime but cannot create another for that original. A failed or interrupted preparation preserves the body and its owned waiting notice. This is a revisable resource budget, not a grant of audience or delivery authority. Sustained-failure and restart tests must prove the action count settles.

## Readiness and routing

sandboxReady(framework?) queries proof tagged to the actual framework and executable; no argument means the configured framework. Claude proof cannot certify Codex. Boot readiness combines native sandbox evidence with serving-runtime configuration/thread/catalog checks under the supported selected account. Each real session repeats those serving-process checks for its selected account. Unknown/failed proof means unavailable, an accurate diagnostic and no scoped launch. Team status and sharing use the same effective-framework predicate. Existing current-device/grant and mps authorization remain authoritative; readiness never assigns a role.

## Multi-machine posture

The first supported deployment is an explicitly sealed single Linux host with its real local signing identity. Signing identity is required by Team and does not imply pooled custody. Owner provisioning uses `instar server start --foreground --provision-codex-single-host <request-id>` matching the existing owner configuration request. Ordinary startup only reads an existing seal. It never establishes a generation from an empty roster or a missing file. A genuine revalidated lifetime instance lock, strict public identity and epoch history, exactly one enrolled local machine, no retained peer or pending enrollment, no graph authority and no prior foreign or uncertain holder are required. Existing ordinary inbound queues are inspected through their own read-only authority; all retained native rows, including terminal rows, and handoff-intent receipts prevent guessing a fresh generation.

An immutable generation seal and separate durable expected-generation pin are published under the same private cross-process exclusion used by actual identity, roster, pairing, lease, graph, pool and configuration mutations. An interrupted establishment or inconsistent half refuses both admission and peer-authority writes. Sealed mode preserves local signing while structurally refusing remote coordination and enrollment. It ships no unseal, generation advance or cross-host handoff. Generic file and sync writers cannot replace the protected authority. Deliberate removal of both protected records by a trusted host administrator is outside this deployment's continuity guarantee. Normal restart cannot treat such loss as a provisioning request.

Native sessions capture the generation at launch; canonical input records retain it at intake. Recovery, private submission and the actual reply route recheck that exact generation with current audience, serving authority and token permission, including after asynchronous work. Older or missing bindings retain evidence and cannot inherit current authority. The supported install remains pinned to the reviewed candidate with automatic update application disabled; changing that policy withdraws admission. Removing the seal or downgrading to code that ignores it is not a rollback procedure. A rollback must first withdraw member admission, stop native scopes and preserve all pending custody for explicit recovery.

Host capability proof: machine-local-justification: hardware-bound-resource. The actual kernel and installed executable must enforce the boundary; another machine's result cannot demonstrate that enforcement. Audience/grant and routing remain unified through existing pool mechanisms, with destination admission requiring its serving host's proof.

Account authentication is selected from an existing account home. Ordinary bearer credentials are not inherently hardware-bound, and their current storage location does not justify an exception to shared authority. This feature does not replicate credentials or transcripts. New runtime ingress, attempt ledgers and receipts are bound to the serving process and credential. They are preserved on that host for explicit recovery; a topic transfer cannot silently import or replay them. The first admission is positively verified standalone Linux only. Pooled or unknown topology must refuse admission until durable old-holder-to-new-holder custody handoff is proved. A current owner epoch alone cannot establish the absence of an old delivery effect. Cross-host continuity of unresolved work remains unimplemented, not an inferred replicated service. Local recorded-here receipts do not claim an independent copy, shared commitment or total-host-loss recovery.

The constitutional parent is Know Your Principal: the effective account, audience, serving process and current delivery grant must agree before private work is admitted. Local custody extends the existing delivery authority; it does not confer a role or widen a conversation.

### Explicit owner configuration

Before the one-time foreground provisioning start, the authorized owner records this policy in the agent's existing configuration. Replace the illustrative request identifier with a fresh non-secret identifier of 16–128 ASCII letters, digits, underscores or hyphens, and pass that exact value to the CLI. Preserve unrelated settings. Configured graph authority must be absent or explicitly inert, and actual public identity, lease, membership and prior-custody inventory must also pass; configuration alone never proves that state.

```json
{
  "memoryPrivacy": {
    "enabled": true,
    "codexSingleHostCustody": { "provision": true, "requestId": "owner_provisioning_request_001" }
  },
  "updates": { "autoApply": false },
  "multiMachine": {
    "enabled": false,
    "autoFailover": false,
    "sessionPool": { "enabled": false },
    "serverDownRecovery": { "enabled": false },
    "peerExecution": { "enabled": false },
    "mutualSsh": { "enabled": false },
    "identityReannounce": { "enabled": false },
    "meshTransport": { "enabled": false },
    "jobDefinitionSync": { "enabled": false },
    "coherenceJournal": { "replication": { "enabled": false } },
    "secretSync": { "enabled": false, "pushEnabled": false }
  }
}
```

The request field identifies explicit owner intent; it is not a bearer credential or a permission for normal startup to mint a seal. Do not retry an interrupted establishment, remove retained input or replace protected authority to force admission. Missing or contradictory state requires reviewed recovery under ACT-1767. Cross-host handoff and a seal transition remain unsupported work tracked under ACT-1767; release-blocking native serving evidence remains inside this build.

## Decision points touched

| Decision | Classification | Basis and evidence |
| --- | --- | --- |
| Current audience, grant and exact reply target | invariant | basis: irreversible-consequence; evidence: a broader destination discloses private conversation content; existing route guards remain authoritative. |
| Root-deny filesystem, separate credential home and no tool networking | invariant | basis: irreversible-consequence; evidence: tools otherwise reach owner credentials, other audiences or unrelated privileged localhost APIs. The trusted broker is the admitted reply path. |
| Supported platform, exact protocol, account and explicit capability catalogs | invariant | basis: enumerable-domain; evidence: only Linux unmanaged startup and rust-v0.173.0 fields/plan predicates have source-backed adapters in this release; an unknown case has no demonstrated boundary. |
| Ambiguous input or delivery replay | invariant | basis: irreversible-consequence; evidence: accepted native work or a completed message cannot safely be undone, so absence of confirmation does not authorize repetition. |
| Canonical 100/1,000 capacities, sixteen-row-per-kind review batch (up to thirty-two total), inherited cadence, two-minute notice, four-input queue, 256 KiB text, frame/response bounds, 128 observer events and control deadlines | judgment-candidate | Floor: preserve accepted custody, bound complete representations and reject incomplete proof without granting access. Arbiter: the service operator with measured fixture/load evidence and independent implementation review may revise capacities; these values do not decide whose conversation is legitimate. Test full-limit escaped input and backpressure before release. |
| Probe failures and unavailable metadata | invariant | basis: irreversible-consequence; evidence: treating missing proof as permission can disclose private memory. Report unavailable proof rather than inventing account ineligibility. |

## Execution classification

| Operation | Class | Bound |
|---|---|---|
| Audience, profile, paths, arguments and environment | deterministic | Typed configuration and exact allowlists |
| Native sentinel probe | deterministic | Bounded synthetic script; no model or real credential needed |
| Account eligibility check | deterministic | Fixed authenticated HTTPS endpoint; identity/plan agreement |
| Serving-runtime check | deterministic | Selected account; model-free protocol and catalog verification |
| Member route authorization | deterministic | Current audience token and grant |
| Each privacy assessment | single-model-call | Independent source-based reviewer; repeated as findings require |
| Shared reply and unshared denial | supervised-job | Isolated synthetic fixture |

## Tests and unresolved acceptance evidence

Unit tests must cover profile/argv/environment construction, separate memory/work directories, absent wider history, framework-specific readiness, fake-version rejection, unsupported routes and unchanged Claude behavior. Integration tests must exercise real mps route guards, allowed shared replies and denied unshared/owner/config/file access. Lifecycle tests must establish actual production initialization and readiness/Team consistency. Wiring tests must verify real implementations rather than no-op dependencies.

Before declaring Codex member support operational, record real executable/version and host/account eligibility, actual native filesystem/network denial, serving-process policy/catalog evidence, and an isolated live model reply to the shared conversation with unshared access denied. Record physical handset evidence separately. This draft is a reviewable design, not a declaration that these live or handset checks passed. Remaining live proof, recovery validation and candidate restore evidence must be recorded with the tested build and host.

The serving fixture uses an optional controller-owned MessagePort with at most 128 detached primitive events from the actual native child. The emitter's explicit field allowlist and exact public-output comparison define the observation surface; receiver behavior has its own worker. Command and final comparisons are Boolean metadata. Rendered command text supplies presentation evidence. Actual executed arguments and denial require a separately reviewed immutable probe and independent operating-system/canary evidence tied to the same child and turn. Missing or truncated observation makes the external proof unavailable while custody and reply behavior retain their existing authority.

## Rollback and side effects

Rollback stops new Codex scoped admission and retires running scoped threads, preserves the seal and expected-generation pin, and returns honest Codex refusal. Use only an explicitly reviewed replacement that preserves those authority rules; an older binary that ignores the seal is not a supported rollback. It must not disable privacy, change owner pairing, widen an audience or remove persistent audience memory. Preserve unresolved input, receipts, unknown reply text and delivery-attempt ledgers for reconciliation. Clean up only fresh owned artifacts whose evidence is no longer needed, after process termination. Reverting source alone does not demonstrate restore of a running candidate; record actual restore evidence.

Probes have no model cost; account verification adds a bounded external read. Staging occurs outside tool-readable directories and never rotates the source login. No default opt-in, signing, Keychain export, stable publishing or cloud configuration mutation is introduced.

## Maturation plan

- **test-agent-live:** The separately authorized disposable Linux fixture must exercise the actual native serving process, denied unshared access, fixed scoped reply, failed/unknown custody and fresh-session memory. Metadata-only clearance is insufficient.
- **dev-agent-live:** Wren is the assigned development instance, and Luna is its named test operator. Deploy only the landed protected candidate after exact review and fixture proof; record the real member walkthrough separately from simulator/source evidence. These names identify custody and maturation roles, not eligibility or authority.
- **fleet:** Preserve the existing owner-controlled memoryPrivacy preference and its ladder. No default enablement, stable publication or updater bypass is introduced. Fleet rollout follows the existing protected release process and demonstrated supported-host checks.
- **graduation criterion:** Required checks and independent reviews pass; actual Linux native/tool/MCP/process/network denials and authorized reply are recorded; custody/recovery and candidate restore are exercised on the tested build. A version or account result alone never graduates the feature.
- **dark-window:** Scoped admission remains refused wherever the effective-framework proof is absent. No time delay substitutes for that proof. The existing memoryPrivacy ladder's tracking/preference remains unchanged; this proposal adds no calendar soak that delays the explicitly authorized Wren fixture.
- **ladder:** memoryPrivacy

## Ownership, schedule and related work

The implementation targets are a reviewed PR by noon December 2, candidate handoff through the release project by 14:00, a protected development candidate at 16:00, and a physical member test during 18:00–21:00. These are separate checkpoints, not permission to publish stable. A clearly labelled Claude-engine fallback is authorized if Codex deployment is not ready at 16:00; that fallback does not close Codex proof. Reversible implementation is authorized. If the development host is outside the admitted route, report that fact and use the authorized candidate or fallback path; do not infer macOS proof.

Related source work includes release v1.3.2214, main 83a81b2780 at investigation time, memory-privacy and memory-privacy-agent-places designs, frameworkSessionLaunch, memorySessionPolicy, actual inbound/planner code, and OpenAiCodexPathAllowlist. The latter builds rules data and is not evidence of a confined launch. The original investigation is `.instar/state/easy-setup-143810/codex-memory-privacy-debug-20261201.md` in the agent home; its earlier December 14 schedule is superseded by the handoff above. Pooled history included a partial result, so absence of related work is not claimed. Recheck current main and relevant pull requests before pushing.

The new source floor is `src/core/codexMemorySessionPolicy.ts`, `codexMemorySessionHome.ts`, `codexMemoryAccountPolicy.ts`, `codexMemoryRuntime.ts` and `codexMemoryReplyBroker.ts`. Account/protocol reasoning is pinned to openai/codex `rust-v0.173.0`, including cloud-config/src/chatgpt.rs, backend-client account/usage types and login token handling. Easy Setup owns implementation, Engine owns framework assessment/candidate release coordination, and Identity reviews the privacy boundary. The convergence report records design review separately from unresolved live acceptance evidence.

## Frontloaded Decisions

These eleven decisions are settled for this bounded implementation. The recovery reopening after the ordinary review cap was explicitly authorized. The [rendered ELI16 review](https://echo-studio.dawn-tunnel.dev/docs/01da8027-9b7e-41e6-91c1-2d126639dfe1) was published through the sanctioned path and verified HTTP 200; access to it is not release approval or live proof. Native-final provenance and durable preparation replace the rejected file-publication design. The reopened conformance request timed out and is disclosed as degraded, not clean.

1. Initial platform/account support is unmanaged Linux, exact Codex 0.173.0 and the selected authenticated personal account whose eligibility is proved under that pinned implementation. Mac and unproved account/policy routes remain refused.
2. Readiness requires actual native denial evidence plus policy, fixed-thread and empty-catalog verification in the serving process. Versions and account metadata cannot substitute for runtime proof.
3. Each session has separate work/reply state and persistent same-audience memory. Clean private harness authentication contains the selected access token without source refresh authority or wider history.
4. Tools have no network or Instar credential. A trusted text-only broker uses the fixed authorized destination; attachment, destination-selection and unproved integration paths remain unavailable.
5. The live thread retains continuity, while a new session starts fresh. No unlabelled or wider transcript is imported and no unsupported resume is promised.
6. Canonical custody preserves original message identity/body and immutable evidence. Existing operated recovery owns bounded claims and review; only positively unsubmitted work may submit once. Begun or ambiguous input/delivery remains governed pending without automatic resend or a promise of resolution. Closing answered custody requires native completion and verified delivery belonging to that exact original input and turn. Tool-written files and visible identifiers have no send authority. Ordinary monitoring delegates only the exact canonical original; it continues monitoring later ordinary messages, and unavailable lookup retains incoming text without authorizing replay.
7. Admission requires a real Team signing identity and explicit single-host seal with a separate generation pin. The held lifetime instance lock, current disk and effective configuration, exact local-only membership, absence of prior custody debt and cross-process mutation exclusion are checked. Ordinary startup distinguishes positively untouched state from valid sealed state and unavailable authority; unavailable state cannot start legacy remote coordination. Sessions and canonical inputs capture the immutable generation and recheck it when authority is used. Unknown or pooled topology refuses new work; existing evidence is retained. There is no unseal or automatic handoff, and the pinned candidate keeps automatic update application disabled. Recorded-here does not claim independent copying, shared commitment or recovery from total host loss.
8. Counts, the per-original automatic preparation budget, representation sizes, review batches, claim/heartbeat intervals, notice grace and RPC deadlines are revisable resource judgments. The service operator is the arbiter using fixture/load evidence, within the deterministic floor of retained custody, complete proof, no authority widening and no ambiguous replay. The selected constants are not person-eligibility rules or universal resource optima.
9. Existing audience resolution, current grants, owner/device authority and retirement remain authoritative. Readiness and local custody confer no role or wider access.
10. The authorized route is a reviewed PR, Engine candidate handoff, protected development rehearsal and separately recorded physical member test. Wren/Luna identify the assigned roles; the labelled Claude fallback does not establish Codex proof. No stable publication or new calendar hold is added.
11. Rollback stops admission and native scopes, revokes session authority and restores honest refusal while retaining the seal, expected-generation pin, persistent audience memory and unresolved custody/evidence. Replacement code must be explicitly reviewed and continue enforcing the seal; an older binary that ignores it is not a rollback. Cleanup requires reconciliation rather than deleting evidence to make recovery appear complete.

No cheap-to-change-after exemption is used. Resource choices above remain judgments with an arbiter; they are not cheap tags excusing unresolved user decisions. Live native Linux, account, channel, recovery, restore and handset evidence are execution requirements, not pending operator choices. Settled decisions do not close material implementation findings or earn a convergence stamp.

## Open questions

None.

## Related work

```related-work-json
{
  "observedAt": "2026-12-02T08:34:05.642Z",
  "paths": [
    "src/core/SessionManager.ts",
    "src/core/memoryPrivacy.ts",
    "src/core/MemoryInboundTracker.ts",
    "src/server/routes.ts"
  ],
  "keywords": [
    "memory privacy",
    "Codex confinement",
    "member reply"
  ],
  "semanticScope": "Codex-only member admission, selected account isolation, native scoped filesystem/tools, durable input custody and fixed-target replies; subsequent evidence reads of claim-check matches and local native registry sources.",
  "mergedLookbackHours": 48,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "GET /projects on localhost:4042 timed out after eight seconds. Read InitiativeTracker source and its local legacy .instar/initiatives.json: 2599 rows, 29 project rows, three semantic matches. Digest cache is explicitly truncated (27 active projects, five displayed).",
      "locator": "evidence:act1767-local-project-evidence.json",
      "matchCount": 3,
      "matches": [
        {
          "ref": "evidence:act1767-local-project-evidence.json#easy-setup-new-people",
          "decision": "extend",
          "reason": "The existing Easy Setup project owns the selected-account and new-member journey. ACT-1767 supplies its missing Codex member confinement; it does not create another onboarding project."
        },
        {
          "ref": "evidence:act1767-local-project-evidence.json#no-data-loss-on-machine-death",
          "decision": "set-aside",
          "reason": "Machine-loss durability is broader recovery work. Preserve unresolved local custody evidence but do not claim this feature replicates credentials/transcripts or closes machine-loss recovery."
        },
        {
          "ref": "evidence:act1767-local-project-evidence.json#rebuild-machine-one-step",
          "decision": "set-aside",
          "reason": "Machine rebuild and macOS grant restoration do not prove unmanaged-Linux Codex confinement. Keep candidate host admission local and explicit."
        }
      ],
      "limit": "TaskFlow can be authoritative when enabled; the legacy file and truncated digest are not a complete current native inventory. No absent-project claim follows."
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "Read claim-check matched memory privacy and Team specs, plus durable outbox and delivery/reconciliation designs; inspected guarded app/Slack routes and the existing scoped planner. Search is scoped to this repository and this feature.",
      "locator": "evidence:act1767-related-claim-check.txt",
      "matchCount": 11,
      "matches": [
        {
          "ref": "repo:docs/specs/memory-privacy.md",
          "decision": "extend",
          "reason": "Extend the existing Claude-only scoped planner with a separate proved Codex adapter; reuse audience resolution, persistent audience folders, grants, mps guards and retirement."
        },
        {
          "ref": "repo:docs/specs/memory-privacy-agent-places.md",
          "decision": "reuse",
          "reason": "Reuse peer-place audience separation and current reply authority. No broader headless Codex support is implied."
        },
        {
          "ref": "repo:docs/specs/web-chat-durable-outbox.md",
          "decision": "reuse",
          "reason": "Reuse original-identity custody, immutable request identity and uncertainty reconciliation principles; browser encrypted storage is a different environment and is not copied into this server bridge."
        },
        {
          "ref": "repo:docs/specs/delivery-reliability-recovery-hardening.md",
          "decision": "reuse",
          "reason": "Extend the existing pending-inbound SQLite custody and Never-Silent consumer cadence for scoped native inputs. Preserve uncertain outcomes rather than replaying or aging them away; real restart and recovery proof remains required."
        },
        {
          "ref": "repo:docs/specs/a2a-honest-delivery-outcomes.md",
          "decision": "reuse",
          "reason": "Reuse explicit accepted/delivered/unknown distinctions and concrete relay outcomes, rather than interpreting HTTP success or silence as delivery."
        },
        {
          "ref": "repo:docs/specs/team-switches-agent-wide.md",
          "decision": "extend",
          "reason": "Use actual effective-framework proof for Team admission; a UI readiness switch cannot bypass the scoped runtime."
        },
        {
          "ref": "repo:docs/specs/files-off-turn-on.eli16.md",
          "decision": "set-aside",
          "reason": "File enablement journey does not provide a Codex filesystem boundary; keep scoped attachment/path forwarding refused."
        },
        {
          "ref": "repo:docs/specs/ladder-register-off-features.eli16.md",
          "decision": "set-aside",
          "reason": "Feature registration visibility is adjacent awareness work, not an alternative confinement adapter."
        },
        {
          "ref": "repo:docs/specs/session-conversation-for-every-session.eli16.md",
          "decision": "reuse",
          "reason": "Keep fixed server conversation identity; fresh scoped thread provenance does not authorize importing prior wider sessions."
        },
        {
          "ref": "repo:docs/specs/team-roles-and-access.eli16.md",
          "decision": "reuse",
          "reason": "Existing member/grant authority stays authoritative; readiness does not assign roles."
        },
        {
          "ref": "repo:docs/specs/team-switches-agent-read.eli16.md",
          "decision": "extend",
          "reason": "Expose the actual framework-specific readiness result without admitting an unproved runtime."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "Claim-check identified four open SessionManager overlaps. Read each current PR title/body/file list and SessionManager diff; saved exact responses and diffs.",
      "locator": "evidence:act1767-related-pr-evidence.json",
      "matchCount": 4,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4181",
          "decision": "set-aside",
          "reason": "Idle-throttle tick/capture handling is a different function from the Codex scoped planner and structured ingress. Shared SessionManager file requires normal rebase review, not duplicate ownership."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4179",
          "decision": "set-aside",
          "reason": "Momentum nudge markers and Telegram ingress metadata are a sibling function; preserve them during rebase. Codex private queue custody must not masquerade as their native-delivery evidence."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4146",
          "decision": "set-aside",
          "reason": "Daily purpose review adds Telegram delivered metadata, not a filesystem confinement adapter. Preserve its events in normal rebase review."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4110",
          "decision": "set-aside",
          "reason": "Context-fold tool-shell observation is a different function; this feature keeps generic fold confinement unsupported. Shared SessionManager overlap still requires normal rebase review."
        }
      ],
      "limit": "Claim-check queries at most fifty open PRs and matches declared paths/keywords; this is a bounded overlap check, not an exhaustive organization-wide inventory."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "Claim-check identified three merged SessionManager overlaps in the default two-day window. Read each current PR body/file list and SessionManager diff; preserve their merged behavior.",
      "locator": "evidence:act1767-related-pr-evidence.json",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4174",
          "decision": "reuse",
          "reason": "Preserve merged asynchronous injection/sequencing and existing delivery order for ordinary sessions. The private Codex RPC queue extends scoped ingress without restoring synchronous tmux injection."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4167",
          "decision": "reuse",
          "reason": "Keep merged fixed safe error classifications and never restore prompt, command, provider stderr or credential contents in logs and external reports."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4122",
          "decision": "reuse",
          "reason": "Preserve merged bounded tmux spawn and attempt-identity behavior; Codex confinement extends the planner without replacing those shared launch protections."
        }
      ],
      "limit": "Default merged lookback is 48 hours and at most fifty PRs in devClaimCheck.ts. Older or differently scoped work may be omitted; recheck current main before push."
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "GET /state/projects succeeded and returned the same one-entry spatial project registry as .instar/project-registry.json. Read CanonicalState implementation; .instar/state/project-registry.json is absent. This registry names the agent root; it is distinct from native project initiatives.",
      "locator": "evidence:act1767-local-project-evidence.json",
      "matchCount": 1,
      "matches": [
        {
          "ref": "repo:src/core/CanonicalState.ts",
          "decision": "reuse",
          "reason": "Use the existing spatial project registry and current agent root; it provides location, not an independent active-build claim or proof of no overlapping native project."
        }
      ],
      "limit": "Local spatial registry contains one agent-root entry last verified November 20. Native /projects timed out, and no complete pooled project inventory was obtained."
    }
  }
}
```
