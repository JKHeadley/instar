The recorder that notes what the operator decides shares one daily budget with the agent's own messages. Counted on 25 December 2026 in one long conversation: for about 128 messages of the operator since 14 December, about two of three, the recorder never started.
The operator's own messages now neither use that budget nor are skipped to save quota, and a record of them leaves the list only when a newer word replaces or withdraws it. The full recovery text stays near 40,000 characters: what does not fit whole is one line each.
Left out: the older messages that were never recorded; a choice between lasting wishes and finished orders; any new setting; the size of the short text.

# The recorder takes the operator's messages first and keeps them

**Change class:** correction — corrects: observed: on 25 December 2026, in one long conversation, the recorder of decisions had not started for about 128 messages of the operator since 14 December, about two of three — surface: the record of decisions and the text an agent receives after a compaction

## Summary of the change

Tier 1. In TopicIntentCapture.ts a message labelled as the operator's own no longer asks the shared daily token budget and is not shed under quota pressure. In anchorLedger.ts `selectLiveSet` keeps an entry that is bound to a message of the operator, whatever its age. In standingPacket.ts the full text stays near 40,000 characters: the framing and the newest three messages stay whole whatever the size, others stay whole in the existing order of priority, the rest become one line each with number, time, status and first words, and lines beyond 10,000 characters are counted.

## Decision-point inventory

Two existing brakes no longer apply to the operator's own messages. One existing choice, what leaves the list by age, no longer applies to them either. No new decision point.

## 1. Over-block

Less is blocked than before. Messages of the agent and of other people meet the same brakes as before.

## 1b. Simplest robust route

Two conditions and one bound. A separate budget for the operator's messages was considered and left out: the operator writes few messages in a day, and the limit of 30 a minute still holds.

## 2. Under-block

- For 24 messages the recorder started and noted nothing. This change does not alter what it notes.
- Messages that were never recorded stay unrecorded. A single silent run over them is a later step.
- The short text keeps its 6,000 characters. In the trial this change alone brought none of the nine decisions still missing after S1287 into it.

## 3. Level-of-abstraction fit

Each condition stands where the brake or the age rule already stood.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the change decides what is recorded and shown. It gives no record more authority; status and confirmation are unchanged.

## 4b. Judgment-point check

No judgment by a model or a word list is added. The operator's message is the one the stored corpus already labels "operator".

## 5. Interactions

- S1287 lies under this change and edits the same text builder.
- Because the operator's entries never leave by age, they can fill the room of the live list. Once they fill its 3,000 tokens, no entry without the operator's words is live in that conversation; those are counted as archived and stay in the store and on its page.
- A decision whose message may hold pasted text is not bound to the operator and can still leave by age, as before.
- A person who is not the operator, a forwarded text and an agent message are not labelled "operator" and stay under the budget.

## 6. External surfaces

None. The page that shows the stored list marks more entries as live.

## 6b. Operator-surface quality

Not touched.

## 6c. Delight the user

What the operator decides is noted also on a busy day.

## 7. Multi-machine posture

Each machine records the messages it receives and builds its own text, as before.

## 8. Rollback cost

Revert the commit. Records written in the meantime stay and are right.

## Self-action

None is added. A recorder call happens once per message of the operator, as intended before.

## Seen before

- **Searched:** the history of TopicIntentCapture.ts, layerCadence.ts and anchorLedger.ts, on 2026-12-25
- **Found:** S1287 of 2026-12-25, which gives the operator's words the room of entries without words
- **Differs:** S1287 orders what is there. It cannot show a decision that was never recorded

## Evidence pointers

- The operator's messages since 14 December in one conversation were compared with the recorder's call log. For 128 no call started within eight seconds, 5 are a bare acknowledgement, and for 24 a call started without a record. The comparison finds about four of five of the recorded ones, and about 4 of 100 by chance, so 128 is approximate.
- The counters of that conversation since its start: 1,352 turns put off by the budget, 270 skipped to save quota, none by the limit per minute. These count everybody's turns.
- Built from copies of the real stores of three conversations: without the bound the full text of the largest one grew from about 32,700 to about 76,000 characters; with it, it has 39,718. In a second conversation one old decision came back into the short text and six newer messages left it, none of them on its measured list of 11 decisions.
- 49 test files that name the changed modules passed on a second machine, joined with main: 356 unit, 69 integration and 58 end-to-end cases, none skipped.
The old program with the new cases fails exactly five: four for the harms described here, and one existing case whose expected wording this change alters.
The type-check is green on the final version joined with main.
- Not proven yet: new records on a live server after the install.

## Constitutional review

Checked on the final draft; four points. The third and the fourth were taken up after the check. The reviewer's three points about the shortened lines came in after it as well (see the second-pass review).

- "Judgment Within Floors: the limit per minute can still skip a message of the operator." True, and left. The limit of 30 a minute protects against a runaway, and its counter stands at 0 in this conversation, against 1,352 for the budget and 270 for saving quota. A second limit for the operator would answer a fault never seen.
- "Never Silently Cut the Data a Decision Depends On: 40,000, 10,000 and 70 characters are not derived." 40,000 characters are about 10,000 tokens, the size the owner of this work set for one reading after a compaction. Nothing is cut out of the store: a shortened message has its number, time, status and first words, and the oldest beyond that are counted. The line names the address that returns the whole message by its time; that was tried on the live server. The framing and the newest three messages always stay whole.
- "Verify the State, Not Its Symbol: a list limited to 500 does not hold every message number." Right. The text now says that it lists the newest 500.
- "Bug-Fix Evidence Bar: the release note calls it corrected while a message can still be skipped by the limit per minute." Right. The release note now names that limit. New records on a live server are measured after the install; the note does not claim them.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added; one call per message of the operator, at most 30 a minute.

## Second-pass review

**Reviewer:** Ladder Operations

Read as the one non-author: the whole change, then the whole difference to the final version. Result: PASS on the code of the final version, after three points of the first reading had been taken up.

- The address on a shortened line did not return the whole message. The line now carries the time, and the address that returns it by that time.
- A shortened decision lost its type and status, and references to it said "quoted above". Both are corrected, and the verifier accepts exactly the two new fixed texts.
- One long message could have turned the operator's newest message into one line. The framing and the newest three messages now stay whole whatever the size.

Only a message stored with the label "operator" gets past the budget; relayed, forwarded, imported and unresolved senders do not, and if the store cannot be read the budget applies. By number no message can vanish: whole, one line and counted add up. One note that holds nothing: in a conversation outside Telegram the named address will probably not answer; a text over 40,000 characters is rare there. The reviewer ran no test.
