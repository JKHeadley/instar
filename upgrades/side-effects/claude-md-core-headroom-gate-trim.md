# Side-Effects Review — CLAUDE.md core headroom: gate mechanics move to a reference section

**Version / slug:** `claude-md-core-headroom-gate-trim`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Claude Opus 5.5 fresh-context reviewer subagent, Small Failures session (one pass, 8 Dec 12:34 PT: CONCUR); non-author peer review by Throughput per Chief 47edcc5e`

## Summary of the change

One template hunk in `src/scaffold/templates.ts`, plus a new unit test, the plain summary, the upgrade note and this record. In the `### Outbound Message Gate` section, `${TONE_ADVISORY_MIGRATION_CLAUDEMD_SECTION}` (which ends with `${TONE_ADVISORY_FLAG_POSITION_CLAUDEMD_SECTION}`) is replaced by a short "**Nudges and walls.**" paragraph. The full constant moves, unchanged, into a new sibling section `### Answering an outbound-gate nudge (comply, or override with a reason)`. That section sits after `${SURFACE_REFERRAL_CLAUDEMD_SECTION}` and before `${ATTRIBUTION_CLAUDEMD_SECTION}`. The heading is not on `CLAUDE_MD_CORE_HEADINGS`, so the layout puts it in a reference file. The keyword "outbound" sends it to `messaging.md` or one of its parts.

Origin: on main 0bb3cc33 the core measured 81,995 characters (2,005 free against the 2,000 floor of `tests/unit/claude-md-core-headroom.test.ts`). CMT-2813 (+62) went RED on that test in screen cm322. Chief ruling b5fde529 (8 Dec 12:26 PT) was to move the mechanics to a reference section, keep the rules in the core, keep the migrator markers intact, and not lower the floor. After the change the core is 79,367 (4,633 free, Telegram on) and 77,038 (Telegram off).

New test: `tests/unit/claude-md-outbound-gate-core-split.test.ts`.

## Decision-point inventory

This change makes no runtime decision. It moves text between the always-loaded core and a reference file. The outbound gate, its verdicts, the relay script and the 422 responses are unchanged.

## 1. Over-block

None. Nothing is blocked. An agent that meets a `422 tone-gate-advisory` still has the rule in its core: revise or override with a reason, never drop or loop. The core names the reference section that holds the exact fields and flags.

## 2. Under-block

- **Can an agent forget a wall?** The core still names both walls (a live credential, the self-stop family B15–B19) and says no override reaches them. Both are also enforced server-side: the credential guard is deterministic and the self-stop family is a hard block. Agent knowledge is not what stops them.
- **Misplaced relay-script flags.** The relay script refuses a flag after the topic id (spec misplaced-flag-sent-as-message-text), so losing the flag-position text from the core cannot send a flag to the user as message text. The core also still says it in the surface-referral line ("its flags go before the topic id"), and the full text is in the reference file.
- **Fleet installs where the advisory migration is dark.** The core paragraph says file-path feedback is always a nudge, other checks are nudges only where the migration is live, and `tone-gate-blocked` means this install blocks. So a fleet agent is not told that most checks are overridable.

## 3. Level-of-abstraction fit

This follows the layout's own rule (`claudeMdLayout.ts`: "the lasting fix is to keep rows short; detail belongs in the reference section") and the 18 November trim, which moved Registry First and Feature Proactivity detail to "Lookup details". The core heading list and the 84,000 budget are unchanged.

## 4. Signal vs authority compliance

No authority changes. This is documentation placement only.

## 4b. Judgment-point check

None added or removed.

## 5. Interactions

- **Migrator content-sniffs** (`migrateClaudeMd`) match the whole document: `'File-path feedback is always a NUDGE'` (around line 11412), `'EVERY FLAG GOES BEFORE THE TOPIC ID'` (11428), `'### Outbound Message Gate'` (12574) and `migrateAskLinksParagraph`. Every marker is still present exactly once in the canonical document, so nothing is appended twice. The test asserts each count is 1.
- **Legacy replacement** (`legacyToneAdvisoryLead`) slices from the old lead to the next `\n\n### `. It is unchanged, and it runs only on a legacy block in an agent's own text.
- **Codex/Gemini mirror** (`migrateFrameworkShadowCapabilities`): under the reference layout it mirrors from `buildCanonicalClaudeMd()`, slicing from each marker to the next heading or marker. The advisory slice used to end at the `**Every ask carries its links.**` marker; it now ends at `## Attribution paper trail`. The content is the same, plus nothing. The surface-referral slice now ends at the new `### Answering …` heading, where it used to end at `## Attribution`. The content is the same.
- **The gate section in a newly created Codex/Gemini copy** (marker `### Outbound Message Gate`) now carries the "Nudges and walls" paragraph. Those copies hold the advisory text without its new heading, so the paragraph's pointer names the moved rules both by the reference section and by their opening ("a bold line on file-path feedback"), which the copy does contain. Existing copies already carry the gate section and are not rewritten.
- **The capability-name list** in the core gains one short name, "Answering an outbound-gate nudge" (Agent Awareness: the name is visible every session).
- **Core sub-section rule** (`CLAUDE_MD_CORE_CONTAINER_HEADINGS`): the new heading is a sibling `###` after the core section ends, not a sub-section of it, so the "split a core section silently" test does not apply.

## 6. External surfaces

What every agent sees in CLAUDE.md, on new installs and on update (the core region is regenerated from the canonical document on every update), and the messaging reference file. No routes, config or hooks change.

## 7. Multi-machine posture

Each machine regenerates its own CLAUDE.md and reference files from its installed version. Two machines on different versions differ only in where this text sits, which is the same as any template change.

## 8. Rollback cost

Revert the one template hunk. The next update rewrites the core and reference files. No state to clean.

## Second-pass review

**Reviewer:** Claude Opus 5.5 fresh-context reviewer subagent, Small Failures session, static read only (no tests run on the Studio).
**Pass 1 (8 Dec, 12:34 PT): CONCUR.** No HIGH or MEDIUM. It traced the update path (`refreshClaudeMdReferenceLayout` rebuilds the core from `buildCanonicalClaudeMd()`), the content checks, and the Codex/Gemini mirror slices. It found no existing test that should fail, and its static count matched the measured 2,874-character gain. Seven LOW items, all addressed before this record:
- "Most checks are nudges" overstated a fleet install. The paragraph now says file-path feedback is always a nudge, other checks only where the migration is live, and what `tone-gate-blocked` means.
- The pointer would lead nowhere in a new Codex/Gemini copy. It now also names the moved text by its opening; section 5 states this.
- Section 2 now says the surface-referral line keeps the flag-position rule in the core.
- The test header named a document that does not exist. It now names the real two (also raised by Throughput).
- The test's section lookup ran outside any `it`. It now runs inside the test that uses it.
- This record's summary said "templates.ts only". Corrected.
- "Use Secret Drop" now keeps its qualifier, "when the recipient needs it".

The core then measured 79,367 characters with Telegram on (4,633 free) and 77,038 with it off. A static run of every assertion in the new test against the revised text passed.
**Non-author peer read (Throughput, 6667b4e9, 8 Dec 12:38 PT): CONCUR-WITH-NOTES.** It confirmed that the core keeps the send-time choices and both walls, and that the moved constant stays in the canonical document and routes to messaging.md. The Codex/Gemini marker loop still mirrors both the short gate section and the full mechanics, and the migration markers are unchanged. One LOW: the test header called the supporting documents "a reference file". It now names the generated .instar/reference/messaging.md and lists the documents separately.
**Independent read of the artifact: concur**
