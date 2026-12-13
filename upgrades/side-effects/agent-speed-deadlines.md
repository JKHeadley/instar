# Side effects of Agent-speed deadlines

**Change class:** correction — corrects: observed: on 1 December 2026 an agent gave a 25-hour deadline for notes it then wrote in two minutes, and the owner asked that agents estimate from the work and record estimates that were far off — surface: agent estimates and deadline corrections in existing work records

This change supplies guidance through the generated instruction files. It adds no runtime decision point. The [Signal vs. Authority principle](../../docs/signal-vs-authority.md) continues to apply to any future check.

- **Over-block and under-block.** The entry rejects no operation. It tells agents what to check and record, and leaves deadline judgment with the agent.
- **Placement and interactions.** The template and identity renderer use one section. The update path appends it once to old files and leaves existing sections in place. Existing trackers remain the places to update commitments.
- **External surfaces.** The agent may make a better estimate or correct one it already gave. The change adds no automatic user message or service call.
- **Multi-machine posture.** Every updated machine reads the same bundled text. The section creates no machine-local record.
- **Rollback.** Revert the template and migrator changes. For existing full and non-Claude files, remove the exact generated section if it is still present.

## December 6 correction

The legacy Claude migration attempts an append. If an unfinished Markdown block would hide the appended heading, it leaves deadline insertion for a later update. This preserves the existing prefix and lets the current awareness validator report the malformed document. The non-Claude renderer and shadow migration retain their existing fallback. Shortening the shared guidance reclaims 295 characters in the always-loaded text without reducing the 2,000-character floor. It retains the evidence check, immediate authorized work, real waits, check-in time, and recording and correction of late estimates.

The change affects generated or migrated instruction text. It adds no network calls, write locations, approvals, or policy authority. The existing updater owns the write. To revert this correction, revert the follow-up commit before it ships.

## Rebase of 12 December 2026

The change was moved onto a newer main. One conflict: both sides added an import at the top of `src/core/PostUpdateMigrator.ts`, and both imports are kept. No guidance wording and no logic changed. The Change class line now gives its evidence in plain words, and the spec and its convergence report no longer carry message links.

The advisory lint `lint-awareness-entry-registry` notes that this change adds lines inside `patchClaudeMdContent`. The section stays where it is. An entry under `src/data/awareness/` is written into the `## Feature notes` section, which default Claude installs keep in a reference file read on demand, and an entry cannot add text under a core heading. This guidance has to be in the instructions an agent loads at the start of every session, on Claude-free installs too, which is the decision the spec already records.

The always-loaded core grows by 521 characters in the full template: the 519-character section and its two separating line breaks, counted from the source text. The rendered size was not measured here. `tests/unit/claude-md-core-headroom.test.ts` has to pass on the new main, because main's core also grew since the earlier review.

## Second-pass review

**Reviewer:** Ladder Compass session (Fable 5.2), non-author; read the staged source and records on the rebased tree, ran no tests; concurs.

The non-author pass read every changed line under `src/`, the unit test names and both Change class lines on the first rebase (12 December 2026, base `bbf895b211`). The change was then moved once more onto main `de7b971c2e` with no conflict: the patch is identical to the one read (same stable patch identity), and main's only change to `PostUpdateMigrator.ts` in between is in the push-lease guard hook text, far from this change. The reader noted one optional hardening, not a reason to hold: the fallback insert in `addAgentSpeedDeadlines` returns without checking that the heading is now visible. An earlier pass by the Design Standards session concurred on patch `9f0cc9f5397363f87928b24b6b2149ac5f3984b815c90d6c9bf0eed9666178a8` applied to `dbf202147a27bbf91dcf0e092a7ac1410a5b7964` on 6 December 2026. In that review checkout the reviewer confirmed the legacy prefix and retained shadow behavior, and the 2,000-character headroom check and 20 targeted assertions passed, including CRLF, malformed Markdown, repair, and repeat migration controls. That earlier review predates both rebases; the pass named above covers the rebased change. Tests, type check and lints are the screening machine's to prove on this tree.
