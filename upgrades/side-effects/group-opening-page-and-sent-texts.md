# Side-Effects Review — Group: the dashboard says it is opening, a sent text leaves the saved list, and hand starts use the own Node

**Version / slug:** `group-opening-page-and-sent-texts`

**Change class:** correction — corrects: observed: the dashboard showed a blank page while its files downloaded; on 27 December 2026 reading the code showed that the dashboard does not recognise the answer to a plain text in a Telegram conversation; on 27 December 2026 a server that was started by hand reported degraded health, because the shell used another major version of Node than the agent — surface: the first page of the dashboard and Send and Stop on the Chats page of the dashboard and the background start of a server from the command line

1. **Harm, one per member:** (1) The page looked broken while it downloaded and checked the sign-in address. (2) The dashboard waits for the number of a message before it takes a sent text off the saved list. For a plain text in a Telegram conversation the server answers with the number of an event. So the page can ask up to seven times and then keep a message that has long arrived. This was found by reading the code on 27 December 2026; no report of it is known to us. (3) The database parts of an agent are built for the Node that belongs to the agent. A start by hand took the Node of the shell instead. On 27 December 2026 a server started that way reported degraded health; started with the own Node of the agent it was healthy.
2. **Smallest change:** (1) A short message stands in the first HTML response, styles load in parallel, and the message stays through the sign-in check. LIVE: on with the installation. (2) One place in the dashboard reads the final answer and takes the number of the event where the number of a message is missing; both readers of that answer use it. LIVE: on with the installation. (3) The background start asks the existing resolver for the own Node of the agent first, and takes it if it is there and answers with a version within three seconds. LIVE: on with the installation.
3. **Left out:** (1) Sign-in decisions, remembered sessions, the scan page, the legacy dashboard and the help for browsers without JavaScript remain unchanged. (2) The server and its answers, the saved list, the number of tries and their pauses stay as they are. (3) A start in the foreground and the automatic supervision stay as they are. The check asks for a version only; it does not load the database.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The first page says that the dashboard is opening | group-opening-page-and-sent-texts.md | upgrades/side-effects/opening-page-and-sent-texts.eli16.md |
| The page knows both forms of a final answer | group-opening-page-and-sent-texts.md | upgrades/side-effects/opening-page-and-sent-texts.eli16.md |
| A start by hand takes the Node the agent was built for | group-opening-page-and-sent-texts.md | upgrades/side-effects/opening-page-and-sent-texts.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one fills the blank page while the dashboard loads, one takes a delivered text off the saved list, and one starts a server with the program it was built for, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the opening page a revert does. For the sent text a revert does. For the start by hand a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** If the connection drops before the first page arrives, the browser shows its own error. A yes without any number is still not taken as final, and the message then stays on the saved list, as before. A Node that answers with a version but does not fit the database parts is still taken; the check of those parts at the start is there for that, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The opening message cannot sign anybody in, approve or send anything. The page may take a message off its own saved list when the server says yes and names the event; it sends nothing by that. The start runs with the same rights and in the same directory as before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The message leaves when the sign-in or the dashboard takes over, and a sign-out in another tab still removes private content before the next address check. A message with a file is recognised by its message number first, as before. Slack and app conversations are not touched. The supervisor and the watchdog choose their Node as before, and the repair of the database parts still runs in the server that has started.
6. **External surfaces:** The console shows "Opening your dashboard…" while it loads, and after ten seconds "Still waiting? Check your connection and reload this page."; A delivered text leaves the saved messages, and a direct Stop is shown as received; The background start of a server runs with another program in front when the own Node of the agent works.
7. **Multi-machine posture:** The first page comes from the machine that serves the dashboard. The saved list lives in the browser, and the answer has the same form on every machine. Each machine decides for itself at its own start, from its own files.
8. **Rollback cost:** revert the commit, or one member's files. The first page is blank again while it loads. Delivered texts can stay on the saved list again; no stored data changes. A start by hand takes the Node of the shell again; nothing stored changes.

## Framework generality

The opening page is the same for claude-code, codex-cli, gemini-cli and any other framework. The page speaks with the server and not with a framework; it is the same for sessions of claude-code, codex-cli, gemini-cli or another one. The start does not depend on the framework; claude-code, codex-cli, gemini-cli and other agents start the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The opening message: joined with main, all 90 cases of the 8 named files pass, 62 unit, 16 integration and 12 end-to-end, none skipped. Without the change exactly the four planned cases fail.
- The sent text: joined with main, all 754 cases of the 36 named files pass, 621 unit, 112 integration and 21 end-to-end, none skipped. Without the change exactly the two planned cases fail.
- The start by hand: joined with main, all 2254 cases of the 126 named files pass, 1944 unit, 52 integration and 258 end-to-end; 10 more are switched off in main itself. Without the change exactly the two planned cases fail.

## 6b. Operator-surface quality

The opening page names what is opening and gives a next step only after a long wait. Agent proposes, operator approves: the page suggests a reload, and only the person can do it. A delivered text stands once in the conversation. Agent proposes, operator approves: the page only drops its own copy when the server says yes. No page changes with the start by hand.

## 6c. Delight the user

Somebody who opens the dashboard on a slow line knows at once that it is coming. A text that has arrived stands there once.

The pictures come from a real browser with invented content.

The dashboard while it opens. Phone:

Before: upgrades/side-effects/shots/dashboard-opening/before-390.png
After: upgrades/side-effects/shots/dashboard-opening/after-390.png

The same page after ten seconds: upgrades/side-effects/shots/dashboard-opening/delayed-390.png

The dashboard while it opens. Computer:

Before: upgrades/side-effects/shots/dashboard-opening/before-1280.png
After: upgrades/side-effects/shots/dashboard-opening/after-1280.png

The same page after ten seconds: upgrades/side-effects/shots/dashboard-opening/delayed-1280.png

A text sent into a Telegram conversation. Phone:

Before: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/before-390.png
After: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/after-390.png

A text sent into a Telegram conversation. Computer:

Before: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/before-1280.png
After: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The second line of the opening message appears once after ten seconds and starts nothing. A delivered text is no longer asked for again; the limit of seven tries stays. The start asks for the version once.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The stylesheet had held back the first text, and the page was cleared before the check of the address had answered. The server gives the number of a message only when a file goes along; the page had expected it always. The supervision already used the own Node of the agent; only the start by hand did not.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the opening message; one run for the sent text; one run for the start by hand), every run completed; every point is answered in the member's record: one point for the opening message, answered in the record, three possible points for the sent text, all answered; one sentence was changed, two points for the start by hand, one changed the text and both are answered.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/dashboard-opening/before-390.png, upgrades/side-effects/shots/dashboard-opening/after-390.png, upgrades/side-effects/shots/dashboard-opening/delayed-390.png, upgrades/side-effects/shots/dashboard-opening/before-1280.png, upgrades/side-effects/shots/dashboard-opening/after-1280.png, upgrades/side-effects/shots/dashboard-opening/delayed-1280.png, upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/before-390.png, upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/after-390.png, upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/before-1280.png, upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/after-1280.png. Before: the page is empty, only the faint grid is there. After: "Opening your dashboard…" stands in the middle. After ten seconds the second line says "Still waiting? Check your connection and reload this page." Nothing is cut off or overlaps at either width. Before: "Friday, please." stands twice, once as "Saved here — waiting for acceptance" and once as "delivered"; on the computer a box "1 saved message for this browser identity" with three buttons stands above the list. After: it stands once, as "delivered", and the box is gone. Nothing is cut off or overlaps at either width.

## Member: Show a message while the dashboard opens

- **Harm:** The page looked broken while it downloaded and checked the sign-in address.
- **Smallest change:** Show a short message in the first HTML response. Load styles in parallel and leave the message in place through the sign-in check.
- **Left out on purpose:** Sign-in decisions, remembered sessions, the scan page, the legacy dashboard and the help for browsers without JavaScript remain unchanged.

### Summary of the change

Show progress before the dashboard scripts arrive.

### Decision-point inventory

The current sign-in flow still chooses between a saved session, a phone ticket, a linked computer and the PIN.

### 1. Over-block

The message never covers a sign-in form or the dashboard once either is ready.

### 2. Under-block

A sign-out in another tab still removes private content before the next address check.

### 3. Level-of-abstraction fit

Simplest sound route: Use static text and a delayed CSS visibility change without a timer in application code.

### Framework generality

Every engine uses the same HTML. No model makes a decision.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The console keeps the sign-in and refusal paths from the linked computer change.

### 6. External surfaces

The console and its preview share the same opening screen.

### 6b. Operator-surface quality

The first page names what is opening. It gives a next step only after a long wait. The opening message contains no account or device details.

#### Agent proposes, operator approves

The page suggests checking the connection and reloading. Only the person can reload it.

### 6c. Delight the user

1. The first line stands alone until the wait reaches ten seconds.
2. The second line tells the reader how to try again.
3. Both lines use the system font with room to wrap on a phone.
4. The text has no internal names, codes or diagnostic output.
5. A change in visibility adds the hint without motion.

The pictures use an isolated local server with scripts held back. The earlier page had its stylesheet. The new page also had its stylesheet held back.

Phone

- Before: upgrades/side-effects/shots/dashboard-opening/before-390.png

![Before: The page is blank. Phone](shots/dashboard-opening/before-390.png)

- After: upgrades/side-effects/shots/dashboard-opening/after-390.png

![After: The opening message is visible. Phone](shots/dashboard-opening/after-390.png)

- Delayed: upgrades/side-effects/shots/dashboard-opening/delayed-390.png

![Delayed: The connection hint appears after ten seconds. Phone](shots/dashboard-opening/delayed-390.png)

Computer

- Before: upgrades/side-effects/shots/dashboard-opening/before-1280.png

![Before: The page is blank. Computer](shots/dashboard-opening/before-1280.png)

- After: upgrades/side-effects/shots/dashboard-opening/after-1280.png

![After: The opening message is visible. Computer](shots/dashboard-opening/after-1280.png)

- Delayed: upgrades/side-effects/shots/dashboard-opening/delayed-1280.png

![Delayed: The connection hint appears after ten seconds. Computer](shots/dashboard-opening/delayed-1280.png)

### 7. Multi-machine posture

The first response comes from the machine serving the dashboard. No information moves between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Only the opening screen changes. In isolated Chromium at 390 and 1280 pixels with scripts and styles held back, the first text appeared at 12 milliseconds on the local server. The hint was visible by 10.15 seconds at both widths. These timings measure the opening text only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The new message cannot start an action.

### Evidence pointers

tests/unit/console-dom.test.ts, tests/integration/console-static-serving.test.ts and tests/e2e/dashboard-console-default-lifecycle.test.ts. In isolated Chromium at 390 and 1280 pixels with scripts and styles held back, the first text appeared at 12 milliseconds on the local server. The hint was visible by 10.15 seconds at both widths. These timings measure the opening text only.

### Seen before

- **Searched:** dashboard entry routing, preview serving, sign-in, linking and sign-out.
- **Found:** the stylesheet blocked the first text and the page cleared before the address check answered.

### Constitution check

One run checked 113 standards and found one issue under Rule 120 because the hint suggests checking the connection and reloading. The browser continues loading on its own. The hint can appear before JavaScript arrives, when the dashboard cannot check connectivity or retry a failed request. A timed reload would discard a slow download and could repeat forever. The person can keep waiting or choose to retry. Design approved this wording and Identity requested no automatic reload.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** Code review passed on 251b214d against e2f73c0b with tests fe075fc7. The review covered the standalone change. On sign-out the console removes private content before waiting for the server. Stylesheet success and failure both allow startup to continue. A stalled stylesheet leaves the opening text and ten-second hint visible. The console permits the inline style, and browsers with JavaScript disabled retain their separate help.

Identity reviewed the sign-in boundary and Design approved both sentences. The independent source review flagged warm and failed stylesheet loads for browser verification.

Ladder Operations and Design Standards opened the six images. At both 390 and 1280 pixels the old screen was blank while scripts loaded. The new message appeared with scripts and styles delayed. The second line wrapped without displacing the first.

Operations reviewed d9829cb7 with red 646e441e. The only revision was the integration test reader’s UTF-8 decoding. The assertion still requires the exact opening sentence including its ellipsis. The earlier browser images apply unchanged.

The phone comparison covered before-390.png, after-390.png and delayed-390.png. The computer comparison covered before-1280.png, after-1280.png and delayed-1280.png. Both show the new line immediately and the hint after ten seconds.

Tier 1. Runtime file: dashboard/console/index.html and dashboard/console/console.js. Test file: tests/unit/console-dom.test.ts, tests/integration/console-static-serving.test.ts and tests/e2e/dashboard-console-default-lifecycle.test.ts.

- **Harm removed.** The page looked broken while it downloaded and checked the sign-in address.
- **Smallest change.** Show a short message in the first HTML response. Load styles in parallel and leave the message in place through the sign-in check.
- **Left out on purpose.** Sign-in decisions, remembered sessions, the scan page, the legacy dashboard and the help for browsers without JavaScript remain unchanged.
- **Over-block and under-block.** The temporary message leaves when the next screen takes over.
- **Failure.** If scripts never arrive, the first page still offers help. A failed stylesheet request releases the sign-in check.
- **Does the server wait?** The ten-second delay applies only to the hint. It never delays sign-in.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The first response comes from the machine serving the dashboard. No information moves between machines.
- **External surfaces.** The console and its preview share the same opening screen.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation.

### Seen before

- **Searched:** dashboard entry routing, preview serving, sign-in, linking and sign-out.
- **Found:** the stylesheet blocked the first text and the page cleared before the address check answered.

### Constitution check

One run checked 113 standards and found one issue under Rule 120 because the hint suggests checking the connection and reloading. The browser continues loading on its own. The hint can appear before JavaScript arrives, when the dashboard cannot check connectivity or retry a failed request. A timed reload would discard a slow download and could repeat forever. The person can keep waiting or choose to retry. Design approved this wording and Identity requested no automatic reload.

### Framework generality

Every engine uses the same HTML. No model makes a decision.

## Member: A message your agent has already received leaves the saved messages

- **Harm:** the dashboard waits for the number of a message before it takes a sent text off the saved list. For a plain text in a Telegram conversation the server answers with the number of an event instead. So the page can ask up to seven times and then keep a message that has long arrived, marked as needing a look. A Stop sent directly could be called uncertain in the same way. This was found by reading the code on 27 December 2026; no report of it is known to us.
- **Smallest change:** one place in the dashboard reads the final answer and takes the number of the event where the number of a message is missing. Both readers of that answer use it.
- **Left out on purpose:** the server and its answers, the saved list, the number of tries and their pauses stay as they are.

### Summary of the change

outbox-runner.js reads the final answer in one place and accepts the number of the event for a plain Telegram text or Stop.

### Decision-point inventory

One, by fixed rules: is this answer final? Status 200, a yes, a Telegram conversation and a number. No text is interpreted and no model is asked.

### 1. Over-block

None. Nothing is held that was sent before.

### 2. Under-block

A yes without any number is still not taken as final. The message then stays on the saved list, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the part of the page that sends and reads the answer.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

The page may now take a message off its own saved list when the server says yes and names the event. It sends nothing by that, and it cannot stop or start anything new. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A message with a file is recognised by its message number first, as before. Slack and app conversations are not touched.

### 6. External surfaces

On the Chats page a delivered text leaves the saved messages, and a direct Stop is shown as received. Nothing new is drawn; no button and no text changes.

### 6b. Operator-surface quality

Nothing new is drawn. A delivered text stands once in the conversation, with the word "delivered", and no longer a second time as waiting. The box with saved messages and its three buttons no longer opens for it. No id and no command is shown, and nothing runs off the side at 390 or 1280 pixels.

### 6c. Delight the user

Whoever sends a text sees it arrive, and is not asked to check something that is already done.

1. Clear visual hierarchy: the conversation is the first thing again; no box about saved messages stands above the list.
2. One obvious next action: writing the next message. Three buttons that led nowhere are gone.
3. Calm spacing and type: unchanged.
4. No internal ids or raw formatting: plain words only.
5. Polish matched across surfaces: phone and computer show the same message with the same word.

The pictures come from the real page in a real browser, against a small server with invented answers in the form the real one gives.

- Before: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/before-390.png

![Before. Phone](shots/a-received-message-leaves-the-saved-list/before-390.png)

- After: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/after-390.png

![After. Phone](shots/a-received-message-leaves-the-saved-list/after-390.png)

- Before: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/before-1280.png

![Before. Computer](shots/a-received-message-leaves-the-saved-list/before-1280.png)

- After: upgrades/side-effects/shots/a-received-message-leaves-the-saved-list/after-1280.png

![After. Computer](shots/a-received-message-leaves-the-saved-list/after-1280.png)

### 7. Multi-machine posture

The saved list lives in the browser. The answer has the same form on every machine.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

The page now knows both forms of a final answer. Found by reading the code on 27 December 2026; no report of it is known to us.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Fewer repeated requests: a delivered text is no longer asked for again. The limit of seven tries stays.

### Evidence pointers

tests/unit/console-outbox-runner.test.ts. Found by reading the code on 27 December 2026; no report of it is known to us.

### Seen before

- **Searched:** the dashboard code that sends and saves, the route that answers, and earlier changes.
- **Found:** the server gives the number of a message only when a file goes along; the page expected it always.
- **Not a repeat:** main still expects it; two new cases show it.
- **Honest limit:** found by reading; no report of it is known to us, and it was not counted. It was shown in a real browser with invented answers, not on a live agent yet; one plain text into a test conversation follows after the installation.

### Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **Seven tries is a chosen limit.** It is the limit of today and is not touched. After it nothing is lost: the message stays on the saved list with a note.
- **Send and Stop were not shown on the live page.** Right. The cases use invented answers in the form the server gives, and the route that gives them was read. Before and after were also seen in a real browser against such answers. After the installation one plain text is sent from the page into a test conversation, to see that it leaves the saved list at once. Until then this is not proved on a live agent, and the record says so.
- **"Nobody reported it" is wider than the search.** Right. It now says that it was found by reading the code and that no report of it is known to us.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 27 December 2026.

**Verdict:** PASS on the code

1. The whole change of outbox-runner.js was read, and the answer the server really gives for a Telegram text: a yes, the outcome and the number of the event; the number of a message only when files go along.
2. One function decides for both callers, the saved send and the direct stop. Without a message number only status 200, a clear yes, the address of a Telegram conversation and a number that is not empty count. Provisional answers, a no, a missing number and other conversations stay out, each with a line in a test.
3. The number is set before it is handed to the saved list and to the list of this browser's own messages, so no empty number is written anywhere.
4. The fault was found by reading the code. The reader ran no tests.
5. Without the repair two cases fail, both for the planned reason. The second one, about the direct stop, does not reach its comparison: the page itself says "The stop may have reached the session. Check the conversation before sending another stop.", although the server had confirmed the stop. That is the fault itself; the reader accepted it.

**Pictures reviewed (Claude Builder Two, who did not write the change):** before-390.png, after-390.png, before-1280.png and after-1280.png, opened by the reviewer of the pictures on 27 December 2026. Before: the delivered text stands twice, once as waiting. After: once, as delivered. The conversations in them are invented.

Tier 1. Runtime file: dashboard/console/outbox-runner.js. Test file: tests/unit/console-outbox-runner.test.ts.

- **Harm removed.** The dashboard waits for the number of a message before it takes a sent text off the saved list. For a plain text in a Telegram conversation the server answers with the number of an event instead. So the page can ask up to seven times and then keep a message that has long arrived, marked as needing a look. A Stop sent directly could be called uncertain in the same way. This was found by reading the code on 27 December 2026; no report of it is known to us.
- **Smallest change.** One place in the dashboard reads the final answer and takes the number of the event where the number of a message is missing. Both readers of that answer use it.
- **Left out on purpose.** The server and its answers, the saved list, the number of tries and their pauses stay as they are.
- **Over-block and under-block.** Over-block: none. Under-block: an answer without any number still keeps the message on the list.
- **Failure.** If the answer cannot be read as a clear yes, the message stays saved.
- **Does the server wait?** No.
- **Layer and authority.** The page may now take a message off its own saved list when the server says yes and names the event. It sends nothing by that, and it cannot stop or start anything new. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The saved list lives in the browser. The answer has the same form on every machine.
- **External surfaces.** On the Chats page a delivered text leaves the saved messages, and a direct Stop is shown as received. Nothing new is drawn; no button and no text changes.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the dashboard code that sends and saves, the route that answers, and earlier changes.
- **Found:** the server gives the number of a message only when a file goes along; the page expected it always.
- **Not a repeat:** main still expects it; two new cases show it.
- **Honest limit:** found by reading; no report of it is known to us, and it was not counted. It was shown in a real browser with invented answers, not on a live agent yet; one plain text into a test conversation follows after the installation.

### Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **Seven tries is a chosen limit.** It is the limit of today and is not touched. After it nothing is lost: the message stays on the saved list with a note.
- **Send and Stop were not shown on the live page.** Right. The cases use invented answers in the form the server gives, and the route that gives them was read. Before and after were also seen in a real browser against such answers. After the installation one plain text is sent from the page into a test conversation, to see that it leaves the saved list at once. Until then this is not proved on a live agent, and the record says so.
- **"Nobody reported it" is wider than the search.** Right. It now says that it was found by reading the code and that no report of it is known to us.

### Framework generality

The page speaks with the server, not with a framework. It is the same for sessions of claude-code, codex-cli, gemini-cli or another framework.

## Member: A server started by hand uses the Node of the agent

- **Harm:** The database parts of an agent are built for the Node that belongs to the agent. A start by hand took the Node of the shell instead. On 27 December 2026 such a start on one machine ran with Node 24 while the agent had Node 26, and the server reported degraded health. Started with the agent’s own Node it was healthy.
- **Smallest change:** The background start asks the existing resolver for the agent’s own Node first. If that file is there, is another program than the one running now, and answers with a version within three seconds, the server starts with it. Otherwise it starts with the launcher’s Node, as before.
- **Left out on purpose:** A start in the foreground and the automatic supervision stay as they are. The supervision uses the agent’s own Node already. The check asks for a version only; it does not load the database and proves no more than that this Node runs.

### Summary of the change

The background start by hand prefers the agent’s own Node and keeps the launcher’s as the way back.

### Decision-point inventory

Which Node runs the server? The agent’s own when it exists, can be run and answers with a version. Otherwise the one that ran the command.

### 1. Over-block

None. A start that worked before still starts.

### 2. Under-block

A Node that answers with a version but does not fit the database parts is still taken. The check of the database parts at the start is there for that, as before.

### 3. Level-of-abstraction fit

Simplest sound route: The choice is made where the command for the background is put together, with the resolver that already exists. No setting and no second resolver is added.

### Framework generality

The start of the server does not depend on the agent framework. Claude Code and Codex agents start the same way.

### 4. Signal and authority

No authority changes. The start runs with the same rights and the same directory as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The supervisor and the watchdog choose their Node as before. The repair of the database parts still runs in the server that has started, and now finds the Node it was built for.

### 6. External surfaces

None is changed. The resolver has one new option, off by default; only the background start sets it.

### 7. Multi-machine posture

Each machine decides for itself at its own start, from its own files. Nothing goes between machines. For a team nothing changes: only somebody who can already start the server on that machine reaches this step.

### 8. Rollback cost

Reverting brings the launcher’s Node back. Nothing stored changes.

### Conclusion

A background start by hand now asks for the agent’s own Node first, as the supervisor does. When that Node is missing or does not answer, the start still takes the launcher’s, and the two can then differ as before. After the installation, one start by hand on a throwaway agent whose shell has another major version of Node: the server must run with the agent’s own Node and report good health.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no loop and no retry. The question for the version is asked once.

### Evidence pointers

tests/unit/resolveNodeBinary.test.ts, tests/e2e/detached-server-runtime-alive.test.ts. After the installation, one start by hand on a throwaway agent whose shell has another major version of Node: the server must run with the agent’s own Node and report good health.

### Seen before

- **Searched:** the start command, the background and the foreground branch of the server start, the supervisor, the watchdog, the resolver and its readers, and the repairs of the database parts.
- **Found:** the background branch built its command with the Node that ran the command line. The supervisor already uses the agent’s own. The repairs of the database parts work for the program that already runs, so they cannot choose the Node of the next start.
- **Kept:** the full path of the launcher and the named project directory, which an earlier change added on purpose, stay as the way back.
- **Reported, not repeated by the builder:** the degraded and the healthy start on the real machine.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; both are answered here.

- **Judgment within floors.** The three seconds are a limit for one question to a local program that normally answers in a fraction of a second. Somebody sits in front of the command and waits, so the wait needs an end. When it runs out, nothing is refused: the server starts with the launcher's Node, exactly as it did before this change. A longer or changing limit would add a rule without a case that needs it.
- **Verify the state, not its symbol.** Right about the sentence in the conclusion: it said that all background starts use the same Node, although the way back can take another one. The sentence is corrected. That the question proves only that this Node runs, and not that the database parts fit, already stands under what is left out; the check of those parts at the start stays as it is.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference against the start command, the resolver and the supervisor on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 70fb61dec5cfabcb3083209b38c6ff983ffa62da. An earlier head differs from it by one comment line only

1. The longer list of tests for the server start runs before this change is published.
2. It does not stand in one run with another change of the resolver.

Tier 1. Runtime file: src/commands/server.ts, src/utils/resolveNodeBinary.ts. Test file: tests/unit/resolveNodeBinary.test.ts, tests/e2e/detached-server-runtime-alive.test.ts.

- **Harm removed.** The database parts of an agent are built for the Node that belongs to the agent. A start by hand took the Node of the shell instead. On 27 December 2026 such a start on one machine ran with Node 24 while the agent had Node 26, and the server reported degraded health. Started with the agent’s own Node it was healthy.
- **Smallest change.** The background start asks the existing resolver for the agent’s own Node first. If that file is there, is another program than the one running now, and answers with a version within three seconds, the server starts with it. Otherwise it starts with the launcher’s Node, as before.
- **Left out on purpose.** A start in the foreground and the automatic supervision stay as they are. The supervision uses the agent’s own Node already. The check asks for a version only; it does not load the database and proves no more than that this Node runs.
- **Over-block and under-block.** Nothing new is blocked. If the agent’s own Node is missing or does not run, the start goes on as before.
- **Failure.** If the check fails, for example because a link is replaced in that moment, the launcher’s Node is used. The start never stops because of it.
- **Does the server wait?** Up to three seconds once, at a background start by hand, and only when the two programs are different. Usually it is a fraction of a second.
- **Layer and authority.** No authority changes. The start runs with the same rights and the same directory as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine decides for itself at its own start, from its own files. Nothing goes between machines. For a team nothing changes: only somebody who can already start the server on that machine reaches this step.
- **External surfaces.** None is changed. The resolver has one new option, off by default; only the background start sets it.
- **Rollback.** Reverting brings the launcher’s Node back. Nothing stored changes.
- LIVE: on with the installation

### Seen before

- **Searched:** the start command, the background and the foreground branch of the server start, the supervisor, the watchdog, the resolver and its readers, and the repairs of the database parts.
- **Found:** the background branch built its command with the Node that ran the command line. The supervisor already uses the agent’s own. The repairs of the database parts work for the program that already runs, so they cannot choose the Node of the next start.
- **Kept:** the full path of the launcher and the named project directory, which an earlier change added on purpose, stay as the way back.
- **Reported, not repeated by the builder:** the degraded and the healthy start on the real machine.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named two points; both are answered here.

- **Judgment within floors.** The three seconds are a limit for one question to a local program that normally answers in a fraction of a second. Somebody sits in front of the command and waits, so the wait needs an end. When it runs out, nothing is refused: the server starts with the launcher's Node, exactly as it did before this change. A longer or changing limit would add a rule without a case that needs it.
- **Verify the state, not its symbol.** Right about the sentence in the conclusion: it said that all background starts use the same Node, although the way back can take another one. The sentence is corrected. That the question proves only that this Node runs, and not that the database parts fit, already stands under what is left out; the check of those parts at the start stays as it is.

### Framework generality

The start of the server does not depend on the agent framework. Claude Code and Codex agents start the same way.
