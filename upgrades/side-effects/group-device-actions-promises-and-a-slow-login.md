# Side-Effects Review — Group: a device says the action first, a promise names its computer, a slow login rests

**Version / slug:** `group-device-actions-promises-and-a-slow-login`

**Change class:** correction — corrects: observed: a device could show a technical request before explaining the action, and two computers could have a promise with the same number while the delivery button did not say which one it would update; on 28 December 2026 short checks went again and again to the same Codex login although it had become slow, and ran out of time one after another — surface: the approval card on a device, the older list of promises and the web chat and the short checks of the server that use a Codex login, among them the check of a message before it is sent

1. **Harm, one per member:** (1) A device could show a technical request before it said what the action is. Two computers could have a promise with the same number, and the old delivery button did not say which of the two it would update. (2) With several Codex logins, all short questions of the server go to one of them. If that login becomes slow, every question waits until its time runs out and the next one goes to the same login. A person then waits for an answer that is already written.
2. **Smallest change:** (1) The card begins with a plain sentence about the action, and the exact request stands behind a tap. The delivery button names the computer that holds the promise, and the web chat can prepare a question about a promise that the person can edit. LIVE: with the installation, after a fresh load of the page. (2) The server measures the short questions that it asks anyway, for each login and model. A login that is clearly slower than usual rests for fifteen minutes and the next question goes to another one; after one question that ran out of time the rest is one minute. LIVE: on with the installation.
3. **Left out:** (1) The person still decides whether to approve an action or to send a question. The checks of permission and identity do not change. (2) Which login comes first is chosen as before. Questions over thirty seconds are not measured, no login is signed out or changed, and no question is asked only to measure.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A device request says the action first, and a promise names its computer | group-device-actions-promises-and-a-slow-login.md | upgrades/side-effects/device-actions-promises-and-a-slow-login.eli16.md |
| A slow login rests for short checks | group-device-actions-promises-and-a-slow-login.md | upgrades/side-effects/device-actions-promises-and-a-slow-login.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** they are finished and touch no common file, so one run tests them together, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the device card a revert and a fresh load do. For the slow login a revert does.

## Side-effects questions

1. **Over-block:** An older server may send only the technical text; the card then keeps it behind the tap. A login can rest although it is quick again; one real question finds that after fifteen minutes at the latest.
2. **Under-block:** If the computer that holds a promise cannot be reached, the list has to be loaded again; the page never tries the same number on another computer. After a restart the usual times are not known yet; until twenty calls are counted only a question that ran out of time moves the next one.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Opening the exact request approves nothing, and a prepared question is never sent by the page. It chooses between logins that may already be used and never changes what a check decides. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The server compares the named computer with the stored record before it marks a promise as delivered; the guide for agents and its update say the same. The hold for a used-up allowance stays as it is. When every login rests, the rest is ignored.
6. **External surfaces:** The approval card, the delivery button in the older list, and a prepared question in the message box of an empty chat; One more field in the hourly log of these calls, with the reason of a rest.
7. **Multi-machine posture:** A delivery names the computer that holds the promise, and the server compares it with the record; an old local record without a name belongs to the computer that answers. Every computer measures its own calls and lets a login rest only for itself.
8. **Rollback cost:** revert the commit, or one member's files. Promises that were marked as delivered keep that after a revert. The memory of the times is gone with a restart; an older version ignores the new field in the hourly log.

## Framework generality

The device card and the promises are the same for every framework. The slow login concerns only checks that run through a Codex login; other providers have their own breakers.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The device card and the promises: without the repair but with the new tests, joined with main, on a Linux machine on 29 December 2026: 131 of 139 cases of the four test files pass and exactly eight fail. With the repair, joined with main, on the Mac mini and the MacBook Pro on 29 December 2026, taken over two runs: all 34090 cases of the 1464 named files pass (27777 unit, 4869 integration, 1444 end to end), 6 more are switched off in main itself, before this change.
- The slow login: without the repair but with the new tests, joined with main, on the MacBook Pro on 29 December 2026: 43 of 60 cases of the four test files pass and exactly seventeen fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52581737582) and the Mac mini on 29 December 2026: all 1347 cases of the 92 named files pass (1268 unit, 41 integration, 38 end to end), 3 more are switched off in main itself, before this change.

## 6b. Operator-surface quality

The approval card, the older list of promises and the message box of the web chat. No page for the slow login.

## 6c. Delight the user

The person reads what a yes does, and waits less for a message that is already written.

The pictures come from a real browser with invented content.

The approval card on a device, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/device-actions-and-promises/approval-before-390.png
- After: upgrades/side-effects/shots/device-actions-and-promises/approval-after-390.png
- Before: upgrades/side-effects/shots/device-actions-and-promises/approval-before-1280.png
- After: upgrades/side-effects/shots/device-actions-and-promises/approval-after-1280.png

The delivery button in the older list of promises, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/device-actions-and-promises/delivery-before-390.png
- After: upgrades/side-effects/shots/device-actions-and-promises/delivery-after-390.png
- Before: upgrades/side-effects/shots/device-actions-and-promises/delivery-before-1280.png
- After: upgrades/side-effects/shots/device-actions-and-promises/delivery-after-1280.png

A question about a promise, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/device-actions-and-promises/question-before-390.png
- After: upgrades/side-effects/shots/device-actions-and-promises/question-after-390.png
- Before: upgrades/side-effects/shots/device-actions-and-promises/question-before-1280.png
- After: upgrades/side-effects/shots/device-actions-and-promises/question-after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The device card and the promises add no loop or timer. The slow login is tried at most once in fifteen minutes, with a question that is asked anyway.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The page knew the exact request and the computer already, but said neither in plain words. The choice of the login knew a used-up allowance, but not a slow answer.

## Constitution check

Checked for each change by 29 December 2026 (one check for the device card and the promises; one check for the slow login), every run completed; every point is answered in the member's record: One completed check for the device card and the promises against 113 standards with two points, both answered in its record, One completed check for the slow login against 113 standards with eight points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/device-actions-and-promises/approval-before-390.png, upgrades/side-effects/shots/device-actions-and-promises/approval-after-390.png, upgrades/side-effects/shots/device-actions-and-promises/approval-before-1280.png, upgrades/side-effects/shots/device-actions-and-promises/approval-after-1280.png, upgrades/side-effects/shots/device-actions-and-promises/delivery-before-390.png, upgrades/side-effects/shots/device-actions-and-promises/delivery-after-390.png, upgrades/side-effects/shots/device-actions-and-promises/delivery-before-1280.png, upgrades/side-effects/shots/device-actions-and-promises/delivery-after-1280.png, upgrades/side-effects/shots/device-actions-and-promises/question-before-390.png, upgrades/side-effects/shots/device-actions-and-promises/question-after-390.png, upgrades/side-effects/shots/device-actions-and-promises/question-before-1280.png, upgrades/side-effects/shots/device-actions-and-promises/question-after-1280.png. Before, the card says "Review an action the agent wants to take once" and shows the technical request in the open. Now it says "Send a message to an agent named Scout" and keeps the request behind the line "Show the exact request". The button "Mark delivered" now reads "Mark delivered on Workshop". The last pictures show the promise before, and after it the chat with the prepared question in the message box, not sent, at both widths.

## Member: A device says the action first, and a promise names its computer

- **Harm:** A device could show a technical request before explaining the action. Two computers could have a promise with the same number, and the old delivery button did not say which one it would update.
- **Smallest change:** Device requests explain the action first. The delivery button identifies the computer, and the web chat can prepare an editable question about a promise.
- **Left out on purpose:** You still decide whether to approve the action or send the question. The existing checks for permission and identity stay in place.

### Summary of the change

Device requests explain the action first. The delivery button identifies the computer, and the web chat can prepare an editable question about a promise.

### Decision-point inventory

- Device requests explain the action first. The delivery button identifies the computer, and the web chat can prepare an editable question about a promise.
- You still decide whether to approve the action or send the question. The existing checks for permission and identity stay in place.

### 1. Over-block

An older server may provide only the technical text. The card keeps that text available behind the details control. The original external chat link remains available.

### 2. Under-block

If the original computer cannot be reached, refresh the list. The dashboard does not try the same number on another computer.

### 3. Level-of-abstraction fit

Simplest sound route: The existing request, delivery and chat controls already know the selected item. Using those controls keeps the decision and the draft in the same place as the action.

### Framework generality

The dashboard uses the existing request and chat routes.

### 4. Signal and authority

You still decide whether to approve the action or send the question. The existing checks for permission and identity stay in place. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

If the original computer cannot be reached, refresh the list. The dashboard does not try the same number on another computer.

### 6. External surfaces

The first contact is the action summary on the device card. The instructions for delivery say “If that computer is unavailable, refresh the list.”

### 6b. Operator-surface quality

The agent proposes the action and the person decides. A device request opens with a short explanation. The person can inspect the exact request before deciding. The delivery button names the computer that holds the promise. Asking for an update opens an editable draft in the matching chat, and the person chooses whether to send it.

### 6c. Delight the user

The person can see what will happen before pressing a button.

1. The action comes first. A separate control reveals the full technical request.
2. The delivery button names the destination so a person can check the computer before marking a promise delivered.
3. The update question uses the familiar message box. It grows to show the question and leaves existing drafts alone.
4. The list uses a computer name when available. If the original computer cannot be identified, the delivery control is disabled.
5. At phone and desktop widths the sample draft fits without scrolling inside the message box. The older page header clips at phone width, although the delivery button remains visible.

The pictures use invented conversations and requests. The check did not approve a request, mark a promise delivered or send a message.

Review a device request on a phone

- Before: upgrades/side-effects/shots/device-actions-and-promises/approval-before-390.png

![Before. Review a device request on a phone](shots/device-actions-and-promises/approval-before-390.png)

- After: upgrades/side-effects/shots/device-actions-and-promises/approval-after-390.png

![After. Review a device request on a phone](shots/device-actions-and-promises/approval-after-390.png)

Review a device request on a computer

- Before: upgrades/side-effects/shots/device-actions-and-promises/approval-before-1280.png

![Before. Review a device request on a computer](shots/device-actions-and-promises/approval-before-1280.png)

- After: upgrades/side-effects/shots/device-actions-and-promises/approval-after-1280.png

![After. Review a device request on a computer](shots/device-actions-and-promises/approval-after-1280.png)

Check the computer before marking delivery on a phone

- Before: upgrades/side-effects/shots/device-actions-and-promises/delivery-before-390.png

![Before. Check the computer before marking delivery on a phone](shots/device-actions-and-promises/delivery-before-390.png)

- After: upgrades/side-effects/shots/device-actions-and-promises/delivery-after-390.png

![After. Check the computer before marking delivery on a phone](shots/device-actions-and-promises/delivery-after-390.png)

Check the computer before marking delivery on a computer

- Before: upgrades/side-effects/shots/device-actions-and-promises/delivery-before-1280.png

![Before. Check the computer before marking delivery on a computer](shots/device-actions-and-promises/delivery-before-1280.png)

- After: upgrades/side-effects/shots/device-actions-and-promises/delivery-after-1280.png

![After. Check the computer before marking delivery on a computer](shots/device-actions-and-promises/delivery-after-1280.png)

Ask for a progress update on a phone

- Before: upgrades/side-effects/shots/device-actions-and-promises/question-before-390.png

![Before. Ask for a progress update on a phone](shots/device-actions-and-promises/question-before-390.png)

- After: upgrades/side-effects/shots/device-actions-and-promises/question-after-390.png

![After. Ask for a progress update on a phone](shots/device-actions-and-promises/question-after-390.png)

Ask for a progress update on a computer

- Before: upgrades/side-effects/shots/device-actions-and-promises/question-before-1280.png

![Before. Ask for a progress update on a computer](shots/device-actions-and-promises/question-before-1280.png)

- After: upgrades/side-effects/shots/device-actions-and-promises/question-after-1280.png

![After. Ask for a progress update on a computer](shots/device-actions-and-promises/question-after-1280.png)

### 7. Multi-machine posture

The delivery request names the original computer. A local promise without a saved origin belongs to the serving computer. The server checks the selection before updating it.

### 8. Rollback cost

Revert this change and reload the dashboard. Existing delivered promises keep their status.

### Conclusion

You still decide whether to approve the action or send the question. The existing checks for permission and identity stay in place. The route tests check two computers with the same promise number and an unavailable origin. The dashboard tests check the empty composer, existing drafts, and that preparing the question sends nothing.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Opening the details or creating a draft sends no decision or message.

### Evidence pointers

tests/integration/commitments-deliver-same-origin.test.ts, tests/integration/trust-governed-effects-routes.test.ts, tests/unit/app-first-approval-discovery.test.ts, tests/unit/console-promises.test.ts. The route tests check two computers with the same promise number and an unavailable origin. The dashboard tests check the empty composer, existing drafts, and that preparing the question sends nothing.

### Seen before

A device could show a technical request before explaining the action. Two computers could have a promise with the same number, and the old delivery button did not say which one it would update.

### Constitution check

On 29 December 2026 at 11:50 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

The installed instructions tell the agent to refresh the list if the original computer is unavailable. The server also asks a caller to refresh after a conflict. A person using the older page may still need to reopen the list. Refreshing the view can recover the available choices. It cannot authorize a different computer to record delivery, so the dashboard must never replay that decision against a guessed destination.

Only a local record from before origin tracking can fall back to the serving computer. A replica without a known origin has no active delivery button. For a named origin the server checks the destination against the selected record. The tests cover a restored record from a peer, a genuine local record without a saved origin and two computers with the same promise number.

### Second-pass review

**Reviewer:** Identity and Security Levels

**Verdict:** PASS on the code

Identity reviewed the private revision with the growing draft field. The action remains subject to the existing approval checks.

All twelve pictures were **opened by the reviewer**. Codex Builder Two reviewed the before and after views at 390 and 1280 pixels. The sample draft fits the message box. The older header clips at phone width and the delivery button remains visible. No action was submitted.

- After: upgrades/side-effects/shots/device-actions-and-promises/approval-after-1280.png

- After: upgrades/side-effects/shots/device-actions-and-promises/approval-after-390.png

- Before: upgrades/side-effects/shots/device-actions-and-promises/approval-before-1280.png

- Before: upgrades/side-effects/shots/device-actions-and-promises/approval-before-390.png

- After: upgrades/side-effects/shots/device-actions-and-promises/delivery-after-1280.png

- After: upgrades/side-effects/shots/device-actions-and-promises/delivery-after-390.png

- Before: upgrades/side-effects/shots/device-actions-and-promises/delivery-before-1280.png

- Before: upgrades/side-effects/shots/device-actions-and-promises/delivery-before-390.png

- After: upgrades/side-effects/shots/device-actions-and-promises/question-after-1280.png

- After: upgrades/side-effects/shots/device-actions-and-promises/question-after-390.png

- Before: upgrades/side-effects/shots/device-actions-and-promises/question-before-1280.png

- Before: upgrades/side-effects/shots/device-actions-and-promises/question-before-390.png

Tier 1. Runtime file: The dashboard displays the action, binds delivery to a computer and prepares a draft. The server supplies the details and checks the origin. The installation template and updater explain the delivery rule.. Test file: tests/integration/commitments-deliver-same-origin.test.ts, tests/integration/trust-governed-effects-routes.test.ts, tests/unit/app-first-approval-discovery.test.ts, tests/unit/console-promises.test.ts.

- **Harm removed.** A device could show a technical request before explaining the action. Two computers could have a promise with the same number, and the old delivery button did not say which one it would update.
- **Smallest change.** Device requests explain the action first. The delivery button identifies the computer, and the web chat can prepare an editable question about a promise.
- **Left out on purpose.** You still decide whether to approve the action or send the question. The existing checks for permission and identity stay in place.
- **Over-block and under-block.** An older server may provide only the technical text. The card keeps that text available behind the details control. The original external chat link remains available.
- **Failure.** If the original computer cannot be reached, refresh the list. The dashboard does not try the same number on another computer.
- **Does the server wait?** The server adds no new wait. The composer checks the selected chat after loading.
- **Layer and authority.** You still decide whether to approve the action or send the question. The existing checks for permission and identity stay in place. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The delivery request names the original computer. A local promise without a saved origin belongs to the serving computer. The server checks the selection before updating it.
- **External surfaces.** The first contact is the action summary on the device card. The instructions for delivery say “If that computer is unavailable, refresh the list.”
- **Rollback.** Revert this change and reload the dashboard. Existing delivered promises keep their status.
- LIVE: available after installation and dashboard refresh

### Seen before

A device could show a technical request before explaining the action. Two computers could have a promise with the same number, and the old delivery button did not say which one it would update.

### Constitution check

On 29 December 2026 at 11:50 Pacific, one completed review checked 113 standards and identified two points, each answered in the record.

The installed instructions tell the agent to refresh the list if the original computer is unavailable. The server also asks a caller to refresh after a conflict. A person using the older page may still need to reopen the list. Refreshing the view can recover the available choices. It cannot authorize a different computer to record delivery, so the dashboard must never replay that decision against a guessed destination.

Only a local record from before origin tracking can fall back to the serving computer. A replica without a known origin has no active delivery button. For a named origin the server checks the destination against the selected record. The tests cover a restored record from a peer, a genuine local record without a saved origin and two computers with the same promise number.

### Framework generality

The dashboard uses the existing request and chat routes.

## Member: A slow login rests for short checks

- **Harm:** The server asks a model many short questions, for example whether a message may go out as it is. When several Codex logins are there, all these questions go to one of them, the one whose allowance is renewed next. If that login becomes slow, every question waits on it until its time runs out, and the next question goes to the same slow login. A person then waits for an answer that is already written.
- **Smallest change:** The server measures the short questions it asks anyway, per login and per model. A login that is clearly slower than usual for this model rests for fifteen minutes, and the next question goes to another login. After one question that ran out of time the rest is one minute. When the rest is over, exactly one question tries the login again.
- **Left out on purpose:** Which login comes first is chosen as before. Long questions, over thirty seconds, are not measured and do not rest a login. The hold for a used-up allowance stays as it is. No login is signed out, changed or taken off a list, and no extra question is asked to measure the speed.

### Summary of the change

codexAccountSpeed.ts keeps the times per model and says which login rests. internalCodexAccount.ts leaves a resting login out of the choice. CodexCliIntelligenceProvider reports the model, the time and whether it ran out, and takes the light model for five minutes when two logins ran out of time.

### Decision-point inventory

Can a login rest although it is the last one left? No. When every login rests for a model, the rest is ignored. Does the light model ever answer a check that asked for the strongest one? Yes: for these five minutes it answers any short check of that model that is not pinned to it, and the record of the check names the model that answered. What does a quick failure do? Nothing in either direction: it neither counts as slow nor ends a row of slow calls. How long does the comparison need? Twenty earlier calls of the same model. Can an old call that comes back late do harm? A real one that ran out of time can still count towards the two logins, but it never decides a try. Under which name is a call booked when a retired model is replaced inside the call? Under the name that was asked for.

### 1. Over-block

A healthy login can rest once for a minute after a single question that ran out of time. Played through on the recorded calls, this was rare, and a rest for the usual quarter of an hour came a few times a day at most.

### 2. Under-block

A login that is a little slower than usual is not moved: the rule waits for three times the usual time. In the first minutes after a restart only a question that ran out of time counts.

### 3. Level-of-abstraction fit

Simplest sound route: The place where the login for an internal check is chosen. It therefore helps every short check there and not only the one for messages.

### Framework generality

It concerns the short checks that run through a Codex login. Checks that run through another provider are not touched; they have their own breakers. The light model stands in for an unpinned check only.

### 4. Signal and authority

None is added. It chooses between logins that may already be used. It never changes which checks run or what they may decide. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The hold for a used-up allowance is asked first and stays stronger: a login without allowance is never used because the others are slow. It builds on the change that keeps time for a quick second try when a message is checked, and uses the same time limits.

### 6. External surfaces

The hourly log of these calls has one more field, the rests with their reason. A check that the light model answered because two logins ran out of time says so in its record.

### 7. Multi-machine posture

Every machine measures its own calls and lets a login rest only for itself. The same login can be quick on one machine and slow on another. Nothing is sent between machines.

### 8. Rollback cost

Reverting brings back the choice without a look at the speed. The memory is gone with a restart; the one more field in the hourly log is ignored by an older version.

### Conclusion

A slow login costs one question its time, not all of them. To be looked at after the installation: a week later, the rests in the hourly log, how many and for which reason, and how often the light model stood in because two logins ran out of time.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A rest ends by itself after fifteen minutes at the latest, or one minute after a single question that ran out of time. A login that is still slow at its try rests again.

### Evidence pointers

tests/unit/internal-codex-pace-and-served.test.ts, tests/unit/core/codex-usage-limit-failover.test.ts, tests/unit/tone-gate-strong-check.test.ts, tests/integration/internal-codex-account-room.test.ts. To be looked at after the installation: a week later, the rests in the hourly log, how many and for which reason, and how often the light model stood in because two logins ran out of time.

### Seen before

- **Searched:** the hold for a used-up allowance, the choice of the login, the breakers of the providers, and the way a check falls back to the light model.
- **Reused:** the measurement that every call already reports, the door in the choice of the login that already leaves out a held one, the hourly log of these calls, and the light model that already stands in when time is short.
- **Tried on records:** the rule was played through on the recorded calls of three days before it was written. A first rule, three calls over ten seconds, would have rested healthy logins many times. That is why the comparison with the usual time was added.
- **Not used:** a question sent only to measure. The real ones say enough.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named eight points; all are answered here.

- **Judgment within floors, the limits of the rule.** The limits were played through together, as they stand, on the recorded calls of three days: a few long rests a day at most, and never all logins at once. Nineteen quick calls and then a slow login: the comparison is missing for that short time, but a question that runs out of time moves the next one from the first call on. A model that judges the speed would itself be a question to a login that may be slow.
- **Judgment within floors, the fixed rests.** A login that is quick again is found by one real question after fifteen minutes at the latest. The cost of a rest that is too long is small, because another login answers in the meantime, and when none is left the rest is ignored. A rest that adapts itself would need more state for that small gain.
- **Judgment within floors, the light model.** When two different logins run out of time within five minutes, the cause is usually the model and not a login, and trying a third one costs one more person the full wait. The light model already stands in today when time is short. A check that is pinned to its model is never answered by it, and the record says when it stood in.
- **Quantitative claims.** This is a limit, named in this record. A retired name always runs as the same newer model, so its calls are compared with each other. Two names for one model make two rows; no times of two different models are mixed as long as the replacement stays the same.
- **Observability.** The hourly log already holds the number of calls, the failed ones and the time in total for each login. So the week before and the week after can be compared from the same log: how long a call took and how many failed. The rests and their reasons are added to it.
- **No unbounded self-action.** A login that stays slow is tried at most once in fifteen minutes, with a question that had to be asked anyway. No question is added by the rule, so nothing grows, however long the login stays slow.
- **No deferrals.** The look a week later needs a week of real calls. It has an owner who reads the field, and the builder of this change counts how often the light model stood in.
- **Simplest robust route.** The breakers watch a provider and a model, not a login; they would stop the checks of all logins because of one. A second try on the same login meets the same slow login. The smallest thing that helps is to leave that one login out of the choice, at the door that already exists for a used-up allowance. The light model is needed for the one case the choice cannot solve: when it is not the login that is slow.

### Second-pass review

**Reviewer:** Codex Builder One, a session that did not write the change, read all program lines and the cases on 28 December 2026.
**Verdict:** CODE PASS on 28 December 2026 on head 01e71a26, carried on 29 December 2026 to head 9d2edd94cc800fa69b00b1d4f75b82980d895a8f: all 569 added and removed lines are the same, compared by program after the move to the newer release, and the reader looked at the two places that were joined by hand.

1. No question that comes back late from another login can end the one try that decides whether a login is quick again. The case in which the second login becomes slow covers it.
2. The number of hourly records has a fixed upper limit, and two questions that ran out of time are counted only when they come from two different logins.
3. A quick failure does not touch the row of slow calls in either direction.
4. The comparison with the usual time needs twenty earlier calls of the same model.
5. Token Pacing read the meaning of the rule on the same head: nothing to change.

Tier 1. Runtime file: src/core/codexAccountSpeed.ts, src/core/internalCodexAccount.ts, src/core/CodexCliIntelligenceProvider.ts, src/core/MessagingToneGate.ts, src/core/intelligenceProviderFactory.ts, src/core/types.ts. Test file: tests/unit/internal-codex-pace-and-served.test.ts, tests/unit/core/codex-usage-limit-failover.test.ts, tests/unit/tone-gate-strong-check.test.ts, tests/integration/internal-codex-account-room.test.ts.

- **Harm removed.** The server asks a model many short questions, for example whether a message may go out as it is. When several Codex logins are there, all these questions go to one of them, the one whose allowance is renewed next. If that login becomes slow, every question waits on it until its time runs out, and the next question goes to the same slow login. A person then waits for an answer that is already written.
- **Smallest change.** The server measures the short questions it asks anyway, per login and per model. A login that is clearly slower than usual for this model rests for fifteen minutes, and the next question goes to another login. After one question that ran out of time the rest is one minute. When the rest is over, exactly one question tries the login again.
- **Left out on purpose.** Which login comes first is chosen as before. Long questions, over thirty seconds, are not measured and do not rest a login. The hold for a used-up allowance stays as it is. No login is signed out, changed or taken off a list, and no extra question is asked to measure the speed.
- **Over-block and under-block.** Which Codex login answers a short check of the server.
- **Failure.** The memory of the times is empty after a restart. Until there are twenty calls of a model again, only a question that ran out of time moves the next one. If the hourly log cannot be written, the rest is kept all the same. If a try never reports back, it is given up after one minute and the next question may try.
- **Does the server wait?** None is added. A question waits as long as before; the next one no longer waits on the same slow login.
- **Layer and authority.** None is added. It chooses between logins that may already be used. It never changes which checks run or what they may decide. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine measures its own calls and lets a login rest only for itself. The same login can be quick on one machine and slow on another. Nothing is sent between machines.
- **External surfaces.** The hourly log of these calls has one more field, the rests with their reason. A check that the light model answered because two logins ran out of time says so in its record.
- **Rollback.** Reverting brings back the choice without a look at the speed. The memory is gone with a restart; the one more field in the hourly log is ignored by an older version.
- LIVE: on with the installation

### Seen before

- **Searched:** the hold for a used-up allowance, the choice of the login, the breakers of the providers, and the way a check falls back to the light model.
- **Reused:** the measurement that every call already reports, the door in the choice of the login that already leaves out a held one, the hourly log of these calls, and the light model that already stands in when time is short.
- **Tried on records:** the rule was played through on the recorded calls of three days before it was written. A first rule, three calls over ten seconds, would have rested healthy logins many times. That is why the comparison with the usual time was added.
- **Not used:** a question sent only to measure. The real ones say enough.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named eight points; all are answered here.

- **Judgment within floors, the limits of the rule.** The limits were played through together, as they stand, on the recorded calls of three days: a few long rests a day at most, and never all logins at once. Nineteen quick calls and then a slow login: the comparison is missing for that short time, but a question that runs out of time moves the next one from the first call on. A model that judges the speed would itself be a question to a login that may be slow.
- **Judgment within floors, the fixed rests.** A login that is quick again is found by one real question after fifteen minutes at the latest. The cost of a rest that is too long is small, because another login answers in the meantime, and when none is left the rest is ignored. A rest that adapts itself would need more state for that small gain.
- **Judgment within floors, the light model.** When two different logins run out of time within five minutes, the cause is usually the model and not a login, and trying a third one costs one more person the full wait. The light model already stands in today when time is short. A check that is pinned to its model is never answered by it, and the record says when it stood in.
- **Quantitative claims.** This is a limit, named in this record. A retired name always runs as the same newer model, so its calls are compared with each other. Two names for one model make two rows; no times of two different models are mixed as long as the replacement stays the same.
- **Observability.** The hourly log already holds the number of calls, the failed ones and the time in total for each login. So the week before and the week after can be compared from the same log: how long a call took and how many failed. The rests and their reasons are added to it.
- **No unbounded self-action.** A login that stays slow is tried at most once in fifteen minutes, with a question that had to be asked anyway. No question is added by the rule, so nothing grows, however long the login stays slow.
- **No deferrals.** The look a week later needs a week of real calls. It has an owner who reads the field, and the builder of this change counts how often the light model stood in.
- **Simplest robust route.** The breakers watch a provider and a model, not a login; they would stop the checks of all logins because of one. A second try on the same login meets the same slow login. The smallest thing that helps is to leave that one login out of the choice, at the door that already exists for a used-up allowance. The light model is needed for the one case the choice cannot solve: when it is not the login that is slow.

### Framework generality

It concerns the short checks that run through a Codex login. Checks that run through another provider are not touched; they have their own breakers. The light model stands in for an unpinned check only.
