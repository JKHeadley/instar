# Side-Effects Review — Group: a plain stop works with a full stop, and three small things work as they should

**Version / slug:** `group-a-plain-stop-works-with-a-full-stop`

**Change class:** correction — corrects: observed: on 25 December 2026 the installed version let a test session run on after "Stop everything." while no model answered; with a blank page or an error page of Chrome in front, every call of the browser script that runs code failed with "Invalid URL", also the one that would open another page, reported on 7 December 2026; the helper that keeps an agent reachable wrote the same nine lines into its log 218 times in 1,130 seconds, although only the time in them had changed, reported on 8 December 2026; a message with a destination machine and session but no agent name was saved before the sender learned that delivery had failed, reported on 18 December 2026 — surface: the words that stop a session at once and the browser helper for Chrome on a Mac and the log file of that helper and the answer to a request that sends a message

1. **Harm, one per member:** (1) "stop everything" ended a session, "Stop everything." did not when no model answered. Of 33 stop phrases 32 were missed with a full stop and 29 with an exclamation mark. Shown on 25 December 2026 with a test session; no missed stop of a real person is known. (2) On 7 December 2026 a freshly started Chrome had a blank page in front. Every call that runs code failed, also the one that would have opened another page. The only way out was to start Chrome again. (3) The helper that keeps an agent reachable wrote the same nine lines into its log about every five seconds, 218 times in 1,130 seconds, and the file had reached 170 MB. Reported on 8 December 2026. (4) A message with a destination machine and session but no agent name was saved before the sender learned that delivery had failed. Reported on 18 December 2026.
2. **Smallest change:** (1) Each phrase of the fixed list also stands there with a full stop, with one to three exclamation marks, and with the curly apostrophe of a phone keyboard. (2) One check reads the path from the address that is already taken apart. (3) The helper remembers for each destination what it wrote last, without the time, and writes again only when something else has changed. (4) The name of the destination agent is checked before a message is saved, and the answer says which part of the address is missing.
3. **Left out:** (1) a comparison by pattern, which the constitution forbids for this decision; an emoji, a name in front or doubled spaces, which still go to the model. (2) the four signs that ask for a review, the address without its query, the fingerprint of the page, and the review with a reason. (3) the state itself and its renewal, the notice, its delivery, the line the server writes, and a file that is already large. (4) the rules for choosing a machine, finding a session and reporting an unknown agent.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Each fixed stop phrase counts with its usual marks at the end, also when no model answers | group-a-plain-stop-works-with-a-full-stop.md | upgrades/side-effects/a-plain-stop-works-with-a-full-stop.eli16.md |
| A call on a blank page of Chrome runs, so the tab can be sent elsewhere | group-a-plain-stop-works-with-a-full-stop.md | upgrades/side-effects/a-plain-stop-works-with-a-full-stop.eli16.md |
| The lifeline writes the state of a destination again only when something has changed | group-a-plain-stop-works-with-a-full-stop.md | upgrades/side-effects/a-plain-stop-works-with-a-full-stop.eli16.md |
| A message without the name of an agent is refused before it is saved | group-a-plain-stop-works-with-a-full-stop.md | upgrades/side-effects/a-plain-stop-works-with-a-full-stop.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** "Cancel." or "Kill." as the whole answer to a question ends the session; without the full stop the same words already do that today. A message without the name of an agent is refused; a name on another machine needs no local registration.
2. **Under-block:** A stop phrase with other signs around it, for example an emoji or a name, still waits for the model. A call on a page without a web address now runs when none of the four signs is there; before, the error stopped it by accident. If two states of one destination alternate, both are written each time; that is wanted. An invented name still faces the normal lookup.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The status answers for the phone app and the browser carry the list of stop phrases, so a stop saved while offline is held back in its marked forms too. An update writes the repaired browser script for agents that already exist. The server prints the same state with a line of its own and is not changed. The answer for a named but unknown agent stays separate.
6. **External surfaces:** a plain stop with a mark at the end ends the session, with the usual receipt; the result of the browser script on pages without a web address; no new option, route, setting or stored data; fewer lines in the log of the helper; no route, setting or stored data; the sender sees the reason in the answer to the request that sends a message.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The stop phrases, the browser script, the log of the lifeline and the check of the recipient are the same for claude-code, codex-cli, gemini-cli and every other program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The typed stop: without the repair exactly the eight planned cases fail; with it 625 unit, 101 integration and 10 end-to-end cases pass, none skipped.
- The blank page: without the repair exactly the three planned of five cases fail; with it all 235 cases of the 9 named files pass (228 unit, 6 integration, 1 end to end), none skipped.
- The log line: without the repair all four planned cases fail; with it all 536 cases of the 41 named files pass (422 unit, 32 integration, 82 end to end), none skipped.
- The missing recipient: without the repair exactly the one planned of 83 cases fails; with it all 1,012 cases of the 54 named files pass (575 unit, 298 integration, 139 end to end); one more is switched off on main itself.

## 6b. Operator-surface quality

No new button or page. One new text: a message without the name of an agent is answered with what is missing.

## 6c. Delight the user

Four answers or warnings that were wrong or incomplete are right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the typed stop, with two possible points that are answered in its record, one for the blank page, with three possible points that are answered in its record, one for the log line, without a possible point, one for the missing recipient, with one possible point that is answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A plain stop works with a full stop

### Three questions

1. **Harm removed, and how often:** shown on 25 December 2026 on the installed version, with a real test session and a model that fails on purpose: "stop everything" ends the session, "Stop everything." does not. Of 33 stop phrases 32 are missed with a full stop and 29 with an exclamation mark. No missed stop of a real person is known.
2. **Smallest change:** each phrase of the fixed list also stands there with a full stop, with one to three exclamation marks and with the curly apostrophe of a phone keyboard. The function that compares is not touched.
3. **Left out on purpose:** a comparison by pattern, which the constitution forbids for this decision; emoji, a name in front, doubled spaces, and slash commands with marks. These still go to the model.

### What is known and what is inferred

- Known: a freely worded stop ("please leave that right now") still needs a model. When none answers within eight seconds, the message is delivered and nothing stops. This is the rule of the constitution and is not changed here.
- Known: the backup model for that case had no successful call on record between 10 and 25 December 2026; two repairs of 21 and 24 December are installed and had no call since. This change does not depend on it.
- Known: a phone or browser that has loaded the old list keeps it until its next status answer.

### What changes

- `src/core/MessageSentinel.ts`: the list `FAST_STOP_EXACT` is built from the same phrases in every typed form; 40 entries become 185 and none of the old ones is lost.
- `tests/unit/emergency-stop-floor-intelligence-split.test.ts`: seven messages as typed on a phone stop without a model, every phrase stands in the list with every mark, and eight similar messages do not stop.
- `tests/integration/telegram-forward-sentinel-intercept.test.ts`: "Stop everything." reaches the step that ends the session through the real server route and is not delivered to it.

### 1. Over-block

"Cancel." or "Kill." as the whole answer to a question ends the session. The same words without the full stop already do that today.

### 2. Under-block

A phrase with other signs around it, for example an emoji or a name, still waits for the model.

### 3. Level-of-abstraction fit

In the list itself. It is the one place that the server, the phone app and the dashboard all read.

### 4. Signal vs authority compliance

The fixed list keeps its power and gets no new one: it ends a session only for the verified owner and only when the whole message is an entry.

### 4b. Judgment-point check

An exact comparison of the whole message with a closed list (invariant). Everything that is not in the list still goes to the model, which may add a stop and can never cancel one.

### 5. Interactions

The status answers for the phone app and the browser carry this list, so that a stop saved while offline is held back and not sent late. They now hold back the marked forms too. The list in such an answer grows to about 2.8 thousand characters.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

A person who types the way a phone suggests, with a capital letter and a full stop, is obeyed at once.

### Self-action
none: the list acts only on a message from the verified owner.

### Simplest robust route
simplestRobustRoute: Required outcome: a plain stop ends the session although no model answers, however it is punctuated. Removing the marks before the comparison was left out: that is a pattern, and the constitution allows only a closed list here. Repairing only the model step was left out: a model can always fail. Failure prevented: a session that works on after its owner told it to stop. Guard: the new cases, eight of which fail on the old code.

### 7. Multi-machine posture
machine-local BY DESIGN: The list is part of the program and therefore the same on every machine with this version. The decision is made on the machine that receives the message, as before.

### Team posture
Who may see: nothing new is shown. Who may act: nobody gains a right; the checks for the verified owner and for team members stay as they are.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** pull requests of all states, the history of the file, the rule in the standards registry, every reader of the list, and the message record of one machine since its start
- **Found:** the change of 2 December 2026 that gave the freely worded stop its own judge; the repairs of its backup of 21 and 24 December
- **Differs:** those repair the model step; this one makes a plain phrase independent of it.

### Constitution check

Constitution check, one run on this text, 25 December 2026 15:54: completed, 112 standards, two remarks. (1) Judgment Within Floors: the end at three exclamation marks has no reason of its own, so four of them still wait for a model. Answer: a closed list must end somewhere; three is the longest form that the list already held ("stop!!!"), and a message with more still goes to the model, as today. (2) Verify the State, Not Its Symbol: the server test checks the answer and that the kill step is called, not that the session is gone. Answer: right, and the text on the test now says so. That the session is really gone was seen in the trial of 25 December 2026 with a real terminal session, for phrases that the list already held; the way from the list to the session is not changed.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading, without a run of its own. Every phrase was read with its marks: none means something else than without, and a question mark, which would turn the meaning round, was rightly left out. 25 December 2026.

## Member: A blank page does not block the browser

- **Harm:** on 7 December 2026 an agent had a freshly started Chrome with a blank page in front. Every call that runs code failed with "Invalid URL", also the call that would have opened another page. The only way out was to quit Chrome and start it again with an address.
- **Smallest change:** one check reads the path from the address that is already taken apart, instead of putting two pieces together and taking them apart a second time.
- **Left out on purpose:** the four signs that ask for a review, the address without its query and fragment, the fingerprint of the page, reading a page in pieces, and the review with a reason.

### Summary of the change

recoveryPath tests parsedUrl.pathname instead of new URL(url).pathname. url is origin plus pathname, and for an opaque origin that is "null..." and does not parse. installBrowserScripts overwrites the installed script on every update. Tier 1.

### Decision-point inventory

One, already there: whether a page asks for a review before the call runs. Its four signs are unchanged. Pages without a web address now get an answer instead of an error.

### 1. Over-block

None known. The error on blank pages was the false stop.

### 2. Under-block

A call on a page without a web address now runs when none of the four signs is there. Before, the error stopped it by accident.

### 3. Level-of-abstraction fit

Simplest sound route: the check itself, because the script that calls it only passes on what it says.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

chrome-js.sh is the caller for running code. The export of a personal account uses only the reading, which never reached this line. An agent that already exists gets the repaired script with the update: the step migrateScripts in src/core/PostUpdateMigrator.ts calls installBrowserScripts, which always writes account-page-safety.js again. A new agent gets it from the same function when it is set up.

### 6. External surfaces

The result of chrome-js.sh on pages without a web address. No new option, no route, no setting and no stored data.

### 7. Multi-machine posture

The check runs in the browser of the machine that makes the call, as before. Nothing is sent.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

In the trials, one of them in a real browser without a window, a blank page no longer stops a call, and web pages are judged as before. The first call through chrome-js.sh in a visible Chrome needs the installed script; it is entered as owed in the work list of this change and is made right after the installation. On 25 December 2026, outside the test runner, with made-up pages: about:blank and four other kinds of page without a web address failed before and pass now. 672 made-up web pages gave the same answer before and after, fingerprint included. The same day old and new script were also run in a real browser of the Chrome family, version 159, without a window and with an empty profile: on a blank page and on an error page the old script gave the reported error and the new one let the call run, a blank page with words about a suspended account still asked for a review, and a call could leave the blank page. The way through chrome-js.sh and a visible Chrome was not tried.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing repeats by itself.

### Evidence pointers

tests/unit/account-page-blank.test.ts. On 25 December 2026, outside the test runner, with made-up pages: about:blank and four other kinds of page without a web address failed before and pass now. 672 made-up web pages gave the same answer before and after, fingerprint included. The same day old and new script were also run in a real browser of the Chrome family, version 159, without a window and with an empty profile: on a blank page and on an error page the old script gave the reported error and the new one let the call run, a blank page with words about a suspended account still asked for a review, and a call could leave the blank page. The way through chrome-js.sh and a visible Chrome was not tried.

### Seen before

- **Searched:** the check, the script that calls it, the other place that uses it, their tests, open changes and changes not yet landed.
- **Found:** reading a blank page already works, because reading never reaches this line.
- **Differs:** the report proposed to skip the whole check on such a page. This change keeps it, so words about a locked account or a field for a recovery code still ask for a review there.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

Two earlier runs on the same day gave three and two points. They changed the work and the text. The first said that made-up pages do not prove what a real browser does, so old and new script were then run in a real browser without a window. The second said that a missing web address does not prove that no account is shown; that sentence is gone, because the four signs are read from the page itself. The call that is still owed after the installation is entered in the work list of this change.

- **An Instar Agent Always Serves a Team.** Who may work in which browser profile, and whose account is in it, is decided before this check and is not touched. The check only looks at the page in front and gives its answer to the session that made the call, as before.
- **Occam's Razor / Simplest Robust Route.** The simplest route is the one taken: one expression reads a value that is already there. Start: the caller runs the check before its code. End: the check gives a review or nothing. Limit: it runs once for each call and has no loop of its own. To leave the whole check out on such pages, as the report proposed, would have lost the four signs there.
- **Questions for the operator.** None. The list is empty: nothing in this change needs a decision from the owner.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at fc8b785e. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The four signs are read from the page itself, whatever its address is. Without one of them there is nothing to review, and the call that leaves the page must be able to run.
2. The unreadable body, the words about a lockout and the field for a code are looked at in the same way as on web pages.
3. For web pages the path is the same text. This was the only place that took the address apart twice.
4. The update always writes this script again, so agents that already exist get it.

Tier 1. Runtime file: src/data/accountPageSafetyScript.ts. Test file: tests/unit/account-page-blank.test.ts.

- **Harm removed.** On 7 December 2026 an agent had a freshly started Chrome with a blank page in front. Every call that runs code failed with "Invalid URL", also the call that would have opened another page. The only way out was to quit Chrome and start it again with an address.
- **Smallest change.** One check reads the path from the address that is already taken apart, instead of putting two pieces together and taking them apart a second time.
- **Left out on purpose.** The four signs that ask for a review, the address without its query and fragment, the fingerprint of the page, reading a page in pieces, and the review with a reason.
- **Over-block and under-block.** Less: a page without a web address no longer stops a call by an error.
- **Failure.** If the page has no readable body, the check asks for a review, on a blank page too. Right after a tab opens, a blank page can be without a body for a moment. The review can be answered, so nobody is stuck.
- **Does the server wait?** None. One step less is done.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The check runs in the browser of the machine that makes the call, as before. Nothing is sent.
- **External surfaces.** The result of chrome-js.sh on pages without a web address. No new option, no route, no setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the check, the script that calls it, the other place that uses it, their tests, open changes and changes not yet landed.
- **Found:** reading a blank page already works, because reading never reaches this line.
- **Differs:** the report proposed to skip the whole check on such a page. This change keeps it, so words about a locked account or a field for a recovery code still ask for a review there.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, three possible points, answered here; the code stays.

Two earlier runs on the same day gave three and two points. They changed the work and the text. The first said that made-up pages do not prove what a real browser does, so old and new script were then run in a real browser without a window. The second said that a missing web address does not prove that no account is shown; that sentence is gone, because the four signs are read from the page itself. The call that is still owed after the installation is entered in the work list of this change.

- **An Instar Agent Always Serves a Team.** Who may work in which browser profile, and whose account is in it, is decided before this check and is not touched. The check only looks at the page in front and gives its answer to the session that made the call, as before.
- **Occam's Razor / Simplest Robust Route.** The simplest route is the one taken: one expression reads a value that is already there. Start: the caller runs the check before its code. End: the check gives a review or nothing. Limit: it runs once for each call and has no loop of its own. To leave the whole check out on such pages, as the report proposed, would have lost the four signs there.
- **Questions for the operator.** None. The list is empty: nothing in this change needs a decision from the owner.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: An unchanged state is logged once

- **Harm:** on 8 December 2026 the lifeline wrote the same record of nine lines into its log about every five seconds, 218 times in 1,130 seconds, about 5 MB a day; the file had reached 170 MB. Only the time in the record had moved. The reader of this change found 157 such lines in the last 60 kilobytes of a present log on 25 December 2026.
- **Smallest change:** the lifeline remembers for each destination what it wrote last, without the time, and writes again only when something else has changed.
- **Left out on purpose:** the state itself and its renewal, the notice, its delivery, the line the server writes, and the file that is already large.

### Summary of the change

printChangedNotices(print) keeps the last printed state per alertDestinationId as text with updatedAt set to 0 and calls print only when that text differs. TelegramLifeline wraps its console line with it. A new field in the state counts as a change by itself. Tier 1.

### Decision-point inventory

None. A line is written or not; nothing else depends on it.

### 1. Over-block

None.

### 2. Under-block

If two states of one destination alternate, both are written each time. That is wanted.

### 3. Level-of-abstraction fit

Simplest sound route: beside the definition of the state, because whoever adds a field finds the comparison there.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The server prints the same state with its own line and is not changed. Nothing reads these lines.

### 6. External surfaces

Fewer lines in the log of the lifeline. No route, no setting and no stored data.

### 7. Multi-machine posture

Each machine writes its own log, as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The log says what changed, once. On 25 December 2026, outside the test runner, with the real part that renews the state: 200 renewals of a refused destination give one line.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The renewal existed before and is unchanged.

### Evidence pointers

tests/unit/telegram-origin/notice-state-log.test.ts. On 25 December 2026, outside the test runner, with the real part that renews the state: 200 renewals of a refused destination give one line.

### Seen before

- **Searched:** every place that prints this state, the part that renews it, open changes and changes not yet landed in the same files.
- **Found:** two places print it, the lifeline and the server. The log of the server, read at its end, has none of these lines.
- **Differs:** no earlier change touches this line.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, no possible point; the code stays.

An earlier run, before one quoted line of code was replaced, gave none either.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at d1f6517e. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The printer compares the fields of the state. A new field counts as a change by itself, so nothing can be hidden by forgetting it.
2. A renewal keeps the same generation, which changes only after a real loss. So an unchanged refusal is one line, and a new outage is a new one.
3. The first state after every start is written. The memory is one short text per destination.
4. State, sending and saving are untouched, and leaving the line of the server alone is right.

Tier 1. Runtime file: src/lifeline/TelegramLifeline.ts, src/messaging/telegram-origin/TelegramOriginOutageNotifier.ts. Test file: tests/unit/telegram-origin/notice-state-log.test.ts.

- **Harm removed.** On 8 December 2026 the lifeline wrote the same record of nine lines into its log about every five seconds, 218 times in 1,130 seconds, about 5 MB a day; the file had reached 170 MB. Only the time in the record had moved. The reader of this change found 157 such lines in the last 60 kilobytes of a present log on 25 December 2026.
- **Smallest change.** The lifeline remembers for each destination what it wrote last, without the time, and writes again only when something else has changed.
- **Left out on purpose.** The state itself and its renewal, the notice, its delivery, the line the server writes, and the file that is already large.
- **Over-block and under-block.** None. Nothing is refused.
- **Failure.** If the state can not be compared, there is no such case: it is a small record of plain values.
- **Does the server wait?** None. One short text per destination is compared in memory.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own log, as before.
- **External surfaces.** Fewer lines in the log of the lifeline. No route, no setting and no stored data.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every place that prints this state, the part that renews it, open changes and changes not yet landed in the same files.
- **Found:** two places print it, the lifeline and the server. The log of the server, read at its end, has none of these lines.
- **Differs:** no earlier change touches this line.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, no possible point; the code stays.

An earlier run, before one quoted line of code was replaced, gave none either.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: A missing recipient is named at once

- **Harm:** A message with a destination machine and session but no agent name was saved before the sender learned that delivery had failed. Reported on 18 December 2026.
- **Smallest change:** Check the destination agent name before saving a message and explain which part of the address is missing.
- **Left out on purpose:** The rules for choosing a machine, finding a session and reporting an unknown agent stay the same.

### Summary of the change

MessageRouter.sendWithAdmission checks to.agent after the machine check and before store.save. The existing route turns the error into HTTP 400. Tier 1.

### Decision-point inventory

The check asks only whether the sender supplied a name as text.

### 1. Over-block

The check does not require a local registration for a remote name.

### 2. Under-block

An invented name still faces the normal lookup.

### 3. Level-of-abstraction fit

Simplest sound route: The router sees the address before the first write and serves every sender.

### Framework generality

All programs that use the message service get the same answer.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing answer for a named but unknown agent remains separate.

### 6. External surfaces

The sender sees the reason in the answer to the send request.

### 7. Multi-machine posture

The sending machine checks the address before it can pass anything to another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An incomplete address leaves no message behind. The report of 18 December 2026 described a saved message followed by an error while the service tried to describe the missing recipient.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/integration/messaging-routes.test.ts. The report of 18 December 2026 described a saved message followed by an error while the service tried to describe the missing recipient.

### Seen before

- **Searched:** I checked the send route, the first write, the failure notice and pending changes to the router.
- **Found:** The router checked the machine first but used the missing name much later when composing an error.
- **Differs:** The previous notice change concerned a named recipient waiting for a session. This request has no recipient name.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is a message lost when it is refused without a copy being kept?** No. The request is answered at once with the reason, and the sender still holds the text and can send it again with the name added. A stored copy could not be delivered either, because it would not say to whom it goes. Before this change exactly such copies were stored and failed later, without the sender learning why.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code at ac96ec99. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The check stands behind the check of the machine and before the store, so nothing is left over.
2. Every sender inside the program names the agent; nobody relied on a missing name.
3. From outside such a message could not arrive before either: it was stored and then failed.

Tier 1. Runtime file: src/messaging/MessageRouter.ts. Test file: tests/integration/messaging-routes.test.ts.

- **Harm removed.** A message with a destination machine and session but no agent name was saved before the sender learned that delivery had failed. Reported on 18 December 2026.
- **Smallest change.** Check the destination agent name before saving a message and explain which part of the address is missing.
- **Left out on purpose.** The rules for choosing a machine, finding a session and reporting an unknown agent stay the same.
- **Over-block and under-block.** Names with real text continue through the usual delivery checks.
- **Failure.** The request ends with a clear error before a message record exists.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The sending machine checks the address before it can pass anything to another machine.
- **External surfaces.** The sender sees the reason in the answer to the send request.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I checked the send route, the first write, the failure notice and pending changes to the router.
- **Found:** The router checked the machine first but used the missing name much later when composing an error.
- **Differs:** The previous notice change concerned a named recipient waiting for a session. This request has no recipient name.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is a message lost when it is refused without a copy being kept?** No. The request is answered at once with the reason, and the sender still holds the text and can send it again with the name added. A stored copy could not be delivered either, because it would not say to whom it goes. Before this change exactly such copies were stored and failed later, without the sender learning why.

### Framework generality

All programs that use the message service get the same answer.
