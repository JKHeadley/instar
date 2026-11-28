# Convergence Report — Access evidence, slice 1

**Spec:** [docs/specs/access-evidence-observe.md](../access-evidence-observe.md)
**Slug:** `access-evidence-observe`
**Converged at:** 2026-11-28, at the Tier 2 round cap (6 rounds)
**Iterations:** 6
**Final-round design findings:** 1 internal and 3 cross-model, all fixed in the text. A targeted verification pass then found one problem in the emit mapping, and that was fixed too. None are left open.

---

## ELI10 Overview

Agents sometimes ask a person or a support team to do something the agent could have done itself. Justin approved a design to fix that. This spec is the first step of the part owned by Subscription Management.

It adds a small record of what an agent has proved it can do on an account: for example, "this account can rename this app, checked on this date". The agent's other machines get a copy. The record holds no secrets.

The two places every request already passes through show that record to the session. They are the safety check before a tool changes something on an outside service, and the review of each outgoing message. A separate small model check then notes, after the fact, whether a message or a tool send asked someone else to act. It also notes whether the agent had fresh proof that it could have done the thing itself.

Nothing is blocked. The notes feed the regular model review, which decides from real numbers whether a later step should start holding unnecessary asks.

The main trade-off is honesty over strength. In this first step, the proof is the agent's own word, and it is labelled that way. Proving it by machine needs parts that do not exist yet, so that is tracked for slice 2. Until then, the review checks samples against transcripts.

## Original vs Converged

- **Originally:** the "is this an ask?" signal was the tone gate's keyword detector.
  **After review:** a separate, observe-only model call decides, with the keyword detectors as its floor. **Why:** the keyword detector cannot see either incident behind this work, a vendor rename ask and a password ask.
- **Originally:** evidence was claimed to be "corroborated" by an operation-log entry.
  **After review:** slice 1 labels all evidence self-attested (`claimed` or `unverified`), and machine-checked levels move to slice 2. **Why:** the log entries have no id, nothing records success, and only one of the gate route's exits logs at all. The original claim could not be built.
- **Originally:** coverage could be matched by service.
  **After review:** an ask is covered only through an exact action key. A service-level match is its own, clearly labelled class. **Why:** a service match cannot show that a specific action was available.
- **Originally:** the evidence was observed only after the gate's main decision path, and shown through hook output that never reached the session.
  **After review:** one wrapper covers every exit of the gate route, and the line is written into each hook branch's real output channel. Tool sends (email, tickets) and the two agent-to-agent send routes are observed too. **Why:** otherwise most of the asks, including the incident's own path, would never be seen.
- **Originally:** writes trusted the journal as the durable copy.
  **After review:** the fsynced live store is the commit point. The journal carries copies to the other machines, with a retry for every non-accepted result. Replay protection rests on head entries that are never dropped. **Why:** the journal's `accepted` means queued, not written to disk.
- **Originally:** expired records were evicted.
  **After review:** they move to an append-only archive, with per-account caps and a global bound. **Why:** archiving may never mean deleting.

## Experience fit

- **Goal and source:** "agents stop asking for help they don't need". This comes from the approved design v10, Justin's approval in Telegram topic 141385, message 150720.
- **The ordinary journey after slice 1:**
  1. A session about to change something on a service sees one line listing its recorded evidence for that service.
  2. A session sending a message gets the same field back.
  3. Nothing is refused.
- **Contrasting cases:**
  - an evidence-backed ask (counted as a redundant-ask candidate);
  - an ask after a recorded denial (an escalation candidate);
  - a status message (not an ask);
  - a tool send to a vendor (service level only).
- **Evidence and its limits:** slice 1 can show and measure, but it does not prevent. The experience improves only as far as a session reads the line. Prevention is the enforcement step's job, after the review.
- **Trust and approval:** no new ask or approval is added to any journey.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| Pre-round | Standards-Conformance Gate (Studio; the M5 route was degraded): 14 flags, then 12 | 9 | 5 | record fields, store, validator, maturation |
| 1 | security and adversarial (2), scalability and integration (4), decisions and lessons (4), GPT-6 Astra (4) | 14 | 15 | full rewrite (v2) |
| 2 | GPT-6 Astra (4) | 4 | 0 | §1 action key and verification, §2 replica validation, §4 counters |
| 3 | full-lens internal (4), GPT-6 Astra (3) | 7 | 5 | §1 verification narrowed, §4 checkpoints and classifier, sampling |
| 4 | full-lens internal (7), GPT-6 Astra (4) | 11 | 5 | gate proxy, hook branches, relay SHAs, B17 reconciliation, archive posture, limits |
| 5 | full-lens internal (2), GPT-6 Astra (4) | 6 | 6 | agent-to-agent routes, gate-send, class table, snapshot, heads |
| 6 | full-lens internal (1), GPT-6 Astra (3, plus 1 precision) | 4 | 6 | write order and commit point, global bound, gate-send scope |

Standards-Conformance Gate: ran before round 1, twice (14 and 12 flags, on the Studio). The M5's own route returned `degraded: error` twice.

## Full Findings Catalog

Round reports are kept beside the build:
- GPT rounds 1 to 6: `r1-codex.json` through `r6-codex.json`.
- Internal reviewer outputs: summarised here.
- Spec snapshots after each round: `spec-r1.md` through `spec-v5.md`.

All of these are in this session's scratchpad folder `cmt050`.

**Round 1:**
- **Security and adversarial:**
  - The ask signal was a substring matcher, mislabelled as a model judgment. Fixed with the separate classifier.
  - Corroboration could not be built. Fixed by narrowing to self-attested evidence.
  - Peer free text could reach the session prompt. Fixed: only enums are shown, and text is escaped.
  - The gate route's early exits escaped the observer. Fixed with the route wrapper.
  - The meaning of a tombstone was unclear. Fixed with versions.
  - One writer could crowd out the rest. Fixed with per-account caps.
  - The archive's mode was unset. Fixed: 0600.
- **Scalability and integration:**
  - The gate observer saw almost nothing. Fixed with the route wrapper and hook.
  - The replication-status route did not exist. Dropped; the journal-pull claim is honest.
  - Per-call disk reads on the hot path. Fixed with an in-memory index.
  - The machine-local marker cited the wrong quote. Fixed: proxied-on-read.
  - Sampled provenance rows. Fixed: the observer has its own log.
  - Config parity. Fixed: ConfigDefaults, DEV_GATED_FEATURES and migrateConfig.
  - Write cost. Fixed with a serialized queue.
  - Fleet awareness. Fixed with conditional text.
- **Decisions and lessons:**
  - The keyword foundation, the missing hook plumbing, the missing end-to-end test and the failing experience fit. All fixed.
  - Five precision points. Fixed.
- **GPT:**
  - `actionRef` semantics. Fixed with the exact key.
  - Revocation versions. Fixed.
  - Review attempts counted as asks. Fixed: raw attempts and review groups.
  - Decision text contradicted the body. Fixed.

**Round 2 (GPT):**
- Corroboration did not prove capability. Narrowed.
- A service-level match is not coverage. Fixed.
- Replica validation against the origin log. Fixed: origin fields are preserved.
- Async classifier completion. Fixed with attempt and completion rows.

**Round 3:**
- **Internal:**
  - No record could become corroborated. Narrowed; machine checks moved to slice 2.
  - Outbound routes cannot know a send is an ask. Fixed with caller flags plus the classifier.
  - The wording reference was mostly absent. Fixed: sampling by conversation, time and digest.
  - A shared LlmQueue cap. Fixed with its own instance.
- **GPT:**
  - Successful execution is not capability. Narrowed.
  - The negative branch was contradictory. Removed with the narrowing.
  - Dedup fields were missing. Added.

**Round 4:**
- **Internal:**
  - Holder-proxy double count. Fixed.
  - The hook's output channel. Fixed per branch.
  - The relay SHA history. Fixed.
  - Overlap with B17 and agentReach. Reconciled; B17 hits are recorded.
  - Unbuildable `operation-log` references. Removed for slice 1.
  - Archive justification. Fixed: unified through the journal.
  - The classifier cap's interactive reserve. Fixed: set to 0.
  - Circular limits. Reclassified as judgment-candidates.
- **GPT:**
  - The tombstone watermark. Fixed with head entries.
  - The claimed counter included unverified records. Split.
  - Class contract. One ordered table.
  - "Logical sends" overstated. Renamed to heuristic review groups.

**Round 5:**
- **Internal:**
  - `/messages/send` and the Threadline send never reached the review. Fixed with their own observe hook.
  - The vendor ask via a tool was never classified. Fixed with gate-send.
- **GPT:**
  - The heads quota. Fixed with a per-account head cap.
  - An ordered decision procedure. Added.
  - A checkpoint-time evidence snapshot. Added.
  - A crash protocol. Added.

**Round 6:**
- **Internal:**
  - The journal is not durable at `accepted`. Fixed: the live store is the commit point, with emit retry.
- **GPT:**
  - Crash recovery left the archive unrepaired. Fixed with `pendingArchive` in the atomic write.
  - Isolation overstated. Narrowed, and the global exhaustion behaviour defined.
  - Gate-send has no action key. Limited to service level, and tracked.
  - Glossary consistency. Fixed.
- **Targeted verification of the round 6 fixes:**
  - It found that the emit-result names were the journal's, not the emitter's, and that `queued` was set before the entry was on disk. Fixed: the real `EmitOutcome` names, `emit-pending` until `awaitDurableSeq` resolves, and a reconcile pass that also re-emits records with no saved status.
  - It confirmed the rest: the 32 MB arithmetic, the global exhaustion rules, the gate-send scope, `unknown-account`, the Slack SHA list and the `pendingArchive` recovery.

## Proportion

This is a Tier 2 change (replicated state, published routes, a hook migration). The spec runs about 400 lines, and the build is likely 15 to 20 files. Rounds used: 6 of 6, the cap. The effort fits a change that adds replicated state and touches both send checkpoints.

## Left behind

- **Precision:**
  - the exact wording of the hook line;
  - the per-service send-list tokens;
  - the confidence split point (0.7);
  - archive rebuild wording.

  All can be tuned in the build without design change.
- **Accepted at the cap: none open.** Every round 6 design finding was fixed in the text. No safety, security or data-loss finding was left open.
- **Tracked for later (CMT-050):**
  - `execution-matched` and `result-attested` verification;
  - automatic readback writing;
  - the team audience;
  - exact action keys for tool sends;
  - feeding evidence into B17's `agentReach`;
  - enforcement and the dispatch lease.

## Convergence Verdict

The spec converged at the round 6 cap. The final round's four design findings were each fixed in the text, and a targeted verification pass checked those fixes. Under the cap rule, nothing about safety, security or data loss remains open, so this is not a `convergence-failed` exit. The spec is ready for its approval, which is the agent's own under 2.0 Rule 82: it touches neither the constitution nor a CODEOWNERS path. The build follows.
