# iPhone notifications of new replies lie in one pile per chat: side effects

**Change class:** capability — ladder: not applicable: one value of a message that is sent today anyway changes, it switches nothing on, and a revert takes it away

Tier 1. Runtime file: src/core/MobilePush.ts. Test file: tests/unit/mobile-push.test.ts, tests/unit/mobile-push-fcm.test.ts.

- **Harm removed.** Every notification of an agent carries the same group, the name of the agent. The iPhone therefore puts them all in one pile. A person with several chats cannot see from the pile in which chat something is new.
- **Smallest change.** One value of the message to Apple. For a new reply it is a hash of agent and conversation. For every other kind it stays the name of the agent.
- **Left out on purpose.** Number, words, time, sound and badge of the notifications, and who gets them. Android builds its notifications in the app, so nothing changes there.
- **Over-block and under-block.** A person with very many chats sees more piles than before. Each pile stands for a chat with something new.
- **Failure.** The value is made from fields that are already in the message. Without a conversation it is the name of the agent, as before.
- **Does the server wait?** No. One short calculation for each reply, no question to another computer and no model.
- **Layer and authority.** No change. A reply goes only to phones whose person may use the conversation, checked before each sending as before. The group gives nobody access and is shown to nobody. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The same agent and chat give the same group on every computer of the agent. A phone that is paired with two computers has one pile for a chat, not two.
- **External surfaces.** Notifications on the iPhone. The message to Apple already carries the numbers of agent, phone and conversation, so that the app can open the right chat; nothing is added to that. The group holds no chat number, title or address in plain. It links the replies of one chat on purpose, and as a hash without a secret it is not meant to be confidential.
- **Rollback.** Revert the commit. New notifications then go into one pile again; those already on a phone keep their pile.
- LIVE: on with the installation

## Seen before

- **Searched:** the service that sends notifications, its design paper, the code of the iPhone app and the part of it that shows a notification.
- **Found:** the Mac app already groups by chat by itself. The iPhone app sets no group of its own, so the value of the server counts.
- **Used again:** the conversation number that the notification already carries. No new number is made or stored.
- **Honest limit:** the piles are shown on an iPhone simulator, with the finished message to Apple. They have not been seen on a real iPhone: the project has no test phone.
- **Also a limit:** when several things arrive within two minutes, the phone gets one notification for all of them. That one lies in the pile of the agent, because it belongs to no single chat.

## Constitution check

One completed run on the record on 28 December 2026 at 22:06 Pacific, 113 standards, three possible points, all answered here:

- **The piles are not proven on a real iPhone before it goes live (Live-User-Channel Proof Before Done):** in part right. The finished message to Apple is shown on an iPhone simulator before this change is sealed, and without two piles there it is not sealed. It has not been seen on a real iPhone, because the project has no test phone. The record says so.
- **A look on a real iPhone was put off (No Deferrals):** it is no longer promised, because no test phone exists. What is checked after the installation is on the server: that Apple accepts these notifications as before. The session that wrote the change makes that check, and it stands in the list of looks kept outside the session.
- **Several replies within two minutes give one notification (Judgment Within Floors):** that rule was there before and is not touched. It protects a person from a row of buzzes. No reply is lost: the one notification says how many there are.

## Framework generality

No framework difference. The notification does not know whether claude-code, codex-cli, gemini-cli or another framework wrote the reply.
