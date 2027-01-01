# A promise is tied to the request it really belongs to: side effects

**Change class:** correction — corrects: observed: on 30 December 2026 the present way tied many promises to a request they do not belong to, in a reading of real replies — surface: the record of requests, what was promised for them and whether it is late

Tier 1. Runtime file: src/intentAlignment/IntentIntake.ts, src/intentAlignment/IntentJudges.ts, src/intentAlignment/IntentRecords.ts, src/intentAlignment/IntentStore.ts, src/intentAlignment/runtime.ts, src/intentAlignment/types.ts. Test file: tests/unit/intent-alignment-intake.test.ts, tests/unit/intent-alignment-records.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** A promise was written down under the wrong request. In a reading of real replies on 30 December 2026, many ties were wrong. A wrong tie can make good proof look too old, and it can make a request look late for work that nobody promised there.
- **Smallest change.** The question that reads a reply shows which requests the last message before it was about, carries two more sentences and goes to the capable model; old replies with open requests are read once more.
- **Left out on purpose.** The reading of the messages of a person, the rules for proof, the routes, the settings and every message to people. The list of requests shown to the model is not shortened and the model is not told to leave doubtful ones out: both were measured, and both lost right ties.
- **Over-block and under-block.** A right promise can stay without a tie: some right ties are no longer found.
- **Failure.** No answer, a late one or one from another model files nothing, and the reply is tried again. In the second reading the first verdict then stays in force.
- **Does the server wait?** No request to the server waits for it. The reading runs in the background, with at most 60 seconds for one reply.
- **Layer and authority.** No authority changes. A tie is a record and decides nothing by itself. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads only its own old replies again. The record travels with one new field, and an older version accepts it. Between two copies the one that was read again wins. A machine with an older version still takes the copy with the later time, so it can show an old tie until it is updated.
- **External surfaces.** No page, route, setting or message is new. What a person sees of their requests can change, because a promise moves or falls away.
- **Rollback.** Revert the commit. New replies are read the old way again. Replies already read again keep their second verdict, and the first one stays in the record.
- LIVE: on with the installation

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

## Framework generality

The provider is not named in the code: it is the one the router picks for this question. Each provider is asked through its subscription, once. An agent whose provider has no subscription sign-in records no promises from replies any more; the replies wait. This part is on for development agents only.
