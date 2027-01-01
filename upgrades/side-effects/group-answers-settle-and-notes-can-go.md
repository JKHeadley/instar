# Side-Effects Review — Group: answered questions leave the list, and a learned note can be taken out

**Version / slug:** `group-answers-settle-and-notes-can-go`

**Change class:** capability — ladder: not applicable: the owner removes one note by an own tap and a confirmation, no rollout switch, and nothing acts by itself

1. **Harm, one per member:** (1) A question that had its full answer could stay open for good, while a request whose promised work was still missing could be counted as done and vanish from the list. (2) A note with the wrong meaning was loaded into every later conversation. Only a change by hand in the file of the agent helped.
2. **Smallest change:** (1) The words for the judge say more exactly what an answer can settle, and an open promise is looked for before a request may be closed. LIVE: a complete answer and a pending promise are looked at in the next full review, with the evidence recorded for each. (2) One method takes the note out and keeps a mark with its key and the time; one address and one button with a confirmation stand in the sheet that exists already. LIVE: on with the installation, wherever learning from corrections is on.
3. **Left out:** (1) The review still depends on the promises on record and on the evidence it can read. It does not check each statement in a reply. (2) How preferences are learned, their order, their dates and the limit of 14 days stay as they are. The own sentences of the owner are another store and are not touched. Editing a note is not part of it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A full answer settles a question, and an open promise keeps a request open | group-answers-settle-and-notes-can-go.md | upgrades/side-effects/answers-settle-and-notes-can-go.eli16.md |
| A preference the agent learned wrongly can be removed | group-answers-settle-and-notes-can-go.md | upgrades/side-effects/answers-settle-and-notes-can-go.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both put right what the agent keeps about a person: what they have asked for, and how they like things, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the list of requests no setting is added. For the removal no setting is added.

## Side-effects questions

1. **Over-block:** A request can stay open longer: until the time of a promise has passed even if the work came early, and when only the agent says that something is finished. A correction whose message can no longer be read counts from the time it was noticed, so a late one can be taken for older than the removal.
2. **Under-block:** A promise that was never recorded cannot hold a request open. A conversation that is already open keeps what it read, and other computers follow only if they share preferences.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody gains access to a request or the right to act on one. The owner removes an own note; the address asks for the key of the agent like the list itself. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. It uses the promises and the requests that are recorded already, and adds no new record. The message that tells other computers about a withdrawal existed already and is now sent at once, not only at the next start.
6. **External surfaces:** The list of requests, whose layout stays the same; One new address for the removal of a preference, and a button with a question in the sheet.
7. **Multi-machine posture:** The review reads the same records as before, also those of other computers. Where preferences are shared between computers the removal travels through the same journal; where they are not, it counts on this computer only.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the next review judges by the earlier words; no stored data has to change. After a revert the button and the address are gone and removed notes stay removed; the older version drops the marks with its next write.

## Framework generality

The judgment reads the recorded messages and is the same for every engine behind a session. The notes are given to every engine that runs a session in the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the six planned cases of 100 fail. With it all 19453 cases of the 125 named files pass, and none is skipped.
- Without the change exactly the seven planned cases of 147 fail. With it all 23131 cases of the 344 named files pass, and 6 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the list of requests. The button, its question and the page after the removal are in the pictures.

## 6c. Delight the user

The list of open requests tells the truth, and a wrong note about you is gone with one tap.

The pictures come from a real browser with invented content.

One learned preference, the question before the removal, the page after it, and the guide, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-note-390.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-note-390.png

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-390.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-390.png

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-removed-390.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-removed-390.png

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-api-390.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-api-390.png

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-note-1280.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-note-1280.png

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-1280.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-1280.png

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-removed-1280.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-removed-1280.png

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-api-1280.png
- After: upgrades/side-effects/shots/remove-a-learned-preference/after-api-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. No look is added; the review runs as often as before. Nothing acts by itself: one tap and one confirmation remove one note.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A full answer settles a question, and an open promise keeps a request open: 2026-12-28 #5624 "A withdrawn machine leaves the list of promises".
  - A preference the agent learned wrongly can be removed: 2026-12-25 #5282 "A learned preference is written in your newest wording".
- **Differs:** The judge already read the whole answer; an open promise was not looked at before it closed a request. The list could be read before, and a removal by hand in the file was already noticed at the next start.

## Constitution check

Checked for each change by 31 December 2026 (one check for the list of requests; one check for the removal of a preference), every run completed; every point is answered in the member's record: One completed check for the list of requests with three points, all answered in the record, One completed check for the removal of a preference with eleven points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/remove-a-learned-preference/before-note-390.png, upgrades/side-effects/shots/remove-a-learned-preference/after-note-390.png, upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-390.png, upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-390.png, upgrades/side-effects/shots/remove-a-learned-preference/before-removed-390.png, upgrades/side-effects/shots/remove-a-learned-preference/after-removed-390.png, upgrades/side-effects/shots/remove-a-learned-preference/before-api-390.png, upgrades/side-effects/shots/remove-a-learned-preference/after-api-390.png, upgrades/side-effects/shots/remove-a-learned-preference/before-note-1280.png, upgrades/side-effects/shots/remove-a-learned-preference/after-note-1280.png, upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-1280.png, upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-1280.png, upgrades/side-effects/shots/remove-a-learned-preference/before-removed-1280.png, upgrades/side-effects/shots/remove-a-learned-preference/after-removed-1280.png, upgrades/side-effects/shots/remove-a-learned-preference/before-api-1280.png, upgrades/side-effects/shots/remove-a-learned-preference/after-api-1280.png. Before, the sheet of a preference only says that it can be changed or dropped in the chat. After, it has a button "Remove"; a tap asks the question, with Cancel first, and the page then shows one preference fewer. The guide table can be moved sideways at 390 points. The data is made up.

## Member: A full answer settles a question, and an open promise keeps a request open

- **Harm:** A complete answer to a question could stay on the open list, while a request with a promise still outstanding could disappear.
- **Smallest change:** Clarify what an answer can settle and check for unfinished promises before allowing the judge to close a request.
- **Left out on purpose:** The review still depends on recorded promises and available evidence. It does not verify each factual statement in a reply.

### Summary of the change

Clarify what an answer can settle and check for unfinished promises before allowing the judge to close a request.

### Decision-point inventory

The judge checks whether the whole request was answered. The review separately checks pending commitments and future times on promises of further work.

### 1. Over-block

Even a direct question about whether something is repaired, finished or working stays open if the only evidence is the agent’s own claim. Later personal confirmation and checked results retain their existing precedence.

### 2. Under-block

A partial reply, an acknowledgment, a title or a finding that leaves a repair outstanding cannot settle the whole request. Missing evidence of a promise can still limit the review.

### 3. Level-of-abstraction fit

Simplest sound route: use the existing review and its evidence. A change in the open promise flag prompts a fresh decision even if no other input changed.

### Framework generality

The review uses recorded requests, replies and commitments across conversation engines.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The existing model interprets whether the reply answers the whole request. The server checks recorded commitment status and promised times before accepting completion. No new model call or keyword test is introduced.

### 5. Interactions

A failed release read must not count as progress. Withdrawal, checked decisions and the existing challenge rules retain their precedence.

### 6. External surfaces

The existing request list can show a different status or reason. No new controls or notices are introduced. Team visibility stays the same. The owner summary includes only the owner’s requests outside confined conversations. A change of status gives nobody new permission to see a conversation or to act on a request.

### 7. Multi-machine posture

When the commitment list cannot be read, an earlier open promise linked to the request remains evidence. A fresh reading can replace it.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Questions can leave the open list when fully answered. Work that the agent still owes stays visible. The review tests cover a pending commitment, a future time, delivery, confirmation, checked proof, reopening and missing reads.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change runs inside the existing review schedule and adds no retry or independent action.

### Evidence pointers

tests/unit/intent-alignment-review.test.ts. The review tests cover a pending commitment, a future time, delivery, confirmation, checked proof, reopening and missing reads.

### Seen before

A complete explanation could be treated as unfinished work because of how the question began. A later promise could be overlooked when judging a reply.

### Constitution check

One completed run on 31 December 2026 at 20:36 Pacific checked 113 standards and raised three points.

Rule 10. The original description missed the existing judgment. The record now identifies the model that interprets the whole answer. The server restricts the available outcomes using the recorded commitment and time. It does not infer the meaning of the reply from a keyword.

Evaluation examples. These invented exchanges are regression checks on a specific change of wording. They do not enter the collection of graded real cases. They establish how the judge handled these examples only. The first wording accepted unsupported claims of completion. The revised wording kept those requests open.

Rule 123. The owner summary includes requests from the owner and excludes confined conversations. Review still uses the recorded requester and role. The change gives no additional team member access to a request or authority to act on it. The record now states that boundary.

### Second-pass review

**Reviewer:** Jobs and Projects reviewed the meaning. Claude Builder Two reviewed the code. Instar Benchmark tested the question given to the judge on invented conversations.

**Verdict:** PASS on the revised wording and code. The initial wording treated an agent confirming its own repair as a complete answer. The revision explicitly requires more evidence. The benchmark reviewer compared the tested source with the revised file byte for byte.

The code review also identified two ways a failed read could conceal an outstanding promise. A missing list now preserves an earlier open commitment. A missing release read no longer moves the recorded time of the last outcome when a request reopens. The reason for reopening replaces the earlier reason only when the request had been marked done.

Tier 1. Runtime file: src/intentAlignment/IntentJudges.ts, src/intentAlignment/IntentReview.ts. Test file: tests/unit/intent-alignment-review.test.ts.

- **Harm removed.** A complete answer to a question could stay on the open list, while a request with a promise still outstanding could disappear.
- **Smallest change.** Clarify what an answer can settle and check for unfinished promises before allowing the judge to close a request.
- **Left out on purpose.** The review still depends on recorded promises and available evidence. It does not verify each factual statement in a reply.
- **Over-block and under-block.** Even a direct question about whether something is repaired, finished or working stays open if the only evidence is the agent’s own claim. Early delivery can leave a request open until the promised time passes. A recurring commitment may keep it open longer.
- **Failure.** When release information is missing, reopening preserves the previous outcome time. The request can stay open until the information returns.
- **Does the server wait?** The full review may take until the next day to reopen an earlier decision. No additional model call is made within an evaluation.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** When the commitment list cannot be read, an earlier open promise linked to the request remains evidence. A fresh reading can replace it.
- **External surfaces.** The existing request list can show a different status or reason. No new controls or notices are introduced. Team visibility stays the same. The owner summary includes only the owner’s requests outside confined conversations. A change of status gives nobody new permission to see a conversation or to act on a request.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Check a complete answer and a pending follow-up in the next full review and compare the recorded evidence with the resulting states.

### Seen before

A complete explanation could be treated as unfinished work because of how the question began. A later promise could be overlooked when judging a reply.

### Constitution check

One completed run on 31 December 2026 at 20:36 Pacific checked 113 standards and raised three points.

Rule 10. The original description missed the existing judgment. The record now identifies the model that interprets the whole answer. The server restricts the available outcomes using the recorded commitment and time. It does not infer the meaning of the reply from a keyword.

Evaluation examples. These invented exchanges are regression checks on a specific change of wording. They do not enter the collection of graded real cases. They establish how the judge handled these examples only. The first wording accepted unsupported claims of completion. The revised wording kept those requests open.

Rule 123. The owner summary includes requests from the owner and excludes confined conversations. Review still uses the recorded requester and role. The change gives no additional team member access to a request or authority to act on it. The record now states that boundary.

### Framework generality

The review uses recorded requests, replies and commitments across conversation engines.

## Member: A preference the agent learned wrongly can be removed

- **Harm:** an agent can learn a preference with the wrong meaning. Such a note was loaded into every later conversation, and there was no button and no address to take it out. Only a change by hand in the file of the agent helped.
- **Smallest change:** one method that takes the note out and keeps a mark with its key and the time, one address, and one button with a confirmation in the sheet that exists already. The message that tells other computers about a withdrawal existed as well and is now sent at once, not only at the next start.
- **Left out on purpose:** how preferences are learned, their order, their dates and the limit of 14 days stay as they are. The owner’s own sentences are another store and are not touched. Editing a note and a list of removed notes are not part of it.

### Summary of the change

PreferencesManager.removePreference takes one note out of the file in one atomic write and keeps its key and the time. recordPreference refuses a correction that is not newer than that time. CorrectionLoopDriver hands over the time of the newest message behind a note. readPreferenceRecords lets a withdrawal count against older records of any computer. The new address calls these parts, sends the withdrawal and closes the open suggestion for a lasting memory.

### Decision-point inventory

Whether a correction is newer than the removal, by the time of the message. Whether a record of another computer is newer than the last withdrawal.

### 1. Over-block

A correction whose message is older than the removal, or from the same moment, does not bring the note back, also when it is analysed later. Where the time of a message is not known any more, the time it was noticed is used, so such a correction can count as newer than it was.

### 2. Under-block

The mark holds for one key. The same wish learned under another key is not stopped.

### 3. Level-of-abstraction fit

Simplest sound route: the class that owns the preference file also owns the removal. Every later reader takes its answer from there.

### Framework generality

An agent learns how its owner likes things from repeated corrections. Each learned preference is a short note, and the notes are loaded at the start of a conversation.

### 4. Signal and authority

Only a caller with the key of the agent reaches the address, as for the list itself. The phone of the owner or of a team member does not reach it: phones have an exact list of addresses, and this one is not on it. A memory-limited session stays refused. Nothing removes a note by itself. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The removal uses the record of withdrawals that other computers read already. The older merge of preferences, which is switched off, is not touched.

### 6. External surfaces

One button in an existing sheet, one address and one paragraph in the instructions of the agent.

### 6b. Operator-surface quality

One button is added to the sheet of a learned preference. The note stays visible while the question is asked. Nothing has to be looked up, and no key is shown.

**First contact:** Settings, What I’ve learned about you, a tap on one preference. **Words:** “Remove”, then one question and the two answers Cancel and Remove.

One page of the public guide, the reference of the server addresses, has one more row.

### 6c. Delight the user

I opened all sixteen pictures, at 390 by 844 and at 1280 by 728. All preferences in them are invented. The second pair at each width shows the same sheet before, because no question existed.

1. Clear visual hierarchy: the note first, then the explanation, then the button.
2. One obvious next action: a quiet “Remove”. Only in the question does it turn red, and Cancel stands first.
3. Calm spacing and type: the button and the question are the ones other sheets use already.
4. No internal ids or raw formatting: plain words only.
5. Both answers stand on the first screen at both widths.

On a phone the last column of the table in the reference runs past the right edge, before the change as well. A swipe over the table brings the rest into view: upgrades/side-effects/shots/remove-a-learned-preference/after-api-390-scrolled.png shows it after the swipe.

The sheet of a preference. Phone

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-note-390.png

![Before: The sheet of a preference. Phone](shots/remove-a-learned-preference/before-note-390.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-note-390.png

![After: The sheet of a preference. Phone](shots/remove-a-learned-preference/after-note-390.png)

The question before the removal. Phone

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-390.png

![Before: The question before the removal. Phone](shots/remove-a-learned-preference/before-confirm-390.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-390.png

![After: The question before the removal. Phone](shots/remove-a-learned-preference/after-confirm-390.png)

The list after the removal. Phone

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-removed-390.png

![Before: The list after the removal. Phone](shots/remove-a-learned-preference/before-removed-390.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-removed-390.png

![After: The list after the removal. Phone](shots/remove-a-learned-preference/after-removed-390.png)

The new row in the reference. Phone

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-api-390.png

![Before: The new row in the reference. Phone](shots/remove-a-learned-preference/before-api-390.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-api-390.png

![After: The new row in the reference. Phone](shots/remove-a-learned-preference/after-api-390.png)

The sheet of a preference. Computer

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-note-1280.png

![Before: The sheet of a preference. Computer](shots/remove-a-learned-preference/before-note-1280.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-note-1280.png

![After: The sheet of a preference. Computer](shots/remove-a-learned-preference/after-note-1280.png)

The question before the removal. Computer

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-1280.png

![Before: The question before the removal. Computer](shots/remove-a-learned-preference/before-confirm-1280.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-1280.png

![After: The question before the removal. Computer](shots/remove-a-learned-preference/after-confirm-1280.png)

The list after the removal. Computer

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-removed-1280.png

![Before: The list after the removal. Computer](shots/remove-a-learned-preference/before-removed-1280.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-removed-1280.png

![After: The list after the removal. Computer](shots/remove-a-learned-preference/after-removed-1280.png)

The new row in the reference. Computer

- Before: upgrades/side-effects/shots/remove-a-learned-preference/before-api-1280.png

![Before: The new row in the reference. Computer](shots/remove-a-learned-preference/before-api-1280.png)

- After: upgrades/side-effects/shots/remove-a-learned-preference/after-api-1280.png

![After: The new row in the reference. Computer](shots/remove-a-learned-preference/after-api-1280.png)

### 7. Multi-machine posture

Each computer keeps its own list. Where preferences are shared, the removal goes out at once as a withdrawal and counts on the others, also against an older copy that arrives later. The withdrawal is first written into the journal of this computer, so a lost connection only delays it. If that writing itself fails, it is repeated at the next start only for a note this computer published itself. Where preferences are not shared, the removal stays on this computer. A computer that is switched off follows when it reads the shared records again.

### 8. Rollback cost

Reverting the commit takes the button and the address away. Removed notes stay removed. The older version does not know the marks and drops them with its next write; the corrections behind a removed note are already marked as handled, so they are not learned again by that.

### Conclusion

A wrong note can be taken out, and it does not come back from old corrections. To be looked at after the installation: on a throwaway agent with invented preferences, remove one in the sheet, start a new conversation and check that the note is not loaded. The look stands in the list of owed looks, with its owner.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The mark stays in the preference file until a newer correction with the same key replaces it. The instructions reach new and existing agents through the same list of texts.

### Evidence pointers

tests/unit/PreferencesManager.test.ts, tests/unit/CorrectionLoopDriver.test.ts, tests/unit/console-learned.test.ts, tests/unit/memory-session-guard.test.ts, tests/integration/preferences-list-route.test.ts, tests/e2e/preferences-list-alive.test.ts, tests/e2e/peer-memory-two-homes.test.ts. To be looked at after the installation: on a throwaway agent with invented preferences, remove one in the sheet, start a new conversation and check that the note is not loaded. The look stands in the list of owed looks, with its owner.

### Seen before

- **In the sheet of a preference:** a button “Remove”. A tap asks once, with Cancel first. After the confirmation the sheet closes and the note is gone from the list.
- **In later conversations:** the note is not loaded any more, and it does not come back from the corrections it was learned from.
- **If the answer is unclear:** the sheet says “I couldn’t confirm removal. Refresh the list to check.”
- **Limit:** conversations that are already running keep what they read at their start.
- **Limit:** the history of corrections keeps the original correction.
- **Limit:** only computers that share preferences follow the removal. Elsewhere each computer has its own notes.
- **Limit:** the same wish in other words can be learned again after the usual repeats. In the same words it is not learned again.
- **Limit:** a memory that was already made from the note stays. A suggestion for such a memory that is still open here is closed.
- **What the owner has to do:** nothing, unless a note is wrong.

### Constitution check

One completed run on the record on 31 December 2026 at 6:56 Pacific in the evening, 113 standards, 11 possible points, all answered here:

- **No path of stages for a new ability (Maturation Path):** the owner removes one own note by a tap and a confirmation. Nothing acts by itself, so there is no behavior to try out quietly first. It is on with the installation.
- **Who may call the address (An Instar Agent Always Serves a Team):** the preferences belong to the owner of the agent. The address asks for the key of the agent, like the list itself. Phones, also those of team members, have an exact list of addresses and this one is not on it. Words of a team member never become preferences of the owner, before and after this change. The text now says so.
- **A withdrawal that is not repeated (Cross-Machine Coherence Under Degraded Conditions):** the first wording was imprecise and is changed. The withdrawal is written into the journal of this computer and travels from there, so a lost connection only delays it. Only if that writing on the own disk fails for a note of another computer is it not repeated. This is named as a limit.
- **Notes that stay on one computer (Always a Multi-Machine Entity):** whether preferences are shared is an existing setting and stays as it is. Where they are shared, the removal is shared in the same way. Where they are not, the other computers never held this note from here.
- **The time of noticing in place of the time of the message (Verify the State, Not Its Symbol):** right, and named as a limit. The time of the message is used whenever it is known. The other time is used only when the message can no longer be read. Refusing every such correction would silently lose a real wish instead. A single late correction does not bring a note back, because the corrections behind a removed note are already handled and the usual repeats are needed.
- **The limit of 14 days (Judgment Within Floors):** it belongs to the order of the notes at the start of a conversation and is not touched here. This change neither adds nor moves it.
- **The same words and other words (Intelligence Infers, Keywords Only Guard):** this change compares no words. It compares the time of a correction with the time of the removal, for the one note that was removed, and lets every newer one pass. That an already handled correction in the same words is not learned a second time was so before. The text names it, so that nobody promises the opposite.
- **Conversations already running (One Agent, Many Sessions):** they read their notes at the start, for every change of a note, not only for a removal. The question before the removal speaks of future conversations only, and the agent’s instructions say that current ones keep their copies.
- **The owner is asked to refresh (The Person Decides; the Agent Does the Rest):** this sentence comes only when no clear answer arrived. After a clear answer the page reads the list again by itself. Reading the list again in the unclear case would meet the same connection that has just failed, and the sheet with the note stays open for a second try.
- **Proof before the conclusion (Live-User-Channel Proof Before Done):** the conclusion does not rest on the later look. One case starts the real server, removes a note through its address and reads what the next conversation is given: the note is not in it. Another case taps the real page, with its question and Cancel. The look afterwards repeats this on an installed agent.
- **The look after the installation (No Deferrals):** it stands in the list of owed looks with its owner, Claude Builder One.

### Second-pass review

**Reviewer:** Jev for the code, Dashboard Makeover for the page, not the author

**Verdict:** CODE PASS on December 31, 2026, read on ec16839bca7ad6270e597bae84957e3c8697e1bf

1. A first form asked with a window of the browser. The question now stands in the sheet, with Cancel first, and a double tap sends one request.
2. A late old record of a third computer could hide a valid newer one. Now the newest record after the withdrawal counts, and a case with three computers holds it.
3. The mark holds for one key. What keeps the note out is that the corrections behind it are marked as handled.
4. Said again in the same words, the wish is not learned again. In other words it can be, after the usual repeats. The record says so.
5. If writing the withdrawal for the other computers fails, it is repeated at the next start only for a note this computer published itself.
6. Carried to a newer base: every changed line is equal. One case stands at another place in its file, and two lines of text describe the new address.
7. This is a reading of the code. The test runs are listed apart.
8. All sixteen pictures were **opened by the reviewer**, Dashboard Makeover, on December 31, 2026: `upgrades/side-effects/shots/remove-a-learned-preference/before-note-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-note-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/before-note-1280.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-note-1280.png`, `upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/before-confirm-1280.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-confirm-1280.png`, `upgrades/side-effects/shots/remove-a-learned-preference/before-removed-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-removed-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/before-removed-1280.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-removed-1280.png`, `upgrades/side-effects/shots/remove-a-learned-preference/before-api-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-api-390.png`, `upgrades/side-effects/shots/remove-a-learned-preference/before-api-1280.png`, `upgrades/side-effects/shots/remove-a-learned-preference/after-api-1280.png`. Dashboard Makeover: “approve the dashboard at both widths, where Cancel comes first, the confirmation explains what stays, and removing only the shells preference leaves the tea preference and a count of one.” For the guide page on a phone one more capture was opened, `upgrades/side-effects/shots/remove-a-learned-preference/after-api-390-scrolled.png`: “the full explanation, including “GET /preferences” and “share preferences.”, is readable after scrolling the table sideways.” All preferences in them are invented.

Tier 1. Runtime file: dashboard/console/learned-model.js, dashboard/console/learned.js, src/commands/server.ts, src/core/PeerMemoryReads.ts, src/core/PreferencesManager.ts, src/core/WriteDomainRegistry.ts, src/data/awareness/remove-learned-preference.md, src/monitoring/CorrectionLoopDriver.ts, src/server/CapabilityIndex.ts, src/server/routes.ts. Test file: tests/unit/PreferencesManager.test.ts, tests/unit/CorrectionLoopDriver.test.ts, tests/unit/console-learned.test.ts, tests/unit/memory-session-guard.test.ts, tests/integration/preferences-list-route.test.ts, tests/e2e/preferences-list-alive.test.ts, tests/e2e/peer-memory-two-homes.test.ts.

- **Harm removed.** An agent can learn a preference with the wrong meaning. Such a note was loaded into every later conversation, and there was no button and no address to take it out. Only a change by hand in the file of the agent helped.
- **Smallest change.** One method that takes the note out and keeps a mark with its key and the time, one address, and one button with a confirmation in the sheet that exists already. The message that tells other computers about a withdrawal existed as well and is now sent at once, not only at the next start.
- **Left out on purpose.** How preferences are learned, their order, their dates and the limit of 14 days stay as they are. The owner’s own sentences are another store and are not touched. Editing a note and a list of removed notes are not part of it.
- **Over-block and under-block.** Over-block and under-block: which corrections are refused after a removal.
- **Failure.** If the file cannot be read, nothing is removed and the address answers with an error. If the note was removed but the open memory suggestion could not be closed, the address also answers with an error, and the page asks to refresh the list. If the withdrawal for the other computers cannot be written, the note is gone here only.
- **Does the server wait?** Nobody waits for another computer. The removal is written here first, and the message to the others goes out beside it.
- **Layer and authority.** Only a caller with the key of the agent reaches the address, as for the list itself. The phone of the owner or of a team member does not reach it: phones have an exact list of addresses, and this one is not on it. A memory-limited session stays refused. Nothing removes a note by itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer keeps its own list. Where preferences are shared, the removal goes out at once as a withdrawal and counts on the others, also against an older copy that arrives later. The withdrawal is first written into the journal of this computer, so a lost connection only delays it. If that writing itself fails, it is repeated at the next start only for a note this computer published itself. Where preferences are not shared, the removal stays on this computer. A computer that is switched off follows when it reads the shared records again.
- **External surfaces.** One button in an existing sheet, one address and one paragraph in the instructions of the agent.
- **Rollback.** Reverting the commit takes the button and the address away. Removed notes stay removed. The older version does not know the marks and drops them with its next write; the corrections behind a removed note are already marked as handled, so they are not learned again by that.
- LIVE: on with the installation, wherever learning from corrections is on

### Seen before

- **In the sheet of a preference:** a button “Remove”. A tap asks once, with Cancel first. After the confirmation the sheet closes and the note is gone from the list.
- **In later conversations:** the note is not loaded any more, and it does not come back from the corrections it was learned from.
- **If the answer is unclear:** the sheet says “I couldn’t confirm removal. Refresh the list to check.”
- **Limit:** conversations that are already running keep what they read at their start.
- **Limit:** the history of corrections keeps the original correction.
- **Limit:** only computers that share preferences follow the removal. Elsewhere each computer has its own notes.
- **Limit:** the same wish in other words can be learned again after the usual repeats. In the same words it is not learned again.
- **Limit:** a memory that was already made from the note stays. A suggestion for such a memory that is still open here is closed.
- **What the owner has to do:** nothing, unless a note is wrong.

### Constitution check

One completed run on the record on 31 December 2026 at 6:56 Pacific in the evening, 113 standards, 11 possible points, all answered here:

- **No path of stages for a new ability (Maturation Path):** the owner removes one own note by a tap and a confirmation. Nothing acts by itself, so there is no behavior to try out quietly first. It is on with the installation.
- **Who may call the address (An Instar Agent Always Serves a Team):** the preferences belong to the owner of the agent. The address asks for the key of the agent, like the list itself. Phones, also those of team members, have an exact list of addresses and this one is not on it. Words of a team member never become preferences of the owner, before and after this change. The text now says so.
- **A withdrawal that is not repeated (Cross-Machine Coherence Under Degraded Conditions):** the first wording was imprecise and is changed. The withdrawal is written into the journal of this computer and travels from there, so a lost connection only delays it. Only if that writing on the own disk fails for a note of another computer is it not repeated. This is named as a limit.
- **Notes that stay on one computer (Always a Multi-Machine Entity):** whether preferences are shared is an existing setting and stays as it is. Where they are shared, the removal is shared in the same way. Where they are not, the other computers never held this note from here.
- **The time of noticing in place of the time of the message (Verify the State, Not Its Symbol):** right, and named as a limit. The time of the message is used whenever it is known. The other time is used only when the message can no longer be read. Refusing every such correction would silently lose a real wish instead. A single late correction does not bring a note back, because the corrections behind a removed note are already handled and the usual repeats are needed.
- **The limit of 14 days (Judgment Within Floors):** it belongs to the order of the notes at the start of a conversation and is not touched here. This change neither adds nor moves it.
- **The same words and other words (Intelligence Infers, Keywords Only Guard):** this change compares no words. It compares the time of a correction with the time of the removal, for the one note that was removed, and lets every newer one pass. That an already handled correction in the same words is not learned a second time was so before. The text names it, so that nobody promises the opposite.
- **Conversations already running (One Agent, Many Sessions):** they read their notes at the start, for every change of a note, not only for a removal. The question before the removal speaks of future conversations only, and the agent’s instructions say that current ones keep their copies.
- **The owner is asked to refresh (The Person Decides; the Agent Does the Rest):** this sentence comes only when no clear answer arrived. After a clear answer the page reads the list again by itself. Reading the list again in the unclear case would meet the same connection that has just failed, and the sheet with the note stays open for a second try.
- **Proof before the conclusion (Live-User-Channel Proof Before Done):** the conclusion does not rest on the later look. One case starts the real server, removes a note through its address and reads what the next conversation is given: the note is not in it. Another case taps the real page, with its question and Cancel. The look afterwards repeats this on an installed agent.
- **The look after the installation (No Deferrals):** it stands in the list of owed looks with its owner, Claude Builder One.

### Framework generality

An agent learns how its owner likes things from repeated corrections. Each learned preference is a short note, and the notes are loaded at the start of a conversation.
