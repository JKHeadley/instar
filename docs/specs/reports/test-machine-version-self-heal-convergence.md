# Convergence Report — Test-machine version self-heal and out-of-line alarm

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds) through the script; a direct GPT-tier read ran in rounds 4 and 5

The sanctioned script (`skills/spec-converge/scripts/cross-model-review.mjs`) never produced a successful external pass in any round:

- **Gemini (Laptop):** detected as available (`gemini-3.1-pro-preview`), but every call failed. Running `gemini -p` by hand prints "This client is no longer supported for Gemini Code Assist for individuals… migrate to the Antigravity suite". The client is retired by Google. Feedback filed (`fb-b5946d0f-a99`).
- **Codex (Studio, `codex-cli 0.171.0`, ChatGPT account):** detected as available (`gpt-5.5`), every call `degraded: error`. VERIFIED cause (17:45): the script resolves `<repo>/dist/core/crossModelReviewer.js` before the installed package, and the Studio's source checkout carries a stale `dist/` (its tier map still names `gpt-5.5` as `capable`; the installed 1.3.2131 names the GPT-6 family). Codex refuses `gpt-5.5` on a ChatGPT account ("not supported when using Codex with a ChatGPT account"); `gpt-6.2-astra` and `gpt-6.2-sol` answer. The script also swallows the error text (`reason: error`) and offers no model-override flag. Feedback `fb-15744a5a-291` named the pin without the stale-dist cause; the direct fix is CMT-2072.
- **What ran instead (rounds 4 and 5):** `codex exec --json -m gpt-6.2-sol` on the Studio, fed the skill's own `reviewer-cross-model.md` template plus the full spec text. This is a real GPT-tier outside read with the sanctioned prompt, but it is **not** the script's instrumented path: the reviewer could not open the repository and said so, and its findings were folded with the same weight as the internal reviewers'. The frontmatter flag therefore records `degraded-all-rounds`, not a clean `codex-cli:` pass. The approver should read this before applying `approved: true`.
- **Claude clean-door reviewer:** not enabled on this agent.

## ELI10 Overview

Our pull requests are tested on several Macs. The Studio is the lead, and the M5, Laptop and Mini help. A helper's test results only count if it runs exactly the same testing code as the Studio, which the machines check with a fingerprint. On 28 November the M5 sat out for about 13 hours: its version had moved ahead of the Studio's, a maintenance hold switched its helper off, and when the versions matched again nothing switched it back on. A person fixed it in minutes. Justin called that unacceptable.

This spec adds a small "line steward" to every test machine. If a machine's fingerprint stops matching the Studio's because of its instar version, the steward waits until the machine is idle, installs exactly the Studio's version (stepping back if it got ahead), restarts only its server, and the Studio takes it back automatically. If the system switched a machine's helper off with a stated condition for turning it back on ("until the versions match", "until 7 a.m."), the steward turns it back on when that condition holds, in the same single restart. If a person turned it off, or nobody wrote down why, it stays off and an alarm says so. Any test machine out of the line for more than 30 minutes, for any reason, raises one message to the Chief of Staff listing each reason and what is being done; repairs that fail twice raise one more. Justin is told only if the Chief of Staff decides.

The main tradeoff is caution over speed: the steward never cancels a running test, never lifts a hold a person set, never touches the Node runtime in this version (instar cannot verify the Mac app's checksum), and never installs anything but the Studio's exact running version. In exchange, the two common causes of a dropout heal themselves in one restart, and everything else becomes visible within half an hour instead of after a shift.

## Original vs Converged

Originally the design was a loop inside the test-verification service that, when the Studio flagged a mismatch, installed the Studio's version and restarted. Review changed almost every load-bearing part:

- **It would not have fixed the M5.** On a machine without a source checkout, switching the helper off also stops the verification service from being built, so the machine answers 503 and the Studio sees it as unreachable, not mismatched. No mismatch, no repair. The steward now runs outside that service on every test machine, keeps a switched-off machine visible ("off, because…"), and triggers on a clearable hold even when the versions already match.
- **The hold record was the wrong authority.** The first drafts decided by *who* set the hold. The M5's hold was set by another agent session, which would have been alarm-only, so the real incident still would not have healed. Converged: the authority is the hold's declared end condition. "Manual" or no record stays off; a stated condition lifts itself.
- **The repair's own restart would have broken it.** Binding the hold record to the config file's modification time looked safe, but the repair rewrites that file (migrations, live reload), turning every hold into "unknown". Converged: a two-phase record with a hash of the active set stored in config, recovered at boot.
- **The Studio's broadcast was not signed.** The design relied on a "signed" advert that, on inspection, is an unsigned reply. A party on the network path could have named a version and every peer would have installed it. Converged: the block carries its own signature over holder, epoch, beat counter, timestamp and components; peers act only after three distinct fresh beats agree.
- **The updater could not do the job.** The exact-version installer is private, cannot step back, and the only "lock" is bypassed by the manual apply route; the restart path refuses a same-version restart for 30 minutes and drops its flags on retry. Converged: a public exact-version method on the updater with a real lock, a tagged restart that keeps holds and the cascade dampener but bypasses window and cooldown, and flags carried through the deferral state.
- **Node repair was removed from v1.** Repointing the Node runtime without a readable pinned checksum would let any file in a user-writable folder become the server's Node. Node differences are reported, not fixed.
- **The daily 06:40 update job was the cause, not a bystander.** It installed "latest" everywhere, which is how peers got ahead. It now updates the Studio only, and each peer catches up through the steward.
- **Brakes and silence.** Two failed repairs alarm, then retries back off to daily; identical failures stop until acknowledged; a flapping machine or an unstable lead stops repairs until acknowledged; reminders back off and cap; several machines share one message.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes | Standards-Conformance Gate | Cross-model |
|-----------|-----------------------|-----------------|-------------|--------------|----------------------------|-------------|
| 1 | security, scalability, adversarial, integration, decision-completeness, lessons-aware | 36 | 9 | Steward moved outside LocalVerifyService; disable records; cause set with manifest hash; identity fence as install floor; retry ladder; episode file; alarm defaults | ran (12 flags) | gemini degraded: error (client retired); codex not attempted (Laptop auth) |
| 2 | all six | 17 | 11 | `clearsWhen` authority replaces `by`; CAS on config value; signed-block intent; one restart per repair; nested config validator; backup posture; superseded episodes | ran (9 flags) | gemini degraded; codex degraded: error (gpt-5.5 unsupported) |
| 3 | security, scalability, adversarial, integration, lessons-aware | 9 | 15 | Self-signed verifier block; fenceSetHash; installedVersion; lift inside committed restart; PATCH /config mints manual; apply-exact hardening; self-action controller | ran (11 flags) | codex degraded: error (same) |
| 4 | security, adversarial, integration, lessons-aware; codex (direct) | 9 (4 of them overlapping) | 14 | beatSeq/issuedAt replay guard; two-phase fence write; per-fence predicates; lead-side repair permission; lease-holder target rule; manual exits; deferral-state flag; bounded lead-update wait; three-beat stability; lead-unstable breaker | ran (12 flags) | gpt-6.2-sol direct read: 5 design |
| 5 | adversarial, integration, lessons-aware; codex (direct) | 4 (2 overlapping) + codex 4 | 12 | `bootId` in the signed block, `issuedAt`-keyed replay and stability; closed skew-episode ring; whole-subtree config validator; route timeout; quiesce ordering; attempt reservations; one fence authorization matrix with two-phase lift | ran (16 flags) | gpt-6.2-sol direct read: 4 design |
| 6 (cap) | none blocking; codex (direct) 4 design, folded post-cap as clarifications | 0 blocking | 10 | Post-cap clarifications only (see Round 6) | ran (17 flags) | gpt-6.2-sol direct read: 4 design, all clarifications |

Per-round internal reviewer model: `claude-opus-5-5` subagents from a `claude-fable-5-1` authoring session (rounds 1–5).

## Proportion

Tier 2 (security-sensitive: installs, downgrades, fence lifting across machines), 166 spec lines, all 6 rounds of the cap used. ⚠ Heavy for the size, and justified: five of the six rounds removed a defect that would have left the real incident unhealed, let a network party choose a peer's version, or wedged healing right after the lead's own restart (the `beatSeq` finding in round 5).

## Left behind

Precision and long-tail items not iterated on (one line each; none changes what is built):

- Advert field bases: state the 64-byte derivation per field; the `vh3:` + 32-hex fingerprint is 36 characters and fits.
- `peerHealth` is private; the steward's read seam is `peersInfo()` and it keeps its own breaker when no service exists.
- Takeover read of `lineEpisodes` has no response byte cap; one-shot, page it if it grows.
- "3-heartbeat freshness" means full capacity beats; light beats carry the block forward.
- At the 72 h flapping-window maximum the 300-entry ceiling binds first; the truncation alarm covers it.
- Reminder, retry and flapping ladders carry floor + arbiter but no written derivation beyond the 30-minute alarm.
- `until:` horizon and the 16-fence cap are judgment-candidates; a longer hold uses `manual`, a 17th fence is refused and alarmed.
- Takeover budget-of-one can replenish a budget across repeated epoch changes; conservative and alarmed, accepted.
- 30-minute alarm fires while a repair is legitimately waiting (drain, hold): the operator's instruction; the text names the wait.
- Reminders and the alarm session (an agent session, not the alerts topic) follow the operator's instruction (42387526, 0bd122eb).
- The lead-flips-every-tick fixture cannot clear the three-beat gate by design; a second fixture with each target lasting three beats proves restart convergence (added to the test list at build).
- Bearer can mint a clearable fence and force one restart; bearer is full trust on the box, dampener-bounded.
- Peer-written `note` reaches an LLM session: quoted, capped, control characters stripped; residual prompt-injection surface accepted.
- Lead compromise is out of scope; the identity build fence is the backstop.
- The existing `/updates/apply` fallback path is left as is apart from the shared lock.
- ELI16 kept to the operator's view; implementation names live in the spec.

Design findings at the cap (round 6): the six internal lenses reported nothing blocking. The direct GPT read raised four design items against the round-5 text; three were folded as clarifications **after the final internal round and are therefore not re-reviewed** (pending-install rollback on a superseded target; close admission before checking the drain; the A5 wording that still said `manual` is refused "from any caller"), and one is carried as an accepted risk below. Accepted risks, one line each:

- Attempt ownership during a partition: a peer whose lead row is unreadable spends one local attempt; takeover merges local logs afterwards. Bounded to one install, alarmed.
- Lead authority is the peer's own lease view: a legitimately held lease on a bad release drives peers to it; bounded by registry-only installs and the identity fence.
- Full-trust bearer can force one restart (pre-satisfied fence) or re-enable an `unknown` disable; bearer trust unchanged, dampener-bounded.
- Clock dependence of `issuedAt`/`bootId`: a backward clock step stalls acceptance (no repair), never a wrong install.
- Downgrade onto newer-written state: one release wide, same exposure as the existing rollback route; named in B3.
- 06:40 job commitment id is a placeholder until Throughput creates it; without the job change the system still heals, with two restarts per peer per morning instead of one.
- Rollout bootstrap: PR 2 is installed by hand once per test machine; the lead's 30-minute alarm covers a missed one (named in the maturation plan).

## Full Findings Catalog

### Round 1 (initial draft)

Standards-Conformance Gate: 12 possible violations (Judgment Within Floors ×3, Verify the State ×2, Cross-Store Coherence, Bug-Fix Evidence Bar, No Unbounded Loops, Capacity Safety, Person Decides, Maturation Path, Observability). All engaged by the lessons-aware reviewer; 9 agreed and folded, 3 refined.

- **security** (SERIOUS): peer-version-floor misread as an install floor and downgrade refusal misread (DESIGN, folded: identity build fence named); Node repoint without checksum (DESIGN, folded: alarm-only); plain-file disable records liftable by anyone and non-existent "authenticated principal" (DESIGN, folded: route-written records, later `clearsWhen` authority); attempt route reusing the result signature domain (DESIGN, folded: own domain, replay protection); ack route bearer-only (DESIGN, folded: PIN/app/alarm-session, expiry); lead as sole trust source (DESIGN, folded: freshness, epoch binding, registry releases only); three PRECISION citation fixes (folded).
- **scalability** (SERIOUS): skew detection only inside the dispatch loop, which stops when the line is out (DESIGN, folded: steward's own poll); disabled peer returned as `null` → unreachable (DESIGN, folded: served as peer-disabled); unbounded `attempts[]` with per-tick synchronous rewrites (DESIGN, folded: cap, append on change); no durable episode store for flapping and takeover (DESIGN, folded: ring file, adoption); "applier lock" is a boolean bypassed by the manual route (DESIGN, folded: real lock); audit writes per tick (PRECISION, folded: transitions only).
- **adversarial** (SERIOUS): downgrade guard claims factually wrong (DESIGN, folded); disabled peer-only machine invisible so it can never heal (DESIGN, folded: steward outside the service, trigger on clearable record); skew row can go stale after lead restart (DESIGN, folded: boot reconcile, live close); system disable recorded as a person's (DESIGN, folded: `clearsWhen` authority in round 2); lock does not stop 06:40 ping-pong (DESIGN, folded: job targets the lead's version, later lead-only); flapping described two ways (DESIGN, folded: one rule); two machines believing they are lead (DESIGN, folded: holder + epoch binding); Node ABI rebuild (DESIGN, folded: alarm-only); components self-reported (PRECISION, folded: advisory).
- **integration** (SERIOUS): `applySelectedUpdate` location and fence (DESIGN, folded); peer-version-floor (DESIGN, folded); `requestRestart` skips holds (DESIGN, folded: gated path); peer-only machine builds no service when disabled (DESIGN, folded); PATCH /config carries no identity (DESIGN, folded: fence route, later PATCH mints manual); pre-PR-1 peer → false security alarm (DESIGN, folded: `components-unavailable`); single notifier slot (DESIGN, folded: keyed notifier); lease-move strands rows (DESIGN, folded: adoption); CLAUDE.md template + migrator missing (DESIGN, folded); config/migration and backup wording (PRECISION, folded).
- **decision-completeness** (SERIOUS): flapping two behaviours (DESIGN, folded); spacing range breaks its own reason (DESIGN, folded: 25-min cap, later derived); "3 polls" undeclared (DESIGN, folded: breaker state); 14 days undeclared (DESIGN, folded: judgment-candidate); CMT-2397 scope/owner (DESIGN, folded); `peer.enabled` restart need unsettled (DESIGN, folded); four PRECISION wording items (folded).
- **lessons-aware** (NOT CONVERGED): the design would not heal the actual incident (DESIGN, folded as above); `instarVersion` not a fingerprint input, first-differing cause mislabels (DESIGN, folded: cause set, manifest hash); `healed` recorded before re-admission (DESIGN, folded); record vs config drift (DESIGN, folded: CAS); 2-failure stop overreaches its source (DESIGN, folded: alarm then backoff); episode close on one tick (DESIGN, folded: hysteresis); lead restart reopens episodes (DESIGN, folded: boot resume); 06:40 job is the skew source (DESIGN, folded); reminders forever (DESIGN, folded: backoff, cap); waiting records per tick (DESIGN-minor, folded); ranges, default session, maturation, applier location, `lessons-engaged` (PRECISION, folded).

### Round 2

Gate: 9 flags (No Unbounded Loops, Capacity Safety, Judgment Within Floors, Never Silently Cut Data, Verify the State ×2, Self-Heal Before Notify, Near-Silent Notifications, Maturation Path).

- **security** (SERIOUS): SEC-114 cap factually wrong and a weakening (DESIGN, folded: deleted); CAS on mtime self-defeating (DESIGN, folded: config value + record id, later set hash); lease binding source unspecified (DESIGN, folded: in-block holder/epoch); alarm text injection (DESIGN, folded: enumerated codes); signature tuple, ack semantics, replay bounds, downgrade trust (PRECISION, folded).
- **scalability** (MINOR): `clampCoherenceAdvert` drops unknown fields (DESIGN, folded: clamp extension); queueing lock runs back-to-back installs (DESIGN, folded: try-acquire); four PRECISION items (folded).
- **adversarial** (SERIOUS): SEC-114 (DESIGN, folded); no lease epoch or verifier block in the advert (DESIGN, folded); mtime CAS defeated by migrations (DESIGN, folded); `superseded` counted as flapping (DESIGN, folded: excluded, plus lead-update-pending wait); ack expiry vs trailing window (DESIGN, folded: ack resets count); job cannot reach the exact-version path (DESIGN, folded: route, later lead-only); `restartDeferral` repointing meaningless (DESIGN, folded: install clears it); three PRECISION (folded).
- **integration** (SERIOUS): `gatedRestart` private/positional, `applyExactVersion` belongs on AutoUpdater (DESIGN, folded); same-version cooldown swallows attempt 2 (DESIGN, folded: tagged bypass); advert clamp and lead naming (DESIGN, folded); PATCH /config one-level merge wipes the subtree (DESIGN, folded: nested validator); backup restores a signed record (DESIGN, folded: blocked prefix); quiet line never proves `healed` (DESIGN, folded: probe, clock on admission); migrateConfig gate convention, floor wording, rollback wording, deferral wording (PRECISION, folded).
- **decision-completeness** (MINOR): undeclared history limits (DESIGN, folded); flapping re-arm a no-op (DESIGN, folded: ack resets count); `healed` extends the clock (DESIGN, folded: clock on `inLine`); eight PRECISION (folded).
- **lessons-aware** (NOT CONVERGED): the M5 fence is an agent's and would be alarm-only (DESIGN, folded: `clearsWhen` authority); second restart on a peer-only machine refused by the cooldown (DESIGN, folded: one restart, lift inside it); ELI16 misleads (DESIGN, folded); four PRECISION (folded).

### Round 3

Gate: 11 flags.

- **security** (SERIOUS): "holder-signed advert" does not exist, answers are unsigned (DESIGN, folded: self-signed block); `apply-exact` any version under bearer, tunnel-reachable (DESIGN, folded: loopback, step-up, lead-equality); accessor names, validator scope, lift re-check, `until:` validation, git-sync mechanism (PRECISION, folded).
- **scalability** (SERIOUS): same unsigned-advert finding (DESIGN, folded); `lineEpisodes` read kind, poll duplication, ring ceiling (PRECISION, folded).
- **adversarial** (SERIOUS): single `fenceRecordId` vs several records (DESIGN, folded: `fenceSetHash`); `lead-update-pending` undetectable (DESIGN, folded: `installedVersion`); lift-before-restart while held (DESIGN, folded: lift inside committed restart, `restart-pending`); four PRECISION (folded).
- **integration** (MINOR): the advert block is not holder-signed (DESIGN, folded); dampener coupling, probe signature, backup prefix, deferral timer, dev-gate precondition, route caller (PRECISION, folded).
- **decision-completeness** (MINOR): no DESIGN; `lead-update-pending` undetectable, accessor names, cross-boundary job line, config type (PRECISION, folded).
- **lessons-aware** (one DESIGN): PATCH /config habit bypasses the fence route (DESIGN, folded: mint manual record, CLAUDE.md line); gate flags engaged: F1/F2/F11 disagreed with reason, others folded as precision; ELI16 item 2 (PRECISION, folded).

### Round 4

Gate: 12 flags.

- **codex gpt-6.2-sol (direct read)** (SERIOUS): advert replay inside an epoch (DESIGN, folded: `beatSeq`, `issuedAt`); config and fence file not atomic (DESIGN, folded: two-phase pending→active with boot recovery); per-fence predicates vs full-match requirement (DESIGN, folded); no repair-permission contract for the peer (DESIGN, folded: lead row consulted, budget-of-one fallback, clock independent of skew episodes); legacy apply path and lead's own target rule (DESIGN, folded: lease-holder rule); `fenceRecordId` residue (PRECISION, folded).
- **security** (MINOR): replay (DESIGN, folded as above); `apply-exact` unreachable by its named caller (DESIGN, folded: job updates the lead only); `manual` fence has no legitimate end (DESIGN, folded: lift by PIN/app/alarm-session, PATCH enabled=true archives); three PRECISION (folded).
- **scalability** (CLEAN): no DESIGN; four PRECISION left behind.
- **adversarial** (MINOR): oscillating lead braked on restarts not installs (DESIGN, folded: three-distinct-beat gate, `lead-unstable` breaker); lifted but never rebuilt (DESIGN, folded: `bootedAt`/`liftedAt`, trigger (c)); `lead-update-pending` unbounded (DESIGN, folded: bounded by `restartHoldMaxMs`); two PRECISION (folded).
- **integration** (MINOR): held-restart retry drops the steward's flag (DESIGN, folded: `RestartDeferralState`); three PRECISION (folded).
- **decision-completeness** (MINOR): no DESIGN; `until:` and permanent-failure rows, 16-cap behaviour, names, job commitment id, config-write assignments (PRECISION, folded).
- **lessons-aware** (one DESIGN): manual fence has no exit (DESIGN, folded as above); `healed` residue, lift basis, `until:` basis, record `sig`, ELI16 additions (PRECISION, folded).

### Round 5

Gate: 16 flags (Verify the State ×2, Judgment Within Floors ×4, Never Silently Cut ×2, Cross-Machine Coherence, Sovereignty, No Unbounded Loops, Bounded Blast Radius, Self-Heal Before Notify, Near-Silent Notifications, Alerts Topic, Capacity Safety). Engaged by lessons-aware; three folded (distinct beats, PATCH enabled=true principals, applier-busy backoff), the rest judged operator instructions or floored judgment-candidates.

- **security** (MINOR): no DESIGN; citation drift, loopback wording, probe nonce, skew pool read kind, note blast radius (PRECISION; probe nonce and signed read kind folded).
- **adversarial** (SERIOUS): `beatSeq` is process-local and the epoch survives a planned restart, so the replay rule wedges healing after the lead's own update (DESIGN, folded: `bootId` in the signed block, `issuedAt`-keyed replay and stability, test case 0); flapping and `lead-unstable` counters have no durable home (DESIGN, folded: closed-episode ring in `skew.json`, in the signed read); three PRECISION (folded).
- **integration** (SERIOUS): same `beatSeq` finding (DESIGN, folded); one-level config merge on any `monitoring.localVerify` sibling wipes `peer.enabled`/`fenceSetHash` (DESIGN, folded: whole-subtree deep-merge); route-timeout table, rollback statement (PRECISION, folded).
- **scalability + decision-completeness** (CLEAN / MINOR): no DESIGN; replay-set bound, async hashing, permanent-failure relabel, knob reuse, fences rationale, placeholder commitment, signature domains, A2 fragment (PRECISION; all folded).
- **lessons-aware** (one DESIGN): the `beatSeq` finding from the foundation (DESIGN, folded as above); gate flags engaged; ELI16 stands alone.
- **codex gpt-6.2-sol (direct read, on the round-5 text)** (SERIOUS): `beatSeq` equal/three reads (DESIGN, folded); no quiesce gate between drain and install (DESIGN, folded: `notePause` before install, re-check on deferred execute); attempt accounting can lose a charge (DESIGN, folded: reservation before side effects, post-boot reconcile, takeover merge); fence authorization stated two ways (DESIGN, folded: one matrix on both routes, two-phase lift); stale B3 job instruction (PRECISION, folded).

### Round 6 (cap)

Gate: 17 flags, all of the classes seen before plus one artefact (the gate's copy of the draft ended mid-B3; the file is complete).

- **security + adversarial** (CLEAN of blocking): three accepted-risk candidates (lead authority = own lease view; full-trust bearer; clock dependence), listed above.
- **integration + scalability** (CLEAN): one accepted-risk candidate (rollout bootstrap), folded as a maturation-plan sentence.
- **lessons-aware + decision-completeness** (CLEAN): two accepted-risk candidates (downgrade onto newer-written state, named in B3; 06:40 commitment placeholder); `max-wall-clock` added to Standard B; `lead-unstable` shares the flapping knobs. Counts: frontloaded 14, cheap tags 6, contested-then-cleared 6, open user-decisions 0.
- **codex gpt-6.2-sol (direct read, on the round-6 text before the post-cap clarifications)** (SERIOUS by its own label): pending install left on disk after a superseded target (DESIGN, folded post-cap: rollback before anything runs, extended handshake); drain checked before admission closed (DESIGN, folded post-cap: close admission first, re-check on execute); A5 wording contradiction and candidate-vs-live fingerprint (DESIGN, folded post-cap: matrix reference, post-boot live re-check, admission stays with the lead); attempt ownership under partition (DESIGN, accepted risk, epoch-bound reservation named); canonical encoding example (PRECISION, left behind).

## Experience fit

Source: Justin, 2026-11-28 16:14, topic 141385 (relayed by the Chief of Staff in 42387526): no test machine should drop out for something easily fixed; he hears nothing unless the Chief of Staff decides. Three ordinary journeys were walked each round. A version jump at 06:40: the lead updates first, peers step to its running version at idle, one restart, re-admitted, no message. The M5 case (versions equal, a maintenance hold with a version condition on a peer-only machine): the condition holds, the lift rides the one planned restart, the service is built, the Studio re-admits; if the hold was written through a bare config change instead, it is a visible manual hold and the Chief of Staff hears at 30 minutes. A person's manual hold: never lifted by the steward, alarmed at 30 minutes, acknowledged once, closed by the person. Ask burden is not measured yet; the graduation week counts alarms, acks and heals.

## Convergence verdict

Converged at round 6, the cap. The final internal round found nothing that changes what gets built; the direct GPT read's four items were folded as clarifications after that round (not re-reviewed) or accepted as a named risk. 10 items left behind in round 6, 71 across all rounds. Cross-model posture: `degraded-all-rounds` through the sanctioned script, with a direct gpt-6.2-sol read in rounds 4–6 as recorded above. Spec is ready to approve and build: PR 1 (lead side) into Throughput's queue Sunday 14:00, PR 2 (peer side) Sunday evening, live proof on the Laptop with Throughput (CMT-2404).
