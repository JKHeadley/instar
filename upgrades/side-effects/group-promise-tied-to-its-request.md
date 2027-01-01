- **Harm:** A promise was written down under the wrong request. In a reading of real replies on 30 December 2026, many ties were wrong. A wrong tie can make good proof look too old, and it can make a request look late for work that nobody promised there.
- **Smallest change:** the question that reads a reply shows which requests the last message before it was about, carries two more sentences and goes to the capable model; old replies with open requests are read once more.
- **Left out on purpose:** the reading of the messages of a person, the rules for proof, the routes, the settings and every message to people. The list of requests shown to the model is not shortened and the model is not told to leave doubtful ones out: both were measured, and both lost right ties.

# Side-Effects Review — Group: a promise is tied to the request it really belongs to

**Version / slug:** `group-promise-tied-to-its-request`

**Change class:** correction — corrects: observed: on 30 December 2026 the present way tied many promises to a request they do not belong to, in a reading of real replies — surface: the record of requests, what was promised for them and whether it is late

## Summary of the change

IntentJudges.ts marks the requests of the last message and carries the two sentences. IntentIntake.ts keeps later requests out, shows closed requests of the same reply in the second reading, and reads old replies once more at a slow pace. runtime.ts sends this one question to the capable model of one provider with a deadline. IntentRecords.ts, IntentStore.ts and types.ts keep the first verdict beside the second.

## Composition

The single member is upgrades/side-effects/promise-tied-to-its-request.md, with its plain record upgrades/side-effects/promise-tied-to-its-request.eli16.md and its release fragment upgrades/next/promise-tied-to-its-request.md.

## Decision-point inventory

Which request does a promise belong to? A model decides it, as before; the code checks that the request was shown and that the words stand in the reply. The result is a record. It sends nothing and stops nothing.

## 1. Over-block

No message and no work is refused. A right promise can stay without a tie: some right ties are no longer found. When the provider is away, a reply waits without a tie until it is back.

## 2. Under-block

Some ties are still wrong, far fewer than before. A machine with an older version can show an old tie until it is updated.

## 3. Level-of-abstraction fit

Simplest sound route: the fault lies in the question and in what it is shown, so the repair stands there and not in the review that reads the ties later. The fixed provider and the deadline are needed with it: without them the router may answer with another or a smaller model after a failure, and it was the smaller model that gave the many wrong ties. They use options the router already has.

## Framework generality

The provider is not named in the code: it is the one the router picks for this question. Each provider is asked through its subscription, once. An agent whose provider has no subscription sign-in records no promises from replies any more; the replies wait. This part is on for development agents only.

## 4. Signal and authority

No authority changes. A tie is a record and decides nothing by itself. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The same judgment is made as before, by a stronger model and with more to go on. The model is still the right judge: the earlier fixed rule joins by number only, and a reply without a number needs somebody who understands it. Its answer is checked by code and never acts on its own.

## 5. Interactions

The daily review and the list of open requests read the ties; a promise that falls away no longer moves a day there. Recorded commitments keep their link when the same words stay with the same request. All questions of this part share one daily allowance, and a reading now takes about ten times as much of it.

## 6. External surfaces

No page, route, setting or message is new. What a person sees of their requests can change, because a promise moves or falls away.

## 7. Multi-machine posture

Each machine reads only its own old replies again. The record travels with one new field, and an older version accepts it. Between two copies the one that was read again wins. A machine with an older version still takes the copy with the later time, so it can show an old tie until it is updated.

## 8. Rollback cost

Revert the commit. New replies are read the old way again. Replies already read again keep their second verdict, and the first one stays in the record.

## Conclusion

Wrong ties fall clearly, at the price of a few right ones, and the record says what was decided first. To be looked at after the installation, a recorded task of the project that owns the follow-through of requests: the first 50 new ties are read the same way, and more than 3 wrong ones bring the change back to its builders. About ten days later the wrong ties found before are read again; at most 4 may still be wrong, and the lost right ones are named beside them.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each old reply is read again once, at most one in half an hour, only in the first half of the daily allowance, and the record says that it is done. A failure does not repeat sooner.

## Evidence pointers

tests/unit/intent-alignment-intake.test.ts, tests/unit/intent-alignment-records.test.ts, tests/e2e/intent-alignment-alive.test.ts. To be looked at after the installation, a recorded task of the project that owns the follow-through of requests: the first 50 new ties are read the same way, and more than 3 wrong ones bring the change back to its builders. About ten days later the wrong ties found before are read again; at most 4 may still be wrong, and the lost right ones are named beside them.

## Seen before

- **Searched:** the reading of a reply, the store of these records on several machines, the router that picks a model, and earlier repairs of the same record.
- **Found:** an earlier change joins a promise to a request by the message number it carries, and another keeps the first verdict when a message is filed again. Neither helps a reply that carries no number.
- **Used again:** the pool of requests, the lane for waiting work, the share of the day for old work, and the habit of keeping the first verdict beside the second.
- **Differs:** this is the first question of this part with its own model, its own time limit and a fixed provider.
- **Honest limits:** fewer right ties are kept than before, see Evidence. A promise without a tie is missing from its request. That is the smaller harm here, because the daily review still looks at the request itself, while a wrong tie says something false.

## Constitution check

Asked once on 1 January 2027, 113 standards, eight points. No point changed the code; two are limits that are now said openly.

- **One Provider Is Enough, and Accepted Intake Must Drain.** Right as a limit. An agent whose provider has no subscription sign-in keeps its replies waiting and records no promises from them. This part runs on development agents only, and they all sign in by subscription. Before it is switched on for other agents, this place needs a way for them; the owner of the feature has this as a condition.
- **Judgment Within Floors, the pace.** Kept. New messages and old replies share one daily allowance, and on full days it is used early. The slow pace keeps room for what people write today. It costs only time: the old ties are sorted after about a week.
- **Judgment Within Floors, one provider and one try.** Kept, for a harm that was seen: the smaller model tied many promises wrong. A failed try is no loss, because the reply is tried again later.
- **No Unbounded Loops.** The number of old replies is fixed, each is read once, and a try costs at most one call in half an hour, only in the first half of the allowance.
- **Cross-Machine Coherence.** A version that is already installed cannot be taught a new rule. It can show an old tie until it is updated; the updated machines keep the right one.
- **User-Facing Fixes Ship Live.** It is live with the installation wherever this part is on. Where it is on was decided with the feature and is not changed here.
- **Simplest Robust Route.** The reason for the fixed provider and the deadline now stands in section 3.

## Second-pass review

**Reviewer:** Claude Builder Two for the code and Jobs and Projects for the meaning, two sessions that did not write the change, on 1 January 2027.

**Verdict:** PASS

1. A second reading is written only if the record is still the one that was read and every open candidate is still open. No lost write was found.
2. Between machines a second reading wins over a fresh one and a fresh one over an old record, and by time within a kind.
3. The deadline starts before the queue, and a late answer is thrown away. One provider is asked once, without a swap.
4. The code reader found that a sentence about a request closed by now could be given to an open one with the same subject. It was repaired: closed requests of the same reply are shown too, and what is said about them changes nothing. The repair was read again.
5. No case was found that is green for the wrong reason. A case for a record that changes during the wait was missing and was added.
6. The reader of the meaning corrected the estimate for the old replies to about a week, and named the higher use of the daily allowance.
7. The meaning was read again after the repair, with the same result.

Both read the source and ran nothing themselves.
