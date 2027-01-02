- **Harm:** After another computer took over, Needs You listed document questions that had already been answered on the phone. There was nothing left to do in them.
- **Smallest change:** When the waiting list is built, leave a document out while an answer to exactly this question and the newest version is still being checked.
- **Left out on purpose:** The document page keeps its note and its Approve and Decline buttons. Who may decide, the proof of an answer and the copying between computers stay as they are. Letting a second computer confirm an answer itself is separate security work.

# Side-Effects Review — Group: needs You no longer repeats a document question you already answered

**Version / slug:** `group-answered-documents-stay-off-your-list`

**Change class:** correction — corrects: observed: a second computer listed document questions that were already answered on the phone — surface: Needs You

## Summary of the change

DocumentService.waitingOnOwner skips a document when a held decision row answers the same question for the newest version and still waits for its origin check. DocumentStore.heldDecisionsOf takes the reasons it should look for; its default is unchanged.

## Composition

The single member is upgrades/side-effects/answered-documents-stay-off-your-list.md, with its plain record upgrades/side-effects/answered-documents-stay-off-your-list.eli16.md and its release fragment upgrades/next/answered-documents-stay-off-your-list.md.

## Decision-point inventory

- Leave the question out while its answer is being checked: invariant. basis: enumerable-domain; evidence: the comparison of question, version and the stored reason of the held row has a fixed set of values. Crossed answers and restored rows are excluded by name.

## 1. Over-block

A question whose waiting answer can never be confirmed stays off the list as long as that answer is held. It was given on the phone and accepted by the computer paired with it, so the owner has nothing left to do. The document page shows it, and the agent reads in its list of documents that the answer is unconfirmed; it can ask a new question, which is listed at once.

## 2. Under-block

A computer that has not yet received the answer lists the question until the copy arrives. An answer restored from a backup does not take a question off the list.

## 3. Level-of-abstraction fit

Simplest sound route: The waiting list is built in one function with two readers. The rule stands there, so both agree, and no reader needs its own.

## Framework generality

The rule stands in the document service and is the same for every agent framework and every app.

## 4. Signal and authority

No decision changes. Leaving the question out is never read as an approval and authorizes no work. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

decisionView still says that the owner has not been confirmed, and the note for the agent is unchanged. The check for a waiting answer on the document page keeps its wider rule, which also counts restored rows.

## 6. External surfaces

GET /docs/decisions/waiting returns fewer documents. Its readers are the Needs You list and the documents page of the dashboard. GET /docs/<id>/decision is unchanged and keeps reporting confirmingElsewhere. Team posture: the list is the owner’s. It is private by default, and sharing a document does not change who is asked: only the owner can answer, and team members see no more and no less than before.

## 7. Multi-machine posture

Only the computer paired with the phone confirms an answer, as before. Every other computer now leaves the same question out while it holds the copied answer. Nothing new is stored or sent between computers. A computer that has not received the answer still asks.

## 8. Rollback cost

Reverting the commit lists the questions again. Nothing was stored.

## Conclusion

A second computer stops repeating an answered question without treating the answer as an approval. Without the change, a computer that only holds the answer lists the question again right after the phone has answered.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added. Each read compares the current rows.

## Evidence pointers

one changed test file, tests/integration/documents-decisions.test.ts (one changed case, five new cases, one more check in an existing case). Without the change, a computer that only holds the answer lists the question again right after the phone has answered.

## Seen before

- **Searched:** The document decision service, its design page, and the readers of the waiting list.
- **Found:** The design kept the question on the other computers on purpose, so that a forged answer could not clear it.
- **Difference:** Only rows still waiting for their check count, the document keeps its buttons and its note, and a refused answer lists the question again.

## Constitution check

One completed run on 1 January 2027, four points. Nothing in the program changed after it; the answers were added to the text.

- **Verify the State, Not Its Symbol:** a held answer is not proof, and the change does not use it as one: nothing is approved and no work is authorized. Kept. The row was signed by one of the agent's own paired computers. If the phone's signature turns out wrong, the question is listed again; a test case covers it.
- **Judgment Within Floors** and **Close the Loop:** an answer that can never be confirmed keeps the question off the list. Kept. The harm that was seen is the opposite one: the owner was asked again after answering. The open state stays on the document page and in the agent's note, so the agent follows it up and can ask anew. Now in the text.
- **An Instar Agent Always Serves a Team:** right, the text did not say who sees the list. Now in the text under external surfaces.

## Second-pass review

**Reviewer:** echo-identity-and-security-levels, not the author
**Verdict:** PASS on 1 January 2027 on head 2c5df23daf41a226e7c437cb629344ce7440e126 (message 5896b10e).

- Only an answer to exactly this question and version that is still being checked leaves the question out.
- An answer restored from a backup and two answers that crossed stay listed. Both came out of the first reading and have a case each.
- The cases for a new version cover both verdicts. Nothing grants an approval.
- The reviewer did not run the tests.
