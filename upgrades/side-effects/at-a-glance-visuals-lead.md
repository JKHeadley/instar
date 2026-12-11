# Side-Effects Review — At a glance: visuals lead, detailed text waits for a tap (DS-DATA-12)

**Version / slug:** `at-a-glance-visuals-lead`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `a non-author helper of the authoring session (read-only pass on the full uncommitted tree)`
**Change class:** `Change class: capability — ladder: not applicable: a design rule checked by a person and one line of agent guidance; no code path, switch or setting is added`

Tier 1. Docs and guidance text only. Nothing was run by the author; the coordinator owns the test slots.

## Summary of the change

The Instar Design Standard gains one rule, DS-DATA-12: a page, dashboard, app or card summary an agent makes for a person leads with visuals, and its detailed text is revealed by a deliberate tap. The owner's words and the diagnosis are recorded as DF-0016. Every agent's always-loaded guidance gains one Feature Proactivity line that states the rule. A release note is included.

## Decision-point inventory

- `docs/DESIGN-STANDARD.md` — add — rule DS-DATA-12 (review check), with Earned from DF-0016 and one changelog row.
- `docs/design-feedback/DF-0016-at-a-glance-wall-of-text.md` — add — the owner's words, the diagnosis and the rule it earned.
- `docs/design/rule-ids.lock.json` — modify — issues the id DS-DATA-12.
- `generateClaudeMd` in `src/scaffold/templates.ts` — modify — one Feature Proactivity row (312 characters).
- `tests/unit/design-standard-parser.test.ts` — modify — expected rule count 69 to 70; machine-check count unchanged at 29.

No runtime decision point is added or changed.

## 1. Over-block

No issue identified. Nothing blocks: the rule is a review check and the guidance line is advice an agent applies before sending a summary.

## 2. Under-block

The rule has no machine check, so an agent can still send a wall of text. That is stated in the rule, the changelog row, DF-0016 and the release note. No machine check yet tells marks from sentences on an arbitrary page.

## 3. Level-of-abstraction fit

The rule sits beside DS-DATA-10 and DS-DATA-11, which it extends from dashboard tabs to every summary an agent makes. It was not added to the standards registry: a registry article needs the owner's ratification of the wording and a named enforcement, which this change does not have.

## 4. Signal vs authority compliance

No issue identified. Nothing here holds blocking authority; the guidance line is a signal to the agent's own judgment.

## 4b. Judgment-point check (Judgment Within Floors standard)

No issue identified. The check is a person's judgment (a non-author reads a phone-size screenshot), which is where this decision belongs.

## 5. Interactions

- DS-DATA-10 and dashboard floor F10: the rule says DS-DATA-10 still holds, that its 150 words are a ceiling, and that its limit of 5 large figures counts headline figures, not the one number each list row carries.
- DS-DATA-11: no conflict; the tap that reveals detail is the tap DS-DATA-11 already requires to open something.
- The always-loaded guidance budget: the new row is under the 400-character row cap. The free space left in the core was last recorded as 4,633 characters against a floor of 2,000; the current figure was not measured. `tests/unit/claude-md-core-headroom.test.ts` will say.

## 6. External surfaces

Every agent's always-loaded guidance changes by one line. Existing agents receive it on update, because the core is rebuilt from the template (`refreshClaudeMdReferenceLayout` in `src/core/PostUpdateMigrator.ts`). Agents in other projects do not have the Design Standard file; the line is written to stand alone.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no dashboard file, approval page or form is touched. The rule raises the bar for surfaces agents build; it changes none.

## 6c. Delight the user (Delight the User standard)

Not applicable to this change's own surfaces: it changes no screen. Its purpose is this standard's purpose, applied to summaries: the person sees the state without reading.

## 7. Multi-machine posture (Cross-Machine Coherence)

No issue identified. Text shipped with the release; no state, no machine-local behaviour.

## 8. Rollback cost

Revert the commit. The rule id stays issued in the lock file by the standard's own convention (ids are permanent); a reverted rule would be marked Retired.

## Conclusion

Safe to land as an ordinary docs-and-guidance change. Open point, stated not hidden: the standards registry is untouched and needs the owner's decision.

## Second-pass review (if required)

**Reviewer:** a non-author helper of the authoring session (not a peer session), read-only, on the full uncommitted tree at base ae87f8a24e, 2026-12-10 18:07 PT
**Independent read of the artifact: concur**

The reviewer read the parser, every test that reads the touched files, the fragment validator and the guidance update path, and found no harm that breaks a test or leaks private detail. Two notes were raised and both applied before this record was written: DF-0016 was given the full entry shape with its rules table, and the rule now says how DS-DATA-10's limit of 5 large figures applies. The change class was not challenged.

## Evidence pointers

None run. `node scripts/check-repo-invariants.mjs` was run on the tree and reported that the invariants hold.

## Class-Closure Declaration (display-only mirror)

Not applicable: this change fixes no defect in an agent-authored artifact and adds no self-triggered controller. It adds a rule.
