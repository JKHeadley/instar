- **Harm:** An open conversation in the web chat looks the same whether the agent is working on something or doing nothing. A person who has written a message cannot tell which of the two it is until an answer comes.
- **Smallest change:** one optional field on the newest page of a conversation, one small file that decides whether it is there, and one line on the page.
- **Left out on purpose:** messages, their order and their checks, delivery, pins, unread marks, how often the page asks, who may read a conversation, and the list of conversations.

# Side-Effects Review — Group: an open chat shows that the agent is working

**Version / slug:** `group-open-chat-working-sign`

**Change class:** capability — ladder: not applicable: it shows one word from evidence the server already has, decides nothing, calls no model, and a revert takes it away

## Summary of the change

chatWorking.ts decides whether the field is there. HookEventReceiver.ts keeps the last beginning or end of a turn for each session. SessionManager.ts gets a narrower form of its existing look that ignores helpers. The three history routes carry the field, topicHistoryPull.ts and server.ts pass it on between computers, and chats.js shows the line and takes it away.

## Composition

The single member is upgrades/side-effects/open-chat-working-sign.md, with its plain record upgrades/side-effects/open-chat-working-sign.eli16.md and its release fragment upgrades/next/open-chat-working-sign.md.

## Decision-point inventory

Is the session of this conversation in the middle of a turn? Reported events and the screen of the session decide it by fixed rules. No model is asked, and nothing else is decided by the answer.

## 1. Over-block

The sign can be missing although the agent works, for up to ten seconds after the end of a turn, and longer when the screen of the session cannot be read. The conversation then looks as it does today.

## 2. Under-block

If the report about the end of a turn is lost, the sign can stay for up to ten seconds. A second program started inside a session could report under the same session; the sign could then be wrong for the same ten seconds, after that the look at the session decides.

## 3. Level-of-abstraction fit

Simplest sound route: the server decides once for every page; the page only shows the line and lets it run out.

## Framework generality

Claude and Codex sessions, on the web chat for conversations of the app, of Telegram and of Slack. Slack keeps its narrower rule: only the owner sees it. A session of any other program shows nothing.

## 4. Signal and authority

No new authority. Whoever may read a conversation sees the sign, nobody else. A member of a team gets it for a conversation of the app only from the computer that answers. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call is added.

## 5. Interactions

The tag that says nothing has changed includes the field, so it changes when work begins or ends and stays steady in between; an unchanged answer renews the sign. Rows and their checks are not touched. Older pages of a conversation never carry the field.

## 6. External surfaces

An open conversation in the web chat.

## 6b. Operator-surface quality

One quiet line appears in an open conversation, directly under the newest message: "Working…". It is there while the session of this conversation is working, and it goes away by itself.

## 6c. Delight the user

A person who has just written sees that something is happening, without opening the session.

1. Clear visual hierarchy: small grey text under the newest message; the messages still lead.
2. One obvious next action: there is nothing to do and nothing to press.
3. Calm spacing and type: no colour, no movement, no sound. The line stands where the next message will appear.
4. No internal ids or raw formatting: one word, no name of a program, no command, no text of the screen.
5. It claims only what is known: the session is working. It does not say that this message has been read.

The pictures show an invented conversation.

One open conversation while the agent works. Phone width

- Before: upgrades/side-effects/shots/open-chat-working-sign/before-390.png

![Before: One open conversation while the agent works. Phone width](shots/open-chat-working-sign/before-390.png)

- After: upgrades/side-effects/shots/open-chat-working-sign/after-390.png

![After: One open conversation while the agent works. Phone width](shots/open-chat-working-sign/after-390.png)

One open conversation while the agent works. Computer width

- Before: upgrades/side-effects/shots/open-chat-working-sign/before-1280.png

![Before: One open conversation while the agent works. Computer width](shots/open-chat-working-sign/before-1280.png)

- After: upgrades/side-effects/shots/open-chat-working-sign/after-1280.png

![After: One open conversation while the agent works. Computer width](shots/open-chat-working-sign/after-1280.png)

## 7. Multi-machine posture

The computer that holds the conversation decides, and only its fresh answer counts. When another computer answers the page, it passes on the sign of the holder; if the holder is silent, there is no sign and the history still comes. One short read of a single row is added when a device asks for a conversation that another computer holds and no fresh answer of that computer is at hand. It waits at most half a second. A read by one computer from another never asks further.

## 8. Rollback cost

Revert the commit. Nothing is stored. A page or an app that does not find the field shows no line.

## Conclusion

The sign is short-lived, comes only from fresh evidence, and is missing in every doubtful case. To be looked at after the installation, on 4 January 2027 at 12:00 Pacific by the session that seals this change: one open conversation of a throwaway agent shows the line while its session works, and the line is gone at the latest ten seconds after the work has ended.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The line ends by itself after ten seconds without news, when the turn ends, when the session ends, at a change of conversation and at sign-out.

## Evidence pointers

tests/unit/hook-event-receiver.test.ts, tests/unit/session-active-work.test.ts, tests/integration/topic-messages-before.test.ts, tests/integration/mobile-native-conversations.test.ts, tests/e2e/web-chat-durable-outbox-alive.test.ts. To be looked at after the installation, on 4 January 2027 at 12:00 Pacific by the session that seals this change: one open conversation of a throwaway agent shows the line while its session works, and the line is gone at the latest ten seconds after the work has ended.

## Seen before

- **Searched:** how the project list tells working from waiting, what the reporting hooks of a session send, the existing look at a session, and an older unfinished draft for one program only.
- **Found:** the hooks already report the beginning or the end of a turn, though neither program was found to report both. The existing look at a session can fill the gap. The state in the project list mixes a hold by an agent with a wait for a person, so it is not used.
- **Used again:** the hook reports, the existing look at one session, the signed way in which computers ask each other for the rows of a conversation, and the tag that tells a page nothing has changed.
- **Differs:** the older draft had its own relay and its own protocol; none of it is carried over.
- **Honest limits:** after a turn has ended, a conversation can show no sign for up to ten seconds, also when the next message starts at once. A conversation of the app that is not stored on this computer yet is asked for only every fifteen seconds, so the sign can go out in between. The sign says that the session is working, not on what.

## Constitution check

One completed run on the record on 31 December 2026 at 14:54 Pacific, 113 standards, 5 possible points, all answered here:

- **Only Claude and Codex (Rule 30, Framework-Agnostic):** kept. For these two the server can tell a turn from the reports or from the screen of the session. For any other program it cannot yet, and shows nothing, so the conversation looks there as it does today. A guess would be worse than no line. Another program is added in the one file that decides.
- **No ladder for a new ability (Rule 72, Maturation Path):** kept. The line decides nothing, sends nothing, stores nothing and calls no model; there is no authority that could grow step by step. It is looked at after the installation at a fixed time, and a revert takes it away.
- **A report may be lost or come from a program inside the session (Rule 26, Verify the State, Not Its Symbol):** true, and bounded. A report counts for ten seconds; after that the session itself is looked at. A report for a session that has ended or was replaced never counts. A wrong line can therefore stand for ten seconds and changes nothing but the line.
- **Ten seconds (Rule 57, Judgment Within Floors):** kept. The number is not a judgment about the agent but the time after which old news is no longer shown. It fails to the quiet side: the sign can be missing for a moment after a turn has ended, which the paper names. Nobody is stopped, slowed or asked by it.
- **Half a second for the other computer (Rule 57, Judgment Within Floors):** kept. The person waits for the history of the conversation, and the sign may not hold it back longer than that. A later answer is not lost, because the next look asks again. No messages are lost by it.

## Second-pass review

**Reviewer:** Telegram Parity read the code and Dashboard Makeover the page and its pictures, two sessions that did not write the change, on 31 December 2026; the page again on 1 January 2027.

**Verdict:** PASS

1. The code was read twice: the first form, and then what had changed since.
2. Rights: every way refuses before anything is looked up. Somebody who may not read a conversation gets the same answer as before and no sign.
3. Another computer: only the holder of the conversation is asked, only for a device, for one row and at most half a second, and it is checked again afterwards that it still is the holder. The reviewer asked for a test of this way; it was added and read.
4. Helpers beside a session do not count. One question stays open and is named in this paper: a second program started inside a session could report under the same session. The sign would then be wrong for ten seconds at most.
5. The remaining time in the first form changed the answer at every look. The number is now always the same, and an unchanged answer renews the sign.
6. The word was "Working on it…". It is now "Working…", because the server knows only that the session works, not on what.
7. All 32 pictures of the page, two widths, light and dark, before and after, were **opened by the reviewer** of the page, as two sheets and one of them at full size. The line stood under the newest message, went away after about ten seconds without news, at a change of conversation and at a simulated sign-out. The conversations in them are invented. No real phone was used.
8. After the reading one line of the page changed. The sign used to go out when any request of the page was refused, also one that had nothing to do with the conversation. Now only the end of the sign-in and a refused read of this conversation take it away.
9. The change was then set on a newer state of the project, which also brings reading a message aloud. Its own lines in the source are unchanged, compared line by line by the session that writes this paper. When a conversation is closed, both parts end: the voice and the sign.
10. Then the setup of one test file was written differently, so that it joins with another finished change that edits the same lines. No case and no expected value changed there. The files of this change were run again where this touches them.
11. On 1 January 2027 the change was set once more on the newest state of the project. Its own lines are unchanged, compared by a program. Its five test files were run again there, with the change and without it. The reviewer of the page then opened 32 new pictures of this state, in the same widths and themes: the line stands clear of the new search row and goes as described in point 7.
12. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.
- Before: upgrades/side-effects/shots/open-chat-working-sign/before-390.png
- After: upgrades/side-effects/shots/open-chat-working-sign/after-390.png
- Before: upgrades/side-effects/shots/open-chat-working-sign/before-1280.png
- After: upgrades/side-effects/shots/open-chat-working-sign/after-1280.png
