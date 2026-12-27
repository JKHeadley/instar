# Side-Effects Review — Group: the dashboard opens with the phone, and an uncertain delivery needs no model

**Version / slug:** `group-phone-first-and-a-note-without-a-model`

**Change class:** correction — corrects: observed: on 27 December 2026 the dashboard offered only the PIN on a computer that was not linked; between 26 November and 26 December 2026 a model was asked for a diagnosis of an uncertain delivery although it was given no evidence, and 275 of these calls ran out of time — surface: the sign-in page of the dashboard and the note on an uncertain Telegram delivery

1. **Harm, one per member:** (1) An owner who has only the phone at hand cannot open the dashboard on a new computer. Seen on 27 December 2026 with a real browser on the installed version: the page offered the PIN alone, and the way with the phone appeared only after a document had been opened and linked. (2) After an uncertain delivery a model was asked for a diagnosis. It was given only the id of the message and a reason code, so it could not know more than the code. Between 26 November and 26 December 2026 275 of these calls ran out of time and 13 failed in another way. Nothing decides on the answer.
2. **Smallest change:** (1) The page that links a computer is the one that exists, now also reachable without a document. There is no new right, no new record on the server and no new kind of request. (2) The question to the model goes. One sentence written by code takes its place in the same field, and the entries of the question in the registers go with it.
3. **Left out:** (1) A browser on the phone itself keeps the PIN page for now, because nobody can scan the phone in their own hand. Nothing changes for passwords, keys and pairings. (2) When a delivery counts as uncertain, that it is never sent again on a guess, the notices to people and sessions, and the audit record with its fields.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The PIN stays one tap away and through every failure | group-phone-first-and-a-note-without-a-model.md | upgrades/side-effects/phone-first-and-a-note-without-a-model.eli16.md |
| Nothing is sent a second time on a guess | group-phone-first-and-a-note-without-a-model.md | upgrades/side-effects/phone-first-and-a-note-without-a-model.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed: the PIN stays on the page, and a revert brings back the PIN page alone.

## Side-effects questions

1. **Over-block:** On a phone, while a PIN is being typed, on a page somebody works in when its sign-in ends, with documents switched off, or where the browser cannot keep a note, the PIN page stays as it was.
2. **Under-block:** The page with the code can be opened by anyone who knows the address, as the page of a document can today. It is the same for everyone and says nothing about the agent. The duty of a supervisor for this recovery stays open and is named in the design.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no right is new. A computer gets in only by the two approvals of the owner on the phone, or by the PIN. The page that answers without a sign-in is a fixed one, the same for every caller. The note decides nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Links from a document work as before, and a linked computer that opens the page with the code goes back to the dashboard and keeps its key. A console page in use never leaves for the code by itself; it stays with a button, so half-written text is not lost. The older dashboard page stays, covered and not emptied, only while typed text is on it; without typed text it goes to the code. The note is closed in the same field as before; the delivery stays unknown and is not sent again.
6. **External surfaces:** one more address of the agent answers without a sign-in, with a fixed page that holds nothing of the agent.
7. **Multi-machine posture:** the page answers on the machine that serves the address, and a link counts there as every link does today. The note stays on the machine that sent. Nothing new is copied between machines.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted. A revert brings back the PIN page alone; computers linked in the meantime stay linked.

## Framework generality

The sign-in page and the note are the same for claude-code, codex-cli and gemini-cli: the server serves the page and writes the note, whichever program runs a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The sign-in page: without the repair, with the new tests, 18 of 30 cases of the four test files pass and exactly twelve fail; with it, joined with main, all 1675 cases of the 84 named files pass (1517 unit, 116 integration, 42 end to end), none skipped. In the first whole run one browser test failed, and it was right: when the sign-in of a page in use ended, the page left for the code and half-written text went with it. Such a page now stays open, and one case of that test proves it.
- The note: without the repair, with the new tests, 81 of 84 cases of the three test files pass and exactly three fail; with it, joined with main, all 2930 cases of the 175 named files pass (2388 unit, 236 integration, 306 end to end), none skipped.

## 6b. Operator-surface quality

The first screen has one task: scan the code. The check code and the PIN stand in the same card. No record number, route or name of a setting is on it. Agent proposes, operator approves: the owner approves on the phone, and the page approves nothing.

## 6c. Delight the user

The owner opens the address, scans and is in, without knowing a number by heart.

The pictures come from a real browser with an invented agent; the code in them is a throwaway code of that agent.

The dashboard on a computer that is not linked. Narrow window:

Before: upgrades/side-effects/shots/phone-first-sign-in/before-390.png
After: upgrades/side-effects/shots/phone-first-sign-in/after-390.png

The dashboard on a computer that is not linked. Computer:

Before: upgrades/side-effects/shots/phone-first-sign-in/before-1280.png
After: upgrades/side-effects/shots/phone-first-sign-in/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or retry. The sign-in page asks its own agent once, for at most four seconds, whether the page with the code is there. After a link the phone is asked once. A code ends after its time as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: three possible points for the sign-in page, all answered in the record, one possible point for the note, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/phone-first-sign-in/before-390.png, upgrades/side-effects/shots/phone-first-sign-in/after-390.png, upgrades/side-effects/shots/phone-first-sign-in/before-1280.png, upgrades/side-effects/shots/phone-first-sign-in/after-1280.png. Before: the page asks for the PIN and nothing else. After: the page opens with the code, the check code stands under it, and the link to the PIN stands in the same card. In a narrow window the code comes first and the four steps after it. Nothing is cut off at either width.

## Agent proposes, operator approves

1. **Does the operator approve a pre-filled request rather than construct one?** Yes. The owner scans a code and confirms with Face ID; nothing is typed.
2. **Is the authority text authored by the server from structured data?** Yes. The two requests are the existing ones, first for documents and then for the dashboard, and the phone shows them as today.
3. **Is the authority described with its limits?** Yes. The page says that the link lasts 30 days and that the phone asks once more for the whole dashboard.
4. **Can the owner take it back?** Yes. Forget on the computer, or Linked computers on the phone, ends it as today.

## Member: The sign-in page of the dashboard can be opened with the phone

- **Harm:** an owner who has only the phone at hand cannot open the dashboard on a new computer. Seen on 27 December 2026 with a real browser on the installed version: the page offered the PIN alone, and the way with the phone appeared only after a document had been opened and linked.
- **Smallest change:** the page that links a computer is the one that exists, now also reachable without a document. No new right, no new record on the server, no new kind of request.
- **Left out on purpose:** a browser on the phone itself keeps the PIN page for now, because nobody can scan the phone in their own hand. The way there needs a new version of the app that opens such a request by a link and asks for Face ID; it is planned as the next change and no part of this one. Nothing changes for passwords, keys and pairings.

### Summary of the change

linked-dashboard.js sends a computer without a link to the page with the code and takes it back. doc-page.js shows that page without a document. documentLinkRoutes.ts serves the fixed shell under one new address. middleware.ts lets exactly this address through without a sign-in.

### Decision-point inventory

When the page moves on by itself: only when it was just opened, without a link, without a chosen or typed PIN, and when the page with the code really answered. When a phone is asked without a tap: once, right after this link.

### 1. Over-block

On a phone, while a PIN is being typed, on a page that was open when its sign-in ended (the older dashboard only while typed text is on it), with documents switched off, or where the browser cannot keep a note, the PIN page stays as it was.

### 2. Under-block

The page with the code can be opened by anyone who knows the address, as the page of a document can today. It is the same for everyone and says nothing about the agent.

### 3. Level-of-abstraction fit

Simplest sound route: the page that links a computer, the dashboard’s own approval and the PIN page are the existing ones; the change joins them.

### Framework generality

The dashboard of an agent asked for the PIN on every computer that was not linked yet. The way with the phone existed, but only for someone who had first opened a document there.

### 4. Signal and authority

Whose documents: the person whose phone scans. The computer sees exactly the documents that person’s role and shares allow, as every linked computer does, also for a member of a team. The dashboard is for the owner alone; a member’s phone can link documents here and gets no dashboard. The owner decides on the phone, first for documents, then for the dashboard. The page opens nothing by itself and approves nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Links from a document work as before. A linked computer that opens the page with the code goes back to the dashboard and keeps its key. The check that signs in with the PIN in a browser chooses the PIN first.

### 6. External surfaces

The sign-in page of the dashboard, the new one and the older one, on a computer without a link. A linked computer opens as before.

### 6b. Operator-surface quality

The first screen has one task: scan the code. The check code and the PIN stand in the same card, and the removal help comes last. No number of a record, no route and no name of a setting is on it. Agent proposes, operator approves: the owner approves on the phone; the page approves nothing.

### 6c. Delight the user

The person opens the address, scans and is in, without knowing a number by heart. The pictures come from a real browser with an invented agent; the code in them is a throwaway code of that agent.

1. Clear visual hierarchy: what to do, the code, the check code.
2. One obvious next action: scan.
3. Calm spacing and type: the same two cards as the linking page.
4. No internal ids or raw formatting: one check code that both screens show.
5. In a narrow window the code comes first and nothing runs out of the page.

The dashboard on a computer that is not linked

- Before: upgrades/side-effects/shots/phone-first-sign-in/before-1280.png

![Before: The dashboard on a computer that is not linked](shots/phone-first-sign-in/before-1280.png)

- After: upgrades/side-effects/shots/phone-first-sign-in/after-1280.png

![After: The dashboard on a computer that is not linked](shots/phone-first-sign-in/after-1280.png)

The same in a narrow window

- Before: upgrades/side-effects/shots/phone-first-sign-in/before-390.png

![Before: The same in a narrow window](shots/phone-first-sign-in/before-390.png)

- After: upgrades/side-effects/shots/phone-first-sign-in/after-390.png

![After: The same in a narrow window](shots/phone-first-sign-in/after-390.png)

### 7. Multi-machine posture

The page answers on the machine that serves the address, and the link counts there as every link does today. Nothing new is copied between machines.

### 8. Rollback cost

Reverting the commit brings back the PIN page alone. Computers linked in the meantime stay linked, because their links are the ordinary ones.

### Conclusion

The sign-in page leads to the phone first, and the PIN stays one tap away. The proof with the real app belongs to the installed version and is made there on the same day. In a real browser on the real server code, with a stand-in for the phone and an invented key: a computer that was never linked opens the dashboard address, gets the code, is linked after the scan, is approved a second time and opens the dashboard; after Forget the same address shows the code again. The walk with the real app is made on the day of the installation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The note between the two pages lives in the tab and goes with it. A code ends after its time as today.

### Evidence pointers

tests/unit/linked-dashboard-page.test.ts, tests/e2e/documents-join.test.ts, tests/unit/html-site-ratchet.test.ts, tests/e2e/web-chat-durable-outbox-alive.test.ts. In a real browser on the real server code, with a stand-in for the phone and an invented key: a computer that was never linked opens the dashboard address, gets the code, is linked after the scan, is approved a second time and opens the dashboard; after Forget the same address shows the code again. The walk with the real app is made on the day of the installation.

### Seen before

- **Tried with a real browser on the real server code:** a new computer opens the dashboard and gets the code; “Use your PIN instead” leads to the PIN page and stays chosen after a reload; after the scan the phone is asked once by itself and the dashboard opens; a reload stays open. The phone was a stand-in with test keys; the walk with the real app follows on the installed version, as named under what is measured.
- **After Forget:** the page says that the computer is no longer linked, also when a document was opened first.
- **Found by the two readers and repaired:** the page with the code could replace a key that still worked, once by a direct visit and once when another tab linked the computer at the same moment; the way back lost addresses that carry the name of a session; any refusal was taken for the end of the link.
- **Tried with two tabs in one browser:** the first waits for its code while the second links the computer. The working key stays.
- **Found by the shared test run and repaired:** a page that was open when its sign-in ended went to the code at once. Nobody read any more which messages are saved, and text typed into the older dashboard was lost. An open page now stays, says that the sign-in has ended and offers “Open with your phone” above the PIN. A message that waits to be sent stays stored and goes out once after the next sign-in; a case in a real browser holds this.
- **Tried in a real browser, both pages:** the console stays with its words; the older page stays while typed text is on it and still holds that text; without typed text, or after a reload, it goes to the code.
- **Limit, the older dashboard:** while typed text is on it, the page is covered and not emptied, as before this change. What it had shown stays under the cover until the page is left or loaded again. The console clears what it showed.
- **Limit:** the phone approves twice, once for documents and once for the dashboard, and both screens say so.
- **Limit:** where the browser cannot keep a note for the tab, the page does not move on by itself and offers a button beside the PIN.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Only a phone and a face.** On the phone’s own browser the PIN page stays for now. The app of today opens a document by a link, but no request for the dashboard; a button there would lead nowhere. The way with Face ID on the phone itself needs a new version of the app and is agreed as the next change. This change removes the PIN from the way on every new computer.
- **A team.** The link is the one that exists: the computer sees the documents that the person who scanned may see, by role and share, also for a member. The dashboard is approved by the owner alone. The record says both now.
- **Proof through the real surface.** The record claims a real browser and real server code with a stand-in for the phone. The walk with the real app needs the installed version; it is named under what is measured, is made on the day of the installation, and starts at the dashboard address on a computer that was never linked.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** CODE PASS on 27 December 2026, read on 2da557c9ab764c31f60aabfe31516893a8c2456b

- The second reader, echo-identity-and-security-levels, gives CODE PASS on the same head; that session read the ways in and out of the page and the keys in the browser.
- First reading: the way back lost addresses that carry the name of a session or stand behind the page's own path. Only parameters whose name is a sign-in are taken out now, compared after decoding.
- Second reader: a direct visit could replace the only key of a link that still worked. The page now looks at the very key the dashboard signs with and goes back.
- Second reader: another tab could link the computer while this one waited for its code. The look and the write are one step in the browser's store now, at the first write and at a late finish.
- Second reader: any refusal was taken for the end of the link. Only the agent's plain answer that the link has ended says so now; the key and the PIN stay otherwise.
- First reader: a check script that signs in with the PIN in a browser chooses the PIN before the page loads.
- Found by the shared test run after the first seal: an open page left for the code when its sign-in ended, so typed text in the older dashboard was lost and the words about saved messages were not seen. An open page stays now; only a freshly opened one goes by itself. Both readers read this difference and give CODE PASS.
- Asked by the second reader and said in the paper: the older dashboard covers its view, it does not empty it, while typed text is on it.
- **Pictures reviewed (c1-phonefirst):** before-1280.png, after-1280.png, before-390.png, after-390.png; opened by the reviewer, echo-ladder-operations, not the author, on 27 December 2026: nothing is cut off, the PIN link stands under the check code on the first screen at both widths, only invented data.

Tier 1. Runtime file: src/server/documentLinkRoutes.ts, src/server/documentPageRoutes.ts, src/server/middleware.ts, src/data/awareness/instar-documents.md, docs/specs/instar-document-viewer.md, docs/specs/instar-document-viewer.eli16.md, docs/design/screens.json, scripts/gemini-payg-live-test.mjs, dashboard/console/linked-dashboard.js, dashboard/console/console.js, dashboard/index.html, dashboard/docs/doc-page.js, dashboard/docs/doc-page-model.js, dashboard/docs/doc-page.css. Test file: tests/unit/linked-dashboard-page.test.ts, tests/e2e/documents-join.test.ts, tests/unit/html-site-ratchet.test.ts, tests/e2e/web-chat-durable-outbox-alive.test.ts.

- **Harm removed.** An owner who has only the phone at hand cannot open the dashboard on a new computer. Seen on 27 December 2026 with a real browser on the installed version: the page offered the PIN alone, and the way with the phone appeared only after a document had been opened and linked.
- **Smallest change.** The page that links a computer is the one that exists, now also reachable without a document. No new right, no new record on the server, no new kind of request.
- **Left out on purpose.** A browser on the phone itself keeps the PIN page for now, because nobody can scan the phone in their own hand. The way there needs a new version of the app that opens such a request by a link and asks for Face ID; it is planned as the next change and no part of this one. Nothing changes for passwords, keys and pairings.
- **Over-block and under-block.** Over-block and under-block: when the code is not shown.
- **Failure.** If the page with the code does not answer within four seconds or answers with something else, the PIN page stays. If the browser’s key store cannot be read, nothing is written and the page says that this browser cannot be linked.
- **Does the server wait?** Nobody waits longer than before. The sign-in page asks its own agent once whether the page with the code is there, for at most four seconds, and shows the PIN if not.
- **Layer and authority.** Whose documents: the person whose phone scans. The computer sees exactly the documents that person’s role and shares allow, as every linked computer does, also for a member of a team. The dashboard is for the owner alone; a member’s phone can link documents here and gets no dashboard. The owner decides on the phone, first for documents, then for the dashboard. The page opens nothing by itself and approves nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page answers on the machine that serves the address, and the link counts there as every link does today. Nothing new is copied between machines.
- **External surfaces.** The sign-in page of the dashboard, the new one and the older one, on a computer without a link. A linked computer opens as before.
- **Rollback.** Reverting the commit brings back the PIN page alone. Computers linked in the meantime stay linked, because their links are the ordinary ones.
- LIVE: on with the installation

### Seen before

- **Tried with a real browser on the real server code:** a new computer opens the dashboard and gets the code; “Use your PIN instead” leads to the PIN page and stays chosen after a reload; after the scan the phone is asked once by itself and the dashboard opens; a reload stays open. The phone was a stand-in with test keys; the walk with the real app follows on the installed version, as named under what is measured.
- **After Forget:** the page says that the computer is no longer linked, also when a document was opened first.
- **Found by the two readers and repaired:** the page with the code could replace a key that still worked, once by a direct visit and once when another tab linked the computer at the same moment; the way back lost addresses that carry the name of a session; any refusal was taken for the end of the link.
- **Tried with two tabs in one browser:** the first waits for its code while the second links the computer. The working key stays.
- **Found by the shared test run and repaired:** a page that was open when its sign-in ended went to the code at once. Nobody read any more which messages are saved, and text typed into the older dashboard was lost. An open page now stays, says that the sign-in has ended and offers “Open with your phone” above the PIN. A message that waits to be sent stays stored and goes out once after the next sign-in; a case in a real browser holds this.
- **Tried in a real browser, both pages:** the console stays with its words; the older page stays while typed text is on it and still holds that text; without typed text, or after a reload, it goes to the code.
- **Limit, the older dashboard:** while typed text is on it, the page is covered and not emptied, as before this change. What it had shown stays under the cover until the page is left or loaded again. The console clears what it showed.
- **Limit:** the phone approves twice, once for documents and once for the dashboard, and both screens say so.
- **Limit:** where the browser cannot keep a note for the tab, the page does not move on by itself and offers a button beside the PIN.

### Constitution check

The check was completed on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Only a phone and a face.** On the phone’s own browser the PIN page stays for now. The app of today opens a document by a link, but no request for the dashboard; a button there would lead nowhere. The way with Face ID on the phone itself needs a new version of the app and is agreed as the next change. This change removes the PIN from the way on every new computer.
- **A team.** The link is the one that exists: the computer sees the documents that the person who scanned may see, by role and share, also for a member. The dashboard is approved by the owner alone. The record says both now.
- **Proof through the real surface.** The record claims a real browser and real server code with a stand-in for the phone. The walk with the real app needs the installed version; it is named under what is measured, is made on the day of the installation, and starts at the dashboard address on a computer that was never linked.

### Framework generality

The dashboard of an agent asked for the PIN on every computer that was not linked yet. The way with the phone existed, but only for someone who had first opened a document there.

## Member: The note on an uncertain delivery is written by code

- **Harm:** seen between 26 November and 26 December 2026: after an uncertain delivery a model was asked for a diagnosis. It was given only the id of the message and a reason code, so it could not know more than the code. 275 of these calls ran out of time and 13 failed in another way. Nothing decides on the answer.
- **Smallest change:** the question to the model goes. One sentence written by code takes its place in the same field. The entries of the question in the registers go with it, and the design is corrected in the same commit.
- **Left out on purpose:** when a delivery counts as uncertain, that it is never sent again on a guess, the notices to people and sessions, the audit record with its fields, and the notes that models wrote earlier.

### Summary of the change

One model question less, one sentence by code. Tier 1, the lightest of the review levels: nothing decided on the answer, no delivery is treated differently, and going back undoes it.

### Decision-point inventory

None is added. The rule stays: only a receipt from Telegram settles an uncertain delivery.

### 1. Over-block

Nothing is blocked.

### 2. Under-block

No uncertain delivery is released by this. The only thing that can settle one is still a receipt from Telegram.

### 3. Level-of-abstraction fit

Simplest sound route: the reason is known where the delivery is recorded, so the sentence is written there; no other part has to know it.

### Framework generality

The change is in the server. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The lifeline and the server close the note through the same step. Notes that are still open from before the update are closed with the new sentence.

### 6. External surfaces

The note in the audit record of a message reads differently. The cost page has no new calls under Telegram origin recovery.

### 7. Multi-machine posture

Each machine writes the note for the deliveries it made itself, as before. Nothing new is sent to another machine.

### 8. Rollback cost

Go back to the earlier version. The field and the record are the same; the notes written in between stay readable.

### Conclusion

What is known about an uncertain delivery is written down at once and without a guess. The missing supervisor of this recovery is named in the design as an open duty and is not hidden behind a model call any more. Counted in the call record between 26 November and 26 December 2026: 275 calls ran out of time and 13 failed in another way. What the model was given was read in the source: the id of the message and the reason code.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or loop is added. One question to a model is removed.

### Evidence pointers

tests/unit/telegram-origin/origin-service.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/parser-contract-classification-ratchet.test.ts. Counted in the call record between 26 November and 26 December 2026: 275 calls ran out of time and 13 failed in another way. What the model was given was read in the source: the id of the message and the reason code.

### Seen before

- **Searched:** every place that starts the note, every reason it can carry, everything that reads the note, the registers of model questions, the design, the tests and open pull requests.
- **Found:** the only reader is the audit record of one message, which somebody has to look up by its id. No code decides on it.
- **Found in the design:** it called this question supervision. It was not: a supervisor would have to see evidence. The design now says so.
- **Reused:** the field, the record and the step that closes the note. No new store, timer or message.
- **Honest limits:** the critical recovery of Telegram deliveries has no Tier 1 supervisor. That duty is not met by this change and was not met before it; it stays open and is tracked apart. In the cost view, older rows of this question now count under "other".
- **Found by the reader and repaired:** a first form had its own sentence for each reason, and some of them were not true in every case. One sentence that is true for all of them replaced the list.

### Constitution check

One completed run, 113 standards, one possible point, answered.

- **Critical recovery without a supervisor?** That is so, and it was so before. The question that is removed was given an id and a reason code and no evidence, so it could not supervise anything. The change does not claim an exception from the standard. The design now says in the same commit that the duty is open, and it is tracked apart from this change. Until a supervisor exists, its absence allows nothing: an uncertain delivery stays held as unknown, and a test shows it

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 26 December 2026.

**Verdict:** PASS on the code, after one round of repairs

**Found in reading and repaired:** the first form had one sentence for each reason, and some were not true in every case: two spoke of a browser where none was used, one said the message had been sent although that is also recorded for a failed one, and the most common reason also stands for rows without any. One sentence that is true for every reason took their place, with the reason beside it.

**Looked at and accepted:** no code decides on the note; it still closes as complete; the lifeline uses the same step; no second model call is left; the register entries go together; older cost rows count under "other", and the label on the cost page stays for them.

Tier 1. Runtime file: src/commands/server.ts, src/core/componentCategories.ts, src/data/llmBenchCoverage.ts, src/data/provenanceCoverage.ts, src/messaging/telegram-origin/UnknownDeliveryReason.ts. Test file: tests/unit/telegram-origin/origin-service.test.ts, tests/unit/llm-bench-coverage-ratchet.test.ts, tests/unit/parser-contract-classification-ratchet.test.ts.

- **Harm removed.** Seen between 26 November and 26 December 2026: after an uncertain delivery a model was asked for a diagnosis. It was given only the id of the message and a reason code, so it could not know more than the code. 275 of these calls ran out of time and 13 failed in another way. Nothing decides on the answer.
- **Smallest change.** The question to the model goes. One sentence written by code takes its place in the same field. The entries of the question in the registers go with it, and the design is corrected in the same commit.
- **Left out on purpose.** When a delivery counts as uncertain, that it is never sent again on a guess, the notices to people and sessions, the audit record with its fields, and the notes that models wrote earlier.
- **Over-block and under-block.** Over-block: nothing is blocked. Under-block: nothing is let through; an uncertain delivery stays held as unknown, with or without the note.
- **Failure.** Writing the sentence cannot run out of time. If the store refuses to close the note, it is tried again later, as before.
- **Does the server wait?** None. A question that could take many seconds is gone.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the note for the deliveries it made itself, as before. Nothing new is sent to another machine.
- **External surfaces.** The note in the audit record of a message reads differently. The cost page has no new calls under Telegram origin recovery.
- **Rollback.** Go back to the earlier version. The field and the record are the same; the notes written in between stay readable.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that starts the note, every reason it can carry, everything that reads the note, the registers of model questions, the design, the tests and open pull requests.
- **Found:** the only reader is the audit record of one message, which somebody has to look up by its id. No code decides on it.
- **Found in the design:** it called this question supervision. It was not: a supervisor would have to see evidence. The design now says so.
- **Reused:** the field, the record and the step that closes the note. No new store, timer or message.
- **Honest limits:** the critical recovery of Telegram deliveries has no Tier 1 supervisor. That duty is not met by this change and was not met before it; it stays open and is tracked apart. In the cost view, older rows of this question now count under "other".
- **Found by the reader and repaired:** a first form had its own sentence for each reason, and some of them were not true in every case. One sentence that is true for all of them replaced the list.

### Constitution check

One completed run, 113 standards, one possible point, answered.

- **Critical recovery without a supervisor?** That is so, and it was so before. The question that is removed was given an id and a reason code and no evidence, so it could not supervise anything. The change does not claim an exception from the standard. The design now says in the same commit that the duty is open, and it is tracked apart from this change. Until a supervisor exists, its absence allows nothing: an uncertain delivery stays held as unknown, and a test shows it

### Framework generality

The change is in the server. It is the same for sessions of claude-code, codex-cli, gemini-cli and every other framework.
