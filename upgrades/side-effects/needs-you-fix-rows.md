# Side-Effects Review — fix rows in Needs you: could-not-check for unknown links, no failed reviews

**Version / slug:** `needs-you-fix-rows`
**Date:** `2026-11-30`
**Author:** `echo`
**Second-pass reviewer:** `a fresh independent reviewer: CONCERN on tree 9daf6566 (fixed), then CONCUR on tree f866acb1, which includes the screenshots`

## Summary of the change

Tier 1 (declared; a revert fully undoes it). Size: 6 runtime/source files, about 75 changed lines, plus tests and notes. Effort: one design pass, one independent review round (CONCERN, fixed), no spec review rounds, no commit attempts yet.

`FeedbackExecutorService.executionStateFor()` now (a) builds an open fix's PR link from the last availability check's slug, else from the source repository's origin remote (`slugForLinks`, the same remote fallback `disarm` and `runStopPaths` use; one short synchronous `git remote get-url` on the first queue read after a reset, cached, with a non-GitHub or unreadable answer cached for 5 minutes), and (b) returns `reviewFailed` (the verdict recorded for the current head is `fail`). `buildFeedback()` also stops counting failed-review fixes as waiting in the calm line and the "Being fixed" tile reason. `FeedbackTriageService.queue()` passes `reviewFailed` onto each queue item. In the console, `development-model.js` adds `fixesWithoutLink()` and makes `fixesAwaitingReview()` skip review-failed items; `buildFeedback()` turns an open fix with no link into a "can't tell" state for the Development To do list; `queueRow()` says "did not pass its review". `needs-model.js` gives the feedback Needs-you source an `incomplete(results)` hook, and `surfacedNeeds()` keeps a source's rows but lists it in `failed` when that hook says part of it could not be checked, which `/needs` already turns into `couldNotCheck` + `complete: false`. `CapabilityIndex.ts` and a new awareness entry describe the new field.

## Decision-point inventory

- `fixesAwaitingReview` (dashboard list rule) — modify — also excludes `reviewFailed: true`. A display rule, not a gate.
- `surfacedNeeds` source-state rule — modify — a source may now be both "rows shown" and "could not check". Display/completeness signal only.
- `executionStateFor` — modify — read-only projection; adds a field and a link fallback. No action is taken on it by the executor.

---

## 1. Over-block

No block/allow surface — over-block not applicable. Closest analogue: a fix whose review failed but which the owner still wants to approve by hand (the executor's own action-list line for a not-yet-close-eligible failure still says "Approve it on GitHub to merge it anyway") is no longer shown on the two console lists. That is the Chief of Staff's decision (requirement 2); the executor's attention/action-list line is unchanged, so the owner still hears about it there. Only the verdict at the current head is used. The attempt's `review-failed:*` reason is deliberately NOT used: a later pass, a reviewer-away retry and a code-owned wait never clear it, and a new head only updates `headSha`, so a re-pushed PR that really waits for the owner would have been hidden (found by the independent review; regression tests cover retry, code-owned and moved heads).

---

## 2. Under-block

No block/allow surface. Remaining gaps: the first queue read after a restart still has no link. The remote read is not background work: the real `githubRemote` port is async only in signature and runs one short synchronous `git remote get-url` on that queue request; its answer is stored in the promise callback, so that same read shows "could not check" instead of nothing, and the next read (the console polls; `/needs` reads the feedback source every 4 ticks) has the link. If the origin remote is not a GitHub URL, the link stays unknown and the lists keep saying "could not check" (the no-slug answer is cached for 5 minutes, then git is read again): honest, not silent.

Disclosures from the independent review:
- (finding 4) Where the executor is disabled or this machine is not its canonical owner, older `pr-open` rows in its store now get a link from the origin remote, so they can appear as waiting for approval where before they showed no link. The store row is still the executor's own record of an open PR; whether that PR is still open on GitHub is not re-read here.
- (finding 7) The legacy pages `dashboard/feedback-drain-headline.js` and `dashboard/feedback-triage.js` keep the old rule (they ignore `reviewFailed` and an unknown link). They are outside the two views this change covers.
- `exec.openPrs` is a store count with no per-item review data. The calm line and the "Being fixed" tile subtract the queue's own `reviewFailed` open items; a failed-review PR whose item is no longer triaged to `work` is not in the queue and is still counted.

---

## 3. Level-of-abstraction fit

Right layer. The link is a projection the executor owns, so the root fix is in `executionStateFor`, reusing the existing remote fallback rather than a new source of truth. "Review failed" is decided where the verdict lives (the executor) and only carried as a boolean to the queue; the console does not re-derive it. Could-not-check reuses the existing Needs-you completeness path (`surfacedNeeds().failed` → `/needs` `sources[].state: failed` → `couldNotCheck`) rather than a new row type or a second inbox.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [ ] No — this change produces a signal consumed by an existing smart gate.
- [x] No — this change has no block/allow surface.

It changes what two read-only lists say. Nothing approves, merges, closes or blocks on these values; the executor's merge path reads its own store, not the queue projection.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. "Review failed at the current head" is an enumerable invariant over the executor's own record (verdict + reviewed sha == head sha), the same condition the executor's action list already uses.

---

## 5. Interactions

- **Shadowing:** `fixesAwaitingReview` is the only producer of the GitHub to-do; its other caller is nothing else in the console. The legacy page keeps its own copy (unchanged).
- **Double-fire:** none; the remote read is guarded by `linkSlugReading`, and its answer (a GitHub slug, or no slug for 5 minutes) is cached, so queue reads do not re-run git each time. The read itself is a short synchronous `git remote get-url` on the queue request path (the port is async only in signature).
- **Races:** `linkSlug` is keyed by the configured `sourceRepoPath`; a config change to another path reads afresh. Availability's slug, when present, always wins, so a finished run's answer replaces the fallback.
- **Feedback loops:** none. `rankedWork` reads `queue()` for ids only; the new field is ignored there.
- **Readers of the changed values preserved:** `executionState` values are unchanged (a review-failed fix is still `pr-open`, which `queueRow`, the legacy pages and agents read); `prLink` keeps its exact format; `reviewFailed` is additive. The Needs-you source `failed` list already allowed a source with rows during its grace period, so `combineNeeds` and `/needs` handle "rows + failed" as they do today. The subscription-limit/readiness row in `operatorTodos` (being changed by PR #3902) is not touched; edits sit before `fixesAwaitingReview`'s doc comment, on its return line, in `queueRow` and in `buildFeedback`, away from #3902's hunks.

---

## 6. External surfaces

- `GET /feedback-factory/triage/queue` items gain `reviewFailed` (additive). Documented in `CapabilityIndex.ts` and the new awareness entry.
- `GET /needs` may now report `complete: false` with "the feedback queue" in `couldNotCheck` while an open fix's link is unknown (only on maintainer agents, where the feedback source is read at all).
- One extra `git remote get-url origin` read per process (or per source-path change), and at most once every 5 minutes while the remote has no GitHub slug while availability is unknown. No GitHub calls added.
- **Operator surface (Mobile-Complete):** no new operator actions; the existing "Open the fix" link is unchanged.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes: a real waiting fix is still the first to-do with its "Open the fix" button; the can't-tell state uses the page's existing headline slot and opens the Feedback fold on arrival.
2. **Zero raw internals?** Yes: plain words only ("the GitHub link of an open fix is not known yet", "did not pass its review"); no ids.
3. **Destructive actions de-emphasized?** No destructive action added.
4. **Plain language + phone width?** Plain sentences in the existing headline and row slots; no new layout.

---

## 6c. Delight the user (Delight the User standard)

The change alters words in existing slots, not layout: the Development page's feedback headline and "Needs you" tile for an open fix with an unknown link (was "Nothing needs you." with no row; now the existing can't-tell state with a precise reason), and a queue row's state words for a failed review. Hierarchy, spacing and actions are the existing page's. Only the console (dashboard) is touched; the phone and Mac apps draw `/needs`, which carries the same `couldNotCheck` they already render. All four pictures are 390x844 at 2x, one open fix with no GitHub link and everything else calm, taken in the real console against a mock server (the Needs-you list computed by the real `needs-model.js` of each tree).

Screen 1, Development page (feedback section):

- Before: docs/specs/images/needs-you-fix-rows-development-before.png
- After: docs/specs/images/needs-you-fix-rows-development-after.png

Answer: Before, the page opened with "Nothing needs you." and a "0 Needs you" tile while a fix was in fact waiting, which is a wrong calm. Now the headline sits in the page's existing dashed "can't tell" box ("I can't tell whether feedback needs you: the GitHub link of an open fix is not known yet (it appears once the fix worker reads its repository again)."), the section line reads "Feedback: can't tell", and the first tile reads "Can't tell" in the same dashed unknown style. At phone width the sentence wraps over four short lines with nothing clipped, the one thing that matters is first, and there is no action to find because there is none to take yet. One rough edge remains and is disclosed: the Work queue row below still says "fix waiting for your approval" for the same fix.

Screen 2, Work door (the Needs-you strip the Home pages carry):

- Before: docs/specs/images/needs-you-fix-rows-home-before.png
- After: docs/specs/images/needs-you-fix-rows-home-after.png

Answer: Before, the strip was absent, so the page said nothing at all about the waiting fix. Now the existing one-line strip appears at the top: "Needs you · ?" with "Nothing found so far" and a chevron to open it, in the same quiet unknown style the strip already uses when a read is incomplete. It fits on one line at phone width with nothing clipped and reads as "not sure yet", not as an alarm. The "?" next to "Nothing found so far" is slightly terse, but it is the strip's existing wording for a list that could not be fully checked, not new text from this change.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**Machine-local by design**, unchanged from today: the feedback executor and its store run on the machine that owns the feedback factory, and the Needs-you feedback source is declared `machine-local` in `NEED_SOURCE_POSTURE` (read only where the merge watcher answers). The new link fallback reads that machine's own source checkout, the same one the executor works in. No user-facing notices are emitted (no one-voice gating needed). No durable state is added (`linkSlug` is in memory and recomputed after a restart). The generated URL is a public `https://github.com/<owner>/<repo>/pull/<n>` link, valid from any machine. Status surfaces: `/needs` `couldNotCheck` is already per answering machine for this source; no `/status`, `/health`, `/capabilities` or `/channels` verdict changes.

---

## 8. Rollback cost

Pure code change: revert and ship a patch. No persistent state, no migration, no agent repair. During the rollback window the lists return to today's behaviour (a fix can drop off after a restart; a failed review is shown as waiting).

---

## Conclusion

The review kept the design small: no new row type, no new store, no change to `executionState` values, and the Chief of Staff's two rules are applied in the existing list rule and completeness path. The independent review's CONCERN was addressed in this tree (see Second-pass review). Open items for the committer: (done) the Before/After screenshots are captured and named in §6c, (done) the reviewer's CONCUR is recorded above, and run the tests listed under Evidence.

---

## Second-pass review

**Reviewer:** fresh independent reviewer subagent. First pass on staged tree 9daf6566: CONCERN. After the fixes below, second pass on staged tree f866acb1493a9da09491f8b28bd03bb40da3b588: CONCUR. It read the diff and the tests, ran none, and looked at all four pictures: needs-you-fix-rows-development-before.png, needs-you-fix-rows-development-after.png, needs-you-fix-rows-home-before.png and needs-you-fix-rows-home-after.png (docs/specs/images/). Findings and fixes:

- Blocking: `reviewFailed` also read the attempt reason `review-failed:*`, which a later pass, reviewer-away retry or code-owned wait never clears, so a re-pushed PR waiting for the owner would vanish from both lists. Fixed: verdict at the current head only; regression tests for a retry head, a code-owned head and a moved head.
- Blocking: this artifact said no second pass was needed. Fixed: header and this section.
- The remote read was described as background work; the real port runs a synchronous git read on the queue request, and a non-GitHub remote re-ran git on every read. Fixed: docstring and §2/§5 corrected; the no-slug answer is cached for 5 minutes.
- The calm line and the "Being fixed" tile still counted failed-review fixes as waiting. Fixed: they subtract the queue's failed-review open items (count limits disclosed in §2).
- Overstated text ("approval would not merge it"; "closes and reworks it"). Fixed: reworded in the code comment, awareness entry and ELI16.
- Singular headline said "(they appear…)" for one fix. Fixed to "(it appears…)", test updated.
- Disclosures added for the disabled/non-owner executor rows (finding 4) and the legacy pages (finding 7). A test now proves an unlinked failed-review fix is not "could not check".

Final confirmation and screenshot names: recorded in the Reviewer line above (CONCUR on tree f866acb1).

---

## Evidence pointers

- `tests/unit/console-development.test.ts`, `tests/unit/needs-read.test.ts`, `tests/unit/feedback-factory/execute-service.test.ts`, `tests/unit/feedback-factory/execute-review-failed-recovery.test.ts`.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. No self-triggered controller added (the remote read runs only inside a queue read that needs it, at most once per 5 minutes when it finds no GitHub slug, never on its own).
