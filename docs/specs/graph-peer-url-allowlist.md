---
title: Conversations graph reaches peers over the allowed tailnet route, and a route it refuses itself counts as unavailable
slug: graph-peer-url-allowlist
date: 2026-11-29
author: echo
status: draft
approved: true
approved-by: "echo (agent approval, 2026-11-29 07:23 PT): converged in 6 rounds with codex-cli and internal reviewers; touches neither the constitution nor a CODEOWNERS path, so the approval is the agent's (Approval Only Where Required); Chief of Staff 7dcb5963 asked to ship parts one and two"
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: graph-peer-url-allowlist.eli16.md
tracks: "Chief of Staff f49a3898, 371acaa2, 7dcb5963 (2026-11-29): Conversations sync stall, option (b) keep the credential rule, make an allowed route reliable, fold in unavailable-vs-unverified; graph recovery decided separately"
review-convergence: "2026-11-29T15:22:20.470Z"
review-iterations: 6
review-completed-at: "2026-11-29T15:22:20.470Z"
review-report: "docs/specs/reports/graph-peer-url-allowlist-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Conversations graph reaches peers over the allowed tailnet route, and a route it refuses itself counts as unavailable

## 1. Problem

The owned Conversations graph has two kinds of peer call:

- **Custody calls** (`ConversationGraphDefault.peerRaw`, src/server/ConversationGraphDefault.ts:348): status, frontier and frontier-page requests. They carry a signed packet but no bearer token.
- **Replication calls** (`ConversationGraphReplicationRuntime.request`, src/server/ConversationGraphReplicationRuntime.ts:756): `/replicate` and custody transfer requests. They carry `Authorization: Bearer <peerBearerToken>`.

Both check each candidate URL with `isPeerUrlAllowedForCredentials` (src/server/peerUrlGuard.ts). That guard refuses plain http to Tailscale addresses on purpose (spec peer-credential-guard-tailscale-coherence). For https it accepts only `trycloudflare.com`, `dawn-tunnel.dev`, `.local`, private and loopback hosts, plus the operator's extra suffixes in `multiMachine.peerUrlAllowlist` (introduced by the Guard-Posture Endpoint change, commit 37ac75341). Most peer callers pass that list (src/server/AgentServer.ts 863, 3568, 8246, 8266, 8457; the mobile, maturation and job-cost routes). **Neither graph call does.** Six non-graph callers also omit it (src/core/JobCoverageMonitor.ts:134, src/core/JobPortableSync.ts:172, src/core/attribution/peerFanout.ts:58, src/server/machineMaintenancePool.ts:146, src/server/jobTriageRoutes.ts:149, src/server/DesktopPeerUrlGate.ts:25); they are out of scope here (section 6).

Evidence, 2026-11-29. This is an inference from the advertised routes, the logs and the control flow, not a per-request trace:

- The M5 (m_a804) advertises `https://sagemind-m5pro.tail064b16.ts.net:8443` (Tailscale https through MagicDNS). From the Studio (m_9a4a) that is its only route the guard could accept: its Tailscale entry is plain http, and its LAN route is dropped by the subnet gate (the Studio is on 192.168.1.x, the other machines on 192.168.87.x).
- The Studio's log shows `graph-peer-call-url-not-allowed` for the M5 and no other graph peer failure (8 lines).
- **A third cause, found during this review:** the M5 holds a durable signed refusal row for the old Studio m_03b30f5b (`.instar/conversation-graph/peer-frontier/<publication>/refusal-58250f36….json`, reason `authorization-refused`, observed 2026-11-21T09:06:00.903Z). Eight seconds later, at 09:06:08.996Z, the M5 revoked that machine and tombstoned its only signing key (`.instar/state/identity-epochs.json`). Which machine returned that 403 is not established; one possibility is the new Studio answering at the shared `echo-studio.dawn-tunnel.dev` address. The permanent block follows from the row being kept and the machine never being probed, whoever answered.

What the three causes do today:

1. With no accepted route, the Studio cannot read the M5's frontier or replicate to it.
2. When every URL is refused locally, `peerRaw` still sets `refusal = 'response-unverified'`. `synchronizeFrontiers` then writes a durable `unverified-reachable-peer` row (`GraphCustodyPeerFrontier.noteUnverifiedPeer`, src/core/GraphCustodyPeerFrontier.ts:66). No request was sent, so the peer said nothing, yet it is recorded as if it had answered badly.
3. `assertNoForeignNegativeEvidence` (:61) refuses signing and member-loss planning (`assertMemberLossPlanningFresh`, ConversationGraphDefault.ts:299) while a refusal row exists for any machine in `historicalMembers()`. That set includes every machine in every signed membership, revoked ones too. A row clears only inside `observe()` (:89, `clearRefusal`). That needs a probe, and `members()` (:56) excludes revoked machines, so a revoked machine is never probed. **The M5's row for the old Studio therefore blocks signing and member-loss planning on the M5 permanently.**

This spec fixes causes 1 and 2. Cause 3 belongs to the graph recovery decision (section 4). The guarantee behind it (tests/integration/graph-default-peer-refusal.test.ts: a machine that answers and refuses may be alive with newer state, so it must not be declared lost) is not changed here.

## 2. Part one: both graph calls honour the operator's https suffix list

1. `ConversationGraphDefaultOptions.peerUrlAllowlist?(): readonly string[] | undefined` (drafted), passed as the guard's `extraHostSuffixes` in `peerRaw`.
2. The same option on the replication runtime's options, threaded from `ConversationGraphDefault` when it constructs the runtime, and passed at ConversationGraphReplicationRuntime.ts:756.
3. `src/commands/server.ts` wires both from `config.multiMachine.peerUrlAllowlist`, as the AgentServer callers do.
4. Configuration value: `["tail064b16.ts.net"]`, our own tailnet suffix only. Chief of Staff, message 371acaa2 (2026-11-29 09:16 UTC): "don't allow all of *.ts.net. Every Tailscale user's tailnet lives under it, so that would let credential-bearing calls go to any stranger's tailnet host. Allow only our own tailnet suffix (tail064b16.ts.net), https only, ideally only for machines in our registry."

What stays as it is:

- Plain http over Tailscale stays refused.
- The suffix list is consulted only on the https branch of the guard. The match is an exact name or a `.`-prefixed tail, so `xtail064b16.ts.net` does not match.
- Both graph calls only target machines in our own registry (`loadRegistry().machines[target]`), and custody responses are verified against the member's signing key afterwards.
- **Trust stated plainly:** nothing binds a registry identity to the hostname it advertises. The bearer token is sent to whatever host an advertised URL names, before any proof is checked. So with the list set, **every host on our tailnet `tail064b16.ts.net` is trusted to receive the graph bearer token**. This is the same trust the guard already gives every `dawn-tunnel.dev` host today. Membership of the tailnet is controlled by the owner's Tailscale account, and that is the boundary the Chief of Staff set. Any device the owner adds to the tailnet, or a compromised one, also receives the token. Devices shared in from other tailnets keep their own tailnet's names, so they are excluded. Binding each machine to one exact hostname would be a new trust mechanism, so it is left out (section 5).

**How the setting is applied.** `multiMachine` is not in `PATCHABLE_CONFIG_KEYS` (src/server/routes.ts:2755). It is deliberately an edit to the machine's own config file. The running server reads the config object it loaded at boot, and there is no file watcher. So setting or removing the list means an edit plus a server restart on that machine. I (the agent) do both, through Machine Stewardship's turn system on each machine. It is not an owner step.

Which machines get it, and what else it widens: the list is shared by every peer caller on a machine that already honours it (section 1). Setting it therefore also lets those callers (the AgentServer peer calls, mobile pairing, conversations and search, maturation board, job-cost routes) send credentials over https to our tailnet on that machine. That stays inside the boundary the Chief of Staff set, but it is wider than the graph. So the list goes **only where it is needed: the Studio (m_9a4a)**, which has no other accepted route to the M5. The other paired machines (the M5, the Mac Mini, Mama PC and the laptop) reach each other on 192.168.87.x and are left unchanged. Before the edit I record the Studio's current value of the list and keep any suffixes already there; rollback restores the recorded value. On a machine without the list, when no route to the M5 answers and a candidate is refused locally, the probe writes no new durable refusal row. (It still blocks member-loss planning and cold positive custody, as section 3 describes.) Note that only the M5 and the old Studio are signed members of the M5's current graph (section 4).

## 3. Part two: a route our own rule refuses is "unavailable", not "reachable but unverified"

Ordered after part one. Chief of Staff, message f49a3898 (09:11 UTC): "first the quickest reliable route …, then fold in the unavailable-vs-unverified reporting fix."

The boundary is defined by what was observed from the peer:

- **No response observed:** the URL was refused locally, there was a transport error or timeout before any status line, a boot-time 503 marked `x-instar-boot-state: starting`, or the URL had credentials, a query or a fragment. All of these count as unavailable. Every case except the local refusal already behaves this way today, and this spec leaves them as they are. (Whether a boot-state 503 header should count as unavailable is the existing BootReadiness rule, not reopened here.)
- **A response observed:** a non-OK status, an unreadable body, or a body that fails proof. These count as unverified, exactly as today.

Scope: this boundary applies to `peerRaw` and the frontier. The replication runtime's `request` already skips a non-OK answer without writing a refusal row (ConversationGraphReplicationRuntime.ts:757-758), and part two leaves it unchanged.

Change:

1. In `peerRaw`, a URL refused by the guard records the open step `graph-peer-call-url-not-allowed` and continues **without** setting `refusal`.
2. If no endpoint produced an observed response, the call ends with the existing `graph-bootstrap-peer-unavailable`.
3. Unchanged: any observed bad answer still sets `refusal`, and with two bad answers the last one wins (existing behaviour). So a 401 still writes an `authorization-refused` row, and a refused URL plus a 500 still writes a `response-unverified` row.
4. `synchronizeFrontiers` reports `graph-peer-frontier-peer-unavailable` for this case instead of `graph-peer-frontier-unverified`, so the degradation name says what happened.

What a never-contacted peer still blocks. Unavailable is not "allowed to sign": positive custody (lease, recovered-source, native-source-uploads, adopt-pending, and operation prepare/commit through `GraphCustodyTransport`) still requires `hasRoleBaseline` (:95). That needs a verified observation in this process of every current member, so it still fails with `graph-peer-frontier-cold-unverified` until that member has been observed once. Part two removes only the **durable, sticky** latch. Before the baseline exists, a never-contacted peer still blocks positive custody. After it exists, the exposure is the same as for a peer that switches off after being seen. That is the existing rule for an unreachable peer, so part two adds no new class.

How this differs from a peer that is switched off: a route refused by policy persists, and the peer behind it may be live. That is why part one comes first, and why the M5 stays blocked for positive custody on any member that has neither the list nor another route, until it is observed once.

Member-loss planning keeps its current result. Today a locally refused route to a machine being removed writes a row, so planning refuses (`reachable-unverified`). After part two there is no row, so planning would otherwise treat that machine like one that is switched off, and the owner could approve a "loss" of a machine that is alive but blocked by our own setting. To keep planning where it is:

5. `peerRaw` throws a distinct `GraphPeerPolicyBlocked` (a subtype of the existing unavailable error, same message `graph-bootstrap-peer-unavailable`) for this case, so callers that only check unavailable are unchanged. `synchronizeFrontiers` returns, for each machine it probed in that call, whether **any** of its calls (`frontier` and every `frontier-page`) was **policy-blocked**: at least one candidate URL was refused locally and no candidate produced an observed response. (Timeouts and transport errors alongside a refusal still count as policy-blocked. A call where every candidate only timed out does not.)
6. `assertMemberLossPlanningFresh` (its signature gains the list of removed machine ids, passed from GraphOwnerMemberLossPlanning.ts:18) already runs `synchronizeFrontiers` itself before its check (ConversationGraphDefault.ts:299), and uses the result of that same call. It refuses:
   - with `graph-loss-planning-route-not-allowed` when **any** probed machine was policy-blocked, whether it is being removed or kept. That matches today, where a row for any historical member blocks planning.
   - with `graph-loss-planning-target-unprobed` when a machine being removed has no probe result in that call, **or** its endpoint resolver returned no candidate URL at all (nothing was refused and nothing was tried). The planning installed-roster check (GraphOwnerMemberLossPlanning.ts:22-24) already rejects a removal target outside `roster()`, so this is a backstop, tested separately from a completed probe whose requests all timed out.
   Nothing is stored between calls, so there is no "not probed yet" state: planning always decides on the probe it has just completed, including as the first action after a restart.
7. **Explicit exception:** a boot-marked 503 (`x-instar-boot-state: starting`) is an observed HTTP response that the existing BootReadiness rule classifies as unavailable. For items 5 and 6 it counts as no response, so a refused candidate plus a boot-marked 503, in either order, is policy-blocked and writes no row.

So planning stays blocked for a machine our own setting refuses, as it is today. Only the sticky, never-clearing form of the block goes away.

Side effects on other `peerRaw` callers:

- Bootstrap discovery (:240) already treats `response-unverified` and unavailable alike (`refused: false`), so it is unchanged.
- The source-session status poll (:329) now retries a locally refused route until its existing give-up limit, where before it failed fast. That is bounded by the existing limit, which this spec leaves unchanged, and the open-step log keeps the reason.

Existing rows written by a local refusal are not rewritten. A row does not record its origin, so clearing one by guess would fail open. For a peer that can still be observed, the row clears the normal way on the first verified observation. That observation also requires that peer's membership and negative-membership hashes to match ours (`observe()` refuses with `peer-behind` otherwise), so for the Studio's possible row for the M5 it waits for the membership recovery.

## 4. Graph recovery is decided separately

Review found that the graph's recovery is a bigger question than this spec:

- The M5's signed membership (publication `2cce4a68…`, epoch 1) has two members: the old Studio m_03b30f5b and the M5. The new Studio, the Mac Mini, Mama PC and the laptop are paired but not signed members.
- The old Studio was revoked by hand on 2026-11-21 (registry `revokeReason: "Removed via CLI"`). The member-loss flow records its own reason ("Conversations permanent loss <request>", GraphOwnerMemberLossNativeAdministration.ts:41) and refuses a machine revoked outside it: in the planning installed-roster check (GraphOwnerMemberLossPlanning.ts:24) and in the native step (:40).
- The M5's boot restore cause on 1.3.2147 is `graph-bootstrap-native-roster-transition-unverified`, the same mismatch.
- The M5 holds a durable `authorization-refused` row for m_03b30f5b, which also blocks planning.

So recovery is a choice between (a) recovering this graph and (b) starting a fresh graph from the current machines. The Chief of Staff decides it, or takes it to the owner (7dcb5963). The comparison is due 2026-11-29 13:00 PT. Nothing in this spec depends on that choice. Parts one and two are prerequisites for both options, but neither option is complete with them alone. Both need the Studio to reach the M5 over the allowed route (part one). A fresh graph started on the Studio stops at bootstrap discovery (`graph-bootstrap-publication-unknown`, ConversationGraphDefault.ts:236-246) while the M5 is unreachable. Once reachable, the M5 answers with its existing publication, so a fresh graph also needs the M5's old graph state settled first. Both options need a locally refused route not to leave a sticky latch (part two).

## 5. Out of scope, with reason

- **Allowing plain http over Tailscale** for credential-bearing calls. This is a deliberate security rule. Chief of Staff f49a3898: "Widening a credential rule is a security trade-off that needs Justin's explicit yes, and (b) needs none." Not requested.
- **The six non-graph callers that omit the list.** They are not part of the Conversations stall, and changing each one changes where that feature can send a credential, so each needs its own check. They get one consistency pull request of their own (section 9).
- **Clearing existing refusal rows**, whether from a local refusal or a real one. See part two and section 4.
- **Binding each machine to one exact hostname** for the bearer. That is a new trust mechanism, so it needs its own spec.
- **A status view for graph open steps.** Today the surfaces are the server log line (once per reason change, `noteOpenStep`) and the DegradationReporter event.
- **Graph recovery** (section 4): decided separately.
- **The unreliable `graph-default-peers` test** ("negative role evidence"). It is owned by Scaling (10eccda6). Part two changes what a never-contacted peer produces, so that rewrite is checked against this change before either merges.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Graph peer call: may this candidate URL carry a signed packet or bearer token (`isPeerUrlAllowedForCredentials` with the operator suffix list) | invariant; basis: irreversible-consequence; evidence: a bearer token sent to a stranger's host cannot be recalled (spec peer-credential-guard-tailscale-coherence) | Existing guard, unchanged. This spec only passes the operator list into the two graph calls. The list is operator configuration, not agent judgment. |
| Graph peer call outcome: no observed response counts as unavailable, an observed bad response counts as unverified | invariant; basis: enumerable-domain; evidence: the outcome set is closed (OK, non-OK status, unreadable or unprovable body, no response observed), and with no response there is no peer evidence to weigh | The trade-off behind it (no response means non-blocking for the durable latch) is the existing rule for unreachable peers. This spec moves one case into that class. |
| Member-loss planning refuses while any probed machine was policy-blocked, or a removal target is unprobed | invariant; basis: irreversible-consequence; evidence: declaring a live machine lost discards its custody evidence and cannot be undone, and policy-blocked (a local refusal with no observed response) is a fact of this call, not a judgment | Only adds refusals, and keeps today's planning result for this case. The owner's member-loss approval remains the authority for every real loss. |

## Fixed limits

fixed-limits: none (no new rates, counts, sizes or thresholds; the status poll keeps its existing give-up limit).

## Multi-machine posture

- **`multiMachine.peerUrlAllowlist`:** an existing per-machine config key, read by every peer caller on its own machine. This spec adds no new surface. Drift between members is safe: a member without the list sees the peer as unavailable, which is non-blocking after part two. Making the key shared across machines would change every caller at once, so it is not done here.
  machine-local-justification: operator-ratified-exception ref=37ac75341
- **Refusal rows:** per-publication signed state on the machine that observed them, as today. This spec only stops writing one class of them.
  machine-local-justification: physical-credential-locality impossible-because="each-row-is-signed-by-and-judged-against-this-machines-own-signing-key-and-identity-epoch-store" permanence=permanent

## Frontloaded Decisions

- Suffix value: `tail064b16.ts.net` only, never `ts.net` (Chief of Staff 371acaa2, quoted in section 2).
- Plain http over Tailscale stays refused (Chief of Staff f49a3898, quoted in section 5).
- Where the list is set: the Studio only, by me, through its Stewardship turn (a file edit plus a restart), keeping and recording its current value.
- Local-refusal rows for live peers are not auto-cleared (part two).
- Part two is on by default, with no switch: it moves one case into a class the code already has (unavailable).
- Order of delivery: one pull request with parts one and two (they touch the same calls). Graph recovery is chosen separately (section 4).

## Open questions

*(none)*

## 6. Tests

Both parts go through the real `peerRaw`, replication runtime and frontier, with only fetch and the endpoint resolver stubbed, as tests/integration/graph-default-peer-refusal.test.ts already does. The assertions check row files on disk, not mocks.

- **Part one, custody.** A `tail064b16.ts.net` https endpoint is not contacted without the list, another tailnet is not contacted with it, and ours is contacted with it.
- **Part one, replication.** The same three cases through `ConversationGraphReplicationRuntime.request`, asserting the bearer request reaches only ours. Also a registered target whose advertised URL names a different host under the allowed suffix: the request is sent with the bearer (documenting the trust in section 2); the test host then refuses.
- **Part one, wiring.** A behaviour test that builds the graph from a config object containing the list and observes that the guard receives it, including a pre-existing suffix distinct from the tailnet suffix. The drafted source-regex test is replaced.
- **Part two.**
  - Member-loss planning, removing a member whose candidates are all refused locally: refused with `graph-loss-planning-route-not-allowed`, no row written.
  - One candidate refused locally and one timing out, in both orders: planning refused the same way.
  - Timeouts only (control): planning not refused for this reason.
  - Removing machine A while kept machine B is policy-blocked: refused with `graph-loss-planning-route-not-allowed`.
  - A removal target with no probe result, and one whose resolver returns no candidates: both refused with `graph-loss-planning-target-unprobed`.
  - A refused candidate plus a boot-marked 503, in both orders: planning refused with `graph-loss-planning-route-not-allowed`, no row written.
  - Planning as the first action after a restart: the same results, because planning uses its own probe.
  - The same member once an allowed route answers: no longer refused for this reason.
  - Every URL refused locally: zero requests, the open step is logged, no row is written, and the DegradationReporter event carries reason `graph-peer-frontier-peer-unavailable` (asserted on the reported event, so a rename cannot drop it silently).
  - A refused URL plus a 500, in both endpoint orders: a `response-unverified` row.
  - A 401: an `authorization-refused` row.
  - A cold baseline: positive custody still fails `cold-unverified`.
- The existing graph default unit and integration files touched by the change run whole on the exact head.

## 7. Rollout and rollback

- **Part one** ships inert on a machine with no list. On a machine that already has a list, graph calls start trusting its suffixes at the update. Before the pull request merges I record each paired machine's current list (the M5's is empty) and which suffixes its graph calls will newly trust, in the pull request. Undoing that on a machine with no edit means reverting the code; restoring the Studio's recorded value only undoes the Studio's edit. It takes effect when a machine's config is edited and its server restarted. Restoring the recorded value (edit plus restart) undoes it on the Studio.
- **Part two** is active from the update. Undo means reverting the commit. Removing the suffix does not undo part two.

## 8. Verification after it is live

Before merge: one health request from the Studio to `https://sagemind-m5pro.tail064b16.ts.net:8443`, through Stewardship's turn system, recorded in the pull request. This shows the route the tests stub really works from the machine that failed.


- On the Studio, after its list is set and it restarts: a graph call to the M5 gets a response on `https://sagemind-m5pro.tail064b16.ts.net:8443`. (A refused candidate URL may still be logged when another candidate answers, so the log line alone proves nothing either way.) Because the Studio is not a signed member of the M5's graph, this proves the route works, not that sync has resumed. Sync resumes through the recovery option chosen in section 4.
- On any machine: a call whose candidates are all refused locally ends unavailable (`graph-peer-frontier-peer-unavailable`) and writes no new refusal row. A refused candidate followed by a 500 still writes a `response-unverified` row.

## Maturation plan

Part one adds no new behaviour without an operator setting that already exists and is honoured elsewhere. Part two is a default-on correction that replaces a sticky, never-clearing block with the existing unavailable class, and keeps member-loss planning blocked for that case using the probe planning runs itself (items 5 and 6).

- **test-agent-live:** the integration cases in section 6 run the real `peerRaw`, replication runtime and frontier on a throwaway pair (setupGraphRuntimeFixture), with only fetch and the resolver stubbed.
- **dev-agent-live:** live on the development agent from the release that carries it. Part one becomes active on the Studio once its list is set (one edit plus a restart, through Stewardship).
- **fleet:** the same release; part one is inert on any machine without a list, and part two is ungated (Frontloaded Decisions).
- **graduation criterion:** within 7 days of the Studio's list being set, the Studio records at least one graph call to the M5 that gets a response on the tailnet https route (section 8), and no new refusal row is written on any machine for a call whose candidates were all refused locally. A zero count of calls is not a pass.
- **dark-window:** none; the change is live on release. If the criterion is not met within 14 days of the release, the reason and a new date are recorded on CMT-082.
- **ladder:** not applicable: on-by-default correction plus an existing operator setting (no switched-off feature)

## 9. Tracked next steps

- The six non-graph callers that omit the list (section 1): one consistency pull request after this one merges, with the reviewer confirming each call site sends only to registry peers, in the queue by 2026-12-04 (Chief of Staff aa622bc1). <!-- tracked: CMT-099 -->

  > **CMT-099** — "PR in the Studio test queue by Fri 4 Dec 18:00 PT, after the graph PR merges"
- Graph recovery (section 4): the Chief of Staff chose a fresh group with all five machines plus a tool that re-creates the owner's 21 conversation groups (message 26d9dcdb). <!-- tracked: CMT-097 -->

  > **CMT-097** — "Approvals answer + spec link to CoS Mon 30 Nov 12:00 PT; tool PR in the Studio test queue Tue 1 Dec 20:00 PT"

