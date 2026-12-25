# Side-Effects Review — Group: two pages say what really happened

**Version / slug:** `group-two-pages-say-what-happened`

**Change class:** correction — corrects: observed: on 25 December 2026, in a preview of the shipped page with a refused or missing clipboard, Copy on an unconfirmed message changed nothing on the page, so a later paste could insert older, unrelated text; on 25 December 2026 the Repositories page said "Copied to" for 19 repositories that held commits which had never been pushed — surface: the Copy button of a draft on the Sessions page and the line of each repository and the headline of the Repositories page

1. **Harm, one per member:** (1) On the Sessions page, Copy on a message that could not be confirmed said nothing when the browser refused the clipboard or had none. The person could then paste older, unrelated text. It was reproduced in a preview; no person has reported it. (2) The Repositories page said "Copied to" as soon as a remote was set up, even when commits existed only on that machine. On 25 December 2026 this stood on 19 repositories with unpushed commits. A person could believe that work was safe when it was not.
2. **Smallest change:** (1) The page says "Copied." only after the browser has taken the text. Otherwise it selects the text and says that it must be copied by hand. (2) The line names the remote and says what was seen as not pushed. The headline without open points no longer promises a copy of everything.
3. **Left out:** (1) Send again, Discard, the rules for when a draft is kept, its fixed sentences, and the other Copy buttons of the dashboard. (2) what is read, which repositories count as a problem, the cards that lead the page, the order of the list, and the introduction of the page.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Send again, Discard and the draft itself stay as they are | group-two-pages-say-what-happened.md | upgrades/side-effects/two-pages-say-what-happened.eli16.md |
| Only the words change, not what is checked | group-two-pages-say-what-happened.md | upgrades/side-effects/two-pages-say-what-happened.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** The other Copy buttons of the dashboard are not changed. Unpushed work is read from what git last fetched or pushed, so the page says "nothing unpushed seen" and never "safe".
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. 
6. **External surfaces:** one line in a draft on the Sessions page; the words of the Repositories page.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

Both changes are words on dashboard pages and do not depend on the program that runs in a session: claude-code, codex-cli and gemini-cli are treated alike.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The Copy button: without the repair 35 of 38 cases of the test file pass and exactly the three planned ones fail; with it all 346 cases of the 10 named files pass (329 unit, 13 integration, 4 end to end), none skipped.
- The Repositories page: without the repair 1 of 6 cases of the test file passes and exactly the five planned ones fail; with it all 191 cases of the 6 named files pass (181 unit, 10 integration), none skipped.

## 6b. Operator-surface quality

One new line in a draft, and other words on the Repositories page. No new button.

## 6c. Delight the user

Copy on an unsent message says whether it worked, and the Repositories page names a remote and what was not pushed. The pictures show both pages with made-up entries at 390 by 844 pixels.

Before: upgrades/side-effects/shots/session-draft-copy/before-390.png
After: upgrades/side-effects/shots/session-draft-copy/after-390.png

Before: upgrades/side-effects/shots/repository-remote-line/before-390.png
After: upgrades/side-effects/shots/repository-remote-line/after-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Two pages use other words.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: two for the Copy button, one for the Repositories page.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who built neither change):** upgrades/side-effects/shots/session-draft-copy/before-390.png shows no answer after Copy, upgrades/side-effects/shots/session-draft-copy/after-390.png shows the selected text and the line that it was not copied; upgrades/side-effects/shots/repository-remote-line/before-390.png says "Copied to", upgrades/side-effects/shots/repository-remote-line/after-390.png names the remote and the branch that was not pushed.

## Member: Copy on an unsent message says whether it worked

- **Harm:** on the Sessions page, Copy on a message that could not be confirmed says nothing when the browser refuses the clipboard or has none. The person may then paste older, unrelated text. Reproduced on 25 December 2026 in a preview of the shipped page; no person has reported it.
- **Smallest change:** the page says "Copied." only after the browser has taken the text. Otherwise it selects the text and says that it must be copied by hand.
- **Left out on purpose:** Send again, Discard, the rules for when a draft is kept, its fixed sentences, and the other Copy buttons of the dashboard.

### Summary of the change

copyDraft in dashboard/console/sessions.js awaits navigator.clipboard.writeText and writes the result into one status line per draft. The line is kept across repaints of the drafts. On a refusal or a missing clipboard it selects the text of the draft. Tier 1.

### Decision-point inventory

None. When a draft is kept or cleared is decided as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A repaint of the drafts can remove the selection. The sentence stays and says what to do.

### 3. Level-of-abstraction fit

Simplest sound route: the button itself, because only the page knows what the browser answered.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page shows sessions of every framework in the same way.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The draft model is not touched. A repaint puts the same status line back. If the draft was discarded meanwhile, nothing is selected.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. The draft keeps its buttons in the same order.
2. **Zero raw internals as primary content?** Yes. One plain sentence; no error text of the browser is shown.
3. **Destructive actions de-emphasized?** Unchanged. Discard stays the quiet second button.
4. **Plain language and phone width?** Yes. At 390 pixels the sentence wraps inside the draft and both buttons stay in reach.

### 6c. Delight the user (Delight the User standard)

The person learns at once whether the text was copied. If it was not, the text is already selected. The pictures show the shipped page code with a made-up session at 390 by 844 in Chrome on 25 December 2026, just after Copy was pressed while the browser refuses the clipboard. They do not show a live dashboard or a physical phone.

Before: upgrades/side-effects/shots/session-draft-copy/before-390.png

![Before](shots/session-draft-copy/before-390.png)

After: upgrades/side-effects/shots/session-draft-copy/after-390.png

![After](shots/session-draft-copy/after-390.png)

### 6. External surfaces

One new sentence in a draft on the Sessions page. No request, route or stored data.

### 7. Multi-machine posture

No state. The sentence lives in the open page only.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Copy says what happened, and the text is never lost. In a preview of the shipped page on 25 December 2026, a refused and a missing clipboard both left the page unchanged after Copy; with the change both show the sentence and select the text.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One press gives one attempt. Nothing repeats by itself.

### Evidence pointers

tests/unit/console-sessions.test.ts. In a preview of the shipped page on 25 December 2026, a refused and a missing clipboard both left the page unchanged after Copy; with the change both show the sentence and select the text.

### Seen before

- **Searched:** every use of the clipboard in the dashboard, open changes and changes not yet landed in the same file.
- **Found:** the file page, the invitation text and the link of a work card already say when copying is blocked.
- **Differs:** the draft on the Sessions page did not wait for the browser and swallowed the refusal. It now follows the same pattern as the work card.

### Constitution check

The check ran once on this text on 25 December 2026 (112 standards) and named two points.

- **No Manual Work.** Copying by hand remains only where the browser forbids the page to copy; a page cannot go around that. Before the change the person had to do the same without being told. The page now does what it can: it selects the text.
- **Rule 3, the body and the mind.** Right that no live use has been observed yet. This record says so: the pictures come from a preview of the shipped page code, and the proof of the behaviour are the test runs named here. The PASS above is a reading of the code and claims nothing more.

### Second-pass review

**Reviewer:** Increasing Throughput. It wrote neither the order nor the code; Claude Builder Two wrote the change on the order of Project Momentum.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. "Copied." comes only after the browser took the text.
2. A refused and a missing clipboard land at the same place.
3. The kept element survives the repaint of the drafts.

**Second reader:** Ladder Operations, which did not write the change. CODE PASS on 25 December 2026, by reading. It opened both pictures, upgrades/side-effects/shots/session-draft-copy/before-390.png and upgrades/side-effects/shots/session-draft-copy/after-390.png: the text is marked, the sentence stands under it, both buttons stay reachable. A repaint can remove the selection; the sentence still says what to do.

**After the first runs:** the helper of the new test was repaired; the page code stayed the same. Ladder Operations read that difference too, and its CODE PASS stands for the final head 1e8a7eb7578dbde9e0bb719c0057d913f6d7caaf.

Tier 1. Runtime file: dashboard/console/sessions.js. Test file: tests/unit/console-sessions.test.ts.

- **Harm removed.** On the Sessions page, Copy on a message that could not be confirmed says nothing when the browser refuses the clipboard or has none. The person may then paste older, unrelated text. Reproduced on 25 December 2026 in a preview of the shipped page; no person has reported it.
- **Smallest change.** The page says "Copied." only after the browser has taken the text. Otherwise it selects the text and says that it must be copied by hand.
- **Left out on purpose.** Send again, Discard, the rules for when a draft is kept, its fixed sentences, and the other Copy buttons of the dashboard.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the browser never answers, the page says nothing and does not claim a copy. The text stays on screen.
- **Does the server wait?** No. This runs in the browser only.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The sentence lives in the open page only.
- **External surfaces.** One new sentence in a draft on the Sessions page. No request, route or stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every use of the clipboard in the dashboard, open changes and changes not yet landed in the same file.
- **Found:** the file page, the invitation text and the link of a work card already say when copying is blocked.
- **Differs:** the draft on the Sessions page did not wait for the browser and swallowed the refusal. It now follows the same pattern as the work card.

### Constitution check

The check ran once on this text on 25 December 2026 (112 standards) and named two points.

- **No Manual Work.** Copying by hand remains only where the browser forbids the page to copy; a page cannot go around that. Before the change the person had to do the same without being told. The page now does what it can: it selects the text.
- **Rule 3, the body and the mind.** Right that no live use has been observed yet. This record says so: the pictures come from a preview of the shipped page code, and the proof of the behaviour are the test runs named here. The PASS above is a reading of the code and claims nothing more.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page shows sessions of every framework in the same way.

## Member: The Repositories page no longer calls a set-up remote a copy

- **Harm:** the Repositories page says "Copied to" as soon as a remote is set up, even when commits exist only on that machine. On 25 December 2026 this stood on 19 repositories with unpushed commits. A person may believe that work is safe when it is not.
- **Smallest change:** the line names the remote and says what was seen as not pushed. The headline without open points says "No overdue unpushed work found" and no longer promises a copy of everything.
- **Left out on purpose:** what the registry reads, which repositories count as a problem, the cards that lead the page, the order of the list, and the introduction of the page.

### Summary of the change

repoLine in dashboard/console/repos-model.js writes "Remote:" instead of "Copied to", "not pushed" instead of "only here", "No off-machine remote" instead of "No copy anywhere else", and states whether unpushed work was seen, not seen or not checked. The headline without defects no longer promises a copy. Tier 1.

### Decision-point inventory

None. Which repositories count as a problem is decided by the registry, as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The introduction of the page (repos.js) and its entry in the menu (nav-model.js) still speak of "a copy anywhere else"; both are left out on purpose. Stashes and commits outside every branch are not read by the registry and are not mentioned.

### 3. Level-of-abstraction fit

Simplest sound route: the page model, because it alone turns the facts of the registry into words.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists repositories, whatever framework works in them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The cards in the list of open points come from the same answer and keep their texts. An integration test reads the end of the line, which is unchanged.

### 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Unchanged. What needs the person still leads the page, with its button.
2. **Zero raw internals as primary content?** Yes. The line names the host and the account of the remote, as before.
3. **Destructive actions de-emphasized?** Not applicable: the page changes nothing.
4. **Plain language and phone width?** Yes. At 390 pixels every line wraps inside its card.

### 6c. Delight the user (Delight the User standard)

The person can trust the line: it no longer says "copied" beside work that was never pushed. The pictures show the shipped page code with made-up repositories at 390 by 844 in Chrome on 25 December 2026. They do not show a live dashboard or a physical phone.

Before: upgrades/side-effects/shots/repository-remote-line/before-390.png

![Before](shots/repository-remote-line/before-390.png)

After: upgrades/side-effects/shots/repository-remote-line/after-390.png

![After](shots/repository-remote-line/after-390.png)

### 6. External surfaces

The words of one line per repository and of the headline on the Repositories page. No request, route or stored data.

### 7. Multi-machine posture

No state. The page shows the repositories of every machine in the same words; rounded numbers from a machine that cannot be reached keep their "about".

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The page says what was checked and no more. On 25 December 2026, 19 repositories were shown as "Copied to" while the same record held commits that no remote had. All 19 now read "not pushed".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The page only reads. Nothing repeats by itself.

### Evidence pointers

tests/unit/console-repos-copy-status.test.ts. On 25 December 2026, 19 repositories were shown as "Copied to" while the same record held commits that no remote had. All 19 now read "not pushed".

### Seen before

- **Searched:** the page, its model, the registry that reads the repositories, the tests that name them, open changes and changes not yet landed in the same file.
- **Found:** the registry already counts branches and commits that no remote has, as git last saw it.
- **Differs:** the page turned a set-up address into the claim of a copy. It now shows the two facts side by side.

### Constitution check

The check ran once on this text on 25 December 2026 (112 standards) and named one point.

- **Rule 62, live proof before done.** Right that the live page has not been observed with this change yet. This record says so: the pictures show made-up repositories. The changed model was also run once on the real answer of the repository list, where all 19 repositories in question read "not pushed". The live page can be looked at only after an installation.

### Second-pass review

**Reviewer:** Increasing Throughput. It wrote neither the order nor the code; Claude Builder Two wrote the change on the order of Project Momentum.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Each sentence says only what was read.
2. A missing reading is called "not checked".
3. The repository that could not be read is a control case.

**Second reader:** Ladder Operations, which did not write the change. CODE PASS on 25 December 2026, by reading. It opened both pictures, upgrades/side-effects/shots/repository-remote-line/before-390.png and upgrades/side-effects/shots/repository-remote-line/after-390.png: the headline no longer promises a copy above a repository with no remote. The paragraph under the headline still speaks of a copy; it is named in this record as left out.

Tier 1. Runtime file: dashboard/console/repos-model.js. Test file: tests/unit/console-repos-copy-status.test.ts.

- **Harm removed.** The Repositories page says "Copied to" as soon as a remote is set up, even when commits exist only on that machine. On 25 December 2026 this stood on 19 repositories with unpushed commits. A person may believe that work is safe when it is not.
- **Smallest change.** The line names the remote and says what was seen as not pushed. The headline without open points says "No overdue unpushed work found" and no longer promises a copy of everything.
- **Left out on purpose.** What the registry reads, which repositories count as a problem, the cards that lead the page, the order of the list, and the introduction of the page.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the numbers are missing, the line says "unpushed work not checked".
- **Does the server wait?** No. This runs in the browser only.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The page shows the repositories of every machine in the same words; rounded numbers from a machine that cannot be reached keep their "about".
- **External surfaces.** The words of one line per repository and of the headline on the Repositories page. No request, route or stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the page, its model, the registry that reads the repositories, the tests that name them, open changes and changes not yet landed in the same file.
- **Found:** the registry already counts branches and commits that no remote has, as git last saw it.
- **Differs:** the page turned a set-up address into the claim of a copy. It now shows the two facts side by side.

### Constitution check

The check ran once on this text on 25 December 2026 (112 standards) and named one point.

- **Rule 62, live proof before done.** Right that the live page has not been observed with this change yet. This record says so: the pictures show made-up repositories. The changed model was also run once on the real answer of the repository list, where all 19 repositories in question read "not pushed". The live page can be looked at only after an installation.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The page lists repositories, whatever framework works in them.
