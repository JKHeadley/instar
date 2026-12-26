# A held claim about the past is told where to look: side effects

**Change class:** correction — corrects: observed: from 19 to 26 December 2026 the message check held 40 replies for a too broad claim about the past, and none of the 29 answers that can still be read named a place to search — surface: the suggestion an agent gets when the message check holds its reply

Tier 1. Runtime file: src/server/routes.ts. Test file: tests/integration/telegram-reply-history-scope.test.ts and tests/e2e/history-scope-advisory-alive.test.ts.

- **Harm removed.** The check that reads a reply before it is sent holds a sentence such as "this was never tested" when nothing supports it. The agent was told to check first, but not where. From 19 to 26 December 2026 this happened 40 times. Of the 29 answers that can still be read, 21 said to search or check and none named a place.
- **Smallest change.** When this rule holds a reply, the suggestion begins with one fixed sentence. It names the search over all conversations and the list of work, and says what to do when the search did not reach every machine.
- **Left out on purpose.** The rules of the check, their order, the question to the model, its verdict, and the right of the agent to send unchanged with a reason. The suggestion of the model follows after the new sentence, word for word. All other rules answer as before.
- **Over-block and under-block.** It makes one answer longer by one sentence. If one of the two addresses is ever renamed, this sentence has to change with it.
- **Failure.** As before. If the check cannot give a verdict, the message is not sent, and the new sentence does not appear, because no rule was named.
- **Does the server wait?** No. Nothing is asked or read in addition; the sentence is fixed text.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored or shared. The search it names asks all machines of the agent. The sentence says to name what was not searched when one of them did not answer.
- **External surfaces.** The suggestion field of the answer for a held reply, for this one rule. The reply scripts print it to the agent, and the notice for a reply that is held later carries it to the session that wrote it. The sentence is for agents only and never reaches a person. The names of the fields and the status stay as they are.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** where the answer for a held reply is written, every script and notice that shows it, and earlier changes of this rule.
- **Found:** the suggestion is written by the model alone, and the model does not know the addresses. Another rule already gets a fixed sentence about a second machine added at the same place.
- **Differs:** that sentence stands behind the suggestion, this one in front, because it is the first thing to do.

## Constitution check

One completed run, 113 standards, two possible points, both answered here. No code changed.

- **The named search works by keywords and can miss a paraphrase.** Right. It is the one search over all conversations that every agent has, and until now the answer named none. The sentence asks for two or three keywords, because a whole sentence found less. It does not say that a search without a hit proves anything: the rule still holds a claim that is broader than its evidence, so the agent has to say what it searched. If a search by meaning over all conversations comes, only this one sentence has to change.
- **The suggestion of the model is cut to 318 characters.** That limit is older than this change and stays as it is; a cut text ends with a mark that shows it. The new sentence was kept short enough that nothing more is cut because of it, and one case proves this with the longest suggestion.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The check runs in the server for all of them.
