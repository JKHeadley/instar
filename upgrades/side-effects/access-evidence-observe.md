# Side-Effects Review — Access evidence, slice 1 (observe-only)

**Version / slug:** `access-evidence-observe`
**Date:** `2026-11-28`
**Author:** `echo (Subscription Management, Mac M5 Pro)`
**Second-pass reviewer:** a fresh read-only Claude sub-agent (see the section below)

## Summary of the change

This implements the converged and approved spec `docs/specs/access-evidence-observe.md`, which is the CMT-050 part of Justin's approved access design (v10).

**New modules:**
- `src/core/ActionEvidenceStore.ts`: the live store, the archive, the version head watermark, the per-account caps, the emit status and reconcile, and the index;
- `src/core/ActionEvidenceReplicatedStore.ts`: the `action-evidence` journal kind and the replica validator;
- `src/core/AccessEvidenceObserver.ts`: the attempt and completion rows, the ordered class table, the summary and the pool merge;
- `src/core/AccessAskClassifier.ts`: the observe-only ask classifier on its own `LlmQueue`;
- `src/server/accessEvidenceRoutes.ts`: the four routes.

**Edits to existing files:**
- `src/core/CoherenceJournal.ts`: the new kind;
- `src/core/accessEvidenceBoot.ts`: the dev gate, construction, start and route deps, called from `src/commands/server.ts` with two plain calls;
- `src/server/routes.ts`:
  - `/operations/evaluate`: a wrapper over every exit after request validation (the 400 and 404 validation exits write no row), plus the informational `accessEvidence` field;
  - the outbound review: `actionRef` and `requestKind`, then observation;
  - `/messages/send` and `/threadline/relay-send`: observation;
- `src/core/PostUpdateMigrator.ts`: the gate hook line, and the prior Telegram relay SHA;
- `src/core/SlackReplyRelayInstaller.ts`: the prior Slack relay SHA;
- both relay scripts: the new flags;
- `src/config/ConfigDefaults.ts`, `src/core/devGatedFeatures.ts` and `src/core/machineCoherenceManifest.ts`: the settings;
- the state, backup and file-class registries;
- the awareness entry `src/data/awareness/access-evidence.md`.

The change interacts with the External Operation Gate and the outbound tone review, and changes neither decision.

## Decision-point inventory

- External Operation Gate decision (`/operations/evaluate`): **pass-through**. A wrapper observes every exit after request validation and adds an informational field. The action and reason are unchanged.
- Outbound tone review verdict: **pass-through**. Observation runs after the verdict, and the verdict is unchanged.
- `/messages/send` and `/threadline/relay-send`: **pass-through**. They gain observation and an informational field.
- Access-evidence record validator: **add**. It refuses writes to its own new route only.
- Ask classification: **add**. Signal only; neither checkpoint reads it.

---

## 1. Over-block

The only refusals are on the new `POST /access-evidence` route:
- credential-shaped values;
- over-long fields;
- an unknown account;
- an unsupported audience;
- a store that is full;
- a stale version.

A legitimate record with a very long resource name over 512 characters, or a high-entropy note, would be refused. The writer sees the named reason and can shorten it. No existing route refuses anything new.

## 2. Under-block

There is no new blocking, by design. Slice 1 does not prevent unnecessary asks: it shows the evidence and measures them. Self-attested records can be wrong, and they are labelled `claimed`. A tool send's action cannot be linked exactly, so it is counted at service level. Both limits are tracked for slice 2 and the enforcement step (CMT-050).

## 3. Level-of-abstraction fit

The record sits beside the Playwright Profile Registry, which is per-machine by design. It is a new replicated kind, so that evidence reaches every enrolled machine. Observation sits at the two checkpoints every ask already passes through, rather than in a new gate. The ask judgment is a separate model call and is not merged into the tone gate's call, which would shift that gate's judgment. The existing B17 held-access rule is left as it is, and its hits are recorded beside the new classes.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: this change produces a signal consumed by an existing smart gate (the recurring model review), and it has no block/allow surface at either checkpoint.

The evidence and the `accessEvidence` field inform the session and never authorize an action. Observation rows and classifier results are read only by the summary route.

## 4b. Judgment-point check (Judgment Within Floors standard)

Whether a message asks someone to act is a competing-signals point. It has a floor (three deterministic detectors, with a throw counted as `unclassified`), an arbiter (the observe-only classifier) and a conservative default (`unclassified`), as declared in the spec's Decision points touched. The record lifetime and the store bounds are judgment candidates with floors. No new static heuristic holds authority.

## 5. Interactions

- **Shadowing:** the gate wrapper runs after the existing decision is computed, on every exit after request validation, and never alters it. A holder-proxied call is observed only on the receiving machine. Requests carrying the forwarded header are skipped, so there is no double count.
- **Double-fire:** none. Exactly one attempt row is written per checkpoint run.
- **Races:** store writes are serialized in one process queue. Replicas are applied in stream order with stored positions.
- **Feedback loops:** the classifier's own queue is separate from every other queue, so it cannot starve PresenceProxy or PromiseBeacon.

## 6. External surfaces

- **Other agents:** replicas reach only this agent's own paired machines.
- **The gate hook:** it gains one informational line, only when records exist. Each branch's output is otherwise byte-identical.
- **Relay scripts:** they gain three flags. Existing copies are refreshed through the prior-SHA lists, and customised copies get a `.new` file.
- **Persistent state:**
  - `state/action-evidence.json` and `state/action-evidence-archive/`;
  - `logs/access-evidence-observations/`, kept 120 days.
- **Outside services:** one model call per outbound send on development agents, within its 50-cent daily cap.
- **Operator surface:** no operator-facing actions are added.

## 6b. Operator-surface quality

Not applicable: no dashboard, approval page or grant form is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

- **Evidence records:** `unified`, replicated through the `action-evidence` kind with tombstones and preserved origin fields.
- **Observation summary:** `proxied-on-read` through the bearer fan-out, with an `unavailable` list.
- **The archive:** `unified` through the journal history.
- **Settings:** dev-gated, and listed in the coherence manifest.
- **Status surfaces:** the summary route.

## 8. Rollback cost

Reverting the merge removes all of it. The next `migrateHooks` run writes the old gate hook back, and older code ignores the journal entries. To clean up after a revert, delete the two state paths and the log directory; the backup keeps a copy. `accessEvidence.enabled: false` stops every new behaviour without a revert.

## Implementation notes (departures from the spec's wording, recorded)

- **A full action key with no record:** classed `ask-no-evidence`, as the two-operations acceptance case requires. A record id that names nothing, or a revoked record, is classed `ask-ref-unresolved`.
- **Classifier input:** capped at 12,000 characters, keeping both ends and marking the cut. The spec named no bound for message text.
- **Tombstones:** they stay in the live file, marked `deleted`, and are copied to the archive. They do not count toward the 500 live records per account.
- **Record `version`:** ticked by the store before the live write, on the same clock as the envelope stamp.
- **Boot step outside server.ts:** `startServer` is at TypeScript's control-flow size limit (TS2563 on the first compile, 2026-11-28 05:34 PT). The gate, try/catch and fallbacks therefore live in `accessEvidenceBoot.ts`, which has no heavy static imports and is unit-tested on both sides of the gate and on a build failure. The behaviour is unchanged, except that an empty machine id now falls through to the next candidate instead of being kept.
- **Entropy checking:** the outbound guard has no entropy check, so the high-entropy scan from `SecretRedactor` is applied to the free-text notes only. Identifier fields skip it, because tool-use ids are high-entropy by nature.

## Conclusion

The change is observe-only, dev-gated and reversible. The spec converged at the cap, and no safety, security or data-loss finding is open.

## Second-pass review
**Reviewer:** a fresh read-only Claude sub-agent, given the full diff, the spec and this artifact, and told to audit the artifact against the code rather than trust it (2026-11-28 03:26 PT, uncommitted tree in .worktrees/access-evidence-cmt050).
**Independent read of the artifact: concur.**

It verified, against the code, that:
- the gate decision and the tone verdict are unchanged;
- every observer call is fail-open, and the holder proxy and forwarded skip work;
- the hook is byte-identical with no evidence;
- secrets are refused in records, replicas, rows and classifier input;
- the crash protocol holds (one fsync for the record plus `emit-pending`, `pendingArchive` dedupe, stream positions in the same write);
- the classifier queue is isolated and capped, with failures mapped to `unclassified`;
- both prior relay SHAs match `git show HEAD`;
- dev gating turns everything off and the routes answer 503.

It found only minor points. These are fixed:
- the hook's unknown-action branch now prints the line;
- Telegram no longer sends an empty `actionRef`;
- the "every exit" wording is narrowed.

These are left as minor and recorded:
- `resourceScope` gets no entropy scan, only the credential-shape check;
- archive dedupe by (`id`, `version`) lets a tombstone hide a same-version `replaced` entry;
- a `store-full` replica stalls that peer's stream, including tombstones behind it;
- a classifier call whose result already timed out still runs, inside the cap;
- a stray comment placement in `types.ts`.

None of them changes a decision or risks a secret.

**Compile-fix review (2026-11-28 05:40 PT):** a fresh read-only Claude sub-agent reviewed the isLateDerived helper, the move to `accessEvidenceBoot.ts` and its tests against the old server.ts logic. Verdict: concur, no MUST-FIX. Both minor points were taken: the wiring check now also asserts the boot gate, and the empty machine id difference is recorded above.

### Delta review (post-review gate fixes, 2026-11-28 13:59–14:06 PT)
**Delta reviewer:** a fresh read-only Claude sub-agent, given only the diff from the reviewed tree 619a33f6 and the questions, not the author's conclusions. It ran three rounds: CONCERNS, CONCERNS, then CONCUR.

An independent read-only review of the changes made after tree 619a33f6 found the test fixes correct and stronger than before, the SafeFsExecutor and CLAUDE_CODE_FRAMEWORK substitutions equivalent in behaviour, the Rule 3 exemption accurate, and every deferral marker backed by the live, beaconed, dated CMT-2065, with the cross-machine id collision disclosed. It concurs.

Resolved on the way: the hand-built carrier ledger was replaced by a script-generated one for the new CMT-2065, which carries slice 2 and every later step (decision by the Chief of Staff). The CMT-2279 marker was dropped, because that work was delivered on 2026-11-27. The spec's `?origin=` lookup advice was corrected. The override-log line actually used for the earlier commit was committed. The audited orphan-deferral override (spec line ~199, the file name `deferral-floor.ts`) was confirmed as a genuine false positive. One nit remains, disclosed in the spec: CMT-2065's own text covers `completion-readback` only under "machine-checked evidence levels".
