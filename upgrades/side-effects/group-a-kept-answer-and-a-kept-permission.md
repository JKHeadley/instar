# Side-Effects Review — Group: a work card shows its recorded answer, and a lasting permission stays

**Version / slug:** `group-a-kept-answer-and-a-kept-permission`

**Change class:** correction — corrects: observed: On December 31 the work board in the browser hid a recorded answer inside Details when the card was opened again.; A permission for a whole kind of future work could be filed as a word about one job that was already on the list. A first reading without an answer waited for the next review. — surface: the opened card on the work board in the browser and the list of what the owner asked for, and the lasting rules beside it

1. **Harm, one per member:** (1) The reader could not tell at a glance whether the answer had been saved. (2) The permission then stood nowhere, so the person could be asked again for what they had already allowed.
2. **Smallest change:** (1) The opened card shows the latest recorded answer above the buttons when no question is open. (2) One example in the question to the judge names the difference. The first reading uses the stronger model and gets a full minute. A reading without an answer is tried again after ten minutes.
3. **Left out:** (1) A question that still needs an answer keeps its own buttons, and earlier answers stay in Details while it is open. The card does not say who answered. (2) The record gives no right. Spending money or changing a sign-in still asks the owner. How promises are collected is not touched.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| See the recorded answer when you reopen a work card | group-a-kept-answer-and-a-kept-permission.md | upgrades/side-effects/a-kept-answer-and-a-kept-permission.eli16.md |
| A permission for a whole kind of work is kept as a lasting rule | group-a-kept-answer-and-a-kept-permission.md | upgrades/side-effects/a-kept-answer-and-a-kept-permission.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both make sure that what a person has said once stays visible and counts, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the recorded answer no setting is added. For a lasting permission no setting is added.

## Side-effects questions

1. **Over-block:** An earlier answer stays behind Details while another question is open. A yes to one single thing still counts once and does not become a lasting rule.
2. **Under-block:** An answer that arrives late from another computer does not appear sooner. The judge is a model and can still read a sentence wrongly. A filed rule can be taken back.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. Only who could open the card before sees the answer. No new right. The record of a permission opens nothing by itself. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The title, the request and the outcome of a project keep a question from standing there twice. No button changes what it does. A message that is being read, or has an attachment, keeps its own way of waiting. After a restart the full review finds what is still open.
6. **External surfaces:** The line “Answered:” with the recorded answer stands above the buttons of the card; No page looks different and no new message is sent. A permission can stand among the lasting rules, with the job still on the list.
7. **Multi-machine posture:** The page shows the copy of the computer that serves it. The computer that holds the record of the message repeats its reading.
8. **Rollback cost:** revert the commit, or one member's files. For the recorded answer: revert. The answers stay in Details, as before. For a lasting permission: revert. Rules that were filed stay and can be taken back one by one.

## Framework generality

The page reads the same card whichever program did the work. The messages are read in the same way whichever program works in the conversation.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly two of the 46 cases in its test file fail. With it all 19415 cases of the 131 named files pass, none skipped.
- Without the repair exactly eight of the 75 cases in its two test files fail. With it all 18938 cases of the 111 named files pass, none skipped.

## 6b. Operator-surface quality

An opened card has one or two lines more when an answer is recorded. No page looks different for a lasting permission.

## 6c. Delight the user

You see your answer when you open a card again, and you are asked less often for what you allowed already.

The pictures come from a real browser with invented content.

An opened card after its question was answered, with a short answer, a long one and on a closed card, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/recorded-answer/before-short-390.png
- After: upgrades/side-effects/shots/recorded-answer/after-short-390.png

- Before: upgrades/side-effects/shots/recorded-answer/before-short-1280.png
- After: upgrades/side-effects/shots/recorded-answer/after-short-1280.png

- Before: upgrades/side-effects/shots/recorded-answer/before-long-390.png
- After: upgrades/side-effects/shots/recorded-answer/after-long-390.png

- Before: upgrades/side-effects/shots/recorded-answer/before-long-1280.png
- After: upgrades/side-effects/shots/recorded-answer/after-long-1280.png

- Before: upgrades/side-effects/shots/recorded-answer/before-closed-390.png
- After: upgrades/side-effects/shots/recorded-answer/after-closed-390.png

- Before: upgrades/side-effects/shots/recorded-answer/before-closed-1280.png
- After: upgrades/side-effects/shots/recorded-answer/after-closed-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. Nothing repeats and nothing is stored. A first reading without an answer is repeated by the existing timer after ten minutes at the earliest, and only while it is open.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - See the recorded answer when you reopen a work card: 2026-12-26 #5401 "The answer Yes on a project card closes the project"; 2026-12-25 #5258 "A yes-or-no question on a card is answered with Yes"; 2026-12-31 #5768 "A card without a chat of its own leads to the chat of its project".
  - A permission for a whole kind of work is kept as a lasting rule: 2026-12-31 #5768 "A lasting yes of the owner lets an agent start unattended runs again"; 2026-12-29 #5668 "Group: a one-time request no longer becomes a lasting wish".
- **Differs:** The answer was already in Details. It now stands where the reader looks first. The list, the judge and the lasting rules existed. This sharpens one question, gives it more time and repeats a reading that got no answer.

## Constitution check

Checked for each change by 1 January 2027 (one check for the recorded answer; one check for the lasting permission), every run completed; every point is answered in the member's record: One completed check for the recorded answer against 113 standards, answered in the record, One completed check for the lasting permission with five possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/recorded-answer/before-short-390.png, upgrades/side-effects/shots/recorded-answer/after-short-390.png, upgrades/side-effects/shots/recorded-answer/before-short-1280.png, upgrades/side-effects/shots/recorded-answer/after-short-1280.png, upgrades/side-effects/shots/recorded-answer/before-long-390.png, upgrades/side-effects/shots/recorded-answer/after-long-390.png, upgrades/side-effects/shots/recorded-answer/before-long-1280.png, upgrades/side-effects/shots/recorded-answer/after-long-1280.png, upgrades/side-effects/shots/recorded-answer/before-closed-390.png, upgrades/side-effects/shots/recorded-answer/after-closed-390.png, upgrades/side-effects/shots/recorded-answer/before-closed-1280.png, upgrades/side-effects/shots/recorded-answer/after-closed-1280.png. Before, the card shows its buttons and no word of the answer. After, the question and the line Answered stand above the buttons. A long answer wraps, and the buttons stay below it in the same window. On the closed card the closing note stays apart from the answer. The garden journal is made up.

## Member: See the recorded answer when you reopen a work card

- **Harm:** On December 31 the web board hid a recorded answer inside Details when the card was opened again. The reader could not tell at a glance whether the answer had been saved.
- **Smallest change:** The opened card shows the latest recorded answer above the controls when no question is open.
- **Left out on purpose:** A question that still needs an answer keeps its own buttons. Earlier answers stay in Details while that question is open. The card does not identify who answered.

### Summary of the change

When no question is open, the sheet reads the last answered entry in journal order. It shows a nonblank answer as text above the existing actions. A project outcome takes the place of its old closing prompt.

### Decision-point inventory

An open question takes precedence. Replaced and rejected questions cannot supply an answer. The title, current request and project outcome prevent duplicate prompts. The answer itself remains visible when the prompt is already there.

### 1. Over-block

A previous answer remains behind Details while a question is open. This keeps the active question beside the buttons that answer it.

### 2. Under-block

A later blank answer cannot cause an earlier choice to appear as current. The page makes no claim about who answered.

### 3. Level-of-abstraction fit

Simplest sound route: Use the ordered questions already supplied to the sheet. The server remains responsible for recording an answer and deciding which actions are available.

### Framework generality

The browser reads the same work card structure regardless of the agent framework. There is no provider-specific path.

### 4. Signal and authority

This is a display choice. No signal controls an action. Only the existing board service can accept an answer. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The question, outcome and close note retain their own meaning. No click handler changes. Check other edits to openCard when combining work on the board.

### 6. External surfaces

Only a reader who can already open the web card sees its recorded answer. The same text was available in Details. The change brings it into view immediately, including when sharing a screen. It changes no access rules, client storage, notifications or conversation messages.

### 6b. Operator-surface quality

The answer begins on its own line. The existing controls stay underneath. The word “Answered” does not attribute a choice to the person reading it. The closed example keeps the close note separate.

### 6c. Delight the user

You can check whether your choice was recorded by reopening the card. The examples use invented cards in the isolated web sheet, in a desktop browser at phone and desktop widths in the dark theme. They do not test an installed server, a real submission, a physical phone or the light theme.

#### A short answer at 390 pixels

- Before: upgrades/side-effects/shots/recorded-answer/before-short-390.png

![Before short at 390](shots/recorded-answer/before-short-390.png)

- After: upgrades/side-effects/shots/recorded-answer/after-short-390.png

![After short at 390](shots/recorded-answer/after-short-390.png)

#### A long answer at 390 pixels

- Before: upgrades/side-effects/shots/recorded-answer/before-long-390.png

![Before long at 390](shots/recorded-answer/before-long-390.png)

- After: upgrades/side-effects/shots/recorded-answer/after-long-390.png

![After long at 390](shots/recorded-answer/after-long-390.png)

#### A closed card at 390 pixels

- Before: upgrades/side-effects/shots/recorded-answer/before-closed-390.png

![Before closed at 390](shots/recorded-answer/before-closed-390.png)

- After: upgrades/side-effects/shots/recorded-answer/after-closed-390.png

![After closed at 390](shots/recorded-answer/after-closed-390.png)

#### A short answer at 1280 pixels

- Before: upgrades/side-effects/shots/recorded-answer/before-short-1280.png

![Before short at 1280](shots/recorded-answer/before-short-1280.png)

- After: upgrades/side-effects/shots/recorded-answer/after-short-1280.png

![After short at 1280](shots/recorded-answer/after-short-1280.png)

#### A long answer at 1280 pixels

- Before: upgrades/side-effects/shots/recorded-answer/before-long-1280.png

![Before long at 1280](shots/recorded-answer/before-long-1280.png)

- After: upgrades/side-effects/shots/recorded-answer/after-long-1280.png

![After long at 1280](shots/recorded-answer/after-long-1280.png)

#### A closed card at 1280 pixels

- Before: upgrades/side-effects/shots/recorded-answer/before-closed-1280.png

![Before closed at 1280](shots/recorded-answer/before-closed-1280.png)

- After: upgrades/side-effects/shots/recorded-answer/after-closed-1280.png

![After closed at 1280](shots/recorded-answer/after-closed-1280.png)

### 7. Multi-machine posture

The sheet uses the copy returned by the serving computer. It cannot make a delayed answer from another computer arrive sooner. No record is written or transferred by opening the card.

### 8. Rollback cost

Revert this change and reload the board. Recorded answers remain in Details.

### Conclusion

The saved choice can be checked directly when the card is reopened, without changing the decision or the next question. Reopen an answered card with Details folded and compare the answer with its record. Then open a card with a newer unanswered question and check that its controls stand alone.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new work, timer, retry or approval is started by displaying the recorded text.

### Evidence pointers

tests/unit/console-work-brief.test.ts. Reopen an answered card with Details folded and compare the answer with its record. Then open a card with a newer unanswered question and check that its controls stand alone.

### Seen before

The earlier conversation card put the recorded answer below the question. The web board already avoids repeating a question that appears in the title. This change uses that placement and keeps the existing checks for repeated text.

### Constitution check

The January 1, 2027 review at 09:47 Pacific checked 113 standards in one run. It raised two points.

1. Rule 80, control placement. The phone image with the long answer shows the controls below the full text inside the 390 by 844 view. Still longer text may push those controls down. The sheet body scrolls vertically. Keeping the full text visible addresses the observed problem of reopening a card and finding no visible answer. If any question still requires a response, the earlier answer stays inside Details so it cannot push that question’s buttons down.

2. Rule 62, installed evidence. The review covers invented examples in an isolated browser. After installation, check a card following a real answer, reopen it with Details folded and compare the visible answer with the saved choice. Until then the reported problem stays open. No live answer was submitted for this review.

### Second-pass review

**Reviewer:** Project Alignment reviewed the wording and all twelve pictures independently of the author on January 1, 2027.

**Verdict:** YES for the web sheet at e5438d571e9e12f827700482be963657c7b00794 against 6830cb6c7b292169633f8ba8f08b99ced047f149. The previous card hid the answer. The revised card shows “Answered” below the question and above the buttons. The long text wraps at both widths and the closed card separates its closing note from the answer. These are invented examples in a desktop browser. A real answer on the installed page remains to be checked.

One Decision Card reviewed the code and required the earlier answer to stay in Details while any question is open. The revised code includes that condition. Project Alignment also read the revised difference and tests.

Pictures opened by Project Alignment at 390 and 1280 pixels:
- shots/recorded-answer/after-closed-1280.png
- shots/recorded-answer/after-closed-390.png
- shots/recorded-answer/after-long-1280.png
- shots/recorded-answer/after-long-390.png
- shots/recorded-answer/after-short-1280.png
- shots/recorded-answer/after-short-390.png
- shots/recorded-answer/before-closed-1280.png
- shots/recorded-answer/before-closed-390.png
- shots/recorded-answer/before-long-1280.png
- shots/recorded-answer/before-long-390.png
- shots/recorded-answer/before-short-1280.png
- shots/recorded-answer/before-short-390.png

Tier 1. Runtime file: dashboard/console/work.js. Test file: tests/unit/console-work-brief.test.ts.

- **Harm removed.** On December 31 the web board hid a recorded answer inside Details when the card was opened again. The reader could not tell at a glance whether the answer had been saved.
- **Smallest change.** The opened card shows the latest recorded answer above the controls when no question is open.
- **Left out on purpose.** A question that still needs an answer keeps its own buttons. Earlier answers stay in Details while that question is open. The card does not identify who answered.
- **Over-block and under-block.** Only the newest answered question is considered. The board never fills in missing text from an older answer.
- **Failure.** An absent question list or a blank answer leaves the existing card intact. The answer is rendered as plain text.
- **Does the server wait?** The sheet uses the questions already returned with the card. There is no extra request or delay.
- **Layer and authority.** This is a display choice. No signal controls an action. Only the existing board service can accept an answer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The sheet uses the copy returned by the serving computer. It cannot make a delayed answer from another computer arrive sooner. No record is written or transferred by opening the card.
- **External surfaces.** Only a reader who can already open the web card sees its recorded answer. The same text was available in Details. The change brings it into view immediately, including when sharing a screen. It changes no access rules, client storage, notifications or conversation messages.
- **Rollback.** Revert this change and reload the board. Recorded answers remain in Details.
- LIVE: To be looked at after the installation: reopen a card following a real answer and verify the saved text above the controls with Details folded. The isolated examples do not establish that result.

### Seen before

The earlier conversation card put the recorded answer below the question. The web board already avoids repeating a question that appears in the title. This change uses that placement and keeps the existing checks for repeated text.

### Constitution check

The January 1, 2027 review at 09:47 Pacific checked 113 standards in one run. It raised two points.

1. Rule 80, control placement. The phone image with the long answer shows the controls below the full text inside the 390 by 844 view. Still longer text may push those controls down. The sheet body scrolls vertically. Keeping the full text visible addresses the observed problem of reopening a card and finding no visible answer. If any question still requires a response, the earlier answer stays inside Details so it cannot push that question’s buttons down.

2. Rule 62, installed evidence. The review covers invented examples in an isolated browser. After installation, check a card following a real answer, reopen it with Details folded and compare the visible answer with the saved choice. Until then the reported problem stays open. No live answer was submitted for this review.

### Framework generality

The browser reads the same work card structure regardless of the agent framework. There is no provider-specific path.

## Member: A permission for a whole kind of work is kept as a lasting rule

- **Harm:** When a person gave a permission for a whole kind of future work and a job about the same person was already on the list, the first reading could file the permission as a word about that job. The permission then stood nowhere, so the person could be asked again for what they had already allowed.
- **Smallest change:** one example line in the question to the judge names the difference; the first reading uses the stronger model and gets a full minute; and a first reading without an answer is tried again after ten minutes.
- **Left out on purpose:** any change of what a permission allows: the record gives no right, and spending or sign-in changes ask as before. How promises are collected from the replies of the agent is not touched. No setting, page, route or stored form is added.

### Summary of the change

IntentJudges.ts names a yes to a whole kind of thing in the line that explains a lasting rule. IntentIntake.ts asks the stronger model for every first reading, treats an empty answer as no answer, and lets the existing timer try such a message again after ten minutes. runtime.ts gives the first reading one minute.

### Decision-point inventory

Does a yes count once or from now on? The model decides it from the message, the talk before it and the open requests. Code only checks that the quoted words stand in the message, and decides when to try again.

### 1. Over-block

A first reading counts for more of the allowance than with the light model, so that allowance can run out sooner. On the busiest ordinary day looked at, the difference is less than a twentieth of it. When it runs out, messages wait and are read the next day.

### 2. Under-block

A permission that is filed as a lasting rule by mistake would be shown to sessions as one. It gives no right by itself: a purchase or a changed sign-in is checked by its own gate, which does not read this record. The first ten are read by hand.

### 3. Level-of-abstraction fit

Simplest sound route: the first reading is the only place that sees the message together with the open requests, so the difference has to be made there. A later repair would have to find a permission that stands nowhere.

### Framework generality

The reading asks for the capable tier, not for a named program. It works the same for every program a session runs in.

### 4. Signal and authority

No new authority. The record notes what a person said and gives nobody a right. The cases hold that a purchase and a changed key still need the person after a lasting permission was filed. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The same question to the model with one line more precise, now always on the stronger model. The program checks the quoted words as before.

### 5. Interactions

The changes before this one, about the project and the answer of a request, edit the same files; the tests ran on all of them together. Messages with a picture keep their own waiting time. The second reading of the day stays and uses the same model as before.

### 6. External surfaces

None is added. The permission stands among the lasting rules, and the job stays on the list of requests.

### 7. Multi-machine posture

Each machine tries its own waiting messages again. The daily allowance counts the spending records of all machines, as before. No stored record has a new form, so an older version reads the same record.

### 8. Rollback cost

Revert the commit. No stored record has a new form. Lasting rules that were filed stay and can be taken back one by one.

### Conclusion

A permission is kept as what it is, and the job beside it is not lost. Before the landing the judge was measured on 34 invented messages, three times each: 98 of 102 answers were as wanted. To be looked at after the installation: the first ten lasting permissions on the real list, read by the drafter: the right kind, the job itself kept, and nobody given a right. A wrong one will be taken back the same day.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A message without an answer is tried at most once in ten minutes, and a used-up daily allowance ends a try without a call. A call without an answer does not count toward that allowance, but it does count toward the hourly and daily limits of the queue. The common breaker for model calls pauses them all when the provider reports a limit or stops answering. A reading that is running is not started a second time. No new timer starts.

### Evidence pointers

tests/integration/intent-alignment-routes.test.ts, tests/unit/intent-alignment-intake.test.ts. Before the landing the judge was measured on 34 invented messages, three times each: 98 of 102 answers were as wanted. To be looked at after the installation: the first ten lasting permissions on the real list, read by the drafter: the right kind, the job itself kept, and nobody given a right. A wrong one will be taken back the same day.

### Seen before

- **Searched:** the first reading of a message, the record of requests, its daily allowance, and the pull requests that changed them.
- **Found:** a lasting rule already has a record of its own, messages with a picture are already read by the stronger model, and a timer already looks at waiting messages.
- **Used again:** all three. No second record, timer or judge is made.
- **No other change** repairs this.

### Constitution check

One completed run on 1 January 2027 at 08:35 Pacific, 113 standards, five possible points, all answered.

- **The minute, the ten minutes and the reserved part have no evidence (Judgment Within Floors).** The minute is measured: answers usually took six seconds and the longest took 35. Ten minutes is the time that messages with a picture already wait for their next try; until now a message without an answer waited for the next review, so this is sooner. The finding was right about the reserved part: it had no seen harm behind it, and it was taken out before the seal.
- **Retries without a growing pause or a breaker (No Unbounded Loops).** The paper was changed here. A message is tried at most six times an hour, every call counts toward the limits of the queue, and the common breaker pauses all calls when the provider reports a limit or stops answering. The pause between two tries does not grow.
- **The bounds do not prove that the retries settle (Capacity Safety).** True for a provider that stays away: the message then stays open on purpose, because giving up would lose what a person said. The cost is held by the same limits. The sentence about the daily allowance was wrong for calls without an answer and is corrected.
- **Ten results are read by hand (No Manual Work).** Kept. It is one look after the installation, recorded as a promise with a date, and not a step that the change needs to work.
- **The measure used invented messages (the improvement loop).** Kept. A real message started this change, and real messages are private, so the cases that are kept with it are invented. The look at the first ten real ones closes that gap.

### Second-pass review

**Reviewer:** Jev read both versions of the change line by line on 1 January 2027 and drafted this record. It wrote none of the code and none of the cases, and it ran no test file. It proposed the words of the two examples in the question to the judge.

**Concur: PASS**

1. In the first version Jev asked for two additions. One is in, with a case: a message whose first reading gets no answer is tried again without waiting for the next review. The other kept a part of the daily allowance for first readings; the constitution check questioned it, no harm had been seen, and it was taken out again.
2. Identity read the source for the rights of people: the record gives nobody a right, and the approval checks for spending and sign-in do not read it.
3. Benchmark measured the judge with the final words on 34 invented messages, three times each: 98 of 102 answers as wanted. The examples in the question were exchanged late; Benchmark measured again with the new ones.
4. The stronger model counts for more of the daily allowance. That is named under Over-block.

Tier 1. Runtime file: src/intentAlignment/IntentIntake.ts, src/intentAlignment/IntentJudges.ts, src/intentAlignment/runtime.ts. Test file: tests/integration/intent-alignment-routes.test.ts, tests/unit/intent-alignment-intake.test.ts.

- **Harm removed.** When a person gave a permission for a whole kind of future work and a job about the same person was already on the list, the first reading could file the permission as a word about that job. The permission then stood nowhere, so the person could be asked again for what they had already allowed.
- **Smallest change.** One example line in the question to the judge names the difference; the first reading uses the stronger model and gets a full minute; and a first reading without an answer is tried again after ten minutes.
- **Left out on purpose.** Any change of what a permission allows: the record gives no right, and spending or sign-in changes ask as before. How promises are collected from the replies of the agent is not touched. No setting, page, route or stored form is added.
- **Over-block and under-block.** The judge can still take a permission for one single thing as a lasting one, or the other way round. Four of the 102 measured answers were not as wanted or open to dispute.
- **Failure.** An empty answer, a timeout or a used-up allowance keeps the message open. The timer tries it again after ten minutes, and the full review finds open messages after a restart. An answer that does not fit the message is refused and read again, as before.
- **Does the server wait?** The reading runs in the background, so nobody waits for it. It can take up to a minute, usually a few seconds.
- **Layer and authority.** No new authority. The record notes what a person said and gives nobody a right. The cases hold that a purchase and a changed key still need the person after a lasting permission was filed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine tries its own waiting messages again. The daily allowance counts the spending records of all machines, as before. No stored record has a new form, so an older version reads the same record.
- **External surfaces.** None is added. The permission stands among the lasting rules, and the job stays on the list of requests.
- **Rollback.** Revert the commit. No stored record has a new form. Lasting rules that were filed stay and can be taken back one by one.
- LIVE: on with the installation

### Seen before

- **Searched:** the first reading of a message, the record of requests, its daily allowance, and the pull requests that changed them.
- **Found:** a lasting rule already has a record of its own, messages with a picture are already read by the stronger model, and a timer already looks at waiting messages.
- **Used again:** all three. No second record, timer or judge is made.
- **No other change** repairs this.

### Constitution check

One completed run on 1 January 2027 at 08:35 Pacific, 113 standards, five possible points, all answered.

- **The minute, the ten minutes and the reserved part have no evidence (Judgment Within Floors).** The minute is measured: answers usually took six seconds and the longest took 35. Ten minutes is the time that messages with a picture already wait for their next try; until now a message without an answer waited for the next review, so this is sooner. The finding was right about the reserved part: it had no seen harm behind it, and it was taken out before the seal.
- **Retries without a growing pause or a breaker (No Unbounded Loops).** The paper was changed here. A message is tried at most six times an hour, every call counts toward the limits of the queue, and the common breaker pauses all calls when the provider reports a limit or stops answering. The pause between two tries does not grow.
- **The bounds do not prove that the retries settle (Capacity Safety).** True for a provider that stays away: the message then stays open on purpose, because giving up would lose what a person said. The cost is held by the same limits. The sentence about the daily allowance was wrong for calls without an answer and is corrected.
- **Ten results are read by hand (No Manual Work).** Kept. It is one look after the installation, recorded as a promise with a date, and not a step that the change needs to work.
- **The measure used invented messages (the improvement loop).** Kept. A real message started this change, and real messages are private, so the cases that are kept with it are invented. The look at the first ten real ones closes that gap.

### Framework generality

The reading asks for the capable tier, not for a named program. It works the same for every program a session runs in.
