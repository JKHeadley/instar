# Side-Effects Review — Group: A promise can take a later message, and a document names all its conversations

**Version / slug:** `group-later-messages-and-all-conversations`

**Change class:** correction — corrects: observed: On 31 December 2026 the review of requests kept reporting a request as not recorded although an open promise already covered it.; A document that was worked on in several conversations named only its main one, as plain text, and the other conversations did not list it. — surface: the change of an open promise and the internal letter about stuck requests and the header of the document page and the list of documents of a conversation

1. **Harm, one per member:** (1) When somebody wrote twice about the same thing, the second message was reported as forgotten again and again. The only way out was a second promise, and with it a second card for the same wish. (2) From the page of a document the owner could not reach any conversation with a tap, and somebody in the second conversation did not find the document there.
2. **Smallest change:** (1) An open promise takes one more message in the field answersMessageId. The server looks the message up first, and the review then counts the promise for that request too. (2) The place is already in every stored version. It is read from there, and the page and the list show it. Exact addresses of known conversations in a saved text become links of the kind that already exists.
3. **Left out:** (1) Nothing is joined because the words look alike. A message that was added cannot be taken off by itself. The way out is to withdraw the promise and make the right one. A finished promise takes none. (2) Who may read a document, the form of the stored rows, links set or removed by hand, and where comments are sent stay as they are. An address in an older text becomes a link at its next save.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An open promise can be given the message it answers afterwards | group-later-messages-and-all-conversations.md | upgrades/side-effects/later-messages-and-all-conversations.eli16.md |
| A document leads to every conversation it was worked on in | group-later-messages-and-all-conversations.md | upgrades/side-effects/later-messages-and-all-conversations.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both join what already belongs together: a second message and the promise it is about, and a document and the other conversations it was worked on in, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the later message no setting is added. For the document links no setting is added.

## Side-effects questions

1. **Over-block:** A real message can be refused when the server can no longer look it up. On a computer that does not know a conversation the page says a conversation instead of its name.
2. **Under-block:** A real message of the same person about something else can be added by mistake. An address in another form does not become a link.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The link gives no permission, and it cannot close, approve or start anything. A link gives nobody a right. A name that somebody may not see is left out without a hint. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The check that a message exists, and who wrote it, is the one used when a promise is made. A link that somebody removed by hand does not come back.
6. **External surfaces:** One more field when a promise is changed, one more list in the promise, and two sentences in the internal letter about stuck requests. No page and no message to a person changes; The header of the document page, the documents listed for a conversation in the app and for a starting session, and the answers about links.
7. **Multi-machine posture:** The computer that owns the promise checks the message and writes. The list travels with the promise. An owner with an older version is reported as not applied. The place comes with the stored versions, which the computers of one agent already exchange, so each works out the same links.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the list stays in the stored promises and nothing reads it. After a revert the links from versions are gone at once, because they were never stored. Links from addresses stay as ordinary links.

## Framework generality

The server keeps promises and checks messages itself, so it is the same for every engine. The page and the list belong to the server of the agent and are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the eleven planned cases of 197 fail. With it all 28384 cases of the 949 named files pass.
- Without the change exactly the twelve planned cases of 95 fail. With it all 23628 cases of the 359 named files pass, and six cases that main itself switches off did not run.

## 6b. Operator-surface quality

No page changes for the later message. A long list shows five names and a small button for the rest.

## 6c. Delight the user

One wish keeps one card, and a document leads back to every conversation behind it.

The pictures come from a real browser with invented content.

The header of a document that was worked on in several conversations, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/other-conversations/before-390.png
- After: upgrades/side-effects/shots/other-conversations/after-390.png

- Before: upgrades/side-effects/shots/other-conversations/before-1280.png
- After: upgrades/side-effects/shots/other-conversations/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. One message is added for each call. A list ends at one hundred, which only cuts off a damaged one. The links are worked out while a document is read. One save checks at most fifty addresses, as before.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - An open promise can be given the message it answers afterwards: 2026-12-31 #5775 "A delivered promise asks whether the whole request is done"; 2026-12-26 #5379 "An old promise comes back to its owner, and none is given up without a look"; 2026-12-28 #5605 "A promise somebody was told about is never given up by the review".
  - A document leads to every conversation it was worked on in: 2026-12-27 #5424 "The sign-in page of the dashboard can be opened with the phone"; 2026-12-27 #5518 "Saving a document adds links to the documents it mentions"; 2026-12-26 #5402 "The request check sees a document our reply links to".
- **Differs:** The reviews already joined a promise and a request by the message, but only by the one named when the promise was made. The place was stored with each version, but nothing showed it.

## Constitution check

Checked for each change by 1 January 2027 (one check for the later message; one check for the document links), every run completed; every point is answered in the member's record: One completed check for the later message, its points are answered in the record, One completed check of the last text of the document links, its points are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/other-conversations/before-390.png, upgrades/side-effects/shots/other-conversations/after-390.png, upgrades/side-effects/shots/other-conversations/before-1280.png, upgrades/side-effects/shots/other-conversations/after-1280.png. Before, the page names one conversation as plain text. After, that name is a link, and a second line Also in names five more, with and 2 more behind them. At 390 points the line wraps to two rows and nothing is cut off. The garden names are made up.

## Member: An open promise can be given the message it answers afterwards

- **Harm:** the review joins a promise to a request only through the message that was named when the promise was made. If that was forgotten, or if a person sent a second message about the same thing, the request is reported as not recorded again and again. The only way out was a second promise, and a second promise opens a second work card for the same wish, which only the person can take away.
- **Smallest change:** an open promise takes one more message with PATCH and the field answersMessageId. The server looks the message up first. The review then counts the promise for that request too.
- **Left out on purpose:** Nothing is joined because the words look alike. A message that was added cannot be taken off by itself: the way out is to withdraw the promise and make the right one. A finished promise takes none. No card is made, no person gets a message, and the message named when the promise was made stays as it is.

### Summary of the change

CommitmentMutation.ts checks the message and adds it, for local and forwarded changes alike. routes.ts takes the field and refuses it beside other fields. CommitmentsSync.ts keeps only whole and different message ids in the copy on another machine. IntentReview.ts joins promises by the list, and for messages from the app it finds the matching event of the same conversation. PromiseReview.ts treats such a promise like one a person asked for. runtime.ts connects the app store. The awareness note tells an agent when to use it.

### Decision-point inventory

Does this message exist, did a person write it, is it the same person, and is it in the conversation of the promise? These are lookups in the message store. Whether the promise answers the message is the decision of the agent that sends the request.

### 1. Over-block

The gate looks back 30 days in Telegram, so an older message is refused. So is a forwarded message, because its words may be somebody else’s, and a message that is too long for the gate or looks as if it holds a password or a key. In these cases everything stays as it was before this change.

### 2. Under-block

The server checks that the message is real, whose it is and where it was written. It cannot check whether the promise really answers it. A wrong link keeps the promise open longer and hides the request from the report until the promise ends. It never marks a request as done. A link cannot be taken off yet. The way out is to withdraw the promise with its reason and make the right one.

### 3. Level-of-abstraction fit

Simplest sound route: The link belongs on the promise, because the promise travels between machines and both reviews already read it. The check sits in the one writer of promises, so a local and a forwarded change follow the same rule.

### Framework generality

The server keeps promises and checks messages itself, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new authority. The link gives no permission, and it cannot close, approve or start anything. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call.

### 5. Interactions

A request whose promise is still open does not count as done. With the added link this now also holds for messages from the app, so a request that looked finished can come back as open after the installation. The review of promises no longer gives up such a promise without the person’s word, and a second new day needs the reason and the name of who it waits for.

### 6. External surfaces

One more field in PATCH /commitments/:id, one more list in the promise, and two sentences in the internal letter about stuck requests. No page and no message to a person changes.

### 7. Multi-machine posture

The machine that owns the promise checks the message and writes. The list travels with the promise to the other machines. An owner with an older version does not know the field. Then the answer says that it was not applied, and never that it was done.

### 8. Rollback cost

Revert the commit. The list stays in the stored promises and nothing reads it. The requests are then reported as before.

### Conclusion

One wish keeps one promise and one card, also when the person writes about it more than once. The eleven planned cases show it before the merge. After the installation the session that ordered it gives two open promises their message. The next report must no longer name those requests, and the number of cards must be the same as before. It also counts how often a link is refused.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each link is written once. A repeated request changes nothing. The list ends with the promise.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts, tests/unit/PromiseReview-giving-up.test.ts, tests/unit/CommitmentsSync.test.ts, tests/unit/commitments-patch-route.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/integration/commitments-deliver-same-origin.test.ts, tests/e2e/agent-work-cards-alive.test.ts. The eleven planned cases show it before the merge. After the installation the session that ordered it gives two open promises their message. The next report must no longer name those requests, and the number of cards must be the same as before. It also counts how often a link is refused.

### Seen before

- **Searched:** the review of requests, the review of promises, the promise store and its copies on other machines, the gate that checks a message before a card is made, earlier changes and open pull requests.
- **Found:** the gate already checks whether a message exists, who wrote it and in which conversation. The review already joins promises by message.
- **Used again:** that gate, that join, the one writer of promises, and the existing way to a promise that lives on another machine.
- **Not a repeat:** eleven planned cases fail without the change.

### Constitution check

One completed run on 1 January 2027 at 02:52 Pacific, 113 standards, seven possible points, all answered.

- **May a promise end at ten messages (Judgment Within Floors)?** Changed: only a cut for damaged lists remains. The first version refused the eleventh message, and that would have forced the second promise this change avoids. The list now ends at one hundred. The writer and the copy on another machine share that one number, so a copy never drops what was accepted.
- **Why are older messages, long messages and messages that look like a password refused (three points)?** These refusals are not new. Every promise that names its message when it is made passes the same check. This change calls that check and adds no rule of its own. A refused message stays where it is, and the request stays in the report.
- **Why can a wrong link not be taken off?** This is a missing piece and not a decision against it. A wrong link makes a person’s request look covered. The way out that exists today is to withdraw the promise with its reason and make the right one. Taking a single link off gets its own change when the first wrong one is seen.
- **Why does a finished promise take no message?** No change of a finished promise is accepted today, whatever the field. It can be opened again with a reason and then take the message.
- **Why must a second new day name who it waits for?** This is the existing rule for a promise that a person asked for. The name can be the agent itself, so work without an outside party can still get a new day.

### Second-pass review

**Reviewer:** Small Failures read the code, Jobs and Projects read whether it does what was ordered, both by 1 January 2027. Neither wrote any of the code or the cases, and neither ran the tests. Jobs and Projects gave the order and drafted this record.

**Verdict:** PASS

1. The message is checked by the same gate that checks a message before a card is made. Nothing is written when the check fails.
2. The message named when the promise was made is not touched, so no card can come from a later link.
3. The first version put the event of an app message into the internal letter where the server expects the message. It now names the message, and a case holds that.
4. Small Failures asked for two sentences here. A request whose promise is still open no longer counts as done, so a request that looked finished can come back. And the case data used a real first name, which is now an invented one.
5. The server cannot know whether the promise really answers the message. A wrong link hides the request from the report until the promise ends, and it never marks it as done.
6. The limit of messages on one promise was ten in the first version and is now one hundred. Small Failures read these lines again and kept the verdict. Both sides take the same messages, and a damaged list is cut to its first hundred on the copy.

Tier 1. Runtime file: src/core/CommitmentMutation.ts, src/core/CommitmentsSync.ts, src/intentAlignment/IntentReview.ts, src/intentAlignment/runtime.ts, src/monitoring/CommitmentTracker.ts, src/monitoring/PromiseReview.ts, src/server/routes.ts, src/data/awareness/overdue-promise-follow-through.md. Test file: tests/unit/intent-alignment-review.test.ts, tests/unit/PromiseReview-giving-up.test.ts, tests/unit/CommitmentsSync.test.ts, tests/unit/commitments-patch-route.test.ts, tests/integration/agent-work-cards-routes.test.ts, tests/integration/commitments-deliver-same-origin.test.ts, tests/e2e/agent-work-cards-alive.test.ts.

- **Harm removed.** The review joins a promise to a request only through the message that was named when the promise was made. If that was forgotten, or if a person sent a second message about the same thing, the request is reported as not recorded again and again. The only way out was a second promise, and a second promise opens a second work card for the same wish, which only the person can take away.
- **Smallest change.** An open promise takes one more message with PATCH and the field answersMessageId. The server looks the message up first. The review then counts the promise for that request too.
- **Left out on purpose.** Nothing is joined because the words look alike. A message that was added cannot be taken off by itself: the way out is to withdraw the promise and make the right one. A finished promise takes none. No card is made, no person gets a message, and the message named when the promise was made stays as it is.
- **Over-block and under-block.** Over-block: a real message can be refused when the server can no longer look it up. Under-block: a real message of the same person about something else can be added by mistake.
- **Failure.** If the message cannot be read, the link is refused and nothing is written. If storing fails, the caller gets the error.
- **Does the server wait?** The check reads the local message store of the machine that owns the promise. A promise on another machine is asked there once, as with every other change of a promise today.
- **Layer and authority.** No new authority. The link gives no permission, and it cannot close, approve or start anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that owns the promise checks the message and writes. The list travels with the promise to the other machines. An owner with an older version does not know the field. Then the answer says that it was not applied, and never that it was done.
- **External surfaces.** One more field in PATCH /commitments/:id, one more list in the promise, and two sentences in the internal letter about stuck requests. No page and no message to a person changes.
- **Rollback.** Revert the commit. The list stays in the stored promises and nothing reads it. The requests are then reported as before.
- LIVE: on with the installation.

### Seen before

- **Searched:** the review of requests, the review of promises, the promise store and its copies on other machines, the gate that checks a message before a card is made, earlier changes and open pull requests.
- **Found:** the gate already checks whether a message exists, who wrote it and in which conversation. The review already joins promises by message.
- **Used again:** that gate, that join, the one writer of promises, and the existing way to a promise that lives on another machine.
- **Not a repeat:** eleven planned cases fail without the change.

### Constitution check

One completed run on 1 January 2027 at 02:52 Pacific, 113 standards, seven possible points, all answered.

- **May a promise end at ten messages (Judgment Within Floors)?** Changed: only a cut for damaged lists remains. The first version refused the eleventh message, and that would have forced the second promise this change avoids. The list now ends at one hundred. The writer and the copy on another machine share that one number, so a copy never drops what was accepted.
- **Why are older messages, long messages and messages that look like a password refused (three points)?** These refusals are not new. Every promise that names its message when it is made passes the same check. This change calls that check and adds no rule of its own. A refused message stays where it is, and the request stays in the report.
- **Why can a wrong link not be taken off?** This is a missing piece and not a decision against it. A wrong link makes a person’s request look covered. The way out that exists today is to withdraw the promise with its reason and make the right one. Taking a single link off gets its own change when the first wrong one is seen.
- **Why does a finished promise take no message?** No change of a finished promise is accepted today, whatever the field. It can be opened again with a reason and then take the message.
- **Why must a second new day name who it waits for?** This is the existing rule for a promise that a person asked for. The name can be the agent itself, so work without an outside party can still get a new day.

### Framework generality

The server keeps promises and checks messages itself, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: A document leads to every conversation it was worked on in

- **Harm:** A document has one main conversation. When a session in another conversation wrote a new version, that place was stored with the version but shown nowhere. From the page the owner could not reach any conversation with a tap, and the other conversation did not list the document.
- **Smallest change:** The place is already in every stored version. It is now read from there, and the page and the list show it. Nothing new is stored for it, so documents from before the change show their conversations too. Exact addresses of known conversations in a saved text become links of the kind that already exists.
- **Left out on purpose:** Who may read a document, the form of the stored rows, links that somebody set or removed by hand, the order of the own documents in a list, and where comments are sent. The answers about a document, a list and a version give the identifier of the main conversation as before; only in the data of the page it no longer stands as a field of its own for a member. Whoever may send still gets the address for sending, which contains it. No new page, setting, store or service.

### Summary of the change

foldDocument reads the place of each agent version that the reader may see and compares it with the main conversation of that same version. Any link or removal of the kind “discusses” for that target stops this. listForConversation finds a linked document in the rows first and asks for rights only then; own documents come first. page-data gives the additional conversations after the same check of both ends and ready addresses for the owner only. linkSavedReferences also takes exact addresses of the own dashboard and the own Telegram group, at most 50 checks for one save together with documents. load() in the page runs one read at a time; a newer choice stops the request and takes its place.

### Decision-point inventory

Is this conversation shown to this reader? Decision point: invariant, the same rights as for reading both ends, asked anew at every read. Does a version make a link? Only when its place is one conversation and not the main one at that moment. Is an address in a text one of ours? Only when it is exactly the address that we would write ourselves and the conversation has a name here.

### 1. Over-block

A browser that was let in with the PIN alone no longer sees links to conversations in the existing answers about links, because the PIN is no proof of the owner. A conversation of the app that was removed is no longer a target there. An agent session with the reach of the owner does not list an additional document that is or was shared, because it may not read its text; the owner on the phone does see it.

### 2. Under-block

An address in the text of an older document becomes a link only when that text is saved again. One save checks at most 50 targets, the limit that stood there before; what is left over comes with the next save, because a target that is already linked is not checked again. A conversation that only talked about a document, without saving a version or an address, is not linked. A conversation of the app opens on the dashboard, which can ask for a sign-in. When a new sign-in hangs, a version chosen meanwhile waits for it. The comparison of two versions reads on its own and is not part of the one-read rule.

### 3. Level-of-abstraction fit

Simplest sound route: In the one place where a document is put together from its rows, and in the one check that already decides which link a reader may see.

### Framework generality

This is a page and a list of the agent's own server. It does not depend on the program that runs a session, and no model is asked.

### 4. Signal and authority

None is added. A link gives nobody a right, and the rights for reading are decided where they were. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The check that counts new documents as delivered work asks only for the own documents of a conversation, so older linked ones do not look new on the day of the installation. The design text describes a separate index for links that a conversation makes by posting an address; that index is not built here, and the design text is not changed.

### 6. External surfaces

The header of the document page, the documents listed for a conversation in the app and for a starting session, and the answers about links.

### 6b. Operator-surface quality

The header of the document page names the conversations where the document was worked on. For the owner each name is a link that leads there. Nothing is asked of the reader. One small button is new: when there are more than five further conversations, “and 2 more” names the rest. No other control is added or moved. At 390 pixels nothing runs off the side.

### 6c. Delight the user

From a document the owner reaches the conversation they want with one tap, instead of looking for it.

1. Clear visual hierarchy: the title stands first, then the version, then the conversation where comments arrive, then one line with the others.
2. One obvious next action: none is added. The names are links in the style that the page already uses.
3. Calm spacing and type: at most five names at first, and the rest after one tap. No line stands there when there is no other conversation.
4. No internal ids or raw formatting: only the names of the conversations. A conversation without a known name is called “a conversation”, as before.
5. Polish matched across surfaces: phone and computer show the same. A Telegram topic opens in Telegram.

The pictures show the owner's view before and after with made-up data in Chrome on 1 January 2027. The made-up server gives the answer of each version. They do not show a live document or a physical phone. The Send button is grey in them because no comment waits.

The header of a document that was worked on in several conversations. Phone

- Before: upgrades/side-effects/shots/other-conversations/before-390.png

![Before: The header of a document that was worked on in several conversations. Phone](shots/other-conversations/before-390.png)

- After: upgrades/side-effects/shots/other-conversations/after-390.png

![After: The header of a document that was worked on in several conversations. Phone](shots/other-conversations/after-390.png)

The header of a document that was worked on in several conversations. Computer

- Before: upgrades/side-effects/shots/other-conversations/before-1280.png

![Before: The header of a document that was worked on in several conversations. Computer](shots/other-conversations/before-1280.png)

- After: upgrades/side-effects/shots/other-conversations/after-1280.png

![After: The header of a document that was worked on in several conversations. Computer](shots/other-conversations/after-1280.png)

### 7. Multi-machine posture

The place comes with the stored versions, which the computers of one agent already exchange, so each works out the same links. A name or a Telegram address is known only where the conversation is known; otherwise the page says “a conversation”. An address in a text becomes a link only on a computer that knows the name of that conversation.

### 8. Rollback cost

Reverting the commit takes the worked-out links away at once, because they were never stored. Links from addresses stay as ordinary links, which the older version can read.

### Conclusion

What is already written down should be shown to those who may read it, and nobody else should notice that there is more. To be looked at after the installation: an independent reader finds two conversations from one document and comes back from each. The Dashboard Makeover session makes this look.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Links are worked out at each read and nothing repeats. One save checks at most 50 targets, and a target that was checked and linked once costs nothing at the next save.

### Evidence pointers

tests/e2e/documents-alive.test.ts, tests/e2e/documents-link-boundaries.test.ts, tests/integration/documents-page.test.ts, tests/integration/documents-routes.test.ts, tests/unit/doc-page-full-screen.test.ts, tests/unit/documents-service.test.ts. To be looked at after the installation: an independent reader finds two conversations from one document and comes back from each. The Dashboard Makeover session makes this look.

### Seen before

- **“Also in:”** stands under “Discussed in:” and names five further conversations at first; one tap on “and 2 more” names the rest.
- **For the owner each name is a link.** A Telegram topic opens in Telegram, a conversation of the app on the dashboard.
- **A guest or member** sees plain names, and only of conversations that they may read.
- **A conversation lists** first its own documents, then those that were also worked on there.
- **Changing the version quickly** always ends with the version chosen last.
- **What the owner has to do:** nothing.

### Constitution check

Completed runs on this record on 1 January 2027, against 113 standards. An earlier run led to one change of the code. The last run named four points; all are answered here. None of them says that the change stops, slows or asks an agent.

- **Changed after the earlier run: the sixth conversation.** The page named five further conversations and then only said how many more there were, so the others could not be reached. The words “and 2 more” are now a small button that names the rest. A case and two pictures show it.
- **Fifty checks for one save (Judgment Within Floors).** Kept as it was. The limit stood there before this change, for links to documents. Addresses of conversations now share it, so one save does not do more work than before. A text with more than fifty different targets is the exception. Its next save goes on with the rest, because a linked target is not checked again. No number of our own was measured for it, and the record does not claim one.
- **Older texts and the next save (No Manual Work).** The main part needs nobody: conversations where a version was written are read from the stored versions, also for documents from before the change. Only an address that somebody typed into an older text waits for its next save. Going through all old texts would be a run of its own over every document, and no one has missed such a link so far.
- **Which computer knows the name (Cross-Machine Coherence).** Right, and the record says it. The worked-out links are the same on each computer, because they come from the rows that all of them hold. A typed address becomes a link only where its conversation is known, because the server must first check that the one who saves may see that conversation. A stored link then reaches the other computers like every row. Without that check a guessed address would be written down as a link.
- **One read at a time instead of only dropping late answers (Simplest Robust Route).** Dropping late answers was the first try. The reviewer then showed two orders around a new sign-in in which the page still lost the version just chosen. Reading one at a time closes both with one rule and replaces the numbers that the first try needed. A newer choice stops the request that is under way, so it waits only for a sign-in that is open. If that sign-in hangs, the choice waits with it, and the record says so.

### Second-pass review

**Reviewer:** echo-codex-builder-one, a session that did not write the change, read the code and opened the pictures on 1 January 2027; echo-identity-and-security-levels read separately who may see what, also on 1 January 2027
**Verdict:** CODE PASS on 1 January 2027 on head 5a4a67c804400f88ce3214e40d34e620a2b6446b, by reading.

1. Identity found one way in which a session of a removed app conversation still got that conversation from the graph of links. It is checked first now, and a case holds it from both directions.
2. Identity asked for cases with a browser that was let in by the PIN alone, for the page, the links and the graph. They are there.
3. Identity then gave a full PASS on head 1c929593002fb4fc8c9ff7102d1a0f5016a2f69c for who may see what. After that only the script of the page and its test file changed.
4. The code reader found that a late answer could bring an older version back, together with its old links. The fault was there before, and it now touched the new links.
5. The first repair left two orders open around a new sign-in, which the code reader showed with the real functions and invented answers. The page now reads one version at a time, and both orders are closed.
6. The code was passed first on head d4ebec6892243cee06d9614de8311498eb293601. It was then carried to a newer release, with every own line the same, and one thing was added: the words “and 2 more” became a button that names the rest. The reviewer checked the carry, read this difference and passed head cbd0645cc77cf5d9d3927715644142d59a5301b1.
7. The wide run then turned one older case red: it expected the identifier of the main conversation in the page data of a member. Only the owner gets that field now, so the expectation was changed, and nothing else. The reviewer checked that the page needs the field for nobody, and noted that a member who may send still gets the identifier inside the address for sending. This is the head named above.
8. That one version is read at a time holds for loading the page. The comparison of two versions reads on its own, as before.
9. The code reader ran single functions with invented answers, not the test files. Identity read the code and ran nothing. The runs are listed apart.
10. All four pictures were **opened by the reviewer** on 1 January 2027: `upgrades/side-effects/shots/other-conversations/before-390.png`, `upgrades/side-effects/shots/other-conversations/after-390.png`, `upgrades/side-effects/shots/other-conversations/before-1280.png` and `upgrades/side-effects/shots/other-conversations/after-1280.png`. Before, the name of the conversation is plain text. After, it is a link, followed by five links under “Also in” and “and 2 more”, with nothing cut off. Two more pictures showed the page after the tap: all seven names, on three lines at 390 pixels.

Tier 1. Runtime file: dashboard/docs/doc-page.js, src/documents/fold.ts, src/documents/rows.ts, src/documents/service.ts, src/server/AgentServer.ts, src/server/documentPageRoutes.ts, src/server/documentRoutes.ts. Test file: tests/e2e/documents-alive.test.ts, tests/e2e/documents-link-boundaries.test.ts, tests/integration/documents-page.test.ts, tests/integration/documents-routes.test.ts, tests/unit/doc-page-full-screen.test.ts, tests/unit/documents-service.test.ts.

- **Harm removed.** A document has one main conversation. When a session in another conversation wrote a new version, that place was stored with the version but shown nowhere. From the page the owner could not reach any conversation with a tap, and the other conversation did not list the document.
- **Smallest change.** The place is already in every stored version. It is now read from there, and the page and the list show it. Nothing new is stored for it, so documents from before the change show their conversations too. Exact addresses of known conversations in a saved text become links of the kind that already exists.
- **Left out on purpose.** Who may read a document, the form of the stored rows, links that somebody set or removed by hand, the order of the own documents in a list, and where comments are sent. The answers about a document, a list and a version give the identifier of the main conversation as before; only in the data of the page it no longer stands as a field of its own for a member. Whoever may send still gets the address for sending, which contains it. No new page, setting, store or service.
- **Over-block and under-block.** Over-block and under-block: what is shown and what is missing.
- **Failure.** When the links of a saved text cannot be finished, the version is stored all the same and the log says so without naming a target. When the page cannot read a version, the shown one stays with a notice. After a refused sign-in its message stays on the page.
- **Does the server wait?** Nobody waits longer. The links are worked out while the document is read, as the rest of it is.
- **Layer and authority.** None is added. A link gives nobody a right, and the rights for reading are decided where they were. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The place comes with the stored versions, which the computers of one agent already exchange, so each works out the same links. A name or a Telegram address is known only where the conversation is known; otherwise the page says “a conversation”. An address in a text becomes a link only on a computer that knows the name of that conversation.
- **External surfaces.** The header of the document page, the documents listed for a conversation in the app and for a starting session, and the answers about links.
- **Rollback.** Reverting the commit takes the worked-out links away at once, because they were never stored. Links from addresses stay as ordinary links, which the older version can read.
- LIVE: on with the installation

### Seen before

- **“Also in:”** stands under “Discussed in:” and names five further conversations at first; one tap on “and 2 more” names the rest.
- **For the owner each name is a link.** A Telegram topic opens in Telegram, a conversation of the app on the dashboard.
- **A guest or member** sees plain names, and only of conversations that they may read.
- **A conversation lists** first its own documents, then those that were also worked on there.
- **Changing the version quickly** always ends with the version chosen last.
- **What the owner has to do:** nothing.

### Constitution check

Completed runs on this record on 1 January 2027, against 113 standards. An earlier run led to one change of the code. The last run named four points; all are answered here. None of them says that the change stops, slows or asks an agent.

- **Changed after the earlier run: the sixth conversation.** The page named five further conversations and then only said how many more there were, so the others could not be reached. The words “and 2 more” are now a small button that names the rest. A case and two pictures show it.
- **Fifty checks for one save (Judgment Within Floors).** Kept as it was. The limit stood there before this change, for links to documents. Addresses of conversations now share it, so one save does not do more work than before. A text with more than fifty different targets is the exception. Its next save goes on with the rest, because a linked target is not checked again. No number of our own was measured for it, and the record does not claim one.
- **Older texts and the next save (No Manual Work).** The main part needs nobody: conversations where a version was written are read from the stored versions, also for documents from before the change. Only an address that somebody typed into an older text waits for its next save. Going through all old texts would be a run of its own over every document, and no one has missed such a link so far.
- **Which computer knows the name (Cross-Machine Coherence).** Right, and the record says it. The worked-out links are the same on each computer, because they come from the rows that all of them hold. A typed address becomes a link only where its conversation is known, because the server must first check that the one who saves may see that conversation. A stored link then reaches the other computers like every row. Without that check a guessed address would be written down as a link.
- **One read at a time instead of only dropping late answers (Simplest Robust Route).** Dropping late answers was the first try. The reviewer then showed two orders around a new sign-in in which the page still lost the version just chosen. Reading one at a time closes both with one rule and replaces the numbers that the first try needed. A newer choice stops the request that is under way, so it waits only for a sign-in that is open. If that sign-in hangs, the choice waits with it, and the record says so.

### Framework generality

This is a page and a list of the agent's own server. It does not depend on the program that runs a session, and no model is asked.
