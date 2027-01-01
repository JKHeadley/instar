# The agent can take a group away when the owner asks: side effects

**Change class:** capability — ladder: not applicable: it acts only when the owner asks the agent for it in a chat, so there is no stage to widen

Tier 1. Runtime file: src/core/ChatPlacements.ts, src/core/ChiefOfStaffStore.ts, src/server/routes.ts, src/data/awareness/chat-placements.md. Test file: tests/unit/chat-placements.test.ts, tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** When the owner tells the agent in a chat to take away one of their groups, the agent cannot do it. The server refuses every removal of a group that the owner made, named or put a chat into, so the owner has to open the page and delete it there.
- **Smallest change.** The agent may take such a group away if it gives one sentence of explanation. The record names the agent as the one who acted. The agent can put the same group back by its id, and whatever the owner does later counts more than both.
- **Left out on purpose.** The server cannot check that the owner really asked: the word of the agent is the only proof. No message is looked up, no second tap is asked for. The limit of 50 chats in a group stays. An ordinary removal without a sentence works as before, and an owner's group is still refused then.
- **Over-block and under-block.** A group of the owner is still refused without a sentence of at least eight characters. A way back is refused when a newer group already holds one of its chats: the answer is then `chats-refused` with an empty list, and the agent takes the newer group away first.
- **Failure.** If the history cannot be read or the record cannot be saved, nothing is changed and the answer says so. A removal on the word of a mistaken agent costs the heading and the grouping until it is put back; no chat, message or access right is touched.
- **Does the server wait?** No. One short record is written by the same single writer as every other group record.
- **Layer and authority.** The sentence is an explanation and not a proof of consent. No code may read it as an approval by the owner, and the record carries no mark of the owner. The agent decides when to act; its instructions bind it to the owner's own words. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record travels with the other group records. Only the computer that leads writes it. Each computer compares the times in the records, so the order in which they arrive does not matter. A computer on the version before this one does not know the field for the sentence and keeps showing the group until it is updated. It stores the record whole, so after the update the group is gone there too. If the owner deleted the group on one computer while the agent removed it on another, the owner's Undo brings it back on both.
- **External surfaces.** Who sees it: the owner, in the chat list and on the page of groups, where the heading is gone after they asked for it. No text, button or page is new.
- **Rollback.** Revert the commit. The older program ignores the sentence, so a group removed in this way shows again until the owner deletes it.
- LIVE: on with the installation. No setting is needed. After the installation the group list of the running server is read, and nothing of the owner is removed as a test.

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

## Framework generality

The route and the record belong to the server. They do not depend on which model or program answers in a chat.
