# Convergence Report — Submit a bracketed paste to Claude Code

**Spec:** [docs/specs/claude-paste-submit.md](../claude-paste-submit.md)
**Slug:** `claude-paste-submit`
**Converged at:** 2026-12-20 (one review round)
**Iterations:** 1
**Round 1 design findings:** 3, all resolved in the spec and code after the round (see below). No second round was run: the operator's standing rule is one review round with one non-author reviewer, so the resolutions go to that non-author review rather than to a confirming round.

related-work-review-sha256: fedbec8d838df1ce430bb0fcc2daf72ebdca585c2abd7a5ed95359b07db6d6b8

Round 1 reviewed body digest: b01507c7ba5f9c61c100deb1757b231c8638bc6f856b7a827d380bc5c7c33dda. After the round-1 resolutions the body digest was f603cea3e887a1d3092234f55ddde2ec5130caba9bba53d414ebb2ab5dfbc4be. The digest above is the body after the independent second hold by Ops (see "After the round" below); the related-work evidence block is unchanged throughout.

## ⚠ Cross-model review: DEGRADED — ALL ROUNDS (degraded-all-rounds)

codex-cli (gpt-6.3-astra) was installed and signed in. Both attempts in round 1 timed out (the default 120 s budget, then 420 s) and returned no findings. Gemini is not signed in on this machine. The review therefore rests on the internal Claude reviewers and the Standards-Conformance Gate, with no outside-family opinion. The approver should weigh that.

## ELI10 Overview

Instar sometimes hands a message to a Claude Code session by pasting it into the session's input box and pressing Enter. Claude occasionally is not ready for that Enter yet, so the message just sits in the box. Instar already watches for this and presses Enter again, but it was pressing the first Enter too early (half a second after the paste) and it sometimes misread the screen.

This change waits one second before the first Enter on Claude sessions, which is when the old "press again" used to happen anyway. It also teaches Instar to read Claude's input box properly: Claude shows old messages with the same arrow it uses for the input box, so Instar now looks only at the current box, reads text that spans several lines, and compares it the same way it built the marker it is looking for. If the screen does not look like a normal Claude screen, Instar uses its old reading.

The trade-off: every pasted message to a Claude session waits half a second longer. In return, fewer messages get stuck and fewer answered messages get reported as undelivered. How often Claude really drops the Enter in daily use has not been measured; the tests use a simulated screen whose layout was checked against real Claude screens.

## Original vs Converged

- Originally the spec said a screen without the usual Claude layout (for example a box drawn around the input) would use the old reading. Review found that, with an older answer on screen, the new reader stopped at that answer first and said "delivered". Now a boxed input line hands the decision to the old reader before any answer can end the search. Why: otherwise a stuck message is never retried.
- Originally the comparison ignored that the terminal capture drops spaces at the end of each line. A message whose first line ended in a space never matched, so it read as delivered. Now spaces before a line break are ignored on both sides.
- Originally the spec said the screen reading only decides whether to press Enter again. It also decides two "was it delivered" answers that callers trust without retrying. The spec now says so, and says which way it errs when it cannot tell.
- Before the round, an independent check (Ops) found that messages starting with an agent-message banner or a "- " bullet were misread, because the marker had those characters removed and the screen text did not. The reader now removes them from the screen text too; that fix and its tests were in the reviewed body.
- The spec now names the collapsed-paste case (`[Pasted text #N]`) and its existing recovery path, adds a burst-latency sentence, and pairs the graduation measure with counts that would rise if the reader went blind.

## After the round: second independent hold

Ops held the change a second time and listed every known case; all were fixed together and every earlier case is kept as a regression test:
- The marker is normalized once (banner strip plus spaces before a line break) and that form is used in the length loop, the blank-row branch and the final check. A trailing space before a blank row now matches.
- A fallback to main's generic reader is bounded to the current composer and the lines below it, so an identical old echo above the newest answer can never read as stuck (banner-only composer, empty bordered box, bordered or unbordered different draft). Each of those cases also proves zero extra Enter through the verify path.
- A blank row right after a banner-only first line is part of the draft, so a banner, a blank line and then the matching text reads as stuck and is recovered with exactly one extra Enter.
- The three outside agent names in the problem statement were generalized.
- Spec only (no code): a known limit is now stated — in a bordered composer the generic reading matches only a single-line marker, so a stranded multi-line draft there is missed, as on main. The body digest before this edit was 6df4c63feba266ccc8df5d0bcd46f98590ed59d7bdd0c6c3ab2201fa54b2ccf3.

These are code and wording corrections found by an independent reviewer outside this round; no further review round was run.

## Experience fit

- Source: the approved feedback cluster (fb-3675796e-061, 14 reports across four agents) and Echo's report of an answered first message flagged as unsubmitted. Goal: a message pasted into a Claude session is submitted without a person pressing Enter, and an answered message is not reported as undelivered.
- Ordinary journey: a multiline message is pasted, Claude takes the single Enter after one second, the verifier sees an empty composer or an answer and stays quiet. Contrasting cases: a dropped Enter on an expanded draft is recovered with exactly one extra key; an answered turn with an empty composer sends no key; a collapsed paste is unchanged (monitor-tick retry); a bordered layout now defers to main's reader.
- Evidence limits: simulated terminal and fake clock; live pane line shapes checked, no live paste captured; field frequency unmeasured.
- Trust/approval portion: not applicable — the change adds no approval, ask or authority surface.
- Disposition: fits the goal after the round-1 resolutions.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | decision-completeness (2), adversarial (1) | 3 (resolved) | 14 | Proposed design, Maturation plan (graduation criterion), Testing |

- Standards-Conformance Gate: ran (9 flags), checked: true, one run.
- Internal reviewers: six lenses run as three parallel Claude subagents (security + adversarial; scalability + integration; decision-completeness + lessons-aware), session model Opus 5.5.
- External: codex-cli gpt-6.3-astra degraded (timeout) on both attempts; gemini-cli not signed in; the Anthropic clean-door family was available but not run (at most one external CLI was authorised for this round).

## Full Findings Catalog

Round 1.

Security lens: no design findings. PRECISION: the framework value is self-reported by the pane's tmux environment; it only selects the wait and the reader on that same pane.

Adversarial lens:
- DESIGN, low — "starts with" is final, so a marker with a trailing space, a pre-existing human draft, or a narrow wrap reads as submitted. Resolution: trailing spaces before a line break are now ignored on both sides (fixed, tested). Pre-existing human draft and narrow wraps: left behind (see below).
- DESIGN, low — collapsed paste not recognised. Not a regression (main's reader misses it too); resolution: named in the spec with its backstop (monitor-tick retry). Counted as resolved by disclosure, not code.
- PRECISION — the answer check relies on Claude drawing the composer at the bottom; a selection menu drawing `❯ 1.` at the left edge reads as the composer (same verdict as main).

Scalability lens: PRECISION — the half-second adds up per message within one pane's sequencer. Sentence added.

Integration lens (all PRECISION):
- Sessions without `INSTAR_FRAMEWORK` in their tmux environment (triage, headless job spawns, sessions predating the variable) keep the 500 ms wait and the generic reader; the graduation measure mixes them. Left behind.
- The observed-delivery callers read the framework cache directly rather than `getSessionFramework`; an uncached session uses the generic reader. Left behind (calling the resolver there breaks the existing observed-delivery test harness, which builds the manager without the cache).
- The multi-machine key `hardware-bound-resource` is a stretch for a local tmux pane; posture itself not contested. Left behind.
- The carried 2026-11-26 Tier 1 decision record and trace disagree with the current Tier 2 trace; the ELI16 and side-effects files still mention the constants-only follow-up. Left behind: kept by instruction as the PR's dated history.

Decision-completeness lens:
- DESIGN, medium — a bordered composer under an earlier answer returned "not stranded" without falling back. Resolution: a border-prefixed prompt line now hands off to the generic reader (fixed, tested; the test fails on the earlier code).
- DESIGN, medium — the spec's "informs recovery only" was false; the reader also decides two observed-delivery verdicts. Resolution: spec corrected, failure direction stated.
- PRECISION — no separate Frontloaded Decisions section; decisions are concrete in Proposed design.
- Counts: frontloaded decisions 5, cheap-to-change-after tags 0, contested-then-cleared 1 (the 1000 ms exemption), open user decisions 0.

Lessons-aware lens (no design findings):
- PRECISION — P20/L5: no layout-change detector; collapsed paste unnamed. Collapsed paste now named; detector left behind.
- PRECISION — graduation criterion could not tell a fix from a blind reader. Fixed in passing (paired counts).
- PRECISION — L7 evidence bar: synthetic timing, honestly disclosed; acceptable because a revert undoes it.
- Fixed limits: 1000 ms Claude settle (moved from 500) — basis is the former first-recovery time; the exemption was contested and cleared as honest; the gap noted is a readiness-watching trigger, left behind. All other limits unchanged.

Standards-Conformance Gate (signal-only), 9 flags, each weighed:
- Judgment Within Floors, 1000 ms fixed wait — noted; argued exemption in Decision points touched; readiness-informed trigger left behind.
- Judgment Within Floors, four-action recovery ceiling — pre-existing, not changed here.
- Verify the State, Not Its Symbol, answer glyph and prefix — noted; failure direction now stated in the spec; prefix collisions pre-existing.
- Never Silently Cut the Data, 40-character marker — pre-existing, not changed here.
- Scrape/Parser Fixture Realness — partly addressed: fixture layout checked against live pane line shapes; no live paste capture. Left behind.
- Bug-Fix Evidence Bar — disclosed; synthetic timing.
- Live-User-Channel Proof Before Done — noted; dev-agent observation after release is the declared path.
- Recall by Meaning — related-work search used keywords plus reading of the matched items; noted.
- Constitutional Traceability — noted; parent standard not named in frontmatter.

## Proportion

Tier 2; `src/core/SessionManager.ts` about +50/−8 lines plus tests; 1 round used against a cap of 6, under the one-review-round rule.

## Left behind

- A pre-existing human draft in the composer before the paste reads as submitted on observed paths (never sends a key over it); rare on agent-only panes.
- A marker that wraps on a pane narrower than about 42 columns reads as submitted.
- A Claude selection menu drawing `❯ 1.` at the left edge is read as the composer (same verdict as main).
- No detector for a Claude layout change; the fallback is main's reader.
- Sessions without `INSTAR_FRAMEWORK` (triage, headless jobs, older sessions) keep the old timing and reader.
- Observed-delivery callers use the framework cache, not the resolver.
- Multi-machine key wording (`hardware-bound-resource`) could read "no new state surface".
- Stale 2026-11-26 Tier 1 decision record and trace, and the constants-only follow-up paragraph in the ELI16 and side-effects files, kept as dated history.
- A readiness-watching paste trigger instead of a fixed settle.
- No live paste capture into a real Claude pane; field frequency of dropped Enters unmeasured.
- No separate Frontloaded Decisions section.
- Parent constitutional standard not named in frontmatter.

## Convergence Verdict

One review round ran. It raised three design findings; all three are resolved, two in code with regression tests that fail on the earlier code and one by correcting the spec. Fourteen precision items are left behind above. The external cross-model pass degraded on both attempts. Per the one-review-round rule, the next step is the non-author review of these resolutions, then approval by the approver; this report does not add an approval.
