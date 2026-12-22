# Side-Effects Review — Group: Opus 5.6 and Sonnet 5.6

**Version / slug:** `group-claude-opus-sonnet-56`

**Change class:** capability — ladder: not applicable: an owner decision adds two Claude models and moves the shipped Claude defaults to them, there is no switch to stage

## Summary of the change

Claude Opus 5.6 and Sonnet 5.6 join every list of known Claude models, with their own prices, and become the shipped Claude defaults. On update, a saved default of exactly `claude-opus-5-5` moves to `claude-opus-5-6`, once. Tier 1; the risk check suggests Tier 2 because the update step lives in `PostUpdateMigrator`.

## Composition

The single member is upgrades/side-effects/claude-opus-sonnet-56.md, with its plain record upgrades/side-effects/claude-opus-sonnet-56.eli16.md and its release fragment upgrades/next/claude-opus-sonnet-56.md.

## Decision-point inventory

- `KNOWN_CLAUDE_MODEL_IDS` — modify — accepts two more exact ids.
- `CLAUDE_REVIEWER_EXPLICIT_MODELS` — modify — accepts `claude-opus-5-6` as an explicit reviewer pin.
- `PostUpdateMigrator.migrateOpus56Default` — add — moves four settings only on an exact match, once.

## 1. Over-block

Nothing new is refused.

## 2. Under-block

An unlisted Claude id is still refused `off-enum`. A saved escalation default of `claude-opus-4-8` stays, and so does a pin on one topic.

## 3. Level-of-abstraction fit

The ids are added to the lists that already decide this. No new mechanism.

## 4. Signal and authority

Fixed lists and exact-match edits; no new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment point is added.

## 5. Interactions

The feedback review records the Opus that reviewed. Readers match only the prefix, so older rows still read as passed.

## 6. External surfaces

Two more accepted model ids. No route changes. New Claude sessions without a setting start on the 5.6 models.

## 7. Multi-machine posture

Machine-local config, moved on each machine when it updates. Between updates two machines may differ, and the machine-coherence row shows it.

## 8. Rollback cost

Revert the commit. A default already moved to 5.6 is then dropped at the clamp and the session starts on the account default.

## Conclusion

A bounded addition the owner ordered on 2026-12-21.

## Evidence pointers

tests/unit/PostUpdateMigrator-opus56Default.test.ts, tests/unit/Models.test.ts, tests/unit/usagePricing.test.ts and tests/integration/model-tier-swap-route.test.ts.

## Seen before

- **Searched:** main's source and history for `opus-5-5`, `KNOWN_CLAUDE_MODEL_IDS` and the model manifests.
- **Found:** the same list lagged a model release on 2026-09-06 (the Claude 5 family), 2026-09-24 (Opus 5.5) and 2026-11-09 (Fable 5.2).
- **Differs:** this also moves saved defaults on installed agents, which the earlier additions did not. It does not make the list follow releases by itself.

## Second-pass review

**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me (Echo Bugs), the non-author reviewer; concurred on 2026-12-21

The reviewer read the whole update step, the model lists, the headless adapter and the agent text, searched the source for the old ids, and found no real harm. The reviewer agreed that a saved `claude-opus-4-8` escalation default should stay.
