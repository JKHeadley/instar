- **Harm:** the check that reads a reply before it is sent holds a sentence such as "this was never tested" when nothing supports it. The agent was told to check first, but not where. From 19 to 26 December 2026 this happened 40 times. Of the 29 answers that can still be read, 21 said to search or check and none named a place.
- **Smallest change:** when this rule holds a reply, the suggestion begins with one fixed sentence. It names the search over all conversations and the list of work, and says what to do when the search did not reach every machine.
- **Left out on purpose:** the rules of the check, their order, the question to the model, its verdict, and the right of the agent to send unchanged with a reason. The suggestion of the model follows after the new sentence, word for word. All other rules answer as before.

# Side-Effects Review — Group: a held claim about the past is told where to look

**Version / slug:** `group-held-claim-about-the-past-names-where-to-look`

**Change class:** correction — corrects: observed: from 19 to 26 December 2026 the message check held 40 replies for a too broad claim about the past, and none of the 29 answers that can still be read named a place to search — surface: the suggestion an agent gets when the message check holds its reply

## Summary of the change

src/server/routes.ts gets one fixed sentence and one condition: the message was held and the rule is the one for claims about the past. Then the sentence is put in front of the suggestion. src/core/MessagingToneGate.ts, with the text for the model, is not touched.

## Composition

The single member is upgrades/side-effects/held-claim-about-the-past-names-where-to-look.md, with its plain record upgrades/side-effects/held-claim-about-the-past-names-where-to-look.eli16.md and its release fragment upgrades/next/held-claim-about-the-past-names-where-to-look.md.

## Decision-point inventory

None added. The new line runs after the verdict and cannot change it.

## 1. Over-block

None. No message is held that was not held before.

## 2. Under-block

An agent can still only add a hedge and send again. The sentence does not check that a search was made.

## 3. Level-of-abstraction fit

Simplest sound route: the server, where the answer is put together. Putting the addresses into the text for the model would change every check and would leave it to the model to repeat them.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The check runs in the server for all of them.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The change of the message check that this one is built on takes out another rule and does not touch these lines. The fixed sentence about a second machine belongs to other rules, so the two never appear together.

## 6. External surfaces

The suggestion field of the answer for a held reply, for this one rule. The reply scripts print it to the agent, and the notice for a reply that is held later carries it to the session that wrote it. The sentence is for agents only and never reaches a person. The names of the fields and the status stay as they are.

## 7. Multi-machine posture

Nothing is stored or shared. The search it names asks all machines of the agent. The sentence says to name what was not searched when one of them did not answer.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The answer now says where to look. Whether agents then search more often is not claimed. The new sentence has 178 characters. The suggestion of the model is cut to 318 characters, so both together stay below the 500 characters that the notice for a later held reply can carry. Both addresses were called on 26 December 2026 and answered. The search reported that some machines were not reached, which is why the sentence speaks of it. It works by keywords: the same question found 5 places with a few words and 2 as a whole sentence, which is why the sentence asks for two or three keywords.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Seven days after the installation the same counts are read again: how often the rule held a reply, how many were revised, and whether a search stands between the hold and the next sending.

## Evidence pointers

tests/integration/telegram-reply-history-scope.test.ts and tests/e2e/history-scope-advisory-alive.test.ts. The new sentence has 178 characters. The suggestion of the model is cut to 318 characters, so both together stay below the 500 characters that the notice for a later held reply can carry. Both addresses were called on 26 December 2026 and answered. The search reported that some machines were not reached, which is why the sentence speaks of it. It works by keywords: the same question found 5 places with a few words and 2 as a whole sentence, which is why the sentence asks for two or three keywords.

## Seen before

- **Searched:** where the answer for a held reply is written, every script and notice that shows it, and earlier changes of this rule.
- **Found:** the suggestion is written by the model alone, and the model does not know the addresses. Another rule already gets a fixed sentence about a second machine added at the same place.
- **Differs:** that sentence stands behind the suggestion, this one in front, because it is the first thing to do.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. No code changed.

- **The named search works by keywords and can miss a paraphrase.** Right. It is the one search over all conversations that every agent has, and until now the answer named none. The sentence asks for two or three keywords, because a whole sentence found less. It does not say that a search without a hit proves anything: the rule still holds a claim that is broader than its evidence, so the agent has to say what it searched. If a search by meaning over all conversations comes, only this one sentence has to change.
- **The suggestion of the model is cut to 318 characters.** That limit is older than this change and stays as it is; a cut text ends with a mark that shows it. The new sentence was kept short enough that nothing more is cut because of it, and one case proves this with the longest suggestion.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. It read the whole difference on 26 December 2026, and again after the wording was improved. Constitutional Alignment read the meaning.

**Verdict:** PASS on the code and on the meaning.

1. Only the answer to a held message changes, and only for the rule about claims on the past. The verdict, the question to the model and the right to send unchanged stay.
2. Both sides of the decision and the limit of 500 characters have cases.
3. The fixed sentence is for agents only and never reaches a person.
4. Project Alignment tried the search and found that a few keywords find more than a whole sentence. The sentence now asks for two or three keywords.
5. Constitutional Alignment found no conflict. Its condition: the two named addresses must remain available. The record names this under what the change makes harder.
