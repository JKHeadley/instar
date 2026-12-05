# Side-Effects Review — the command guard and the stopper instructions stop sending the person nowhere

**Version / slug:** `one-decision-card-migrator-wording`
**Date:** `2026-12-02`
**Author:** `echo (One Decision Card project session)`
**Second-pass reviewer:** `independent subagent, 2026-12-02 16:42 PST — concurred`
**Change class:**
`Change class: correction — corrects: audit ledger-v2 rows D-032 and D-099 (a guard message that asks for a user yes no code reads, and an arm instruction pointing at a dashboard screen that does not exist; traced at main 71a3820434) — surface: dangerous-command guard level-1 message (init, migrator, template copies), .instar/context/safety.md, external-hog CLAUDE.md section`

## Summary of the change

Spec: `docs/specs/one-decision-card-migrator-wording.md` (converged in 4 rounds, approved). Tier 2 by the commit gate's PostUpdateMigrator risk floor and the Chief of Staff's ruling of 2 December 16:15.

- **D-032.** At safety level 1 the dangerous-command guard blocked a risky command and told the agent to ask the user and run it after a yes. Nothing reads that yes; a retry is blocked again. In all three guard artifacts (init's inline copy and the migrator's copy, two branches each; the reference template, one), the text after the block line now says no reply lifts the block, forbids reaching the same effect another way (a different command, a script or file, splitting it up, changing the safety level, or editing the guard), allows only a route that destroys nothing, and otherwise has the agent tell the user plainly what is blocked and why. `ContextHierarchy`'s safety note says the same; a new `migrateSafetyContext()` step rewrites the stock line in existing agents' `.instar/context/safety.md`. Comments in all copies and in `types.ts` corrected.
- **D-099.** The external-hog section sent the user to a missing dashboard screen and said "a real kill needs your PIN arm". Both sentences are corrected in `EXTERNAL_HOG_CLAUDEMD_SECTION`; the agent now reads `arm.armed` before saying whether the stopper is armed. A `migrateClaudeMd()` step replaces each stale instruction in place, line-anchored, so an edited neighbouring sentence does not stop it and the passkey section's identical pointer (row D-100) is untouched.

Tests: `tests/unit/one-decision-card-migrator-wording.test.ts`.

## Decision-point inventory

- Dangerous-command guard level-1 block — **pass-through**. Patterns, level read, exit code 2, force-with-lease carve-out, SQL literal-data check and level-2 self-verification are unchanged. Only the explanatory text after the block changes.
- No other decision point.

---

## 1. Over-block

Nothing new is blocked. The guard blocks exactly what it blocked before (tests assert exit 2 for a level-1 git command and a level-1 SQL command in all three copies).

---

## 2. Under-block

Nothing that was blocked becomes allowed. The remaining gaps are named, not hidden: the guard matches strings, not effects, so a determined agent can still find an equivalent command; the new text forbids that in words, and the safety level sits in a writable config file. Enforcing either is a change to the guard's authority and is recorded as shared-card row D-032b. There is still no owner path to allow one blocked command (D-032) or to arm the stopper from a phone (D-099).

---

## 3. Level-of-abstraction fit

Right layer for a wording correction: the text is fixed where it is produced (each guard writer, the context-file writer, the CLAUDE.md section) and where it already sits on existing agents (migrations). The real exit belongs to the shared decision card, which is the project's next stage.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No change to authority — the guard's existing blocking authority is untouched.

The guard holds blocking authority on a pattern match today; that foundation is named in the spec and recorded for the shared card (D-032). This change neither adds nor widens it.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic. The level-1 block is classified invariant (irreversible-consequence for most matched classes); its over-breadth on disposable data is routed to D-032.

---

## 5. Interactions

- **Shadowing:** none. The message lines come after the same `BLOCKED:` line and before the same `exit 2`.
- **Double-fire:** none. Each migration step is idempotent and content-sniffed; the safety.md step returns early when the file or line is absent.
- **Races:** none. Each step reads and writes one file once per update, as other steps do.
- **Parity tests:** existing guard suites (database rules, SQL parity, command context, force-with-lease, literal credential) assert block behaviour, not the old ask text; none pin the removed strings (grep).

---

## 6. External surfaces

- The agent sees different text after a level-1 block, and its safety note and CLAUDE.md read differently. The person no longer receives a question with no effect, or a pointer to a missing screen.
- Codex reuses the same installed hook file, so it gets the same text. Codex/Gemini shadow files never carried the stopper section.

---

## 6b. Operator-surface quality

No operator surface file touched (no dashboard, approval page or form) — not applicable.

---

## 6c. Delight the user

No screen file touched — not applicable.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Unified by construction: every machine's update rewrites its own built-in hook from the same generator, runs the same idempotent safety.md and CLAUDE.md steps, and a fresh machine gets the new text from init. No shared state, notices or URLs.

---

## 8. Rollback cost

Revert and ship a patch. The hook text returns on the next update's overwrite. The rewritten safety.md and CLAUDE.md lines stay accurate in either state, so no agent repair is needed.

---

## Conclusion

Clear to ship once the second pass concurs. The block is unchanged and tested on all three copies; the dead asks are gone from every place an agent reads them; the remaining gaps have an owner, a lift condition and a 2026-12-04 check date.

---

## Evidence pointers

- Audit rows: `.instar/state/handoffs/card-standard-audit/ledger-v2.md` (D-032, D-099); deferral rows in `shared-card-rows.md` (D-032, D-032b, D-099).
- Convergence report: `docs/specs/reports/one-decision-card-migrator-wording-convergence.md`.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect class in the registry's sense is closed here (no prompt, gate, parser or classifier logic changes; guard message text, a context note and instruction text). The class "an instruction offers a reply or screen that nothing handles" is tracked for a standing check in the One Decision Card project's Tier 4.

- **`defectClass`:** `unbounded-self-action` — **`closure`:** `n/a` (negative declaration). Reason: no self-triggered action is added or modified; the guard still fires once per tool call, and the two migration steps run once per update and are idempotent.

---

## Second-pass review

Concur with the review (independent reviewer subagent, 2026-12-02 16:42 PST). Verified:
- Every level-1 branch still prints `BLOCKED:` then `exit 2` (init.ts two branches, getDangerousCommandGuard two, template one); only echo text and comments changed; `migrateHooks` still overwrites the hook every update.
- `migrateSafetyContext` returns early when the file or stock line is absent, is wrapped in try/catch, rewrites only the line-anchored stock line, and is idempotent.
- The D-099 regexes cannot cross lines (`m` without `s`) and need a same-line anchor; the passkey bullet (row D-100) has neither, and neither replacement re-matches its own pattern.
- Rollback, interaction and under-block claims are accurate; the new text forbids workarounds and points to a non-destructive route or a plain report.
