# Side-Effects Review — one choke point for degradation-report text

**Version / slug:** `report-choke-point`
**Date:** `2026-11-30`
**Author:** `echo`
**Second-pass reviewer:** `a fresh independent reviewer: CONCERN on tree 581485d2 (blocking: a slow regex), fixed; CONCUR on tree e1892a3b`

## Summary of the change
`scrubReportText` (new, pure) is called once at the top of `DegradationReporter.report()` and once in `reportStructured()`. It cuts text after a command-failure marker or stack frame, keeps a closed list of fixed phrases, runs `scrubForStore`, and caps length (300 for reason, 1000 for primary/fallback/impact). Replay of the restart queue re-cleans old entries; the reporter's own console error lines are cleaned. `GET /health/degradations` gains a counts-only `scrubbed` block. A shrink-only ratchet freezes today's 388 raw-error `reason:` sites. Files: src/monitoring/scrubReportText.ts, src/monitoring/DegradationReporter.ts, src/server/routes.ts, src/data/stageBCertifiedSet.ts (excluded-with-reason entry for the new module; the manifest check on the M5 found it missing), src/data/awareness/degradation-report-text-cleaning.md, scripts/report-reason-raw-error-scan.mjs, scripts/report-reason-raw-error-baseline.json, tests (3 new, 1 updated). Tier 1 declared (a revert fully undoes it; no blocking authority, no persistent state, no migration); basis: the Chief of Staff approved the design on 2026-11-30 (message 59776d03). The one route touched, `GET /health/degradations`, gained one additive field (`scrubbed`); its body is now built by `DegradationReporter.degradationsResponse()` with the same existing fields, and a supertest-level check (`tests/unit/health-degradations-scrubbed-route.test.ts`) covers it. Effort: one build pass plus one review round (the independent reviewer's concern: an exponential-backtracking marker regex and a cap order that could trim the kept suffix; both fixed, see §1/§2), no commit attempts yet.

## Decision-point inventory
- Storage-error naming in report()/reportStructured(): pass-through (now runs on cleaned text; kept codes preserve the match).
- No new block/allow decision. Cleaning changes text, never whether a report is recorded, filed, alerted or dispatched.

## 1. Over-block
No block/allow surface. Over-cleaning (text lost that should stay): stderr after the marker is dropped (accepted by the Chief); a long reason loses its head past 300 chars (the cap cuts the free-text head first; the fixed suffix of marker label + kept phrases is kept, and only when that suffix alone is over the cap, which needs a fixed label of roughly 220+ characters (6-7 long parenthesised items), are whole kept phrases dropped from the end and, last, the label shortened; a kept phrase is never cut in the middle); the labelled-secret pattern can redact a 12+ char word after "token"/"secret"/"password" (e.g. "token expired_or_revoked_now"); an indented prose line shaped like a stack frame ("  at foo.js:1:2") is cut. Each is counted in `scrubbed`.

Running cost (review finding, fixed): the first marker regex let an optional ", " separator inside a repeated group overlap a case-insensitive code alphabet that could also eat the word "killed", so "Command failed (" + "code ABkilledkilledkilled" × 13 (~340 chars) took ~10 s, synchronously, on every report. Every regex in the module is now bounded and unambiguous: case-sensitive code alphabets ending in `\b`, a REQUIRED literal ", " between at most 7 items, distinct literal starts for every alternative, bounded spaces, a 400-char bound on a stack-frame line and 7-digit bounds on line/column, `{1,3}` instead of `+` in the class-label pattern, a bounded trailing-whitespace trim, and a 400-match cap per keep pattern. Input is sliced to 20,000 chars first. The worst case per scan position is a fixed constant, so time is linear in the (sliced) input. 13 hostile inputs (the review's exact input at 13 and 800 repeats, unclosed parenthesised items, 1,300 repeated "Command failed (" prefixes, 800 repeated markers, 20,000 chars of keep-list words, a 20,000-char code run, 10,000 space/no-break-space pairs, 2,500 stack-frame lookalikes, a 19,000-digit frame, an unclosed killed-with paren, 19,000 spaces before a frame, repeated class labels) are pinned under 50 ms each; measured locally at 0.02-0.7 ms. The ratchet scanner's patterns are also linear (its one nested shape, `[^()]*(?:\([^()]*\)[^()]*)*`, is the unrolled-loop form with literal parentheses between runs), and it runs only in tests.

## 2. Under-block
- A provider echoing the prompt without a command-failure marker, or behind a free-text parenthetical "Command failed (...): ", passes through, held only by the cap.
- Prompt or message text a caller puts BEFORE the marker (e.g. `judge failed for "<message>": Command failed: …`) is kept: everything before the marker is treated as the caller's own words. Held only by the cap and the credential scrub.
- Cause text appended WITHOUT any marker (e.g. `failed; cause: <provider text>`) is kept the same way.
- Marker forms now covered: Node's "Command failed:" and its fixed "(exit code N, signal SIGX, killed, code X)" / "with exit code N" forms, and the execa forms "Command failed with ENOENT:", "Command was killed with SIGTERM (Terminated):", "Command timed out after N milliseconds:", with 1-3 spaces or no-break spaces between words and before the colon. Not covered: other libraries' wording, more than 3 spaces, tabs or other Unicode spaces between marker words, and an all-caps "COMMAND FAILED:".
- A prompt containing a keep-list word (e.g. "EACCES") keeps that single word.
- Feature names are not cleaned. Reports already stored or sent are not cleaned.
- `source.probeSignature.reason` on the structured path is not cleaned: it is inside the HMAC-signed probe envelope (Remediator `canonicalProbeEnvelopeBody`), so changing it would make every signed probe event fail verification and route to audit-rejected. It is written by probe code as a fixed outcome reason, not error text, and no production emitter sets it on this base; it does reach the restart-queue file on disk as written.
- The ratchet is line-based (misses reasons built in a variable or spanning more than 2 lines). Its safe-helper list names `safeErrorDetail` from the unmerged leak change (PR 4167); if that helper ships under another name, its sites fail the ratchet loudly until the list is updated. `describeExecFailure` is not on the safe list, because it returns a non-execFile message unchanged.

## 3. Level-of-abstraction fit
Right layer: the reporter is the single funnel every report passes through, so one call covers every sink. It reuses the shared credential scrubber (durableSecretScrub) rather than a fifth copy. Per-site structured causes remain the real fix; the ratchet pushes toward them.

## 4. Signal vs authority compliance
- [x] No: this change has no block/allow surface.
It transforms text and counts; it never suppresses a report, alert or dispatch.

## 4b. Judgment-point check
No new static heuristic at a competing-signals decision point. The marker and keep-list are a sanitisation floor on enumerable shapes, not a decision.

## 5. Interactions
- Shadowing: runs before storage naming; naming still matches on kept codes (tested). ErrorCodeExtractor sees kept codes (tested). Redactor now runs on clean text.
- Double-fire: none; counts increment once per report (replay not counted).
- Races: none; synchronous, pure.
- Feedback loops: no; scrubbing never calls report(). The reentrancy guard and MAX_EVENTS are untouched.
- Runbooks matching reason.full only apply to structured provenance; no production reportStructured caller exists.

## 6. External surfaces
Feedback reports filed upstream carry less text (intended). Console, degradations.json and /health/degradations hold cleaned reasons. /health/degradations adds `scrubbed` (additive). No operator-facing actions.

## 6b. Operator-surface quality
No operator surface: not applicable.

## 6c. Delight the user
No screen a person sees changes: not applicable.
- Screenshots: no visible change. Report text gets shorter; no layout or screen moves.

## 7. Multi-machine posture
Machine-local by design: each machine's reporter cleans its own reports before they leave that process; the scrub counts are per-process observability (like the event list). /health/degradations is a this-machine answer, as before. No notices, no durable state beyond what each machine already wrote, no URLs.

## 8. Rollback cost
Revert the calls (or the commit) and ship a patch. Already-cleaned entries in degradations.json stay cleaned; no migration, no agent repair.

## Conclusion
Clean to ship once the second-pass reviewer concurs. The first independent review raised a concern (exponential regex backtracking; a cap order that could trim the kept suffix); both are fixed and pinned by timing and cap tests. Known limits (no-marker echo, text before the marker, marker-less cause text, keep-list words, unsigned-probe reason, line-based ratchet) are stated above and pinned in tests where testable.

## Second-pass review (if required)

**Reviewer:** a fresh independent reviewer subagent (no author context, read only, no suite run; it ran the pure function and the scanner on scratch copies).
- First pass, staged tree 581485d25588cd48cdca3516594ccb8fe92187c7: CONCERN. Blocking: the command-marker regex could hang the event loop (exponential backtracking: 10 s at about 340 characters). Fixed: every pattern bounded and case-sensitive, separators required, a timing test with 13 hostile inputs. Also fixed: the cap order (free-text head cut first), more marker forms (execa wording, spacing), an HTTP-level test of the route field, the scanner's safe-helper list, and artifact wording.
- Second pass, staged tree e1892a3b08f4c46e203c3b9e5c20396d737e7d68: CONCUR. It re-ran its hostile inputs (all 1 to 4 ms up to 5 MB), audited every regex, checked the cap order and idempotence, the route body (same fields plus `scrubbed`), the probe-signature decision (left alone: it is inside a signed envelope) and the baseline (388, none new or stale).
- Accepted non-blocking: `COMMAND FAILED:` in capitals, tabs, four or more spaces and a full-width colon are not treated as a marker; a stack frame indented more than 16 spaces or longer than 400 characters before its location is not treated as a frame (held only by the 300 cap); the marker's own fixed label can keep a caller's capitalised word when the marker is the first one in the text (no new exposure: text before the first marker was already kept).
**Independent read of the artifact:** done by the same reviewer; it matches the code apart from the two uncovered shapes now listed above.

## Evidence pointers
tests/unit/report-choke-point.test.ts (includes "linear time on hostile input"); tests/unit/report-reason-raw-error-ratchet.test.ts; tests/unit/health-degradations-scrubbed-route.test.ts (supertest, binds a loopback listener); tests/unit/degradation-reporter.test.ts.

## Class-Closure Declaration (display-only mirror)

- defectClass: `durable-output-secrets` (raw sensitive content written into a durable output); closure: guard. `tests/unit/report-reason-raw-error-ratchet.test.ts` refuses any new raw-error `reason:` site, and the runtime floor `scrubReportText` cleans every report at the one funnel.
- defectClass: `unbounded-self-action`; closure: n/a. The change only scrubs report text in existing sinks. It adds no self-triggered action and does not change restart, delivery, or retry decisions.

## December 2 verification repair

The combination with main at `71a3820434` exposed 19 raw-error matches beyond the original list. The repair uses the existing structured failure description at affected callers. Two timeout reasons already returned fixed labels and now compute that result explicitly. The SleepWake reason and its adjacent context are formatted separately with the same behavior. The original 388-entry baseline and threshold stay in force. The scanner currently finds 386 sites, all covered by that baseline.

The intent check also misread a report string as conversational input. Naming the bounded report value according to its role resolves that finding without changing the detector or the sanitizer's behavior. The diagnostic rewrite preserves the existing reason prefix used by wake reconciliation and leaves retry and decision outcomes intact. Raw diagnostic output in separate sink fields remains outside this repair.

A fresh independent static review concurred on source tree `fe28672e`. The M5 then passed both ratchets and all 79 focused tests across six files. There is no new action authority, schema, or cross-machine state. A revert restores the prior diagnostic wording. Regular shared verification is still required.

## December 4 landed recovery readback

The tested tree a59d5bda on main 75609dcd preserves the exact guarded base evaluation before pull-request checkout and install, the cleanup and retry paths, and the unmeasurable verdict on failure. The revised verifier carries structured failure details into reports and retry diagnostics. The three changed SessionManager report reasons are structured, and the held-conversation key stays in local deduplication. The existing direct deferred-pane console diagnostic remains separate from the report fixes.

Identity and a fresh independent reviewer concurred on that exact source, and two focused Mini turns passed all 242 tests across six files. Main advanced to 41df458a with the pending-inject read fix. It changes no files in this patch. A combined-tree scan found zero new baseline entries. Canonical verification must run against the publication head and its current base.

## Antigravity handover follow-up

The first shared run on 22b32531 found two unit failures after the original cleanup collapsed known handover outcomes into a generic description. The handover now returns a fixed diagnosis for a backup exclusion failure, an account mismatch, and an unverified sign-in. The slot permission response keeps the numeric mode. Unknown exceptions still use structured failure details. The same checks run in the same order, return the same failure reason code, and stop at the same point. The backup command output and account address stay out of the message.

Identity reviewed exact source and tests in tree 4e17bdcf. The Mini passed all 10 handover and five raw-error scan tests on that tree. The shared rerun must verify the published correction.
