# Side-Effects Review — Group: app owners hear about a missing backup, late means late, a search names its limit

**Version / slug:** `group-app-owners-hear-about-a-missing-backup-and-late-means-late`

**Change class:** correction — corrects: observed: the reminder about a missing or stopped online backup was sent only through Telegram, so an owner without Telegram never got it; a promise that was answered in time and opened again for the rest told the person at once that its time had passed; a team member who searched all conversations got the matches of one computer without a word about it — surface: the newest private app chat of the owner and the late notice and the check-in message in a conversation and the search on the Conversations page of the dashboard

1. **Harm, one per member:** (1) An agent without an online backup tells its owner so, because everything is lost when the computer breaks. That message had only one way out, Telegram. For an owner who uses only the app it was refused inside the server and tried again every hour. The owner heard nothing. (2) A promise that was answered in time and opened again for its second half kept its old time. Seconds later the person read that it was late. The same message was about to go out for promises whose next day had been moved while an older time stayed behind. (3) A team member can search all conversations on the web page. The search looks only at the computer that answers, because only there it is known what this person may see. Neither the answer nor the page said so. Whoever found nothing had to believe that the message does not exist.
2. **Smallest change:** (1) One function puts the finished text into an app chat, called only where no Telegram conversation exists. Same words, same days, same leading machine. LIVE: on with the installation. (2) A reopening drops the times that have passed, in the same write. A change of the next day that would leave an older time behind is refused and names it. Both senders skip a time that lies before the reopening. LIVE: on with the installation. (3) One word in the answer, written at the two places that already answer a team member from one computer, and one sentence on the page, in the list that already names what could not be searched. LIVE: on with the installation.
3. **Left out:** (1) Everything with Telegram, the texts, the three quiet days and the weekly pace, who counts as having a backup, and the setup of a backup itself. No button and no link yet. (2) The words the person reads, the times of the looks, and every setting stay as they are. A promise that is really late is told exactly as before. (3) What a search finds, who may see what, and the search of the owner over all computers. A team member still does not search the other computers.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An owner who uses only the app also hears that there is no online backup | group-app-owners-hear-about-a-missing-backup-and-late-means-late.md | upgrades/side-effects/app-owners-hear-about-a-missing-backup-and-late-means-late.eli16.md |
| A promise is called late only when it is late | group-app-owners-hear-about-a-missing-backup-and-late-means-late.md | upgrades/side-effects/app-owners-hear-about-a-missing-backup-and-late-means-late.eli16.md |
| A search that reached only one computer says so | group-app-owners-hear-about-a-missing-backup-and-late-means-late.md | upgrades/side-effects/app-owners-hear-about-a-missing-backup-and-late-means-late.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** all are corrections, share no file and stand on the same release, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the reminder a revert does. For the promises a revert does. For the search a revert does.

## Side-effects questions

1. **Over-block:** An owner whose app chats are all shared with somebody gets no backup reminder, because its text is for the owner alone. A next day beyond an older time is refused until that time is named in the same call. The sentence says which one, so it costs one more call. Nothing is refused by the search. Its sentence can be needless where an agent has only one computer.
2. **Under-block:** The owner must have written in one of the fifty newest chats, within its newest hundred messages. Otherwise nothing is sent and the server looks again an hour later. A reopened promise without a new day reminds nobody. The answer of the reopening asks the agent for one, and the promise stays open. A team member whose page is new but whose agent still has the older version sees no sentence, as today.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The server already writes into this chat for the list of recommended services. The refusal concerns a change that would contradict itself, and the caller can send it complete at once. Who may see what is unchanged. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The list of recommended services uses the same privacy check and is not changed. The push follows the rules of an ordinary answer. When a named check-in is dropped or cleared, the mark that somebody waits stays, so such a promise is not closed more easily than before. The sentences about a computer that did not answer never come together with the new one, because no other computer was asked.
6. **External surfaces:** One message in an app chat, with the ordinary push for an answer; The late notice and the check-in message a person reads in a conversation, and the notices a running session gets; One sentence under the number of matches on the Conversations page, for a team member only.
7. **Multi-machine posture:** Only the machine that leads speaks, and only into a chat it serves itself. A change that is passed on to the computer that holds the promise is judged there by the same function. A team member is answered from one computer and is now told so; the owner is answered from all of them as before.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the reminder goes only to Telegram again; messages already in a chat stay. After a revert the false messages come back; an older version ignores the new fields. After a revert the sentence disappears; nothing was stored.

## Framework generality

The server writes the reminder itself; the answer goes to whichever program runs that chat. Promises are kept and watched by the server, so it is the same for every agent program. A search reads stored messages, whichever program answers in a conversation.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The backup reminder: without the repair but with the new tests, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52641621271) on 29 December 2026: 43 of 46 cases of the three test files pass and exactly three fail. Two of them fail on what the program does today; the third calls a function that only this change brings and is no proof. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52641621271) and a Linux machine and the Mac mini on 29 December 2026: all 925 cases of the 75 named files pass (669 unit, 97 integration, 159 end to end), none skipped.
- The promises: without the repair but with the new tests, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52655207543) on 29 December 2026: 93 of 102 cases of the five test files pass and exactly nine fail. With the repair, joined with main, on GitHub's free machine (.github/workflows/hosted-short.yml, run 52655207543) and the Mac mini on 29 December 2026: all 3081 cases of the 169 named files pass (2560 unit, 370 integration, 151 end to end), none skipped.
- The search: without the repair but with the new tests, joined with main, on the Mac mini on 29 December 2026: 61 of 64 cases of the three test files pass and exactly three fail. With the repair, joined with main, on the MacBook Pro on 29 December 2026: all 722 cases of the 34 named files pass (663 unit, 43 integration, 16 end to end), none skipped.

## 6b. Operator-surface quality

No page changes for the reminder; it is a message in a chat. No page for the promises. The page Conversations.

## 6c. Delight the user

An owner without Telegram hears that nothing is saved elsewhere, and a person hears late only when something is late.

The pictures come from a real browser with invented content.

The search of a team member without a match, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-390.png
- After: upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-390.png
- Before: upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-1280.png
- After: upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The look runs once an hour as before; one notice is one message in a chat on one day, and it ends with a backup or with "no backup". The look at the promises keeps its pace; a reopened promise is offered to a running session once. The search adds no loop or timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section.
- **Differs:** The list of recommended services reached the app already; this reminder did not. A reopening kept the times that had already passed. The page named a computer that did not answer, but not that the others were never asked.

## Constitution check

Checked for each change by 29 December 2026 (one check for the backup reminder; one check for the promises; one check for the search), every run completed; every point is answered in the member's record: One completed check for the backup reminder against 113 standards with five points, all answered in its record, One completed check for the promises against 113 standards with four points, all answered in its record, One completed check for the search against 113 standards with two points, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-390.png, upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-390.png, upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-1280.png, upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-1280.png. Before, the page says "Nothing found." at both widths. Now it says "Nothing found in what could be searched." and under it "Only conversations on the computer that answered were searched." The sentence wraps onto a second line at both widths and covers nothing. The search word and the card at the top are invented.

## Member: An owner who uses only the app also hears that there is no online backup

- **Harm:** An agent without an online backup tells its owner so, because everything is lost when the computer breaks. That message had only one way out, Telegram. For an owner who uses only the app it was refused inside the server and tried again every hour. The owner heard nothing.
- **Smallest change:** one function that puts the finished text into an app chat, called only where no Telegram conversation exists. Same words, same days, same leading machine.
- **Left out on purpose:** everything with Telegram, the texts, the three quiet days and the weekly pace, who counts as having a backup, and the setup of a backup itself. No button and no link: no address opens the backup page signed in from an app chat yet.

### Summary of the change

sendAppOwnerNotice in appServiceOffers.ts picks the chat and stores the message; its privacy check is split from the log line of the services list. server.ts calls it when there is no Telegram conversation. OnlineBackupWatch and NoOnlineBackupReminder accept the stored app message as delivered, and nothing else new.

### Decision-point inventory

Which chat gets the message. The newest one that is private, served here and written in by the owner.

### 1. Over-block

An owner whose app chats are all shared with somebody gets no message. The text says that nothing is saved elsewhere, and that is for the owner alone.

### 2. Under-block

The owner must have written in one of the fifty newest chats, within its newest hundred messages. Otherwise nothing is sent and the server looks again an hour later.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that sends these messages chooses the way, so the pace and the texts stay where they are.

### Framework generality

No framework difference. The server writes the message itself; the answer goes to whichever program runs that chat.

### 4. Signal and authority

No new authority. The server already writes into this chat for the list of recommended services. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The list of recommended services uses the same privacy check and is not changed. Muting and quiet rules of Telegram do not apply to an app chat; the push follows the rules of an ordinary answer.

### 6. External surfaces

One message in an app chat, with the ordinary push for an answer.

### 7. Multi-machine posture

Only the machine that holds the lease speaks, asked again right before the message, and only into a chat it serves itself. A chat that runs on another machine is passed over; if none is left, nothing is sent and it tries again an hour later.

### 8. Rollback cost

Revert the commit. Messages already in the chat stay. The note that remembers the last reminder keeps its form.

### Conclusion

Every owner who can be reached hears that nothing is saved elsewhere. To be looked at after the installation: a throwaway agent without Telegram and without a backup writes the reminder once into its app chat.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The owner ends it with "no backup", or a backup that arrives ends it. It stays at once a week until then.

### Evidence pointers

tests/unit/no-online-backup-reminder.test.ts, tests/unit/online-backup-watch.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts. To be looked at after the installation: a throwaway agent without Telegram and without a backup writes the reminder once into its app chat.

### Seen before

- **Searched:** every sender of this reminder, the other notices that already reach the app, and the list of recommended services.
- **Found:** the list of recommended services already writes to an owner without Telegram, into a chat that was checked to be private.
- **Used again:** that check, the store of the app chats, and the push of an ordinary answer. No second way was built.
- **Differs:** the list uses the chat of the first answer. This reminder uses the newest private chat the owner has written in, so it is seen today and not in an old chat.
- **Honest limit:** the message carries no link. The owner answers in words, as in Telegram.

### Constitution check

One completed run on the record on 29 December 2026 at 14:44 Pacific, 113 standards, 5 possible points, all answered here:

- **Fixed limits (Judgment Within Floors):** the pace of the reminder, its days and its hourly look are the ones Telegram owners have had; this change adds none of them. New are the fifty newest chats and their hundred newest messages. They only bound one read of the store. An owner outside them is somebody who has not written in any recent chat, and is looked for again every hour.
- **Repeats need brakes (No Unbounded Loops):** the look runs once an hour and is not made faster by a failure. One notice is one message in a chat on one day, with one push, however often it is asked for. The reminder ends with a backup or with the owner's "no backup".
- **A chat that runs on another machine is passed over (Ownership-Gated Side Effects):** on purpose. Nobody writes into a chat another machine is answering. The next newest private chat served here is taken; if there is none, nothing is written and the next hour looks again. This limit stands in the record.
- **No button and no link (Every Warning Has a Path):** the way is the answer in the same chat: the owner writes "set up the backup", or "no backup". The message says so, as it does in Telegram. A link to the backup page would ask for a PIN that an owner without Telegram may never have been told about, so none is shown. The button is a change of its own in the app.
- **Proof on the real path (Live-User-Channel Proof Before Done):** one case runs a real server without Telegram, pairs a phone, and finds the message in the chat and the request at the push service. The look on a throwaway agent follows the installation, because only an installed agent has a real store and a real clock.

### Second-pass review

**Reviewer:** Codex Builder Two (code) and Easy Setup (meaning), two sessions that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The code reader found in the first version that a machine could still speak while another one takes over. The lease is now asked first, as in the list of services, and a case holds it.
2. The second reader asked that the same notice never stands twice in a chat, and that the newest chat is the one the owner wrote in. Both have a case.
3. A version that repeated the push was taken back: the push forgets a message after ten minutes, so a server that cannot save what it has told would have rung every hour.
4. Accepted limits: the fifty newest chats and their hundred newest messages are looked at; the same notice is one message per chat and day (UTC); a crash between storing and pushing leaves the message unread in the chat without a push; a chat that runs on another machine is passed over.
5. The way into the app is taken only when Telegram or its conversation is missing.
6. The readers ran no tests. The test runs are listed apart.

Tier 1. Runtime file: src/server/appServiceOffers.ts, src/monitoring/OnlineBackupWatch.ts, src/monitoring/NoOnlineBackupReminder.ts, src/commands/server.ts, src/data/awareness/online-backup-watch.md. Test file: tests/unit/no-online-backup-reminder.test.ts, tests/unit/online-backup-watch.test.ts, tests/e2e/mobile-telegram-free-alive.test.ts.

- **Harm removed.** An agent without an online backup tells its owner so, because everything is lost when the computer breaks. That message had only one way out, Telegram. For an owner who uses only the app it was refused inside the server and tried again every hour. The owner heard nothing.
- **Smallest change.** One function that puts the finished text into an app chat, called only where no Telegram conversation exists. Same words, same days, same leading machine.
- **Left out on purpose.** Everything with Telegram, the texts, the three quiet days and the weekly pace, who counts as having a backup, and the setup of a backup itself. No button and no link: no address opens the backup page signed in from an app chat yet.
- **Over-block and under-block.** The app way is taken only when there is no Telegram conversation at all, so nobody gets the message twice.
- **Failure.** If the chats or the list of devices cannot be read, nothing is sent, the line stands in the log, and the next hour tries again. The reminder counts as told when the message is stored. A push that fails is recorded like that of any answer; the message then waits in the chat. If the server stops between storing and pushing, the message waits in the chat without a push. A crash over midnight, or when the owner has moved to another chat, can bring it a second time.
- **Does the server wait?** Nobody waits. The check runs once an hour in the background.
- **Layer and authority.** No new authority. The server already writes into this chat for the list of recommended services. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that holds the lease speaks, asked again right before the message, and only into a chat it serves itself. A chat that runs on another machine is passed over; if none is left, nothing is sent and it tries again an hour later.
- **External surfaces.** One message in an app chat, with the ordinary push for an answer.
- **Rollback.** Revert the commit. Messages already in the chat stay. The note that remembers the last reminder keeps its form.
- LIVE: on with the installation

### Seen before

- **Searched:** every sender of this reminder, the other notices that already reach the app, and the list of recommended services.
- **Found:** the list of recommended services already writes to an owner without Telegram, into a chat that was checked to be private.
- **Used again:** that check, the store of the app chats, and the push of an ordinary answer. No second way was built.
- **Differs:** the list uses the chat of the first answer. This reminder uses the newest private chat the owner has written in, so it is seen today and not in an old chat.
- **Honest limit:** the message carries no link. The owner answers in words, as in Telegram.

### Constitution check

One completed run on the record on 29 December 2026 at 14:44 Pacific, 113 standards, 5 possible points, all answered here:

- **Fixed limits (Judgment Within Floors):** the pace of the reminder, its days and its hourly look are the ones Telegram owners have had; this change adds none of them. New are the fifty newest chats and their hundred newest messages. They only bound one read of the store. An owner outside them is somebody who has not written in any recent chat, and is looked for again every hour.
- **Repeats need brakes (No Unbounded Loops):** the look runs once an hour and is not made faster by a failure. One notice is one message in a chat on one day, with one push, however often it is asked for. The reminder ends with a backup or with the owner's "no backup".
- **A chat that runs on another machine is passed over (Ownership-Gated Side Effects):** on purpose. Nobody writes into a chat another machine is answering. The next newest private chat served here is taken; if there is none, nothing is written and the next hour looks again. This limit stands in the record.
- **No button and no link (Every Warning Has a Path):** the way is the answer in the same chat: the owner writes "set up the backup", or "no backup". The message says so, as it does in Telegram. A link to the backup page would ask for a PIN that an owner without Telegram may never have been told about, so none is shown. The button is a change of its own in the app.
- **Proof on the real path (Live-User-Channel Proof Before Done):** one case runs a real server without Telegram, pairs a phone, and finds the message in the chat and the request at the push service. The look on a throwaway agent follows the installation, because only an installed agent has a real store and a real clock.

### Framework generality

No framework difference. The server writes the message itself; the answer goes to whichever program runs that chat.

## Member: A promise is called late only when it is late

- **Harm:** a promise that was answered in time and opened again for its second half kept its old time. Seconds later the person read that it was late. The same message was about to go out for promises whose next day had been moved while an older time stayed behind.
- **Smallest change:** a reopening drops the times that have passed, in the same write. A change of the next day that would leave an older time behind is refused and names it. Both senders skip a time that lies before the reopening.
- **Left out on purpose:** the words the person reads, the times of the looks, and every setting stay as they are. A promise that is really late is told exactly as before.

### Summary of the change

CommitmentTracker moves passed times into the record of the closure it undoes. One function in CommitmentMutation decides whether the times of a promise move together, for the route and for a promise on another computer. Both rules for “is it due” know the moment of the reopening. CheckInReminderReconciler hands such a promise to the running session and marks it.

### Decision-point inventory

None by a model. A stored moment is compared with a stored time.

### 1. Over-block

A next day beyond an older time is refused until that time is named in the same call. The sentence says which one, so it costs one more call. An equal value, a check-in already sent and an order are not refused.

### 2. Under-block

A reopened promise without a new day reminds nobody. The answer of the reopening asks the agent for one, and the promise stays open and in the review of promises.

### 3. Level-of-abstraction fit

Simplest sound route: the rules sit where a promise is stored and where both senders ask whether something is due, so no caller can go around them.

### Framework generality

Promises are kept and watched by the server, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

No new authority. The refusal concerns a change that would contradict itself, and the caller can send it complete at once. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The review of promises treats a named check-in as a promise somebody waits for. When one is dropped or cleared, the mark for that stays, so such a promise is not closed more easily than before.

### 6. External surfaces

The late notice and the check-in message a person reads in a conversation, and the notices a running session gets.

### 7. Multi-machine posture

A change that is passed on to the computer that holds the promise is judged there by the same function. Its answer now carries the reason of a refusal.

### 8. Rollback cost

Reverting the commit brings the old messages back. The new fields are ignored by the older version.

### Conclusion

A person hears “late” only when something is late. To be looked at after the installation: on a test agent, one invented promise that is reopened after its time, and one beside it that is really late. No real promise is touched.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The passed times stay in the entry of the closure, and these entries were limited to twenty before this change. One small mark says for which reopening the session was told.

### Evidence pointers

tests/unit/PromiseReview.test.ts, tests/unit/late-notice-reconciler.test.ts, tests/unit/commitments-patch-route.test.ts, tests/unit/CommitmentMutation.test.ts, tests/e2e/commitment-auto-expiry-api-lifecycle.test.ts. To be looked at after the installation: on a test agent, one invented promise that is reopened after its time, and one beside it that is really late. No real promise is touched.

### Seen before

- **A promise is opened again after its time:** the person gets no message about it. The history keeps the old times, and the answer names them, so the agent sets a new day.
- **A time still ahead** stays as it is.
- **The next day is moved, an older time is not:** nothing is changed. One sentence names the older time and its value, so the agent can send both.
- **A check-in** can be moved or cleared. A new one gets its own reminder.
- **A promise reopened by an older version:** the person is not told. The running session gets the promise once.
- **No session is running:** the promise is offered again at the next look, until a session takes it.
- **An order between conversations** keeps the date from its own history.
- **A promise on another computer:** the computer that holds it applies the same rule, and its sentence comes back.
- **Limit:** an older version on another computer does not know the change of a check-in yet. If that was all that was asked, the answer says that nothing was changed.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 29 December 2026 at 16:41 Pacific, 113 standards, 4 possible points, all answered here:

- **A moved next day is refused while an older time stays (Judgment Within Floors):** kept, with a harm that was really seen: on 29 December two promises had their next day moved and an older time left behind, and the person was about to read that they were late. The refusal does not guess which time is right. It names them, and the caller decides in the same minute: a new time, no time, or the same time sent along, which is accepted.
- **The history holds twenty closures (Archiving May Never Mean Deleting):** this limit is older than the change and is not touched. The passed times lie in the entry they belong to. A promise that is opened again more than twenty times has not been seen.
- **Offered again until a session takes it (No Unbounded Loops):** nothing is sent while no session is running. The existing look at the promises, at its existing pace, only asks whether one is there. It ends with the first session that takes the promise, with its closing, or with a new time. Stopping earlier would leave a promise that nobody hears about.
- **Seen by a person (Live-User-Channel Proof Before Done):** right, and it is said: after the installation one invented promise is reopened on a test agent, and one that is really late is looked at beside it. Until then nobody calls it seen.

### Second-pass review

**Reviewer:** Claude Builder Two, not the author
**Verdict:** CODE PASS on 29 December 2026, read on 75cb2f743624dc2e2780ad6289026cc90dbb83cf (all 14 files on 76162c7476389a7db76af22a957ea0200e1a8a3a, then the whole difference to this head).

Two findings, both repaired in this head: the notice to the session said that no time lies ahead, which can be untrue, and it asked for a check-in to be cleared that may still be ahead. It now names only the kind of time that has passed. One case was added for it.

**Meaning:** Jobs and Projects, PASS on the same head. One finding, repaired: the answer of a reopening names the times that were dropped, and no other kind of time.

Tier 1. Runtime file: src/monitoring/CommitmentTracker.ts, src/monitoring/checkInReminderCore.ts, src/monitoring/lateNoticeCore.ts, src/monitoring/CheckInReminderReconciler.ts, src/core/CommitmentMutation.ts, src/server/routes.ts, src/data/awareness/commitment-reopen-own-close.md, src/data/awareness/overdue-promise-follow-through.md, site/src/content/docs/features/promises.md. Test file: tests/unit/PromiseReview.test.ts, tests/unit/late-notice-reconciler.test.ts, tests/unit/commitments-patch-route.test.ts, tests/unit/CommitmentMutation.test.ts, tests/e2e/commitment-auto-expiry-api-lifecycle.test.ts.

- **Harm removed.** A promise that was answered in time and opened again for its second half kept its old time. Seconds later the person read that it was late. The same message was about to go out for promises whose next day had been moved while an older time stayed behind.
- **Smallest change.** A reopening drops the times that have passed, in the same write. A change of the next day that would leave an older time behind is refused and names it. Both senders skip a time that lies before the reopening.
- **Left out on purpose.** The words the person reads, the times of the looks, and every setting stay as they are. A promise that is really late is told exactly as before.
- **Over-block and under-block.** Over-block and under-block: when a change is refused and when a message is left out.
- **Failure.** If the handing over to the session fails, the pass notes the fault and tries again. The person is not told instead, because the promise is not late.
- **Does the server wait?** Nobody waits longer. The rules read the promise that is in memory.
- **Layer and authority.** No new authority. The refusal concerns a change that would contradict itself, and the caller can send it complete at once. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A change that is passed on to the computer that holds the promise is judged there by the same function. Its answer now carries the reason of a refusal.
- **External surfaces.** The late notice and the check-in message a person reads in a conversation, and the notices a running session gets.
- **Rollback.** Reverting the commit brings the old messages back. The new fields are ignored by the older version.
- LIVE: on with the installation

### Seen before

- **A promise is opened again after its time:** the person gets no message about it. The history keeps the old times, and the answer names them, so the agent sets a new day.
- **A time still ahead** stays as it is.
- **The next day is moved, an older time is not:** nothing is changed. One sentence names the older time and its value, so the agent can send both.
- **A check-in** can be moved or cleared. A new one gets its own reminder.
- **A promise reopened by an older version:** the person is not told. The running session gets the promise once.
- **No session is running:** the promise is offered again at the next look, until a session takes it.
- **An order between conversations** keeps the date from its own history.
- **A promise on another computer:** the computer that holds it applies the same rule, and its sentence comes back.
- **Limit:** an older version on another computer does not know the change of a check-in yet. If that was all that was asked, the answer says that nothing was changed.
- **What the owner has to do:** nothing.

### Constitution check

One completed run on the record on 29 December 2026 at 16:41 Pacific, 113 standards, 4 possible points, all answered here:

- **A moved next day is refused while an older time stays (Judgment Within Floors):** kept, with a harm that was really seen: on 29 December two promises had their next day moved and an older time left behind, and the person was about to read that they were late. The refusal does not guess which time is right. It names them, and the caller decides in the same minute: a new time, no time, or the same time sent along, which is accepted.
- **The history holds twenty closures (Archiving May Never Mean Deleting):** this limit is older than the change and is not touched. The passed times lie in the entry they belong to. A promise that is opened again more than twenty times has not been seen.
- **Offered again until a session takes it (No Unbounded Loops):** nothing is sent while no session is running. The existing look at the promises, at its existing pace, only asks whether one is there. It ends with the first session that takes the promise, with its closing, or with a new time. Stopping earlier would leave a promise that nobody hears about.
- **Seen by a person (Live-User-Channel Proof Before Done):** right, and it is said: after the installation one invented promise is reopened on a test agent, and one that is really late is looked at beside it. Until then nobody calls it seen.

### Framework generality

Promises are kept and watched by the server, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A search that reached only one computer says so

- **Harm:** A team member can search all conversations on the web page. The search looks only at the computer that answers, because only there it is known what this person may see. Neither the answer nor the page said so. Whoever found nothing had to believe that the message does not exist.
- **Smallest change:** one word in the answer, "scope", written at the two places that already answer a team member from one computer, and one sentence on the page, in the list that already names what could not be searched.
- **Left out on purpose:** what a search finds, who may see what, and the search of the owner over all computers. A team member still does not search the other computers.

### Summary of the change

mobileConversationSearchRoutes.ts gets one small function, ownScope, used by both kinds of search where a team member is answered from this computer. chat-search.js adds one sentence to searchGaps when the answer says scope machine. The specification, its plain explanation and the guide for agents say the same.

### Decision-point inventory

Whether the answer came from one computer although all were asked for. It follows from the role of the person, which the server already knows.

### 1. Over-block

Nothing is refused. The sentence can be needless where an agent has only one computer.

### 2. Under-block

A team member whose page is new but whose agent still has the older version sees no sentence, as today.

### 3. Level-of-abstraction fit

Simplest sound route: only the server knows that it did not ask the others, so it says so, and the page only shows it.

### Framework generality

No framework difference. A search reads stored messages, whichever program answers in a conversation.

### 4. Signal and authority

No new authority. The sentence tells a team member nothing about conversations or computers they may not see. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added. The word follows from the role of the person and the kind of question.

### 5. Interactions

With no match the page already said "Nothing found in what could be searched." whenever it had a gap to name; this sentence is such a gap. The sentences about a computer that did not answer never come together with it, because no other computer was asked.

### 6. External surfaces

One sentence under the number of matches on the Conversations page, for a team member only.

### 6b. Operator-surface quality

One quiet sentence stands under the number of matches, at the place where the page already names what could not be searched. Only a team member sees it. Nothing is decided there.

### 6c. Delight the user

A person who finds nothing knows that there may be more elsewhere.

1. Clear visual hierarchy: first how many messages were found, then this sentence, then the messages.
2. One obvious next action: nothing new; another word can be typed at once.
3. Calm spacing and type: the same style as the other sentences about gaps.
4. No internal ids or raw formatting: no computer is named and nothing is counted.
5. On a phone the sentence wraps like the other text.

The pictures show an invented team member and invented words.

The search on the Conversations page of a team member, no match. Phone

- Before: upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-390.png

![Before: The search of a team member without a match. Phone](shots/a-search-of-one-computer-says-so/before-390.png)

- After: upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-390.png

![After: The search of a team member without a match. Phone](shots/a-search-of-one-computer-says-so/after-390.png)

The search on the Conversations page of a team member, no match. Computer

- Before: upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-1280.png

![Before: The search of a team member without a match. Computer](shots/a-search-of-one-computer-says-so/before-1280.png)

- After: upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-1280.png

![After: The search of a team member without a match. Computer](shots/a-search-of-one-computer-says-so/after-1280.png)

### 7. Multi-machine posture

The computer that answers names its own scope. It asks no other computer for a team member, names none and counts none. With an older version the word is missing and the page shows no sentence, as today.

### 8. Rollback cost

Revert the commit. The sentence disappears; nothing was stored.

### Conclusion

An empty answer no longer reads as "nowhere". To be looked at after the installation: with a throwaway agent and an invented team member, one search with matches and one without; both show the sentence, and the search of the owner does not.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One search, one sentence. Nothing repeats and nothing is stored.

### Evidence pointers

tests/unit/console-chat-list-states.test.ts, tests/integration/conversation-search.test.ts, tests/e2e/conversation-search-alive.test.ts. To be looked at after the installation: with a throwaway agent and an invented team member, one search with matches and one without; both show the sentence, and the search of the owner does not.

### Seen before

- **Searched:** both kinds of search in the server, by words and by meaning, the places where a team member is answered from one computer, and the sentences of the page about gaps.
- **Found:** the rule stood in a comment of the server and in the specification, but not in the answer.
- **Used again:** the list of sentences that the page already shows for a computer that did not answer.
- **Honest limit:** the sentence also appears for a team whose agent has only one computer. There it is true but not needed. Leaving it out there would tell the others that more computers exist.
- **Also a limit:** the list of conversations looks at one computer for a team member as well. That page part is not changed here.

### Constitution check

One completed run on the record on 29 December 2026 at 12:37 Pacific, 113 standards, 2 possible points, all answered here:

- **A missing word in the answer shows no sentence (Verify the State, Not Its Symbol):** the page and the answer come from the same computer and from the same installation, so a new page does not meet an old answer, except in the moments of an update while the page stands open. The word is missing for the owner on purpose, and there it means that every computer was asked. Reading a missing word as "perhaps only one" would show the owner a wrong sentence on every search.
- **The look on a real page comes after the installation (No Deferrals):** before the seal the real route runs with two computers and a team member, and the real page code runs with its answer. The look after the installation is entered in the list of looks, with the builder of this package as its owner.

### Second-pass review

**Reviewer:** Dashboard Makeover, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The first reading passed the code and asked for clearer words: "this machine" could mean the phone of the reader. The sentence now says "the computer that answered".
2. Both kinds of search mark only the answer to a team member who asked for every computer. The test files of the red head and of the fix are equal.
3. After the pass only that sentence, its test, and two sentences of explanation changed.
4. This is a reading of the code. The test runs are listed apart.
5. A test run then found a fault in one test: its invented message had two words, and the search by meaning skips messages under three. The message is longer now. No source line changed.
6. All four pictures were **opened by the reviewer**. They show an invented search without a match. Before, the page said only "Nothing found." After, it says "Nothing found in what could be searched." and that only conversations on the computer that answered were searched. Nothing is cut off at either width. A search with matches carries the same line; it is not in the pictures.
- Before: upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-390.png
- After: upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-390.png
- Before: upgrades/side-effects/shots/a-search-of-one-computer-says-so/before-1280.png
- After: upgrades/side-effects/shots/a-search-of-one-computer-says-so/after-1280.png

Tier 1. Runtime file: src/server/mobileConversationSearchRoutes.ts, dashboard/console/chat-search.js, src/data/awareness/web-chat-search.md, docs/specs/conversation-search.md, docs/specs/conversation-search.eli16.md. Test file: tests/unit/console-chat-list-states.test.ts, tests/integration/conversation-search.test.ts, tests/e2e/conversation-search-alive.test.ts.

- **Harm removed.** A team member can search all conversations on the web page. The search looks only at the computer that answers, because only there it is known what this person may see. Neither the answer nor the page said so. Whoever found nothing had to believe that the message does not exist.
- **Smallest change.** One word in the answer, "scope", written at the two places that already answer a team member from one computer, and one sentence on the page, in the list that already names what could not be searched.
- **Left out on purpose.** What a search finds, who may see what, and the search of the owner over all computers. A team member still does not search the other computers.
- **Over-block and under-block.** The sentence comes with every search of a team member over all computers, also when the word was found. It is short and stands in the quiet style of the other gaps.
- **Failure.** If the word is missing in the answer, the page shows no sentence and everything else as before.
- **Does the server wait?** Nobody waits. No further question is sent.
- **Layer and authority.** No new authority. The sentence tells a team member nothing about conversations or computers they may not see. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that answers names its own scope. It asks no other computer for a team member, names none and counts none. With an older version the word is missing and the page shows no sentence, as today.
- **External surfaces.** One sentence under the number of matches on the Conversations page, for a team member only.
- **Rollback.** Revert the commit. The sentence disappears; nothing was stored.
- LIVE: on with the installation; the page and the answer change together on the computer that has the new version

### Seen before

- **Searched:** both kinds of search in the server, by words and by meaning, the places where a team member is answered from one computer, and the sentences of the page about gaps.
- **Found:** the rule stood in a comment of the server and in the specification, but not in the answer.
- **Used again:** the list of sentences that the page already shows for a computer that did not answer.
- **Honest limit:** the sentence also appears for a team whose agent has only one computer. There it is true but not needed. Leaving it out there would tell the others that more computers exist.
- **Also a limit:** the list of conversations looks at one computer for a team member as well. That page part is not changed here.

### Constitution check

One completed run on the record on 29 December 2026 at 12:37 Pacific, 113 standards, 2 possible points, all answered here:

- **A missing word in the answer shows no sentence (Verify the State, Not Its Symbol):** the page and the answer come from the same computer and from the same installation, so a new page does not meet an old answer, except in the moments of an update while the page stands open. The word is missing for the owner on purpose, and there it means that every computer was asked. Reading a missing word as "perhaps only one" would show the owner a wrong sentence on every search.
- **The look on a real page comes after the installation (No Deferrals):** before the seal the real route runs with two computers and a team member, and the real page code runs with its answer. The look after the installation is entered in the list of looks, with the builder of this package as its owner.

### Framework generality

No framework difference. A search reads stored messages, whichever program answers in a conversation.
