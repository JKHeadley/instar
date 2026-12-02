# CMT-079 spec-converge log
## Round 1 (2026-11-29 03:32-03:39 PT), body hash 14d16361
- SCG (Studio, markdown): ran, 7 flags: JWF fixed limits; VSNS lock mtime ownership; CMC offline-push local reread; DTS per-command mutex interleave; Safeguard 7-day min; VSNS quiet-days graduation; Dark Feature fleet exposure.
- codex-cli gpt-6.2-astra: SERIOUS, 5 DESIGN (whole-op serialization; lock ownership; deadline semantics/queue expiry/child exit; ambiguous push confirmation; marker cannot be read from blocked thread -> retain intervals).
- claude-code clean-door claude-fable-5-2: SERIOUS, 6 DESIGN + 3 PRECISION (git fails on index.lock; orphan children + rebase state; local reread after timeout; mutex queueing/starvation; slow-link liveness; plumbing/bare-clone alternative).
- internal security+adversarial (opus 5.5 subagent): 7 DESIGN 3 PREC (V1 marker unreadable in-process; A1 tick timeout drops guard; A2 sync callers renewToTtlNow/primeFromDurable; A3 KeyedLease; A4 in-process registry writes mid-rebase; V2 deferral behaviour change + 18s stale; V3 one operation label; S1 lock before child exit; A5 ls-remote).
- internal scalability+integration: 11 DESIGN 3 PREC (D1 marker; D2 deferral; D3 callers; D4 guard defeated; D5 missed callers autoCommit/routes, git fails on lock; D6 KeyedLease not live; D7 debouncer stranding; D8 four new-session calls + kill-session; D9 boot sync; D10 rollback weaker; D11 posture key wrong).
- internal decision+lessons: 8 DESIGN 3 PREC; limits: 10s REJ, 20s REJ (arith), 7-day REJ, 2s cleared, 5s cond, single-flight cleared; counts frontloaded 5, cheap 0, contested-cleared 3. L1 marker stale; L2 not labelling-only; L3 dark fleet; L4 foundation (working tree).
- Resolution v2: plumbing lease write via private ref; remote-decided outcome; derived deadline 11.25s; process-group kill; store-level single-flight w/ waiters; registry push-only async + re-arm; BlockingIntervalLog; kind git ignored by supervisor; 4 spawn calls 10s+kill-session; follow-ups (fence, boot sync, autocommit, routes) CMT due 12-08; positive-evidence graduation + review 12-15; guard-posture acceptance via CoS.
## Round 2 (03:41-03:46 PT), body hash a6eeede8
- SCG: ran, 11 flags (JWF cutoffs/lines/kill grace/registry deadline/spawn; CMC formula omits kill grace; VSNS head inequality + child exit; Never Cut Data overwrite; Close the Loop handback wait; Dark Feature acceptance).
- codex-cli gpt-6.2-astra: SERIOUS, 4 DESIGN (formula 66s>60; CAS observed/ancestry; group exit; sleep during call).
- claude-code fable-5-2: first call degraded (error), rerun ok: SERIOUS, 6 DESIGN 2 PREC (commit-tree ignores gpgsign [verified locally git 2.50.1]; formula; confirm fetch no budget; ring buffer; verify fetched commits; unconfirmed distinct).
- internal sec+adv: 5 DESIGN 4 PREC (signing + verifyPulledCommits stub; SafeGitExecutor strips GIT_INDEX_FILE, verbs unlisted; ref single-writer false/gc/orphans; unconfirmed loop in acquireIfEligible; working tree drift + syncSequence collision).
- internal scal+integ: 2 DESIGN + others (read() uses working tree -> stale decisions/boot prime; push conflicts with registry sync; no-remote 4b; marker format; ring; lines; fallback mid-rebase; pushurl; renewToTtlNow; acquire multi-write budget).
- internal dec+lessons: 2 DESIGN 7 PREC; counts frontloaded 9, cheap 0, contested-cleared 6, rejected 3 (kill grace, spawn, start-line limit). Guard accept is Echo's (Approval Only Where Required), via CoS report.
- Resolution v3: network async / local sync; settle working tree after every fetch by local rebase; read() newer-of; plumbing via mktree (no index) + commit-tree -S; unique fetch refs, never remove locks, boot kills recorded pgids; push by remote name; ancestry outcome; explicit unconfirmed + settle timer; repo network lock shared with registry sync; derived D=(TTL-int-retry)/2-G-M = 9.25s, min 3s, per-call shared budget; git calls not on marker mirror (interval log only); ring of 32 + sleep exclusion via wall-vs-mono; spawn has-session; no-remote keeps 4b.
## Round 3 (03:48-03:52 PT), body hash 5fc868cc
- SCG: ran, 12 flags (JWF floor/reserve, registry 30s lock, escalation thresholds, spawn 10s; NCD ring threshold; VSNS NTP/overlap, pid reuse, has-session; CMC epoch tie + historical acceptance; P19/Capacity loops; UX local sync steps).
- codex: SERIOUS 5 DESIGN (registry push crowds out renewals; ancestry vs later handoff; epoch tie; local sync work unbounded (rebase backlog, signer); pid reuse).
- claude-code fable: SERIOUS 2 DESIGN 6 PREC (step 8 vs registry-sync local commit; autostash pop conflicts; tie-break; bounds; leftovers; upstream branch name; NTP; self-acceptance).
- internal sec/adv/scal/integ: 3 DESIGN 5 PREC (autostash pop conflicts on dirty registry.json, GitSync.ts:798-820; parent on settled HEAD; 05-28 class is lastSeen via presumedDeadHolders; fetch side effects --refmap= etc; ls-remote via readStream; pid reuse; syncDurably mismatch; abort trigger; hooks).
- internal dec+lessons: 2 DESIGN 4 PREC (guard posture: soak only for dry-run, fleet-wide alert, acceptance is operator's -> option (a) drop loadBearing, ladder owner; registry push lock vs renewals, 30s row circular). Counts: frontloaded 13, cheap 0, cleared 10, rejected 1.
## Round 4 (03:53-04:01 PT), body hash a44c7e63
- SCG: ran, 7 flags (slow-settle permanent; NTP/50%; working tree override; wedged poll breaker; preemption bound; spawn timing; gate saw text truncated mid-§3 -> partial).
- codex: SERIOUS 4 DESIGN (snapshot not advanced on accept / working-tree override; registry-overlap failure loses edits; settle on lease critical path + bare clone does not change readers; step 10 not atomic).
- claude-code: degraded (error) — rerun in round 5.
- internal dec+lessons: NO DESIGN; 5 PREC (missing fleet: line [tag-blocking]; TTL threshold 26.7s; preempt wedge; release-day positive control; advisory numbers). Counts frontloaded 14, cheap 0, cleared 4, rejected 0.
- internal sec/adv/scal/integ: 5 DESIGN 7 PREC (mergeLease tie by signature -> older lease pushed back; own lastSeen no longer carried; session names not unique -> late kill; fetch refs accumulate; missing remote branch).
## Round 5 (04:02-04:05 PT), body hash 650a7246
- SCG: ran, 10 flags (NTP suspend; 50% rule; ring threshold; settle policy; 3s report; 10-min wedge stop; registry push from lagging tree regresses lease; syncDurably cross-store; rejected-retry loop no backoff; sync settle blocks thread).
- codex: SERIOUS 4 DESIGN (settle merge takes post-rebase HEAD lease, can regress; absent-branch CAS needs explicit expected oid; slow settle freezes thread; D vs D+G contradiction).
- claude-code fable: SERIOUS 3 DESIGN 5 PREC (macOS hrtime may advance in sleep -> suspend test; HEAD-parenting large pack starves lease; pendingCandidate on every fetch; deferral unbounded; not-attempted; object growth; same-second spawn; merge driver alt).
- internal sec/adv/scal/integ: pending at write time (see later).
- internal dec+lessons: 1 DESIGN (slow-settle backoff blocks registry-sync retry) + 4 PREC (wedge recheck, critical event consumer, fleet wording, ELI16). Counts frontloaded 14, cheap 0, cleared 7. Maturation gate findMaturationPlanGaps ok:true.
- Resolution r6: remove settle entirely; registry sync composes on snapshot via plumbing (mergeRegistry machines, lease forced from snapshot); parent always fetched commit; --force-with-lease exact expected oid (absent = empty); working tree catch-up = existing git-sync job; suspend evidence = macOS kern.waketime / Linux /proc/uptime vs monotonic, unknown -> CPU test; D stop vs D+G result; pendingCandidate on every fetch; not-attempted result; retry backoff; deferral report; wedge recheck per request.
## Round 6 (04:08-04:13 PT), body hash e6935a2e — CAP REACHED
- SCG: ran, 5 flags (pmset coverage; 50% rule; HEAD lease after upgrade; pending timer backoff; restart transfers).
- codex: SERIOUS 4 DESIGN + 1 PREC (HEAD unpushed lease after upgrade [safety]; same-epoch renewal vs retry [safety]; missing branch parentless root; deadline on blocked thread).
- claude-code fable: MINOR 2 DESIGN + 5 PREC (working tree registry dirty vs git-sync pull; pmset slow) — checked: resolvePostPullAutostashConflicts exists.
- internal dec+lessons: 1 DESIGN security (lease write un-revokes self); gates findMaturationPlanGaps/findDecisionPointGaps ok, open questions none; counts frontloaded 14, cheap 0, cleared 13.
- internal sec/adv/scal/integ: 2 DESIGN safety/security (stale syncSequence/authoredUnderEpoch -> replay guard drops entries -> presumed-dead holder; un-revoke).
- Verdict: convergence-failed at cap (safety/security design findings). Revision 7 (commit e3bc53ca0, hash ca3e0dd8) applies all fixes; needs one extra round, operator decision via CoS.
## Round 7 (extra, CoS-authorized e68cfed9; 04:16-04:19 PT), body hash ca3e0dd8 — STOPPED
- SCG run 1: 9 flags. codex: 5 DESIGN (first-pass epoch-only check [safety]; no-remote read; registry cancel scope; renewToTtlNow order; heartbeat replay bypass). fable: 3 DESIGN (same first-pass [safety]; standby fetch; git-sync conflicts). internal dec: 1 DESIGN safety (in-memory high-water lost on restart). internal sec: round-6 fixes verified; 1 DESIGN safety (git-sync merge regresses own seq; window lease). Stopped per CoS condition.
## NARROW spec (CoS 338b098e option A) — round 1 (04:24-04:28 PT), commit cf9565d2f
- SCG: 5 flags (spawn 10s/recheck; creation time not identity; ring thresholds; mixed-pool merge; maturation for diagnosis).
- codex: 3 DESIGN + 1 PREC (merge not total across 3 replicas; post-comparison renewal test; spawn identity).
- fable: 5 DESIGN 2 PREC (merge order dependence; check vs push race; expiry as freshness wrong; mixed pool; diagnosis start markers).
- internal dec: 1 DESIGN (one-shot claim paths have no next pass) + missing ladder line (tag-blocking); counts frontloaded 6, cheap 0, cleared 5.
- internal sec: 2 DESIGN (nonce not expiry; refusal blocks self-reclaim and consent/handback/decommission paths) + PREC (tunnel machines unaffected; signature unverified; spawn details).
- Revision 2 (f6a6a456f): nonce freshness; only acquireIfEligible; never self; verify signature; total order epoch/holder/nonce/signature; spawn attempt id via -e; ladder n/a; countable review.
## NARROW round 2 (04:29-04:33 PT), commit f6a6a456f
- SCG: 5 flags (spawn cutoffs; ring thresholds; absent id = unconfirmed; lexical holder order + mixed pool; maturation diagnosis).
- codex: 3 DESIGN (claim parent advanced by external pull -> ff over renewal; next-tick tests split; old rule was associative, rationale wrong) + 1 PREC.
- fable: 3 DESIGN (tmux -e version [refuted: -e already used at the same sites]; gap clock / suspend; nonce across restarts [internal confirms seeded above own signed nonce]) + PREC.
- internal dec: NO DESIGN; gates all ok; 2 PREC (record for review; stale dark-window text). Counts frontloaded 6, cheap 0, cleared 5.
- internal sec: 2 DESIGN safety (same-call retry claims anyway on presumed-dead; rejected claim commit later merged by GitSync.sync wins on epoch — today's code).
- Revision 3 (fefd1e865 amended): refusal = proof of life, end call; claim push --force-with-lease to inspected commit; undo rejected claim commit via reset --keep when HEAD is exactly it; tests (b)(c)(d); old-rule rationale corrected; review record.
## NARROW round 3 (04:34-04:38 PT), commit ab5b54645
- SCG: 7 flags (rejected claim under another commit still publishable; nonce proves later sign not liveness now; spawn cutoffs; absent id; ring thresholds; spawn evidence bar fake tmux; gate saw truncated text).
- codex: 3 DESIGN (claim under appended commit; force-with-lease permits rewrite; ambiguous push outcome) + PREC.
- fable: 2 DESIGN (force semantics/ancestry; proof-of-life unbounded/over-broad) + 5 PREC.
- internal sec: 2 DESIGN safety (push -u fallback skips lease; inspected undefined on half-failed pull -> force overwrite) + 1 DESIGN (reset failure outcome).
- internal dec: 2 DESIGN (forced push safety; proof-of-life no end) + 3 PREC; counts frontloaded 6, cheap 0, cleared 2, rejected 1.
- Revision 4 (95f801724): remove push expectation and reset; pure refusal; hold until refused-against record's signed expiresAt; nothing held for expired record; result reason field; three shared-copy hazards moved to CMT-083 as first requirements.
## NARROW round 4 (04:39-04:46 PT), commit 95f801724
- SCG: 6 flags (spawn cutoffs; ring thresholds; absent id; rejected claim merged later [CMT-083]; maturation diagnosis; spawn evidence bar).
- codex: 3 DESIGN (hold obsolete after shortening; one-tick bound false; spawn timeout enforcement) + PREC test wording.
- fable: 2 DESIGN (hold bound misstated/symptom, liveness-signal alternative; claimant who already saw renewal still claims) + PREC.
- internal dec: 1 DESIGN safety (hold depends on timing; feed git re-sign into freshness) + PREC (CMT-083 requirements in §7; three things). Counts frontloaded 6, cheap 0, cleared 5, rejected 1.
- internal sec: NO DESIGN; PREC (verifier dep; peerTakeoverEligible hint; restart; split by reason; reuse INSTAR_SESSION_ID).
- Revision 5 (fabd04ceb, 84e83e72b): verified unexpired higher-nonce git re-sign stamps freshObservedMonoMs; refusal ends call; no hold; SIGKILL-enforced spawn bounds + real tmux drill; INSTAR_SESSION_ID identity; verifier dependency; §7 CMT-083 requirements.
## NARROW round 5 (04:46-04:50 PT), commit 84e83e72b
- SCG: 5 flags (rejected claim merged later [CMT-083]; first read after restart stamps; probe timeout != failure; spawn cutoffs; ring thresholds).
- codex: 2 DESIGN (first read manufactures freshness; merge discards valid renewal vs forged higher nonce) + 2 PREC.
- fable: 1 DESIGN (nonce monotonicity vs round-7 counter) + 5 PREC.
- internal sec: 1 DESIGN integration (freshObservedMonoMs has 4 readers incl CoS holderFresh; expiry cap scope) + PREC (reuse lastObservedNonce maps; skip self).
- internal dec: 1 DESIGN safety (same: 5 readers, opens holder-not-renewing on git-only) + PREC. Counts frontloaded 6, cheap 0, cleared 3, rejected 1.
- Revision 6 (5c11f2e6c + notes): separate gitRenewalObservedMonoMs, baseline rule (first record stamps nothing), never self, reuse (epoch,nonce) maps; read only by presumed-dead (with expiry) and as veto on holder-not-renewing; residual after restart stated; merge signature exposure = today's; nonce restart-safe and distinct from syncSequence.
## NARROW round 6 (05:13-05:15 PT), commit 44486a6dc — CAP
- codex: 3 DESIGN (empty view null / missed same-epoch acquisition; acquisition counted as renewal across epochs; shared maps consume tunnel freshness).
- fable: 2 DESIGN (shared maps; failover bound/cadence) + PREC.
- internal sec: 2 DESIGN non-safety (shared maps; peerDead has more callers).
- internal dec: 2 DESIGN safety (same two).
- All in the claim fix -> moved to CMT-088 (CoS 338b098e fallback). Trimmed spec bedc2e88a.
## Constitution checks after trim
- runs 1-2 (bedc2e88a): 5 and 6 flags -> fixed spawn unknown outcome, per-caller totals, merge different-holder note, dev-gated diagnosis, drill bounds (624d0ae85).
- runs 3-4: 8 and 10 flags (reaper ownership/durability/blast radius; ring claim false; drill rung; p99 criterion) -> dropped reaper, ring 256, diagnosis drill, direct overhead (eaaa5bfe5).
- runs 5-6: 6 and 6 flags -> unconfirmed spawn error, recurring two-reader graduation, measured overhead floor, partition note (24e0c4930); remaining = threshold judgments, recorded in Left behind.
