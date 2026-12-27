# Side-Effects Review — Group: the steps for linking a computer fit the phone, and a linked document is seen

**Version / slug:** `group-linking-steps-fit-and-links-are-seen`

**Change class:** correction — corrects: observed: on 26 December 2026 the first step for linking a computer told people to look for the word Fleet, which the phone does not show; on 26 December 2026 the agreement between server and phone app still said that the phone of an owner is refused when it links a computer; on 26 December 2026, three open requests were recorded as "no document delivered" although a reply in the same conversation had already linked a document — surface: the page that links a computer and the page the phone camera opens and the design papers about linking a computer and the record of what the owner has asked for

1. **Harm, one per member:** (1) The first step said "If you see Fleet, choose the agent for this document." The app shows a list of agents without a title. A person with several agents looks for a word that is not there and does not know what to tap. Seen on 26 December 2026 when the way was walked with the app and a browser. (2) The agreement told the builder of the app that the phone of an owner gets a refusal when it links a computer, and two older papers described that refusal as the way of today. Whoever builds from this text builds the old way again. (3) The request check reports "no document delivered" for a request whose document link stands in our reply, because it looks only at documents filed under the same conversation. On 26 December 2026 nine open requests carried this reading; for eight a document link stood in our replies after the request, for three of them already before the check.
2. **Smallest change:** (1) One sentence on each of the two pages. (2) The wrong sentences are corrected in place; two older papers get one line that says they are replaced. (3) The same check also names a document whose link the agent wrote in that conversation after the request, as linked, apart from the ones filed there.
3. **Left out:** (1) The other three steps, the code, the check of both codes, Face ID and everything the server does. (2) Every program, every page and every answer of the server; the rest of the agreement was not read against the code again. (3) Where documents are filed, because that rule protects shared conversations. A link alone finishes no request and never counts as progress of a stuck one.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The other three steps and the check of both codes stay as they are | group-linking-steps-fit-and-links-are-seen.md | upgrades/side-effects/linking-steps-fit-and-links-are-seen.eli16.md |
| Every program, every page and every answer of the server stay as they are | group-linking-steps-fit-and-links-are-seen.md | upgrades/side-effects/linking-steps-fit-and-links-are-seen.eli16.md |
| Where documents are filed stays as it is | group-linking-steps-fit-and-links-are-seen.md | upgrades/side-effects/linking-steps-fit-and-links-are-seen.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one text or one reading that was wrong, and they are independent. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A linked document may belong to other work. The judge is told so: only a title that is plainly the thing asked for may finish a request, and doubt keeps it open.
2. **Under-block:** Only the first twenty documents linked after a request are looked at.
3. **Level of abstraction:** each change stands in the one place that decides the matter.
4. **Signal vs authority:** no authority changes. The judge that decides how a request stands gets one more fact and one more rule: a linked document may belong to other work, and doubt keeps the request open. The other two members decide nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The steps stand on the way for owners that landed just before; steps two to four are not changed. The agreement describes what the server already does for an owner. The ranking of requests, the merging of repeats and the place where documents are filed are not touched.
6. **External surfaces:** The first step on the two pages for linking a computer.; The evidence of a request may name the title of a document that the agent itself linked in that conversation..
7. **Multi-machine posture:** the two pages are the same on every machine. The machine that holds the lead checks the open requests, as before, with the documents it holds itself; a document it does not hold is not named.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted and no record changes its form.

## Framework generality

The pages and the record of requests are the same for claude-code, codex-cli and gemini-cli; none of the changes looks at which one runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The steps for linking: without the repair 5 of 7 cases of the test file pass and exactly two fail; with it, joined with main, all 277 cases of the 21 named files pass (204 unit, 45 integration, 28 end to end), none skipped.
- The agreement: only papers change, so no test can fail without it; joined with main, all 16353 cases of the 62 named files that read such papers pass (16186 unit, 116 integration, 51 end to end), and one more is switched off in main itself.
- The request check: without the change exactly the four planned cases fail; with it, joined with main, 1841 unit, 161 integration and 248 end-to-end cases pass, and one more needs a real Windows machine and was skipped, as on main.

## 6b. Operator-surface quality

Agent proposes, operator approves: the page approves nothing, the person confirms on the phone as before. The first of the four steps now names what stands on the phone. No inside name, id or raw value is shown.

## 6c. Delight the user

The person holds the phone in front of the screen, sees the list the step speaks of and taps the right agent.

The pictures show both pages in a browser with an invented address and codes made for the picture, no physical phone.

The page with the code, computer:

Before: upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-link-page-1280.png
After: upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-link-page-1280.png

The page with the code, phone width:

Before: upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-link-page-390.png
After: upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-link-page-390.png

The page the phone camera opens:

Before: upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-camera-page-390.png
After: upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-camera-page-390.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The check of open requests runs as often as before and inside the same daily budget; a request is judged again when a new one of the first twenty links comes.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each change stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026 (one run each), every run completed; every point is answered in the member's record: one point for the steps, answered in the text, no point for the agreement, five possible points for the request check, one of which corrected a sentence of its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-link-page-1280.png, upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-link-page-1280.png, upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-link-page-390.png, upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-link-page-390.png, upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-camera-page-390.png, upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-camera-page-390.png. Before: step 1 names the word Fleet. After: step 1 speaks of a list of agents; everything else on the pages is the same.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. Nothing is built on this page. The phone shows the finished request with the check code, and the person confirms it there, as before.
2. **Is the authority text authored by the server from structured data?** Yes. The code and its check code come from the server; this change touches only the sentence that explains the first step.

## Member: The steps for linking a computer say what the phone shows

- **Harm:** the first step said "If you see Fleet, choose the agent for this document." The app shows a list of agents without a title; the word stands only in the name for a screen reader. A person with several agents looks for a word that is not there and does not know what to tap. Seen on 26 December 2026 when the way was walked with the app and a browser.
- **Smallest change:** one sentence on each of the two pages.
- **Left out on purpose:** the other three steps, the code, the check of both codes, Face ID and everything the server does.

### Summary of the change

doc-page-model.js: the first step has no button word any more and speaks of a list of agents. computer-link-fallback.html: the same sentence.

### Decision-point inventory

None.

### 1. Over-block

None: no check changes.

### 2. Under-block

None: no check changes.

### 3. Level-of-abstraction fit

Simplest sound route: the text of the step.

### Framework generality

Two pages tell a person how to link a computer with the phone. Their first step named a title that the phone does not show. It now names what the person sees.

### 4. Signal and authority

None: a text decides nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change that lets an owner link a computer with the phone alone, which wrote these four steps.

### 6. External surfaces

The first step on the page that links a computer, and the first step on the page the phone camera opens.

### 6b. Operator-surface quality

The first of four steps now names what the person sees on the phone. No inside name, no number of a record and no route is on the page. Agent proposes, operator approves: the page approves nothing; the person approves on the phone.

### 6c. Delight the user

The person holds the phone in front of the screen, sees the list of agents the step speaks of, and taps the right one without searching for a word. The pictures show both pages before and after, with an invented address.

1. Clear visual hierarchy: as before, the steps beside the code.
2. One obvious next action: open the app and choose the agent.
3. Calm spacing and type: the page as it was; the first step has one box fewer.
4. No raw formatting: whole words only.
5. On a phone everything stands in one column and nothing runs out of the page.

The page with the code. Computer

- Before: upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-link-page-1280.png

![Before: The page with the code. Computer](shots/the-list-of-agents-has-no-title/before-link-page-1280.png)

- After: upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-link-page-1280.png

![After: The page with the code. Computer](shots/the-list-of-agents-has-no-title/after-link-page-1280.png)

The page with the code. Phone width

- Before: upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-link-page-390.png

![Before: The page with the code. Phone width](shots/the-list-of-agents-has-no-title/before-link-page-390.png)

- After: upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-link-page-390.png

![After: The page with the code. Phone width](shots/the-list-of-agents-has-no-title/after-link-page-390.png)

The web page after a scan with the camera. Phone

- Before: upgrades/side-effects/shots/the-list-of-agents-has-no-title/before-camera-page-390.png

![Before: The web page after a scan with the camera. Phone](shots/the-list-of-agents-has-no-title/before-camera-page-390.png)

- After: upgrades/side-effects/shots/the-list-of-agents-has-no-title/after-camera-page-390.png

![After: The web page after a scan with the camera. Phone](shots/the-list-of-agents-has-no-title/after-camera-page-390.png)

### 7. Multi-machine posture

No machine behaves differently.

### 8. Rollback cost

Reverting the commit brings the old sentence back.

### Conclusion

The first step names what a person sees. After the installation the page is opened once on a computer: step 1 reads "If you see a list of agents, choose the one for this document."

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored and nothing repeats.

### Evidence pointers

tests/unit/documents-link-words.test.ts. After the installation the page is opened once on a computer: step 1 reads "If you see a list of agents, choose the one for this document."

### Seen before

- **Limit:** the sentence follows the app of today. If a later app puts a title over the list, the sentence is still true.
- **Limit:** the pages are in English only, as before.

### Constitution check

The check was completed on this record on 26 December 2026, in one run against 113 standards. The run named one point; it is answered here.

- **The page still shows written steps.** Four short steps stand beside the code, as before; this change adds none and makes the first one true. The person acts in taps and with the face: choose the agent, open the scanner, scan, confirm. A person who opens the scanner from the app needs no step of the page. That the app picks the agent by itself after a scan would take a new version of the app; it is not claimed here.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 26 December 2026, head b45e2694d9e98ede050ec352b4c8fce1b9f4ed5e

- The renderer already takes a step without a button word; steps two to four are unchanged.

- **Pictures reviewed (c1-agentlist):** before-link-page-1280.png, before-link-page-390.png, before-camera-page-390.png, after-link-page-1280.png, after-link-page-390.png, after-camera-page-390.png

Tier 1. Runtime file: dashboard/docs/doc-page-model.js, site/src/lib/computer-link-fallback.html. Test file: tests/unit/documents-link-words.test.ts.

- **Harm removed.** The first step said "If you see Fleet, choose the agent for this document." The app shows a list of agents without a title; the word stands only in the name for a screen reader. A person with several agents looks for a word that is not there and does not know what to tap. Seen on 26 December 2026 when the way was walked with the app and a browser.
- **Smallest change.** One sentence on each of the two pages.
- **Left out on purpose.** The other three steps, the code, the check of both codes, Face ID and everything the server does.
- **Over-block and under-block.** Over-block and under-block: nothing decides anything here.
- **Failure.** A wrong sentence would send a person the wrong way. The case that holds the four steps word for word shows every change of them.
- **Does the server wait?** No wait is added. Only the text of one step changes.
- **Layer and authority.** None: a text decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No machine behaves differently.
- **External surfaces.** The first step on the page that links a computer, and the first step on the page the phone camera opens.
- **Rollback.** Reverting the commit brings the old sentence back.
- LIVE: on with the installation

### Seen before

- **Limit:** the sentence follows the app of today. If a later app puts a title over the list, the sentence is still true.
- **Limit:** the pages are in English only, as before.

### Constitution check

The check was completed on this record on 26 December 2026, in one run against 113 standards. The run named one point; it is answered here.

- **The page still shows written steps.** Four short steps stand beside the code, as before; this change adds none and makes the first one true. The person acts in taps and with the face: choose the agent, open the scanner, scan, confirm. A person who opens the scanner from the app needs no step of the page. That the app picks the agent by itself after a scan would take a new version of the app; it is not claimed here.

### Framework generality

Two pages tell a person how to link a computer with the phone. Their first step named a title that the phone does not show. It now names what the person sees.

## Member: The agreement between server and phone app says how an owner links a computer

- **Harm:** the agreement told the builder of the app that the phone of an owner gets a refusal when it links a computer, and two older papers described that refusal as today's way. Whoever builds from this text builds the old way again. Seen on 26 December 2026 while the way for owners was repaired.
- **Smallest change:** the wrong sentences are corrected in place; two older papers get one line that says they are replaced.
- **Left out on purpose:** every program, every page and every answer of the server.

### Summary of the change

The agreement between server and app: points 9 and 11 name the owner beside members and guests, and the paper gets its plain overview. Two older papers say in their first lines that they are replaced.

### Decision-point inventory

None.

### 1. Over-block

None: no check changes.

### 2. Under-block

None: no check changes.

### 3. Level-of-abstraction fit

Simplest sound route: the paper itself.

### Framework generality

Papers only. The agreement between the server and the phone app still said that the owner is refused when linking a computer. The server answers the owner like a team member, and the agreement now says the same.

### 4. Signal and authority

None: a text decides nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It belongs behind the change that lets an owner link a computer with the phone alone; before that change the text would not be true.

### 6. External surfaces

None.

### 7. Multi-machine posture

No machine behaves differently.

### 8. Rollback cost

Reverting the commit brings the old text back.

### Conclusion

The agreement says what the server does when an owner links a computer. Nothing to look at after the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored and nothing repeats.

### Evidence pointers

none; the tests that read design papers and side-effect papers run. Nothing to look at after the installation.

### Seen before

- **Limit:** the rest of the agreement was not read against the code again; only the points about linking a computer were compared.

### Constitution check

The check was completed on this record on 26 December 2026, in one run against 113 standards. The run named no point.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** TEXT PASS on 26 December 2026, head b9d76eac2bc4b080b0f0e5fbc15cb1109dc0378d

- Points 9 and 11 were compared with the routes of the server: same answer for owner, member and guest; documents for owner and members, documents to read for guests.
- The refusal stays only for a phone with no standing. Section 3.6a item 7 of the governing design says the same.
- The two older papers say in their first lines that they are replaced. It must land behind the change of the server.

Tier 1. Runtime file: docs/specs/instar-document-viewer.app-contract.md, docs/specs/instar-document-viewer.app-contract.eli16.md, docs/specs/document-computer-link-owner-refusal.eli16.md, upgrades/side-effects/document-computer-link-owner-refusal.md. Test file: none; the tests that read design papers and side-effect papers run.

- **Harm removed.** The agreement told the builder of the app that the phone of an owner gets a refusal when it links a computer, and two older papers described that refusal as today's way. Whoever builds from this text builds the old way again. Seen on 26 December 2026 while the way for owners was repaired.
- **Smallest change.** The wrong sentences are corrected in place; two older papers get one line that says they are replaced.
- **Left out on purpose.** Every program, every page and every answer of the server.
- **Over-block and under-block.** Over-block and under-block: nothing decides anything here.
- **Failure.** A wrong sentence would mislead a reader. A second reader compared the sentences with the server.
- **Does the server wait?** No wait is added. No program changes.
- **Layer and authority.** None: a text decides nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No machine behaves differently.
- **External surfaces.** None.
- **Rollback.** Reverting the commit brings the old text back.
- LIVE: on with the installation

### Seen before

- **Limit:** the rest of the agreement was not read against the code again; only the points about linking a computer were compared.

### Constitution check

The check was completed on this record on 26 December 2026, in one run against 113 standards. The run named no point.

### Framework generality

Papers only. The agreement between the server and the phone app still said that the owner is refused when linking a computer. The server answers the owner like a team member, and the agreement now says the same.

## Member: The request check sees a document our reply links to

- **Harm:** The request check reports "no document delivered" for a request whose document link stands in our reply, because it looks only at documents filed under the same conversation. On 26 December 2026 nine open requests carried this reading; for eight a document link stood in our replies after the request, for three of them already before the check.
- **Smallest change:** The same check also names a document whose link the agent wrote in that conversation after the request, as linked, apart from the ones filed there. The messages are already in the record; only this look was missing.
- **Left out on purpose:** Where documents are filed stays as it is, because that rule protects shared conversations. A delivered document alone still finishes no request: the same judge decides, and is told that a linked one may belong to other work and that doubt keeps the request open. A link never counts as progress of a stuck request. No new list, route, switch or migration.

### Summary of the change

IntentReview.documentsLinked takes the first twenty document links from replies in the conversation after the request. IntentReads.deliveries names their titles apart from the filed documents. ReadResult.outcomeKey keeps the count of filed documents as the only thing that counts as a change. statePrompt gets one rule for linked documents.

### Decision-point inventory

Two. Does a reply after the request, in the same conversation, link a document of this agent? Otherwise nothing changes. Is it plainly the thing asked for? The judge decides, in doubt for open.

### 1. Over-block

Nothing is refused. A linked document may belong to other work, so a request could be called finished by the wrong one. The judge is told so: only a title that is plainly the thing asked for may finish a request, and doubt keeps it open. When the person says it is not right, the request is open again, as before.

### 2. Under-block

Only the first twenty documents linked after a request are looked at, so a request does not come up for judgment again with every new link. A document handed over later than that, or without a link in the conversation, is not seen by this read; the other reads still are.

### 3. Level-of-abstraction fit

Simplest sound route: the read that already looks for delivered documents. Filing the documents elsewhere would weaken the rule that protects shared conversations.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.

### 4. Signal and authority

The judge decides by meaning, from reads the server made, inside the same floors: it must name the read it rests on, a dispute of the person keeps the request open, and a named page that could not be read rules out finished. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

One judgment that existed before gets one more fact and one more rule. It runs again when a new one of the first twenty links comes, inside the same daily budget. The same request is not judged the same each time; in doubt it stays open.

### 5. Interactions

If a reply cannot be read, or a link leads to no document of this agent, nothing is named and the request stays as it would be today. The first check after the installation resets no waiting time: the value that marks a change is the same as before. The ranking, the merging of repeats and the routing are not touched.

### 6. External surfaces

The evidence of a request may now name the title of a document that the agent itself linked in that conversation. The title is read with the rights of the owner, and the person who asked can see the evidence; the link was given to that conversation already.

### 6b. Operator-surface quality

No page or form is touched.

### 7. Multi-machine posture

The computer that holds the lead checks, as before, with the documents it holds itself. A document it does not hold is not named. No record changes its form.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

The check names a document that one of the first twenty links in later replies leads to, if this computer holds it; everything else stays. The tests run the real store, intake and review with a made-up judge: the judge reads the linked document apart from the filed one; a link given before the request, or in another conversation, is not named; a link never counts as a change of what was asked, so a stuck request still shows as stuck. One test runs the real server: a document filed under another conversation is found by the link in a reply, a link to no document is not.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added. The same check runs as often as before.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts. The tests run the real store, intake and review with a made-up judge: the judge reads the linked document apart from the filed one; a link given before the request, or in another conversation, is not named; a link never counts as a change of what was asked, so a stuck request still shows as stuck. One test runs the real server: a document filed under another conversation is found by the link in a reply, a link to no document is not.

### Seen before

- **Searched:** the check of requests, the rule where a document is filed, and the changes in work on the same files.
- **Found:** a document made in a shared conversation is filed under the owner's own conversation, on purpose. The check knew only the filing place.
- **Changed:** the existing read of documents, by the links in replies that the record already holds. No second check was built, and the filing rule stays.

### Constitution check

One completed run, five points, each answered here. The code stays.

- **Judgment within floors, and never silently cut the data (the first twenty links):** in a busy conversation every later link would send every open request there to the judge again. A document linked after the twentieth is not named, so the request stays open, as today. The cut can only miss evidence for finished, never against it, and the other reads still see the work.
- **Least revelation (the title is read with the owner's rights):** only the title of a document whose link the agent itself wrote in that conversation is read, never its text. The person who asked was in that conversation when the link was given. A deleted document or one of another agent gives nothing.
- **Verify the state, not its symbol (a title may finish a request):** that is how documents filed in the conversation count today. For linked ones the rule is stricter: plainly the thing asked for, otherwise nothing. The first five requests finished this way are read one by one after the installation.
- **Claims carry their limits (the conclusion said too much):** right, it now names the limits.

### Second-pass review

**Reviewer:** No Security Stalls

Another session, which wrote none of this change, read the code on 26 December 2026. Its first answer was "not yet": the judge read a linked document in the same words as a filed one, so a weekly report could have finished a wish nobody had fulfilled. Repaired: linked documents are named apart and with their doubt, the judge has a rule for them, and the tests check both. Second answer: code pass. It measured the cost of the added read as about three milliseconds for one request in a long conversation, and asked for one sentence on the title, which stands under External surfaces. After the installation the first five requests finished by this read are looked at one by one.

Tier 1. Runtime files: src/intentAlignment/IntentReads.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/IntentJudges.ts, src/intentAlignment/runtime.ts, src/server/AgentServer.ts. Test file: tests/unit/intent-alignment-review.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** The request check reports "no document delivered" for a request whose document link stands in our reply, because it looks only at documents filed under the same conversation. On 26 December 2026 nine open requests carried this reading; for eight a document link stood in our replies after the request, for three of them already before the check.
- **Smallest change.** The same check also names a document whose link the agent wrote in that conversation after the request, as linked, apart from the ones filed there. The messages are already in the record; only this look was missing.
- **Left out on purpose.** Where documents are filed stays as it is, because that rule protects shared conversations. A delivered document alone still finishes no request: the same judge decides, and is told that a linked one may belong to other work and that doubt keeps the request open. A link never counts as progress of a stuck request. No new list, route, switch or migration.
- **Over-block.** Nothing is refused. A linked document may belong to other work, so a request could be called finished by the wrong one. The judge is told so: only a title that is plainly the thing asked for may finish a request, and doubt keeps it open. When the person says it is not right, the request is open again, as before.
- **Under-block.** Only the first twenty documents linked after a request are looked at, so a request does not come up for judgment again with every new link. A document handed over later than that, or without a link in the conversation, is not seen by this read; the other reads still are.
- **Failure.** If a reply cannot be read, or a link leads to no document of this agent, nothing is named and the request stays as it would be today.
- **Does the server wait?** No. The same check reads stored replies and at most twenty titles for one request.
- **Layer and authority.** The judge decides by meaning, from reads the server made, inside the same floors: it must name the read it rests on, a dispute of the person keeps the request open, and a named page that could not be read rules out finished. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that holds the lead checks, as before, with the documents it holds itself. A document it does not hold is not named. No record changes its form.
- **External surfaces.** The evidence of a request may now name the title of a document that the agent itself linked in that conversation. The title is read with the rights of the owner, and the person who asked can see the evidence; the link was given to that conversation already.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the check of requests, the rule where a document is filed, and the changes in work on the same files.
- **Found:** a document made in a shared conversation is filed under the owner's own conversation, on purpose. The check knew only the filing place.
- **Changed:** the existing read of documents, by the links in replies that the record already holds. No second check was built, and the filing rule stays.

### Constitution check

One completed run, five points, each answered here. The code stays.

- **Judgment within floors, and never silently cut the data (the first twenty links):** in a busy conversation every later link would send every open request there to the judge again. A document linked after the twentieth is not named, so the request stays open, as today. The cut can only miss evidence for finished, never against it, and the other reads still see the work.
- **Least revelation (the title is read with the owner's rights):** only the title of a document whose link the agent itself wrote in that conversation is read, never its text. The person who asked was in that conversation when the link was given. A deleted document or one of another agent gives nothing.
- **Verify the state, not its symbol (a title may finish a request):** that is how documents filed in the conversation count today. For linked ones the rule is stricter: plainly the thing asked for, otherwise nothing. The first five requests finished this way are read one by one after the installation.
- **Claims carry their limits (the conclusion said too much):** right, it now names the limits.

### Framework generality

The record is the same for every agent framework; the change does not look at which one runs.
