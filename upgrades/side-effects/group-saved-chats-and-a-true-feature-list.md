# Side-Effects Review — Group: The start page leads to saved chats, and the feature list says off for a feature that is off

**Version / slug:** `group-saved-chats-and-a-true-feature-list`

**Change class:** correction — corrects: observed: Without a connection to the agent, the start page of the web console showed only a button to unlock, and that button cannot work then.; The list of features on trial showed thirteen features as running that were off. — surface: the start page of the web console and the rung of a feature in the maturation ladder

1. **Harm, one per member:** (1) The chats saved in the browser were there, but no link led to them. Only a person who knew the address of the chat page could open them. (2) The weekly feature review reads this list and decides from it what to switch on next. One feature that was off even counted as ready for the next step.
2. **Smallest change:** (1) When the agent cannot be reached, the start page says so and shows one button that leads to the chats saved in this browser. When the agent is silent for five seconds, that button is added and the button to unlock stays. (2) The list could already say that only a written yes counts. The entries concerned now say it. Two entries also say that the feature only practises until it is told otherwise, and the per-prompt delta names the proof it still lacks.
3. **Left out:** (1) When the agent answers, also with an error, the page stays as it is today. What is saved, for how long and who may read it does not change. (2) No logic changes and no feature is switched on or off. An earlier, much larger attempt with a new field, an alarm and a check over every setting is not needed for this fault.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The start page leads to your saved chats when the agent cannot be reached | group-saved-chats-and-a-true-feature-list.md | upgrades/side-effects/saved-chats-and-a-true-feature-list.eli16.md |
| The feature list says off for a feature that is off | group-saved-chats-and-a-true-feature-list.md | upgrades/side-effects/saved-chats-and-a-true-feature-list.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both show what is true at the place where it is read: that the agent cannot be reached, and that a feature is off, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the start page no setting is added. For the feature list no setting is added.

## Side-effects questions

1. **Over-block:** On the signed-in page an agent that gives no answer for twenty seconds counts as not reached. Try again asks once more. None known. An entry reads as running again as soon as its setting says true.
2. **Under-block:** If the saved chats cannot be read, the sentence and Try again stand there without the button. An entry outside the ones named here can still read as running for a blank setting. That work is tracked.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The existing check of sign-in, device and expiry decides whether a saved chat may be shown, and the button appears only then. It gives no right and switches nothing. The review still decides by its own rules. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The page to unlock is drawn first, as today, and waits for nothing. A late answer draws nothing once the person has gone to another page. The rule that reads an entry is the same as before. Each computer reads its own settings.
6. **External surfaces:** One read of the public address that says whether the agent answers, without any sign-in and for at most five seconds; The state of these features in the maturation ladder and in the weekly review.
7. **Multi-machine posture:** The page speaks about the computer that serves it. It asks no other computer. Each computer shows the state of its own settings, as before.
8. **Rollback cost:** revert the commit, or one member's files. For the start page: revert and reload the page. Nothing is stored. For the feature list: revert. No data has to be repaired.

## Framework generality

The browser draws the page the same way whichever program runs the sessions. The list is the same for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly eighteen of the 73 cases in its test file fail. With it all 26280 cases of the 475 named files pass, none skipped.
- Without the repair exactly sixteen of the 96 cases in its two test files fail. With it all 20031 cases of the 145 named files pass, none skipped.

## 6b. Operator-surface quality

Without a connection the start page shows one sentence, a button to the saved chats and Try again. No screen changes. The list shows another word for the features concerned.

## 6c. Delight the user

The connection is gone, and the start page still leads you to the chats you have read.

The pictures come from a real browser with invented content.

The start page without a connection, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/before-390.png
- After: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/after-390.png

- Before: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/before-1280.png
- After: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. One read is made when the page to unlock is drawn. It ends after five seconds at the latest, and nothing repeats it. No timer, start or repeat is added.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The start page leads to your saved chats when the agent cannot be reached: 2027-01-01 #5810 "The web page opens without a connection"; 2027-01-01 #5811 "Group: saved web chats keep their photos and files"; 2026-12-30 #5710 "A chat on the web opens at once".
  - The feature list says off for a feature that is off: 2026-12-28 #5593 "A feature with an open condition is not called ready"; 2026-12-31 #5748 "Three features are judged by what their records hold"; 2026-12-30 #5703 "A reader that only watched is taken off the way to every agent".
- **Differs:** The saved chats and the page that lists them existed. Only the way from the start page was missing. Other entries already said that only a written yes counts. The entries concerned now say it too.

## Constitution check

Checked for each change by 1 January 2027 (one check for the start page; one check for the feature list), every run completed; every point is answered in the member's record: One completed check for the start page against 113 standards with three possible points; one changed the page before the seal, the others are answered in the record, One completed check for the feature list against 113 standards with two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/before-390.png, upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/after-390.png, upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/before-1280.png, upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/after-1280.png. Before, the page shows only the button to unlock. After, it says that the agent could not be reached and leads to the saved chats. The chats behind the pictures are made up.

## Member: The start page leads to your saved chats when the agent cannot be reached

- **Harm:** Without a connection to your agent the start page of the web console shows only "Unlock", and that button cannot work then. The chats saved in the browser are there, but no link leads to them.
- **Smallest change:** When the agent cannot be reached, the start page says so and shows one button that leads to the chats saved in this browser. When the agent is silent for five seconds, that button is added and the button to unlock stays.
- **Left out on purpose:** When the agent answers, also with an error, the page stays as it is today. What is saved, for how long and who may read it does not change.

### Summary of the change

When the agent cannot be reached, the start page says so and shows one button that leads to the chats saved in this browser. When the agent is silent for five seconds, that button is added and the button to unlock stays.

### Decision-point inventory

When the agent answers, also with an error, the page stays as it is today. What is saved, for how long and who may read it does not change.

### 1. Over-block

None: nothing is refused. An answer of the agent, also 401, 403, 404, 500 or 503, leaves the page of today.

### 2. Under-block

Someone who has never opened a chat in this browser finds no button. Large photos and files still need the agent.

### 3. Level-of-abstraction fit

Simplest sound route: In the browser, on the one page where the dead end was.

### Framework generality

Who sees it: a person who opens the start page of the web console while the agent cannot be reached.

### 4. Signal and authority

No one sees more than before. The button appears only when the existing check of sign-in, device and expiry gives a saved chat. The check of the agent carries no sign-in. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. An answer or none decides.

### 5. Interactions

The saved chats, their removal at sign-out and the kept files of the page are not touched. The line at the top that says the console is connecting stays as it is. A late answer changes nothing when the person has gone to another page.

### 6. External surfaces

Who sees it: a person who opens the start page of the web console while the agent cannot be reached.

### 6b. Operator-surface quality

The page asks for nothing new. One button that cannot work at that moment gives way to one that can.

### 6c. Delight the user

Instead of a dead end you reach your saved chats with one tap. The chat in the trial is invented.

- Before: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/before-390.png

![Phone, agent not reached, before](shots/console-start-page-leads-to-saved-chats/before-390.png)

- After: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/after-390.png

![Phone, agent not reached, after](shots/console-start-page-leads-to-saved-chats/after-390.png)

- Before: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/before-1280.png

![Computer, agent not reached, before](shots/console-start-page-leads-to-saved-chats/before-1280.png)

- After: upgrades/side-effects/shots/console-start-page-leads-to-saved-chats/after-1280.png

![Computer, agent not reached, after](shots/console-start-page-leads-to-saved-chats/after-1280.png)

### 7. Multi-machine posture

The page to unlock is drawn at once, as today. Then the page asks one public address once whether the agent answers, without any sign-in and for at most five seconds. Only a failed request or the answers 502, 504 and 520 to 530 of a tunnel bring the new view. Without an answer in five seconds only the button to the saved chats is added. On the signed-in page a read that fails, ends with one of these answers or gets none within its existing twenty seconds brings the new view too. Whether the button stands there is asked of the same reader the page of saved chats uses.

### 8. Rollback cost

Revert the commit. Nothing is stored and no setting is added.

### Conclusion

The change is ready. In a trial with an invented chat the start page led to the saved chat without a server. The installed page is looked at after the installation. In Chromium with an invented server and an invented chat: with the server gone, and with the answer 530 of a tunnel, the start page showed the sentence and the button, and the button opened the list of saved chats. Before: only the button to unlock. With nothing saved there was no button. When the server answered with the error 500 or after three seconds, the page was the one of today. When it answered only after six and a half seconds, the button to unlock stayed and the button to the saved chats was added after five. When the server came back, the ordinary page returned by itself after about two seconds.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. When the agent answers, also with an error, the page stays as it is today. What is saved, for how long and who may read it does not change.

### Evidence pointers

tests/unit/console-conversations-dom.test.ts. In Chromium with an invented server and an invented chat: with the server gone, and with the answer 530 of a tunnel, the start page showed the sentence and the button, and the button opened the list of saved chats. Before: only the button to unlock. With nothing saved there was no button. When the server answered with the error 500 or after three seconds, the page was the one of today. When it answered only after six and a half seconds, the button to unlock stayed and the button to the saved chats was added after five. When the server came back, the ordinary page returned by itself after about two seconds.

### Seen before

Without a connection to your agent the start page of the web console shows only "Unlock", and that button cannot work then. The chats saved in the browser are there, but no link leads to them.

### Constitution check

One completed run on 1 January 2027, 113 standards, three possible points.

- Judgment Within Floors: right, changed before the seal. The first revisions took the button to unlock away after five seconds of silence, also from an agent that is only slow. Now that button stays, and the way to the saved chats is added beside it.
- Verify the State, Not Its Symbol: kept. The console already treats 502, 504 and 520 to 530 as the answers of a front that could not reach the agent in its other parts, and this page uses the same function. The address asked from the page to unlock gives none of them itself. On the signed-in page the agent can answer 502 when a history cannot be fetched from another computer; that part of the page keeps its own sentence and never shows the new view.
- Live-User-Channel Proof Before Done: kept. The paper says what was tried and where, and that the installed page is looked at after the installation. Nobody is told that it is done before that look.

### Second-pass review

**Reviewer:** App Performance (non-author of the draft) read the code of all revisions and tried the page in a real browser.

**Verdict:** PASS on the code of the final revision; the lines the reviewer proposed were read by another session.

On 1 January 2027 the reviewer read the first revision, tried it and asked for two changes. The sentence "There is no connection." was untrue when only the agent's computer is off or slow; it now says that the agent could not be reached. The two buttons touched each other; they now stand in the button row the console already has. The reviewer proposed both lines, and a second session read them and put them in. Before the seal the reviewer also proposed that an agent which is only silent for five seconds keeps its button to unlock. Increasing Throughput, who wrote none of these lines, read them: PASS. The browser trial was repeated on that version; its bytes are those of the final revision.

The trial ran in Chromium with an invented server and an invented chat: the server answers, answers with an error, answers after three seconds and after six and a half, does not answer at all, a tunnel answers for it, no chat is saved, and the server comes back. All were as planned.

Design Standards (non-author) walked through the page of the final revision in Chrome at both sizes on 1 January 2027, six cases: PASS, the saved chat could be opened and read without the agent. Design Standards also opened the pictures of this paper: yes. They are before-390.png, after-390.png, before-1280.png and after-1280.png.

Tier 1. Runtime file: One script of the console (dashboard/console/conversations.js) and its test file.. Test file: tests/unit/console-conversations-dom.test.ts.

- **Harm removed.** Without a connection to your agent the start page of the web console shows only "Unlock", and that button cannot work then. The chats saved in the browser are there, but no link leads to them.
- **Smallest change.** When the agent cannot be reached, the start page says so and shows one button that leads to the chats saved in this browser. When the agent is silent for five seconds, that button is added and the button to unlock stays.
- **Left out on purpose.** When the agent answers, also with an error, the page stays as it is today. What is saved, for how long and who may read it does not change.
- **Over-block and under-block.** On the signed-in page an agent that gives no answer for twenty seconds counts as not reached; Try again asks once more.
- **Failure.** If the saved chats cannot be read, the sentence and Try again stand there without the button. If the check itself fails, the agent counts as not reached; if it is only silent, the button to unlock stays.
- **Does the server wait?** The page of today is drawn first and waits for nothing. The check runs beside it.
- **Layer and authority.** No one sees more than before. The button appears only when the existing check of sign-in, device and expiry gives a saved chat. The check of the agent carries no sign-in. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page to unlock is drawn at once, as today. Then the page asks one public address once whether the agent answers, without any sign-in and for at most five seconds. Only a failed request or the answers 502, 504 and 520 to 530 of a tunnel bring the new view. Without an answer in five seconds only the button to the saved chats is added. On the signed-in page a read that fails, ends with one of these answers or gets none within its existing twenty seconds brings the new view too. Whether the button stands there is asked of the same reader the page of saved chats uses.
- **External surfaces.** Who sees it: a person who opens the start page of the web console while the agent cannot be reached.
- **Rollback.** Revert the commit. Nothing is stored and no setting is added.
- LIVE: on with the installation

### Seen before

Without a connection to your agent the start page of the web console shows only "Unlock", and that button cannot work then. The chats saved in the browser are there, but no link leads to them.

### Constitution check

One completed run on 1 January 2027, 113 standards, three possible points.

- Judgment Within Floors: right, changed before the seal. The first revisions took the button to unlock away after five seconds of silence, also from an agent that is only slow. Now that button stays, and the way to the saved chats is added beside it.
- Verify the State, Not Its Symbol: kept. The console already treats 502, 504 and 520 to 530 as the answers of a front that could not reach the agent in its other parts, and this page uses the same function. The address asked from the page to unlock gives none of them itself. On the signed-in page the agent can answer 502 when a history cannot be fetched from another computer; that part of the page keeps its own sentence and never shows the new view.
- Live-User-Channel Proof Before Done: kept. The paper says what was tried and where, and that the installed page is looked at after the installation. Nobody is told that it is done before that look.

### Framework generality

Who sees it: a person who opens the start page of the web console while the agent cannot be reached.

## Member: The feature list says off for a feature that is off

- **Harm:** The weekly feature review reads a list of every feature that is still on its way and decides from it what to switch on next. For a blank setting that list applied the rule for development agents and said "running". The code of thirteen listed features only starts on a written yes, so the list called them running while they were off, and one of them even ready for the next step.
- **Smallest change:** The list could already say that only a written yes counts. Those entries now say it. Two entries also say that the feature only practises until it is told otherwise, and the per-prompt delta names the proof it still lacks. No logic changes.
- **Left out on purpose:** An earlier attempt added a new field, an alarm and a check over every setting, about 2,700 lines. None of that is needed for this fault.

### Summary of the change

In src/data/feature-ladders.json the entries whose code starts only on an explicit true carry `"on": true`. Two entries carry `dryRunDefault`. The per-prompt delta carries an open condition. The comment in MaturationLadder.ts says what `on: true` means for a blank setting.

### Decision-point inventory

Which entries carry the word: those whose code compares the setting with true. One of the thirteen, the meeting transcripts, has no program yet and is off for that reason.

### 1. Over-block

None.

### 2. Under-block

The list is not checked as a whole. Seven more entries of the same kind are known and are not part of this change; they are tracked as CMT-17224.

### 3. Level-of-abstraction fit

Simplest sound route: The fact belongs to the entry of the feature, where the path of its setting already stands.

### Framework generality

The list is the same for every framework.

### 4. Signal and authority

It gives no right and switches nothing. The list informs a review, which still decides by its own rules. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Whether a setting says true is a comparison. It asks for no judgment.

### 5. Interactions

Features that follow the development-agent rule keep reading as they did. Entries with a parent switch still need the parent first.

### 6. External surfaces

The state of these features in the maturation ladder and in the weekly review. No message to a person.

### 7. Multi-machine posture

Each computer reads its own settings, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

For the named features the list and the code now say the same. Without the change, sixteen cases fail: thirteen features read as running on a development agent with nothing set, two cases read a practising restart as real, and the per-prompt delta names no missing proof.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It starts nothing by itself.

### Evidence pointers

tests/unit/MaturationLadder.test.ts and tests/unit/machine-maintenance-fleet.test.ts. Without the change, sixteen cases fail: thirteen features read as running on a development agent with nothing set, two cases read a practising restart as real, and the per-prompt delta names no missing proof.

### Seen before

- **Searched:** the earlier attempt at the same fault and the readings of each setting in the code.
- **Found:** The reader already knew `on: true` for other entries.
- **Difference:** The same word is now used for these entries, and no new field is needed.

### Constitution check

One completed run on 1 January 2027, 113 standards, two possible points.

- **No Deferrals:** right. The seven other entries of this kind had been named without a tracked promise. They are now tracked as CMT-17224, owned by the Jobs and Projects session, with the day by which the second change is ready. This change is complete for the entries it names, and the paper does not say that the whole list is right.
- **Verify the State, Not Its Symbol:** right for the meeting transcripts. Before this change their entry read as running with nothing set; now it reads as off. With a written yes it would still read as running, although no program exists. That part is included in CMT-17224.

### Second-pass review

**Reviewer:** Constitutional Alignment read the code on 1 January 2027. It wrote none of it and ran no tests.

**Verdict:** PASS on the code

1. Each of the thirteen entries was held against the place in the code that reads its setting. All start only on a written yes; the meeting transcripts have no program yet.
2. The stuck-machine check has no switch of its own and practises until it is told otherwise. Its entry now says so, and one older expectation in the fleet test followed.
3. The per-prompt delta names its missing proof, so that it does not read as ready for its first step.
4. Seven more entries of this kind are known, stay outside this change and are tracked as CMT-17224.

Tier 1. Runtime file: src/data/feature-ladders.json and src/monitoring/MaturationLadder.ts (a comment). Test file: tests/unit/MaturationLadder.test.ts and tests/unit/machine-maintenance-fleet.test.ts.

- **Harm removed.** The weekly feature review reads a list of every feature that is still on its way and decides from it what to switch on next. For a blank setting that list applied the rule for development agents and said "running". The code of thirteen listed features only starts on a written yes, so the list called them running while they were off, and one of them even ready for the next step.
- **Smallest change.** The list could already say that only a written yes counts. Those entries now say it. Two entries also say that the feature only practises until it is told otherwise, and the per-prompt delta names the proof it still lacks. No logic changes.
- **Left out on purpose.** An earlier attempt added a new field, an alarm and a check over every setting, about 2,700 lines. None of that is needed for this fault.
- **Over-block and under-block.** None known. An entry reads as running again as soon as its setting says true.
- **Failure.** The list is data. If it cannot be read, the page says so, as before.
- **Does the server wait?** None.
- **Layer and authority.** It gives no right and switches nothing. The list informs a review, which still decides by its own rules. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer reads its own settings, as before.
- **External surfaces.** The state of these features in the maturation ladder and in the weekly review. No message to a person.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** the earlier attempt at the same fault and the readings of each setting in the code.
- **Found:** The reader already knew `on: true` for other entries.
- **Difference:** The same word is now used for these entries, and no new field is needed.

### Constitution check

One completed run on 1 January 2027, 113 standards, two possible points.

- **No Deferrals:** right. The seven other entries of this kind had been named without a tracked promise. They are now tracked as CMT-17224, owned by the Jobs and Projects session, with the day by which the second change is ready. This change is complete for the entries it names, and the paper does not say that the whole list is right.
- **Verify the State, Not Its Symbol:** right for the meeting transcripts. Before this change their entry read as running with nothing set; now it reads as off. With a written yes it would still read as running, although no program exists. That part is included in CMT-17224.

### Framework generality

The list is the same for every framework.
