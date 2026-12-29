- **Harm:** the server looked neither at the result of the typing nor at the result of the start. A person saw “delivered” for a message that the agent never got, and waited for an answer that could not come. A test shows it on main of 29 December 2026; no live case is counted.
- **Smallest change:** the outcome that a tap on an answer button already reports is now asked for app messages too, and the answer of the server says it. No new setting, no new page.
- **Left out on purpose:** the way of a message from Telegram does not change. The app’s own keeping of a text and its files, and a button to send again, belong to the numbered change S2258, whose app part is due on 3 January 2027.

# Side-Effects Review — Group: the app hears when a message did not arrive

**Version / slug:** `group-the-app-hears-when-a-message-did-not-arrive`

**Change class:** correction — corrects: observed: when a message from the app could not be typed into its session, or the session could not start, the app was still told that it had been delivered, as a test on main shows — surface: a message sent from the Instar app

## Summary of the change

routes.ts asks the conversation for its outcome when the message comes from the app. mobilePairingRoutes.ts turns it into one answer, records it before the copy to Telegram goes out, and gives up waiting after 20 seconds. SessionManager follows an accepted message to its real end. AppConversationService settles a waiting one when the line is done with it.

## Composition

The single member is upgrades/side-effects/the-app-hears-when-a-message-did-not-arrive.md, with its plain record upgrades/side-effects/the-app-hears-when-a-message-did-not-arrive.eli16.md and its release fragment upgrades/next/the-app-hears-when-a-message-did-not-arrive.md.

## Decision-point inventory

Which of four things the person hears: arrived, waits, did not arrive, or unclear.

## 1. Over-block

A message that was typed but not proven reads “may or may not”, although it may well have arrived. That is said openly, and nothing is sent twice.

## 2. Under-block

A message handed to another computer reads as delivered on receipt. What happens on that computer afterwards is seen in the conversation.

## 3. Level-of-abstraction fit

Simplest sound route: the outcome is known where the message is typed, and it is only passed on. The server does not guess it from a screen.

## Framework generality

A person writes to the agent in the Instar app, in a conversation that also lives in Telegram. The server types the message into the session of that conversation.

## 4. Signal and authority

It gives no new authority. It reports what happened to a message and sends nothing again. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The taps on answer buttons use the same outcomes and keep their way. A stop, a pause and a message between agents answer as before.

## 6. External surfaces

The answer the app gets for a message, the state of that message in the history, and the line about it in the design of the app chat.

## 7. Multi-machine posture

The computer that runs the conversation decides and records the outcome. For a message handed to another computer the receipt of that computer counts.

## 8. Rollback cost

Reverting the commit brings the old answer back. Recorded outcomes stay in the history and are read as before.

## Conclusion

What the app says about a message now rests on the outcome the server saw, and where the server saw none, it says that. To be looked at after the installation: one invented message from the app into a conversation whose session runs, and one while its session starts, with the answer the app shows and the line in the history.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A waiting message is settled by the line that holds it; one that expires there gets its own words. An answer that comes after the 20 seconds is recorded for the repeat of the same request.

## Evidence pointers

tests/integration/mobile-operator-chat.test.ts, tests/integration/mobile-native-signed-records.test.ts, tests/e2e/mobile-chat-serving-audit-alive.test.ts, tests/unit/messages-wait-for-menus.test.ts, tests/unit/session-manager-pending-inject-wiring.test.ts, tests/unit/app-pool-bringback-queue.test.ts. To be looked at after the installation: one invented message from the app into a conversation whose session runs, and one while its session starts, with the answer the app shows and the line in the history.

## Seen before

- **Did not arrive:** when nothing was typed or the session cannot start, the app hears “This message did not reach the agent. Send it again if you still want it.” Nothing is sent a second time by itself.
- **Kept for later:** when the message is in line, the app hears “Your message is saved. It will arrive as soon as the agent can take it.” When the line is done with it, the history shows how it ended, also when it could not be handed over after all; then it says so in words.
- **Still starting:** when a session needs long to start, the app hears after 20 seconds “Your message is on its way. It will arrive when the agent is ready.” The hand-over runs to its end, and the history carries the result.
- **Unclear stays unclear:** when it was typed without proof that it was taken, the app hears that it may or may not have reached the agent. It is never sent again by itself.
- **Delivered means delivered:** the message was seen to be submitted. Behind an open menu, each message follows its own ticket, so an older one is not credited with a newer one.
- **A stop is not held back.** It takes its own way as before.
- **An older app** gets the same kinds of answers it knows today, with a reason in words.
- **Limit:** a message that is handed to another computer of the agent reads as delivered when that computer has received it.
- **Limit:** without the app’s own store, a slow start answers “in progress”, and a message in line reads as unclear.
- **Limit:** a first message that waits in the ledger of a Codex session behind an older one counts as handed over, as today.
- **Limit:** where a session was replaced in the meantime, or waits for free capacity, the app hears “may or may not”.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points. Two were right and are repaired in the text, three are answered here.

- **A receipt is not the arrival.** Both places are named openly as limits: a message for another computer counts when that computer has received it, and a first message in the ledger of a Codex session counts as handed over. Both are so today; neither is made worse, and everywhere else the message was seen to be submitted.
- **Why 20 seconds.** The app ends its request after 30 seconds. The answer must be there before, also over a slow connection. A start that needs longer runs to its end, and its result stands in the history, so nothing is lost by the limit.
- **"It will arrive" is a promise with a condition.** Right. The text now says that the history also tells the person when a waiting message could not be handed over after all.
- **A look at the real app.** The real routes and the real server start are run in the cases. The look with an invented message in the installed app is entered as an owed look after the installation.
- **What comes later.** Right. The later part now stands with its number and its day: S2258, app part, 3 January 2027.

## Second-pass review

**Reviewer:** echo-instar-apple-app-rebuild, not the author
**Verdict:** CODE PASS on 29 December 2026, by reading the source and its callers, without running tests; read on 5982dcfde20b5edc31a92d3e6eb1132c1a052832

- The first reading found a race: a failed message could be credited with a newer one that waits in the same session. It is closed: the entry of a message is read in the moment it is accepted, and behind a menu only its own callback identifies its ticket. Being typed alone does not confirm that it was submitted.
- Two cases cover it: a failed older message with a newer one behind it, and two messages behind one menu.
- Asked for and named in the paper as a limit: a first message that waits in the ledger of a Codex session behind an older one counts as handed over.

Laid on a newer release as d3a4c13ad3f740c4191d3d128effc3ed91205f68: its added and removed lines equal those that were read, compared by program.

Laid on the change that lets a send wait briefly for the lead (4dc8dd3a) as 6cb212eb6a7b877bf7f2e22172e2d431b85deaf4: the added and removed lines equal those that were read, except two lines of one test file that now carry the settings of both changes. The reader read the joined lines on 29 December 2026: still OK. Both waits count from the same moment: the lead must come within 20 seconds, and the answer uses the rest of that time, at least two seconds. That is the budget of the server; the way over the network comes on top.

Laid on the release that carries the two changes it stands on, as 15b9da04127bd6ca68823f8b1172af5d08118651. Since the last read head the lines of three places in SessionManager.ts and one in routes.ts were joined with what a neighbour had changed there; the reader read those joins on 29 December 2026: still OK. One test line got a remark, and the plain overview of the design page one sentence. Everything else is equal, compared by program.
