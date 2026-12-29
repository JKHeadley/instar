- **Harm:** Every notification of an agent carries the same group, the name of the agent. The iPhone therefore puts them all in one pile. A person with several chats cannot see from the pile in which chat something is new.
- **Smallest change:** one value of the message to Apple. For a new reply it is a hash of agent and conversation. For every other kind it stays the name of the agent.
- **Left out on purpose:** number, words, time, sound and badge of the notifications, and who gets them. Android builds its notifications in the app, so nothing changes there.

# Side-Effects Review — Group: iPhone notifications of new replies lie in one pile per chat

**Version / slug:** `group-iphone-replies-lie-in-one-pile-per-chat`

**Change class:** capability — ladder: not applicable: one value of a message that is sent today anyway changes, it switches nothing on, and a revert takes it away

## Summary of the change

MobilePush.ts: pileOf gives the group of a notification, one per chat for a reply and one per agent for everything else. The design paper of the notifications and its plain overview say so.

## Composition

The single member is upgrades/side-effects/iphone-replies-lie-in-one-pile-per-chat.md, with its plain record upgrades/side-effects/iphone-replies-lie-in-one-pile-per-chat.eli16.md and its release fragment upgrades/next/iphone-replies-lie-in-one-pile-per-chat.md.

## Decision-point inventory

None. The kind of the notification and the number of the chat decide.

## 1. Over-block

Nothing is refused.

## 2. Under-block

A notification that folds several things together says in no pile of its own which chats it stands for, as before.

## 3. Level-of-abstraction fit

Simplest sound route: the place where the message to Apple is put together, because it already knows the kind and the chat.

## Framework generality

No framework difference. The notification does not know whether claude-code, codex-cli, gemini-cli or another framework wrote the reply.

## 4. Signal and authority

No change. A reply goes only to phones whose person may use the conversation, checked before each sending as before. The group gives nobody access and is shown to nobody. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment of a model is involved.

## 5. Interactions

The two-minute fold and the limits per phone are untouched: they count and wait as before, and only the finished message carries another group.

## 6. External surfaces

Notifications on the iPhone. The message to Apple already carries the numbers of agent, phone and conversation, so that the app can open the right chat; nothing is added to that. The group holds no chat number, title or address in plain. It links the replies of one chat on purpose, and as a hash without a secret it is not meant to be confidential.

## 7. Multi-machine posture

The same agent and chat give the same group on every computer of the agent. A phone that is paired with two computers has one pile for a chat, not two.

## 8. Rollback cost

Revert the commit. New notifications then go into one pile again; those already on a phone keep their pile.

## Conclusion

The piles on the iPhone show in which chats something is new. To be looked at after the installation: the project checks on the server that Apple accepts the notifications of new replies as before.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, no timer and no extra sending.

## Evidence pointers

tests/unit/mobile-push.test.ts, tests/unit/mobile-push-fcm.test.ts. To be looked at after the installation: the project checks on the server that Apple accepts the notifications of new replies as before.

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

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the full difference on 28 December 2026, and the later difference again.

**Verdict:** PASS

1. The first draft put the number of the phone into the group. A phone that is paired with two computers would have shown two piles for one chat. The number is out, and a case holds that.
2. Agent and chat together still tell groups apart: the same chat number at another agent gives another pile.
3. Who receives a notification is checked as before, and the part of the message that opens the chat is unchanged.
4. The paper says plainly what a hash can and cannot do: no chat number, title or address stands in the group, but it is not meant to be confidential.
5. The reader ran no test and did not look at a phone.
