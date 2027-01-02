# Reply to one message in an Instar chat, and the agent sees which one is meant: side effects

**Change class:** capability — ladder: not applicable: a person can answer one certain message in an Instar chat and the agent reads which one is meant, the person alone picks it, no rollout switch, no model decides, and an ordinary message works as before

Tier 1. Runtime file: src/core/quotedReply.ts, src/core/appInboundDispatch.ts, src/core/AppConversationStore.ts, src/core/AppRecordSignatures.ts, src/server/mobileConversationRoutes.ts, src/server/mobilePairingRoutes.ts, src/server/chatPlacementServer.ts, dashboard/console/chats.js, dashboard/console/outbox-runner.js. Test file: tests/integration/mobile-native-signed-records.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/app-dispatch-engine.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts, tests/e2e/team-access-alive.test.ts.

- **Harm removed.** The button Reply was built in the web page but never shown, because no server offered it. A person who wanted to answer an older message had to describe it, and the agent had to guess.
- **Smallest change.** One way to send, one stored address and one line for the session. The page part was built already and is switched on. The exact stop words moved unchanged into one small file without imports, so that the check of a stored signature can use them alone.
- **Left out on purpose.** No reactions, no forwarding, no part of a message. The iPhone and Mac apps get their button later and send as today until then. Telegram uses the same form in a change of its own.
- **Over-block and under-block.** While one computer of the agent is online with an older version, nobody can choose Reply; ordinary messages go as before. A link without a valid proof is shown as not confirmed and never counts as a choice of the person.
- **Failure.** If the quote cannot be read, the page says that the original message is unavailable. If the answer cannot be sent, the text stays saved with its reason and a button.
- **Does the server wait?** A send without a quote takes the way it takes today. With a quote the server reads one more stored message. The page asks for up to 50 quotes at once, at most every 30 seconds once all are known. No model is asked.
- **Layer and authority.** It gives no new right. The quote is history for the session and is never read as a yes, a command or a stop. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The address travels with the stored message to every machine. A row that only another machine holds brings its address alone; the text is looked up here for this reader, and the link counts as not confirmed. Reply is offered only when every machine that is online can keep the address.
- **External surfaces.** The chat of the web page, two addresses of the server, and one line that the session reads.
- **Rollback.** Reverting the commit takes the button away. Stored addresses stay in the messages and are not read then; the messages keep their text.
- LIVE: on with the installation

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

## Framework generality

The server and the page do the work, the same for every program a session runs in; the session only reads one more line. A person writes with the agent in the chat of the web page. Sometimes a message answers one certain earlier message.
