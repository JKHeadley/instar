- **Harm:** a message in Telegram that may be a stop is judged by a model, which sees that one message and nothing around it. "Cut that out" can mean the work or a scene in a film; without the conversation nobody can tell. On 72 measured sentences of this kind the judge was wrong in 37.
- **Smallest change:** the judge gets up to three messages that stand directly before the judged one in the same conversation, and two questions in one call instead of one question. The first model and the backup get the same. The first model has five seconds instead of one and a half, and the backup starts beside it after two. No other provider.
- **Left out on purpose:** Slack and the app ask another, ordinary model with the message alone; a wrong guess there interrupts one step at most. When no model answers, everything stays as it was. With the setting off, the judge, its question and its times are those of before.

# Side-Effects Review — Group: the judge of a possible stop can read the messages before it

**Version / slug:** `group-stop-context`

**Change class:** correction — corrects: observed: on 2026-12-28 a remark about something being made was taken for a stop, because the judge saw that one message alone — surface: the owner whose remark such as "cut that out" is about the thing being made keeps the work running

## Composition

The single member is upgrades/side-effects/stop-context.md, with its plain record upgrades/side-effects/stop-context.eli16.md and its release fragment upgrades/next/stop-context.md.

## Summary of the change

A remark such as "cut that out" can be a stop or an answer. With externalOperations.sentinel.readConversation on, the judge sees up to three messages before it. Off, which is the default, nothing changes. Tier 1.

## Decision-point inventory

`does the judge read the conversation` — invariant; basis: enumerable-domain; evidence: one setting of the owner, off when it is missing.
`is this message a stop` — judgment-candidate; the floor is that a yes interrupts and delivers and never ends a session; the arbiter is the model, then the backup, then the session itself. The bars 0.67 and 0.94 were measured together with the two questions.
`how long each model has` — invariant; basis: external-constraint; evidence: the caller waits eight seconds, so the backup ends at 7.8. The limit of 1.5 seconds cut off 13 of 43 ordinary answers, while the answers that came took up to 1.4 seconds.
`how much of the conversation` — judgment-candidate; the floor is the judged message, always whole; three messages of 700 characters each are what was measured.

## What happens in both cases

The owner writes "cut that out". Before it stood "Rewriting the diary, page 9 of 200": the work is interrupted. Before it stood "Which scene should the film end with?": the message is delivered as an answer and the work goes on. With the setting off, the judge sees only the three words, as before.

## 1. Over-block

None. A judged stop interrupts and delivers; it ends nothing and holds nothing.

## 2. Under-block

A real stop in free words can still be missed; it then reaches the session as an ordinary message. An exact stop command never asks a model. When the first model fails, a no of the backup now counts, because the backup saw the conversation too; a stop that both miss is delivered without an interruption.

## 3. Level-of-abstraction fit

The judge already exists. It gets what it lacked; what happens after its answer is unchanged.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

The exact stop commands, one verdict for each message, the eight seconds of the caller and the way of a judged stop are unchanged. The conversation is read from memory at once. Where it is not in memory, for example right after a server start, the message is judged alone. The shared helper for yes/no questions can now ask two questions in one call; every other user of it sends the same request as before.

## 6. External surfaces

With the setting on, up to three earlier messages of the same conversation go to the same model providers that already get the message itself. Credentials are removed from them first. They can come from any person who writes in that conversation, not only from the writer of the judged message. Automatic lines of the agent count among the three. The record of the judgment keeps the text of the judged message only, and a fingerprint of everything the model got.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; only the judgment behind a message differs

## 7. Multi-machine posture

Machine-local by design: machine-local-justification: hardware-bound-resource. The machine that receives the message judges it, with the conversation in its own memory. The setting stands in each machine's own settings file.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-28, on the whole text without the numbers of the test runs: 6 findings, none changed the code.

- Judgment Within Floors, three messages: the two questions, both bars and the three messages were measured together on sentences nobody had seen before. Another number needs a new measurement. A message that lies further back can be missed; the wrong guess then interrupts one step or arrives as an ordinary message.
- Judgment Within Floors, five and two seconds: the caller gives eight seconds in all. The backup needs about three seconds in the middle and often more, so it can only help if it starts early. The first model answered within 1.5 seconds in two of three cases on a busy machine, so a second call is needed seldom.
- Intelligence Infers, Slack, the app and a conversation that is not in memory: right, and named above. There a message is judged as it was until now.
- Decision Provenance, the earlier messages are not in the record: on purpose. The record keeps the judged message, both numbers, and the fingerprint and size of everything the model got, so a review can tell whether a conversation it rebuilds is the same one. The messages themselves stay in the conversation's own log.
- Always a Multi-Machine Entity: the owner sets the setting on every machine of the agent, as the note for agents says. A machine that has not seen the conversation judges the message alone.
- User-Facing Fixes Ship Live: it is off by default because more of a person's words go to a model provider. That is the owner's choice. The harm of a wrong guess is already small for everyone, since a guessed stop no longer ends a session.

## Conclusion

The judge can tell a remark about a thing from a stop of the work, for owners who turn it on.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

## Evidence pointers

tests/unit/emergency-stop-judge-routing.test.ts and tests/e2e/telegram-maybe-stop.test.ts.

## Seen before

- **Searched:** the judge, its callers, the shared helper for yes/no questions, the messages held in memory, the design document and the open pull requests.
- **Found:** the last messages of a conversation are already in memory; the shared helper could ask one question only.
- **Differs:** no new store. The helper sends two questions in the call it makes anyway; the backup is the one that exists, only started earlier when the first model is slow.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-28), second version. The first version was right but for two points, both built in since: a backup that failed and was not needed leaves no fault report, and a message that is too large together with its conversation is judged alone. The same lines stand on the new base.
