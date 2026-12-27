---
title: "The constitution check reads a spec whole, or says it did not check"
slug: "conformance-check-reads-whole"
author: "echo"
parent-principle: "Never Silently Cut the Data a Decision Depends On"
eli16-overview: "conformance-check-reads-whole.eli16.md"
review-convergence: "2026-12-01T19:05:54.647Z"
review-iterations: 3
review-completed-at: "2026-12-01T19:05:54.647Z"
review-report: "docs/specs/reports/conformance-check-reads-whole-convergence.md"
related-work-review-sha256: e8499097517de2cf85e501bec7451493bda65943a19de4f733e0671a25a498da
cross-model-review: "codex-cli:gpt-6.2-astra"
approved: true
approved-by: "echo (agent self-approval of the independently reviewed related-work amendment on December 1, 2026. The original report retains the prior Tier 1 convergence cap and advisory findings.)"
---

# The constitution check reads a spec whole, or says it did not check

## Problem statement

`POST /spec/conformance-check` judges a spec against the constitution. Two checks downstream rely on it. **B25** is the outbound-message reviewer's rule that holds a request asking the operator to approve a spec or design unless the request carries this check's result. **R32** is the autonomous-run rule that lets a run's spec deliverable count as reviewed once this check has run on it. Two failures surfaced on 2026-11-27 while converging the meeting-transcript spec:

1. **Silent truncation.** `MAX_SPEC_CHARS` is 24,000. A longer spec was cut to its first 24,000 characters with `…[truncated]` and judged as if whole. The 67,000-character spec was flagged, run after run, for problems its unread later sections had already fixed, and the counts swung between runs. One run noticed ("the supplied draft ends mid-sentence"); the report did not.
2. **Degraded read as a pass.** A run whose model call failed returned `degraded: true, degradeReason: 'error'` with an empty findings list. The agent read that as "0 flags" and reported it to the Chief of Staff as a clean result. The fit judgment made it worse: when degraded it returned verdict `fit`.

Both are gates failing silently. Every spec approval rests on this check (B25 holds an approval ask that lacks its result), so a silent pass is the worst failure it can have.

## Proposed design

1. **Whole, always.** The 24,000-character cap and its truncation are removed. The prompt carries the whole spec, every time. There is no judging limit of our own: a spec the model, or its transport, cannot take fails the call, and the report says plainly that the spec was not checked. The real ceilings are the model's context and the 12 MB input ceiling below. Both model calls run on the locked-down reviewer path (`reviewerHardening`, with no tools offered): on Claude the prompt goes over standard input, never as a command-line argument, so the spec is not in the process list, cannot hit the operating system's argument limit (about 1 MB on macOS, 128 KB on Linux), and is not echoed into an error's command line. The pin is the concrete model the tier resolves to, so the judging model does not change. Codex already sends its prompt on standard input (its exec-json path; only its kill-switch path uses an argument). Gemini's shared adapter still passes the prompt as an argument. Gemini is installed and enabled for this agent on the Studio, but it is not on this check's route today (the check runs on Codex, which already uses standard input); if it ever were, an oversized prompt there fails loudly as not checked, never as a cut judgment. Moving that adapter is recorded, not made here. The label is `degradeReason: 'too-long'` when the provider's error says the prompt was too long (including `E2BIG`, the argument-limit error), and `'error'` otherwise. Because a provider's error can embed the whole command line, prompt included, and a spec may itself say "context window", the label is read from the error with the prompt text removed (stderr when the error carries it), so a timeout on such a spec is `error`, not `too-long`. Both labels mean not checked; the label only words the reason. There is no pre-call size check to tune or defend; the cap never was injection hardening, since the fence and the SECURITY framing do that whatever the size. On main, 393 of 1,862 specs were over 24,000 characters (24% of the last month's new ones). They were judged on part of their text, and are now judged whole. Host memory stays bounded by the input ceiling that already exists: an inline spec rides the server's general JSON parser (12 MB for an authenticated caller, `FULL_BODY_LIMIT_BYTES`), and a `specPath` file over that same ceiling is refused with 413 and `checked: false` before it is read, never read in part.
2. **Not checked is never zero.** Every degraded report carries a plain `notCheckedReason`, plus `charsTotal` and `charsJudged`. `charsJudged` counts the characters sent, whole, to a call that completed, so it is 0 for every degraded outcome. It records what was sent, not a claim about what a connection did with it. The plain reasons say only what is known: that no judgment completed and why, never how much the model read. `judgeFit` returns the new verdict `not-checked` (never `fit`) when degraded; it still never blocks.
2a. **The two calls share the route's time.** The review and the fit judgment run one after the other inside the route's 180-second request budget, whose clock starts when the route handler starts (after body parsing, so reading the file and loading the registry count; the middleware's own clock started slightly earlier, which the 10-second margin covers). The review keeps its 150-second timeout, capped by what is left of the budget when it starts; the fit call gets only what is left, less a 10-second reply margin, and is not started (not checked, "no time was left") when under 20 seconds remain. The fit call is made even after a too-long review: its prompt carries the spec with one standard, not all of them, so it can fit where the review did not. So a slow whole-spec review ends as a stated not-checked fit, never as a 408 that hides both results.
3. **Every caller says so.**
   - The route adds top-level `checked` (false when degraded) and `notChecked` (the reason).
   - The route records R32 ceremony evidence only for a run that checked the spec.
   - The ledger record keeps `degradeReason`, on local and peer records.
   - The B25 rendering shows a degraded record as `notChecked: true`, with its reason and `atRiskCount: "unknown"`. The B25 rule now also fires when a message reports a clean or numbered result from a record marked not checked, and still passes an honest "the check could not run, because …".
   - `instar spec conformance` prints "NOT CHECKED: <reason>" and exits 2. It waits 200 seconds (above the route's budget, where it used to give up at 60 and blame the server); a client timeout, a 408 or a 413 is also NOT CHECKED with exit 2. A fit judgment that did not run prints "NOT CHECKED (fit)" and exits 2: the route's `checked` is about the review only, and `fitChecked` reports the fit.
   - The route answers a `specPath` file over the input ceiling with 413, `checked: false` and a plain `notChecked`.
   - The awareness note agents read before an approval ask says a `checked: false` (or `fitChecked: false`) reply is not checked even with a 200 status, and asks for every standard the newest run found at risk. Awareness entries are rebuilt on every update, so existing agents receive it with no migration.
   - The spec-converge skill gains one marked block, `INSTAR:CONFORMANCE_NOT_CHECKED`, which a `PostUpdateMigrator` step inserts into installed canonical, Claude and Codex copies (the same delivery rules as the experience-review lens: once, before the lessons-aware anchor, never over a customized, learned or linked copy). It says a degraded report is `unavailable: <notChecked>`, never `ran (0 flags)`; that a fit judgment with `fitChecked: false` counts the same; that a spec too long for the model is shortened and checked again whole, and that checks of separate parts never stand for the spec; that the request waits at least 200 seconds and a reply that times out, comes back empty or is not JSON counts as `unavailable`; and that a result handed to an approver reports every run of the exact text, one completed run being a sample, so a second is usually worth it (the agent's judgment). The bundled skill's example curl moves from `-m 90` to `-m 200`; installed copies keep their example (the migration inserts only the marked block), and the block's own "at least 200 seconds" governs.
   - The ledger tallies every run of the current text (`runsOfThisText`: total, not checked, how many runs found each count, and up to 24 distinct standards any run flagged, with `standardsOmitted` a lower bound on flags past the list, so an incomplete list is always said, never cut silently). The tally is shown whenever it says more than the record's own `atRisk` (more runs, more machines, more standards, or omitted ones). This is the approval summary B25 checks against: a histogram of counts plus the flagged standards. Which run flagged which standard is in each run's own response, which the agent reports; the ledger does not keep per-run lists.
     - Only tallies written by this whole-text reviewer count. A record from the old reviewer (no tally; it may have judged a cut spec) never seeds one.
     - A record with no tally is from the old reviewer, which cut long specs. It is rendered `legacy: true`, the merged view counts such runs in `legacyRuns` (and names a newer one in `newerLegacyRunAt`), and B25 holds a clean or numbered result that rests only on a legacy record. They are never evidence, and never fabricated into a tally.
     - The records section has a total budget of 24,000 characters per review (its worst case, about 6 Kchars a line, would otherwise be about 160 Kchars across 25 lines, on almost every outbound message); whole lines past it are counted in the existing "not shown" note, never cut mid-line. Typical lines are well under 1 Kchar, so the budget rarely binds.
     - A record keeps the tallies of its last three earlier texts (`earlierTexts`), so a revert to an earlier text resumes that text's tally, and a flip between versions stays visible as context. Runs of other texts are counted in `priorVersionRuns`. The rendering says once, in its header, that these are context and not evidence about the text asked about.
     - Across machines, the merged view shows the newest record's text and adds up every machine's whole-text tally of that text, whether it is that machine's current text or one it keeps in `earlierTexts`, and names the machines (`runsCombinedFrom`). A spread split across machines is one spread. A record without a tally (the old reviewer) is never turned into one.
     - Each rendered record carries `text`, the first 8 characters of the checked text's hash, so records of the same text are recognisable.
     - The rendering is never cut: every field is bounded where it is recorded (the arithmetic is beside the code, at most about 6 KB a line), so the old 2,600-character slice, which could cut the tally off, is removed. The tally comes before the standard names, and the tally's standards are left out when they equal `atRisk`.
     - A peer's degrade reason is a closed code; its prose is rebuilt locally, so no peer-written text reaches the reviewer's prompt.
     - The record keeps the fit judgment's outcome (`fitVerdict`, `not-checked` when it was asked for and did not run), and B25 also holds a request that says the design fits its parent principle while that record's fit was not checked. A peer's fit value is accepted only from the closed set.
     - B25 sees the tally. The newest run counts: a request is held when it leaves out a standard that run found at risk, or names a smaller number, so an earlier, cleaner run cannot be picked from a spread. Naming what the newest run found is enough, also when other runs differ (until December 2026 every run had to be reported). An honest "the check could not run" passes only if it also reports what completed runs of the same text flagged.
   - Two checks finishing together do not lose a run: the record step is synchronous (read, write, rename) inside the one server process that owns the ledger.
   - Known limit, stated: a new text starts a new tally, so an edit followed by one clean run shows a one-run tally. The earlier text's tally stays visible beside it. Binding approvals to the exact text is CMT-060.

The wording differs from the one first asked for ("too long to judge: N of M characters read"): the reason gives the spec's length but not N, because no judgment completed and the design makes no claim about how much a model read; N would always be 0.

Judging in overlapping parts was considered and not chosen: a part cannot see the section that resolves its concern. That is exactly how the 67,000-character spec drew findings its later text had already fixed. Refusal keeps one rule (a spec is judged whole) and pushes specs toward the size a reviewer can hold.

## Decision points touched

| Decision point | Classification | Floor / justification |
|---|---|---|
| Judge the whole spec, with no cap | invariant; basis: irreversible-consequence; evidence: a partial read produced confident findings and a clean-looking report on unread text, which an approval then rests on | A spec the model cannot take is `too-long` or `error`: not checked, says so, never blocks. |
| Runs tallied per text version | invariant; basis: enumerable-domain; evidence: a run's outcome is a count or not-checked, so a tally holds every run of a text in constant size | Earlier versions counted and labelled, never shown as evidence. |
| A degraded report is reported as not checked | invariant; basis: enumerable-domain; evidence: degraded is a boolean the reviewer sets, so "not checked" is an exact mapping | `checked: false` and `notChecked`. |
| Fit verdict when degraded | invariant; basis: enumerable-domain; evidence: the degraded state is known exactly | `not-checked`, neither a pass nor a block. |
| R32 evidence only from a real check | invariant; basis: enumerable-domain; evidence: `report.degraded` decides it exactly | A degraded run is not recorded. |
| B25 on a clean claim from a not-checked record | judgment-candidate | Floor: the record is shown as notChecked with its reason. Arbiter: the outbound reviewer, judging by meaning as B25 already does. |
| B25 on an earlier, cleaner run reported | judgment-candidate | Floor: the combined tally of the same text is rendered. Arbiter: the outbound reviewer, judging by meaning; when unsure it does not fire (B25's under-fire bias). |
| Provider error labelled too-long or error | invariant; basis: enumerable-domain; evidence: both labels mean not checked, so the label only words the reason and decides nothing | Read with the prompt removed; unknown text is `error`. |
| specPath file over 12 MB refused (413) | invariant; basis: external-constraint; evidence: the same ceiling as an inline spec (`FULL_BODY_LIMIT_BYTES`), so both inputs have one limit; and 12 MB is about 3 million tokens, past every model's context, so no spec the model could judge is refused | Refused whole with `checked: false`, never read in part. |
| 150-second review timeout, fit call on the remainder of the 180-second budget | invariant; basis: external-constraint; evidence: the route's 180-second request budget (`SPEC_REVIEW_TIMEOUT_MS`, pinned equal by a test); 150 is the existing value, unchanged here; the 10-second reply margin covers the ledger write and reply; the 20-second start floor is a judgment (fit calls in this session's runs were not timed separately), and starting below it is reported as not checked rather than tried | A call out of time is not checked and says so. The exact split is cheap to change after (a constant, no state), and a size-aware timeout is CMT-061. |
| CLI waits 200 seconds | invariant; basis: external-constraint; evidence: it must outlast the route's 180-second budget so the server's stated answer arrives | A client timeout is NOT CHECKED, exit 2. |
| Tally lists up to 24 standards, keeps 3 earlier texts | invariant; basis: external-constraint; evidence: the records ride every outbound review, so each line's size is paid on every message; the most distinct standards one run flagged in this session's 15 whole-text runs was 18; the union across runs was not measured | `standardsOmitted` counts the rest, and each run's full list is in that run's own response; earlier texts beyond three (a long A, B, C, D, A flip) add to `priorVersionRuns` as context. Neither is a silent cut. |
| Records section budget of 24,000 characters per review | invariant; basis: external-constraint; evidence: the section rides almost every outbound review, so its size is paid on every message, and the Linux single-argument limit is 128 KB | Whole lines past it are counted in the "not shown" note, never cut mid-line; the value is a constant, cheap to change after. |
| Second run before an approval | judgment-candidate | Floor: every run is recorded and B25 checks the report against the newest one. Arbiter: the agent decides whether to run again (not when the first was a refusal that would repeat). |

## Frontloaded Decisions

- Refusal rather than chunked judging, for the reason above.
- The 24,000 cap is removed with no replacement judging limit; the model's context decides. The only size bound is the existing 12 MB input ceiling, which protects host memory, and a file over it is refused whole, never cut.
- The 150-second review timeout is unchanged, and the fit call gets what is left of the route's 180-second budget (2a). A very large spec that runs past it now degrades loudly as `error`, where before it was judged on its first part. A size-aware timeout is a separate change, registered as tracked commitment CMT-061 (see Side effects).
- `charsJudged` and `charsTotal` are optional on the type, because existing callers construct reports; the reviewer always sets them.
- The CLI's exit code 2 is used for "not checked" (review or fit), distinct from a failed request, which exits 1.
- A fit judgment that did not run counts as not checked for the CLI and the skill; the route keeps `checked` about the review and reports `fitChecked` separately.
- How many runs: the agent's judgment, recorded as a decision row. The enforced part is structural: every run is recorded, and B25 holds a report that leaves out what the newest run of the same text found.
- The conformance calls move to the hardened standard-input path in this change (the Chief of Staff's reviewer, 2026-11-27), with the pin set to the model the tier already resolved to. The "too long" label stays a reading of the provider's own refusal, not a measured size: there is no per-model context table to measure against, and both labels mean not checked. With the prompt on standard input the refusal no longer carries the spec. Gemini's adapter transport is a separate change (recorded in Side effects).

## Multi-machine posture

The new ledger state (`degradeReason`, `runsOfThisText`, `earlierTexts`, `priorVersionRuns`) is **proxied-on-read**: each machine records its own runs, and the existing peer read (`SpecCheckPeerCache`, `mergeSpecCheckRecords`) merges them, adding same-text tallies across machines. A peer that does not answer is left out, as the rendering already says ("the peers that answered"). Behaviour is identical on every machine.

## Maturation plan

- **test-agent-live:** run the route on a throwaway agent with a 200,000-character spec, a provider forced to the too-long error, a `specPath` file over 12 MB (413), and the 67,000-character transcript spec (measuring whether it finishes inside the budget); confirm `checked`, `notChecked`, `fitChecked`, the ledger record and the CLI exit code.
- **dev-agent-live:** ships live, because it corrects a gate that reported wrong results; the next spec-converge rounds on development agents exercise it.
- **graduation criterion:** over the next two weeks of spec approvals, none presents a not-checked record as a completed check. Approvals that honestly say the check could not run are counted separately and are not failures. Evidence, two independent sources: (1) B25 outbound-review decisions joined to ledger records marked not checked; (2) a read of every approval ask sent in the window against the ledger on every machine, by the Chief of Staff's reviewer, which also catches a false clean claim B25 missed. If no not-checked record occurred in the window, the criterion is recorded as not exercised, not as met. Limit, stated: later runs update the ledger, so the read compares each ask with the B25 decision recorded when it was sent; where that record does not carry the evidence shown, the read says so rather than judging from the later ledger. Echo on the M5 Pro gathers both on 2026-12-12 and reports to the Chief of Staff.
- **fleet:** ships to the fleet with the release; there is no flag.
- **dark-window:** none; this is a correction to a shipped gate (User-Facing Fixes Ship Live). The B25 additions (a fit claim from an unrun fit, an earlier and cleaner run) are not a new gate: they narrow what counts as "reporting the result" under the existing B25 hold, which already requires the result to be reported.
- **ladder:** not applicable: a bug fix to an existing route with no new feature flag.

## Side effects and rollback

- Specs that used to be judged on their first 24,000 characters are now judged whole, about a quarter of new specs, so their findings may change. Larger prompts cost more: a 67,000-character spec is about 17,000 input tokens per call, about 34,000 per run (review and fit), about 100,000 for three runs, against a ceiling of about 12,000 per call before. On the command-line connections the whole spec is visible in the process list, as part of it was before; spec text is repository content.
- The B25 records grow by the tally and earlier texts on each outbound review; the shared note is said once in the header, and tallies are shown only when there is more than one run or more than one machine.
- The ledger still keeps its 500 most recent slugs (`MAX_RECORDS`), unchanged.
- Gemini's one-shot adapter (`buildGeminiOneShotArgv`) still passes the prompt as `-p <prompt>`. Gemini is installed and enabled on the Studio but is not on this check's route today; an oversized prompt there would fail loudly as not checked. Moving it to standard input changes the shared adapter every Gemini caller uses, so it is recorded for that adapter's owner rather than made in this fix.
- An autonomous run's spec deliverable now clears its ceremony arm only through a real check (R32) or a merged PR. A degraded run no longer counts.
- The route also reports `fitChecked`, because the fit judgment is a second model call that can fail on its own.
- Left out, and recorded: R32 and the B25 records identify a spec by slug, and a record keeps the checked text's hash (`contentSha`). Binding an approval ask to the exact text that was checked, so that an earlier check of draft A cannot stand for draft B, is a separate change to B25. It is registered as tracked commitment CMT-060 (on the M5 Pro), and the size-aware timeout as CMT-061, both targeted for 2026-12-05 and reported to the Chief of Staff.
- Rollback: revert the release. Installed skill copies keep the guidance block; that is harmless, because the block keys on `report.degraded`, which the older server also sends.

## Tests

- **Unit, reviewer:** a 200,000-character spec reaching the model whole, a provider too-long error reported as `too-long`, `E2BIG` as `too-long`, a timeout whose message embeds a spec that says "context window" reported as `error`, the prompt builders carrying the whole spec, a reason and 0 judged characters on every degraded review, `not-checked` fit verdicts, and the fit call not started when no time is left. These see the prompt at `evaluate`. **Unit, payload:** through the real Claude provider against a stand-in `claude` that records its arguments and standard input, a 200,000-character spec arrives whole on standard input, none of it in the arguments, with no tools offered and the pin equal to the tier's model, for both the review and the fit call.
- **Unit, migration:** the block inserted once into every installed copy before the anchor, idempotent, a copy with no anchor left alone and reported, and other skills untouched.
- **Unit, CLI:** NOT CHECKED with its reason, and exit 2 in both formatted and `--json` modes; NOT CHECKED (fit) with exit 2; a client timeout and a 408 as NOT CHECKED with exit 2, never "is the server running".
- **Unit, ledger:** notChecked rendering, the B25 rule text, the reason kept on local and peer records (a peer's prose replaced by the local text for its code), the per-text tally, a revert resuming its text's tally, a legacy record not seeding one (on record and in the merge, both orders), same-text runs on two machines combined including a machine's earlier text, the fit outcome recorded and shown, and a maximum-size record rendered whole as valid JSON with `standardsOmitted`.
- **Integration, route:** `checked`/`notChecked` when there is no provider, a too-long failure recorded but not counted as R32 evidence, a real check counted, the fit call given at most the time left (including time spent before the review) and still made after a too-long review, the route budget pinned equal to the middleware's, and a `specPath` file over 12 MB refused with 413 without a model call.

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-01T18:56:59Z",
  "paths": [
    "src/core/reviewers/standards-conformance.ts",
    "src/server/specReviewRoutes.ts",
    "src/core/PostUpdateMigrator.ts"
  ],
  "keywords": [
    "spec",
    "constitution",
    "conformance",
    "related work"
  ],
  "semanticScope": "Existing spec conformance reviewer, related-work review gates and installed migration paths.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "Queried native projects endpoint, which returned 28 records, and checked the active Constitutional Alignment project charter.",
      "locator": "evidence:pr4030-native-project-survey",
      "matchCount": 2,
      "matches": [
        {
          "ref": "Design Standards",
          "decision": "reuse",
          "reason": "Use the existing spec review process and lessons-aware lens."
        },
        {
          "ref": "Constitutional Alignment",
          "decision": "extend",
          "reason": "The decision-document milestone can consume the existing conformance check with its explicit not-checked state."
        }
      ],
      "limit": "Title screening on the native list and the current project charter; it cannot prove that every project handoff was indexed."
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "Searched tracked spec filenames and inspected the five matching designs, including shipped predecessors already on main.",
      "locator": "repo:docs/specs/conformance-gate-timeout.md",
      "matchCount": 5,
      "matches": [
        {
          "ref": "docs/specs/conformance-gate-timeout.md",
          "decision": "extend",
          "reason": "Keep its route budget and report a check that did not complete."
        },
        {
          "ref": "docs/specs/spec-related-work-preflight.md",
          "decision": "reuse",
          "reason": "Keep its independent related-work preflight and installed migration."
        },
        {
          "ref": "docs/specs/spec-approval-constitution-check.md (#3194)",
          "decision": "extend",
          "reason": "Keep the existing approval ledger and delivery gate. Extend its records with an explicit not-checked outcome."
        },
        {
          "ref": "docs/specs/standards-conformance-gate.md (#373)",
          "decision": "reuse",
          "reason": "Keep the existing advisory reviewer and its rule registry. Change how much input reaches it and how incomplete judgment is reported."
        },
        {
          "ref": "docs/specs/spec-fixed-limit-review.eli16.md (#2892)",
          "decision": "reuse",
          "reason": "Keep its Judgment Within Floors instruction and reviewer lenses. A request that cannot fit the existing transport or model context reports that it could not be checked."
        }
      ],
      "limit": "Tracked and open spec title screening for conformance, related work and constitutional reviews. Full text across unrelated specs was not searched."
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "GitHub open pull request title searches for constitution and conformance found #4030, #4148 and #3362.",
      "locator": "https://github.com/JKHeadley/instar/pull/4030",
      "matchCount": 2,
      "matches": [
        {
          "ref": "JKHeadley/instar#4148",
          "decision": "reuse",
          "reason": "Its design-composition practice governs the related-work section; it does not change reviewed spec transport."
        },
        {
          "ref": "JKHeadley/instar#3362",
          "decision": "set-aside",
          "reason": "Its model selection design does not replace the conformance route or its result contract."
        }
      ],
      "limit": "Title search only. #4030 is this change and is excluded from the related match count."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "GitHub merged pull request title search for spec over the last seven days surfaced #3787 and the meeting-transcript spec among six results.",
      "locator": "https://github.com/JKHeadley/instar/pull/3787",
      "matchCount": 2,
      "matches": [
        {
          "ref": "JKHeadley/instar#3787",
          "decision": "reuse",
          "reason": "Preserve the spec-related-work skill block and its migration alongside this PR’s separate not-checked amendment."
        },
        {
          "ref": "JKHeadley/instar#3347",
          "decision": "set-aside",
          "reason": "Its meeting-transcript design exposed the long-spec failure; it does not implement the shared review fix."
        }
      ],
      "limit": "Title filter for spec; incidental implementation PRs with unrelated titles may be absent."
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "Checked the local project registry and current project charter. The registry held one agent-level echo entry.",
      "locator": "evidence:pr4030-project-registry-and-charter",
      "matchCount": 0,
      "matches": [],
      "limit": "The local project registry inventories agent roots and cannot by itself enumerate all active projects."
    }
  }
}
```
