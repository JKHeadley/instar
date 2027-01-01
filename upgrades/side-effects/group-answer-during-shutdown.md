# Side-Effects Review — An Answer Written During a Shutdown Goes Out After the Restart

**Version / slug:** `group-answer-during-shutdown`
**Change class:** correction — corrects: observed: on 1 January 2027, in a trial, one of five answers written around a server restart was refused before it was stored, and its session was told not to send it again — surface: an answer an agent writes while its server restarts reaches you after the restart

## What this change holds

Harm. An answer that an agent writes in the seconds while its server shuts down is refused before anything is stored, yet the script says it may already have been delivered and must not be sent again. So nobody sends it again. Seen in a trial; whether a person ever lost an answer this way is not known.
Smallest change. When the refusal came before the first step of this answer, the server says so in the words the script and its queue already understand: nothing was sent, try again. The queue then sends the answer once after the restart, under the same number.
Left out. No change to the script, the queue, its timers or any setting, and every other held answer is treated as before.

## Decision points

One, and it exists already: may a refused answer be tried again? Until now the reason "the sender is no longer registered" always meant no. Now it means yes when the sending part is there and lists no operation of this reply, its outcome is "held", and nothing was delivered or handed over.

## Over-block and under-block

Over-block: an answer that is refused this way after a first operation stays held, even if that operation did not reach the person. This is the side where nobody gets an answer twice. Under-block: an answer that another computer was asked to send and refused keeps its held answer, because the proof holds only for the computer that answers the script.

## Failure modes

The server never comes back: the answer waits in the queue and is retired after thirty minutes, as every queued answer is. The queue cannot be written: the script says so and ends with an error, as before. The restart comes while the queue is being read: the operation is stored under the answer's own number before it is sent, so a second look finds it. Review, lead role or capacity hold the queued answer after the start: the same rules as for every other queued answer.

## Level of abstraction

The change sits where the route turns a refusal into an answer, beside the existing case "configuration cannot be read", which has the same meaning. The words are written once, where the recovery checks them, and the route uses the same value.

## Interactions

The check against repeated texts releases its reservation, and the number of the answer is not noted as delivered, so the queue's try is not taken for a repeat. After success both are noted as before. Buttons under an answer are not kept by the queue, as for every queued answer. Notices of the server itself and other routes that send are unchanged.

## External surfaces

A caller of the reply route sees status 503 instead of 409 in this one case. The script treats 503 as "queue it" in the versions in use.

## Signal vs authority

The refusal stays with the part that guards the sender. This change decides only how it is reported, and reports "nothing was sent" only from the list of operations of this very reply, not from the name of the reason.

## Self-action

`none added`: no new loop, timer or retry. The existing queue takes one more kind of entry and sends it once.

## Class-Closure Declaration

`refused-before-stored-called-uncertain`: guard, one case closes the real runtime while the route still holds the answer, queues what came back, starts again and holds that it went out exactly once (tests/e2e/telegram-origin-runtime-lifecycle.test.ts).

## Multi-machine posture

Machine-local by design: the computer that takes the answer from the script proves it for itself and keeps it in its own queue. A refusal that came from another computer carries no such proof and stays held.

## Team posture

No permission, person or conversation setting is involved. A queued answer goes only to the conversation it was written for.

## Cases that hold the limits

A first send that went out, followed by this refusal, stays held. The same reason with an operation number, an uncertain outcome and another reason keep their answer word for word. The recovery refuses the body with one field changed or one added. All in tests/integration/dedup-held-not-delivered.test.ts and tests/unit/telegram-reply-recoverable-classification.test.ts.

## Rollback cost

Take the commit back. Nothing new is stored. An answer already waiting in the queue with the new words would then count as uncertain and not be sent again by itself.

## Simplest robust route

`simplestRobustRoute`: yes. Start: an answer is refused before anything is stored and called uncertain. End state: it is called what it is, and the existing queue sends it. Two simpler ways were looked at. Letting the script try again on this reason would repeat answers of which a part is out, because the script cannot see that. Refusing requests earlier in the shutdown would only move the moment and still needs the same answer. Limits: one entry per answer, thirty minutes, no new setting.

## Seen before

- **Searched:** the ways an answer is refused, queued and recovered, and the earlier changes to them.
- **Found:** the same answer for a configuration that cannot be read, and the question to the server what became of an answer.
- **Differs:** the question finds only answers that were stored; this one never was, so its outcome stayed unknown.

## Constitutional review

One run on 1 January 2027 over the record and the change: three findings, each answered in the side-effects record; one changed the code.
- **Verify the State, Not Its Symbol** (a missing sending service was read as proof that no operation began): right, and changed. Only a service that is there and lists no operation of this answer counts as proof; a missing one leads to the careful "held" as before.
- **Judgment Within Floors** (thirty minutes for a waiting answer): the limit exists already and holds for every queued answer; this change neither sets nor moves it. The restarts it is made for take about a minute.
- **The User Experience Is the Product** (buttons are not kept by the queue): right, and as for every queued answer today. The text arrives, and a typed answer does what a button does. Before this change neither the text nor the buttons arrived.

## Second-pass review

**Reviewer:** Machine Stewardship, who wrote no line of the change, read the code on 1 January 2027: CODE PASS, holding for the same source lines. The point looked at hardest was whether a part of the answer could already be out: it cannot, because every try of one answer shares one list of operations. One wish of that reading was taken in: if the part that sends is missing altogether, the answer stays "held", because then nobody can say whether something went out. The difference was read again the same day: CODE PASS.
