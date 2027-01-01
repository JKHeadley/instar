- **Harm:** a message from the app went to an older check that saw only the one message. It overlooked stops that only the messages before explain, and it took talk about stopping for a stop, both more often than the check Telegram uses. A photo or a file that arrived while the server restarted was never asked about at all.
- **Smallest change:** the four places that take a message from the app ask the check that Telegram uses already. The earlier messages come from the history of the same conversation in memory. Photos and files that wait during a restart carry the same proof of the sender as text. The history of a Telegram message says for text, photo and file in the same way whether the sender wrote the words.
- **Left out on purpose:** the question, the model, the limits and the time allowed stay as they are. So does who may stop, and what an exact stop word does. A message written in Slack itself is another change. An exact stop word under a photo sent in the app ends the session already today, and that stays too.

# Side-Effects Review — Group: a stop written in the app is judged as in Telegram

**Version / slug:** `group-a-stop-in-the-app-is-judged-as-in-telegram`

**Change class:** correction — corrects: observed: a message from the app was asked about “stop” by an older check that did not know the messages before it — surface: messages a person writes in the app, and photos and files that arrive while the server restarts

## Summary of the change

The four app places hand the check their own reader of the history. AppConversationStore keeps a short window of the last messages in memory and gives out at most three earlier ones of the same conversation. MessageSentinel no longer takes the end of an app key for a Telegram number. TelegramLifeline builds the proof of the sender in one place for text, photo and file. The words of the person travel apart from the notes the program adds to a file.

## Composition

The single member is upgrades/side-effects/a-stop-in-the-app-is-judged-as-in-telegram.md, with its plain record upgrades/side-effects/a-stop-in-the-app-is-judged-as-in-telegram.eli16.md and its release fragment upgrades/next/a-stop-in-the-app-is-judged-as-in-telegram.md.

## Decision-point inventory

Whether a message is a stop. The judging model and its limits are unchanged. New is only which messages it sees with it.

## 1. Over-block

The check can still take a message for a stop that was none. Then the running step is interrupted, and the message is delivered, so the agent reads it and can go on.

## 2. Under-block

The check can still overlook a stop. An exact stop word needs no check and works at once. After a restart the messages before are missing until new ones have come.

## 3. Level-of-abstraction fit

Simplest sound route: the better check exists already and is used for Telegram. The app only had to ask it, and to bring its own history.

## Framework generality

The check runs before a message reaches a session, so it is the same for claude-code, codex-cli, gemini-cli or another framework.

## 4. Signal and authority

It gives no new authority. A yes of the check only interrupts the running step. Who may stop, and what an exact word does, stay as they are. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It uses the record of judgments and the memory of answers that exist, so a second try of one message is judged once. Changes of the photo path and of the queue touch the same files and are compared before the landing.

## 6. External surfaces

Messages a person writes in the app, also into a Telegram or Slack conversation, and Telegram photos and files that wait while the server restarts.

## 7. Multi-machine posture

A message that is passed on to the computer that runs the conversation is judged there. Its history holds the messages of that computer and those copied to it from the others, as the app shows them. No new exchange between computers.

## 8. Rollback cost

Reverting the commit brings the older check back for the app. Entries of the queue with the new proof are read by the older version as well.

## Conclusion

The same words mean the same, wherever a person writes them. To be looked at after the installation: on a throwaway agent, an invented message from the app that needs the one before it, and an invented photo with a caption that waits through a restart. The known cases of the check are run again with it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The window of messages lives in memory only and holds no more than 128 entries. Nothing new is stored on the disk, except the proof of the sender in a waiting photo or file, which goes with the entry.

## Evidence pointers

tests/unit/emergency-stop-judge-routing.test.ts, tests/integration/app-conversations-pool.test.ts, tests/integration/mobile-native-conversations.test.ts, tests/integration/mobile-slack-from-app.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/integration/trust-account-path-routes.test.ts, tests/e2e/lifeline-queue-notice-lifecycle.test.ts. To be looked at after the installation: on a throwaway agent, an invented message from the app that needs the one before it, and an invented photo with a caption that waits through a restart. The known cases of the check are run again with it.

## Seen before

- **In the app:** a stop that only makes sense with the messages before it interrupts the running step. The message is still delivered.
- **Talk about stopping** is less often taken for a stop.
- **The check gives no answer:** the message is delivered as before.
- **An exact stop word** in the app ends the session at once, without a model, as before.
- **Pause:** only the exact words pause. A model never pauses anything.
- **Words an agent has added as its own stop words** no longer count as exact in the app. In Telegram that is so already. The model still judges them.
- **A photo or a file** is judged by the words the person wrote with it. Without words no model is asked.
- **An exact word under a photo** in Telegram stays a caption and ends no session.
- **Earlier messages:** at most three, only of the same conversation, and only what the writer may read. On another computer that cannot know this, protected messages are left out.
- **Limit:** the memory holds the last 128 messages of all app conversations together. After a restart it is empty, and a message is then judged alone.
- **Limit:** photos and files that already waited when the new version came are delivered as before, and nobody is asked about their words.
- **What the owner has to do:** nothing.

## Constitution check

One completed run on the record on 29 December 2026 at 16:18 Pacific, 113 standards, 3 possible points, all answered here:

- **Only the history of one computer (One Agent, Many Sessions):** the sentence was not exact and is corrected. The window also takes in the messages that are copied over from the other computers. A message is judged on the computer that runs the conversation, so one conversation is not judged by several. Protected messages are left out only where the computer cannot know whether the writer may read them. Showing them to the check would be the greater fault.
- **Three messages before, and a window that is empty after a restart (Never Silently Cut the Data a Decision Depends On):** right, and both are named as limits. The decision only interrupts a step, and the message itself is always delivered whole. An exact stop word needs no history. Without the change the check in the app saw no earlier message at all.
- **The numbers three and 128 (Judgment Within Floors):** three is the number the check already uses for Telegram, and its known cases were measured with it. This change does not touch it. 128 only bounds the memory. A conversation that has dropped out of it is judged by the message alone, as every app message is today. Nothing is refused because of these numbers.

## Second-pass review

**Reviewer:** Echo Bugs and Identity and Security Levels, not the author

**Verdict:** CODE PASS on 31 December 2026, read on 438982da1d6ca5a27c157636a848c840b93d4840 by both. After that only two test titles changed, in 30724b966828f3991fb582bed7063164962f6ed8, and the change moved to the next release with equal lines.

1. The first reviewer built the check that Telegram uses, and found the fourth place in the app, a message written into a Slack conversation. It is part of this change.
2. An earlier form was not passed: an exact stop word under a photo would have ended the session. Now such a word stays a caption, and a case holds that.
3. The app is not treated as the verified owner of Telegram. That value also decides about other steps, so the check has a value of its own.
4. Text, photo and file say in one way whether the sender wrote the words, also after a restart. A message from the app keeps its own way.
5. On the newer base one line stands beside a line of another change, and both stay. All other lines were compared by program and are equal.
6. This is a reading of the code. The test runs are listed apart.
