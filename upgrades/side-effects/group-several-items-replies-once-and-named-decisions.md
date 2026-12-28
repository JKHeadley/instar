# Side-Effects Review — Group: one message tells about several items, a reply arrives exactly once, and decisions name their talk

**Version / slug:** `group-several-items-replies-once-and-named-decisions`

**Change class:** correction — corrects: observed: on 28 December 2026 a plain message about several moved items could not be recognized and most decisions in the record named no conversation, and between 28 November and 25 December 2026 22 Telegram messages that had never started were written off, 19 of them replies, and on 27 December 2026 a session whose connection broke sent the same reply twice in two of two trial rounds — surface: the delivery check for items that agents measure, Telegram replies, and the record of AI decisions

1. **Harm, one per member:** (1) When agents take over the checking of an item, it leaves the list of the owner only after a message about it was delivered. The check wanted the text and the reason of each item word for word, so one plain message about several items never counted, and the items stayed on the list as if nothing had been said. (2) A reply was lost. The program had taken it in hand, something hung before the sending began, and the clean-up then wrote it off as “may have arrived”. (3) The same reply arrived twice. The connection between the session and the server broke before the server could name its number for the message, so the session could ask nobody and sent a second copy. (4) AI decisions are graded later from samples, and a session must not grade a decision of its own conversation. Most judges did not write which conversation a decision was about, although they knew it, so a sample could almost never be given to somebody who had no part in it.
2. **Smallest change:** (1) The complete take-back link of an item now shows that the message told about it. The words are not compared any more. LIVE: on with the installation. (2) The clean-up looks at the mark “started”, which is written before anything goes to the network. Without that mark the message goes back into the same queue. With it, or when it cannot be read, everything stays as it is. LIVE: on with the installation. (3) The server makes its number for the message from the delivery number that the session already has, so the session can ask with it. When the connection breaks, the reply script asks at once by itself, and one option lets the session ask again later. LIVE: on with the installation. (4) Six judges hand over the topic number that they already know. The record reads it with the program that is there. LIVE: on with the installation.
3. **Left out:** (1) Whether the words explain an item well; its author and a second reader judge that. Stays as it is: every condition about the message itself, such as its exact number, that the agent sent it to the owner, and that it was delivered. (2) Why the sending hung in those cases, and a faster clean-up. (3) A table that links the two numbers, and a second sending by the server or the script. (4) Stays as it is: what the judges are asked, what they decide, who may read the record, and every place that does not know its conversation.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One plain message can tell the owner about several items that agents check from now on | group-several-items-replies-once-and-named-decisions.md | upgrades/side-effects/several-items-replies-once-and-named-decisions.eli16.md |
| A Telegram reply that got stuck before its sending began is sent instead of given up | group-several-items-replies-once-and-named-decisions.md | upgrades/side-effects/several-items-replies-once-and-named-decisions.eli16.md |
| After a broken connection a session can ask whether its Telegram reply arrived | group-several-items-replies-once-and-named-decisions.md | upgrades/side-effects/several-items-replies-once-and-named-decisions.eli16.md |
| The record of quick AI decisions names the conversation by its number | group-several-items-replies-once-and-named-decisions.md | upgrades/side-effects/several-items-replies-once-and-named-decisions.eli16.md |

The third member stands on the second, and they change one file one after the other; the first and the fourth share no file. The joined run tests all together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a plain message tell the owner about several items at once, one sends a reply that got stuck before its sending began, one lets a session ask what became of its reply after a broken connection, and one lets the record of quick AI decisions name the conversation, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the message about several items a revert does. For the stuck reply a revert does. For the question about a reply a revert does. For the record of decisions a revert does.

## Side-effects questions

1. **Over-block:** A link without a space in front of it is not recognized; the item then stays visible, and a new message can tell about it. A part whose sending started and failed before the network stays unknown, although it did not arrive either: the program cannot tell the two apart. A session that asks too early hears that the reply may still be under way, and asks once more. None; nothing is refused.
2. **Under-block:** The program no longer proves that the message explains the item; its author answers for that. A message whose deadline is over is not sent any more; it is recorded as not sent. It works for replies written after the update. A reply that is still open is answered as open, never as not sent. A reply in Slack or in the app names no conversation yet, because the record has no safe number for it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** It decides only whether a message told about an item, and closes or assigns nothing. No permission is touched, and every check before a sending runs again. Only the session that wrote the reply gets its answer. The number decides nothing. See docs/signal-vs-authority.md.
5. **Interactions:** The third member stands on the second: both read the same record of the sending. Several items in one message stay separate answers, and a take-back by the owner always wins, as before. The claim is taken from its late holder in the same step, so the old copy can no longer start. The rule that nothing is sent when recording fails is not touched. It stands on the member before it and reads the same record of the sending. The question sends nothing; after a certain “not sent” the session decides. The number stands beside the decision and never in the question to the judge; a test compares that question with and without it.
6. **External surfaces:** The list of things that need the owner, and the page of the project; The record of an attempt has one more reason, and a reply that is handed back has one more cause with a sentence of its own; A new reading address for the outcome of a reply, and one new option of the reply script; The record of AI decisions has a topic number at six more places.
7. **Multi-machine posture:** The machine that holds the lead reads the record of messages, as before. The queue lies on the machine that sends, as before. The record lies on the machine that sends, as before. Each machine writes its own record, as before.
8. **Rollback cost:** revert the commit, or one member's files. Items told by one message together come back on the list until each has a message with the exact words. A stuck reply is written off again. No format changes. The session can no longer ask by the delivery number. No format changes. New decisions carry no number again; records written in the meantime stay readable.

## Framework generality

The check runs in the server and is the same for every engine. The queue is the same whatever engine wrote the reply. The reply script is the same for every engine. The record is written in the server and is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The message about several items, on 28 December 2026: exactly the three planned cases fail without the change, and all pass with it.
- The stuck reply, on 28 December 2026: exactly the eight planned cases fail without the change, and all pass with it.
- The question about a reply, on 28 December 2026: exactly the six planned cases fail without the change, and all pass with it.
- The record of decisions, on 28 December 2026: exactly the six planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

The list looks the same; items that a message has told about leave it. No page changes. No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. One comparison of a text that was read before as well. Each new try holds its claim for a minute first, within the existing limit of attempts and the existing deadline. The script asks once by itself and waits up to 40 seconds for a server that is starting. No timer and no further question to a model.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The check compared the words of each item with the message. The clean-up treated every expired claim alike. A session had no number to ask with when the connection broke early. Most judges did not write which conversation a decision was about.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the message about several items; two runs for the stuck reply; three runs for the question about a reply; one run for the record of decisions), every run completed; every point is answered in the member's record: One completed run for the message about several items on 28 December 2026, three possible points, all answered in the record of the change, Two completed runs for the stuck reply on 28 December 2026, six and seven points, two of the first changed the code and all are answered in its record, Three completed runs for the question about a reply on 28 December 2026, 113 standards, some points changed the code and all are answered in its record, One completed run for the record of decisions on 28 December 2026, one possible point, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: One plain message can tell the owner about several items

- **Harm:** when agents take over the measuring of an item, it leaves the list of the owner only after a message about it was delivered. The check wanted the text of the item and the written reason word for word in that message. On 28 December 2026 it was found that a plain message about several items together can therefore never count: the owner has read it, and the items still stand on the list as if nothing had been said.
- **Smallest change:** the complete take-back link of an item now shows that the message told about it. The words are not compared any more.
- **Left out on purpose:** the exact number of the message, that the agent sent it, the conversation of the owner, that it was delivered, and the present assignment. Whether the words explain an item well is judged by the author and a second reader, not by this check.

### Summary of the change

The function that compares a delivered message with an item no longer looks for the text of the item and the reason. It looks for the complete link, which must stand by itself: only brackets, quotes and closing punctuation may touch it. Beside the links there must be a word. All conditions about the message itself come first and are unchanged.

### Decision-point inventory

One, by a fixed rule: the complete link of the present assignment stands in the delivered message, or it does not.

### 1. Over-block

A link without a space in front, or with a sign beside it that can belong to an address, is not recognized. The item then stays visible, and a new message can tell about it.

### 2. Under-block

The program no longer proves that the message names the item or the reason. The paper says that its author answers for that.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that compares a delivered message with an item.

### Framework generality

The check runs in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

It decides only whether a message told about an item. It sends nothing, closes nothing and assigns nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The record of an earlier match is bound to the message and the link, so several items in one message stay separate answers. A take-back by the owner always wins, as before.

### 6. External surfaces

The list of things that need the owner, and the page of the project.

### 7. Multi-machine posture

The machine that holds the lead reads the message record, as before. Nothing new is stored or sent between machines.

### 8. Rollback cost

Revert the commit. Items told by one message together then come back on the list until each has a message with the exact words.

### Conclusion

One plain message with the complete link of each item tells about each of them. One comparison of a text that was read before as well. No further read, no message and no model question.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new stays open.

### Evidence pointers

tests/unit/cos-measured-loop.test.ts, tests/unit/cos-measured-items.test.ts. One comparison of a text that was read before as well. No further read, no message and no model question.

### Seen before

- **Searched:** the design paper, its review report, the one caller, and open pull requests on the same file.
- **Found:** the demand for the exact words came from one round of a design review by a model. The sources of the paper hold no wish of the owner for it.
- **Reused:** the take-back link, which is already made of the project, the item and a sign of the present assignment.
- **Not a repeat:** three cases fail without this change.
- **Honest limit:** a message that carries the link but explains the item badly still counts as told.

### Constitution check

One completed run on 28 December 2026 at 12:10 Pacific, 113 standards, three possible points, all answered. No code changed after it.

- **A link and any word beside it count as told, also in a message about something else (Verify the State, Not Its Symbol)?** What is checked is the state: this exact message was delivered to the owner, and it carries the working link of this exact item under its present assignment. That link is made by the server for this one purpose. Whether the sentence beside it explains the item well was not checked before either: a message with the stored words in any order passed too. The author answers for the sentence, and the record says so openly. The owner can take the item back with that same link at any time.
- **A link directly behind a colon is refused; could judgment decide that (Judgment Within Floors)?** The rule at the link is exact on purpose: whatever touches a link may be a part of its address. A reader found two examples of that, and both are cases now. A refusal hides nothing: the item stays on the list of the owner, and a new message with a space before the link settles it. A question to a model would make the outcome of the same message vary.
- **Is this the simplest route that is robust (Occam's Razor)?** It removes two comparisons and adds one. A separate mark per item in the message record would need new stored data and a new way to write it. A list of allowed wordings would bring back the fault that is repaired here. The link was already there, and it already names project, item and assignment.

### Second-pass review

**Reviewer:** Claude Builder Four, a session that wrote none of the code, the cases or this record, read it on 28 December 2026.

**Verdict:** PASS

1. The conditions about the message itself stand first and are unchanged: its number, that the agent sent it, that it was delivered, and the conversation of the owner.
2. The link holds a sign of the present assignment, so it names exactly one item, and an old one no longer fits.
3. Project Momentum, who judged the meaning, found that signs behind the link such as "$more" still counted. The link must stand by itself now, and both examples are cases. The difference was read again. PASS.
4. A miss falls on the safe side: the item stays with the owner.
5. The program no longer proves that a message names the item and the reason. The paper says so, and its author answers for it.
6. Three planned cases fail without the change.

Tier 1. Runtime file: src/core/ChiefOfStaffMeasuredItems.ts, src/core/ChiefOfStaffLoop.ts, docs/specs/cos-measured-done-items.md, docs/specs/cos-measured-done-items.eli16.md. Test file: tests/unit/cos-measured-loop.test.ts, tests/unit/cos-measured-items.test.ts.

- **Harm removed.** When agents take over the measuring of an item, it leaves the list of the owner only after a message about it was delivered. The check wanted the text of the item and the written reason word for word in that message. On 28 December 2026 it was found that a plain message about several items together can therefore never count: the owner has read it, and the items still stand on the list as if nothing had been said.
- **Smallest change.** The complete take-back link of an item now shows that the message told about it. The words are not compared any more.
- **Left out on purpose.** The exact number of the message, that the agent sent it, the conversation of the owner, that it was delivered, and the present assignment. Whether the words explain an item well is judged by the author and a second reader, not by this check.
- **Over-block and under-block.** Over-block: a link that stands directly behind a colon or beside a dash does not count, and the item stays on the list. Under-block: a poor explanation beside a correct link counts.
- **Failure.** If the message can not be read or the link does not fit, the item stays on the list of the owner.
- **Does the server wait?** No.
- **Layer and authority.** It decides only whether a message told about an item. It sends nothing, closes nothing and assigns nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the lead reads the message record, as before. Nothing new is stored or sent between machines.
- **External surfaces.** The list of things that need the owner, and the page of the project.
- **Rollback.** Revert the commit. Items told by one message together then come back on the list until each has a message with the exact words.
- LIVE: on with the installation.

### Seen before

- **Searched:** the design paper, its review report, the one caller, and open pull requests on the same file.
- **Found:** the demand for the exact words came from one round of a design review by a model. The sources of the paper hold no wish of the owner for it.
- **Reused:** the take-back link, which is already made of the project, the item and a sign of the present assignment.
- **Not a repeat:** three cases fail without this change.
- **Honest limit:** a message that carries the link but explains the item badly still counts as told.

### Constitution check

One completed run on 28 December 2026 at 12:10 Pacific, 113 standards, three possible points, all answered. No code changed after it.

- **A link and any word beside it count as told, also in a message about something else (Verify the State, Not Its Symbol)?** What is checked is the state: this exact message was delivered to the owner, and it carries the working link of this exact item under its present assignment. That link is made by the server for this one purpose. Whether the sentence beside it explains the item well was not checked before either: a message with the stored words in any order passed too. The author answers for the sentence, and the record says so openly. The owner can take the item back with that same link at any time.
- **A link directly behind a colon is refused; could judgment decide that (Judgment Within Floors)?** The rule at the link is exact on purpose: whatever touches a link may be a part of its address. A reader found two examples of that, and both are cases now. A refusal hides nothing: the item stays on the list of the owner, and a new message with a space before the link settles it. A question to a model would make the outcome of the same message vary.
- **Is this the simplest route that is robust (Occam's Razor)?** It removes two comparisons and adds one. A separate mark per item in the message record would need new stored data and a new way to write it. A list of allowed wordings would bring back the fault that is repaired here. The link was already there, and it already names project, item and assignment.

### Framework generality

The check runs in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A message that never started is sent again

### Three questions

1. **Harm removed, and how often:** a reply is lost. The program had taken it in hand, something hung before the sending began, and the clean-up then wrote it off as "may have arrived". Seen 22 times between 28 November and 25 December 2026, 19 of them replies.
2. **Smallest change:** the clean-up looks at the mark "started", which the program writes before anything goes to the network. Without that mark the message goes back into the ordinary queue. With it, or when it cannot be read, everything stays as it is. If a newer reply arrived first, the stuck one goes back to its author by the existing hand-back.
3. **Left out on purpose:** why the sending hung in those cases, and a faster clean-up. Both are other questions; the message no longer depends on them.

### What is known and what is inferred

- Known: a message that hangs before every start is tried up to the existing limit of attempts and then stays unsent until its deadline. It is then recorded as not sent. Each try holds its claim for a minute first, so tries cannot follow each other quickly.
- Known: when the session that wrote a reply is gone, an entry in the attention list says that it was not sent and why. No message goes into the conversation, as for every expired reply today.
- Known: an automatic notice that got stuck is sent even after a newer message, since it has no author who could decide.
- Known: a sending that had started and got no answer stays unknown and is never repeated, as before.
- Stays as it is: a message of several parts whose first part arrived sends its rest also after a newer answer. Half a message would be worse.

### What changes

- `src/messaging/telegram-origin/OriginStoreBackend.ts`: the clean-up of expired claims returns a part that never started; the lines for giving a claim back are now shared with the existing function for it. It also answers whether a newer reply arrived first.
- `src/messaging/telegram-origin/TelegramOriginRuntime.ts`: before a retry, a stuck reply that a newer one overtook is handed back, also when the newer one is the same text.
- `src/messaging/telegram-origin/SessionDeliveryNotice.ts` and `OriginOperationOutcome.ts`: the true reason for the author and for the attention list; `src/commands/server.ts` takes its sentences for that list from there. `OriginStore.ts` and `OriginStore.worker.ts`: the call.
- `docs/specs/telegram-message-origin.md` and its plain companion: point 5 is made more exact, and says so with its date. It said that every abandoned claim becomes unknown. That is now so for a started one and for one whose mark cannot be read; one that never started returns to the same queue.
- `tests/unit/telegram-origin-store.test.ts`, `tests/unit/telegram-origin/late-capacity.test.ts` and `tests/e2e/held-send-release-lifecycle.test.ts`: the cases.

### 1. Over-block

A part whose sending started and failed before the network stays unknown, although it did not arrive either: the program cannot tell the two apart.

### 2. Under-block

A message whose deadline is over is not sent any more. It is recorded as not sent.

### 3. Level-of-abstraction fit

In the store that owns the claims, the only place where the clean-up can decide this in one step.

### 4. Signal vs authority compliance

No permission is touched. Every check before a sending runs again for the new attempt.

### 4b. Judgment-point check

None. The mark is a fact of the record.

### 5. Interactions

A late holder of the old claim cannot start it: the mark is refused once the claim is gone. A second copy of the same text waits while the first is under way, and the later of the two ends as a duplicate. That check skips very short texts; for a stuck reply the look for a newer one covers them, so nothing arrives twice. The rule that nothing is sent when recording fails is not touched.

### 6. External surfaces

The record of an attempt has one more reason, "claim-expired-before-dispatch", and a handed-back reply one more cause, "overtaken", with a sentence of its own.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

A reply that got stuck on its way out arrives after all.

### Self-action
one: the message is tried again, within the existing limit of attempts and the existing deadline.

### Simplest robust route
simplestRobustRoute: Required outcome: the person gets the reply that was written. Simplest robust route: the existing queue, limits and hand-back, with one new question to the record. Returning the message alone is not enough: an old answer would then arrive after a newer one, or the same short text twice. Failure prevented: a reply that is certainly not sent is recorded as perhaps sent and given up. Guard: without the repair the cases for the return, the order, the deadline, the late holder and the newer reply fail.

### 7. Multi-machine posture
machine-local BY DESIGN: The queue lies on the machine that sends. Reason: machine-local, since the claim and the credential are bound to that machine; nothing is copied.

### Team posture
Who may see: unchanged; the entry in the attention list is the existing one, seen by whoever sees that list today, and it holds no text of the message. Who may act: unchanged, only the session that wrote the reply sends it again. Private by default, and nothing is shared.

### 8. Rollback cost
Revert the commit. No format changes. An older version treats a returned message like any queued one.

### Seen before

- **Searched:** every place that ends or returns a claim, and the design paper
- **Found:** a function with which the holder itself gives a claim back before the start
- **Differs:** it works only while the claim is alive. The clean-up now uses the same lines after it ran out.

### Constitution check

The check was run twice on 28 December 2026, at 10:38 and at 10:39 on the changed text; both runs completed. The first run had six remarks. Two of them changed the code: the same text sent again was to end the stuck copy without a word, although two questions can have the same short answer. The stuck copy now goes back to its author in every case, which is also less code. A third took a statement without a source out of the design paper. The second run has seven remarks. The attempt limit counts tries that never started: kept, since a message that hangs each time must end somewhere, and it is then recorded as not sent. Any newer reply sends the stuck one back, also when it answers another question: its author decides, and if the author is gone an entry in the attention list says so. A newer reply that arrived only in part counts as arrived: the conversation has moved on, and the author is told. No growing pause between tries: each try first holds its claim for a minute, and their number is limited. The dated marker in the design paper stays, so that the change of an approved text is open to see. The wording on teams and on the simplest route was filled in afterwards.

### Second-pass review

**Reviewer:** No Security Stalls read the code before the seal on 28 December 2026. Verdict: PASS. Each condition was checked against the code: 'never started' is proven by a mark that stands in the store before the first byte leaves; the old holder loses its claim in the same transaction; a look that fails skips the round and sends nothing. Asked for before the package: two more test files by name, both are in the list.

## Member: A session can ask what became of its reply after a broken connection

### Three questions

1. **Harm removed, and how often:** the same reply arrives twice. The connection between the session and the server broke before the server could name its number for the message. The session held only its own delivery number, could ask nobody with it, and sent a second copy. Seen in two of two trial rounds, 68 and 108 seconds later.
2. **Smallest change:** the server derives its number for the message from the delivery number and the session, so the same question that exists for a server number can be asked with the delivery number. When the connection breaks, the reply script asks at once by itself; one option lets the session ask again later.
3. **Left out on purpose:** a table that links the two numbers, and a second sending by the server or the script. After a certain "not sent" the session decides, since it may have a newer answer by then.

### What is known and what is inferred

- Known: one reply can take more than one message, when the first form is refused. The answer looks at all of them: one that arrived counts first, then one that is still open.
- Known: for two and a half minutes after the last message of a reply, a "not sent" is answered as still under way, since the same request may be trying another form of the text. The time proves nothing about the network: whether a message left is read from its own record, and a refusal is final there.
- Known: the numbers of one reply are read until the first missing one, without a limit. A next one is made only after the one before was recorded and refused.
- Known: the script waits up to 40 seconds for a server that is starting. If the answer stays open, the warning of today is printed as before, with the way to ask later.
- Known: a number without a record is answered as "no record yet, which does not prove that it was not sent". That is also the answer for a reply that was still being checked when the server stopped, and for one that a restart queued and another sender delivered.
- Known: a session that serves another person, and is limited for privacy, may not ask. It is told that the server did not say, and not to send again.

### What changes

- `src/messaging/telegram-origin/TelegramOriginService.ts`: a session reply that carries a delivery number gets server numbers made from it; one function computes them again for the question.
- `src/messaging/telegram-origin/OriginOperationOutcome.ts`: one answer out of the messages of one reply.
- `src/server/telegramOriginRoutes.ts`: the question by delivery number, beside the existing one by server number, which both use the same reading now.
- `src/templates/scripts/telegram-reply.sh`: after a broken connection it asks by itself, and only a definite answer replaces the warning; the option `--outcome` asks the same later, and the two reports of a missing answer name it.
- `src/core/PostUpdateMigrator.ts`: the previous script is recognised, so that existing agents get the new one.

### 1. Over-block

A session that asks too early hears "still under way" and has to ask once more.

### 2. Under-block

It works for replies written after the update. When the first answer is still open, the session asks once more; the script tells it how.

### 3. Level-of-abstraction fit

Where the number of a message is made. A link kept beside it could be missing exactly when the connection breaks.

### 4. Signal vs authority compliance

The question needs the sign-in of the server and the proof of the session that wrote the reply. Another session gets the answer for an unknown number.

### 4b. Judgment-point check

None. The answer comes from the record of the sending.

### 5. Interactions

A second message under the same number is refused by the store, as for every number today. A queued reply that the server delivers after a restart runs under another sender and is not touched.

### 6. External surfaces

A new reading address, `GET /telegram/origins/deliveries/ID/outcome`, and the script option `--outcome ID`.

### 6b. Operator-surface quality

Nothing to do and nothing to set.

### 6c. Delight the user

An answer arrives once, also when a connection broke on the way.

### Self-action
none: the question only reads and sends nothing.

### Simplest robust route
simplestRobustRoute: Required outcome: no second copy after a broken connection. Simplest robust route: make the number that the session already has lead to the record. Showing the two numbers side by side later is not enough, since the break comes before anything can be shown. Failure prevented: a session that cannot ask guesses and sends again. Guard: without the change the question has no address, and the cases for arrived, unknown, another session and an unknown number fail.

### 7. Multi-machine posture
machine-local BY DESIGN: The question is answered on the machine whose session wrote the reply. Reason: the session and its proof live there; when another machine did the sending, the existing reading asks that machine.

### Team posture
Who may see: only the session that wrote the reply, and only whether it arrived and its message numbers, never the text. Who may act: nobody, it only reads. Private by default, and nothing is shared.

### 8. Rollback cost
Revert the commit. No format changes. The number of a message is a digest instead of a random one, as it already is for automatic messages.

### Seen before

- **Searched:** the reply script, the question by server number, the store of the sendings
- **Found:** numbers made from a fixed key exist for automatic messages, and the question by server number exists
- **Differs:** neither was reachable from the number a session holds. Both are used here instead of something new.

### Constitution check

run three times on 28 December 2026, at 10:52 on the first draft, at 10:54 on the text with the automatic question and at 12:40 on the final text; all runs completed (113 standards). Changed because of them: the script asks by itself after a broken connection; the limit of eight messages is gone; an answer about another delivery number is refused; one case breaks the connection during a reply. Kept, with the reason: the wait of two and a half minutes covers only a second form of the same text, since a refusal is final by its own record, and is longer than the server's own limit of two minutes for one send; the reading of the numbers ends at the first missing one, and curl stops after 40 seconds because a session waits for it; a server that is away longer is asked again by the session with the printed command; an answer that is open, or that forbids a second sending, keeps status zero and the old warning, because callers read that status today as "do not send again"; the printed command then gives the reason.

### Second-pass review

**Reviewer:** CODE PASS Codex Builder One, message d69e05a1, 28 December 12:23, on 32d8d035e37321fc93e925f44bfde6cb31bb774b / 47102ead68baee09f794728f5386cbc079d80246 (first answer 26465449 on dfc026ee: a mixed refusal could say safe to resend; repaired). 1,200 invented combinations run on the function.

## Member: The record of AI decisions names its conversation

- **Harm:** AI decisions are graded later from samples. A session must not grade a decision of its own conversation. A read of the record on 28 December 2026 showed that most judges do not write which conversation a decision was about, although they know it. So a sample can almost never be given to somebody who demonstrably had no part in it.
- **Smallest change:** six judges hand over the topic number they already know. The record reads it with the program that is there.
- **Left out on purpose:** nothing is taken away; what the judges are asked, what they decide, who may read the record, and every place that does not know its conversation stay as they are.

### Summary of the change

Each judge gets the topic with the call and puts it beside the record, outside the prompt. The judge for credits is shared between conversations, so the number comes with every call and is never kept on the object.

### Decision-point inventory

None. No judge is added, asked differently, or read differently.

### 1. Over-block

None. The change writes one number.

### 2. Under-block

Places that know only a session, and messages of the app and of Slack, still name no conversation.

### 3. Level-of-abstraction fit

Simplest sound route: the six callers that already hold the number.

### Framework generality

The judges run in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None. It writes a number into a record. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The grading of samples refuses a session that belongs to the same conversation. That rule was there and now finds the number it needs.

### 6. External surfaces

The record of AI decisions, read by agents.

### 7. Multi-machine posture

The record stays where it was. A number in it means the same on every machine of the agent.

### 8. Rollback cost

Revert the commit. Records written in the meantime keep the number and stay readable.

### Conclusion

On the real reply route both records name the topic, and the prompt is unchanged. One number more in each record. No further model call and no further read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing to close: the record is cleaned up by age, as before.

### Evidence pointers

tests/integration/attribution-routes.test.ts, tests/unit/messaging-tone-gate-provenance-enrollment.test.ts, tests/unit/completion-evaluator-provenance-enrollment.test.ts, tests/unit/attribution/AttributionJudge.test.ts, tests/unit/TopicIntent-arccheck.test.ts, tests/unit/usher.test.ts. One number more in each record. No further model call and no further read.

### Seen before

- **Searched:** every place that writes a decision record, the program that reads the conversation from it, and open pull requests on the same files.
- **Found:** one judge wrote it already; the reading program was finished.
- **Reused:** that program and the numbers the callers already hold.
- **Not a repeat:** six cases fail without this change.
- **Honest limit:** the judge of stuck sessions and the save before a context fold know only a session, so they still name none. Messages of the app and of Slack name none either.

### Constitution check

One completed run on 28 December 2026 at 12:08 Pacific, 113 standards, one possible point, answered. After it only one invented sentence in a test was exchanged; no line of the program changed.

- **Decisions about Slack and the app carry no conversation yet (Channel Parity)?** Right, and this record says so openly. The number written here is that of a Telegram topic. In the other channels a conversation can be named by an address of a person, for example a phone number, and that must not go into this record. Nothing is taken from those channels: their decisions are made and stored exactly as before, and no message is treated differently. An entry without a number only says that the conversation is not known.

### Second-pass review

**Reviewer:** Instar Benchmark, a session that wrote neither the change nor this record, read the code on 28 December 2026.

**Verdict:** PASS

1. The number stands beside the decision, never in the prompt. A test compares the prompt with and without it, letter by letter.
2. The judge for credits is shared between conversations. The number therefore comes with every call and is never kept on the object.
3. Only a Telegram topic is named. A reply in Slack or in the app names none, because the record has no safe number for it yet.
4. Six planned cases fail without the change.
5. Who may read the record is the same as before. No text and no name of a conversation is added.

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/core/CompletionEvaluator.ts, src/core/TopicIntentArcCheck.ts, src/core/Usher.ts, src/core/attribution/AttributionJudge.ts, src/core/attribution/AttributionService.ts, src/core/attribution/attributionRuntime.ts, src/server/routes.ts. Test file: tests/integration/attribution-routes.test.ts, tests/unit/messaging-tone-gate-provenance-enrollment.test.ts, tests/unit/completion-evaluator-provenance-enrollment.test.ts, tests/unit/attribution/AttributionJudge.test.ts, tests/unit/TopicIntent-arccheck.test.ts, tests/unit/usher.test.ts.

- **Harm removed.** AI decisions are graded later from samples. A session must not grade a decision of its own conversation. A read of the record on 28 December 2026 showed that most judges do not write which conversation a decision was about, although they know it. So a sample can almost never be given to somebody who demonstrably had no part in it.
- **Smallest change.** Six judges hand over the topic number they already know. The record reads it with the program that is there.
- **Left out on purpose.** Nothing is taken away; what the judges are asked, what they decide, who may read the record, and every place that does not know its conversation stay as they are.
- **Over-block and under-block.** Over-block: none; nothing is stopped. Under-block: a record without a conversation is still possible, and a grader sees that it is missing.
- **Failure.** Without a number the record is written as before. A failed record never stops a decision, as before.
- **Does the server wait?** No.
- **Layer and authority.** None. It writes a number into a record. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record stays where it was. A number in it means the same on every machine of the agent.
- **External surfaces.** The record of AI decisions, read by agents.
- **Rollback.** Revert the commit. Records written in the meantime keep the number and stay readable.
- LIVE: on with the installation.

### Seen before

- **Searched:** every place that writes a decision record, the program that reads the conversation from it, and open pull requests on the same files.
- **Found:** one judge wrote it already; the reading program was finished.
- **Reused:** that program and the numbers the callers already hold.
- **Not a repeat:** six cases fail without this change.
- **Honest limit:** the judge of stuck sessions and the save before a context fold know only a session, so they still name none. Messages of the app and of Slack name none either.

### Constitution check

One completed run on 28 December 2026 at 12:08 Pacific, 113 standards, one possible point, answered. After it only one invented sentence in a test was exchanged; no line of the program changed.

- **Decisions about Slack and the app carry no conversation yet (Channel Parity)?** Right, and this record says so openly. The number written here is that of a Telegram topic. In the other channels a conversation can be named by an address of a person, for example a phone number, and that must not go into this record. Nothing is taken from those channels: their decisions are made and stored exactly as before, and no message is treated differently. An entry without a number only says that the conversation is not known.

### Framework generality

The judges run in the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.
