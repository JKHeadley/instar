# A card that waits for approval shows Approve first and its question after it: side effects

**Change class:** correction — corrects: observed: a tap on an answer beside Approve ended at a typed code although the phone can decide — surface: the Work Board of the web page

Tier 1. Runtime file: dashboard/console/work-model.js, dashboard/console/work.js, dashboard/console/console.css. Test file: tests/unit/console-work-brief.test.ts, tests/unit/console-work-model.test.ts.

- **Harm removed.** On such a card the answer buttons stood beside Approve. The server offers the phone only for the step a card waits for, which is the approval. So a person who tapped an answer was asked for a typed code, although the same person can decide on the phone with Face ID. Seen on 1 January 2027 in a trial walk with an invented card, which stopped there.
- **Smallest change.** One condition in the list of buttons and one line of text. The special layout for a card with both, a link and its style are gone.
- **Left out on purpose.** A question on a card that is on hold can still be answered on the page and is not offered on the phone yet; that is a change of its own, ordered on 1 January 2027, with its way named by 4 January. The rule of the server stays: an answer never counts as the approval.
- **Over-block and under-block.** A person who wants to answer before approving cannot do it with a button any more. The chat of the card is open for it.
- **Failure.** If the card has no question, nothing changes. If the question has no text, no line is shown.
- **Does the server wait?** Nothing is added to a request: the page decides from the card it already holds. No server call, no model.
- **Layer and authority.** It gives no new right and takes none away. An answer never counts as an approval; that rule and its test in the server are untouched. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page reads the card from the machine it is connected to, as before. No state is stored and nothing is sent between machines.
- **External surfaces.** The Work Board of the web page: the tile and the opened card.
- **Rollback.** Reverting the commit brings the answers back beside Approve. No stored data changes.
- LIVE: on with the installation

## Seen before

**Searched before building:** the earlier change that put the question of a card next to its answer buttons, the list of states for which the server offers the phone, and the tests of both. **Found and used again:** the one function that lists the buttons of a card. The tile, the opened card and the request to the phone all ask it, so one condition is enough for all three.

How it behaves now:

- **A card that waits for approval and has a question** shows Approve. Under it stands "After you approve, this question follows:" with the question. If the question is already the title or the request of the card, the line says "You can answer this after you approve."
- **After the approval** the same card waits for the answer. It shows the answers, and the phone is offered for them like for every card that waits for an answer.
- **The agent's own work that nobody has approved yet** follows the same rule. There a person can no longer answer first and approve later; the person approves, or writes in the chat of the card. Its approval is not offered on the phone, as before.
- **A card only the phone can approve** has no Approve on this page and gets no such line.
- **Limit:** a question on a card that is on hold keeps its answer buttons here, without the offer of the phone.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 1 January 2027, against 113 standards. The run named four points. None changed the code; each is answered here.

- **An answer before the approval is no longer offered.** Kept, because of a harm that was really seen: on 1 January 2027 a trial walk with an invented card stopped at a typed code, after a tap on an answer that stood beside Approve. The question stays readable before the approval, so it can still help the person to decide, and the chat of the card is open for words of any kind.
- **A question on a card that is on hold.** This change does not touch it, and the limit is named above. The same rule for that card is ordered as a change of its own; its owner names the way by 4 January 2027.
- **Both steps on the phone.** The pictures now also show the same card after its approval. That the phone is offered for the approval and then for the answer is held by an existing test of the real server route, which this change leaves as it is. For the agent's own work that nobody has approved yet, the approval is not offered on the phone, as before. The step with a face or a fingerprint belongs to the app and is not changed here.
- **The look after the installation.** It stands in the list of owed looks with its owner: one invented card, first approved, then answered, with the phone offered each time.

## Framework generality

Only the web page changes, so it is the same for every program a session runs in. A card on the Work Board can wait for the approval of a person and have a question for that person at the same time.
