# Side-Effects Review — Group: long answers travel packed, and the words for linking a computer name the real buttons

**Version / slug:** `group-packed-answers-and-linking-words`

**Change class:** correction — corrects: observed: in December 2026 a machine on a slow mobile line was kept busy by answers that travelled unpacked, and the page for linking a computer named a button that recent versions of the iPhone app no longer show — surface: finished JSON answers of the server, and the words for linking a computer with the iPhone

1. **Harm, one per member:** (1) The machines of one agent ask each other for news all day long, and every answer travelled word for word. On a slow or metered line these answers used up what the person needed for their own work. (2) A person who links a computer with the iPhone was told to tap a button that recent versions of the app no longer show. The page also did not name the separate button that links documents only.
2. **Smallest change:** (1) When a finished JSON answer has 1 KB or more and the asker says that it accepts packed answers, the answer is packed before it is sent. The program of the asker unpacks it by itself. LIVE: on with the installation. (2) The words name the button for the approval as the phone shows it, explain the older switch, and keep the choice of documents only separate. LIVE: on with the installation.
3. **Left out:** (1) Stays as it is: streams of events, files, downloads, pictures, small answers, error answers and answers whose mark names exact bytes. What the machines ask each other, and how often, is not changed here. (2) Stays as it is: the way of linking, the codes, the pages and what an approval allows.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Long answers of the server are packed small before they travel | group-packed-answers-and-linking-words.md | upgrades/side-effects/packed-answers-and-linking-words.eli16.md |
| The page that links a computer names the buttons that the iPhone app really shows | group-packed-answers-and-linking-words.md | upgrades/side-effects/packed-answers-and-linking-words.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one packs long answers before they travel, and one names the buttons that the iPhone app really shows, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the packed answers a revert does. For the words a revert does.

## Side-effects questions

1. **Over-block:** None for the packed answers; nothing is refused. None for the words; nothing is refused.
2. **Under-block:** Programs that ask without naming gzip get plain answers as before. The words cover the builds 151 and 152 of the iPhone app; another version can show other words.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The step decides nothing; it sees only the finished answer. The words decide nothing; the approval in the app stays the only authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. An answer counts as sent from the moment it is given, so no second one follows while it is packed; behind a hanging disk the plain answer goes out after one second. The person checks the computer and chooses what it may open, as before; the permissions on the phone and the limits for documents still apply.
6. **External surfaces:** None that a person sees; answers arrive sooner on a slow line; The words on the document page and on the page for linking a computer.
7. **Multi-machine posture:** Every machine packs its own answers; an older one keeps sending plain answers and reads packed ones. Every machine serves the same page.
8. **Rollback cost:** revert the commit, or one member's files. Every answer travels unpacked again. Nothing has to be cleaned up. The old words return. Nothing is stored.

## Framework generality

The step sits in the server, below everything that a session, a page or an app asks for. The words are the same whatever engine is chosen.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The packed answers, on 28 December 2026: exactly the one planned case fails without the change, and all pass with it.
- The words for linking, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. The document page and the page for linking a computer show other words, at the same place.

## 6c. Delight the user

A slow line stays free for the person, and nobody looks for a button that is not there.

The pictures come from a real browser with invented content.

The guide that the camera opens, 390 points wide:

- Before: upgrades/side-effects/shots/computer-link-words/before-camera-390.png
- After: upgrades/side-effects/shots/computer-link-words/after-camera-390.png

The guide that the camera opens, 1280 points wide:

- Before: upgrades/side-effects/shots/computer-link-words/before-camera-1280.png
- After: upgrades/side-effects/shots/computer-link-words/after-camera-1280.png

The page that opens the dashboard with the phone, 390 points wide:

- Before: upgrades/side-effects/shots/computer-link-words/before-computer-390.png
- After: upgrades/side-effects/shots/computer-link-words/after-computer-390.png

The page that opens the dashboard with the phone, 1280 points wide:

- Before: upgrades/side-effects/shots/computer-link-words/before-computer-1280.png
- After: upgrades/side-effects/shots/computer-link-words/after-computer-1280.png

The page that links a computer for a document, 390 points wide:

- Before: upgrades/side-effects/shots/computer-link-words/before-document-390.png
- After: upgrades/side-effects/shots/computer-link-words/after-document-390.png

The page that links a computer for a document, 1280 points wide:

- Before: upgrades/side-effects/shots/computer-link-words/before-document-1280.png
- After: upgrades/side-effects/shots/computer-link-words/after-document-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No timer and no new question between machines. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** No step packed an answer, and no new package is used. The page named a button that recent versions of the app no longer show.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the packed answers; one run for the words), every run completed; every point is answered in the member's record: One completed run for the packed answers on 28 December 2026, five points, one changed the code and all are answered in its record, One completed run for the words on 28 December 2026, two points, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/computer-link-words/before-camera-390.png, upgrades/side-effects/shots/computer-link-words/after-camera-390.png, upgrades/side-effects/shots/computer-link-words/before-camera-1280.png, upgrades/side-effects/shots/computer-link-words/after-camera-1280.png, upgrades/side-effects/shots/computer-link-words/before-computer-390.png, upgrades/side-effects/shots/computer-link-words/after-computer-390.png, upgrades/side-effects/shots/computer-link-words/before-computer-1280.png, upgrades/side-effects/shots/computer-link-words/after-computer-1280.png, upgrades/side-effects/shots/computer-link-words/before-document-390.png, upgrades/side-effects/shots/computer-link-words/after-document-390.png, upgrades/side-effects/shots/computer-link-words/before-document-1280.png, upgrades/side-effects/shots/computer-link-words/after-document-1280.png. The camera guide named Link for 30 days before; now all three pages name the approval with Face ID, the older switch and Link documents only. The words fit at both widths; on the narrow pages the steps continue below the first screen.

## Member: Large answers between the machines of one agent travel packed

- **Harm:** The machines of one agent ask each other for news all day long. Every answer travelled word for word, although most of it repeats itself. On a slow or metered line these answers used up what the person needed for their own work, and everything else on that line became slow.
- **Smallest change:** When the server has finished a JSON answer of 1 KB or more, and the asker says that it accepts packed answers, the answer is packed before it is sent. The asker's program unpacks it by itself and reads the same words.
- **Left out on purpose:** Streams of events, files, downloads, pictures and answers that are packed already stay as they are. So do small answers, error answers, and answers whose mark names exact bytes. An asker that does not accept packed answers gets the same bytes as before. What the machines ask each other, and how often, is not changed here.

### Summary of the change

packedJsonAnswers replaces res.end for each request. It passes everything on unless a finished 2xx JSON body of at least 1 KB arrives at once. Then it sets Vary, asks req.acceptsEncodings, packs with zlib.gzip at the quickest level in one piece, and sends with the status and headers of the moment the answer was given.

### Decision-point inventory

Who gets a packed answer? Only who asks for gzip. What if the server's own time limit runs out while an answer is packed? The answer counts as sent from the moment it is given, so no second one follows. Does a signature still fit? Yes: it stands inside the JSON and is checked after unpacking.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

Programs that ask without naming gzip get plain answers as before. Bodies that a machine sends with its question are not packed.

### 3. Level-of-abstraction fit

Simplest sound route: The server's outermost step, so that no route has to think of it, and no route is changed.

### Framework generality

The same for every framework. The change sits in the server, below everything that a session, a page or an app asks for.

### 4. Signal and authority

No decision about people or rights is touched. The step sees only the finished answer. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The guard against a second answer and the time limit ask whether an answer has been sent; during packing they hear yes, and a late handler cannot reach the connection, as after any sent answer. The record of route times ends when the answer has really left. The listener for the home network reads the reason in error answers, so these stay plain.

### 6. External surfaces

None that a person sees. Answers arrive sooner on a slow line.

### 7. Multi-machine posture

Every machine packs its own answers. A machine with an older version keeps sending plain answers, and it reads packed ones, because its program already unpacks by itself. Both directions were tried with an older and a newer server.

### 8. Rollback cost

Reverting sends every answer unpacked again. Nothing has to be cleaned up.

### Conclusion

The same answers reach the same askers, in far fewer bytes. To be looked at after the installation: how much two machines send each other in an hour, measured with the same tool before and after, and how many questions they asked in that hour.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored.

### Evidence pointers

tests/unit/packed-json-answers.test.ts, tests/e2e/route-start-record-alive.test.ts. To be looked at after the installation: how much two machines send each other in an hour, measured with the same tool before and after, and how many questions they asked in that hour.

### Seen before

- **Searched:** every place that replaces the end of an answer, reads its length, asks whether it has been sent, or passes it on; every signed answer between machines; the programs that ask without unpacking.\n- **Reused:** the packing that comes with Node, and Express's own reading of what an asker accepts. No new package.\n- **Not used:** packing on the main thread. It would hold up every other request.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; one led to a change in the code, all are answered here.

- **Verify the state, not its symbol.** Right in one case, and changed: packing uses the same few threads as file access, so behind a hanging disk a packed answer would never have left. Now the plain answer goes out after one second at the latest. That an answer counts as given while it is packed is meant: it keeps a time limit or a late handler from answering a second time.
- **Bounded blast radius.** Node packs at most four answers at the same moment, because it has that many threads for it, and the packed result is taken in pieces of at most 1 MB. The plain answer was in memory before, too.
- **Judgment within floors.** The limit of 1 KB follows the network: an answer below that fits into one packet anyway, and packing would only cost time.
- **Observability.** The look after the installation counts data per hour and also the number of questions, with the same tool as before, so that a quiet hour is not taken for a gain. The size of single answers was measured beforehand.
- **No deferrals.** The effect on one answer is measured and stands in the evidence. The look at a whole hour has an owner and stands on their list outside this record.

### Second-pass review

**Reviewer:** Machine Stewardship, a session that did not write the change, read the whole code on 28 December 2026.

**Verdict:** CODE PASS on 28 December 2026 on head 0fc4879617153223cb61f441c76e3fc3e120b22b.

1. A late call that starts, writes or flushes the head of an answer while it is packed would have ended the server. Repaired before the pass: such a call fails at its caller or does nothing, as after any sent answer, and what another step had placed on the answer is put back. Tried in six cases, no uncaught error. Checked.
2. No place passes the mark of a packed answer on to somebody else. Checked.
3. The places that read the length of an answer use it only as an upper limit and count the unpacked bytes themselves. Checked.
4. Answers with a strong ETag, questions for the head only, empty answers, streams, and an asker that hangs up behave as before. Checked.
5. Behind a hanging disk the plain answer goes out after one second, once, and a packing that ends later is dropped. Checked.

Tier 1. Runtime file: src/server/packedJsonAnswers.ts, src/server/AgentServer.ts. Test file: tests/unit/packed-json-answers.test.ts, tests/e2e/route-start-record-alive.test.ts.

- **Harm removed.** The machines of one agent ask each other for news all day long. Every answer travelled word for word, although most of it repeats itself. On a slow or metered line these answers used up what the person needed for their own work, and everything else on that line became slow.
- **Smallest change.** When the server has finished a JSON answer of 1 KB or more, and the asker says that it accepts packed answers, the answer is packed before it is sent. The asker's program unpacks it by itself and reads the same words.
- **Left out on purpose.** Streams of events, files, downloads, pictures and answers that are packed already stay as they are. So do small answers, error answers, and answers whose mark names exact bytes. An asker that does not accept packed answers gets the same bytes as before. What the machines ask each other, and how often, is not changed here.
- **Over-block and under-block.** Whether a finished JSON answer is packed before it is sent.
- **Failure.** If packing fails or takes longer than one second, the plain answer is sent. If the asker hangs up while its answer is packed, nothing is sent and nothing stays open.
- **Does the server wait?** For a very large answer on the same computer about ten milliseconds, on another thread. The main thread needs the same time as before: the middle of sixty answers of 3.4 MB, sent in turn with the old way, was 18.4 against 18.2 milliseconds on Node 22, and 19.9 against 19.9 on Node 24.
- **Layer and authority.** No decision about people or rights is touched. The step sees only the finished answer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine packs its own answers. A machine with an older version keeps sending plain answers, and it reads packed ones, because its program already unpacks by itself. Both directions were tried with an older and a newer server.
- **External surfaces.** None that a person sees. Answers arrive sooner on a slow line.
- **Rollback.** Reverting sends every answer unpacked again. Nothing has to be cleaned up.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that replaces the end of an answer, reads its length, asks whether it has been sent, or passes it on; every signed answer between machines; the programs that ask without unpacking.\n- **Reused:** the packing that comes with Node, and Express's own reading of what an asker accepts. No new package.\n- **Not used:** packing on the main thread. It would hold up every other request.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; one led to a change in the code, all are answered here.

- **Verify the state, not its symbol.** Right in one case, and changed: packing uses the same few threads as file access, so behind a hanging disk a packed answer would never have left. Now the plain answer goes out after one second at the latest. That an answer counts as given while it is packed is meant: it keeps a time limit or a late handler from answering a second time.
- **Bounded blast radius.** Node packs at most four answers at the same moment, because it has that many threads for it, and the packed result is taken in pieces of at most 1 MB. The plain answer was in memory before, too.
- **Judgment within floors.** The limit of 1 KB follows the network: an answer below that fits into one packet anyway, and packing would only cost time.
- **Observability.** The look after the installation counts data per hour and also the number of questions, with the same tool as before, so that a quiet hour is not taken for a gain. The size of single answers was measured beforehand.
- **No deferrals.** The effect on one answer is measured and stands in the evidence. The look at a whole hour has an owner and stands on their list outside this record.

### Framework generality

The same for every framework. The change sits in the server, below everything that a session, a page or an app asks for.

## Member: The words for linking a computer name the real buttons of the iPhone app

- **Harm:** The camera guide named a button that recent iPhone builds no longer show. The linking page did not identify the separate documents-only button.
- **Smallest change:** Name the approval button shown on the phone, explain the older switch and keep the documents-only choice separate.
- **Left out on purpose:** The instructions cover the labels in iPhone builds 151 and 152. A different version can show different words.

### Summary of the change

The camera guide named a button that recent iPhone builds no longer show. The linking page did not identify the separate documents-only button. Name the approval button shown on the phone, explain the older switch and keep the documents-only choice separate.

### Decision-point inventory

Name the approval button shown on the phone, explain the older switch and keep the documents-only choice separate. The change affects the words displayed in the browser. It sends no new requests.

### 1. Over-block

The instructions cover the labels in iPhone builds 151 and 152. A different version can show different words.

### 2. Under-block

If the codes differ, stop. The phone still controls approval and shows when access ends.

### 3. Level-of-abstraction fit

Simplest sound route: Only the approval instructions and their wording tests change.

### Framework generality

All engines serve the same linking instructions.

### 4. Signal and authority

The approval and the access limits stay with the phone. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The phone still chooses the scope and confirms the comparison.

### 6. External surfaces

The computer linking instructions and the page shown when the camera opens a link outside the app.

### 6b. Operator-surface quality

The browser showed the document guide, the dashboard guide and the camera instructions at 390 by 844 and 1280 by 728. The current approval label, the older switch and the separate documents-only choice fit without horizontal scrolling. On the narrow document page the comparison codes and numbered steps continue below the first screen.

### 6c. Delight the user

The pictures use a local browser with invented responses after a simulated scan. The codes are disposable examples. No phone was paired. The same pages also passed with the separate same-phone change included. These full-page pictures use the default text size.

Before: upgrades/side-effects/shots/computer-link-words/before-document-390.png

After: upgrades/side-effects/shots/computer-link-words/after-document-390.png

Before: upgrades/side-effects/shots/computer-link-words/before-document-1280.png

After: upgrades/side-effects/shots/computer-link-words/after-document-1280.png

Before: upgrades/side-effects/shots/computer-link-words/before-computer-390.png

After: upgrades/side-effects/shots/computer-link-words/after-computer-390.png

Before: upgrades/side-effects/shots/computer-link-words/before-computer-1280.png

After: upgrades/side-effects/shots/computer-link-words/after-computer-1280.png

Before: upgrades/side-effects/shots/computer-link-words/before-camera-390.png

After: upgrades/side-effects/shots/computer-link-words/after-camera-390.png

Before: upgrades/side-effects/shots/computer-link-words/before-camera-1280.png

After: upgrades/side-effects/shots/computer-link-words/after-camera-1280.png

### 7. Multi-machine posture

The change affects the words displayed in the browser. It sends no new requests.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The guide grants no access. The wording test checks the last step and the camera guide against the approval labels. The code comparison and access limits stay in place.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Keep both sets of instructions covered by one wording test.

### Evidence pointers

tests/unit/documents-link-words.test.ts. The wording test checks the last step and the camera guide against the approval labels. The code comparison and access limits stay in place.

### Seen before

- **Searched:** The iPhone approval screens and both browser guides.
- **Found:** The camera page still named an older control.
- **Reused:** The existing numbered steps and the same labels as the app.

### Constitution check

The review checked 113 standards and raised two questions.

**120. Who decides.** The person chooses the access to grant and checks that the phone names the computer in front of them. The agent cannot see both physical screens or make that decision for them. The three instructions describe alternative screens. The person follows only the one that matches their phone and approves once. The existing software prepares the request and finishes the link.

**123. Team access.** An eligible phone can link documents for its own person. Owners and members retain their existing document rights. A guest gets read access only. Only an eligible owner phone can approve the broader choice that includes the dashboard and chats. The guide changes no roles, sharing permissions, approval checks or expiry rules.

### Second-pass review

**Reviewer:** Ladder Operations.

**Verdict:** PASS on the code. Another session approved this code on 28 December 2026. The reviewer checked the five labels in iPhone build 153. The author compared the guide with the source of builds 151 and 152. These checks do not establish which build a person has installed.

The separate same-phone flow returns before the scan instructions. Both revisions of the related change merged into the same tree.

The browser showed the document guide, the dashboard guide and the camera instructions at 390 by 844 and 1280 by 728. The current approval label, the older switch and the separate documents-only choice fit without horizontal scrolling. On the narrow document page the comparison codes and numbered steps continue below the first screen.

The pictures use a local browser with invented responses after a simulated scan. The codes are disposable examples. No phone was paired. The same pages also passed with the separate same-phone change included. These full-page pictures use the default text size.

Before: upgrades/side-effects/shots/computer-link-words/before-document-390.png

After: upgrades/side-effects/shots/computer-link-words/after-document-390.png

Before: upgrades/side-effects/shots/computer-link-words/before-document-1280.png

After: upgrades/side-effects/shots/computer-link-words/after-document-1280.png

Before: upgrades/side-effects/shots/computer-link-words/before-computer-390.png

After: upgrades/side-effects/shots/computer-link-words/after-computer-390.png

Before: upgrades/side-effects/shots/computer-link-words/before-computer-1280.png

After: upgrades/side-effects/shots/computer-link-words/after-computer-1280.png

Before: upgrades/side-effects/shots/computer-link-words/before-camera-390.png

After: upgrades/side-effects/shots/computer-link-words/after-camera-390.png

Before: upgrades/side-effects/shots/computer-link-words/before-camera-1280.png

After: upgrades/side-effects/shots/computer-link-words/after-camera-1280.png

Tier 1. Runtime file: dashboard/docs/doc-page-model.js, site/src/lib/computer-link-fallback.html. Test file: tests/unit/documents-link-words.test.ts.

- **Harm removed.** The camera guide named a button that recent iPhone builds no longer show. The linking page did not identify the separate documents-only button.
- **Smallest change.** Name the approval button shown on the phone, explain the older switch and keep the documents-only choice separate.
- **Left out on purpose.** The instructions cover the labels in iPhone builds 151 and 152. A different version can show different words.
- **Over-block and under-block.** The instructions cover the labels in iPhone builds 151 and 152. A different version can show different words.
- **Failure.** If the codes differ, stop. The phone still controls approval and shows when access ends.
- **Does the server wait?** The words appear in the existing steps without another request.
- **Layer and authority.** The approval and the access limits stay with the phone. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The change affects the words displayed in the browser. It sends no new requests.
- **External surfaces.** The computer linking instructions and the page shown when the camera opens a link outside the app.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After installation read the instructions at phone and desktop widths without linking a real device.

### Seen before

- **Searched:** The iPhone approval screens and both browser guides.
- **Found:** The camera page still named an older control.
- **Reused:** The existing numbered steps and the same labels as the app.

### Constitution check

The review checked 113 standards and raised two questions.

**120. Who decides.** The person chooses the access to grant and checks that the phone names the computer in front of them. The agent cannot see both physical screens or make that decision for them. The three instructions describe alternative screens. The person follows only the one that matches their phone and approves once. The existing software prepares the request and finishes the link.

**123. Team access.** An eligible phone can link documents for its own person. Owners and members retain their existing document rights. A guest gets read access only. Only an eligible owner phone can approve the broader choice that includes the dashboard and chats. The guide changes no roles, sharing permissions, approval checks or expiry rules.

### Framework generality

All engines serve the same linking instructions.
