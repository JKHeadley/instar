- **Harm:** When the owner tells the agent in a chat to take away one of their groups, the agent cannot do it. The server refuses every removal of a group that the owner made, named or put a chat into, so the owner has to open the page and delete it there.
- **Smallest change:** The agent may take such a group away if it gives one sentence of explanation. The record names the agent as the one who acted. The agent can put the same group back by its id, and whatever the owner does later counts more than both.
- **Left out on purpose:** The server cannot check that the owner really asked: the word of the agent is the only proof. No message is looked up, no second tap is asked for. The limit of 50 chats in a group stays. An ordinary removal without a sentence works as before, and an owner's group is still refused then.

# Side-Effects Review — Group: the agent can take a group away when the owner asks

**Version / slug:** `group-agent-takes-a-group-back`

**Change class:** capability — ladder: not applicable: it acts only when the owner asks the agent for it in a chat, so there is no stage to widen

## Summary of the change

One more field in the group record for the explanation, one for the way back, and one rule for which record counts: the newer of the owner's act and the agent's explained removal.

## Composition

The single member is upgrades/side-effects/agent-takes-a-group-back.md, with its plain record upgrades/side-effects/agent-takes-a-group-back.eli16.md and its release fragment upgrades/next/agent-takes-a-group-back.md.

## Decision-point inventory

A removal counts only while it is later than every act of the owner on this group and later than every chat the owner put into it. The way back is possible only for the agent's own explained removal that still stands, and only for a group whose title may be shown.

## 1. Over-block

A group that the owner deleted themselves cannot be brought back by the agent. Only the owner's Undo does that.

## 2. Under-block

After such a removal another session may make a group of the same chats without giving a reason. Only after the owner's own deletion is a reason asked for. No harm of this kind was seen.

## 3. Level-of-abstraction fit

Simplest sound route: The rule stands where all group records are read, so every page and the app see the same answer.

## Framework generality

The route and the record belong to the server. They do not depend on which model or program answers in a chat.

## 4. Signal and authority

The sentence is an explanation and not a proof of consent. No code may read it as an approval by the owner, and the record carries no mark of the owner. The agent decides when to act; its instructions bind it to the owner's own words. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The agent judges whether the owner asked. The server makes no judgment and calls no model; it compares times and ids.

## 5. Interactions

The owner's Delete group and Undo work as before. The Undo now also leaves out an explained removal of the same group, because the Undo is the later act. A chat that may not be shown is not named in any answer.

## 6. External surfaces

Who sees it: the owner, in the chat list and on the page of groups, where the heading is gone after they asked for it. No text, button or page is new.

## 7. Multi-machine posture

The record travels with the other group records. Only the computer that leads writes it. Each computer compares the times in the records, so the order in which they arrive does not matter. A computer on the version before this one does not know the field for the sentence and keeps showing the group until it is updated. It stores the record whole, so after the update the group is gone there too. If the owner deleted the group on one computer while the agent removed it on another, the owner's Undo brings it back on both.

## 8. Rollback cost

Revert the commit. The older program ignores the sentence, so a group removed in this way shows again until the owner deletes it.

## Conclusion

The change lets the agent do what the owner asks for, keeps the owner's later acts on top and has a way back. Its limit is that the agent's word is the only proof. Seven cases fail on the code before the change and pass with it.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One request writes one record. Nothing repeats by itself.

## Evidence pointers

tests/unit/chat-placements.test.ts, tests/e2e/chief-of-staff-alive.test.ts. Seven cases fail on the code before the change and pass with it.

## Seen before

- **Searched:** the earlier changes that let the owner make, rename, delete and restore groups, and the one that lets the agent make a group again after a deletion if it gives a reason.
- **Found:** the agent's removal refused every group of the owner, with no way to say why.
- **Changed:** the same route takes the same kind of sentence for a removal, and has a way back.

## Constitution check

The check was run once, on 1 January 2027 at 05:02 Pacific, against 113 standards and made four remarks. The program was not changed because of them; the answers follow.

(1) **The server takes the agent's word.** ANSWER: right, and the paper says so openly. The server cannot hear what the owner says in a chat, and a second tap would put back the very step that this change takes away. What can be lost is small and can be put back: a heading, never a chat or a message. The record names the agent, keeps its explanation and gives way to every later act of the owner. No code reads the sentence as an approval.

(2) **The limit of 50 chats in a group.** ANSWER: it was there before and this change does not touch it. Above it the record would lose its title and its chats, because the store accepts no more. No group was ever seen near it.

(3) **The sentence is required.** ANSWER: this change takes a refusal away and adds none. Until now the agent was refused in every case. The sentence is what tells a removal on the owner's word from ordinary tidying by the agent, which still must not touch a group of the owner; the store uses it to decide which record counts. Any words of eight characters or more are accepted, and nobody judges them. The same form is already used for making a group again after a deletion.

(4) **A computer on the older version still shows the group.** ANSWER: true for the time until that computer is updated. It does not know the field for the sentence, so it sees an ordinary removal, which has never counted against the owner. The mistake is then on the safe side: the group is still there. Nothing has to be repaired afterwards, because the computer stores the received record whole and reads the sentence from it once it is updated.

## Second-pass review

**Reviewer:** Constitutional Alignment and Identity, both independent of the builder.

**Verdict:** PASS on the code

Constitutional Alignment set two conditions before the code was written: the record must name the agent as the one who acted, and the agent must be able to take its own removal back. It then read the source and tried both on the built program with invented groups: removed and restored twice, with the same id, title, chats and owner mark each time; after that the owner's own deletion won, the agent could not restore it, and the owner's Undo brought the group back. It named two limits, and both stand in this paper.

Identity read who may act, whose act counts and what the record reveals. It returned one version, because the owner's Undo did nothing when the agent had removed the same group on another computer before. That was repaired with a case for both computers, and Identity passed the source as it is now.

Topic Management compared the code with the design and tried removal and way back with the real classes, also with a renamed group and a chat moved in between. After both passes only the base changed; the changed lines are the same.
The constitution check was completed on 1 January 2027 against 113 standards; its four remarks are answered in the record.
