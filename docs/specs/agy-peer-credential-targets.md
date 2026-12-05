---
title: "Antigravity's peer calls send the agent's token only to guarded addresses and never follow a redirect"
slug: agy-peer-credential-targets
date: 2026-12-03
author: echo (echo-gemini-support)
status: draft
parent-principle: "Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions"
eli16-overview: ../eli16/agy-peer-credential-targets.eli16.md
tracks: "Private security ledger, Pass 2 cycle 17 (owner echo-gemini-support, PR by Fri 4 Dec 2026 12:00 PT); Chief of Staff 9008d425 (2026-12-03 22:21): Tier 2 with a spec"
review-convergence: "2026-12-04T06:40:57.019Z"
review-iterations: 6
review-completed-at: "2026-12-04T06:40:57.019Z"
review-report: "docs/specs/reports/agy-peer-credential-targets-convergence.md"
related-work-review-sha256: 7055658d839b42f04444335a65c02f21d6a7b869d8bb51c63972c5814009b61e
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (echo-gemini-support), agent approval: amends neither the constitution nor a CODEOWNERS path; Chief of Staff 9008d425 (2026-12-03 22:21) chose Tier 2 with a spec; converged at round 6 per the report"
---

# Antigravity's peer calls: token only to guarded addresses, no redirects

Public text for this change stays class-level until the fix is released and installed (security-review instruction). This spec describes what is wrong and how it is fixed. It gives no recipe.

## 1. Problem

Some of the Antigravity framework's calls to the agent's own other machines (merged in #4209) carry the agent's bearer token. In one fallback path they did not apply the shared peer-URL credential guard (`isPeerUrlAllowedForCredentials`, `src/server/peerUrlGuard.ts`) that the graph, pool and guard-posture callers apply, and their token-bearing requests did not refuse redirects, which that guard's contract requires. The calls are:

- peer quota readings and wall notices;
- the credit-verification holder handshake;
- the internal Gemini day counts.

Two defects, separately: (a) the missing address check is only on the path taken when the mesh resolver returns no machines (when it returns machines, their addresses have already passed the guard inside the resolver); (b) the missing redirect refusal applies to both paths.

**Terms used below.** The *mesh resolver* is the part of the server that finds this agent's other machines and picks a checked address for each. The *machine registry* is the stored list of those machines with each one's last-known address, which is not identity-checked. A *quota wall* is when an Antigravity account has used up its included allowance. At a wall, a *paid run* can use the account's paid credits, but only after the *holder handshake*: this machine asks every other machine that might be using the same account to pause it (a hold), so two machines never spend on one account at once. A machine that cannot be asked counts as an *unreachable holder*, and the paid run waits.

## 2. Design

One helper, `agyCredentialedPeerTargets` (new file `src/providers/adapters/antigravity-cli/peerTargets.ts`), decides the targets for all three call kinds.

1. **When the mesh resolver returns any machines, use exactly those** (today's behaviour, unchanged). Those addresses have already passed the guard inside the resolver.
2. **Only when it returns none**, take each registry machine other than this one that has a `lastKnownUrl`, and keep it only if `isPeerUrlAllowedForCredentials({ url, kind: 'last-known-url' }, config.multiMachine.peerUrlAllowlist)` says ok. That is the same call, with the same operator suffix list, that the resolver and the graph and pool callers already make. The fallback trigger is deliberately unchanged, so this fix never adds a token recipient that today's code would not have used: it only removes unchecked ones.
3. **A refused address is reported, not silently skipped.** That is the guard's own contract ("refused VISIBLY — never silently skipped") and the GUARD-POSTURE-ENDPOINT-SPEC pattern of a named rejected row. The helper returns refusals beside the targets: the registry addresses the fallback refused, plus the resolver's `ropeRefusals` for lower-priority addresses of machines it did return. A machine the resolver dropped entirely while returning others is not in its output and is not reported here; the guard-posture pool view already names every machine and its refusal. The wiring logs one warning line when a (machine, reason, source) entry newly appears among the refusals, compared with the previous successful selection: one warning per run of consecutive successful selections that contain it. The source is part of the key, so an address refused first as a spare beside a working one, and then by the fallback when that machine is no longer asked, is logged again with the new consequence. That state is one per server, kept inside the single wiring function all three callers use, so a refusal is logged once, not once per caller. A pair that stays refused across polls is not logged again; one that clears and later returns is logged again, as a new incident. A `discovery-failed` round is no evidence that a refusal cleared, so it leaves the remembered set as it was; only a successful selection replaces it. The line names the machine id and reason code, never the token. The address is left out of that line too, which keeps logs class-level.
3a. **A failed discovery is not "no machines".** If reading the mesh or the registry throws, the helper returns a distinct `discovery-failed` outcome with no targets, not an empty list. Readings treat it as "no peers this time" (today's behaviour). Day counts now do the same; today a throw there escaped as an unhandled rejection from the background pull, so this is a small fix. The holder handshake treats it as an unreachable holder (see below), so a paid run never goes ahead because discovery failed. A successful read that finds no other machine is still the single-machine case.
4. **A machine with no address at all** (not in the mesh and no `lastKnownUrl`) is handled as today: it is not asked. Changing that would change behaviour outside this fix (section 6).

Every token-bearing request in these three paths sets `redirect: 'manual'`: the GET and POST in the peer readings (including the readings module's own default POST), the holder handshake POST, and the day-count GET. A 3xx answer is returned to the caller as that status, the request is not followed, and the token is never re-sent. Readings and day counts treat it as no answer; the handshake treats it as described below. Only the handshake POST cancels a redirect's body at once (it is the call on the spend path); the two GET paths leave an unread 3xx body exactly as they leave any unread error body today, and never re-send the token. This matches the guard's documented redirect rule.

The three call sites now call one wiring function (`agyPeerTargetsFor`) instead of three hand-copied target lists, so they cannot drift apart again.

What does not change: no new route, no new config key (the existing `multiMachine.peerUrlAllowlist` is read), no new store, and no change to the guard itself. The mesh path and the response handlers stay as they are, except that the holder handshake also reports refused machines (below).

### What a refusal does to each feature

When the mesh has no addresses and a registry address is refused, that machine is simply not asked:

- **Quota readings:** that peer's reading is missing, which the readings code already treats as "no reading from that machine" (the same as a peer that does not answer).
- **Holder handshake: the counted set is unchanged; one admission outcome changes on purpose.** Today, when the mesh returns none, the handshake asks every registry machine with an address. One that does not answer counts as an unreachable holder, which defers the run (`holder-unreachable`, `admission.ts`). One that answers "I do not hold this account" (`notHeldHere`) drops out, and the run can go ahead. After the fix the same machines are counted. A machine whose address the guard refuses is not sent the token, and `makeAgyHolderAckFns` (`creditVerificationHoldRoute.ts`) returns it as an unreachable holder (`reachable: false`, detail "not asked: address refused by the credential guard"). The deliberate change: such a machine can no longer drop out by answering `notHeldHere`, so a run it would previously have let through now defers. That is intended. A "not held here" answer from an address the guard would not trust is not evidence the run is safe, and no verified route to that machine exists in this case (if the mesh had one, the mesh would have returned machines and the fallback would not run). The waiting run's detail names the machine and the guard refusal, and the refusal log line says the same, so the cause is visible. Only fallback refusals produce these entries. The resolver's per-address refusals are diagnostics for the log only and never become acknowledgements.

  **Who this affects in practice.** When the mesh is wired, the resolver and the fallback read the same machines and apply the same guard, so a machine the mesh refused is refused again by the fallback. A pool whose machines are reachable only at addresses the guard refuses (for example, plain http over a private overlay network, which the guard's own spec refuses) therefore has its Antigravity paid runs held back at every quota wall until a guard-accepted address exists. That is the intended security trade: the token must not go there, and a confirmation over such an address is not trustworthy. The visible signals are the refusal log line, the waiting run's detail (which names the machine and the guard refusal), and the credit-verification record's existing state for a postponed run, with its logged reason. The refusal is never turned into a success: the run keeps waiting, and the reason is kept. An owner-facing notice for a pool stuck in that state is not added here (a new notice source has its own requirements); it is tracked as follow-up commitment CMT-2692 <!-- tracked: CMT-2692 -->, owned by this session, due 2026-12-10, together with the holder-membership question below. A `discovery-failed` outcome gives one unreachable entry; today a throw from the peer list already rejects the handshake and admission defers on it (`admission.ts`, the catch around the handshake). Machines the resolver dropped while it returned others are not counted, as today.
- **The release after a hold** re-checks each saved address against the current selection before sending the token again. An address no longer selected (for example, an allowlist suffix removed since the hold, or the mesh switching that machine to a different address) gets no release; that peer keeps the account held until the hold's existing time limit, so its own runs on that account wait until then. A failed discovery at release time sends no release, for the same reason.
- **A redirect answer in the handshake:** the POST transport (`makeAgyPeerPost`) returns a 3xx status without reading or decoding its body, and cancels that body at once so an open response cannot hold the connection past the cap; and `ackFromHolders` classifies the status before the body. A 3xx becomes an unreachable holder (`reachable: false`, detail "redirect not followed"), because the answer says nothing about the holder's state, and admission defers the run. A `notHeldHere` body is accepted only on a 2xx answer. A 404 keeps today's compatibility rule (a peer on an older release with no hold route is unreachable, so the run defers), now even when its body carries `notHeldHere`. Any other status (for example a 500) keeps today's mapping: a reachable holder with no durable hold, so admission refuses that run (`holder-not-quiet`). Today any body with `notHeldHere` drops the machine out regardless of status, so a non-success answer could remove a holder; that is closed. Both outcomes block spending; the difference (defer vs refuse) is today's and is kept.
- **Day counts:** that peer's count is not added. The counts pace the internal Gemini key's shared daily limit, and that key runs only on a verified free-tier project. An under-count can make the key reach its daily limit sooner, which shows up as rate-limit answers, never as a charge. The local count still applies.

## 3. Security

- **Confidentiality of the token:** after this change, a token leaves the machine only for a mesh-verified address or an address the shared guard accepts. That is the same bar every other Instar peer caller meets.
- **Redirects:** no token-bearing request in these paths follows a redirect, so an accepted address cannot hand the request on to another host.
- **Logs:** a refusal line carries the machine id and the guard's reason code only. The token is never logged.
- **No new recipients:** the fallback trigger is unchanged (mesh returns none), so the fix only removes unchecked recipients. Positive holder answers come from the same set of machines as today.
- **Mesh addresses are guard-accepted, not identity-proven.** This change does not add destination authentication; the guard spec covers it in its own section 4.3.
- **Residual:** a host the guard accepts (a private-network address, a known tunnel suffix, or an operator-listed suffix) still receives the token. That is the guard's accepted trust model, owned by its own spec. This change does not widen or narrow it.

## 4. Tests

- **Unit (`tests/unit/agy-peer-targets.test.ts`):** when the mesh returns machines, exactly those are used and no registry address is added (mixed case, a test of the helper's contract rather than a production scenario: the wiring reads both lists from the same active-machine read, so a guard-accepted registry machine is normally in the mesh too; only the mesh machine is a target). The resolver's rope refusals are carried into the refusals. A discovery read that throws gives `discovery-failed`, while a successful empty read gives an empty list. Every discovery read in the wiring (mesh, registry, this machine's id) is inside the selection's failure handling, so the day-count pull can no longer reject. Foreign hosts are refused and reported with the guard's reason. Private-network and known-tunnel addresses are kept. An operator suffix is honoured. Self is skipped. The no-redirect wrapper sets `redirect: 'manual'` and keeps the caller's other options. A source scan of the wiring checks that no call site reads `lastKnownUrl` directly, and that every token-bearing fetch in the three paths (and the readings module's default POST) sets `redirect: 'manual'`.
- **Unit (handshake):** `discovery-failed` gives one unreachable entry and admission defers. Through the real POST transport against a local server, a 3xx answer with an unreadable body gives an unreachable entry without decoding, and admission defers; a 3xx with a `notHeldHere` body likewise defers; a 2xx `notHeldHere` still drops out; a 404 with `notHeldHere` is unreachable (older release); a 500 with `notHeldHere` does not drop out, and admission refuses (`holder-not-quiet`). A handshake reads discovery exactly once. A machine with a refused mesh candidate and an accepted registry address (mesh empty; a contract test, reachable in production only when the resolver drops a machine for a reason other than the guard) gets one real handshake post and no synthetic unreachable entry. With one refused machine, `ackFromHolders` returns it as `reachable: false` with the guard detail and never posts to it. With that ack, admission returns `holder-unreachable` with its postpone flag set.
- **Unit (release):** after a hold, removing an allowlist suffix stops the release to that peer, while a still-selected peer gets it.
- **Unit (refusal reporting, continued):** the same address refused as a spare and then by the fallback logs twice; a redirect whose body is left open returns promptly and its connection closes; two same-reason refusals for one machine in one selection log one line; refusal → discovery failure → same refusal logs once; refusal → successful selection without it → same refusal logs twice.
- **Unit (refusal reporting):** the first refusal for a (machine, reason, source) entry logs one line with the machine id and reason; a repeat logs nothing; a new reason for the same machine logs again. The token never appears in the logged text.
- **Real request path (unit, real sockets):** two local HTTP servers on 127.0.0.1. Server A, an address the guard accepts, answers a token-bearing request with a 302 to server B. Server B must receive no request: that proves the redirect is not followed (a cross-origin redirect would strip the header anyway, so the baseline failure being shown is redirect following, not a header leak). A registry machine whose address the guard refuses (a TEST-NET address, `203.0.113.0/24`, over http) must receive no connection attempt; this is observed through the real `fetch` call path, with a recording wrapper that passes calls through. The same file carries baseline cases that reproduce main's behaviour on the same sockets and pool: a token-bearing fetch without `redirect: 'manual'` reaches server B (redirect following), and main's unguarded fallback rule selects the refused address (dispatch to it). Both baseline cases pass (they demonstrate the two failure classes), and the fixed-path cases beside them observe, separately, that server B receives no request and that no request is dispatched to the refused address. These are observations of redirect following and of dispatch; the tests do not claim to observe token receipt by an outside host. The run's output is recorded in the pull request.
- **Integration and end-to-end:** no new route or boot path. The existing Antigravity wiring suites (`tests/unit/antigravity-server-wiring.test.ts`, `tests/unit/antigravity-peer-readings-and-signin.test.ts`) run unchanged and must stay green, and the change runs in the full Local Verify suite before merge.

## 5. Rollout and rollback

The fix is live on release, with no switch. A switch would mean shipping a path that sends tokens to unchecked addresses, so it is not offered. Rollback is a revert of the pull request. Nothing is migrated or stored.

## 6. Out of scope, with reason

- **Holder membership** (which machines should count for the spend handshake) is unchanged. A machine with no address is not counted, a machine the resolver dropped is not counted, and a registry machine that has left without being removed still defers runs while the mesh is empty, all as today. Whether that membership is right is a credit-verification design question, not a token-routing fix. It is tracked in the same follow-up commitment (CMT-2692) <!-- tracked: CMT-2692 -->, owned by this session (the Antigravity parity work), due 2026-12-10.
- **A registry machine the mesh did not return while the mesh returned others** is not asked, as today. Asking it through its registry address would add token recipients (a stale or reassigned address is a known residual in the guard's own spec), so it is not done in a credential fix.
- **The guard's trust model** (which hosts it accepts) belongs to its own spec and is unchanged.

## Symbols and states (Verify the State, Not Its Symbol)

- **Guard refusal → "not asked".** The symbol is the guard's refusal of a registry address. The state it claims is only that this machine could not be asked through an address trusted with the token. It never claims the machine is down. Corroboration: the guard is a pure function of the address and the operator list, so the refusal is exactly what it says. The least-harmful action follows from "unconfirmed": the paid run waits.
- **Redirect answer → state unknown.** A 3xx is the symbol. The state claimed is only that the request got no usable answer; the holder's real state is unknown. So readings and day counts record nothing for that machine, and the handshake records an unreachable holder, which defers the run (the least harmful action for a spend decision).
- **`notHeldHere` → "not a holder".** The symbol is that body field. It is trusted only on a 2xx answer from a guard-accepted address (mesh addresses are guard-accepted too). A 3xx leaves the holder's state unknown (unreachable, defer); a 404 is unreachable (older release, defer); any other non-2xx keeps today's reachable-without-hold mapping (refuse). Peer identity at a guard-accepted address is still not authenticated; destination authentication is covered by the guard spec's own section 4.3 and is not widened or narrowed here.
- **Unmeasurable:** if the registry or mesh read throws, the outcome is `discovery-failed`, never an invented empty list. The holder handshake defers on it; readings and day counts skip that round, as today.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| May this registry address receive the agent's bearer token (`isPeerUrlAllowedForCredentials` with the operator suffix list) | invariant; basis: irreversible-consequence; evidence: a bearer token sent to a host outside the agent's machines cannot be recalled (peer-credential-guard-tailscale-coherence spec) | The existing shared guard, called unchanged. The operator suffix list is operator configuration, not agent judgment. |
| Mesh resolver's machines when it returns any; guarded registry fallback only when it returns none | invariant; basis: irreversible-consequence; evidence: widening the fallback would send the token to more hosts than today, and a token sent cannot be recalled; the trigger is today's, unchanged | The fix only removes unchecked recipients and never adds one. |
| A discovery read that throws is `discovery-failed`, distinct from an empty result | invariant; basis: enumerable-domain; evidence: the read either succeeds (with zero or more machines) or throws; only a success is evidence about membership | The handshake defers on it; nothing else changes. |
| A token-bearing request answered with a redirect is not followed (tests observe that the redirect target receives no request; they do not observe token receipt) | invariant; basis: irreversible-consequence; evidence: following a redirect with the token re-sends it to a host no check approved; the guard's documented rule | Same rule as the guard's own credential read path. |
| A machine whose address was refused counts as an unreachable holder in the spend-confirmation handshake | invariant; basis: irreversible-consequence; evidence: an unconfirmed paid run cannot be undone; today the same machine is counted and an unanswered address already gives unreachable (admission.ts holder-unreachable) | Keeps today's counted set and class. Intended change: such a machine can no longer clear a run by answering from an untrusted address. |
| A handshake answer is classified by status before its body: 3xx is unreachable, `notHeldHere` counts only on 2xx | invariant; basis: irreversible-consequence; evidence: a non-success answer carries no evidence about the holder, and an unconfirmed paid run cannot be undone | Closes the case where a redirect or error body could remove a holder. |
| Log a refusal when a (machine, reason, source) entry newly appears compared with the previous successful selection | invariant; basis: enumerable-domain; evidence: an entry is either newly refused, still refused or cleared, so logging exactly the transitions into refused is complete for each incident and bounded by the pool | Visibility only; it changes no outcome. |

## Fixed limits

fixed-limits: none (no new rates, counts, sizes or thresholds). The existing 10-second request timeouts are not touched by this change; whether the handshake's wait should adapt is a credit-verification question, tracked with the holder-membership follow-up <!-- tracked: CMT-2692 -->.

## Multi-machine posture

- **Target choice:** stateless, computed at call time on each machine from its own mesh view, the machine registry and its own config. Nothing is stored, so nothing replicates or strands when a conversation moves.
- **The refusal log state:** in-memory and non-durable: the previous selection's refusals on the machine that made the selection, so each machine logs its own send decisions. It holds no data another machine needs; a restart clears it and at most repeats one line per refusal.
  machine-local-justification: physical-credential-locality impossible-because="each-line-reports-where-this-machines-own-bearer-token-was-not-sent-and-only-this-machine-made-that-send-decision" permanence=permanent
- **`multiMachine.peerUrlAllowlist`:** an existing key, read exactly as the resolver and the graph and pool callers read it. This spec adds no surface and does not change how the key is set or shared; its posture belongs to the graph-peer-url-allowlist and peer-credential-guard-tailscale-coherence specs.

## Frontloaded Decisions

- Tier 2 with this spec (Chief of Staff 9008d425, 2026-12-03 22:21).
- No switch: the fix is live on release (section 5).
- The refusal log names the machine id and the reason code, never the address (it keeps logs class-level until installed).
- The guard itself is not changed; its trust model stays with its own spec.

## Open questions

*(none)*

## Maturation plan

This is a default-on correction that puts three existing call paths behind the guard every other peer caller already uses. It adds no switched-off feature.

- **test-agent-live:** before merge, the real-request tests (section 4) run on the Mac mini test machine against the fix and against main, so both observations are made on the real request path. The existing Antigravity wiring suites run the real wiring.
- **dev-agent-live:** live on the development agent from the release that carries it.
- **fleet:** the same release, ungated (Frontloaded Decisions). Instar releases go to every agent at once, so a development-agent soak before the fleet would mean shipping the fleet a known token-routing gap for longer. The pre-merge real-path evidence replaces that soak, and the development agent's graduation check below still runs.
- **graduation criterion:** within 7 days of the release on the development agent, Antigravity peer readings still arrive from each machine reachable on the mesh, and each refusal line (which names the machine and reason, never the address) is checked against the guard-posture pool view captured while that refusal is still live, never against a later pool view after the refusal may have cleared. A zero count of readings is not a pass. And at least one Antigravity quota-wall event on a healthy pool goes ahead without being held back by the holder handshake (or, if none occurs in the window, the window is extended and the reason recorded).
- **dark-window:** none; the change is live on release. If the criterion is not met within 14 days of the release, the reason and a new date are recorded in the private security ledger section for this finding.
- **ladder:** not applicable: on-by-default security correction, holding the fleet on the unguarded path is the larger risk

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T06:30:00Z",
  "paths": [
    "src/commands/antigravityWiring.ts",
    "src/providers/adapters/antigravity-cli/peerReadings.ts",
    "src/server/peerUrlGuard.ts"
  ],
  "keywords": [
    "peer url",
    "credential",
    "redirect",
    "lastKnownUrl"
  ],
  "semanticScope": "Where the Antigravity wiring sends the agent's access token when it calls the agent's own other machines.",
  "mergedLookbackHours": 192,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio agent server lists 2 projects; neither concerns peer credential routing.",
      "locator": "evidence:studio-projects-api-2026-12-04T06:20Z",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "docs/specs on origin/main 967c0f10 searched by name (peer, credential, redirect) and by content (lastKnownUrl, isPeerUrlAllowedForCredentials, redirect: 'manual', bearer token; 24 files), then read for whether they decide where a peer token may go. Also searched src/server and src/core for shared authenticated outbound peer request helpers (by export name and by redirect: 'manual').",
      "locator": "repo:docs/specs",
      "matchCount": 7,
      "matches": [
        {
          "ref": "repo:docs/specs/peer-credential-guard-tailscale-coherence.md",
          "decision": "reuse",
          "reason": "Defines the shared peer-URL credential guard and its predicates; this change calls that guard unchanged. Its destination-authentication work (the guard spec's section 4.3) also governs whose notHeldHere answer can be trusted; referenced, not extended here."
        },
        {
          "ref": "repo:docs/specs/graph-peer-url-allowlist.md",
          "decision": "reuse",
          "reason": "Established that peer callers pass the operator's multiMachine.peerUrlAllowlist into the guard; this change follows the same pattern."
        },
        {
          "ref": "repo:docs/specs/GUARD-POSTURE-ENDPOINT-SPEC.md",
          "decision": "reuse",
          "reason": "Origin of the guard and of the rule that a refused lastKnownUrl appears as a named rejected row; this change follows that pattern."
        },
        {
          "ref": "repo:docs/specs/REMOTE-SESSION-CLOSE-SPEC.md",
          "decision": "set-aside",
          "reason": "Same guard-before-token rule for a different verb (remote session close); nothing to share beyond the guard."
        },
        {
          "ref": "repo:docs/specs/mesh-endpoint-http-propagation.md",
          "decision": "set-aside",
          "reason": "Covers how mesh endpoints are advertised; this change consumes the resolver's output and does not change advertising."
        },
        {
          "ref": "repo:src/server/poolPeerFetch.ts",
          "decision": "set-aside",
          "reason": "Shared guarded pool transport; its fallthrough is GET-only and it takes the strict default with no operator list, while two of these calls are POSTs and the handshake needs its own status mapping. Reusing it for the GET readings alone would split one call family across two transports."
        },
        {
          "ref": "repo:src/server/desktopPeerRopeFetch.ts",
          "decision": "set-aside",
          "reason": "Searched all of src for a shared authenticated outbound HTTP client (export names such as client, outbound, authed or bearer fetch, and every use of redirect: 'manual'): none exists; 27 files each set redirect: 'manual' inline. desktopPeerRopeFetch (signed desktop rope requests) is the closest and is specific to the desktop mesh, so this change follows the per-caller pattern in one Antigravity helper."
        }
      ],
      "limit": "Candidate specs were selected by filename and by literal content strings, then read for meaning; a spec governing the same decision in entirely different vocabulary could be missed."
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Changed-file lists of all 304 open pull requests (300 in the first pass, the remaining 4 paginated separately) searched for antigravityWiring, peerReadings, peerUrlGuard, peerTargets and creditVerificationHoldRoute, plus titles for the keywords. None touches those files; three titles mention credentials about unrelated surfaces.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 0,
      "matches": []
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "All 247 pull requests merged since 2026-11-26 searched the same way.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged+merged%3A%3E%3D2026-11-26",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4209",
          "decision": "extend",
          "reason": "Introduced the Antigravity wiring and its peer calls; this change narrows where those calls may send the token."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Studio project registry and commitments for Antigravity parity; the private security ledger section assigns this fix to this session.",
      "locator": "evidence:echo-security-ledger-pass2-cycle17",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Tracked commitments

Frozen excerpt of the carrier named by this spec's tracked markers (generated ledger: `docs/specs/carriers/agy-peer-credential-targets.json`):

> **CMT-2692** — "Antigravity spend-handshake work left by the peer credential fix: decide holder membership (stale registry machines, machines without an address, machines the mesh dropped, this machine's own row when its mesh id is unknown); decide whether the 10-second handshake wait should adapt; add an owner-facing notice when a pool keeps waiting because every peer address is refused by the credential guard. "

The ledger is generated from the commitment registry; coverage of each marked item is a reviewer check.
