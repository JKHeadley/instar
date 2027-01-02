# Needs You no longer repeats a document question you already answered: side effects

**Change class:** correction — corrects: observed: a second computer listed document questions that were already answered on the phone — surface: Needs You

Tier 1. Runtime file: src/documents/service.ts, src/documents/store.ts. Test file: one changed test file, tests/integration/documents-decisions.test.ts (one changed case, five new cases, one more check in an existing case).

- **Harm removed.** After another computer took over, Needs You listed document questions that had already been answered on the phone. There was nothing left to do in them.
- **Smallest change.** When the waiting list is built, leave a document out while an answer to exactly this question and the newest version is still being checked.
- **Left out on purpose.** The document page keeps its note and its Approve and Decline buttons. Who may decide, the proof of an answer and the copying between computers stay as they are. Letting a second computer confirm an answer itself is separate security work.
- **Over-block and under-block.** A real question could be missing only while an answer with exactly its question and version waits to be checked. The document page shows that state and keeps the buttons, and the agent is told that an unconfirmed answer is waiting.
- **Failure.** If the waiting answer is refused or removed, the question is listed on the next read. If the computer paired with the phone is away for long, the answer stays unconfirmed: the question is not repeated, and the document page and the agent note keep saying so.
- **Does the server wait?** No. The list reads rows that are already in memory. No network call and no timer is added.
- **Layer and authority.** No decision changes. Leaving the question out is never read as an approval and authorizes no work. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer paired with the phone confirms an answer, as before. Every other computer now leaves the same question out while it holds the copied answer. Nothing new is stored or sent between computers. A computer that has not received the answer still asks.
- **External surfaces.** GET /docs/decisions/waiting returns fewer documents. Its readers are the Needs You list and the documents page of the dashboard. GET /docs/<id>/decision is unchanged and keeps reporting confirmingElsewhere. Team posture: the list is the owner’s. It is private by default, and sharing a document does not change who is asked: only the owner can answer, and team members see no more and no less than before.
- **Rollback.** Reverting the commit lists the questions again. Nothing was stored.
- LIVE: on with the installation

## Seen before

- **Searched:** The document decision service, its design page, and the readers of the waiting list.
- **Found:** The design kept the question on the other computers on purpose, so that a forged answer could not clear it.
- **Difference:** Only rows still waiting for their check count, the document keeps its buttons and its note, and a refused answer lists the question again.

## Constitution check

One completed run on 1 January 2027, four points. Nothing in the program changed after it; the answers were added to the text.

- **Verify the State, Not Its Symbol:** a held answer is not proof, and the change does not use it as one: nothing is approved and no work is authorized. Kept. The row was signed by one of the agent's own paired computers. If the phone's signature turns out wrong, the question is listed again; a test case covers it.
- **Judgment Within Floors** and **Close the Loop:** an answer that can never be confirmed keeps the question off the list. Kept. The harm that was seen is the opposite one: the owner was asked again after answering. The open state stays on the document page and in the agent's note, so the agent follows it up and can ask anew. Now in the text.
- **An Instar Agent Always Serves a Team:** right, the text did not say who sees the list. Now in the text under external surfaces.

## Framework generality

The rule stands in the document service and is the same for every agent framework and every app.
