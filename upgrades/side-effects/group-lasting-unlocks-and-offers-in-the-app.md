# Side-Effects Review — Group: unlocks outlive a restart, offers reach the app, and a cut-off move keeps its message

**Version / slug:** `group-lasting-unlocks-and-offers-in-the-app`

**Change class:** correction — corrects: observed: every restart of the server ended the 15-minute unlock, so the owner was asked again; the first list of outside services waited for a Telegram topic, so an owner who only uses the app never got it; the later question about a service after a real problem went only to a Telegram topic; in a test, a move that a server restart cut off came back, and its waiting message was never typed — surface: the unlock of the dashboard and of everyday answers and the first list of recommended services and the later question about a refused service and a waiting message when a move to another machine is taken back

1. **Harm, one per member:** (1) The owner unlocks the dashboard with the PIN, or everyday answers with the phone, and may then answer for 15 minutes. That permission lived only in the running server, so every restart ended it and the owner was asked again. (2) A new agent shows its owner once which outside services would help it, what each one costs and what leaves the machine. This list came only after a reply in Telegram or Slack, and only in Telegram. An owner who uses only the app never got it. (3) When a service was refused and later a real problem shows that it would have helped, the agent may ask once more. That question went only to a Telegram topic, so an owner who only uses the app never got it. (4) A conversation can move from one machine to another, and a message that still waits goes with it. When the server restarted in the middle of such a move and the other machine did not take over, the conversation came back after a few minutes, but its waiting message did not. Nobody typed it, and nobody was told.
2. **Smallest change:** (1) The two stores that hold these permissions also write them into one small private file each on the same machine and read it once at the start. The end stays the one that was set at the unlock. LIVE: on with the installation. (2) The first reply counts also when the phone of the owner reports that it showed exactly this reply. The list then goes into that private conversation. The list, the record of answers and the way to say yes are the ones that exist. LIVE: on with the installation. (3) The later question takes the way into the private conversation that the first list uses, with a stored receipt of its own for each problem. Without a web address it now says where in the dashboard to answer. LIVE: on with the installation. (4) When the regular check takes such a move back, it now gives the waiting messages back as well, with the step that the two other ways of taking a move back already use. LIVE: on with the installation.
3. **Left out:** (1) No longer time, no renewal, no new right, no other machine and no changed page. The permission for the remote desktop, the second PIN for credentials and the yes to one single sensitive act stay in memory only. (2) With a Telegram topic of the owner the list goes there with its buttons, as before. Agents that already exist get no list by this change. Nothing is started without a yes with the PIN. (3) Which problems count, the rest of 90, 180 and then 360 days and the yes with the PIN stay as they are. An agent that had its owner before this feature gets no question by this change. (4) How a machine decides that a move is taken back, after how long, and how the lead of a conversation is counted all stay as they are. Messages that were already typed are not touched.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A restart no longer ends an unlock early | group-lasting-unlocks-and-offers-in-the-app.md | upgrades/side-effects/lasting-unlocks-and-offers-in-the-app.eli16.md |
| The first list of services also comes in the app | group-lasting-unlocks-and-offers-in-the-app.md | upgrades/side-effects/lasting-unlocks-and-offers-in-the-app.eli16.md |
| The later question after a problem also comes in the app | group-lasting-unlocks-and-offers-in-the-app.md | upgrades/side-effects/lasting-unlocks-and-offers-in-the-app.eli16.md |
| A waiting message comes back with its conversation | group-lasting-unlocks-and-offers-in-the-app.md | upgrades/side-effects/lasting-unlocks-and-offers-in-the-app.eli16.md |

S1803 and S1822 both change src/server/recommendedServiceRoutes.ts, tests/e2e/mobile-telegram-free-alive.test.ts and tests/integration/recommended-services-reoffers.test.ts; S1822 was built on S1803. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a 15-minute unlock through a restart, one brings the first list of outside services into the app, and one the later question after a problem, and one gives a waiting message back when a move between machines is taken back, and all but one are independent: S1822 stands on S1803. One test run serves them. S1803 can be undone only together with S1822; every other member can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S1822 uses the way into the app that S1803 adds; otherwise no member reads what another one writes.
- **Which setting removes it?** For the unlock a revert does. For the list in the app a revert does. For the later question a revert does. For the move a revert does.

## Side-effects questions

1. **Over-block:** An unlock is refused after a restart when its file is damaged, belongs to another machine, or the PIN is a new one. The owner then unlocks again, as before. The list waits when the conversation is shared, when more than one owner is possible, or when the phone does not report what it showed; it always stands in the dashboard. The question waits while the conversation is shared or the owner is not clear.
2. **Under-block:** A small change of the clock can move the end by as much as the clock was moved. On Windows the file is not read, and a page that is loaded anew has to unlock again. When a machine takes over before the record has reached it, the list can come a second time; both lead to the same answers in the dashboard. How often a restart cuts a move off was not measured; the fault was found by reading the code and shown in a test. The whole way on a pair of test machines is looked at after the installation.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** A row of the unlock file counts only with its original end, the mark of the current PIN and of this machine; the rights of the phone are asked for at every use. Agent proposes, operator approves: seeing the list or writing a message is no yes, only the confirm page with the PIN is one, as before. A later question changes no answer; the no stays until the owner says yes with the PIN. If the other machine has taken the conversation, taking it back is refused before the new step is reached. See docs/signal-vs-authority.md.
5. **Interactions:** S1822 stands on S1803 and sends the later question the way S1803 opens for the first list. A new PIN empties memory and file. Removing a phone ends its permission at once. If the list was stored and only its receipt was lost, the stored one is found and nothing is sent twice. If a question was sent and only its record failed, the stored receipt is found and nothing is sent twice. If giving the messages back fails, a line goes into the log and they stay closed; they are never typed twice.
6. **External surfaces:** After a restart the question for the PIN or the phone comes less often; no page changes its words; In the private conversation of the app one message comes with the list, once; no page is changed; After a real problem one question can come in the private conversation of the app, with the same rest time as before; without a web address its text names the place in the dashboard; No page or message changes for a move.
7. **Multi-machine posture:** The unlock file belongs to one machine, is not sent to others and is not part of a backup. The first reply is kept on the machine that saw it; the record of the offered list travels between machines, and only the machine that serves the conversation sends. The later question is sent by the machine that serves the conversation. Only the machine that takes a move back acts, on its own list; an older version on the other side needs no change.
8. **Rollback cost:** revert the commit. The two files of the unlocks are not read any more; their rows end after 15 minutes anyway. A list that was sent stays as a message; the answers in the record stay valid. The later question goes only to Telegram again; questions already sent stay in the record, and their rest time still counts. A cut-off move leaves its waiting message behind again; no stored form changes.

## Framework generality

The unlock file is written and read by the server, not by a model. The list of services is sent by the server, not by a model, so it is the same for every framework. The later question is sent by the server too. Only Codex conversations keep waiting messages in the list a move hands over; for the other frameworks there is nothing to give back.

## Self-action

unbounded-self-action: no timer or job is added; the list of services is sent once in the app, and a send that failed is tried again at the existing times under the same number.

## Tests

- With the new tests on the old code, joined with main, 24 of 33 cases of the four test files pass and exactly the nine planned ones fail. With the change, joined with main, on 27 December 2026 all 2,813 cases of 214 files pass: 2,374 unit, 170 integration and 269 end to end; one more is switched off in main itself.
- The list in the app: with the new tests on the old code, joined with main, 53 of 61 cases of the five test files pass and exactly the eight planned ones fail. With the change, joined with main, on 27 December 2026 all 4,590 cases of 258 files pass: 3,328 unit, 1,025 integration and 237 end to end, none skipped.
- The later question: with the new tests on the old code, joined with main, 50 of 57 cases of the three test files pass and exactly the seven planned ones fail. With the change, joined with main, on 27 December 2026 all 1,058 cases of 51 files pass: 830 unit, 196 integration and 32 end to end, none skipped.
- A move cut off: with the new test on the old code, joined with main, 13 of 14 cases of the test file pass and exactly the planned one fails. With the change, joined with main, on 27 December 2026 all 1,070 cases of 79 files pass: 821 unit, 111 integration and 138 end to end, none skipped.

## 6b. Operator-surface quality

No screen of the dashboard changes its words. No screen changes for the list; it ends with the way to Settings and What I’m allowed to do, where the owner answers. The later question names the way in the dashboard when there is no web address. A cut-off move has no screen.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop or timer is added; a list or question that could not be stored is sent again at the times that exist already, under the same number. The unlock file is written once for each unlock and read once at the start. The list is made at the times that exist already; if it cannot be stored, it is sent again later under the same number. The later question is made by the existing look for problems, with the same rest time. The regular check of moves runs as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** Answers on cards and approvals of devices already survive a restart; two unlocks of 15 minutes did not. The signed report of the phone about what it showed existed, but the list did not read it. The later question named its Telegram topic itself. Two of the three ways of taking a move back already gave the messages back.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the unlock; one run for the list in the app; one run for the later question; one run for the cut-off move), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, three possible points, all answered in the record of the change, One completed run on 27 December 2026, five possible points, all answered in the record of the change, One completed run on 27 December 2026, four possible points, all answered in the record of the change, One completed run on 27 December 2026, one possible point, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: An unlock of 15 minutes survives a restart, until its own end

- **Harm:** The owner unlocks the dashboard with the PIN, or everyday answers with the phone, and may then answer for 15 minutes. That permission lived only in the running server. Every restart ended it, and the owner was asked again. With more restarts in a day this happens more often.
- **Smallest change:** The two stores that hold these permissions also write them into one small private file each on the same machine and read it once at the start. The end stays the one that was set when the owner unlocked.
- **Left out on purpose:** No longer time, no renewal, no new right, no other machine and no changed page. The Face ID permission for the remote desktop, the second PIN for credentials and the yes to one single sensitive act stay in memory only.

### Summary of the change

Two unlocks of 15 minutes are also written into a private file of the machine and read at the start, with their original end.

### Decision-point inventory

May a permission survive a restart? Only these two, only on the same machine, only until the end that was set at the unlock, and only while PIN and phone are the same.

### 1. Over-block

A scoped sign-in may have to sign in again after a restart, as before. If the mark of the PIN cannot be read for a moment, both unlocks end and the owner unlocks again; that is the careful side, on purpose.

### 2. Under-block

A small change of the clock can move the end by as much as the clock was moved. On Windows the rights of a file cannot be checked in this way, so the file is not read there and a restart ends the unlock as before. A page that is loaded anew has to unlock again, because the permission is held only by the open page.

### 3. Level-of-abstraction fit

Simplest sound route: It belongs to the two stores that already give and end these permissions. The checks at every use stay where they are.

### Framework generality

The same for every framework: the file is written and read by the server, not by a model.

### 4. Signal and authority

No new authority. A row counts only with its original end, at most 15 minutes ahead, with the mark of the current PIN and of this machine. The rights of the phone are asked for at every use, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A new PIN empties memory and file. Removing a phone ends its permission at once. The oldest row falls out when a store is full, also in the file.

### 6. External surfaces

None is changed. The question for the PIN or the phone comes less often after a restart.

### 7. Multi-machine posture

The file belongs to one machine and carries its name in the seal. It is not sent to others and not part of a backup. On another machine the owner unlocks as before.

### 8. Rollback cost

Revert the change. The two files are then not read any more; their rows end after 15 minutes anyway.

### Conclusion

A restart no longer ends an unlock before its time. Its end is the one set at the unlock; only a clock that is moved can shift it a little. To be looked at after the installation: one unlock on a throwaway agent, one restart within the 15 minutes, one answer without a second question, and one refusal after the end.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Every row has its own end and falls away at the next reading after it.

### Evidence pointers

tests/e2e/everyday-pages-alive.test.ts, tests/integration/everyday-pages-routes.test.ts, tests/unit/BackupManager-never-backup.test.ts, tests/unit/dashboard-operator-session-store.test.ts. To be looked at after the installation: one unlock on a throwaway agent, one restart within the 15 minutes, one answer without a second question, and one refusal after the end.

### Seen before

- **Searched:** every place that gives, reads or ends a short permission of the owner, what a restart ends today, what is written into backups and what is sent between machines.
- **Found:** answers on cards, the approve buttons in Telegram and approvals of devices already survive a restart. Two unlocks of 15 minutes did not.
- **Reused:** the mark of the current PIN that linked computers already carry, and the existing folder for files of one machine.
- **Left as it is on purpose:** the permissions for the remote desktop, for credentials and for one single act.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors (the oldest row falls out).** The limits of both stores exist today and are not changed. Only the same rule now also holds for the file, so that a permission that fell out does not come back after a restart. Whoever loses one unlocks again.
- **Boundaries come from governance (Windows).** Right that Windows has ways of its own to protect a file. Until they are built, the careful side is the one of today: a restart ends the unlock there. Nothing gets worse.
- **Verify the state, not its symbol (the clock).** Right, and the sentence was corrected. The end is a point in time, and a clock that is moved can shift it by that much. A clock that is set back far is refused, and no row counts for more than 15 minutes ahead.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference and compared it with the draft that Identity and Security Levels had read, on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head d2635c2b53ca0bd2f3bd11582fd27c41d54adcd1

1. Identity and Security Levels passed the same head on 27 December 2026: only these two permissions, on one machine, outside of backups, with their original end and the mark of the current PIN.
2. In an earlier draft the files were signed with the mark that was valid at the moment of writing. Repaired: each set in memory keeps its own mark, and a new mark empties it first.
3. Three limits are accepted and stand in the paper: a page that is loaded anew has to unlock again, a mark that cannot be read for a moment ends both unlocks, and on Windows nothing is restored.

Tier 1. Runtime file: src/server/LocalUnlockProofs.ts, src/server/DashboardOperatorSessionStore.ts, src/server/PhoneDesktopSessionStore.ts, src/server/AgentServer.ts, src/core/BackupManager.ts. Test file: tests/e2e/everyday-pages-alive.test.ts, tests/integration/everyday-pages-routes.test.ts, tests/unit/BackupManager-never-backup.test.ts, tests/unit/dashboard-operator-session-store.test.ts.

- **Harm removed.** The owner unlocks the dashboard with the PIN, or everyday answers with the phone, and may then answer for 15 minutes. That permission lived only in the running server. Every restart ended it, and the owner was asked again. With more restarts in a day this happens more often.
- **Smallest change.** The two stores that hold these permissions also write them into one small private file each on the same machine and read it once at the start. The end stays the one that was set when the owner unlocked.
- **Left out on purpose.** No longer time, no renewal, no new right, no other machine and no changed page. The Face ID permission for the remote desktop, the second PIN for credentials and the yes to one single sensitive act stay in memory only.
- **Over-block and under-block.** A permission is refused after a restart when its file is damaged, belongs to another machine, or the PIN is a new one. The owner then unlocks again, as before.
- **Failure.** If the file cannot be written or read, the permission works in memory until the next restart, as before.
- **Does the server wait?** No. The file is small and is written once for each unlock.
- **Layer and authority.** No new authority. A row counts only with its original end, at most 15 minutes ahead, with the mark of the current PIN and of this machine. The rights of the phone are asked for at every use, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The file belongs to one machine and carries its name in the seal. It is not sent to others and not part of a backup. On another machine the owner unlocks as before.
- **External surfaces.** None is changed. The question for the PIN or the phone comes less often after a restart.
- **Rollback.** Revert the change. The two files are then not read any more; their rows end after 15 minutes anyway.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that gives, reads or ends a short permission of the owner, what a restart ends today, what is written into backups and what is sent between machines.
- **Found:** answers on cards, the approve buttons in Telegram and approvals of devices already survive a restart. Two unlocks of 15 minutes did not.
- **Reused:** the mark of the current PIN that linked computers already carry, and the existing folder for files of one machine.
- **Left as it is on purpose:** the permissions for the remote desktop, for credentials and for one single act.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named three points; all are answered here.

- **Judgment within floors (the oldest row falls out).** The limits of both stores exist today and are not changed. Only the same rule now also holds for the file, so that a permission that fell out does not come back after a restart. Whoever loses one unlocks again.
- **Boundaries come from governance (Windows).** Right that Windows has ways of its own to protect a file. Until they are built, the careful side is the one of today: a restart ends the unlock there. Nothing gets worse.
- **Verify the state, not its symbol (the clock).** Right, and the sentence was corrected. The end is a point in time, and a clock that is moved can shift it by that much. A clock that is set back far is refused, and no row counts for more than 15 minutes ahead.

### Framework generality

The same for every framework: the file is written and read by the server, not by a model.

## Member: An owner who only uses the app also gets the first list of outside services

- **Harm:** A new agent shows its owner once which outside services would help it, what each one costs and what leaves the machine. This list came only after a reply in Telegram or Slack, and only in Telegram. An owner who uses only the app never got it.
- **Smallest change:** The first reply counts also when the phone of the owner reports that it showed exactly this reply. The list then goes into that private conversation. The list, the record of answers and the way to say yes are the ones that exist.
- **Left out on purpose:** With a Telegram topic of the owner the list goes there with its buttons, as before. Agents that already exist get no list by this change. Nothing is started without a yes with the PIN.

### Summary of the change

The first list of outside services reaches an owner who only uses the app, once, in the private conversation where the phone first showed a reply.

### Decision-point inventory

What proves that the owner saw a first reply? Only the signed report of the own phone for exactly this reply.

### 1. Over-block

Somebody who switched read reports off gets no list in the app. It stands in the dashboard.

### 2. Under-block

A short first reply, such as a greeting, counts as the first reply, as it does in Telegram today. If another machine takes over before the record of the list has reached it, the list can come once more. The later question after a real problem still goes only to a Telegram topic; an owner without one sees the service in the dashboard.

### 3. Level-of-abstraction fit

Simplest sound route: It belongs to the part that offers services. The app only says what the phone showed and stores the message.

### Framework generality

The same for every framework: the server sends the list, not a model.

### 4. Signal and authority

No new authority. Seeing the list or writing a message is no yes. Only the confirm page with the PIN is one, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

When Telegram is connected later, the record keeps the first owner and the list is not sent again. The order is the same the other way round. After a real problem the one follow-up goes out in Telegram and finds the offer that was made in the app.

### 6. External surfaces

No page is changed. In the app one message comes with the list, once.

### 7. Multi-machine posture

The first reply is kept on the machine that saw it. The record of the offered list travels between machines and keeps the first owner, so a second machine does not send the list again. Only the machine that serves the conversation sends.

### 8. Rollback cost

Revert the change. A list that was sent stays as a message; the answers in the record stay valid.

### Conclusion

An owner no longer needs Telegram to learn what the agent could do with an outside service. To be looked at after the installation: one new agent that is used only with the app gets the list once, after its first reply was seen on the phone.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One list for each agent; it can come a second time only when a machine takes over before it has the record. At most 256 replies wait for a report of the phone; the first report ends the waiting.

### Evidence pointers

tests/unit/offer-prerequisites.test.ts, tests/unit/recommended-services-wiring.test.ts, tests/integration/recommended-services-offers.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts. To be looked at after the installation: one new agent that is used only with the app gets the list once, after its first reply was seen on the phone.

### Seen before

- **Searched:** every reader of the first reply, every place that sends the list, how the phone reports what it showed, who may read a conversation, and how a setup starts after a yes.
- **Reused:** the signed read report of the phone, the list, its record of answers, the confirm page and the setup in the dashboard.
- **Not used on purpose:** a notification or a stored message. Both say that something was sent, not that somebody saw it.
- **Changed text:** the design document names the way in the app and who may say yes there.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors (256 replies).** The number only keeps a small file small on an agent whose phone never reports what it showed. The oldest reply falls out, never the newest, and a later reply counts just as well.
- **Coherence between machines.** Right, and the sentence was corrected: the list can come a second time when a machine takes over before the record has reached it. A second list does no harm, because both lead to the same answers in the dashboard.
- **Channel parity.** Right, and the paper now names it: the later question after a real problem still goes only to a Telegram topic. It was so before this change; the first list is what this change repairs.
- **The owner needs only a phone and a face or fingerprint.** The confirm page and its PIN are the ones that exist and are not changed here.
- **Boundaries come from governance.** The design of this list says that it comes after a first result has reached the owner. In the app only the report of the phone shows that. Without the report the list stands in the dashboard.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the first form whole and the difference to the second form on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head a550d40cc14c804619193de37599e1cb5a627fc9

1. Identity and Security Levels passed the same code on 27 December 2026: only the signed report of the owner's own phone for exactly this reply counts, and only a private conversation gets the list.
2. The first reading asked for one repair: after a real problem, the follow-up looked for the first offer under another owner than the list in the app had used. Repaired: it reads the offer under the owner who got the list first.
3. The first reading asked for one wording: the link in the list had no word that said what it is for. It now begins with "To choose:".
4. This change comes with a join check beside other changes of the same three server files.

Tier 1. Runtime file: src/server/appServiceOffers.ts, src/server/routes.ts, src/server/recommendedServiceRoutes.ts, src/server/mobileConversationRoutes.ts, src/recommended/offerPrerequisites.ts, src/recommended/offerList.ts, docs/specs/recommended-services.md, docs/specs/recommended-services.eli16.md. Test file: tests/unit/offer-prerequisites.test.ts, tests/unit/recommended-services-wiring.test.ts, tests/integration/recommended-services-offers.test.ts, tests/integration/recommended-services-reoffers.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts.

- **Harm removed.** A new agent shows its owner once which outside services would help it, what each one costs and what leaves the machine. This list came only after a reply in Telegram or Slack, and only in Telegram. An owner who uses only the app never got it.
- **Smallest change.** The first reply counts also when the phone of the owner reports that it showed exactly this reply. The list then goes into that private conversation. The list, the record of answers and the way to say yes are the ones that exist.
- **Left out on purpose.** With a Telegram topic of the owner the list goes there with its buttons, as before. Agents that already exist get no list by this change. Nothing is started without a yes with the PIN.
- **Over-block and under-block.** The list waits when the conversation is shared, when more than one owner is possible, or when the phone does not report what it showed. The list always stands in the dashboard.
- **Failure.** If the list cannot be stored, it stays open and is sent again later under the same number. If it was stored and only the receipt was lost, the stored one is found and nothing is sent twice.
- **Does the server wait?** No. The report of the phone is answered as before; the list is made in the background at the times that exist already.
- **Layer and authority.** No new authority. Seeing the list or writing a message is no yes. Only the confirm page with the PIN is one, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The first reply is kept on the machine that saw it. The record of the offered list travels between machines and keeps the first owner, so a second machine does not send the list again. Only the machine that serves the conversation sends.
- **External surfaces.** No page is changed. In the app one message comes with the list, once.
- **Rollback.** Revert the change. A list that was sent stays as a message; the answers in the record stay valid.
- LIVE: on with the installation

### Seen before

- **Searched:** every reader of the first reply, every place that sends the list, how the phone reports what it showed, who may read a conversation, and how a setup starts after a yes.
- **Reused:** the signed read report of the phone, the list, its record of answers, the confirm page and the setup in the dashboard.
- **Not used on purpose:** a notification or a stored message. Both say that something was sent, not that somebody saw it.
- **Changed text:** the design document names the way in the app and who may say yes there.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named five points; all are answered here.

- **Judgment within floors (256 replies).** The number only keeps a small file small on an agent whose phone never reports what it showed. The oldest reply falls out, never the newest, and a later reply counts just as well.
- **Coherence between machines.** Right, and the sentence was corrected: the list can come a second time when a machine takes over before the record has reached it. A second list does no harm, because both lead to the same answers in the dashboard.
- **Channel parity.** Right, and the paper now names it: the later question after a real problem still goes only to a Telegram topic. It was so before this change; the first list is what this change repairs.
- **The owner needs only a phone and a face or fingerprint.** The confirm page and its PIN are the ones that exist and are not changed here.
- **Boundaries come from governance.** The design of this list says that it comes after a first result has reached the owner. In the app only the report of the phone shows that. Without the report the list stands in the dashboard.

### Framework generality

The same for every framework: the server sends the list, not a model.

## Member: An owner who only uses the app is asked once more when a real problem shows up

- **Harm:** An owner can say no to an outside service. If a problem shows up later that this service would solve, the agent asks one more time and says why. That question went only to a Telegram topic. An owner who uses only the app was never asked and could not know that the problem had a simple answer.
- **Smallest change:** The question now also goes into the private conversation in the app, on the same way as the first list of services. The rules about when to ask and how long to rest afterwards are the ones that exist. Without a web address the message now says where in the dashboard to answer.
- **Left out on purpose:** With a Telegram topic of the owner the question goes there, as before. Which problems count, the rest of 90, 180 and then 360 days, and the yes with the PIN stay as they are. An agent that had its owner before this feature gets no question by this change.

### Summary of the change

The one question after a real problem also reaches an owner who only uses the app, with the same rest time.

### Decision-point inventory

May the agent ask now? Only when a listed problem really happened, the service was not accepted, the rest time is over, and the private conversation of the owner is known.

### 1. Over-block

If the owner is unclear, no question is sent, although it might have helped.

### 2. Under-block

A reader of the message without the PIN can see the question but cannot say yes with it.

### 3. Level-of-abstraction fit

Simplest sound route: The change stands in the part that already decides about these questions. It takes the way into the app from the first list.

### Framework generality

The same for every framework: the server sends the question, not a model.

### 4. Signal and authority

No authority changes. A question is no yes. Only the confirm page with the PIN is one, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It builds on the first list in the app and lands with it or after it. The daily limit on questions counts both places together.

### 6. External surfaces

No page is changed. In the app one message can come after a real problem.

### 7. Multi-machine posture

Every machine may note a problem. Only the machine that serves the conversation asks. The record of questions is shared between the machines as before.

### 8. Rollback cost

Reverting brings the silence in the app back. Questions already sent stay in the record, and their rest time still counts.

### Conclusion

A no is still respected. The one exception now works in the app as well. To be looked at after the installation: a test agent that is used only with the app, a service refused, its problem once. One question must appear in the app, and none in the following days.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one question for a problem and a service in each rest time of 90, then 180, then 360 days, and the general limit for one day stays.

### Evidence pointers

tests/integration/recommended-services-reoffers.test.ts, tests/unit/recommended-services-reoffers.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts. To be looked at after the installation: a test agent that is used only with the app, a service refused, its problem once. One question must appear in the app, and none in the following days.

### Seen before

- **Searched:** every reader and writer of the record of these questions, every place that sends one, and how the first list finds the private conversation in the app.
- **Reused:** the owner, the private conversation and the stored receipt of the first list. No second way to send is added.
- **Rest time follows the person:** a question asked in the app also counts after Telegram was added. Both places are read together.
- **Unknown means no:** when it is not clear that the conversation is private, nothing is sent and the problem stays noted.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named four points; all are answered here.

- **Judgment within floors (the rest of 90, 180 and 360 days).** These times exist and are not changed. They only hold back a question that the owner has already answered with no. The owner can say yes on the page at any time.
- **Judgment within floors (the list of problems).** The list exists and is not changed. This change moves the question to the place where the owner talks with the agent; it does not decide anew what is worth asking.
- **The person decides, the agent does the rest.** Right that a link is the better way, and with a web address the message holds one. Without a web address there is nothing a link could point to. For that case the message now names the page, the section and the choice; before, it said only that the dashboard has the row.
- **A phone and a face or fingerprint.** The yes to an outside service is given with the PIN today, and this change leaves that as it is. A no needs nothing at all.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 27 December 2026. Identity and Security Levels, also not the writer, looked at who may see the question. No Security Stalls did not run it.

**Verdict:** CODE PASS on 27 December 2026 on head 97764a85cd22c994e7fc7b48b8c2d694b4295e98

1. Both decisions see the earlier questions to the same owner, also those from the time before Telegram was added. So the rest time, the daily limit and an open question survive that step.
2. A message that is already stored in the app is found again and is not repeated in Telegram.
3. Without a web address the words name a place that exists in the dashboard.
4. Identity and Security Levels: whether the conversation is private, and whether this machine serves it, is checked again at the moment of sending. The PIN is asked for as before.
5. Identity and Security Levels tried it apart from the rest: adding Telegram kept the waiting time, and the stored message was found again without a second one.
6. The end-to-end case was read afterwards as a difference; the source files are the ones read before. It is a fair one: the record is checked before the stop, the first server is stopped before the second one starts, and the question is counted in the store of the server itself.

Tier 1. Runtime file: src/recommended/reoffers.ts, src/server/recommendedServiceRoutes.ts. Test file: tests/integration/recommended-services-reoffers.test.ts, tests/unit/recommended-services-reoffers.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts.

- **Harm removed.** An owner can say no to an outside service. If a problem shows up later that this service would solve, the agent asks one more time and says why. That question went only to a Telegram topic. An owner who uses only the app was never asked and could not know that the problem had a simple answer.
- **Smallest change.** The question now also goes into the private conversation in the app, on the same way as the first list of services. The rules about when to ask and how long to rest afterwards are the ones that exist. Without a web address the message now says where in the dashboard to answer.
- **Left out on purpose.** With a Telegram topic of the owner the question goes there, as before. Which problems count, the rest of 90, 180 and then 360 days, and the yes with the PIN stay as they are. An agent that had its owner before this feature gets no question by this change.
- **Over-block and under-block.** The question waits when the conversation is shared or when it is not clear who the owner is.
- **Failure.** If the question cannot be stored, it stays noted and is tried again later. If it was stored and only the note about it failed, the stored one is found.
- **Does the server wait?** No. The look for open questions runs in the background at the times that exist already.
- **Layer and authority.** No authority changes. A question is no yes. Only the confirm page with the PIN is one, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine may note a problem. Only the machine that serves the conversation asks. The record of questions is shared between the machines as before.
- **External surfaces.** No page is changed. In the app one message can come after a real problem.
- **Rollback.** Reverting brings the silence in the app back. Questions already sent stay in the record, and their rest time still counts.
- LIVE: on with the installation

### Seen before

- **Searched:** every reader and writer of the record of these questions, every place that sends one, and how the first list finds the private conversation in the app.
- **Reused:** the owner, the private conversation and the stored receipt of the first list. No second way to send is added.
- **Rest time follows the person:** a question asked in the app also counts after Telegram was added. Both places are read together.
- **Unknown means no:** when it is not clear that the conversation is private, nothing is sent and the problem stays noted.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named four points; all are answered here.

- **Judgment within floors (the rest of 90, 180 and 360 days).** These times exist and are not changed. They only hold back a question that the owner has already answered with no. The owner can say yes on the page at any time.
- **Judgment within floors (the list of problems).** The list exists and is not changed. This change moves the question to the place where the owner talks with the agent; it does not decide anew what is worth asking.
- **The person decides, the agent does the rest.** Right that a link is the better way, and with a web address the message holds one. Without a web address there is nothing a link could point to. For that case the message now names the page, the section and the choice; before, it said only that the dashboard has the row.
- **A phone and a face or fingerprint.** The yes to an outside service is given with the PIN today, and this change leaves that as it is. A no needs nothing at all.

### Framework generality

The same for every framework: the server sends the question, not a model.

## Member: A move cut off by a restart keeps its waiting message

- **Harm:** A conversation can move from one machine to another, and a message that still waits goes with it. When the server restarted in the middle of such a move and the other machine did not take over, the conversation came back after a few minutes. Its waiting message did not: it still belonged to the other machine. Nobody typed it, and nobody was told.
- **Smallest change:** When the regular check takes such a move back, it now gives the waiting messages back as well. It uses the same step that the two other ways of taking a move back already use. Eight lines in the check and three lines that connect it.
- **Left out on purpose:** How a machine decides that a move is taken back, after how long, and how the lead of a conversation is counted all stay as they are. Messages that were already typed are not touched.

### Summary of the change

The regular check that takes an unfinished move back now also gives the waiting messages back, through the step that already exists.

### Decision-point inventory

Which messages are given back? Only those that were handed over in exactly this move and are not finished.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A waiting message is typed here while the session of the conversation still runs. If that session was already closed, the message goes the ordinary way of a message whose session is gone.

### 3. Level-of-abstraction fit

Simplest sound route: The step stands in the one function through which this check changes who has a conversation, so all its ways of taking a move back are covered. The list itself is not changed.

### Framework generality

Only Codex conversations keep waiting messages in this list. For the other frameworks there is nothing to give back, and the step does nothing.

### 4. Signal and authority

No authority changes. If the other machine has taken the conversation, taking it back is refused before the new step is reached. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A second run of the check finds nothing to do. The old copy on the other machine is not typed, because the record names this machine as the owner.

### 6. External surfaces

None is changed.

### 7. Multi-machine posture

This is about a move between two machines of one agent. Only the machine that takes the move back acts, on its own list. Nothing new is sent, and an older version on the other side needs no change. With one machine there are no moves.

### 8. Rollback cost

Reverting brings the old behaviour back. No stored form changes.

### Conclusion

A move that is taken back is now taken back whole: the conversation and its waiting messages. How often a move is cut off by a restart was not measured. The fault was found by reading the code and then shown in a test.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Once per move that is taken back. It starts no loop and sends no message to a person.

### Evidence pointers

tests/unit/moved-message-not-blocking.test.ts. How often a move is cut off by a restart was not measured. The fault was found by reading the code and then shown in a test.

### Seen before

- **Searched:** every place that takes a move back, every reader and writer of a handed-over message, and the tests of both.
- **Found:** three ways take a move back. Two of them, the orderly move itself and app conversations, already give the waiting messages back. The regular check did not.
- **One way instead of two:** the existing step is called, no second one is written.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named one point; it is answered here.

- **Evidence for a repaired fault.** Right that a test in one file is not the whole way of a message. The test runs the real code that takes a conversation back and the real record of who holds it, and it fails without the repair. The whole way is shown after the installation on a pair of test machines that stands ready for this: a conversation is moved there, moved back, and one move is refused; after each of the three a message must be answered. Until that has been seen, this record claims only what the test shows.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole code on 27 December 2026, with the parts beside it that hand messages over and decide who holds a conversation. The reader did not run it.

**Verdict:** CODE PASS on 27 December 2026 on head 94207dc241868ddd89e2f663332012b292e9ef9b

1. Taking a conversation back always raises its number by exactly one, so the number before it is the one under which the messages were handed over.
2. Only messages that were handed over under that number and are not finished are opened again. A move without a handover touches nothing.
3. All three places that take a conversation back go through this one function.
4. If the other computer has already taken the conversation, the taking back is refused before the new line is reached.
5. A fault while opening the messages again is logged, and the messages stay closed. Nothing is typed twice.
6. "Typed here" holds while the session of the conversation still runs. If it was already closed before the restart, the message goes the ordinary way of a message whose window is gone.
7. The first version of the test lacked two parts of its set-up. They were added; the program is unchanged, and the reader compared both versions.

Tier 1. Runtime file: src/core/OwnershipReconciler.ts, src/commands/server.ts. Test file: tests/unit/moved-message-not-blocking.test.ts.

- **Harm removed.** A conversation can move from one machine to another, and a message that still waits goes with it. When the server restarted in the middle of such a move and the other machine did not take over, the conversation came back after a few minutes. Its waiting message did not: it still belonged to the other machine. Nobody typed it, and nobody was told.
- **Smallest change.** When the regular check takes such a move back, it now gives the waiting messages back as well. It uses the same step that the two other ways of taking a move back already use. Eight lines in the check and three lines that connect it.
- **Left out on purpose.** How a machine decides that a move is taken back, after how long, and how the lead of a conversation is counted all stay as they are. Messages that were already typed are not touched.
- **Over-block and under-block.** Nothing new is blocked.
- **Failure.** If giving the messages back fails, a line goes into the log and they stay closed, as in the orderly move. They are never typed twice. The conversation itself has come back in any case.
- **Does the server wait?** No. It is one write on the local list at the moment the move is taken back.
- **Layer and authority.** No authority changes. If the other machine has taken the conversation, taking it back is refused before the new step is reached. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about a move between two machines of one agent. Only the machine that takes the move back acts, on its own list. Nothing new is sent, and an older version on the other side needs no change. With one machine there are no moves.
- **External surfaces.** None is changed.
- **Rollback.** Reverting brings the old behaviour back. No stored form changes.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that takes a move back, every reader and writer of a handed-over message, and the tests of both.
- **Found:** three ways take a move back. Two of them, the orderly move itself and app conversations, already give the waiting messages back. The regular check did not.
- **One way instead of two:** the existing step is called, no second one is written.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named one point; it is answered here.

- **Evidence for a repaired fault.** Right that a test in one file is not the whole way of a message. The test runs the real code that takes a conversation back and the real record of who holds it, and it fails without the repair. The whole way is shown after the installation on a pair of test machines that stands ready for this: a conversation is moved there, moved back, and one move is refused; after each of the three a message must be answered. Until that has been seen, this record claims only what the test shows.

### Framework generality

Only Codex conversations keep waiting messages in this list. For the other frameworks there is nothing to give back, and the step does nothing.
