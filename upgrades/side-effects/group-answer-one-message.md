- **Harm:** the button Reply was built in the web page but never shown, because no server offered it. A person who wanted to answer an older message had to describe it, and the agent had to guess.
- **Smallest change:** one way to send, one stored address and one line for the session. The page part was built already and is switched on. The exact stop words moved unchanged into one small file without imports, so that the check of a stored signature can use them alone.
- **Left out on purpose:** no reactions, no forwarding, no part of a message. The iPhone and Mac apps get their button later and send as today until then. Telegram uses the same form in a change of its own.

# Side-Effects Review — Group: reply to one message in an Instar chat, and the agent sees which one is meant

**Version / slug:** `group-answer-one-message`

**Change class:** capability — ladder: not applicable: a person can answer one certain message in an Instar chat and the agent reads which one is meant, the person alone picks it, no rollout switch, no model decides, and an ordinary message works as before

## Summary of the change

quotedReply.ts holds the one form and the one line for a session. mobileConversationRoutes.ts takes the answer on its own path, checks the rights and gives the quote back for each reader. AppRecordSignatures.ts binds the stored address to the signed one. The outbox of the page carries the quote through a lost connection.

## Composition

The single member is upgrades/side-effects/answer-one-message.md, with its plain record upgrades/side-effects/answer-one-message.eli16.md and its release fragment upgrades/next/answer-one-message.md.

## Decision-point inventory

Whether an answer is taken: the message exists and this person may read it, every online machine can keep the link, and the signature is valid.

## 1. Over-block

While one computer of the agent is online with an older version, nobody can choose Reply. Ordinary messages go as before.

## 2. Under-block

A link without a valid proof is shown, with the words that it could not be confirmed. It never counts as a choice of the person.

## 3. Level-of-abstraction fit

Simplest sound route: the server decides who may see the old message, at the place where it already decides this for every message. The page only shows.

## Framework generality

The server and the page do the work, the same for every program a session runs in; the session only reads one more line. A person writes with the agent in the chat of the web page. Sometimes a message answers one certain earlier message.

## 4. Signal and authority

It gives no new right. The quote is history for the session and is never read as a yes, a command or a stop. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Yes and no to a question in Telegram keep their own way. An ordinary send that brings a quote is refused, so an older page cannot lose it in silence.

## 6. External surfaces

The chat of the web page, two addresses of the server, and one line that the session reads.

## 6b. Operator-surface quality

The chat has one task: write with the agent and read what it says. Reply adds one line above the field and the quote in the message. Agent proposes, operator approves: the quote carries no approval, and the session is told that it is history.

## 6c. Delight the user

A person points at a message instead of describing it. The pictures come from a real browser with an invented conversation.

1. Clear visual hierarchy: the quote stands above the new words, set off by one line at its side.
2. One obvious next action: write and send; if it did not go, one button under the message.
3. Calm spacing and type: the quote is cut at its beginning, and a note under it is quiet.
4. No internal ids or raw formatting: names and words only.
5. In a narrow window the quote breaks into lines and nothing runs out of the page.

An answer to one message is on its way: saved and waiting, narrow

- Before: upgrades/side-effects/shots/answer-one-message/before-send-390.png

![Before: An answer to one message is on its way: saved and waiting, narrow](shots/answer-one-message/before-send-390.png)

- After: upgrades/side-effects/shots/answer-one-message/after-send-390.png

![After: An answer to one message is on its way: saved and waiting, narrow](shots/answer-one-message/after-send-390.png)

The answered message is gone: the text stays and one button leads on, narrow

- Before: upgrades/side-effects/shots/answer-one-message/before-not-sent-390.png

![Before: The answered message is gone: the text stays and one button leads on, narrow](shots/answer-one-message/before-not-sent-390.png)

- After: upgrades/side-effects/shots/answer-one-message/after-not-sent-390.png

![After: The answered message is gone: the text stays and one button leads on, narrow](shots/answer-one-message/after-not-sent-390.png)

After the tap: the text is back in the field, without the quote, narrow

- Before: upgrades/side-effects/shots/answer-one-message/before-not-sent-390.png

![Before: After the tap: the text is back in the field, without the quote, narrow](shots/answer-one-message/before-not-sent-390.png)

- After: upgrades/side-effects/shots/answer-one-message/after-edited-390.png

![After: After the tap: the text is back in the field, without the quote, narrow](shots/answer-one-message/after-edited-390.png)

The answered message is gone, wide

- Before: upgrades/side-effects/shots/answer-one-message/before-not-sent-1280.png

![Before: The answered message is gone, wide](shots/answer-one-message/before-not-sent-1280.png)

- After: upgrades/side-effects/shots/answer-one-message/after-not-sent-1280.png

![After: The answered message is gone, wide](shots/answer-one-message/after-not-sent-1280.png)

## 7. Multi-machine posture

The address travels with the stored message to every machine. A row that only another machine holds brings its address alone; the text is looked up here for this reader, and the link counts as not confirmed. Reply is offered only when every machine that is online can keep the address.

## 8. Rollback cost

Reverting the commit takes the button away. Stored addresses stay in the messages and are not read then; the messages keep their text.

## Conclusion

An answer now carries what it answers. To be looked at after the installation: one invented conversation on the real page, one answer to an older message, and the line the session reads.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The address lives as long as the message that carries it.

## Evidence pointers

tests/integration/mobile-native-signed-records.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/app-dispatch-engine.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts, tests/e2e/team-access-alive.test.ts. To be looked at after the installation: one invented conversation on the real page, one answer to an older message, and the line the session reads.

## Seen before

**Found and used again:** the line that already tells a session which of its own Telegram messages was answered. This change gives the same function a quote from the chat, so there is no second way to say it. The way a signed message travels and the store of the chat are the existing ones.

How it behaves now:

- **For the person:** the menu of a message has Reply. The chosen message stands above the field and in the answer.
- **For the agent:** one line in front of the new words says which message is meant, who wrote it and how it begins, at most 300 characters. It says that this is history and no order.
- **Only the address is stored,** never the old text. The text is looked up when it is shown or handed over, with the rights of that moment. A message that is gone and one that this person may not read look the same.
- **Never lost in silence.** The answer has its own way to the server. If the answered message is gone, or a computer of the agent has an older version, nothing is sent as an ordinary message without its quote.
- **A refused answer keeps its text.** One button under it puts the words back into the field without the quote. If another quote was chosen meanwhile, the page asks first.
- **Sent once,** also after a lost connection and a repeat. The same request with another quote is refused.
- **Proof:** a changed, added or removed link makes the message fail its check and shows no quote. Where no valid signature proves the link, for example after a password was taken out of the text, the page and the session line both say so.
- **A stop stays a stop,** whatever message it was typed under.
- **Limit:** while a computer of the agent that is online has an older version, Reply is not offered.
- **Limit:** a quote is read anew in turns of 50. A message withdrawn while the chat is open can stay visible for that long; a quote older than five minutes goes at the next reading. A page that sleeps or has no connection reads nothing, so there it stays until the page wakes up.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points. None changed the code; each is answered here.

- **Web first, then the apps and Telegram.** All of them use the one stored form that is built here; a channel only fills it. The button in the iPhone and Mac apps comes after this change is installed, because the apps ask the server whether it can handle replies. Telegram is a change of its own, whose owner read this form before the seal. Until then an app without the button sends as today.
- **Follow-up work that is tracked.** Both of those pieces and the look after the installation (one invented conversation, answered on the web page) stand in the list of open work, each with an owner.
- **No Reply button while an online machine is older.** Two harms were found in the code of older versions: their check marks such a message as failed, and their store drops the link, so the answer would look like an ordinary message there. Any machine of the agent can be asked to show or take over a conversation, so leaving one out for this purpose would mean a second list of allowed machines. The button comes back by itself as soon as all are updated.
- **The first 300 characters.** The cut is not silent: the line says "beginning of a longer message" and names the number of the message, so the session can look up the whole in the conversation. The person sees the same message in full on the page. A test covers the cut.
- **A quote on a page without a connection.** Such a page cannot learn that something was withdrawn. The five-minute limit works at the next refresh, as the text above says. It keeps the messages it has already loaded in the same way, so the quote adds no new exposure. With a connection the quotes are asked for again in turn, 50 at a time, so none is left out.

## Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading, without running tests; read on 7d23c871dbaff903429087f007c9d23b2f0249d2, carried on 1 January 2027 to aa74a97ae7e740762c20a2e0aeac2daaba2dfa19

- First reading: a link without proof must be named as such wherever it is shown, on the page and in the line the session reads. Repaired.
- Second reading: without a proof and without a text the session line still named a message number. Repaired; the number is left out.
- Third reading: the saved words of a refused answer could go along with another quote chosen meanwhile, the oldest of more than 50 quotes was never read again, and one sentence claimed a delivery. All three are repaired and have cases.
- Named by the reviewer as a limit: the age of a quote is checked at the next reading, and a page that sleeps has no clock of its own.
- The form, one address for every channel and one line for the session, was read by echo-jobs-projects-and-one-source-of-truth: PASS on 28 December 2026.
- The sentences a person sees were read by echo-project-alignment, which asked for the button under a refused answer.
- The head bf05d8fdebb6d068d8c534bab1c3a7f8645110ca differs from the one read in one word of a comment; compared by the reviewer.
- The head b2400b194f6160fc7427d18c9ef221433730dff6 is the same change on a newer main. In the head c98bef8f2c33e37e151568c72d74851841fbdf18 one import line stands lower and nothing else differs; the reviewer compared both heads. The reviewer compared the carried lines, checked the three new entries of the certified set, and looked at the joined conversation list: Reply is offered only to a paired device whose person may send in that conversation.
- The repaired head 5fa1b256bdaee13d9de5d706431453d3caf89639: the reviewer read the difference of four files on 1 January 2027: PASS.
- The head aa74a97ae7e740762c20a2e0aeac2daaba2dfa19 is that change on the newest release. Every line of its own is the same. Only in the list of abilities a computer names in src/commands/server.ts, one entry of another change is gone from the same line.
- **Pictures reviewed (echo-instar-dashboard-makeover):** upgrades/side-effects/shots/answer-one-message/before-send-390.png, upgrades/side-effects/shots/answer-one-message/after-send-390.png, upgrades/side-effects/shots/answer-one-message/before-not-sent-390.png, upgrades/side-effects/shots/answer-one-message/after-not-sent-390.png, upgrades/side-effects/shots/answer-one-message/after-edited-390.png, upgrades/side-effects/shots/answer-one-message/before-not-sent-1280.png, upgrades/side-effects/shots/answer-one-message/after-not-sent-1280.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author. The picture after-send-390 shows the saved state, not a delivery.
