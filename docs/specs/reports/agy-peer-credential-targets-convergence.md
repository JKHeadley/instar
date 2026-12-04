# Convergence Report — Antigravity's peer calls send the agent's token only to guarded addresses and never follow a redirect

**Spec:** [docs/specs/agy-peer-credential-targets.md](../agy-peer-credential-targets.md)
**Slug:** `agy-peer-credential-targets`
**Converged at:** 2026-12-04T06:40:34Z
**Iterations:** 6
**Final-round design findings:** 0

related-work-review-sha256: 7055658d839b42f04444335a65c02f21d6a7b869d8bb51c63972c5814009b61e

---

## ELI10 Overview

When Antigravity on one of the agent's machines talks to the agent's other machines (to share quota readings, to confirm a paid run is safe, and to add up a daily count), it proves who it is with the agent's access token. Normally it finds those machines through the secure connection between them, and those addresses are already checked. When that connection gave no machines, it fell back to a stored address list and sent the token without the check every other part of Instar uses. It would also follow a redirect.

This change makes that fallback use the same check, refuses redirects on every token-carrying request, writes one visible warning when an address is refused, and treats "I could not read the machine list" as its own result instead of "there are no other machines".

The trade-off: if every peer address in a pool is one the check refuses, a paid Antigravity run at a quota wall now waits instead of going ahead. That is deliberate. An answer from an address the check would not trust is not evidence the run is safe. A follow-up (CMT-2692, due 10 Dec) covers an owner-facing notice for that state and the wider question of which machines count.

## Original vs Converged

- **Originally:** when the mesh returned nothing, refused addresses were silently dropped. **After review:** each refusal is reported (one warning per machine and reason per incident, never the address or token), because the guard's own contract says a refusal is never silent.
- **Originally (round 1 revision):** pick an address per machine, adding registry machines the mesh missed. **After review:** reverted. The fallback runs only when the mesh returns nothing, as today, so the fix only removes unchecked recipients and never adds one (Codex round 1: a per-machine fallback would widen who gets the token).
- **Originally:** a refused machine was simply not asked by the spend handshake, which reads as "no objection". **After review:** it counts as an unreachable holder, so the paid run defers. The spec states plainly that a machine which used to clear a run by answering "not held here" from an untrusted address can no longer do so (internal round 2, Codex round 2).
- **Originally:** a redirect "comes back as a failed answer". **After review:** the handshake reads the status before the body. A redirect is unreachable (defer), "not held here" counts only on a success answer, a 404 keeps its older-release rule, and the POST never reads a redirect's body (Codex rounds 2 to 4).
- **Originally:** a failed discovery read looked the same as a single-machine install. **After review:** it is its own outcome; the handshake defers on it, and one selection per handshake gives both whom to ask and whom it could not ask, so the two cannot come from different reads (Codex rounds 1 and 4).
- **Originally:** section 1 named the exact call paths. **After review:** public text is class-level until the fix is installed, per the security-review instruction; attacker wording and ledger ids were removed from code comments (internal round 1).

## Experience fit

- **Goal and source:** the security review's finding assigned to this session, and the Chief of Staff's decision (22:21, 3 Dec: "Tier 2 with a spec"). Under the operator's goal of Antigravity parity, Antigravity must meet the bar every other Instar peer caller meets.
- **Ordinary journey:** a pool whose machines see each other over the mesh behaves exactly as before: same addresses, same answers. Nothing changes for the operator.
- **Contrasting cases:** (a) the mesh is not wired and peers are on the home network or a known tunnel: same as before; (b) a peer is reachable only at an address the guard refuses (for example plain http over a private overlay network): that peer is not sent the token, quota readings from it are missing, and paid runs at a wall defer. The signals are a warning line and the deferral's reason. An owner notice is a tracked follow-up (CMT-2692).
- **Evidence and limits:** the reviewers verified code paths by reading them; the real-socket tests observe redirect following and dispatch, not token receipt by an outside host. Live evidence comes from the graduation criterion.
- **Trust and approval:** no approval or trust surface is added or changed. Repeat asks do not apply.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | Codex (gpt-6.2-astra); internal security, adversarial, decision-completeness; conformance gate (7 flags) | 3 Codex + 4 internal | 1 Codex + 5 internal | 1, 2, 3, 4, 6, Symbols, Decision points, Multi-machine, Maturation, Related work |
| 2 | Codex; internal adversarial, lessons-aware; conformance gate (5 flags) | 2 Codex + 2 internal | 3 Codex + 2 internal | 2, 4, Symbols, Decision points, Fixed limits |
| 3 | Codex (minor issues); conformance gate (5 flags); internal: none | 2 Codex | 2 Codex + 1 internal | 2, 3, 4, Symbols, Maturation, Related work |
| 4 | Codex; conformance gate (4 flags) | 3 Codex | 2 Codex | 2, 4, Related work |
| 5 | Codex (minor issues): 1; internal adversarial: 1 (small) | 2 | 4 Codex + 1 internal | 2, 4, Maturation, Related work |
| 6 | Codex: 1 (release path, fixed after the round and verified by a narrow internal check); internal: none | 0 after fix | 3 Codex + 1 internal + 1 internal (post-fix) | 1, 2, 4, Decision points, Maturation |

Standards-Conformance Gate: ran every round (round 1: 7 flags, round 2: 5, round 3: 5, round 4: 4, round 5: not run separately (rounds 5 and 6 were run back to back; round 6: 7 flags)). Cross-model: codex-cli ran every round; gemini-cli unavailable (not signed in on this machine), grok-build not enabled.

## Full Findings Catalog

### Round 1
- Conformance: Judgment Within Floors (mesh cutoff; lifetime log dedupe), Verify the State (refusal as reachable:false), Bug-Fix Evidence Bar (no real-path reproduction), Maturation Path (ladder exemption), Recall by meaning (filename search), Never Silently Cut (300-PR cutoff). Resolved: per-incident logging, real-socket tests with baselines, all 304 PRs checked, content search of specs, P20 section; the mesh cutoff question was later settled by Codex in favour of keeping today's trigger.
- Codex DESIGN: mesh passthrough lacked an admission contract → traced: the resolver already guards each address; stated in section 1. Discovery failure could bypass confirmation → `discovery-failed` outcome. Per-machine fallback widens recipients → reverted. PRECISION: redirect test claim → reworded.
- Internal: S1 recipe text (fixed), S2 widening (resolved by the revert), A1 wrong redirect claim (fixed), A2 indefinite deferral (counted set kept as today; follow-up CMT-2692), D1 cap and visibility (no new cap needed; visibility stated), SC1 shared log state, I1 markers, I2 to-build labels, I3 universal claim, L1 graduation criterion. All fixed.

### Round 2
- Codex DESIGN: redirect with a notHeldHere body could remove a holder → status before body. Refusal provenance → only fallback refusals become acknowledgements; mixed contract test. PRECISION: "no new deferral" incorrect → restated as an intended change; baseline assertions split; poolPeerFetch considered and set aside.
- Internal DESIGN: R2-1 same claim → "Who this affects in practice" plus CMT-2692; R2-2 dropped-machine refusals had no carrier → clause removed. PRECISION: R2-3 day-count throw escaped → handled; R2-4 marker wording.
- Conformance: timeout cutoff, redirect state, experience, maturation, recall → recorded below.

### Round 3
- Codex DESIGN: transport must skip reading a redirect body; refusal memory across failed discovery. PRECISION: graduation wording; CMT-013 cross-reference. All fixed.
- Internal: converged; R3-1 wording on contract tests, fixed.

### Round 4
- Codex DESIGN: one selection per handshake (made structural with a `select` dependency); 404 rule kept and tested; same-pair dedupe within a selection. PRECISION: tests stated as observations; shared transport search (none exists; set aside). All fixed.

### Round 5
- Internal DESIGN R5-1: the refusal log key lacked the source, so a spare-rope refusal hid the later fallback refusal → key is machine, reason and source; test added. PRECISION R5-2: stale "to build" labels; graduation compared against address the log never prints → fixed.
- Codex DESIGN: a 3xx body left open could hold the connection → POST cancels it; real-socket test. PRECISION: log contract wording; "to build" status; shared outbound client search → all of src searched, none exists.

### Round 6 (cap round)
- Codex DESIGN: the release after a hold re-sent the token to saved addresses without re-checking → release now re-checks against a fresh selection (discovery failure sends none; holds expire by their time limit); unit test added. Fixed after the round; a narrow internal check confirmed the fix and the spec match, with no new design finding.
- Codex PRECISION: two defects named separately in section 1; decision table states what the redirect test observes; graduation compares against a live pool view. Fixed. Related-work PR-description search noted as a limit (below).
- Internal: R6-1 (GET paths leave a 3xx body unread, as today) → stated in the spec; post-fix note on an address change between hold and release → named in the spec.
- Conformance (7 flags): the four carried below, plus "The Agent Carries the Loop" (owner notice deferred: CMT-2692), "Documents Stand on Their Own" (Terms paragraph added in section 1) and a repeat of the 2xx `notHeldHere` trust point (CMT-013).

### Conformance flags carried as signal (dispositions)
- **Judgment Within Floors — 10-second wait:** existing timeout, untouched; whether it should adapt is in CMT-2692.
- **Verify the State — machines the mesh omits, and trust in a 2xx notHeldHere:** holder membership is today's and is tracked in CMT-2692; destination authentication is the guard spec's CMT-013. This fix removes the untrusted-address case and changes nothing else.
- **Security Fixes Keep the Experience Whole / A Refusal Stays a Refusal:** the deferral is the intended security trade; it is visible (warning line, deferral reason, the `deferred` record state); the owner notice is CMT-2692, due 10 Dec.
- **Maturation Path:** Instar releases go to every agent at once; holding the fleet on the unguarded path is the larger risk. Pre-merge real-path tests and the development-agent graduation check stand in for a soak.

## Proportion

Tier 2 (risk floor: a type mention of the config surface). Code: 4 source files and 1 test file, about 300 changed lines; spec about 220 lines. 6 of 6 rounds used (the cap). The rounds kept finding real handshake details, so the count is in line with a change on a spend path. In line for a credential-routing fix that touches a spend handshake.

## Left behind

- Owner-facing notice for a pool stuck deferring, holder membership, adaptive handshake wait: CMT-2692 (due 2026-12-10, this session).
- Destination authentication of peers: the guard spec's CMT-013 (not this session's).
- Gemini cross-model pass: unavailable (not signed in); recorded, not waived silently.
- Related-work search read changed files and titles, not every pull request description; no shared outbound client exists in the source, so a missed overlap would be a pull request adding one.

## Convergence Verdict

Converged at round 6 (the Tier 2 cap). The final round's one design finding (the release path) was fixed and confirmed by a narrow internal check; nothing left changes what gets built. Left-behind items are tracked in CMT-2692 and CMT-013. Approved by the agent (echo-gemini-support): this spec amends neither the constitution nor a code-owned path, and the Chief of Staff's 22:21 decision chose Tier 2 with a spec.
