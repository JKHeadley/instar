# A written request for another conversation is the confirmation: side effects

**Change class:** correction — corrects: observed: in December 2026 an owner asked in one conversation for the model of another conversation to be changed and was asked to confirm it a second time. — surface: an agent can point to the message of the owner; the server reads it itself and, if it names exactly this change, applies it without a second question.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/core/ProfileProposalRequests.ts, src/core/citedProfileRequest.ts, src/core/ownerModelOrder.ts, src/scaffold/templates.ts, src/server/routes.ts. Test file: tests/e2e/owner-framework-confirm-lifecycle.test.ts, tests/integration/topic-profile-routes.test.ts, tests/unit/topicProfileMigrations.test.ts.

- **Harm removed.** An owner wrote in one conversation that another one should run on a certain engine and model, and was then asked to confirm it once more. The rule that a written request is its own confirmation held only for the conversation it was written in. Reported in December 2026 and still open; the proposal route has no way to look at the message on main today.
- **Smallest change.** The existing proposal for another conversation may carry the number of the original message. The server reads that message and the one before it from its own record, compares the whole sentence with the change asked for, and applies the change through the existing write.
- **Left out on purpose.** A bare Yes, a recommendation with explanations, a condition, a forwarded message and any extra setting still get the usual question; so would the longer recommendation that led to this change. No other setting than the five of the proposal, no other channel, no change to the order for all sessions.
- **Over-block and under-block.** Many clear requests are worded in another way than the forms the server compares, so they still bring the question. That is the safe side and the same as today.
- **Failure.** If the record, the owner or the place of the conversation cannot be read, the question is sent as before. The message is used up before the write: if the write is then refused, the agent sends the ordinary proposal without the message number. If only the report cannot be delivered, the answer says so and the change is not repeated.
- **Does the server wait?** The route reads the last twenty messages of one conversation and writes one small file. It asks no model.
- **Layer and authority.** An owner's own written request now counts as the confirmation for another conversation of the same owner. The agent gains nothing: it can only point to a message, and the server decides from its own record. Identity set this form and read it. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Both conversations must be served by the computer that writes, as the proposal already demands. This is checked again inside the write.
- **External surfaces.** The proposal route accepts one more optional field and can answer that the change was applied or that the message was already used. The guidance for agents names both.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the places that accept an owner's word for a change of model, and how a conversation other than the one written in is handled.
- **Found:** the direct order for matching sessions, the direct write in the same conversation, and the proposal with a question for another one.
- **Changed:** only the third. Its question, its checks and its answer stay; one road past the question is added for a request that is already complete.

## Constitution check

One completed run, 113 standards, six possible points, answered here; the code stays.

- **Intelligence infers, whole sentences compared:** right as a limit, and chosen on purpose. Here a match skips a question to the owner and changes something in another conversation. An earlier draft that judged more freely overlooked a condition. A paraphrase loses nothing: it gets the question it gets today.
- **Judgment within floors, one message before and the newest word:** the record does not show what a short acceptance answers, so only the message directly before it can be meant. If the owner wrote something else since, the server cannot know whether it was a change of mind, and asks.
- **Every authorization is a candidate standing grant:** that holds for a whole kind of action. This is a single change of one conversation. For all matching sessions the direct order exists already.
- **Boundaries come from governance, the same computer:** this condition belongs to the proposal for another conversation as it is today and is not touched. Where it is not met, the owner is asked as before or the existing refusal stands.
- **Proof in the live channel:** the way was driven through the real route with a made-up channel, never with a real owner conversation. The first real use after the installation is read back.
- **Attributed statements trace to their source:** right that no message is quoted here. The words of the owner and their number are private; they were read in the original and stand with the session that keeps the owner's requests, not in a public record.

## Framework generality

The agent points to a message, it never tells the server what the message says. What cannot be compared as equal keeps the question.
