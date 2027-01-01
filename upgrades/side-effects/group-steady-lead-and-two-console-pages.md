# Side-Effects Review — Group: a busy minute keeps the lead, and two pages of the web console do more

**Version / slug:** `group-steady-lead-and-two-console-pages`

**Change class:** capability — ladder: not applicable: the reading aloud starts only at a tap of the person, uses a voice of the browser itself, decides nothing and calls no model, and the two other members are corrections

1. **Harm, one per member:** (1) The leading computer must confirm its lead with another computer at least once a minute. When the other one was busy for about two minutes, the leading computer gave up the lead and restarted its own server. Nobody led in that time, although the leading computer was healthy. (2) The web chat offered nothing for a person who wants to listen to an answer. This is a new ability; no count of the harm exists. (3) The page drew nothing until its chart had been read. The server asked GitHub for the whole window in one search, and one failed page of it threw away all days. So the page opened late every time, and the chart never appeared.
2. **Smallest change:** (1) Without a setting the lead now lasts 180 seconds instead of 60, and at most half of the time after which a silent computer is called gone. Two waiting times derived from it keep their old numbers. LIVE: after the installation; then the server logs of two computers are looked at for a busy minute without a lost lead. (2) One choice in the menu of a message, one button while a message is read, and one small function on the page. LIVE: on 4 January 2027 at 12:00 Pacific the ordering session looks at it in a conversation of a throwaway agent. (3) The page draws its other sections first and fills in the headline and the chart when they arrive. The server asks day by day, keeps the days that are over, asks a failed day once more and names a day that is still missing. LIVE: after the installation the time to the first section and the chart for 7, 14 and 30 days are looked at.
3. **Left out:** (1) A lead time that somebody set stays. The ways of confirming, of taking over and of handing over the lead are unchanged. (2) Every message, the order of the menu before the new choice, pins, replies, forwarding and everything on the server stay as they are. (3) The measures in the chart and how they are weighed, the choice of 7, 14 or 30 days, the check of the sign-in, and the rule that no figure is invented stay. Nothing is written to disk.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The lead survives a busy minute of the other computer | group-steady-lead-and-two-console-pages.md | upgrades/side-effects/steady-lead-and-two-console-pages.eli16.md |
| A message in the web chat can be read aloud | group-steady-lead-and-two-console-pages.md | upgrades/side-effects/steady-lead-and-two-console-pages.eli16.md |
| The Development page opens before its chart | group-steady-lead-and-two-console-pages.md | upgrades/side-effects/steady-lead-and-two-console-pages.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each stands alone in files of its own, and each makes something work that stopped or was missing for the person, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the length of the lead no setting is added; the existing one still counts. For the reading aloud no setting is added. For the Development page no setting is added.

## Side-effects questions

1. **Over-block:** After a sudden failure the takeover waits up to two minutes longer. If a planned restart never comes back and no start was measured yet, the others wait up to about ten minutes instead of about four. A browser that has good voices only over the net offers nothing. None. The page shows more than before.
2. **Under-block:** Silence of more than three minutes still ends the lead. All computers of an agent should use the same failover time; two different ones set by hand could let a second computer take the lead up to a minute early. A page can only ask the browser whether a voice works on the computer. A browser that gives a wrong answer would be believed, and the text could then go to the maker of that voice. Nobody listened to the sound in the tests, and no real phone was used. The very first opening after a start of the server still asks for every day, so the chart can take some seconds. A single day with more than 1,000 changes stays missing and is named.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may lead and who may take over is decided by the same signed record and the same checks. Only text is read that the person already sees on the page. The check of the sign-in stays as it was. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The renewal, the reserve for a planned restart and the rule after a computer froze follow the length of the lead and grow with it. Computers with the old and the new default work side by side. A message keeps its Stop reading button when it is drawn anew while it is read. The menu closes when reading begins. The page reads itself again every 30 seconds as before; a refresh does not start a second read for the same window while one is open.
6. **External surfaces:** None for the length of the lead; The menu and the last line of a message in an open conversation of the web chat; The headline of the Development page and its Pace section.
7. **Multi-machine posture:** The leading computer writes the end of its lead into the signed record, and every other computer obeys that end; old and new defaults work side by side. Everything happens in the browser of the person; the computers of the agent take no part in it. Each server asks GitHub for itself and keeps the days in its own memory.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the lead lasts one minute again. A person can also set multiMachine.leaseTtlMs to 60000 on a computer. No record has to be changed. After a revert the choice is gone; nothing is stored. After a revert the page waits for one large search again; no stored data changes.

## Framework generality

The lead is decided in the server and does not depend on the engine behind a session. The page is the same for every engine a session runs on. The page belongs to the server of the agent and does not depend on the engine behind a session.

## Self-action

unbounded-self-action: no job is added.

## Tests

- With the new tests on the program as it was exactly seven of 29 cases fail. With the change 19792 cases of 179 files pass on a Linux machine and a Mac, and two more are switched off in main itself.
- Without the change exactly the two planned cases of 11 fail. With it all 20152 cases of the 159 named files pass, none skipped.
- Without the change exactly the twelve planned cases of 34 fail. With it all 18949 cases of the 128 named files pass, none skipped.

## 6b. Operator-surface quality

No page changes for the length of the lead. One choice in the menu of a message and one button while it is read. The Development page opens with its sections, and the chart is filled in.

## 6c. Delight the user

A person can listen to a long answer, opens the Development page without waiting, and does not lose the leading computer in a busy minute.

The pictures come from a real browser with invented content.

The menu of a message and a message while it is read, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-390-menu.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-390-menu.png

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-390-reading.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-390-reading.png

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-1280-menu.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-1280-menu.png

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-1280-reading.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-1280-reading.png

The Development page five seconds after opening, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/development-opens-before-its-chart/before-390.png
- After: upgrades/side-effects/shots/development-opens-before-its-chart/after-390.png

- Before: upgrades/side-effects/shots/development-opens-before-its-chart/before-1280.png
- After: upgrades/side-effects/shots/development-opens-before-its-chart/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No job is added. The lead still runs out by itself, and nothing is renewed without a confirmation from another computer. Reading ends by itself at the end of the message, and at once at a tap, on an error or on leaving the conversation. At most two tries for a question and six questions at a time for one opening; no timer is added on the server.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The lead survives a busy minute of the other computer: 2026-12-24 #5135 "A machine that led last comes back as the leader in one start"; 2026-12-28 #5574 "Group: after a restart a machine steps back when another one already leads"; 2026-12-28 #5574 "After a restart a machine steps back when another one already leads".
  - A message in the web chat can be read aloud: 2026-12-30 #5710 "A chat on the web opens at once"; 2026-12-28 #5597 "A message waits while a menu is open in its session, and a person can still answer it"; 2026-12-27 #5417 "An Inbox view for conversations".
  - The Development page opens before its chart: 2026-12-25 #5231 "Pace figures stand under the days they were read for".
- **Differs:** Earlier repairs made the confirmation faster and the restart orderly; none changed how long the lead lasts. The page could show a message but had no way to speak it. Earlier the whole window was one search, and the page waited for it.

## Constitution check

Checked for each change by 31 December 2026 (one check for the length of the lead; one check for the reading aloud; one check for the Development page), every run completed; every point is answered in the member's record: One completed check for the length of the lead with two points: one kept with its reason, one changed the text, One completed check for the reading aloud with five points, all answered in the record, One completed check for the Development page with ten points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/read-a-message-aloud/before-390-menu.png, upgrades/side-effects/shots/read-a-message-aloud/after-390-menu.png, upgrades/side-effects/shots/read-a-message-aloud/before-390-reading.png, upgrades/side-effects/shots/read-a-message-aloud/after-390-reading.png, upgrades/side-effects/shots/read-a-message-aloud/before-1280-menu.png, upgrades/side-effects/shots/read-a-message-aloud/after-1280-menu.png, upgrades/side-effects/shots/read-a-message-aloud/before-1280-reading.png, upgrades/side-effects/shots/read-a-message-aloud/after-1280-reading.png, upgrades/side-effects/shots/development-opens-before-its-chart/before-390.png, upgrades/side-effects/shots/development-opens-before-its-chart/after-390.png, upgrades/side-effects/shots/development-opens-before-its-chart/before-1280.png, upgrades/side-effects/shots/development-opens-before-its-chart/after-1280.png. Before, the menu of a message offers only Pin, and a message has no button for reading. After, Read aloud stands directly above Pin, and the message that is read shows the button Stop reading beside its time. Nothing else on the page has moved, and at 390 points nothing is cut off. The conversation is invented. Before, five seconds after opening, the page shows only a grey loading bar. After, the sections on shipping and feedback can be read, and the line under the headline says that Pace is still being read. At 390 points nothing is cut off. The data is made up.

## Member: The lead survives a busy minute of the other computer

- **Harm:** The leading computer must confirm its lead with another computer at least once a minute. When the other one was busy for about two minutes, the leading computer gave up the lead and restarted its own server. Nobody led in that time, although the leading computer was healthy.
- **Smallest change:** One default value: without a setting, the lead now lasts 180 seconds instead of 60, and at most half of the time after which a silent computer is called gone. Two other waiting times that were derived from it keep their old numbers.
- **Left out on purpose:** A lead time that somebody set stays as it is. The ways of confirming, of taking over and of handing over the lead are unchanged, and so is the time after which a silent computer is called gone.

### Summary of the change

resolveSeamlessnessConfig gives leaseTtlMs a default of 180 seconds, at most half of the failover threshold and at least two heartbeats. The standby pull and the wait for a late tail follow the heartbeat or a set lease, as before.

### Decision-point inventory

None by a model. One number is worked out at the start of the server.

### 1. Over-block

After a sudden failure the takeover waits up to two minutes longer. If a planned restart never comes back and no start was measured yet, the others wait up to about ten minutes instead of about four; after the first measured start this reserve is much shorter. The warning that a dead leader cannot be replaced, because nobody is reachable, comes after 180 seconds instead of 60.

### 2. Under-block

Silence of more than three minutes still ends the lead. If a person chose a failover time of less than six minutes, the lead is shorter than three minutes, down to one minute as before. Limit: all computers of an agent should use the same failover time. One set below three minutes beside a longer one can take the lead up to a minute before the old leader stops. The same holds if a person set the rule of missed renewals to one or two beside a lead of 60 seconds. Nobody has seen either case, and the program writes neither setting by itself.

### 3. Level-of-abstraction fit

Simplest sound route: the one place where the defaults are worked out; everything that depends on the length of the lead reads it from there.

### Framework generality

The lead is decided in the server and does not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new right. Who may lead and who may take over is decided by the same signed record and the same checks. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The renewal, the time in which another computer counts as reachable, and the reserve for a planned restart follow the length of the lead by design and grow with it. The heartbeat, the time limit of one request, the pull every five seconds and the time after which a computer is called gone do not change. The rule of six missed renewals, where it is on, waits longer on a computer without its own value; the end of the lead comes first. The rule after a computer froze, off by default, waits 180 seconds awake instead of 60 and at most 30 minutes instead of ten. Actions of the Chief of Staff on another computer accept a leader whose last renewal is up to 180 seconds old, and wait 180 seconds before they settle what an earlier leader had claimed.

### 6. External surfaces

No new route, setting, notice or word for a person.

### 7. Multi-machine posture

The leading computer writes the end of its lead into the signed record, and every other computer obeys that end. So computers with the old and the new default can work side by side, in both directions.

### 8. Rollback cost

Revert the commit, or set multiMachine.leaseTtlMs to 60000 on a computer. After the next start the lead lasts one minute again. No record has to be changed.

### Conclusion

A minute or two of silence from a busy computer no longer ends a healthy lead, and two computers still never lead at once. Seven cases failed on the code before this change, among them the one with two silent minutes: the other computer was allowed to take the lead after 60 seconds. With the change the lead stays. In both mixed cases there is no second in which one computer leads and the other may take over.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The lead still runs out by itself. Nothing is renewed without a confirmation from another computer.

### Evidence pointers

tests/unit/seamlessnessConfig.test.ts. Seven cases failed on the code before this change, among them the one with two silent minutes: the other computer was allowed to take the lead after 60 seconds. With the change the lead stays. In both mixed cases there is no second in which one computer leads and the other may take over.

### Seen before

- **Searched:** every place that reads the length of the lead, the default settings, the update steps, both spec pages on the lead, and earlier repairs of a lead that was lost.
- **Found:** the value was derived from the heartbeat, twice 30 seconds. Two more waiting times were derived from it in turn.
- **Reused:** the one place where the defaults are worked out. No new setting.
- **Not a repeat:** earlier repairs made the confirmation itself faster and the restart orderly. None changed how long the lead lasts.
- **Honest limit:** a second computer that stays silent for longer than three minutes still ends the lead.

### Constitution check

One completed run on 31 December 2026 at 16:46 Pacific, 113 standards, 2 possible points. One is kept, one changed the text:

- **Why 180 seconds, half and two heartbeats (Judgment Within Floors):** kept. The length of the lead is a safety limit between computers that may not reach each other. In that moment no computer can judge for the other, so both must know the same end beforehand. Seen: on 30 December a healthy leading computer lost the lead and restarted because the other one was busy for about two minutes. 180 seconds covers that, half of the failover time keeps two computers from leading at once, and two heartbeats allow one missed answer. Nobody is asked and nothing is refused by these numbers, and a person can set another length.
- **Evidence from settings only (Bug-Fix Evidence Bar):** the text now says what the cases run. Two of them use the real class that decides who leads, second by second through 150 and 400 seconds without an answer, and the first one fails on the code before this change. They do not start servers. The renewal and the restart are unchanged and keep their own cases.

### Second-pass review

**Reviewer:** echo-claude-builder-four, a session that did not write the code, on 31 December 2026.

**Verdict:** PASS on the code

1. Half of the failover time is the right line as long as all computers of an agent use the same failover time. The leader stops one lease after its last confirmed renewal; the others call it dead one failover time after its last sign.
2. Two mixed settings, both only written by hand, could let a second computer lead up to a minute early. The reviewer asked for one sentence about it as a limit and for no code. It is in, under "Under-block".
3. Four more times follow the length of the lease: the reserve of a planned restart without a measured start, the rule after a freeze, two windows of the Chief of Staff actions, and one warning. All four are named in this paper now. The first is a cost: up to about ten minutes instead of four if such a restart never comes back.
4. The mixed case holds the end of the lease and the rule of missed renewals with the real class. The failover way is held by the table of failover times.
5. Two texts outside this change still give the old numbers: a comment in StallReconfirm.ts and three table lines of the seamlessness spec. They go with the next change of those files.
6. The reviewer read the source and ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/core/seamlessnessConfig.ts, src/core/types.ts (two comments). Test file: tests/unit/seamlessnessConfig.test.ts.

- **Harm removed.** The leading computer must confirm its lead with another computer at least once a minute. When the other one was busy for about two minutes, the leading computer gave up the lead and restarted its own server. Nobody led in that time, although the leading computer was healthy.
- **Smallest change.** One default value: without a setting, the lead now lasts 180 seconds instead of 60, and at most half of the time after which a silent computer is called gone. Two other waiting times that were derived from it keep their old numbers.
- **Left out on purpose.** A lead time that somebody set stays as it is. The ways of confirming, of taking over and of handing over the lead are unchanged, and so is the time after which a silent computer is called gone.
- **Over-block and under-block.** Over-block: after a sudden failure of the leading computer, another one may take over only when the lead has run out, up to two minutes later than before. Under-block: a second computer that stays silent for longer than three minutes still costs the healthy leading computer the lead.
- **Failure.** If nothing is set, the new default applies. A value that is set is taken as it is, also a short one. If no other computer confirms in time, the leading computer steps down as before, only later.
- **Does the server wait?** Nothing waits that did not wait before. The lead runs out later, and it is renewed about every 60 seconds instead of every 30.
- **Layer and authority.** No new right. Who may lead and who may take over is decided by the same signed record and the same checks. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The leading computer writes the end of its lead into the signed record, and every other computer obeys that end. So computers with the old and the new default can work side by side, in both directions.
- **External surfaces.** No new route, setting, notice or word for a person.
- **Rollback.** Revert the commit, or set multiMachine.leaseTtlMs to 60000 on a computer. After the next start the lead lasts one minute again. No record has to be changed.
- LIVE: on for every agent that runs on more than one computer and has not set its own value; nothing to set.

### Seen before

- **Searched:** every place that reads the length of the lead, the default settings, the update steps, both spec pages on the lead, and earlier repairs of a lead that was lost.
- **Found:** the value was derived from the heartbeat, twice 30 seconds. Two more waiting times were derived from it in turn.
- **Reused:** the one place where the defaults are worked out. No new setting.
- **Not a repeat:** earlier repairs made the confirmation itself faster and the restart orderly. None changed how long the lead lasts.
- **Honest limit:** a second computer that stays silent for longer than three minutes still ends the lead.

### Constitution check

One completed run on 31 December 2026 at 16:46 Pacific, 113 standards, 2 possible points. One is kept, one changed the text:

- **Why 180 seconds, half and two heartbeats (Judgment Within Floors):** kept. The length of the lead is a safety limit between computers that may not reach each other. In that moment no computer can judge for the other, so both must know the same end beforehand. Seen: on 30 December a healthy leading computer lost the lead and restarted because the other one was busy for about two minutes. 180 seconds covers that, half of the failover time keeps two computers from leading at once, and two heartbeats allow one missed answer. Nobody is asked and nothing is refused by these numbers, and a person can set another length.
- **Evidence from settings only (Bug-Fix Evidence Bar):** the text now says what the cases run. Two of them use the real class that decides who leads, second by second through 150 and 400 seconds without an answer, and the first one fails on the code before this change. They do not start servers. The renewal and the restart are unchanged and keep their own cases.

### Framework generality

The lead is decided in the server and does not depend on the AI program behind a session. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: A message in the web chat can be read aloud

- **Harm:** A person who cannot look at the screen has no way to listen to an answer in the web chat. The page offers nothing for it.
- **Smallest change:** one choice in the menu of a message, one button while a message is read, and one small function on the page.
- **Left out on purpose:** every message, the order of the menu before the new choice, pins, replies, forwarding, and everything on the server.

### Summary of the change

chats.js gets the function that turns a message into words to read and the small reader that belongs to one open conversation. The guide for agents says where to find the choice.

### Decision-point inventory

Is there a voice of the computer, and is there anything to read? The browser and the text of the message answer it. No model is asked.

### 1. Over-block

A browser that has good voices only over the net offers nothing.

### 2. Under-block

A page can only ask the browser whether a voice works on the computer. A browser that gives a wrong answer would be believed, and the text of a message could then go to the maker of that voice.

### 3. Level-of-abstraction fit

Simplest sound route: the page does it alone, because the voice belongs to the browser.

### Framework generality

The page is the same for every program a session runs in.

### 4. Signal and authority

No new authority. Only text is read that the person already sees. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

A message keeps its "Stop reading" button when it is drawn anew while it is read. The menu closes when reading begins.

### 6. External surfaces

The menu and the last line of a message in an open conversation of the web chat.

### 6b. Operator-surface quality

The menu of a message in the web chat gets one more choice, "Read aloud", directly before "Pin". While a message is read, a button "Stop reading" stands in its last line. A message that had no menu before gets the small menu button when there is something to read in it. Nothing else on the page changes.

### 6c. Delight the user

A person can listen to a long answer while doing something else.

1. Clear visual hierarchy: the messages stay as they are; the new choice lives in the menu of the message.
2. One obvious next action: while a message is read there is exactly one button, "Stop reading".
3. Calm spacing and type: the button is at least 44 pixels high and uses the quiet style of the page.
4. No internal ids or raw formatting: addresses and blocks of code are left out, the words of a link are read.
5. Where the browser has no voice of its own, the choice is not shown at all.

The pictures show an invented conversation.

The menu of a message. Phone width

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-390-menu.png

![Before: The menu of a message. Phone width](shots/read-a-message-aloud/before-390-menu.png)

- After: upgrades/side-effects/shots/read-a-message-aloud/after-390-menu.png

![After: The menu of a message. Phone width](shots/read-a-message-aloud/after-390-menu.png)

A message while it is read. Phone width

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-390-reading.png

![Before: A message while it is read. Phone width](shots/read-a-message-aloud/before-390-reading.png)

- After: upgrades/side-effects/shots/read-a-message-aloud/after-390-reading.png

![After: A message while it is read. Phone width](shots/read-a-message-aloud/after-390-reading.png)

The menu of a message. Computer width

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-1280-menu.png

![Before: The menu of a message. Computer width](shots/read-a-message-aloud/before-1280-menu.png)

- After: upgrades/side-effects/shots/read-a-message-aloud/after-1280-menu.png

![After: The menu of a message. Computer width](shots/read-a-message-aloud/after-1280-menu.png)

A message while it is read. Computer width

- Before: upgrades/side-effects/shots/read-a-message-aloud/before-1280-reading.png

![Before: A message while it is read. Computer width](shots/read-a-message-aloud/before-1280-reading.png)

- After: upgrades/side-effects/shots/read-a-message-aloud/after-1280-reading.png

![After: A message while it is read. Computer width](shots/read-a-message-aloud/after-1280-reading.png)

### 7. Multi-machine posture

Everything happens in the browser of the person. The computers of the agent take no part in it.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The choice appears only with a voice of the computer, and every way out of the conversation ends the reading. To be looked at after the installation, on 4 January 2027 at 12:00 Pacific by the session that seals this change: in a conversation of a throwaway agent the choice is in the menu, a message is read by a voice of the computer, and it stops at a tap and on leaving the conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Reading ends by itself at the end of the message, and at once at a tap, on an error, on leaving the conversation or the page, and at sign-out.

### Evidence pointers

tests/integration/console-project-list-first-screen.test.ts. To be looked at after the installation, on 4 January 2027 at 12:00 Pacific by the session that seals this change: in a conversation of a throwaway agent the choice is in the menu, a message is read by a voice of the computer, and it stops at a tap and on leaving the conversation.

### Seen before

- **Searched:** the page of an open conversation, its menu for a message, and the way it shows links and code.
- **Found:** the page has a function that turns a message into its visible words, a menu for each message, and one place where a conversation is closed.
- **Used again:** all three. What is read is what the page shows, without web addresses and without blocks of code.
- **Differs:** the first draft put a button under every message. It is now a choice in the menu. Only a message that had no menu before gets the small menu button.
- **Honest limits:** whether a voice belongs to the computer is what the browser says about it. Which voices exist and how they sound depends on the computer. The sound itself was not listened to in these tests, and no real phone was used.

### Constitution check

One completed run on the record on 31 December 2026 at 14:56 Pacific, 113 standards, 5 possible points, all answered here:

- **No ladder for a new ability (Rule 72, Maturation Path):** kept. It begins only at a tap of the person who listens, sends nothing, stores nothing and decides nothing. There is no authority that could grow step by step. It is looked at after the installation at a fixed time.
- **The browser says whether a voice is local (Verify the State, Not Its Symbol):** true, and named as a limit. A page has no other way to ask. Everything but a clear yes counts as no, so a voice without that word is never used.
- **Addresses and blocks of code are not read (Rule 103, Boundaries Come From Governance, Not Self-Declaration):** kept. Nothing is forbidden by it: the message stays on the page as it is and can be read by the reading aids of the computer. A spoken address or program is hardly to be understood. If somebody asks for it, it can become a choice.
- **Messages of a team (An Instar Agent Always Serves a Team):** kept. Only text is read that the page already shows to this person, on their own tap and by their own browser. For a wrong word of the browser about a voice the same limit holds as above, for one person as for a team.
- **The small button that opens the menu (No Deferrals):** it is as small today and is not made worse here. It is handed on as a task of its own with an owner.

### Second-pass review

**Reviewer:** Dashboard Makeover, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS

1. The changes of the page were read against the version before.
2. The first draft put a button under every message. The new choice stands in the menu, before "Pin", and only the message that is read shows "Stop reading".
3. With a voice of the net and two of the computer, the page took the standard voice of the computer. With a voice of the net alone there was no choice.
4. A tap, a change of conversation and a simulated sign-out each ended the reading, at both widths.
5. All 28 pictures, two widths, light and dark, were **opened by the reviewer**. "Stop reading" is 44 pixels high in all of them. The conversations are invented.
6. Seen beside it, not part of this change: the button that opens the menu is 32 by 24 pixels, before and after. It is handed on as a task of its own.
7. The voice in these tests was simulated. Nobody listened to the sound, and no real phone was used.
8. The reviewer ran none of the listed tests. The test runs, the type check and the code rules are listed apart.
- Before: upgrades/side-effects/shots/read-a-message-aloud/before-390-menu.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-390-menu.png
- Before: upgrades/side-effects/shots/read-a-message-aloud/before-390-reading.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-390-reading.png
- Before: upgrades/side-effects/shots/read-a-message-aloud/before-1280-menu.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-1280-menu.png
- Before: upgrades/side-effects/shots/read-a-message-aloud/before-1280-reading.png
- After: upgrades/side-effects/shots/read-a-message-aloud/after-1280-reading.png

Tier 1. Runtime file: dashboard/console/chats.js, src/data/awareness/web-chat-read-aloud.md. Test file: tests/integration/console-project-list-first-screen.test.ts.

- **Harm removed.** A person who cannot look at the screen has no way to listen to an answer in the web chat. The page offers nothing for it.
- **Smallest change.** One choice in the menu of a message, one button while a message is read, and one small function on the page.
- **Left out on purpose.** Every message, the order of the menu before the new choice, pins, replies, forwarding, and everything on the server.
- **Over-block and under-block.** None. Nothing is refused that was allowed before.
- **Failure.** If the browser cannot start reading, the button goes away and the page stays as it is.
- **Does the server wait?** Nothing waits.
- **Layer and authority.** No new authority. Only text is read that the person already sees. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Everything happens in the browser of the person. The computers of the agent take no part in it.
- **External surfaces.** The menu and the last line of a message in an open conversation of the web chat.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation, in the web chat, wherever the browser names a voice of its own

### Seen before

- **Searched:** the page of an open conversation, its menu for a message, and the way it shows links and code.
- **Found:** the page has a function that turns a message into its visible words, a menu for each message, and one place where a conversation is closed.
- **Used again:** all three. What is read is what the page shows, without web addresses and without blocks of code.
- **Differs:** the first draft put a button under every message. It is now a choice in the menu. Only a message that had no menu before gets the small menu button.
- **Honest limits:** whether a voice belongs to the computer is what the browser says about it. Which voices exist and how they sound depends on the computer. The sound itself was not listened to in these tests, and no real phone was used.

### Constitution check

One completed run on the record on 31 December 2026 at 14:56 Pacific, 113 standards, 5 possible points, all answered here:

- **No ladder for a new ability (Rule 72, Maturation Path):** kept. It begins only at a tap of the person who listens, sends nothing, stores nothing and decides nothing. There is no authority that could grow step by step. It is looked at after the installation at a fixed time.
- **The browser says whether a voice is local (Verify the State, Not Its Symbol):** true, and named as a limit. A page has no other way to ask. Everything but a clear yes counts as no, so a voice without that word is never used.
- **Addresses and blocks of code are not read (Rule 103, Boundaries Come From Governance, Not Self-Declaration):** kept. Nothing is forbidden by it: the message stays on the page as it is and can be read by the reading aids of the computer. A spoken address or program is hardly to be understood. If somebody asks for it, it can become a choice.
- **Messages of a team (An Instar Agent Always Serves a Team):** kept. Only text is read that the page already shows to this person, on their own tap and by their own browser. For a wrong word of the browser about a voice the same limit holds as above, for one person as for a team.
- **The small button that opens the menu (No Deferrals):** it is as small today and is not made worse here. It is handed on as a task of its own with an owner.

### Framework generality

The page is the same for every program a session runs in.

## Member: The Development page opens before its chart

- **Harm:** The Development page drew nothing until its chart had been read. The server asked GitHub for the whole window in one search. On days with many landed changes one page of that search failed, and one failed page threw away all days. A window with more than 1,000 changes was refused outright. So the page opened late every time, and the chart never appeared.
- **Smallest change:** Two halves of one fault. The page draws its other sections first and fills in headline and chart when they arrive. The server asks day by day, keeps the days that are over, asks a failed day once more and names a day that is still missing.
- **Left out on purpose:** The measures in the chart and how they are weighed, the choice of 7, 14 or 30 days, the check of the sign-in, and the rule that no figure is invented. No new page, setting, store or service. Nothing is written to disk.

### Summary of the change

renderDevelopment draws without the pace answer; fillPace reads it with a limit of 45 seconds and replaces only the headline and the Pace section, keeping the focus and an opened “More”. A refresh does not start a second read while the one for the same window is open. In throughputRoutes.ts readDays makes one search for each Pacific day from its start to its end, at most six questions at a time for one opening, and asks for line counts by change, 25 in one question. Finished days and line counts stay in the memory of the router for up to 30 days. The answer carries missingDays.

### Decision-point inventory

Which days may be kept? Decision point: invariant, one clock and no judgment. A day counts as over one hour after its end, because the search of GitHub can lag. Which answer may write the chart? The newest choice only; an older answer is dropped. Is a day shown that failed in part? No, it is named and left out whole.

### 1. Over-block

None. The change holds nothing back; it shows more than before.

### 2. Under-block

The very first opening after a start of the server still asks for every day, and the chart can take some seconds. A single day with more than 1,000 changes stays missing, because the search of GitHub gives no more. A change that GitHub lists later than an hour after the end of its day shows only after the next start of the server.

### 3. Level-of-abstraction fit

Simplest sound route: In the one route that serves the chart and in the page that draws it.

### Framework generality

This is a page of the agent's own server. It does not depend on the program that runs a session, and no model is asked.

### 4. Signal and authority

None is added and none is taken away. The route reads only. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The page reads itself again every 30 seconds as before. Where the merge watcher does not name the repository, links to pull requests appear with the next of these reads after the chart.

### 6. External surfaces

The headline of the Development page and its Pace section.

### 6b. Operator-surface quality

The page shows what it knows at once. The chart section says that it is reading, and a day that GitHub did not report is named in words and never drawn as zero. Nothing is asked of the reader, and no control is added or moved. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Five seconds after opening the page a reader sees the state of shipping and feedback, not a grey bar.

1. Clear visual hierarchy: the headline stands first, then the sections, as before.
2. One obvious next action: none is added. What needs the owner is there without waiting for the chart.
3. Calm spacing and type: the same cards. When the chart arrives only the headline and the Pace section change, so a form that is half filled in stays as it is.
4. No internal ids or raw formatting: the new sentences are plain and name dates.
5. Polish matched across surfaces: phone and computer show the same.

The pictures show both versions with made-up data in Chrome on 31 December 2026, five seconds after opening, while the chart is still being read. One tile says that it cannot tell because the made-up server does not answer that address; it does so in every version. They do not show a live dashboard or a physical phone.

The Development page five seconds after opening. Phone

- Before: upgrades/side-effects/shots/development-opens-before-its-chart/before-390.png

![Before: The Development page five seconds after opening. Phone](shots/development-opens-before-its-chart/before-390.png)

- After: upgrades/side-effects/shots/development-opens-before-its-chart/after-390.png

![After: The Development page five seconds after opening. Phone](shots/development-opens-before-its-chart/after-390.png)

The Development page five seconds after opening. Computer

- Before: upgrades/side-effects/shots/development-opens-before-its-chart/before-1280.png

![Before: The Development page five seconds after opening. Computer](shots/development-opens-before-its-chart/before-1280.png)

- After: upgrades/side-effects/shots/development-opens-before-its-chart/after-1280.png

![After: The Development page five seconds after opening. Computer](shots/development-opens-before-its-chart/after-1280.png)

### 7. Multi-machine posture

Each server asks GitHub for itself and keeps the days in its own memory. Nothing is exchanged between computers, and nothing depends on which one leads.

### 8. Rollback cost

Reverting the commit brings back the one large search and the waiting page. No stored data changes.

### Conclusion

A page should not stay empty because one of its sources is slow, and a source should not lose all days because one of them failed. To be looked at after the installation: the time until the page shows its first section, and whether the chart is there for 7, 14 and 30 days without a missing day. Feedback Reports makes this look. Before the change, in one measured opening, the page stayed on “Loading” for about fifteen seconds. A list that also asks for the number of changed lines failed or took about ten seconds on busy days; the same list without them took about one and a half. That is why the line counts are asked apart.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most two tries for a question, at most six questions at a time for one opening, and no timer on the server. A page that is left writes nothing.

### Evidence pointers

tests/e2e/throughput-series-live.test.ts, tests/integration/throughput-github-auth.test.ts, tests/unit/console-pace-window.test.ts, tests/unit/throughput-routes.test.ts. To be looked at after the installation: the time until the page shows its first section, and whether the chart is there for 7, 14 and 30 days without a missing day. Feedback Reports makes this look. Before the change, in one measured opening, the page stayed on “Loading” for about fifteen seconds. A list that also asks for the number of changed lines failed or took about ten seconds on busy days; the same list without them took about one and a half. That is why the line counts are asked apart.

### Seen before

- **The other sections show at once**, whether GitHub answers or not.
- **A day that GitHub does not report** is named above the chart, and the totals say that they cover only the other days. It is never drawn as zero.
- **No answer at all** leaves the page as it is, with one line in the Pace section that says why.
- **A window now means whole days** by the Pacific calendar, today included. Before, it was a number of hours back from now and took in a part of one more day.
- **What the owner has to do:** nothing.

### Constitution check

The check was run on this record on 31 December 2026, against 113 standards. The run named ten points; all are answered here. None of them says that the change stops, slows or asks an agent.

- **45 seconds and two tries.** The limit is for this one chart; the rest of the page no longer waits for it. A first opening asks for many days, and the earlier 15 seconds were measured as too short. A third try is not lost: the next reading of the page asks again, and only for what is missing.
- **Six questions at a time, 25 changes in one question.** GitHub sets limits for questions asked at once and for the cost of each. In the measurement a question for 25 line counts answered well inside its limit of five seconds, while a list of 100 with line counts failed on busy days. The numbers say how the work is cut up; no change is left out by them.
- **One hour after the end of a day.** Right that time is no proof that GitHub has listed everything. The hour covers the usual lag of its search. What is listed later than that shows after the next start of the server. The record says so under what stays missing.
- **More than 1,000 changes in one day.** Right that such a day could be cut into hours. In the days measured it was not reached, and such a day would be named as missing and not counted wrongly. Cutting it up is left out on purpose until a day comes close.
- **No backoff.** An open page reads itself again every 30 seconds, as before, and does not start a new read for the same window while one is open. Nothing asks when no page is open. While GitHub is down each round now asks a question for each day instead of one, and each at most twice.
- **Several pages at once.** They share the questions that are under way and the days that are kept, so a second page mostly adds none.
- **Self-action.** The server starts nothing by itself. Only a page that somebody has open asks.
- **Several computers.** Each server reads the same public source and keeps the days only until it is started again. Two of them can differ for a day that GitHub listed late; there is nothing to bring together, because GitHub holds the truth.
- **Who may see it.** Unchanged: the route keeps the same check of the sign-in as before, and the answer holds the same figures about one repository. The kept days belong to no person.
- **The simplest way.** A longer limit alone would have left the page waiting and the large search failing. Keeping the large search and only trying again would have thrown away all days again. Asking by day is the smallest cut that leaves a failed part alone.

### Second-pass review

**Reviewer:** echo-instar-dashboard-makeover, a session that did not write the change, read code and pictures on 30 and 31 December 2026
**Verdict:** CODE PASS on 30 December 2026 on head 5185345dedd3d8467e2a0ddf67972f170cca1b76, by reading. The sealed head is that code carried onto the release below it. A program finds every own line of the two product files the same; one test case was changed afterwards, as said below.

1. On the first version the page drew everything anew when the chart came. Now only the headline and the Pace section are replaced, so a form that is being filled in stays as it is.
2. A day that is named as missing could be counted when another opening had filled it in the meantime. It is left out now, and a case holds that.
3. An opened “More” closed at the next refresh, because the chart arrives after the page was drawn. The section now takes it over itself.
4. A refresh every 30 seconds would have cut off the longer limit of the chart’s read, and the page could have said “Reading” for ever. A refresh now waits for the open read of the same window, and a newer choice still wins at once.
5. Feedback Reports read the meaning separately and agreed: day by day, a day is kept only an hour after its end, and line counts are asked apart.
6. After the reading one test case was changed: its invented GitHub now answers the old search as the real one does, so without the change the case fails on its number. No product line changed.
7. The reviewer did not run the test files.
8. All four pictures were **opened by the reviewer** on 31 December 2026: `upgrades/side-effects/shots/development-opens-before-its-chart/before-390.png`, `upgrades/side-effects/shots/development-opens-before-its-chart/after-390.png`, `upgrades/side-effects/shots/development-opens-before-its-chart/before-1280.png` and `upgrades/side-effects/shots/development-opens-before-its-chart/after-1280.png`. At both widths the earlier picture shows only a grey loading bar; in the new ones the Shipping tiles and the Feedback summary are readable while Pace is still reading, and nothing is clipped at 390 pixels.

Tier 1. Runtime file: dashboard/console/development.js, src/server/throughputRoutes.ts. Test file: tests/e2e/throughput-series-live.test.ts, tests/integration/throughput-github-auth.test.ts, tests/unit/console-pace-window.test.ts, tests/unit/throughput-routes.test.ts.

- **Harm removed.** The Development page drew nothing until its chart had been read. The server asked GitHub for the whole window in one search. On days with many landed changes one page of that search failed, and one failed page threw away all days. A window with more than 1,000 changes was refused outright. So the page opened late every time, and the chart never appeared.
- **Smallest change.** Two halves of one fault. The page draws its other sections first and fills in headline and chart when they arrive. The server asks day by day, keeps the days that are over, asks a failed day once more and names a day that is still missing.
- **Left out on purpose.** The measures in the chart and how they are weighed, the choice of 7, 14 or 30 days, the check of the sign-in, and the rule that no figure is invented. No new page, setting, store or service. Nothing is written to disk.
- **Over-block and under-block.** Over-block and under-block: what is shown and what is missing.
- **Failure.** A day is asked twice and then named as missing. If every day is missing, the answer is the same plain refusal as before, and the page says why the chart is not there. A failed day is not kept, so the next opening asks for it again.
- **Does the server wait?** Nobody waits longer. The page no longer waits for its chart. The chart itself may take up to 45 seconds instead of 15, and says meanwhile that it is reading.
- **Layer and authority.** None is added and none is taken away. The route reads only. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server asks GitHub for itself and keeps the days in its own memory. Nothing is exchanged between computers, and nothing depends on which one leads.
- **External surfaces.** The headline of the Development page and its Pace section.
- **Rollback.** Reverting the commit brings back the one large search and the waiting page. No stored data changes.
- LIVE: on with the installation

### Seen before

- **The other sections show at once**, whether GitHub answers or not.
- **A day that GitHub does not report** is named above the chart, and the totals say that they cover only the other days. It is never drawn as zero.
- **No answer at all** leaves the page as it is, with one line in the Pace section that says why.
- **A window now means whole days** by the Pacific calendar, today included. Before, it was a number of hours back from now and took in a part of one more day.
- **What the owner has to do:** nothing.

### Constitution check

The check was run on this record on 31 December 2026, against 113 standards. The run named ten points; all are answered here. None of them says that the change stops, slows or asks an agent.

- **45 seconds and two tries.** The limit is for this one chart; the rest of the page no longer waits for it. A first opening asks for many days, and the earlier 15 seconds were measured as too short. A third try is not lost: the next reading of the page asks again, and only for what is missing.
- **Six questions at a time, 25 changes in one question.** GitHub sets limits for questions asked at once and for the cost of each. In the measurement a question for 25 line counts answered well inside its limit of five seconds, while a list of 100 with line counts failed on busy days. The numbers say how the work is cut up; no change is left out by them.
- **One hour after the end of a day.** Right that time is no proof that GitHub has listed everything. The hour covers the usual lag of its search. What is listed later than that shows after the next start of the server. The record says so under what stays missing.
- **More than 1,000 changes in one day.** Right that such a day could be cut into hours. In the days measured it was not reached, and such a day would be named as missing and not counted wrongly. Cutting it up is left out on purpose until a day comes close.
- **No backoff.** An open page reads itself again every 30 seconds, as before, and does not start a new read for the same window while one is open. Nothing asks when no page is open. While GitHub is down each round now asks a question for each day instead of one, and each at most twice.
- **Several pages at once.** They share the questions that are under way and the days that are kept, so a second page mostly adds none.
- **Self-action.** The server starts nothing by itself. Only a page that somebody has open asks.
- **Several computers.** Each server reads the same public source and keeps the days only until it is started again. Two of them can differ for a day that GitHub listed late; there is nothing to bring together, because GitHub holds the truth.
- **Who may see it.** Unchanged: the route keeps the same check of the sign-in as before, and the answer holds the same figures about one repository. The kept days belong to no person.
- **The simplest way.** A longer limit alone would have left the page waiting and the large search failing. Keeping the large search and only trying again would have thrown away all days again. Asking by day is the smallest cut that leaves a failed part alone.

### Framework generality

This is a page of the agent's own server. It does not depend on the program that runs a session, and no model is asked.
