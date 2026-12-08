# Side-Effects Review — a bounded capability list in the always-loaded core

**Version / slug:** `capability-list-budget`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Claude Opus 5.5 fresh-context reviewer subagent, Small Failures session: one non-author read of the design under the owner's one-round rule (14:12 PT), verdict PROCEED with no real harm; its seven follow-ups are built in (see Summary). One read of the built code by a second fresh subagent (14:20 PT): PROCEED, no real findings; it confirmed all 14 allowlisted names then present in the template and that the new tests should pass against the canonical document.`

## Summary of the change

Spec amendment (a) to `docs/specs/claude-md-reference-layout.md` (new section 2.6), built in `src/scaffold/claudeMdLayout.ts`, with tests in `tests/unit/claude-md-reference-layout.test.ts`.

**What changes.** The always-loaded "Capabilities in the reference files" list (renamed from "Every capability in the reference files") is capped at `CAPABILITY_LIST_BUDGET_CHARS` (6,000 characters, including topic prefixes and overflow lines). The new function `capabilityListLines()` works like this:
- Each topic gets a share in characters, proportional to its name count.
- Every topic names at least 3 names.
- Names on `CORE_NAMED_CAPABILITIES` (16 entries) always come first and are always named.
- The rest follow in the canonical template's order until the share is spent.
- A topic that doesn't fit ends with "and N more, listed under `<every part file>` in INDEX.md".

The opening sentence of the reference section no longer says the list names every capability. It says the list names the ones the agent most needs, and that INDEX.md lists every one. The rule to check INDEX.md and `GET /capabilities` before concluding is unchanged.

**Why.** The list named every reference unit, about 12,905 characters for 408 names on Echo. It grew by about 130 characters a day as awareness entries were added, with no core edit, so unrelated changes went red on the core-headroom test (the "small failure, big delay" class). The 2,628-character trim in #4430 was a one-time gain.

**Measured** with Node type-stripping on Echo's real capability set (408 names), no build and no tests:
- today: 5,635 characters, 148 named, 260 counted in overflow, and all 14 allowlisted names then present (Lookup details, added after the screen, was named already);
- with 200 worst-length synthetic entries added: 5,626 characters, still under the budget;
- the core outside the list grew only 32 characters, which is one routing-table entry for the one new part file the extra entries created.

**Review follow-ups built in:**
1. the opening sentence is reworded;
2. the old "names every capability" test is replaced;
3. all three spec lines are amended;
4. overflow lines name every part file;
5. the allowlist always wins, and a test keeps it under half the budget;
6. shares are measured in characters;
7. order is the canonical template's.

**Basis.** Chief ruling 1301002a (14:13:01 PT): "as proposed on both". The change amends an Agent Awareness standard in CLAUDE.md, not a constitution article.

## Decision-point inventory

One decision changes: which reference capability names the always-loaded core shows. It is deterministic: the allowlist in code, then canonical document order, under a fixed budget. Nothing is blocked or deleted.

## 1. Over-block

Not applicable: nothing is blocked. A capability the list no longer names is still listed in INDEX.md and in its reference file, and its topic line says how many such names there are and where they are listed.

## 2. Under-block

- **Can an agent miss a capability it needs?** It now sees each topic's most important names and a count of the rest, instead of all 408 names in a run-on list. The rule that stops absence claims is unchanged and still in every session: read INDEX.md and `GET /capabilities` before saying something doesn't exist. The topic routing table is unchanged and complete. A feature an agent must know without looking goes on the allowlist.
- **Can the allowlist rot?** No. A test fails when an allowlisted name matches no unit, and another fails when the allowlist alone would take more than half the budget.

## 3. Level-of-abstraction fit

The cap sits where the list is rendered, in the same function that rendered it before. No caller changes.

## 4. Signal vs authority compliance

No authority is added or removed. This only changes what text the agent's instructions contain.

## 4b. Judgment-point check

None added. The selection is a deterministic function of the canonical document and the allowlist.

## 5. Interactions

- **Migration parity.** `refreshClaudeMdReferenceLayout` rebuilds every existing agent's core from the canonical document on each update, so existing agents get the bounded list with no new migration step. Codex and Gemini copies are rebuilt by the same path; `migrateFrameworkShadowCapabilities` slices by marker and doesn't read the list.
- **Core-headroom test.** Core growth from new awareness entries is now bounded by the list budget, plus one routing-table path per new part file. Feature notes like "Pinned session handoff" stop costing core room once this lands.
- **The heading rename.** "Every capability in the reference files" becomes "Capabilities in the reference files". Only the layout test read the old heading text (grep across src, tests, scripts and docs).

## 6. External surfaces

None. No route, config key, file location or message format changes. INDEX.md and the reference files are unchanged.

## 7. Rollback cost

A revert of one function and a constant block. The next update rebuilds every agent's core from the canonical document, so no state is left behind.

## Follow-ups from the code read (none holds the change)

- The allowlisted and floor names can go past a topic's share, so the 6,000 limit holds through slack, not by construction. The tests assert it today and with 200 worst-length entries. A final trim pass would make it exact.
- The first name in each line is charged for a separator it doesn't have, so the budget is used about 26 characters short in total.
- The loop stops at the first name that doesn't fit and doesn't try shorter names later in the list. That is deliberate, so the list stays a predictable prefix of document order.
- The template has two headings titled "Dashboard". The list removes the duplicate, but the second heading is ambiguous.

## Revision after the first screen (Turns cl355, 14:34 PT)

The screen went red on 4 tests, for 2 reasons:
- **Three fixture tests** (one unit, one integration, one e2e) asserted that the core names a newly added feature note. New notes come last in document order, so the cap counts them rather than naming them. Those assertions now check that the note is named or counted in an overflow line, and that INDEX.md names it. That is the amended rule.
- **The core-headroom test** asserts that the always-loaded list names "Lookup details", because core rows end with "(→ Lookup details)". It is now on `CORE_NAMED_CAPABILITIES`, so it is always named.

No logic change otherwise.

## Second revision (Turns cl359, 14:56 PT): third revision overall

Two more unit tests still assumed the old every-name rule. My first fix had searched only for the fixture name, not for every assertion on the core text.
- `awareness-entry-registry-consumers.test.ts:287` expects the core to name "Feature notes". It is now always named, since every awareness entry renders under that section.
- `claude-md-reference-layout.test.ts:212` expects the core to name a newly added template section. It now checks that the section is named or counted, and that INDEX.md names it.

This time I searched every test that reads the core region (claude-md-reference-layout, awareness-entry-registry-consumers, claude-md-core-headroom, job-mesh-awareness, web-chat-outbox-server, writeDiff, and the integration and e2e layout tests). No other assertion expects a reference capability name in the core.
